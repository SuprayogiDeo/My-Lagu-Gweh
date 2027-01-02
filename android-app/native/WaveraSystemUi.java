package io.github.suprayogideo.wavera;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.util.Locale;

/**
 * Minimal bridge. It exposes only display insets and CuTube immersive mode;
 * it does not expose filesystem, shell, or arbitrary native capabilities.
 */
public final class WaveraSystemUi {
    private final Activity activity;
    private final WebView webView;
    private volatile boolean immersive = false;

    public WaveraSystemUi(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @JavascriptInterface
    public String getInsets() {
        WindowInsetsCompat insets =
            ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
        if (insets == null) {
            return "{\"top\":0,\"bottom\":0,\"left\":0,\"right\":0}";
        }
        Insets safe = insets.getInsets(
            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
        );
        return String.format(
            Locale.US,
            "{\"top\":%.2f,\"bottom\":%.2f,\"left\":%.2f,\"right\":%.2f}",
            toDp(safe.top), toDp(safe.bottom), toDp(safe.left), toDp(safe.right)
        );
    }

    public void watchInsets(WebView view) {
        ViewCompat.setOnApplyWindowInsetsListener(view, (target, insets) -> {
            Insets safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            String js = String.format(
                Locale.US,
                "window.WAVERAInsetsUpdated&&window.WAVERAInsetsUpdated({top:%.2f,bottom:%.2f,left:%.2f,right:%.2f});",
                toDp(safe.top), toDp(safe.bottom), toDp(safe.left), toDp(safe.right)
            );
            target.post(() -> webView.evaluateJavascript(js, null));
            return insets;
        });
        ViewCompat.requestApplyInsets(view);
    }

    @JavascriptInterface
    public void setImmersive(boolean enabled) {
        immersive = enabled;
        activity.runOnUiThread(() -> {
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView());
            if (enabled) {
                controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
            }
        });
    }

    public boolean handleBack() {
        if (!immersive) return false;
        setImmersive(false);
        webView.post(() -> webView.evaluateJavascript(
            "window.WAVERAExitVideoFullscreen&&window.WAVERAExitVideoFullscreen();",
            null
        ));
        return true;
    }

    private float toDp(int px) {
        float density = activity.getResources().getDisplayMetrics().density;
        return density > 0 ? px / density : px;
    }
}
