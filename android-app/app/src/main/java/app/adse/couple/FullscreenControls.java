package app.adse.couple;

/** Local presentation state, with a monotonic clock supplied by its owner. */
public final class FullscreenControls {
    public static final long HIDE_AFTER_MS = 3000;
    private boolean active, ready, playing, blocked, visible, manualHidden;
    private long deadline = -1;
    private boolean eligible() { return active && ready && playing && !blocked; }
    public void activate(long now) { active = true; visible = true; manualHidden = false; deadline = eligible() ? now + HIDE_AFTER_MS : -1; }
    public void update(long now, boolean ready, boolean playing, boolean blocked) {
        boolean before = eligible();
        this.ready = ready; this.playing = playing; this.blocked = blocked;
        if (!active) { visible = false; manualHidden = false; deadline = -1; }
        else if (!ready || blocked) { visible = true; manualHidden = false; deadline = -1; }
        else if (manualHidden) { visible = false; deadline = -1; }
        else if (!playing) { visible = true; deadline = -1; }
        else if (!before && visible) deadline = now + HIDE_AFTER_MS;
    }
    public void hide() { if (active && ready && !blocked) { manualHidden = true; visible = false; deadline = -1; } }
    public void reveal(long now) { if (active) { manualHidden = false; visible = true; deadline = eligible() ? now + HIDE_AFTER_MS : -1; } }
    public void tick(long now) { if (eligible() && visible && deadline >= 0 && now >= deadline) { visible = false; deadline = -1; } }
    public void deactivate() { active = false; visible = false; manualHidden = false; deadline = -1; ready = false; playing = false; blocked = false; }
    public boolean active() { return active; }
    public boolean visible() { return visible; }
    public long remaining(long now) { return eligible() && visible && deadline >= 0 ? Math.max(0, deadline - now) : -1; }
}
