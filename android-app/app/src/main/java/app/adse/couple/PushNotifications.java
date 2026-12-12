package app.adse.couple;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.FirebaseApp;
import java.util.UUID;

/** App-private registration identity. No account credential ever enters this store. */
public final class PushNotifications {
    public static final String CHANNEL = "adse_new_changes";
    public static final String OPEN_INBOX = "app.adse.couple.OPEN_NOTIFICATIONS";
    public static final String TOKEN_KEY = "registration_token";
    private PushNotifications() {}

    public static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("adse_push", Context.MODE_PRIVATE);
    }

    public static boolean configured() {
        try { return FirebaseApp.getInstance() != null; }
        catch (IllegalStateException ignored) { return false; }
    }

    public static void createChannel(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "ADSE yeni değişiklikler", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("ADSE'deki yeni değişiklikler ve sürüm haberleri");
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
    }

    public static boolean granted(Context context) {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    public static String status(Context context) {
        if (!configured()) return "setup-required";
        if (granted(context)) return "granted";
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
            !preferences(context).getBoolean("permission_asked", false)) return "permission-required";
        return "denied";
    }

    public static boolean validToken(String token) {
        if (token == null || token.isEmpty() || token.length() > 4096) return false;
        for (int index = 0; index < token.length(); index++) if (Character.isWhitespace(token.charAt(index)) || Character.isISOControl(token.charAt(index))) return false;
        return true;
    }

    public static void storeToken(Context context, String token) {
        if (validToken(token)) preferences(context).edit().putString(TOKEN_KEY, token).apply();
    }

    public static String token(Context context) { return preferences(context).getString(TOKEN_KEY, null); }

    @android.annotation.SuppressLint("ApplySharedPref")
    public static synchronized void setBinding(Context context, String binding) {
        if (binding != null && !PushBridgePolicy.validBinding(binding)) return;
        SharedPreferences preferences = preferences(context);
        String previous = preferences.getString("active_binding_id", null);
        // Logout must durably clear the filter before it completes, even offline.
        if (binding == null) preferences.edit().remove("active_binding_id").commit();
        else preferences.edit().putString("active_binding_id", binding).commit();
        if (binding == null || !binding.equals(previous)) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) manager.cancelAll();
        }
    }

    public static String binding(Context context) { return preferences(context).getString("active_binding_id", null); }

    public static synchronized String deviceId(Context context) {
        SharedPreferences preferences = preferences(context);
        String value = preferences.getString("device_id", null);
        if (value != null) {
            try { if (UUID.fromString(value).toString().equals(value)) return value; }
            catch (IllegalArgumentException ignored) { /* Replace corrupt local data. */ }
        }
        value = UUID.randomUUID().toString();
        preferences.edit().putString("device_id", value).apply();
        return value;
    }
}
