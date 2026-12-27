package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.Locale;

/** Private, explicit selected-video transfer. Never used to fetch, persist or publish an address. */
public final class SiteCastPolicy {
    public static final int MAX_REPLY=6144;
    private SiteCastPolicy() {}
    // Some Android TV providers fill CastDevice and its capabilities only after selection.
    // Keep the discovery list independent of session hydration, but never list audio-only devices.
    static boolean videoRoute(boolean castRoute,boolean selectable,boolean television,
                              boolean notSpeaker,boolean videoOut,boolean audioOnlyOrGroup) {
        return castRoute&&selectable&&(videoOut||television||notSpeaker&&!audioOnlyOrGroup);
    }
    static boolean routeMatches(String chosenRoute,String selectedRoute,String chosenDevice,
                                String selectedDevice) {
        if(chosenRoute==null||selectedRoute==null) return false;
        if(chosenDevice!=null&&selectedDevice!=null) return chosenDevice.equals(selectedDevice);
        return chosenRoute.equals(selectedRoute);
    }
    static boolean mayBindDevice(String selectedDevice,String connectedDevice,
                                 boolean selectedRouteMatches,boolean previousOtherSession) {
        if(!selectedRouteMatches||connectedDevice==null||connectedDevice.isEmpty()) return false;
        return selectedDevice==null ? !previousOtherSession : selectedDevice.equals(connectedDevice);
    }
    public static boolean receiver(String selectedDevice,String actualDevice,String expectedApp,String actualApp,boolean connected,boolean sameSession) {
        return connected&&sameSession&&selectedDevice!=null&&!selectedDevice.isEmpty()&&selectedDevice.equals(actualDevice)&&expectedApp!=null&&expectedApp.equals(actualApp);
    }
    public static final class Source {
        public final String url,mime;
        public final double position,duration,rate;
        public final boolean playing;
        private Source(String url,String mime,double position,double duration,double rate,boolean playing) { this.url=url; this.mime=mime; this.position=position; this.duration=duration; this.rate=rate; this.playing=playing; }
    }
    public static Source source(String url,String mime,double position,double duration,double rate,boolean playing) {
        if(url==null||url.length()>4096||!SiteWatchPolicy.playback(position,rate)||!SiteWatchPolicy.media(duration,1)||duration<=0||
            !Arrays.asList("video/mp4","video/webm","video/ogg","application/x-mpegURL","application/dash+xml").contains(mime)) return null;
        try {
            URI uri=new URI(url); String host=uri.getHost(); if(host!=null) host=host.toLowerCase(Locale.ROOT);
            if(!"https".equals(uri.getScheme())||host==null||uri.getRawUserInfo()!=null||uri.getRawFragment()!=null||
                uri.getPort()!=-1&&uri.getPort()!=443||!SiteWatchPolicy.playerHost(host)) return null;
            return new Source(url,mime,Math.min(position,duration),duration,rate,playing);
        } catch(URISyntaxException ignored) { return null; }
    }
}
