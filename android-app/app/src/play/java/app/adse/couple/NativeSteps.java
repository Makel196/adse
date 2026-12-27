package app.adse.couple;

import android.app.Activity;
import org.json.JSONException;
import org.json.JSONObject;

/** Google Play edition: contains no step reading code. Steps are typed in by the user. */
final class NativeSteps {
    interface Listener {
        boolean current(int generation, String nonce);
        boolean canPrompt();
        void result(JSONObject detail, int generation);
    }
    static final int PERMISSION_REQUEST = 73;
    private final Listener listener;
    NativeSteps(Activity activity, Listener listener) { this.listener = listener; }

    /** A cached page may still ask. Answer at once so it does not wait for a timeout. */
    void handle(StepBridgePolicy.Request request, int generation, String nonce) {
        if (!listener.current(generation, nonce)) return;
        try {
            listener.result(new JSONObject().put("request", request.request).put("status", "unsupported"), generation);
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
    }
    boolean promptOpen() { return false; }
    void permissionReturned() {}
    void onPause() {}
    void onResume() {}
    void contextLost() {}
    void destroy() {}
}
