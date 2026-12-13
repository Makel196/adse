package app.adse.couple;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.mediarouter.media.MediaRouter;
import androidx.mediarouter.media.MediaRouteSelector;
import com.google.android.gms.cast.CastDevice;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaSeekOptions;
import com.google.android.gms.cast.MediaStatus;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManager;
import com.google.android.gms.cast.framework.SessionManagerListener;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** One explicitly selected, tagged receiver backend. No network interception or credential forwarding. */
final class NativeSiteCast {
    interface Listener {
        boolean current();
        void status(String status,String message);
        void loaded();
        void state(boolean playing,double position,double rate,double duration,double volume,boolean publish);
        void ended();
        void returned();
    }
    private final Activity activity;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    private final Executor main=command->handler.post(command);
    private CastContext context;
    private SessionManager sessions;
    private MediaRouter router;
    private Attempt attempt;
    private boolean destroyed,initFailed;
    private final List<Attempt> retiring=new ArrayList<>();
    private static final String TAG="adseCastAttempt";
    private final class Attempt {
        final CastLease lease=new CastLease(UUID.randomUUID().toString());
        final SiteCastPolicy.Source source;
        final Listener listener;
        final CastPlaybackFilter filter=new CastPlaybackFilter();
        final long capturedAt=SystemClock.elapsedRealtime();
        String route,deviceId;
        CastSession session,previousOtherSession;
        MediaRouteSelector selector;
        RemoteMediaClient media;
        AlertDialog picker;
        LinearLayout choices;
        boolean selected,loadSent,loadComplete,loadRejected,handedOff,closing,returning,applied,stopConfirmed,detached,searching;
        long commandAt;
        double commandedPosition,commandedRate=1;
        boolean commandedPlaying;
        final Runnable timeout=()->fail(this,loadSent
            ?"TV filmi açamadı. Bağlantı TV’de desteklenmiyor olabilir. Telefonda devam edebilirsin."
            :"TV bağlantısı zaman aşımına uğradı. Aynı Wi-Fi ağında tekrar deneyebilirsin.");
        final Runnable retryConnection=()->resolveSession(this);
        final Runnable stopScan=()->stopScanning(this);
        final Runnable cleanup=()->{ lease.cleanupExpired(); detach(this); };
        final MediaRouter.Callback discovery=new MediaRouter.Callback() {
            @Override public void onRouteAdded(MediaRouter r,MediaRouter.RouteInfo route) { refreshRoutes(Attempt.this); }
            @Override public void onRouteRemoved(MediaRouter r,MediaRouter.RouteInfo route) { refreshRoutes(Attempt.this); }
            @Override public void onRouteChanged(MediaRouter r,MediaRouter.RouteInfo route) { refreshRoutes(Attempt.this); }
        };
        final RemoteMediaClient.Callback callback=new RemoteMediaClient.Callback() {
            @Override public void onStatusUpdated() { observed(Attempt.this); }
            @Override public void onMetadataUpdated() { observed(Attempt.this); }
        };
        final RemoteMediaClient.ProgressListener progress=(position,duration)->observed(this);
        Attempt(SiteCastPolicy.Source source,Listener listener) { this.source=source; this.listener=listener; }
    }
    NativeSiteCast(Activity activity) {
        this.activity=activity;
        try {
            CastContext.getSharedInstance(activity,executor).addOnSuccessListener(main,value->{
                if(destroyed) return;
                context=value; sessions=value.getSessionManager(); sessions.addSessionManagerListener(sessionListener,CastSession.class);
                router=MediaRouter.getInstance(activity);
                if(attempt!=null&&current(attempt)) showPicker(attempt);
            }).addOnFailureListener(main,error->{ if(destroyed) return; initFailed=true; if(attempt!=null) fail(attempt,"Google Play hizmetleri Cast’i başlatamadı. Hizmetleri güncelleyip yeniden deneyebilirsin."); });
        } catch(RuntimeException ignored) { initFailed=true; }
    }
    private boolean current(Attempt a) { return !destroyed&&attempt==a&&a.lease.current(a.listener.current()); }
    boolean active() { return attempt!=null&&attempt.handedOff&&attempt.lease.active(attempt.listener.current()); }
    boolean busy() { return attempt!=null; }
    void choose(SiteCastPolicy.Source source,Listener listener) {
        if(attempt!=null) { if(active()) showConnected(); return; }
        if(!retiring.isEmpty()) { listener.status("error","Önceki TV isteği kapanıyor. Birkaç saniye sonra yeniden deneyebilirsin."); return; }
        Attempt a=new Attempt(source,listener); attempt=a;
        listener.status("opening","Aynı Wi-Fi’deki Google Cast TV’ler aranıyor…");
        handler.postDelayed(a.timeout,45000);
        if(initFailed) fail(a,"Google Cast bu cihazda başlatılamadı. Google Play hizmetlerini kontrol edebilirsin.");
        else if(context!=null) showPicker(a);
    }
    private void showPicker(Attempt a) {
        if(!current(a)||a.picker!=null||router==null) return;
        handler.removeCallbacks(a.timeout);
        LinearLayout panel=panel();
        TextView heading=label("Filmi TV’ye gönder"); heading.setTextSize(16); panel.addView(heading);
        TextView caption=label("Yalnızca video TV’de oynar. Aynı Wi-Fi’deki Google Cast cihazını seç."); panel.addView(caption);
        a.choices=new LinearLayout(activity); a.choices.setOrientation(LinearLayout.VERTICAL);
        panel.addView(a.choices,new LinearLayout.LayoutParams(-1,-2));
        TextView retry=label("TV’leri yeniden ara"); retry.setGravity(android.view.Gravity.CENTER); retry.setMinHeight(dp(48));
        retry.setTextColor(0xFFF6A0BC); retry.setFocusable(true);
        retry.setOnClickListener(v->scan(a)); panel.addView(retry);
        TextView cancel=label("Vazgeç"); cancel.setGravity(android.view.Gravity.CENTER); cancel.setMinHeight(dp(44)); cancel.setBackground(new SiteWatchChrome.SoftDrawable(0xFF382E40,dp(12))); cancel.setOnClickListener(v->{ if(a.picker!=null) a.picker.dismiss(); }); cancel.setClickable(true); cancel.setFocusable(true); panel.addView(cancel,new LinearLayout.LayoutParams(-1,dp(44)));
        a.picker=SiteWatchChrome.panelDialog(activity, panel, dp(18));
        a.picker.setOnDismissListener(dialog->{ a.picker=null; stopScanning(a); if(!a.selected&&current(a)) finish(a,"disconnected","TV seçimi iptal edildi. Telefonda devam edebilirsin.",false); });
        a.picker.show(); style(a.picker);
        scan(a);
    }
    private void scan(Attempt a) {
        if(!current(a)||a.selected||a.picker==null) return;
        stopScanning(a);
        // Use the latest framework selector and explicitly request the default
        // receiver. The selector can still be empty during Cast initialization.
        MediaRouteSelector.Builder routes=new MediaRouteSelector.Builder().addControlCategory(
            CastMediaControlIntent.categoryForCast(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID));
        MediaRouteSelector merged=context.getMergedSelector();
        if(merged!=null) routes.addSelector(merged);
        a.selector=routes.build();
        a.searching=true;
        router.addCallback(a.selector,a.discovery,MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN|
            MediaRouter.CALLBACK_FLAG_REQUEST_DISCOVERY);
        handler.postDelayed(a.stopScan,30000);
        refreshRoutes(a);
    }
    private void stopScanning(Attempt a) {
        handler.removeCallbacks(a.stopScan);
        if(!a.searching) return;
        a.searching=false;
        if(router!=null) router.removeCallback(a.discovery);
        if(current(a)&&a.picker!=null&&!a.selected) refreshRoutes(a);
    }
    private static CastDevice castDevice(MediaRouter.RouteInfo route) {
        return route.getExtras()==null?null:CastDevice.getFromBundle(route.getExtras());
    }
    private static String deviceId(CastDevice device) {
        return device==null||device.getDeviceId()==null||device.getDeviceId().isEmpty()?null:device.getDeviceId();
    }
    private static boolean eligible(Attempt a,MediaRouter.RouteInfo route,CastDevice device) {
        boolean video=device!=null&&device.hasCapability(CastDevice.CAPABILITY_VIDEO_OUT);
        boolean audioOnly=device!=null&&!video&&(device.hasCapability(CastDevice.CAPABILITY_AUDIO_OUT)
            ||device.hasCapability(CastDevice.CAPABILITY_MULTIZONE_GROUP));
        return SiteCastPolicy.videoRoute(route.matchesSelector(a.selector),
            route.isEnabled()&&!route.isDefault()&&!route.isBluetooth(),
            route.getDeviceType()==MediaRouter.RouteInfo.DEVICE_TYPE_TV,
            route.getDeviceType()!=MediaRouter.RouteInfo.DEVICE_TYPE_REMOTE_SPEAKER,video,audioOnly);
    }
    private LinearLayout panel() { LinearLayout panel=new LinearLayout(activity); panel.setOrientation(LinearLayout.VERTICAL); panel.setPadding(dp(18),dp(12),dp(18),dp(14)); return panel; }
    private void style(AlertDialog dialog) { if(dialog.getWindow()!=null) { dialog.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT)); dialog.getWindow().setLayout(Math.min(dp(360),activity.getResources().getDisplayMetrics().widthPixels-dp(32)),-2); } }
    private TextView label(String value) { TextView text=new TextView(activity); text.setText(value); text.setTextColor(0xFFFFF5F8); text.setTextSize(12); text.setPadding(dp(8),dp(8),dp(8),dp(8)); try { text.setTypeface(android.graphics.Typeface.createFromAsset(activity.getAssets(),"Manrope_600SemiBold.ttf")); } catch(RuntimeException ignored) { text.setTypeface(android.graphics.Typeface.DEFAULT); } return text; }
    private void refreshRoutes(Attempt a) {
        if(!current(a)||a.choices==null||a.selected) return;
        a.choices.removeAllViews(); int count=0;
        for(MediaRouter.RouteInfo route:router.getRoutes()) {
            CastDevice device=castDevice(route);
            if(!eligible(a,route,device)) continue;
            if(++count>32) break;
            String name=String.valueOf(route.getName()).replaceAll("[\\p{Cc}\\p{Cf}]",""); if(name.length()>80) name=name.substring(0,80);
            TextView row=label(name.isEmpty()?"Google Cast TV":name); row.setTextSize(14); row.setMinHeight(dp(48)); row.setClickable(true); row.setFocusable(true);
            row.setBackground(new SiteWatchChrome.SoftDrawable(0xFF382E40,dp(12)));
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams item=new LinearLayout.LayoutParams(-1,-2);
            item.bottomMargin=dp(8);
            row.setOnClickListener(view->select(a,route)); a.choices.addView(row,item);
        }
        if(count==0) a.choices.addView(label(a.searching?"Google Cast TV’ler aranıyor…"
            :"TV bulunamadı. Telefonun ve TV’nin aynı Wi-Fi ağında olduğunu ve Google Cast’in açık olduğunu kontrol et."));
    }
    private void select(Attempt a,MediaRouter.RouteInfo route) {
        if(!current(a)||a.selected||!router.getRoutes().contains(route)) return;
        CastDevice device=castDevice(route);
        if(!eligible(a,route,device)) { refreshRoutes(a); return; }
        a.selected=true; a.route=route.getId(); a.deviceId=deviceId(device);
        if(!routeMatches(a)) a.previousOtherSession=sessions.getCurrentCastSession();
        if(a.picker!=null) a.picker.dismiss();
        a.listener.status("opening","Seçtiğin TV’ye bağlanılıyor…");
        handler.postDelayed(a.timeout,30000);
        try {
            router.selectRoute(route);
            resolveSession(a);
        } catch(RuntimeException ignored) { fail(a,"TV bağlantısı açılamadı. Telefonda oynatma devam ediyor."); }
    }
    private void resolveSession(Attempt a) {
        if(!current(a)||!a.selected||a.loadSent) return;
        CastSession session=sessions.getCurrentCastSession();
        if(session!=null&&session.isConnected()) connected(a,session);
        // Route, app metadata and remote client may arrive in different callbacks.
        // Only retry binding the chosen route, never issue a second media load.
        if(current(a)&&!a.loadSent) handler.postDelayed(a.retryConnection,350);
    }
    private final SessionManagerListener<CastSession> sessionListener=new SessionManagerListener<CastSession>() {
        @Override public void onSessionStarting(CastSession session) { Attempt a=attempt; if(a!=null&&current(a)&&a.selected&&routeMatches(a)&&deviceMatches(a,session)) a.session=session; }
        @Override public void onSessionStarted(CastSession session,String id) { Attempt a=attempt; if(a!=null) connected(a,session); }
        @Override public void onSessionResumed(CastSession session,boolean suspended) { Attempt a=attempt; if(a!=null) connected(a,session); }
        @Override public void onSessionStartFailed(CastSession session,int error) { Attempt a=attempt; if(a!=null&&a.selected&&(a.session==session||a.session==null&&routeMatches(a)&&deviceMatches(a,session))) fail(a,"TV’ye bağlanılamadı. Telefonda devam edebilirsin."); }
        @Override public void onSessionResumeFailed(CastSession session,int error) { onSessionStartFailed(session,error); }
        @Override public void onSessionEnded(CastSession session,int error) { Attempt a=attempt; if(a!=null&&a.session==session) { if(a.returning) returned(a); else finish(a,"disconnected","TV bağlantısı kapandı.",a.handedOff); } for(Attempt old:new ArrayList<>(retiring)) if(old.session==session) detach(old); }
        @Override public void onSessionSuspended(CastSession session,int reason) { Attempt a=attempt; if(a!=null&&a.session==session) finish(a,"disconnected","TV bağlantısı kesildi; telefondan yeniden başlatabilirsin.",a.handedOff); }
        @Override public void onSessionEnding(CastSession session) {}
        @Override public void onSessionResuming(CastSession session,String id) {}
    };
    private boolean routeMatches(Attempt a) {
        if(a.route==null||router==null) return false;
        MediaRouter.RouteInfo selected=router.getSelectedRoute();
        return SiteCastPolicy.routeMatches(a.route,selected.getId(),a.deviceId,deviceId(castDevice(selected)));
    }
    private boolean deviceMatches(Attempt a,CastSession session) { CastDevice device=session==null?null:session.getCastDevice(); return device!=null&&a.deviceId!=null&&a.deviceId.equals(device.getDeviceId()); }
    private boolean sameReceiver(Attempt a) { return a.session!=null&&SiteCastPolicy.receiver(a.deviceId,a.session.getCastDevice()==null?null:a.session.getCastDevice().getDeviceId(),CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID,a.session.getApplicationMetadata()==null?null:a.session.getApplicationMetadata().getApplicationId(),a.session.isConnected(),sessions!=null&&sessions.getCurrentCastSession()==a.session); }
    private void connected(Attempt a,CastSession session) {
        if(!current(a)||!a.selected||a.loadSent||!session.isConnected()||sessions.getCurrentCastSession()!=session) return;
        String actual=deviceId(session.getCastDevice());
        String expected=a.deviceId!=null?a.deviceId:deviceId(castDevice(router.getSelectedRoute()));
        if(!SiteCastPolicy.mayBindDevice(expected,actual,routeMatches(a),a.previousOtherSession==session)) return;
        a.session=session; a.deviceId=actual;
        if(!sameReceiver(a)) return;
        a.media=session.getRemoteMediaClient(); if(a.media==null) return;
        handler.removeCallbacks(a.retryConnection);
        handler.removeCallbacks(a.timeout); handler.postDelayed(a.timeout,35000);
        a.media.registerCallback(a.callback); a.media.addProgressListener(a.progress,1000);
        try {
            JSONObject tag=new JSONObject().put(TAG,a.lease.tag);
            MediaInfo info=new MediaInfo.Builder(a.lease.contentId()).setContentUrl(a.source.url)
                .setContentType(a.source.mime).setStreamType(MediaInfo.STREAM_TYPE_BUFFERED)
                .setStreamDuration((long)(a.source.duration*1000)).setCustomData(tag).build();
            a.loadSent=true;
            a.listener.status("opening","Film TV’de hazırlanıyor; telefonda oynatma henüz değişmedi.");
            double cursor=Math.min(a.source.duration,a.source.position+(a.source.playing?Math.max(0,SystemClock.elapsedRealtime()-a.capturedAt)/1000.0*a.source.rate:0));
            a.media.load(new MediaLoadRequestData.Builder().setMediaInfo(info).setAutoplay(false).setCurrentTime((long)(cursor*1000)).build()).setResultCallback(result->{
                if(a.loadComplete) return;
                a.loadComplete=true;
                a.loadRejected=!result.getStatus().isSuccess();
                if(!current(a)) { lateCleanup(a); return; }
                if(!a.lease.acknowledge(a.listener.current(),!a.loadRejected)) { fail(a,"TV filmi yükleyemedi. Bu bağlantı TV’de desteklenmiyor olabilir. Telefonda devam edebilirsin."); return; }
                observed(a);
            });
        } catch(Exception ignored) { a.loadRejected=true; fail(a,"Film TV’ye gönderilemedi. Telefonda oynatma devam ediyor."); }
    }
    private String tag(Attempt a) {
        MediaInfo info=a.media==null?null:a.media.getMediaInfo();
        if(info==null) return null;
        JSONObject value=info.getCustomData();
        return a.lease.mediaTag(value==null?null:value.optString(TAG,null),info.getContentId());
    }
    private boolean owned(Attempt a) { return sameReceiver(a)&&routeMatches(a)&&a.lease.owns(tag(a)); }
    private void observed(Attempt a) {
        if(!current(a)) { cleanupRetired(a); return; }
        // The receiver may clear its metadata before the STOP result arrives.
        if(a.returning&&a.media.getMediaInfo()==null) return;
        if(!owned(a)) { if(a.handedOff) finish(a,"disconnected","TV başka bir içeriğe geçti; ADSE’nin TV kontrolü kapandı.",true); return; }
        MediaStatus media=a.media.getMediaStatus(); if(media==null) return;
        if(media.getPlayerState()==MediaStatus.PLAYER_STATE_IDLE&&media.getIdleReason()==MediaStatus.IDLE_REASON_ERROR) { fail(a,"TV oynatımı kesildi. Bağlantıyı yeniden deneyebilirsin."); return; }
        if(media.getPlayerState()==MediaStatus.PLAYER_STATE_IDLE&&(media.getIdleReason()==MediaStatus.IDLE_REASON_CANCELED||media.getIdleReason()==MediaStatus.IDLE_REASON_INTERRUPTED)) { if(a.returning) returned(a); else finish(a,"disconnected","TV’de oynatma durduruldu.",a.handedOff); return; }
        if(!a.handedOff) {
            // load(autoplay=false) may report BUFFERING first. Wait for a controllable
            // receiver before pausing the phone or the initial Play can be lost.
            if (CastPlaybackFilter.canHandoff(media.getPlayerState()) && a.lease.handoff(a.listener.current(),tag(a))) a.listener.loaded();
            return;
        }
        boolean terminal=media.getPlayerState()==MediaStatus.PLAYER_STATE_IDLE&&media.getIdleReason()==MediaStatus.IDLE_REASON_FINISHED;
        CastPlaybackFilter.Sample queued=a.filter.takeQueued(SystemClock.elapsedRealtime(),media.getPlayerState(),terminal);
        if(queued!=null) {
            apply(queued.playing,Math.min(queued.position,a.source.duration),queued.rate);
            return;
        }
        CastPlaybackFilter.Sample sample=a.filter.sample(SystemClock.elapsedRealtime(),media.getPlayerState(),a.media.getApproximateStreamPosition()/1000.0,media.getPlaybackRate(),terminal);
        MediaInfo info=a.media.getMediaInfo(); double duration=info==null?a.source.duration:info.getStreamDuration()/1000.0,volume=media.getStreamVolume();
        if(!Double.isFinite(duration)||duration<=0||duration>86400) duration=a.source.duration;
        if(sample!=null&&SiteWatchPolicy.media(duration,volume)) a.listener.state(sample.playing,sample.position,sample.rate,duration,volume,sample.publish);
    }
    boolean handoffPaused() {
        Attempt a=attempt; if(a==null||!current(a)||!owned(a)||!a.lease.pauseAcknowledged(a.listener.current(),true)) return false;
        a.handedOff=true; handler.removeCallbacks(a.timeout); return true;
    }
    void connectedStatus() { Attempt a=attempt; if(a!=null&&active()) a.listener.status("connected","Film TV’ye aktarıldı; ortak zaman takip ediliyor."); }
    void apply(boolean playing,double position,double rate) {
        Attempt a=attempt; if(a==null||!active()||!a.lease.canCommand(a.listener.current())||!owned(a)||!SiteWatchPolicy.playback(position,rate)) return;
        long now=SystemClock.elapsedRealtime();
        MediaStatus status=a.media.getMediaStatus(); if(status==null) return;
        if(status.getPlayerState()==MediaStatus.PLAYER_STATE_BUFFERING) {
            a.filter.queue(now,playing,position,rate);
            a.applied=false;
            return;
        }
        a.filter.clearQueued();
        double estimated=a.commandedPosition+(a.commandedPlaying?Math.max(0,now-a.commandAt)/1000.0*a.commandedRate:0);
        if(a.applied&&now-a.commandAt<3000&&a.commandedPlaying==playing&&Math.abs(a.commandedRate-rate)<.01&&Math.abs(position-estimated)<1.5) return;
        boolean seek=Math.abs(a.media.getApproximateStreamPosition()/1000.0-position)>1.5;
        boolean speed=CastPlaybackFilter.changeSpeed(status.getPlayerState(),status.getPlaybackRate(),a.commandedRate,rate);
        boolean transport=(status.getPlayerState()==MediaStatus.PLAYER_STATE_PLAYING||status.getPlayerState()==MediaStatus.PLAYER_STATE_PAUSED)&&a.media.isPlaying()!=playing;
        if(!a.applied||seek||speed||transport) a.filter.apply(now,playing,position,rate);
        a.applied=true;
        if(!seek&&!speed&&!transport) return;
        a.commandAt=now; a.commandedPosition=position; a.commandedPlaying=playing; a.commandedRate=rate;
        try {
            if(speed) a.media.setPlaybackRate(rate);
            if(seek) a.media.seek(new MediaSeekOptions.Builder().setPosition((long)(position*1000)).setResumeState(playing?RemoteMediaClient.RESUME_STATE_PLAY:RemoteMediaClient.RESUME_STATE_PAUSE).build());
            else if(transport) { if(playing) a.media.play(); else a.media.pause(); }
        } catch(RuntimeException ignored) { fail(a,"TV kontrolü iletilemedi. Bağlantıyı yeniden açabilirsin."); }
    }
    void volume(double level) { volume(level,false); }
    void volume(double level,boolean unmute) { Attempt a=attempt; if(a==null||!active()||!a.lease.canCommand(a.listener.current())||!owned(a)||!SiteWatchPolicy.media(0,level)) return; try { a.media.setStreamVolume(level); if(unmute) a.media.setStreamMute(false); } catch(RuntimeException ignored) { fail(a,"TV sesi değiştirilemedi. Bağlantıyı yeniden açabilirsin."); } }
    void showConnected() {
        Attempt a=attempt; if(a==null||!active()||!owned(a)||a.picker!=null) return;
        LinearLayout panel=panel(); TextView heading=label("Film TV’de"); heading.setTextSize(16); panel.addView(heading); panel.addView(label("Oynatma odanın ortak zamanını izliyor. Telefona dönmek diğer kişinin filmini durdurmaz."));
        TextView back=label("Telefonda devam et"); back.setMinHeight(dp(44)); back.setGravity(android.view.Gravity.CENTER); back.setTextColor(0xFF301620); back.setBackground(new SiteWatchChrome.SoftDrawable(0xFFF6A0BC,dp(12))); back.setOnClickListener(v->{ if(!current(a)||!owned(a)) return; if(a.picker!=null) a.picker.dismiss(); disconnect(); }); back.setClickable(true); back.setFocusable(true); panel.addView(back);
        TextView cancel=label("Vazgeç"); cancel.setGravity(android.view.Gravity.CENTER); cancel.setMinHeight(dp(44)); cancel.setOnClickListener(v->{ if(a.picker!=null) a.picker.dismiss(); }); cancel.setClickable(true); cancel.setFocusable(true); panel.addView(cancel);
        a.picker=SiteWatchChrome.panelDialog(activity, panel, dp(18)); a.picker.setOnDismissListener(d->a.picker=null); a.picker.show(); style(a.picker);
    }
    void disconnect() {
        Attempt a=attempt; if(a==null||!active()||!owned(a)||!a.lease.beginReturn(a.listener.current())) return;
        a.returning=true;
        try { a.media.stop().setResultCallback(result->{ if(!current(a)||!a.returning) return; if(result.getStatus().isSuccess()) returned(a); else returnFailed(a); }); }
        catch(RuntimeException ignored) { returnFailed(a); }
    }
    private void returnFailed(Attempt a) { a.returning=false; a.lease.returnFailed(); if(current(a)&&owned(a)) a.listener.status("connected","TV durdurulamadı; TV’de izleme devam ediyor. Telefona dönmeyi yeniden deneyebilirsin."); else fail(a,"TV bağlantısı kesildi. Telefonda yeniden başlatabilirsin."); }
    private void returned(Attempt a) { if(!current(a)||!a.returning) return; a.stopConfirmed=true; Listener listener=a.listener; finish(a,"disconnected","Telefonda devam ediliyor; ortak zaman korunuyor.",false); listener.returned(); }
    private void fail(Attempt a,String message) { if(current(a)) finish(a,"error",message,a.handedOff); }
    private void finish(Attempt a,String status,String message,boolean ended) {
        boolean notify=current(a); a.closing=true; a.lease.retire(); if(attempt==a) attempt=null; handler.removeCallbacks(a.timeout);
        handler.removeCallbacks(a.retryConnection); stopScanning(a);
        if(a.picker!=null) a.picker.dismiss();
        retire(a);
        if(notify) { a.listener.status(status,message); if(ended) a.listener.ended(); }
    }
    private void retire(Attempt a) {
        if(a.media==null) { detach(a); return; }
        if(!retiring.contains(a)) retiring.add(a);
        cleanupRetired(a);
        if(retiring.contains(a)) handler.postDelayed(a.cleanup,60000);
    }
    private void cleanupRetired(Attempt a) {
        if(!a.closing||a.detached) return;
        boolean newer=attempt!=null&&attempt.session==a.session;
        if(a.lease.canStop(tag(a),sameReceiver(a),newer)) {
            sessions.endCurrentSession(true); detach(a);
        } else if(a.stopConfirmed||!a.loadSent||a.loadRejected||a.session==null||sessions==null||sessions.getCurrentCastSession()!=a.session||!a.session.isConnected()||!deviceMatches(a,a.session)||a.session.getApplicationMetadata()!=null&&!CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID.equals(a.session.getApplicationMetadata().getApplicationId())) detach(a);
    }
    private void lateCleanup(Attempt a) {
        if(a.detached&&a.lease.rearmCleanup(sameReceiver(a),attempt!=null)) {
            a.detached=false; retiring.add(a); a.media.registerCallback(a.callback);
            handler.postDelayed(a.cleanup,5000);
            // A late result is not a new cast request. Only inspect status for this retired tag.
            try { a.media.requestStatus().setResultCallback(result->cleanupRetired(a)); }
            catch(RuntimeException ignored) { detach(a); }
        }
        cleanupRetired(a);
    }
    private void detach(Attempt a) { if(a.detached) return; a.detached=true; handler.removeCallbacks(a.timeout); handler.removeCallbacks(a.cleanup); retiring.remove(a); if(a.media!=null) { a.media.unregisterCallback(a.callback); a.media.removeProgressListener(a.progress); } }
    void cancel() { Attempt a=attempt; if(a!=null) finish(a,"disconnected","TV oturumu kapandı.",false); }
    void destroy() { cancel(); destroyed=true; if(sessions!=null) sessions.removeSessionManagerListener(sessionListener,CastSession.class); for(Attempt old:new ArrayList<>(retiring)) cleanupRetired(old); executor.shutdown(); }
    private int dp(int value) { return Math.round(value*activity.getResources().getDisplayMetrics().density); }
}
