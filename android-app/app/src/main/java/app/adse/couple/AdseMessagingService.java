package app.adse.couple;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** FCM wakes this bounded service; no polling or foreground service is used. */
public final class AdseMessagingService extends FirebaseMessagingService {
    @SuppressWarnings("deprecation")
    @Override public void onNewToken(String token) { PushNotifications.storeToken(this, token); }

    @Override public void onMessageReceived(RemoteMessage message) {
        // Serialize the final check/post against logout's unbind/cancel operation.
        synchronized (PushNotifications.class) { showChange(message); }
    }

    private void showChange(RemoteMessage message) {
        if (!PushBridgePolicy.canDeliver(message.getData().get("type"), message.getData().get("bindingId"),
            PushNotifications.binding(this), PushNotifications.configured(), PushNotifications.granted(this))) return;
        String eventId = message.getData().get("eventId");
        if (!PushBridgePolicy.validBinding(eventId)) return;
        PushNotifications.createChannel(this);
        Intent open = new Intent(this, MainActivity.class).setAction(PushNotifications.OPEN_INBOX)
            .setData(Uri.parse("adse://notification/" + eventId))
            .putExtra("adse_notification_event", eventId)
            .putExtra("adse_notification_binding", message.getData().get("bindingId"))
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, PushNotifications.CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("ADSE")
            .setContentText(PushBridgePolicy.notificationTitle(message.getData().get("title")))
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_SOCIAL)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build();
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            try { synchronized(PlayerQuietState.LIVE) {
                if(!PlayerQuietState.LIVE.suppress()) manager.notify(eventId, 2500, notification);
            } }
            catch (SecurityException ignored) { /* Permission can be revoked between the check and posting. */ }
        }
    }
}
