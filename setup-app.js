import fs from 'fs';

const dirs = [
  'android/app/src/main/res/layout',
  'android/app/src/main/res/xml',
  'android/app/src/main/res/drawable',
  'android/app/src/main/java/com/maged/adhkarmuslim'
];
dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

const ns = 'http://schemas.android.com/apk/res/android';

const variablesGradlePath = 'android/variables.gradle';
let variablesGradle = fs.readFileSync(variablesGradlePath, 'utf8');
if (!/targetSdkVersion\s*=\s*\d+/.test(variablesGradle)) {
    throw new Error(`targetSdkVersion was not found in ${variablesGradlePath}`);
}
variablesGradle = variablesGradle.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 36');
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


// 1. إصلاح الشاشة الكاملة + زر الرجوع خطوة بخطوة
fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/MainActivity.java', `package com.maged.adhkarmuslim;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private boolean backInProgress = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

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
    <solid android:color="#0F3D2E"/><corners android:radius="18dp"/><stroke android:width="1.5dp" android:color="#D4AF37"/>
</shape>`);

fs.writeFileSync('android/app/src/main/res/layout/tasbih_widget.xml', `<?xml version="1.0" encoding="utf-8"?>
<RelativeLayout xmlns:android="${ns}" android:layout_width="match_parent" android:layout_height="match_parent" android:padding="4dp">
    <LinearLayout android:id="@+id/tasbih_btn" android:layout_width="130dp" android:layout_height="130dp" android:layout_centerInParent="true" android:background="@drawable/tasbih_bg" android:orientation="vertical" android:gravity="center">
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="سُبْحَانَ اللَّهِ" android:textColor="#D4AF37" android:textSize="12sp" android:textStyle="bold"/>
        <TextView android:id="@+id/tasbih_count" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="0" android:textColor="#FFFFFF" android:textSize="32sp" android:textStyle="bold"/>
        <TextView android:id="@+id/tasbih_reset" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="تصفير ↺" android:textColor="#A7F3D0" android:textSize="11sp" android:padding="4dp"/>
    </LinearLayout>
</RelativeLayout>`);

fs.writeFileSync('android/app/src/main/res/layout/prayer_widget.xml', `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="${ns}" android:id="@+id/prayer_root" android:layout_width="match_parent" android:layout_height="match_parent" android:background="@drawable/prayer_bg" android:orientation="vertical" android:padding="14dp" android:gravity="center_vertical">
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:text="الطريق إلى الجنة - أذكار للمسلم" android:textColor="#FFFFFF" android:textSize="16sp" android:textStyle="bold"/>
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:text="اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ" android:textColor="#E2E8F0" android:textSize="13sp" android:layout_marginTop="6dp"/>
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:text="اضغط لفتح التطبيق ←" android:textColor="#D4AF37" android:textSize="11sp" android:gravity="end" android:layout_marginTop="6dp"/>
</LinearLayout>`);
fs.writeFileSync('android/app/src/main/res/xml/tasbih_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="110dp" android:minHeight="110dp" android:updatePeriodMillis="0" android:initialLayout="@layout/tasbih_widget" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/res/xml/prayer_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="250dp" android:minHeight="110dp" android:updatePeriodMillis="1800000" android:initialLayout="@layout/prayer_widget" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/TasbihWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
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
        v.setTextViewText(R.id.tasbih_count, String.valueOf(n));
        v.setOnClickPendingIntent(R.id.tasbih_btn, PendingIntent.getBroadcast(c, 1, new Intent(c, TasbihWidget.class).setAction(INC), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.tasbih_reset, PendingIntent.getBroadcast(c, 2, new Intent(c, TasbihWidget.class).setAction(RST), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(id, v);
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/PrayerWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;

public class PrayerWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.prayer_widget);
            v.setOnClickPendingIntent(R.id.prayer_root, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
            m.updateAppWidget(id, v);
        }
    }
}`);

let manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
for (const permission of [
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
]) {
    if (!manifest.includes(`android:name="${permission}"`)) {
        manifest = manifest.replace(
            '</manifest>',
            `    <uses-permission android:name="${permission}" />\n</manifest>`
        );
    }
}
const widgetsXml = `<receiver android:name=".TasbihWidget" android:exported="true" android:label="السبحة الإلكترونية"><intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/><action android:name="com.maged.adhkarmuslim.INC"/><action android:name="com.maged.adhkarmuslim.RST"/></intent-filter><meta-data android:name="android.appwidget.provider" android:resource="@xml/tasbih_info"/></receiver><receiver android:name=".PrayerWidget" android:exported="true" android:label="الطريق إلى الجنة"><intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter><meta-data android:name="android.appwidget.provider" android:resource="@xml/prayer_info"/></receiver></application>`;

if (!manifest.includes('TasbihWidget')) {
    manifest = manifest.replace('</application>', widgetsXml);
}
fs.writeFileSync('android/app/src/main/AndroidManifest.xml', manifest);
console.log('All fixed!');
