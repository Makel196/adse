package app.adse.couple;

/** Process-local only. Closing/backgrounding ADSE always restores normal push delivery. */
public final class PlayerQuietState {
    public static final PlayerQuietState LIVE = new PlayerQuietState();
    private boolean foreground, quiet;
    public synchronized void foreground(boolean value) { foreground=value; if(!value) quiet=false; }
    public synchronized void reset() { quiet=false; }
    public synchronized boolean set(boolean value) { if(!foreground) return false; quiet=value; return true; }
    public synchronized boolean suppress() { return foreground&&quiet; }
}
