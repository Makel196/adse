package app.adse.couple;

import android.app.Activity;
import android.webkit.WebView;
import android.widget.FrameLayout;
import org.json.JSONObject;

/** Google Play edition: videos play in ADSE's own page; no website is opened inside the app. */
final class SiteWatchController {
    interface Listener {
        boolean current(int generation, String nonce);
        void event(String type, JSONObject detail, int generation);
        boolean quiet();
        void toggleQuiet();
    }
    SiteWatchController(Activity activity, FrameLayout root, WebView primary, VideoFullscreen fullscreen, NativeSiteCast cast, Listener listener) {}
    boolean isOpen() { return false; }
    void theme(boolean dark) {}
    void layout(String text, int generation, String nonce) {}
    void handle(SiteWatchPolicy.Request request, int generation, String nonce) {}
    void onFullscreenRestored() {}
    void quietChanged() {}
    void onPause() {}
    void onResume() {}
    void close(boolean report) {}
}
