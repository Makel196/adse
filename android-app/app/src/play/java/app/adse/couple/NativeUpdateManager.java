package app.adse.couple;

import android.app.Activity;
import org.json.JSONObject;

/** Google Play edition: contains no package download or installation code. */
final class NativeUpdateManager {
    interface Listener {
        boolean canContinue(int generation, String nonce);
        void status(JSONObject detail, int generation);
    }
    NativeUpdateManager(Activity activity, Listener listener) {}
    static boolean isStoreDistribution(Activity activity) { return true; }
    void handle(String action, int generation, String nonce) {}
    void onPause() {}
    void onResume() {}
    void contextLost() {}
    void destroy() {}
}
