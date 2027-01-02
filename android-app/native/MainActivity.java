package io.github.suprayogideo.wavera;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebView;
import android.view.Window;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * WAVERA Android host: transparent system bars and a tiny, purpose-limited
 * bridge for safe-area measurements and CuTube immersive playback.
 */
public class MainActivity extends BridgeActivity {
    private WaveraSystemUi waveraSystemUi;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureEdgeToEdge();

        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                waveraSystemUi = new WaveraSystemUi(this, webView);
                webView.addJavascriptInterface(waveraSystemUi, "WAVERAAndroid");
                waveraSystemUi.watchInsets(webView);
            }
        }

        // Intercept Android Back only while CuTube is in immersive fullscreen.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (waveraSystemUi != null && waveraSystemUi.handleBack()) {
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    private void configureEdgeToEdge() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        // Prevent Android from adding a contrast scrim over WAVERA's dynamic
        // artwork backgrounds. Available on Android 10 and newer.
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
    }
}
