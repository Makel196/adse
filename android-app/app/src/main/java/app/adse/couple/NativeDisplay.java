package app.adse.couple;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.widget.Toast;
import java.util.function.BooleanSupplier;

/** Opens OS/app configuration; it never claims a TV connection or accesses media. */
final class NativeDisplay {
    private static final String HOME_PACKAGE = "com.google.android.apps.chromecast.app";
    private static final String HOME_STORE = "https://play.google.com/store/apps/details?id=com.google.android.apps.chromecast.app";
    private final Activity activity;
    private final BooleanSupplier permitted;
    private AlertDialog chooser;
    NativeDisplay(Activity activity, BooleanSupplier permitted) { this.activity = activity; this.permitted = permitted; }
    void choose() {
        if (activity.isFinishing() || activity.isDestroyed() || !permitted.getAsBoolean() || chooser != null) return;
        chooser = new AlertDialog.Builder(activity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("TV’ye ekran yansıtma")
            .setMessage("Android TV / Chromecast için Google Home’u açıp ekranını yansıt. Telefonun destekliyorsa yansıtma ayarlarını da kullanabilirsin.\n\nBağlantıyı kurup ADSE’ye dön. Ayarlar açılırken film ve sesli görüşme kapanır; geri dönünce yeniden başlatabilirsin.")
            .setPositiveButton("Google Home", (dialog, which) -> launch("google-home"))
            .setNeutralButton("Telefon ayarları", (dialog, which) -> launch("cast-settings"))
            .setNegativeButton("Vazgeç", null).create();
        chooser.setOnDismissListener(dialog -> chooser = null);
        chooser.show();
    }
    void launch(String action) {
        if (activity.isFinishing() || activity.isDestroyed() || !permitted.getAsBoolean()) return;
        if ("cast-settings".equals(action)) {
            if (!open(new Intent(Settings.ACTION_CAST_SETTINGS))) unavailable("Bu telefonda ekran yansıtma ayarları açılamadı. Google Home’u deneyebilirsin.");
        } else if ("google-home".equals(action)) {
            Intent home = activity.getPackageManager().getLaunchIntentForPackage(HOME_PACKAGE);
            if (home != null && home.getComponent() != null && HOME_PACKAGE.equals(home.getComponent().getPackageName()) && open(home)) return;
            if (!open(new Intent(Intent.ACTION_VIEW, Uri.parse(HOME_STORE)))) unavailable("Google Home açılamadı. Play Store’da Google Home’u arayabilirsin.");
        }
    }
    private boolean open(Intent intent) {
        try { activity.startActivity(intent); return true; }
        catch (ActivityNotFoundException | SecurityException ignored) { return false; }
    }
    private void unavailable(String message) { Toast.makeText(activity, message, Toast.LENGTH_LONG).show(); }
    void close() { if (chooser != null) { chooser.dismiss(); chooser = null; } }
}
