package ru.danilah.sudokudoku;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    DokuStartup startup;

    @Override public void onCreate(Bundle savedInstanceState) {
        DokuAnalytics.initialize(getApplication());
        startup = new DokuStartup();
        startup.start(getApplicationContext());
        bridgeBuilder.addWebViewListener(startup);
        registerPlugin(DokuNativePlugin.class);
        try {
            super.onCreate(savedInstanceState);
        } catch (RuntimeException | LinkageError failure) {
            startup.fail("bridge_init");
            throw failure;
        }
        if (getBridge() == null) {
            startup.fail("webview_missing");
        } else if (startup.needsSoftwareLayer()) {
            getBridge().getWebView().setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(content);
    }

    @Override public void onResume() {
        super.onResume();
        startup.resume();
    }

    @Override public void onPause() {
        startup.pause();
        super.onPause();
    }

    @Override public void onDestroy() {
        startup.destroy();
        super.onDestroy();
    }
}
