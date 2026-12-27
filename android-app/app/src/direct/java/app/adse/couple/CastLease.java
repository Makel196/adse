package app.adse.couple;

/** A media tag identifies only this explicit attempt, never a previously selected TV session. */
public final class CastLease {
    public final String tag;
    private boolean retired,acknowledged,prepared,active,cleanupExpired,cleanupRearmed,returning;
    public CastLease(String tag) { if(!SiteWatchPolicy.uuid(tag)) throw new IllegalArgumentException("Invalid Cast attempt"); this.tag=tag; }
    // CAF can omit customData on status updates. The explicit, attempt-specific
    // content ID is also sufficient, but never accept a conflicting custom tag.
    public String contentId() { return "urn:adse:cast:"+tag; }
    public String mediaTag(String customTag,String contentId) {
        return customTag==null&&contentId().equals(contentId) ? tag : customTag;
    }
    public boolean owns(String mediaTag) { return tag.equals(mediaTag); }
    public boolean current(boolean scopeCurrent) { return !retired&&scopeCurrent; }
    public boolean acknowledge(boolean scopeCurrent,boolean success) { if(!current(scopeCurrent)||acknowledged||!success) return false; acknowledged=true; return true; }
    public boolean handoff(boolean scopeCurrent,String mediaTag) { if(!current(scopeCurrent)||!acknowledged||!owns(mediaTag)||prepared) return false; prepared=true; return true; }
    public boolean pauseAcknowledged(boolean scopeCurrent,boolean paused) { if(!current(scopeCurrent)||!prepared||!paused||active) return false; active=true; return true; }
    public boolean canStop(String mediaTag,boolean sameSession,boolean newerOwner) { return sameSession&&!newerOwner&&owns(mediaTag); }
    public void cleanupExpired() { cleanupExpired=true; }
    public boolean rearmCleanup(boolean sameReceiver,boolean newerAttempt) { if(!retired||!cleanupExpired||cleanupRearmed||!sameReceiver||newerAttempt) return false; cleanupRearmed=true; return true; }
    public boolean active(boolean scopeCurrent) { return current(scopeCurrent)&&active; }
    public boolean beginReturn(boolean scopeCurrent) { if(!active(scopeCurrent)||returning) return false; returning=true; return true; }
    public boolean canCommand(boolean scopeCurrent) { return active(scopeCurrent)&&!returning; }
    public void returnFailed() { if(!retired) returning=false; }
    public void retire() { retired=true; active=false; }
}
