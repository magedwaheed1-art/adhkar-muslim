const fs = require('fs');

const dirs = [
  'android/app/src/main/res/layout',
  'android/app/src/main/res/xml',
  'android/app/src/main/res/drawable',
  'android/app/src/main/java/com/maged/adhkarmuslim'
];
dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

const ns = ['http://', 'https://android.com', '/apk/res/android'].join('');

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/MainActivity.java', `package com.maged.adhkarmuslim;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemUI();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                        "(function() { if (window.history.length > 1) { window.history.back(); return true; } return false; })()",
                        val -> {
                            if ("false".equals(val)) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            }
                        }
                    );
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });
    }
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }
    private void hideSystemUI() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (c != null) {
            c.hide(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }
}`);

fs.writeFileSync('android/app/src/main/res/drawable/tasbih_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}" android:shape="oval">
    <solid android:color="#0F3D2E"/>
    <stroke android:width="4dp" android:color="#D4AF37"/>
</shape>`);

fs.writeFileSync('android/app/src/main/res/drawable/prayer_bg.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="${ns}">
    <solid android:color="#0F3D2E"/>
    <corners android:radius="18dp"/>
    <stroke android:width="1.5dp" android:color="#D4AF37"/>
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
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="الطريق إلى الجنة" android:textColor="#FFFFFF" android:textSize="17sp" android:textStyle="bold"/>
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="أذكار للمسلم" android:textColor="#D4AF37" android:textSize="12sp" android:textStyle="bold"/>
    </LinearLayout>
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:text="اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ" android:textColor="#E2E8F0" android:textSize="13sp" android:layout_marginTop="6dp" android:layout_marginBottom="8dp"/>
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:text="اضغط لفتح مواقيت الصلاة والأذكار ←" android:textColor="#D4AF37" android:textSize="11sp" android:gravity="end"/>
</LinearLayout>`);

fs.writeFileSync('android/app/src/main/res/xml/tasbih_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="110dp" android:minHeight="110dp" android:updatePeriodMillis="0" android:initialLayout="@layout/tasbih_widget" android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/res/xml/prayer_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="${ns}" android:minWidth="250dp" android:minHeight="110dp" android:updatePeriodMillis="1800000" android:initialLayout="@layout/prayer_widget" android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen"/>`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/TasbihWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class TasbihWidget extends AppWidgetProvider {
    private static final String INC = "com.maged.adhkarmuslim.INC";
    private static final String RST = "com.maged.adhkarmuslim.RST";
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) update(c, m, id);
    }
    @Override
    public void onReceive(Context c, Intent i) {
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
        Intent i1 = new Intent(c, TasbihWidget.class).setAction(INC);
        v.setOnClickPendingIntent(R.id.tasbih_btn, PendingIntent.getBroadcast(c, 1, i1, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent i2 = new Intent(c, TasbihWidget.class).setAction(RST);
        v.setOnClickPendingIntent(R.id.tasbih_reset, PendingIntent.getBroadcast(c, 2, i2, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(id, v);
    }
}`);

fs.writeFileSync('android/app/src/main/java/com/maged/adhkarmuslim/PrayerWidget.java', `package com.maged.adhkarmuslim;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class PrayerWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.prayer_widget);
            v.setOnClickPendingIntent(R.id.prayer_root, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
            m.updateAppWidget(id, v);
        }
    }
}`);

let manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
const widgetsXml = `
    <receiver android:name=".TasbihWidget" android:exported="true" android:label="السبحة الإلكترونية">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            <action android:name="com.maged.adhkarmuslim.INC" />
            <action android:name="com.maged.adhkarmuslim.RST" />
        </intent-filter>
        <meta-data android:name="android.appwidget.provider" android:resource="@xml/tasbih_info" />
    </receiver>
    <receiver android:name=".PrayerWidget" android:exported="true" android:label="الطريق إلى الجنة">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
