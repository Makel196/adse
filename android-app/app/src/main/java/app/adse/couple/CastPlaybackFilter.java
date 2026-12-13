package app.adse.couple;

/** Receiver buffering and command echoes must not become new room transport intents. */
public final class CastPlaybackFilter {
    public static final int IDLE=1,PLAYING=2,PAUSED=3,BUFFERING=4;
    public static boolean canHandoff(int state) { return state==PLAYING || state==PAUSED; }
    public static boolean changeSpeed(int state,double reported,double previous,double requested) {
        // A paused receiver often reports zero even though its previous rate is unchanged.
        double actual=state==PAUSED&&reported==0 ? previous : reported;
        return Math.abs(actual-requested)>.01;
    }
    public static final class Sample {
        public final boolean playing,publish;
        public final double position,rate;
        private Sample(boolean playing,double position,double rate,boolean publish) { this.playing=playing; this.position=position; this.rate=rate; this.publish=publish; }
    }
    private boolean playing,seen,expected;
    private double position,rate=1;
    private long at,until;
    private Sample queued;
    private long queuedAt;
    /** Replace outdated room commands while the receiver buffers. */
    public void queue(long now,boolean playing,double position,double rate) {
        queued=new Sample(playing,position,rate,false);
        queuedAt=now;
    }
    public void clearQueued() { queued=null; }
    public Sample takeQueued(long now,int state,boolean terminal) {
        if(terminal) queued=null;
        if(queued==null||!canHandoff(state)) return null;
        Sample next=queued; queued=null;
        double elapsed=next.playing?Math.max(0,now-queuedAt)/1000.0*next.rate:0;
        return new Sample(next.playing,next.position+elapsed,next.rate,false);
    }
    public void apply(long now,boolean playing,double position,double rate) { this.playing=playing; this.position=position; this.rate=rate; at=now; until=now+3000; expected=true; seen=true; }
    public Sample sample(long now,int state,double position,double rate,boolean terminal) {
        if (rate==0 && (state==PAUSED || terminal)) rate=this.rate;
        if(!SiteWatchPolicy.playback(position,rate)||!terminal&&!canHandoff(state)) return null;
        boolean next=state==PLAYING&&!terminal;
        double estimated=this.position+(playing?Math.max(0,now-at)/1000.0*this.rate:0);
        boolean matches=next==playing&&Math.abs(rate-this.rate)<.01&&Math.abs(position-estimated)<2;
        if(expected&&!terminal) {
            if(!matches&&now<until) return null;
            expected=false;
            if(matches) { this.position=position; this.rate=rate; playing=next; at=now; return new Sample(next,position,rate,false); }
        }
        boolean publish=terminal||seen&&(!matches);
        this.position=position; this.rate=rate; playing=next; at=now; seen=true;
        return new Sample(next,position,rate,publish);
    }
}
