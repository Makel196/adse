package app.adse.couple;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import java.lang.ref.WeakReference;

/** Explicit, non-exported PackageInstaller callback; never opens UI without the accepted foreground operation. */
public final class UpdateInstallReceiver extends BroadcastReceiver {
    public static final String ACTION = "app.adse.couple.UPDATE_INSTALL_STATUS";
    private static WeakReference<NativeUpdateManager> owner = new WeakReference<>(null);
    static void attach(NativeUpdateManager manager) { owner = new WeakReference<>(manager); }
    static void detach(NativeUpdateManager manager) { if (owner.get() == manager) owner.clear(); }
    @Override public void onReceive(Context context, Intent intent) {
        if (!ACTION.equals(intent.getAction())) return;
        int id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
        NativeUpdateManager manager = owner.get();
        if (manager != null && manager.ownsSession(id)) manager.onInstallResult(intent);
        else if (id >= 0) {
            try { context.getPackageManager().getPackageInstaller().abandonSession(id); }
            catch (RuntimeException ignored) { /* Completed or no longer owned. */ }
        }
    }
}
