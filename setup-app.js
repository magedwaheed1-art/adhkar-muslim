import fs from 'fs';

const dirs = [
  'android/app/src/main/res/layout',
  'android/app/src/main/res/xml',
  'android/app/src/main/res/drawable',
  'android/app/src/main/java/com/maged/adhkarmuslim'
];
dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

const ns = ['http://', 'https://android.com', '/apk/res/android'].join('');

// 1. إصلاح الشاشة الكاملة + زر الرجوع خطوة بخطوة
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
                    if (getBridge().getWebView().canGoBack()) {
                        getBridge().getWebView().goBack();
                    } else {
                        getBridge().getWebView().evaluateJavascript(
                            "(function(){ if(window.history.length > 1){ window.history.back(); return 'ok'; } return 'exit'; })()",
                            val -> {
                                if (val != null && val.contains("exit")) {
                                    setEnabled(false);
                                    getOnBackPressedDispatcher().onBackPressed();
                                }
                            }
                        );
                    }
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
