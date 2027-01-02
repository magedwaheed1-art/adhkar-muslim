import fs from 'fs';
import { execFileSync } from 'node:child_process';
import { buildAdhanAlertWav } from './tools/adhan-alert-wav.js';

const dirs = [
  'android/app/src/main/res/layout',
  'android/app/src/main/res/xml',
  'android/app/src/main/res/drawable',
  'android/app/src/main/res/raw',
  'android/app/src/main/java/com/maged/adhkarmuslim'
];
dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));
fs.writeFileSync('android/app/src/main/res/raw/adhan_alert.wav', buildAdhanAlertWav());
fs.copyFileSync('public/audio/adhan-full.mp3', 'android/app/src/main/res/raw/adhan_full.mp3');
fs.copyFileSync('public/audio/adhan-short.mp3', 'android/app/src/main/res/raw/adhan_short.mp3');

const ns = 'http://schemas.android.com/apk/res/android';

execFileSync('java', ['tools/GenerateAndroidIcons.java'], { stdio: 'inherit' });
fs.mkdirSync('android/app/src/main/res/mipmap-anydpi-v26', { recursive: true });
fs.mkdirSync('android/app/src/main/res/values', { recursive: true });
fs.writeFileSync('android/app/src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">الماجد أذكار وقرآن</string>
    <string name="title_activity_main">الماجد أذكار وقرآن</string>
</resources>`);
fs.writeFileSync('android/app/src/main/res/values/launcher_colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources><color name="launcher_background">#0E3B2E</color></resources>`);
for (const iconName of ['ic_launcher', 'ic_launcher_round']) {
    fs.writeFileSync(
        `android/app/src/main/res/mipmap-anydpi-v26/${iconName}.xml`,
        `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="${ns}">
    <background android:drawable="@color/launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>`
    );
}

const variablesGradlePath = 'android/variables.gradle';
let variablesGradle = fs.readFileSync(variablesGradlePath, 'utf8');
if (!/targetSdkVersion\s*=\s*\d+/.test(variablesGradle)) {
    throw new Error(`targetSdkVersion was not found in ${variablesGradlePath}`);
}
variablesGradle = variablesGradle.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 33');
fs.writeFileSync(variablesGradlePath, variablesGradle);

const appBuildGradlePath = 'android/app/build.gradle';
let appBuildGradle = fs.readFileSync(appBuildGradlePath, 'utf8');
if (!/targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/.test(appBuildGradle)) {
    const minSdkSetting = 'minSdkVersion rootProject.ext.minSdkVersion';
    if (!appBuildGradle.includes(minSdkSetting)) {
        throw new Error(`minSdkVersion was not found in ${appBuildGradlePath}`);
    }
    appBuildGradle = appBuildGradle.replace(
        minSdkSetting,
        `${minSdkSetting}\n        targetSdkVersion rootProject.ext.targetSdkVersion`
    );
}
fs.writeFileSync(appBuildGradlePath, appBuildGradle);


// 1. إصلاح الشاشة الكاملة + زر الرجوع خطوة بخطوة + إذن المايكروفون
fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/MainActivity.java', `package com.maged.adhkarmuslim;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private boolean backInProgress = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrayerWidgetPlugin.class);
        registerPlugin(FloatingDhikrPlugin.class);
        super.onCreate(savedInstanceState);

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.RECORD_AUDIO}, 101);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }

        hideSystemUI();


        getOnBackPressedDispatcher().addCallback(this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {

                    if (backInProgress) return;

                    WebView webView = getBridge() != null
                        ? getBridge().getWebView()
                        : null;

                    if (webView == null) {
                        finish();
                        return;
                    }

                    backInProgress = true;

                    webView.evaluateJavascript(
                        "(function() {" +
                        "if (typeof window.__majedHandleBack === 'function') {" +
                        "return window.__majedHandleBack();" +
                        "}" +
                        "return 'fallback';" +
                        "})()",
                        result -> {
                            backInProgress = false;

                            if (result == null || result.contains("fallback")) {
                                if (webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    finish();
                                }
                            } else if (result.contains("exit")) {
                                finish();
                            }
                        }
                    );
                }
            }
        );
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }

    private void hideSystemUI() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(
                getWindow(),
                getWindow().getDecorView()
            );

        if (controller != null) {
            controller.hide(WindowInsetsCompat.Type.systemBars());
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
        }
    }
}`);
// 2. خلفيات وتصميم الويدجت بالرابط الصحيح للأندرويد
fs.writeFileSync('android/app/src/main/res/drawable/tasbih_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}" android:shape="oval">
    <solid android:color="#0F3D2E"/><stroke android:width="4dp" android:color="#D4AF37"/>
</shape>`);

fs.writeFileSync('android/app/src/main/res/drawable/prayer_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}">
    <solid android:color="#071A14"/>
    <corners android:radius="18dp"/>
    <stroke android:width="2dp" android:color="#B89348"/>
</shape>`);
fs.writeFileSync('android/app/src/main/res/drawable/prayer_dome_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}">
    <solid android:color="#0E3B2E"/>
    <corners android:topLeftRadius="72dp" android:topRightRadius="72dp" android:bottomLeftRadius="8dp" android:bottomRightRadius="8dp"/>
    <stroke android:width="2dp" android:color="#DFCFA9"/>
</shape>`);
fs.writeFileSync('android/app/src/main/res/drawable/prayer_card_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}">
    <solid android:color="#0B2119"/>
    <corners android:radius="8dp"/>
    <stroke android:width="1dp" android:color="#B89348"/>
</shape>`);
fs.writeFileSync('android/app/src/main/res/drawable/prayer_card_active_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}">
    <solid android:color="#176044"/>
    <corners android:radius="8dp"/>
    <stroke android:width="2dp" android:color="#DFCFA9"/>
</shape>`);

fs.writeFileSync('android/app/src/main/res/layout/tasbih_widget.xml', `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="${ns}" android:layout_width="match_parent" android:layout_height="match_parent" android:padding="6dp" android:gravity="center" android:orientation="vertical">
    <TextView android:id="@+id/tasbih_btn" android:layout_width="96dp" android:layout_height="96dp" android:background="@drawable/tasbih_bg" android:gravity="center" android:text="0" android:textColor="#FFFFFF" android:textSize="32sp" android:textStyle="bold"/>
    <TextView android:id="@+id/tasbih_reset" android:layout_width="wrap_content" android:layout_height="36dp" android:layout_gravity="center" android:layout_marginTop="4dp" android:gravity="center" android:paddingHorizontal="16dp" android:text="تصفير" android:textColor="#FFFFFF" android:textSize="12sp" android:textStyle="bold" android:background="@android:color/transparent"/>
</LinearLayout>`);

fs.writeFileSync('android/app/src/main/res/layout/prayer_widget.xml', `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="${ns}" android:id="@+id/prayer_root" android:layout_width="match_parent" android:layout_height="match_parent" android:background="@drawable/prayer_bg" android:orientation="vertical" android:padding="8dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal" android:layoutDirection="rtl" android:paddingBottom="4dp">
        <TextView android:id="@+id/prayer_hijri_date" android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:gravity="center" android:maxLines="1" android:ellipsize="end" android:text="التاريخ الهجري" android:textColor="#DFCFA9" android:textSize="9sp"/>
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1.6" android:gravity="center" android:maxLines="1" android:text="الماجد أذكار وقرآن" android:textColor="#FFFCF5" android:textSize="11sp" android:textStyle="bold"/>
        <TextView android:id="@+id/prayer_gregorian_date" android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:gravity="center" android:maxLines="1" android:text="التاريخ الميلادي" android:textColor="#DFCFA9" android:textSize="9sp"/>
    </LinearLayout>
    <LinearLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" android:gravity="center" android:orientation="horizontal" android:layoutDirection="rtl">
        <LinearLayout android:layout_width="58dp" android:layout_height="wrap_content" android:gravity="center" android:orientation="vertical">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="الشروق" android:textColor="#DFCFA9" android:textSize="10sp" android:textStyle="bold"/>
            <TextView android:id="@+id/prayer_sunrise" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="12sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:id="@+id/prayer_dome" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="4dp" android:background="@drawable/prayer_dome_bg" android:gravity="center" android:orientation="vertical" android:padding="4dp">
            <TextClock android:id="@+id/prayer_clock" android:layout_width="match_parent" android:layout_height="wrap_content" android:format12Hour="hh:mm" android:format24Hour="HH:mm" android:gravity="center" android:textColor="#FFFCF5" android:textSize="27sp" android:textStyle="bold"/>
            <TextView android:id="@+id/prayer_next_label" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:maxLines="1" android:text="الصلاة القادمة" android:textColor="#DFCFA9" android:textSize="10sp" android:textStyle="bold"/>
            <Chronometer android:id="@+id/prayer_countdown" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--:--" android:textColor="#FFFCF5" android:textSize="13sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:layout_width="58dp" android:layout_height="wrap_content" android:gravity="center" android:orientation="vertical">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="الجمعة" android:textColor="#DFCFA9" android:textSize="10sp" android:textStyle="bold"/>
            <TextView android:id="@+id/prayer_jumuah" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="12sp" android:textStyle="bold"/>
        </LinearLayout>
    </LinearLayout>
    <LinearLayout android:layout_width="match_parent" android:layout_height="68dp" android:layout_marginTop="5dp" android:gravity="center" android:orientation="horizontal" android:layoutDirection="rtl">
        <LinearLayout android:id="@+id/prayer_card_fajr" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="1dp" android:background="@drawable/prayer_card_bg" android:gravity="center" android:orientation="vertical" android:padding="2dp">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="الصبح" android:textColor="#DFCFA9" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="أذان" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_adhan_fajr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="إقامة" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_iqama_fajr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:id="@+id/prayer_card_dhuhr" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="1dp" android:background="@drawable/prayer_card_bg" android:gravity="center" android:orientation="vertical" android:padding="2dp">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="الظهر" android:textColor="#DFCFA9" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="أذان" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_adhan_dhuhr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="إقامة" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_iqama_dhuhr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:id="@+id/prayer_card_asr" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="1dp" android:background="@drawable/prayer_card_bg" android:gravity="center" android:orientation="vertical" android:padding="2dp">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="العصر" android:textColor="#DFCFA9" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="أذان" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_adhan_asr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="إقامة" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_iqama_asr" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:id="@+id/prayer_card_maghrib" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="1dp" android:background="@drawable/prayer_card_bg" android:gravity="center" android:orientation="vertical" android:padding="2dp">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="المغرب" android:textColor="#DFCFA9" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="أذان" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_adhan_maghrib" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="إقامة" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_iqama_maghrib" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
        </LinearLayout>
        <LinearLayout android:id="@+id/prayer_card_isha" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:layout_marginHorizontal="1dp" android:background="@drawable/prayer_card_bg" android:gravity="center" android:orientation="vertical" android:padding="2dp">
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="العشاء" android:textColor="#DFCFA9" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="أذان" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_adhan_isha" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
            <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="إقامة" android:textColor="#C6D3CC" android:textSize="8sp"/>
            <TextView android:id="@+id/prayer_iqama_isha" android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center" android:text="--:--" android:textColor="#FFFCF5" android:textSize="9sp" android:textStyle="bold"/>
        </LinearLayout>
    </LinearLayout>
</LinearLayout>`);
fs.writeFileSync('android/app/src/main/res/xml/tasbih_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="150dp" android:minHeight="150dp" android:minResizeWidth="120dp" android:minResizeHeight="120dp" android:resizeMode="horizontal|vertical" android:updatePeriodMillis="0" android:initialLayout="@layout/tasbih_widget" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/res/xml/prayer_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="360dp" android:minHeight="250dp" android:updatePeriodMillis="1800000" android:resizeMode="horizontal|vertical" android:initialLayout="@layout/prayer_widget" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/TasbihWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
import android.app.AlarmManager;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;

public class TasbihWidget extends AppWidgetProvider {
    private static final String INC = "com.maged.adhkarmuslim.INC", RST = "com.maged.adhkarmuslim.RST";
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) update(c, m, id); }
    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        SharedPreferences p = c.getSharedPreferences("T", Context.MODE_PRIVATE);
        int n = p.getInt("c", 0);
        if (INC.equals(i.getAction())) p.edit().putInt("c", n + 1).apply();
        else if (RST.equals(i.getAction())) p.edit().putInt("c", 0).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        onUpdate(c, m, m.getAppWidgetIds(new ComponentName(c, TasbihWidget.class)));
    }
    static void update(Context c, AppWidgetManager m, int id) {
        int n = c.getSharedPreferences("T", Context.MODE_PRIVATE).getInt("c", 0);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.tasbih_widget);
        v.setTextViewText(R.id.tasbih_btn, String.valueOf(n));
        v.setOnClickPendingIntent(R.id.tasbih_btn, PendingIntent.getBroadcast(c, 1, new Intent(c, TasbihWidget.class).setAction(INC), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.tasbih_reset, PendingIntent.getBroadcast(c, 2, new Intent(c, TasbihWidget.class).setAction(RST), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(id, v);
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/PrayerWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
import android.app.AlarmManager;
import android.appwidget.*;
import android.content.*;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import android.widget.RemoteViews;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

public class PrayerWidget extends AppWidgetProvider {
    private static final String TAG = "PrayerWidget";
    private static final String PREFS = "prayer_widget";
    private static final String[] KEYS = {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
    private static final String[] LABELS = {"الصبح", "الظهر", "العصر", "المغرب", "العشاء"};
    private static final int[] ADHAN_IDS = {R.id.prayer_adhan_fajr, R.id.prayer_adhan_dhuhr, R.id.prayer_adhan_asr, R.id.prayer_adhan_maghrib, R.id.prayer_adhan_isha};
    private static final int[] IQAMA_IDS = {R.id.prayer_iqama_fajr, R.id.prayer_iqama_dhuhr, R.id.prayer_iqama_asr, R.id.prayer_iqama_maghrib, R.id.prayer_iqama_isha};
    private static final int[] CARD_IDS = {R.id.prayer_card_fajr, R.id.prayer_card_dhuhr, R.id.prayer_card_asr, R.id.prayer_card_maghrib, R.id.prayer_card_isha};
    private static final int[] IQAMA_OFFSETS = {30, 15, 10, 10, 15};
    public static final String ACTION_REFRESH = "com.maged.adhkarmuslim.PRAYER_WIDGET_REFRESH";

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        refresh(c, ids);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (ACTION_REFRESH.equals(i.getAction())) {
            refresh(c, AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, PrayerWidget.class)));
            return;
        }
        super.onReceive(c, i);
    }

    @Override public void onDisabled(Context c) {
        AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        alarms.cancel(refreshIntent(c));
        super.onDisabled(c);
    }

    static void refresh(Context c, int[] ids) {
        if (ids.length == 0) return;
        update(c, AppWidgetManager.getInstance(c), ids);
        new Thread(() -> {
            try {
                fetchAndStore(c);
                update(c, AppWidgetManager.getInstance(c), ids);
            } catch (Exception e) {
                Log.e(TAG, "Could not refresh prayer times for the home-screen widget.", e);
            }
        }).start();
    }

    private static void fetchAndStore(Context c) throws Exception {
        android.content.SharedPreferences prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean useGps = prefs.getBoolean("useGps", false);
        String date = new SimpleDateFormat("dd-MM-yyyy", Locale.US).format(new Date());
        String endpoint;
        if (useGps) {
            endpoint = "https://api.aladhan.com/v1/timings/" + date + "?latitude="
                + prefs.getString("latitude", "0") + "&longitude="
                + prefs.getString("longitude", "0") + "&method=" + prefs.getInt("method", 5);
        } else {
            endpoint = "https://api.aladhan.com/v1/timingsByCity/" + date
                + "?city=" + URLEncoder.encode(prefs.getString("city", "Cairo"), "UTF-8")
                + "&country=" + URLEncoder.encode(prefs.getString("country", "Egypt"), "UTF-8")
                + "&method=" + prefs.getInt("method", 5);
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(endpoint).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(10000);
        connection.setRequestMethod("GET");
        try {
            int responseCode = connection.getResponseCode();
            if (responseCode < 200 || responseCode >= 300) {
                throw new java.io.IOException("Prayer times API returned HTTP " + responseCode);
            }
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            JSONObject result = new JSONObject(body.toString()).getJSONObject("data");
            JSONObject timings = result.getJSONObject("timings");
            JSONObject hijri = result.getJSONObject("date").getJSONObject("hijri");
            String hijriDate = hijri.getString("day") + " " + hijri.getJSONObject("month").getString("ar")
                + " " + hijri.getString("year") + " هـ";
            android.content.SharedPreferences.Editor editor = prefs.edit().putString("hijriDate", hijriDate);
            for (String key : KEYS) editor.putString(key, cleanTime(timings.getString(key)));
            editor.putString("Sunrise", cleanTime(timings.getString("Sunrise")));
            editor.apply();
        } finally {
            connection.disconnect();
        }
    }

    private static String cleanTime(String raw) {
        return raw.split(" ")[0].trim();
    }

    private static void update(Context c, AppWidgetManager manager, int[] ids) {
        android.content.SharedPreferences prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.prayer_widget);
            v.setOnClickPendingIntent(R.id.prayer_root, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
            v.setTextViewText(R.id.prayer_hijri_date, prefs.getString("hijriDate", "التاريخ الهجري"));
            for (int i = 0; i < KEYS.length; i++) {
                String adhan = prefs.getString(KEYS[i], "");
                v.setTextViewText(ADHAN_IDS[i], formatTime(adhan));
                v.setTextViewText(IQAMA_IDS[i], addMinutes(adhan, IQAMA_OFFSETS[i]));
            }
            v.setTextViewText(R.id.prayer_sunrise, formatTime(prefs.getString("Sunrise", "")));
            v.setTextViewText(R.id.prayer_jumuah, formatTime(prefs.getString("Dhuhr", "")));
            v.setTextViewText(R.id.prayer_gregorian_date,
                new SimpleDateFormat("dd/MM/yyyy", new Locale("ar")).format(new Date()));
            setNextPrayer(c, v, prefs);
            manager.updateAppWidget(id, v);
        }
    }

    private static String formatTime(String time) {
        if (time.isEmpty()) return "--:--";
        try {
            return new SimpleDateFormat("h:mm", new Locale("ar")).format(
                new SimpleDateFormat("HH:mm", Locale.US).parse(time));
        } catch (Exception e) {
            return time;
        }
    }

    private static String addMinutes(String time, int minutes) {
        if (time.isEmpty()) return "--:--";
        try {
            String[] parts = time.split(":");
            Calendar prayer = Calendar.getInstance();
            prayer.set(Calendar.HOUR_OF_DAY, Integer.parseInt(parts[0]));
            prayer.set(Calendar.MINUTE, Integer.parseInt(parts[1]));
            prayer.add(Calendar.MINUTE, minutes);
            return formatTime(String.format(Locale.US, "%02d:%02d",
                prayer.get(Calendar.HOUR_OF_DAY), prayer.get(Calendar.MINUTE)));
        } catch (Exception e) {
            return "--:--";
        }
    }

    private static PendingIntent refreshIntent(Context c) {
        Intent intent = new Intent(c, PrayerWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(c, 7101, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void setNextPrayer(Context c, RemoteViews views, android.content.SharedPreferences prefs) {
        for (int cardId : CARD_IDS) views.setInt(cardId, "setBackgroundResource", R.drawable.prayer_card_bg);
        Calendar now = Calendar.getInstance();
        Calendar next = null;
        int nextIndex = -1;
        for (int i = 0; i < KEYS.length; i++) {
            String[] parts = prefs.getString(KEYS[i], "").split(":");
            if (parts.length != 2) continue;
            Calendar candidate = (Calendar) now.clone();
            candidate.set(Calendar.HOUR_OF_DAY, Integer.parseInt(parts[0]));
            candidate.set(Calendar.MINUTE, Integer.parseInt(parts[1]));
            candidate.set(Calendar.SECOND, 0);
            candidate.set(Calendar.MILLISECOND, 0);
            if (candidate.after(now)) {
                next = candidate;
                nextIndex = i;
                break;
            }
        }
        if (next == null) {
            String[] parts = prefs.getString(KEYS[0], "").split(":");
            if (parts.length != 2) {
                views.setTextViewText(R.id.prayer_next_label, "الصلاة القادمة");
                views.setTextViewText(R.id.prayer_countdown, "--:--:--");
                return;
            }
            nextIndex = 0;
            next = (Calendar) now.clone();
            next.add(Calendar.DAY_OF_YEAR, 1);
            next.set(Calendar.HOUR_OF_DAY, Integer.parseInt(parts[0]));
            next.set(Calendar.MINUTE, Integer.parseInt(parts[1]));
            next.set(Calendar.SECOND, 0);
            next.set(Calendar.MILLISECOND, 0);
        }
        views.setInt(CARD_IDS[nextIndex], "setBackgroundResource", R.drawable.prayer_card_active_bg);
        AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), refreshIntent(c));
        long remaining = Math.max(0, (next.getTimeInMillis() - System.currentTimeMillis()) / 1000);
        views.setTextViewText(R.id.prayer_next_label, "القادمة: " + LABELS[nextIndex]);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            views.setChronometer(R.id.prayer_countdown, SystemClock.elapsedRealtime() + remaining * 1000,
                "باقي %s", true);
            views.setChronometerCountDown(R.id.prayer_countdown, true);
        } else {
            long hours = remaining / 3600;
            long minutes = (remaining % 3600) / 60;
            long seconds = remaining % 60;
            views.setTextViewText(R.id.prayer_countdown, String.format(Locale.US, "باقي %02d:%02d:%02d", hours, minutes, seconds));
        }
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/PrayerWidgetPlugin.java', `package com.maged.adhkarmuslim;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "PrayerWidget")
public class PrayerWidgetPlugin extends Plugin {
    @PluginMethod
    public void updatePrayerData(PluginCall call) {
        JSONObject data = call.getData();
        JSONObject coords = data.optJSONObject("coords");
        SharedPreferences prefs = getContext().getSharedPreferences("prayer_widget", Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit()
            .putBoolean("useGps", data.optBoolean("useGps", false) && coords != null)
            .putString("city", data.optString("city", "Cairo"))
            .putString("cityLabel", data.optString("cityLabel", data.optString("city", "مواقيت الصلاة")))
            .putString("country", data.optString("country", "Egypt"))
            .putInt("method", data.optInt("method", 5))
            .putString("hijriDate", data.optString("hijriDate", "التاريخ الهجري"));
        if (coords != null) {
            editor.putString("latitude", String.valueOf(coords.optDouble("lat", 0)))
                .putString("longitude", String.valueOf(coords.optDouble("lng", 0)));
        }
        JSONObject timings = data.optJSONObject("timings");
        if (timings != null) {
            for (String key : new String[] {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha", "Sunrise"}) {
                if (timings.has(key)) editor.putString(key, timings.optString(key));
            }
        }
        editor.apply();
        call.resolve();
        getContext().sendBroadcast(new Intent(getContext(), PrayerWidget.class)
            .setAction(PrayerWidget.ACTION_REFRESH));
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/FloatingDhikrPlugin.java', `package com.maged.adhkarmuslim;

import android.content.Intent;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;

@CapacitorPlugin(name = "FloatingDhikr")
public class FloatingDhikrPlugin extends Plugin {
    @PluginMethod
    public void hasOverlayPermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || Settings.canDrawOverlays(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || Settings.canDrawOverlays(getContext())) {
            call.resolve();
            return;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open Android overlay permission settings.", error);
        }
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        int intervalMs = call.getInt("intervalMs", 30000);
        intervalMs = Math.max(3000, Math.min(900000, intervalMs));
        Intent service = new Intent(getContext(), FloatingDhikrService.class);
        if (enabled) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && !Settings.canDrawOverlays(getContext())) {
                call.reject("Overlay permission is required before enabling the floating dhikr.");
                return;
            }
            getContext().getSharedPreferences("floating_dhikr", Context.MODE_PRIVATE)
                .edit().putBoolean("enabled", true).putInt("interval_ms", intervalMs).apply();
            service.putExtra("intervalMs", intervalMs);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ContextCompat.startForegroundService(getContext(), service);
                } else {
                    getContext().startService(service);
                }
                call.resolve();
            } catch (Exception error) {
                getContext().getSharedPreferences("floating_dhikr", Context.MODE_PRIVATE)
                    .edit().putBoolean("enabled", false).apply();
                call.reject("Could not start the floating dhikr service.", error);
            }
        } else {
            getContext().getSharedPreferences("floating_dhikr", Context.MODE_PRIVATE)
                .edit().putBoolean("enabled", false).apply();
            getContext().stopService(service);
            call.resolve();
        }
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/FloatingDhikrService.java', `package com.maged.adhkarmuslim;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.content.pm.ServiceInfo;
import android.view.Gravity;
import android.view.WindowManager;
import android.view.View;
import android.widget.TextView;

public class FloatingDhikrService extends Service {
    private static final String CHANNEL_ID = "floating-dhikr-service-v1";
    private static final int NOTIFICATION_ID = 61021;
    private static final long FADE_DURATION_MS = 2000;
    private static final String[] PHRASES = {
        "سُبْحَانَ اللَّهِ",
        "الْحَمْدُ لِلَّهِ",
        "اللَّهُ أَكْبَرُ",
        "لَا إِلَهَ إِلَّا اللَّهُ",
        "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
        "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ"
    };

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager windowManager;
    private TextView bubble;
    private int phraseIndex = 0;
    private long intervalMs = 30000;
    private final Runnable showNextPhrase = new Runnable() {
        @Override
        public void run() {
            TextView currentBubble = bubble;
            if (currentBubble == null) return;
            currentBubble.setText(PHRASES[phraseIndex]);
            currentBubble.setAlpha(0f);
            currentBubble.setVisibility(View.VISIBLE);
            currentBubble.animate().alpha(1f).setDuration(FADE_DURATION_MS).withEndAction(() ->
                currentBubble.animate().alpha(0f).setDuration(FADE_DURATION_MS).withEndAction(() -> {
                    if (bubble != currentBubble) return;
                    currentBubble.setVisibility(View.INVISIBLE);
                    phraseIndex = (phraseIndex + 1) % PHRASES.length;
                    handler.postDelayed(this, intervalMs);
                }).start()
            ).start();
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                buildNotification(),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(NOTIFICATION_ID, buildNotification());
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        android.content.SharedPreferences preferences =
            getSharedPreferences("floating_dhikr", Context.MODE_PRIVATE);
        if (!preferences
            .getBoolean("enabled", false)
            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && !Settings.canDrawOverlays(this))) {
            stopSelf();
            return START_NOT_STICKY;
        }
        intervalMs = intent != null && intent.hasExtra("intervalMs")
            ? intent.getIntExtra("intervalMs", 30000)
            : preferences.getInt("interval_ms", 30000);
        intervalMs = Math.max(3000, Math.min(900000, intervalMs));
        showBubble();
        if (bubble != null) {
            bubble.animate().cancel();
            bubble.setAlpha(0f);
            bubble.setVisibility(View.INVISIBLE);
        }
        handler.removeCallbacks(showNextPhrase);
        handler.post(showNextPhrase);
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "فقاعة الذكر العائمة",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("تشغيل فقاعة الذكر العائمة فوق التطبيقات");
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(channel);
    }

    private Notification buildNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("فقاعة الذكر العائمة")
                .setContentText("فقاعة الذكر تعمل")
                .setOngoing(true)
                .build();
        }
        return new Notification.Builder(this)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("فقاعة الذكر العائمة")
            .setContentText("فقاعة الذكر تعمل")
            .setOngoing(true)
            .build();
    }

    private void showBubble() {
        if (bubble != null) return;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        bubble = new TextView(this);
        bubble.setText(PHRASES[phraseIndex]);
        bubble.setTextColor(Color.WHITE);
        bubble.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        bubble.setGravity(Gravity.CENTER);
        bubble.setPadding(dp(18), dp(12), dp(18), dp(12));
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.rgb(14, 59, 46));
        background.setCornerRadius(dp(28));
        background.setStroke(dp(1), Color.rgb(223, 207, 169));
        bubble.setBackground(background);
        bubble.setElevation(dp(8));
        bubble.setAlpha(0f);
        bubble.setVisibility(View.INVISIBLE);
        bubble.setOnClickListener(view -> {
            phraseIndex = (phraseIndex + 1) % PHRASES.length;
            bubble.setText(PHRASES[phraseIndex]);
        });

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.END;
        params.x = dp(12);
        params.y = dp(150);
        try {
            windowManager.addView(bubble, params);
        } catch (Exception error) {
            android.util.Log.e("FloatingDhikr", "Could not display the overlay bubble.", error);
            bubble = null;
            stopSelf();
            return;
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(showNextPhrase);
        if (bubble != null && windowManager != null) {
            bubble.animate().cancel();
            try {
                windowManager.removeView(bubble);
            } catch (Exception ignored) {
                android.util.Log.w("FloatingDhikr", "Could not remove the overlay view.", ignored);
            }
            bubble = null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}`);

let manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
for (const permission of [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.WAKE_LOCK',
  'android.permission.RECEIVE_BOOT_COMPLETED'
]) {

    if (!manifest.includes(`android:name="${permission}"`)) {
        manifest = manifest.replace(
            '</manifest>',
            `    <uses-permission android:name="${permission}" />\n</manifest>`
        );
    }
}
const floatingDhikrService = /<service\b(?=[^>]*android:name=".FloatingDhikrService")[^>]*(?:\/>|>[\s\S]*?<\/service>)/;
const floatingDhikrServiceXml = `<service android:name=".FloatingDhikrService" android:exported="false" android:foregroundServiceType="specialUse"><property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Floating dhikr overlay bubble" /></service>`;
const existingFloatingDhikrService = manifest.match(floatingDhikrService);
if (existingFloatingDhikrService) {
    let serviceXml = existingFloatingDhikrService[0];
    if (/android:foregroundServiceType="[^"]*"/.test(serviceXml)) {
        serviceXml = serviceXml.replace(
            /android:foregroundServiceType="[^"]*"/,
            'android:foregroundServiceType="specialUse"'
        );
    } else {
        serviceXml = serviceXml.replace('<service ', '<service android:foregroundServiceType="specialUse" ');
    }
    if (serviceXml.endsWith('/>')) {
        serviceXml = serviceXml.replace(
            /\/>$/,
            '><property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Floating dhikr overlay bubble" /></service>'
        );
    }
    if (!serviceXml.includes('android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE')) {
        serviceXml = serviceXml.replace(
            '</service>',
            '<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Floating dhikr overlay bubble" /></service>'
        );
    }
    manifest = manifest.replace(existingFloatingDhikrService[0], serviceXml);
} else {
    manifest = manifest.replace('</application>', `${floatingDhikrServiceXml}</application>`);
}
const widgetsXml = `<receiver android:name=".TasbihWidget" android:exported="true" android:label="السبحة الإلكترونية"><intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/><action android:name="com.maged.adhkarmuslim.INC"/><action android:name="com.maged.adhkarmuslim.RST"/></intent-filter><meta-data android:name="android.appwidget.provider" android:resource="@xml/tasbih_info"/></receiver><receiver android:name=".PrayerWidget" android:exported="true" android:label="مواقيت الصلاة"><intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter><meta-data android:name="android.appwidget.provider" android:resource="@xml/prayer_info"/></receiver></application>`;

if (!manifest.includes('TasbihWidget')) {
    manifest = manifest.replace('</application>', widgetsXml);
}
fs.writeFileSync('android/app/src/main/AndroidManifest.xml', manifest);
console.log('All fixed!');
