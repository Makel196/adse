package app.adse.couple;

public final class SiteCastChecks {
    private static int checks;
    private static final String FIRST="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",SECOND="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    private static void check(boolean value) { checks++; if(!value) throw new AssertionError("Site Cast check "+checks+" failed"); }
    private static SiteCastPolicy.Source source(String url,String mime,double position,double duration,double rate) { return SiteCastPolicy.source(url,mime,position,duration,rate,true); }
    public static void main(String[] args) {
        for(String mime:new String[]{"video/mp4","video/webm","video/ogg","application/x-mpegURL","application/dash+xml"}) check(source("https://media.example/movie?signature=private",mime,24,7200,1.25)!=null);
        for(String address:new String[]{"", "blob:https://example.org/id","data:video/mp4,a","http://media.example/a.mp4","https://user:password@media.example/a.mp4","https://media.example/a.mp4#part","https://media.example:444/a.mp4","https://localhost/a.mp4","https://LOCALHOST/a.mp4","https://receiver.LOCAL/a.mp4","https://receiver.LOCALHOST/a.mp4","https://127.0.0.1/a.mp4","https://[::1]/a.mp4","https://media.example/"+"x".repeat(4096)}) check(source(address,"video/mp4",0,10,1)==null);
        for(String mime:new String[]{null,"","text/html","video/unknown","video/mp4; headers=private"}) check(source("https://media.example/a.mp4",mime,0,10,1)==null);
        for(String host:new String[]{"youtube.com","m.youtube.com","youtu.be","youtube-nocookie.com","cdn.googlevideo.com","i.ytimg.com","challenges.cloudflare.com","makel196.github.io","private.lan","a.internal","media.localhost","media.invalid","router"})
            check(source("https://"+host+"/clip.mp4","video/mp4",0,90,1)==null);
        check(source("https://media.example/a.mp4","video/mp4",11,10,1).position==10);
        check(source("https://media.example/a.mp4","video/mp4",Double.NaN,10,1)==null);
        check(source("https://media.example/a.mp4","video/mp4",0,0,1)==null);
        check(source("https://media.example/a.mp4","video/mp4",0,10,Double.POSITIVE_INFINITY)==null);
        check(SiteCastPolicy.receiver("chosen-tv","chosen-tv","receiver-app","receiver-app",true,true));
        check(!SiteCastPolicy.receiver("chosen-tv","previous-tv","receiver-app","receiver-app",true,true));
        check(!SiteCastPolicy.receiver("chosen-tv","chosen-tv","receiver-app","foreign-app",true,true));
        check(!SiteCastPolicy.receiver("chosen-tv","chosen-tv","receiver-app","receiver-app",false,true));
        check(!SiteCastPolicy.receiver("chosen-tv","chosen-tv","receiver-app","receiver-app",true,false));
        check(!SiteCastPolicy.receiver(null,"chosen-tv","receiver-app","receiver-app",true,true));
        // Device capabilities and extras can appear after route selection.
        check(SiteCastPolicy.videoRoute(true,true,true,false,false,false));
        check(SiteCastPolicy.videoRoute(true,true,false,true,false,false));
        check(SiteCastPolicy.videoRoute(true,true,false,false,true,false));
        check(!SiteCastPolicy.videoRoute(true,true,false,true,false,true));
        check(!SiteCastPolicy.videoRoute(false,true,true,false,true,false));
        check(!SiteCastPolicy.videoRoute(true,false,true,false,true,false));
        check(!SiteCastPolicy.videoRoute(true,true,false,false,false,false));
        check(SiteCastPolicy.routeMatches("candidate","candidate",null,null));
        check(SiteCastPolicy.routeMatches("candidate","selected","tv","tv"));
        check(!SiteCastPolicy.routeMatches("candidate","candidate","tv","foreign"));
        check(!SiteCastPolicy.routeMatches("candidate","other",null,"tv"));
        check(SiteCastPolicy.mayBindDevice(null,"tv",true,false));
        check(SiteCastPolicy.mayBindDevice("tv","tv",true,true));
        check(!SiteCastPolicy.mayBindDevice(null,"foreign",true,true));
        check(!SiteCastPolicy.mayBindDevice(null,"tv",false,false));
        check(!SiteCastPolicy.mayBindDevice("tv",null,true,false));
        check(!SiteCastPolicy.mayBindDevice("tv","other",true,false));
        String token="a".repeat(32),request="adse://site-watch?action=cast&session="+FIRST+"&token="+token;
        check(SiteWatchPolicy.parse(request,TrustedNavigation.HOME,true,"GET",false,true,true,token)!=null);
        check(SiteWatchPolicy.parse(request,TrustedNavigation.HOME,true,"GET",false,true,false,token)==null);
        check(SiteWatchPolicy.parse(request+"&url=https://media.example/a.mp4",TrustedNavigation.HOME,true,"GET",false,true,true,token)==null);
        check(SiteWatchPolicy.parse(request,"https://www.hdfilmcehennemi.nl/movie/",true,"GET",false,true,true,token)==null);
        CastLease lease=new CastLease(FIRST);
        check(lease.contentId().length()<100);
        check(lease.owns(lease.mediaTag(null,lease.contentId())));
        check(lease.owns(lease.mediaTag(FIRST,null)));
        check(!lease.owns(lease.mediaTag(SECOND,lease.contentId())));
        check(!lease.owns(lease.mediaTag(null,new CastLease(SECOND).contentId())));
        check(!lease.owns(lease.mediaTag(null,null)));
        check(!lease.active(true)); check(!lease.handoff(true,FIRST)); check(!lease.pauseAcknowledged(true,true));
        check(!lease.acknowledge(false,true)); check(!lease.acknowledge(true,false)); check(lease.acknowledge(true,true));
        check(!lease.acknowledge(true,true)); check(!lease.handoff(true,SECOND)); check(lease.handoff(true,FIRST));
        check(!lease.handoff(true,FIRST)); check(!lease.active(true)); check(!lease.pauseAcknowledged(true,false)); check(lease.pauseAcknowledged(true,true));
        check(lease.active(true)); check(!lease.pauseAcknowledged(true,true)); check(!lease.active(false));
        check(lease.canCommand(true)); check(lease.beginReturn(true)); check(lease.active(true)); check(!lease.canCommand(true)); check(!lease.beginReturn(true)); lease.returnFailed(); check(lease.canCommand(true));
        check(lease.canStop(FIRST,true,false)); check(!lease.canStop(SECOND,true,false)); check(!lease.canStop(FIRST,false,false)); check(!lease.canStop(FIRST,true,true));
        lease.retire(); check(!lease.active(true)); check(!lease.acknowledge(true,true)); check(!lease.handoff(true,FIRST)); check(!lease.pauseAcknowledged(true,true));
        check(!lease.beginReturn(true)); lease.returnFailed(); check(!lease.canCommand(true));
        check(lease.canStop(FIRST,true,false)); // Retirement keeps only cleanup ownership of this exact media tag.
        CastLease next=new CastLease(SECOND); check(!next.owns(FIRST)); check(!lease.canStop(SECOND,true,false)); check(next.acknowledge(true,true)); check(next.handoff(true,SECOND)); check(next.pauseAcknowledged(true,true)); check(next.active(true));
        CastLease late=new CastLease(FIRST); check(!late.rearmCleanup(true,false)); late.retire(); check(!late.rearmCleanup(true,false)); late.cleanupExpired();
        check(!late.rearmCleanup(false,false)); check(!late.rearmCleanup(true,true)); check(late.rearmCleanup(true,false)); check(!late.rearmCleanup(true,false));
        check(!late.handoff(true,FIRST)); check(!late.pauseAcknowledged(true,true)); check(late.canStop(FIRST,true,false)); check(!late.canStop(SECOND,true,false));
        check(!CastPlaybackFilter.canHandoff(CastPlaybackFilter.BUFFERING) && !CastPlaybackFilter.canHandoff(CastPlaybackFilter.IDLE));
        check(CastPlaybackFilter.canHandoff(CastPlaybackFilter.PLAYING) && CastPlaybackFilter.canHandoff(CastPlaybackFilter.PAUSED));
        CastPlaybackFilter filter=new CastPlaybackFilter(); filter.apply(0,true,60,1.25);
        check(!CastPlaybackFilter.changeSpeed(CastPlaybackFilter.PAUSED,0,1.25,1.25));
        check(CastPlaybackFilter.changeSpeed(CastPlaybackFilter.PAUSED,0,1,1.25));
        check(CastPlaybackFilter.changeSpeed(CastPlaybackFilter.PLAYING,1.5,1,1));
        filter.queue(10,true,130,1); filter.queue(20,false,140,1.25);
        check(filter.takeQueued(30,CastPlaybackFilter.BUFFERING,false)==null);
        CastPlaybackFilter.Sample queuedPause=filter.takeQueued(1040,CastPlaybackFilter.PLAYING,false);
        check(!queuedPause.playing&&queuedPause.position==140&&queuedPause.rate==1.25&&!queuedPause.publish);
        check(filter.takeQueued(1500,CastPlaybackFilter.PAUSED,false)==null);
        filter.queue(1000,true,45,1.5);
        CastPlaybackFilter.Sample queuedPlay=filter.takeQueued(3000,CastPlaybackFilter.PAUSED,false);
        check(queuedPlay.playing&&queuedPlay.position==48&&queuedPlay.rate==1.5&&!queuedPlay.publish);
        filter.queue(3000,true,60,1);
        check(filter.takeQueued(4000,CastPlaybackFilter.IDLE,true)==null);
        check(filter.takeQueued(5000,CastPlaybackFilter.PLAYING,false)==null);
        filter.queue(5000,false,60,1); filter.clearQueued();
        check(filter.takeQueued(5500,CastPlaybackFilter.PLAYING,false)==null);
        check(filter.sample(100,CastPlaybackFilter.BUFFERING,0,1,false)==null);
        check(filter.sample(100,0,60,1.25,false)==null); check(filter.sample(100,99,60,1.25,false)==null);
        check(filter.sample(200,CastPlaybackFilter.PAUSED,0,1,false)==null);
        CastPlaybackFilter.Sample echo=filter.sample(300,CastPlaybackFilter.PLAYING,60.375,1.25,false); check(echo!=null&&!echo.publish&&echo.playing);
        CastPlaybackFilter.Sample progress=filter.sample(1300,CastPlaybackFilter.PLAYING,61.625,1.25,false); check(progress!=null&&!progress.publish);
        CastPlaybackFilter.Sample remotePause=filter.sample(1400,CastPlaybackFilter.PAUSED,61.7,1.25,false); check(remotePause!=null&&remotePause.publish&&!remotePause.playing);
        CastPlaybackFilter.Sample paused=filter.sample(1500,CastPlaybackFilter.PAUSED,61.7,0,false); check(paused!=null&&!paused.publish&&!paused.playing&&paused.rate==1.25);
        filter.apply(2000,true,100,1); check(filter.sample(2100,CastPlaybackFilter.BUFFERING,61,1,false)==null);
        CastPlaybackFilter.Sample timeout=filter.sample(5100,CastPlaybackFilter.PAUSED,61,1,false); check(timeout!=null&&timeout.publish&&!timeout.playing);
        filter.apply(6000,true,7100,1); CastPlaybackFilter.Sample ended=filter.sample(6100,CastPlaybackFilter.IDLE,7200,1,true); check(ended!=null&&ended.publish&&!ended.playing);
        System.out.println("Native Site Cast policy/lease/playback checks: "+checks);
    }
}
