package app.adse.couple;

/** Coalesce unopened taps; a stale JavaScript callback cannot consume a new tap. */
public final class NotificationTapQueue {
    private long sequence;
    private long pending;
    private String eventId;
    private String bindingId;
    public void enqueue() { enqueue(null, null); }
    public void enqueue(String event, String binding) {
        pending = ++sequence;
        eventId = PushBridgePolicy.validBinding(event) ? event : null;
        bindingId = PushBridgePolicy.validBinding(binding) ? binding : null;
    }
    public long pending() { return pending; }
    public String eventId() { return eventId; }
    public String bindingId() { return bindingId; }
    public void delivered(long request) {
        if (request != 0 && pending == request) { pending = 0; eventId = null; bindingId = null; }
    }
}
