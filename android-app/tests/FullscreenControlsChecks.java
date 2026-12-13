package app.adse.couple;

public final class FullscreenControlsChecks {
    private static int checks;
    private static void check(boolean value) { checks++; if(!value) throw new AssertionError("Fullscreen controls check " + checks + " failed"); }
    private static FullscreenControls playing(long now) {
        FullscreenControls controls=new FullscreenControls(); controls.activate(now); controls.update(now,true,true,false); return controls;
    }
    public static void main(String[] args) {
        FullscreenControls c=new FullscreenControls();
        c.update(0,true,true,false); check(!c.active()&&!c.visible()&&c.remaining(0)==-1);
        c=playing(100); check(c.active()&&c.visible()&&c.remaining(100)==3000);
        c.update(1100,true,true,false); check(c.remaining(1100)==2000); // Metadata ticks cannot postpone hiding forever.
        c.tick(3099); check(c.visible()); c.tick(3100); check(!c.visible()&&c.remaining(3100)==-1);
        c.reveal(4000); check(c.visible()&&c.remaining(4000)==3000);
        c.tick(6999); check(c.visible()); c.tick(7000); check(!c.visible());
        c.update(8000,true,false,false); check(c.visible()&&c.remaining(8000)==-1);
        c.tick(80000); check(c.visible()); // Paused controls remain available without a timeout.
        c.update(81000,true,true,false); check(c.remaining(81000)==3000);
        c.tick(84000); check(!c.visible());
        c.update(85000,false,true,false); check(c.visible()&&c.remaining(85000)==-1); // Not-ready/focus-lost presentation must not hide.
        c.update(86000,true,true,false); check(c.remaining(86000)==3000);
        c.update(87000,true,true,true); check(c.visible()&&c.remaining(87000)==-1); // Error, drag or accessibility focus holds the controls.
        c.tick(99999); check(c.visible());
        c.update(100000,true,true,false); check(c.remaining(100000)==3000);
        c.tick(103000); check(!c.visible());
        c.update(104000,true,true,true); check(c.visible()); // New blocking state reveals an already-hidden panel.
        c.deactivate(); check(!c.active()&&!c.visible()&&c.remaining(104000)==-1);
        c.tick(999999); c.reveal(999999); check(!c.visible()); // A retired timer/reveal cannot resurrect a closed surface.
        c=playing(0); c.deactivate(); c.activate(2500); c.update(2500,true,true,false);
        c.tick(3000); check(c.visible()&&c.remaining(3000)==2500); // An old fullscreen deadline cannot hide the newly entered surface.
        c.reveal(3500); check(c.remaining(3500)==3000);
        c.tick(5500); check(c.visible()); c.tick(6500); check(!c.visible());
        System.out.println("Fullscreen controls checks: "+checks);
    }
}
