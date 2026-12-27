package app.adse.couple;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.view.Gravity;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONObject;

/** Experimental local HTMLVideo adapter, isolated from the authenticated ADSE view. */
public final class SiteWatchController {
    public interface Listener {
        boolean current(int generation, String nonce);
        void event(String type, JSONObject detail, int generation);
        boolean quiet();
        void toggleQuiet();
    }
    private final Activity activity;
    private final FrameLayout root;
    private final WebView primary;
    private final VideoFullscreen fullscreen;
    private final NativeSiteCast cast;
    private final Listener listener;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Map<String, Frame> frames = new LinkedHashMap<>();
    private final Set<String> retired = new HashSet<>();
    private volatile WebView view;
    private SiteWatchChrome.ClipFrame overlay;
    private SiteWatchChrome chrome;
    private ScriptHandler script;
    private ScriptHandler selectedScript;
    private SiteWatchPolicy.Target selectedTarget;
    private String observerSource;
    private static final String SELECTED_PLAYER = "adseSelectedPlayer";
    private SiteWatchPolicy.Request opened;
    private String viewerGeneration, mainNonce, status = "closed", message = "Film penceresi kapalı.";
    private int mainGeneration, sequence, commandSerial;
    private Frame active;
    private Frame shell;
    private SiteWatchPolicy.Layout layout;
    private SiteWatchPolicy.Placement placement;
    private boolean firstPlayed, playerFocused, shellFocused, focusAttempted, localExpanded, dark;
    private int focusSerial;
    private double duration, volume=1, position, rate=1;
    private long sampledAt;
    private boolean playing;
    private String presentation="page";
    private boolean topStarted, localStarted;
    private CastRequest castRequest;
    private final Runnable timeout = () -> { if (view != null && active == null) status("unsupported", "Bu oynatıcıda ortak kontrol doğrulanamadı. Her film desteklenmeyebilir."); };
    private final Runnable focusTimeout = () -> { if (focusSerial!=0) restorePage("Bu oynatıcı ADSE görünümüne geçemedi. Site görünümünde devam edebilirsin."); };
    private final Runnable chromeTick = new Runnable() { @Override public void run() { if(view!=null&&localExpanded) { updateChrome(); handler.postDelayed(this,1000); } } };
    private static final class Frame {
        final String origin, document;
        JavaScriptReplyProxy proxy;
        long lastMessage;
        JSONObject pending;
        Runnable pendingTask;
        Frame(String origin, String document, JavaScriptReplyProxy proxy) { this.origin = origin; this.document = document; this.proxy = proxy; }
    }
    private static final class CastRequest {
        final WebView player;
        final SiteWatchPolicy.Request opened;
        final Frame frame;
        final Frame shell;
        final int generation;
        final String nonce;
        int sourceSerial, pauseSerial;
        boolean backend, connected, closed;
        Runnable timeout;
        CastRequest(WebView player,SiteWatchPolicy.Request opened,Frame frame,Frame shell,int generation,String nonce,int serial) {
            this.player=player; this.opened=opened; this.frame=frame; this.shell=shell; this.generation=generation; this.nonce=nonce; sourceSerial=serial;
        }
    }
    public SiteWatchController(Activity activity, FrameLayout root, WebView primary, VideoFullscreen fullscreen, NativeSiteCast cast, Listener listener) {
        this.activity = activity; this.root = root; this.primary=primary; this.fullscreen = fullscreen; this.cast=cast; this.listener = listener;
    }
    public boolean isOpen() { return view != null; }
    public void theme(boolean dark) { this.dark=dark; if(chrome!=null) chrome.theme(dark); }
    /** Only MainActivity's exact-origin, main-frame WebMessageListener calls this method. */
    public void layout(String text,int generation,String nonce) {
        if(opened==null||view==null||generation!=mainGeneration||!mainNonce.equals(nonce)||!listener.current(generation,nonce)||!SiteWatchPolicy.layoutJson(text)) return;
        try {
            JSONObject value=new JSONObject(text);
            String[] names={"session","token","x","y","width","height","clipX","clipY","clipWidth","clipHeight","viewportWidth","viewportHeight","visible","canControl"};
            if(value.length()!=names.length||!opened.session.equals(value.opt("session"))||!nonce.equals(value.opt("token"))||!(value.opt("visible") instanceof Boolean)||!(value.opt("canControl") instanceof Boolean)) return;
            double[] values=new double[10];
            for(int i=0;i<10;i++) { Object number=value.opt(names[i+2]); if(!(number instanceof Number)) return; values[i]=((Number)number).doubleValue(); }
            SiteWatchPolicy.Layout next=SiteWatchPolicy.layout(values,value.getBoolean("visible"),value.getBoolean("canControl"));
            if(next==null) return;
            layout=next; updateChrome();
            if("player".equals(presentation)) applyDock(); else tryFocus();
        } catch(org.json.JSONException ignored) { /* Layout is a finite current-page hint, never a navigation command. */ }
    }
    public void handle(SiteWatchPolicy.Request request, int generation, String nonce) {
        if ("open".equals(request.action)) { open(request, generation, nonce); return; }
        if (opened == null || !request.session.equals(opened.session) || generation != mainGeneration || !nonce.equals(mainNonce)) return;
        if ("close".equals(request.action)) close(true);
        else if ("status".equals(request.action)) status(status, message);
        else if ("volume".equals(request.action) && active!=null) changeVolume(request.value, request.unmute && localStarted);
        else if ("fullscreen".equals(request.action)) toggleFullscreen();
        else if ("cast".equals(request.action)) chooseCast();
        else if ("apply".equals(request.action) && active != null && listener.current(mainGeneration, mainNonce)) {
            // Receiving the host's timeline does not unlock a guest's WebView. In
            // particular a seek or pause at metadata time may strand a first Play.
            if (!localStarted) return;
            if (active.pendingTask != null) handler.removeCallbacks(active.pendingTask);
            active.pendingTask = null; active.pending = null;
            if (++commandSerial > 2147483600) { close(true); return; }
            playing=request.playing; position=request.position; rate=request.rate; sampledAt=SystemClock.elapsedRealtime(); updateChrome();
            if(castBackend()) cast.apply(playing,position,rate);
            else if(castRequest==null||castRequest.pauseSerial==0) {
                command(active, "rate", request.rate); command(active, "seek", request.position);
                command(active, request.playing ? "play" : "pause", null);
            }
        }
    }
    /** For a direct media link, retain Android's user-gesture gate and give the video a document of its own. */
    private static WebResourceResponse directVideo(String url) {
        String html = "<!doctype html><html lang=\"tr\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            + "<meta name=\"referrer\" content=\"no-referrer\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; media-src https:; style-src 'unsafe-inline'\">"
            + "<title>ADSE</title><style>body{background:black;margin:0}video{width:100%;height:100vh;object-fit:contain}</style>"
            + "<video aria-label=\"Videoyu başlat\" controls playsinline preload=\"metadata\" src=\"" + TextUtils.htmlEncode(url) + "\"></video></html>";
        return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void open(SiteWatchPolicy.Request request, int generation, String nonce) {
        final SiteWatchPolicy.Target target = new SiteWatchPolicy.Target(request.url,null);
        if (request != opened) autoEmbeds.reset();
        int lastSequence = request == opened ? sequence : 0;
        SiteWatchPolicy.Layout lastLayout = request == opened ? layout : null;
        close(false);
        opened = request; mainGeneration = generation; mainNonce = nonce;
        viewerGeneration = UUID.randomUUID().toString().replace("-", "");
        sequence = lastSequence; commandSerial = 0; topStarted = false; localStarted = false;
        firstPlayed=false; playerFocused=false; shellFocused=false; focusAttempted=false; focusSerial=0; localExpanded=false;
        presentation="page"; duration=0; volume=1; position=0; rate=1; playing=false; layout=lastLayout; placement=null;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            status("unsupported", "Android System WebView'ı Play Store'dan güncelleyip ADSE'yi yeniden aç. Bu sürüm ayrı film penceresini desteklemiyor.");
            status("closed", message); opened = null; return;
        }
        overlay = new SiteWatchChrome.ClipFrame(activity); overlay.setBackgroundColor(Color.BLACK);
        final WebView player = new WebView(activity); view = player;
        // Native fullscreen owns its controls; disabled-child fallthrough must not toggle the site.
        player.setOnTouchListener((browser,event)->view==player&&localExpanded);
        try { WebViewCompat.setProfile(player, "ADSESiteWatch"); }
        catch (RuntimeException ignored) { errorAndClose("Ayrı film profili açılamadı. Android System WebView'ı Play Store'dan güncelleyip ADSE'yi yeniden aç."); return; }
        player.setBackgroundColor(Color.BLACK);
        WebSettings settings = player.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); settings.setSafeBrowsingEnabled(true); settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false); settings.setSupportMultipleWindows(true); settings.setGeolocationEnabled(false);
        WebViewCompat.getProfile(player).getCookieManager().setAcceptThirdPartyCookies(player, false);
        chrome = new SiteWatchChrome(activity,()->close(true),()->{
            if (view != player || opened == null || !listener.current(mainGeneration, mainNonce)) return;
            chrome.retry(false);
            status("opening", "Film sayfası yeniden açılıyor…");
            armReadinessTimeout();
            player.loadUrl(target.pageUrl);
        },()->fullscreen.hide(player),()->control("toggle",null),seconds->control("seek",seconds),level->changeVolume(level,true),speed->control("rate",speed),()->{
            if(view==player&&localExpanded&&listener.current(mainGeneration,mainNonce)) chooseCast();
        },()->{
            if(view==player&&localExpanded&&listener.current(mainGeneration,mainNonce)) listener.toggleQuiet();
        },()->control("sync",null));
        chrome.onDock(this::retryDock);
        chrome.theme(dark);
        if (!target.legacy && !target.direct) chrome.siteHost(Uri.parse(target.pageOrigin).getHost());
        player.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest permission) { permission.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) { callback.invoke(origin, false, false); }
            @Override public boolean onShowFileChooser(WebView browser, ValueCallback<Uri[]> callback, FileChooserParams parameters) { callback.onReceiveValue(null); return true; }
            @Override public boolean onCreateWindow(WebView browser, boolean dialog, boolean gesture, android.os.Message result) { return false; }
            @Override public void onShowCustomView(View custom, CustomViewCallback callback) {
                fullscreen.show(player, custom, callback, () -> view == player && active != null && listener.current(mainGeneration, mainNonce));
                if(fullscreen.isShowing()) { presentation="fullscreen"; status(status,message); }
            }
            @Override public void onHideCustomView() { fullscreen.hide(player); }
        });
        player.setDownloadListener((url, agent, disposition, mime, length) -> { if (view == player) status("unsupported", "Film penceresi dosya indirme veya dış bağlantı açmaz."); });
        player.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView browser, WebResourceRequest navigation) {
                if (view != player) return true;
                boolean allowed = target.navigation(navigation.getUrl().toString(), navigation.isForMainFrame());
                if (!allowed && active == null) status("unsupported", "Bu oynatıcı bağlantısı ortak kontrol için desteklenmiyor.");
                return !allowed;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView browser, WebResourceRequest resource) {
                String address = resource.getUrl().toString();
                if (view == player && target.direct && resource.isForMainFrame() && target.pageUrl.equals(address)) return directVideo(target.url);
                boolean allowed = view == player && SiteWatchPolicy.resource(address);
                if (resource.isForMainFrame()) allowed &= target.navigation(address, true);
                for (Map.Entry<String, String> header : resource.getRequestHeaders().entrySet()) if ("Sec-Fetch-Dest".equalsIgnoreCase(header.getKey()) &&
                    ("iframe".equals(header.getValue()) || "document".equals(header.getValue()))) allowed &= target.navigation(address, resource.isForMainFrame());
                return allowed ? null : new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView browser, String url, android.graphics.Bitmap icon) {
                if (view != player) return;
                if (!target.navigation(url, true)) { errorAndClose("Film sayfası değişti. ADSE'den yeniden açabilirsin."); return; }
                if (topStarted) {
                    clearSelectedPlayer(player);
                    if (!retirePageFrames()) return;
                }
                topStarted = true;
                if (chrome != null) chrome.retry(false);
                status("opening", "Film sayfası yükleniyor. Oynatıcı hazır olunca bu telefonda Oynat'a dokun.");
                armReadinessTimeout();
            }
            @Override public void onReceivedSslError(WebView browser, SslErrorHandler failure, SslError error) { failure.cancel(); if (view == player) errorAndClose("Film sayfasının güvenli bağlantısı doğrulanamadı."); }
            @Override public void onReceivedError(WebView browser, WebResourceRequest failed, WebResourceError error) {
                if (view != player || !failed.isForMainFrame()) return;
                if (error.getErrorCode() == WebViewClient.ERROR_FAILED_SSL_HANDSHAKE) { errorAndClose("Film sayfasının güvenli bağlantısı kurulamadı."); return; }
                recoverablePageError("Film sitesine bağlanılamadı (kod " + error.getErrorCode() + "). İnternetini kontrol edip Yeniden dene'ye dokun.", "Bağlantı hatası · " + error.getErrorCode());
            }
            @Override public void onReceivedHttpError(WebView browser, WebResourceRequest failed, WebResourceResponse response) {
                if (view == player && failed.isForMainFrame() && response.getStatusCode() >= 400) recoverablePageError("Film sitesi HTTP " + response.getStatusCode() + " yanıtı verdi. Sayfadaki adımları kontrol edebilir veya Yeniden dene'ye dokunabilirsin.", "Film sitesi · HTTP " + response.getStatusCode());
            }
            @Override public boolean onRenderProcessGone(WebView browser, android.webkit.RenderProcessGoneDetail detail) { if (view == player) errorAndClose("Film oynatıcısı kapandı. Yeniden açabilirsin."); return true; }
        });
        try {
            Set<String> origins = target.bridgeOrigins();
            WebViewCompat.addWebMessageListener(player, "adseSitePlayer", origins, (browser, payload, origin, mainFrame, reply) -> {
                if (view != player || payload.getType() != WebMessageCompat.TYPE_STRING || !target.accepts(origin.toString(),mainFrame) ||
                    !mainFrame && selectedTarget != null ||
                    !listener.current(mainGeneration, mainNonce)) return;
                receive(payload.getData(), origin.toString(), mainFrame, reply, selectedTarget != null ? selectedTarget : target);
            });
            try (InputStream input = activity.getAssets().open("site-watch-observer.js"); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) { if (output.size() + count > 49152) throw new java.io.IOException(); output.write(buffer, 0, count); }
                observerSource = new String(output.toByteArray(), StandardCharsets.UTF_8)
                    .replace("__ADSE_GENERATION__", viewerGeneration);
            }
            script = WebViewCompat.addDocumentStartJavaScript(player, observer(target), origins);
            FrameLayout.LayoutParams content = new FrameLayout.LayoutParams(-1, -1); content.topMargin = dp(108);
            overlay.addView(player, content); overlay.addView(chrome.page, new FrameLayout.LayoutParams(-1, dp(108)));
            FrameLayout.LayoutParams controls=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM); overlay.addView(chrome.fullscreenPanel,controls); chrome.fullscreenPanel.setVisibility(View.GONE);
            overlay.addView(chrome.fullscreenTransport,new FrameLayout.LayoutParams(-1,-2,Gravity.CENTER));
            overlay.addView(chrome.fullscreenTop,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
            root.addView(overlay, new FrameLayout.LayoutParams(-1, -1));
            status("opening", "Film penceresi açılıyor. Her telefonda oynatıcıdan başlat; tam ekran bu telefona özeldir.");
            armReadinessTimeout(); player.loadUrl(target.pageUrl);
        } catch (Exception ignored) { errorAndClose("Bu cihazda ortak site oynatıcısı başlatılamadı."); }
    }
    private String observer(SiteWatchPolicy.Target target) {
        boolean child = target.embed != null;
        return observerSource.replace("__ADSE_PAGE_ORIGIN__", target.legacy && !child ? "" : target.pageOrigin)
            .replace("__ADSE_EMBED_ORIGIN__", child ? target.embed : "")
            .replace("__ADSE_PLAYER_ONLY__", child ? "selected" : "");
    }
    /** A site can swap sources back and forth, but an embed that never plays must not reload forever. */
    private final SiteWatchPolicy.AutoEmbeds autoEmbeds = new SiteWatchPolicy.AutoEmbeds();
    private void clearSelectedPlayer(WebView player) {
        if (selectedTarget == null) return;
        selectedTarget = null;
        try { if (selectedScript != null) selectedScript.remove(); }
        catch (RuntimeException ignored) { /* Departed renderer. */ }
        selectedScript = null;
        try { WebViewCompat.removeWebMessageListener(player, SELECTED_PLAYER); }
        catch (RuntimeException ignored) { /* Departed renderer. */ }
        if (chrome != null) chrome.siteAction("",null);
    }
    private void selectEmbed(WebView player, String document, JavaScriptReplyProxy picker, String origin) {
        if (view != player || opened == null || selectedTarget != null || !"page".equals(presentation) ||
            !listener.current(mainGeneration, mainNonce) || !SiteWatchPolicy.embedOrigin(origin)) return;
        // Install the adapter for this one chosen origin before the shell refreshes
        // its iframe. Reloading the film page would reset the site's source picker.
        final SiteWatchPolicy.Target choice = new SiteWatchPolicy.Target(opened.url, origin);
        final Set<String> origins = Collections.singleton(origin);
        try {
            selectedTarget = choice;
            WebViewCompat.addWebMessageListener(player, SELECTED_PLAYER, origins, (browser, payload, from, main, reply) -> {
                if (view != player || selectedTarget != choice || main || payload.getType() != WebMessageCompat.TYPE_STRING ||
                    !choice.accepts(from.toString(),false) || !listener.current(mainGeneration,mainNonce)) return;
                receive(payload.getData(), from.toString(), false, reply, choice);
            });
            selectedScript = WebViewCompat.addDocumentStartJavaScript(player, observer(choice), origins);
            if (!retirePageFrames() || !nextCommand()) return;
            chrome.siteAction("Siteye dön", () -> {
                if (view != player || opened == null || !listener.current(mainGeneration,mainNonce)) return;
                // The viewer asked for the site itself, so leave its players alone from here on.
                autoEmbeds.stop();
                open(opened,mainGeneration,mainNonce);
            });
            status("opening","Seçtiğin oynatıcı hazırlanıyor. Açılınca bu telefonda Oynat’a dokun.");
            armReadinessTimeout();
            picker.postMessage(new JSONObject().put("generation",viewerGeneration).put("document",document)
                .put("serial",commandSerial).put("command","select-embed").put("origin",origin).toString());
        } catch (RuntimeException | org.json.JSONException ignored) {
            clearSelectedPlayer(player);
            status("unsupported","Bu oynatıcı yenilenemedi. Başka bir oynatıcı seçebilirsin.");
        }
    }
    private void showEmbeds(JSONObject sample, String document, JavaScriptReplyProxy picker) throws org.json.JSONException {
        if (sample.length()!=(sample.has("auto") ? 5 : 4) || !"page".equals(presentation) || chrome == null || selectedTarget != null) return;
        org.json.JSONArray values = sample.getJSONArray("origins");
        if (values.length()>8) return;
        Set<String> origins = new LinkedHashSet<>();
        for (int i=0;i<values.length();i++) {
            Object value = values.get(i);
            if (value instanceof String && SiteWatchPolicy.embedOrigin((String)value)) origins.add((String)value);
        }
        final WebView player = view;
        chrome.embedChoices(origins.toArray(new String[0]), origin -> selectEmbed(player,document,picker,origin));
        Object only = sample.opt("auto");
        if (only instanceof String && origins.size() == 1 && origins.contains(only) && active == null && shell == null &&
            autoEmbeds.allow((String)only)) {
            selectEmbed(player,document,picker,(String)only);
            return;
        }
        if (!origins.isEmpty() && active == null) chrome.status("Başka bir oynatıcı için üstten Oynatıcı seç’e dokun.");
    }
    private void armReadinessTimeout() { handler.removeCallbacks(timeout); handler.postDelayed(timeout, 20000); }
    private boolean nextCommand() { if(++commandSerial>2147483600) { errorAndClose("Film oturumunu yeniden açabilirsin."); return false; } return true; }
    private void present(Frame frame,String mode) {
        if(frame==null) return;
        try { frame.proxy.postMessage(new JSONObject().put("generation",viewerGeneration).put("document",frame.document).put("serial",commandSerial).put("command","present").put("mode",mode).toString()); }
        catch(RuntimeException|org.json.JSONException ignored) { /* Departed document. */ }
    }
    /** Re-measure the existing inline target without reloading the site or touching the room clock. */
    private void retryDock() {
        if (view == null || opened == null || active == null || !firstPlayed || !localStarted ||
            !"page".equals(presentation) || !"ready".equals(status) || focusSerial != 0 ||
            fullscreen.isShowing() || !listener.current(mainGeneration, mainNonce)) return;
        if (shell == null) {
            chrome.status("Video alanı henüz bulunamadı. Varsa Oynatıcı seç’e dokun.");
            return;
        }
        focusAttempted = false;
        try {
            listener.event("adse-site-watch-control", new JSONObject().put("session",opened.session)
                .put("action","dock"), mainGeneration);
        } catch (org.json.JSONException ignored) { /* The last known layout may still be valid. */ }
        tryFocus();
    }
    private void tryFocus() {
        if(view==null||active==null||shell==null||!firstPlayed||layout==null||!layout.visible||focusAttempted||focusSerial!=0||fullscreen.isShowing()||!listener.current(mainGeneration,mainNonce)) return;
        placement=mapLayout(layout); if(placement==null) return;
        if(!nextCommand()) return;
        focusAttempted=true; focusSerial=commandSerial; playerFocused=false; shellFocused=false;
        chrome.showDock(false);
        present(active,"player"); if (shell!=active) present(shell,"player"); handler.postDelayed(focusTimeout,5000);
    }
    private void acknowledge(Frame frame,JSONObject sample) throws org.json.JSONException {
        if(sample.length()!=6||!(sample.opt("serial") instanceof Number)||!(sample.opt("focused") instanceof Boolean)||!"player".equals(sample.opt("mode"))||focusSerial==0||sample.getDouble("serial")!=focusSerial) return;
        if(!sample.getBoolean("focused")) { restorePage("Bu oynatıcı ADSE görünümüne geçemedi. Site görünümünde devam edebilirsin."); return; }
        if(frame==active) playerFocused=true;
        if(frame==shell) shellFocused=true;
        if(playerFocused&&shellFocused) {
            if(layout==null||mapLayout(layout)==null) { restorePage("Ekran hazırlanıyor. Oynatıcı alanı hazır olunca yeniden denenecek."); focusAttempted=false; return; }
            handler.removeCallbacks(focusTimeout); focusSerial=0; presentation="player"; applyDock(); status(status,"Film ADSE oynatıcısında. Ses ve tam ekran bu telefona özeldir.");
        }
    }
    private void restorePage(String text) {
        cancelCast();
        handler.removeCallbacks(focusTimeout); focusSerial=0; playerFocused=false; shellFocused=false;
        if(view==null||overlay==null) return;
        if(nextCommand()) { present(active,"page"); if (shell!=active) present(shell,"page"); }
        if(fullscreen.isShowing()) fullscreen.hide(view);
        presentation="page"; pageLayout();
        if(text!=null) status(status,text);
    }
    private void pageLayout() {
        if(view==null||overlay==null||chrome==null) return;
        overlay.interactive(true); overlay.clip(0,0,0,0,0);
        overlay.fullscreenTouch(null,null,null); chrome.fullscreen(false,false,false);
        overlay.setLayoutParams(new FrameLayout.LayoutParams(-1,-1));
        FrameLayout.LayoutParams content=new FrameLayout.LayoutParams(-1,-1); content.topMargin=dp(108); view.setLayoutParams(content);
        chrome.page.setVisibility(View.VISIBLE);
    }
    private void applyDock() {
        if(view==null||overlay==null||layout==null||!playerFocused||!shellFocused||localExpanded||fullscreen.isShowing()) return;
        SiteWatchPolicy.Placement next=mapLayout(layout);
        if(next==null) return;
        if(layout.visible) placement=next;
        FrameLayout.LayoutParams bounds=new FrameLayout.LayoutParams(next.width,next.height,Gravity.TOP|Gravity.LEFT); bounds.leftMargin=next.left; bounds.topMargin=next.top; overlay.setLayoutParams(bounds);
        FrameLayout.LayoutParams content=new FrameLayout.LayoutParams(next.childWidth,next.childHeight,Gravity.TOP|Gravity.LEFT); content.leftMargin=next.childLeft; content.topMargin=next.childTop; view.setLayoutParams(content);
        overlay.clip(next.childWidth,next.childHeight,next.childLeft,next.childTop,dp(14)); overlay.interactive(layout.visible);
        overlay.fullscreenTouch(null,null,null); chrome.fullscreen(false,false,false); chrome.page.setVisibility(View.GONE);
    }
    private SiteWatchPolicy.Placement mapLayout(SiteWatchPolicy.Layout layout) {
        int[] origin=new int[2],host=new int[2]; root.getLocationOnScreen(origin); primary.getLocationOnScreen(host);
        return SiteWatchPolicy.place(layout,primary.getWidth(),primary.getHeight(),host[0]-origin[0]-root.getPaddingLeft(),host[1]-origin[1]-root.getPaddingTop(),placement);
    }
    private void toggleFullscreen() {
        if(view==null||active==null||!firstPlayed||!playerFocused||!shellFocused||!listener.current(mainGeneration,mainNonce)) return;
        if(fullscreen.isShowing()) { fullscreen.hide(view); return; }
        final WebView player=view;
        fullscreen.expand(player,()->view==player&&listener.current(mainGeneration,mainNonce),()->{
            localExpanded=true; presentation="fullscreen"; overlay.interactive(true); overlay.clip(0,0,0,0,0);
            overlay.setLayoutParams(new FrameLayout.LayoutParams(-1,-1)); player.setLayoutParams(new FrameLayout.LayoutParams(-1,-1));
            overlay.fullscreenTouch(chrome::hidden,chrome::reveal,chrome::reveal,chrome::hide,chrome.fullscreenTop,chrome.fullscreenPanel,chrome.fullscreenTransport);
            chrome.page.setVisibility(View.GONE); updateChrome(); handler.post(chromeTick); status(status,message);
        },()->{ handler.removeCallbacks(chromeTick); if(chrome!=null) chrome.fullscreen(false,false,false); if(overlay!=null) overlay.fullscreenTouch(null,null,null); localExpanded=false; presentation="player"; applyDock(); status(status,message); });
    }
    public void onFullscreenRestored() {
        if(view==null||localExpanded) return;
        presentation=playerFocused&&shellFocused?"player":"page";
        if("player".equals(presentation)) applyDock(); else { pageLayout(); tryFocus(); }
        status(status,message);
    }
    private double cursor() {
        return Math.min(duration>0?duration:86400,position+(playing?Math.max(0,SystemClock.elapsedRealtime()-sampledAt)/1000.0*rate:0));
    }
    private boolean currentCast(CastRequest request) {
        return request!=null&&castRequest==request&&!request.closed&&opened==request.opened&&view==request.player&&active==request.frame&&shell==request.shell&&
            frames.get(request.frame.origin+"|"+request.frame.document)==request.frame&&localStarted&&firstPlayed&&"ready".equals(status)&&
            mainGeneration==request.generation&&request.nonce.equals(mainNonce)&&listener.current(request.generation,request.nonce);
    }
    private boolean castBackend() { return currentCast(castRequest)&&castRequest.backend&&cast.active(); }
    private boolean suppressPhoneState() { return currentCast(castRequest)&&(castRequest.backend||castRequest.pauseSerial>0); }
    private void clearCastTimeout(CastRequest request) {
        if(request!=null&&request.timeout!=null) handler.removeCallbacks(request.timeout);
        if(request!=null) request.timeout=null;
    }
    private void castStatus(CastRequest request,String state,String text) {
        if(!currentCast(request)||text==null||text.length()>320||!("opening".equals(state)||"connected".equals(state)||"error".equals(state)||"disconnected".equals(state))) return;
        try { listener.event("adse-site-watch-cast",new JSONObject().put("session",request.opened.session).put("status",state).put("message",text),request.generation); }
        catch(org.json.JSONException ignored) { /* No URL, receiver name or private media metadata crosses into ADSE. */ }
        if(localExpanded&&!"opening".equals(state)) Toast.makeText(activity,text,Toast.LENGTH_LONG).show();
    }
    private void applyPhone() {
        if(active==null||view==null||!localStarted||!listener.current(mainGeneration,mainNonce)||!nextCommand()) return;
        double target=cursor(); position=target; sampledAt=SystemClock.elapsedRealtime();
        command(active,"rate",rate); command(active,"seek",target); command(active,playing?"play":"pause",null);
    }
    private void retireCast(CastRequest request,boolean resumePhone) {
        if(request==null||castRequest!=request) return;
        boolean restore=resumePhone&&currentCast(request)&&!request.backend;
        request.closed=true; clearCastTimeout(request); castRequest=null; cast.cancel();
        if(restore) applyPhone();
    }
    private void cancelCast() { if(castRequest!=null) retireCast(castRequest,false); else cast.cancel(); }
    private void castTimeout(CastRequest request,String text) {
        clearCastTimeout(request);
        request.timeout=()->{
            request.timeout=null;
            if(!currentCast(request)) return;
            castStatus(request,"error",text); retireCast(request,request.pauseSerial>0);
        };
        handler.postDelayed(request.timeout,5000);
    }
    private void chooseCast() {
        if(opened==null||view==null||active==null||shell==null||!playerFocused||!shellFocused||!localStarted||!firstPlayed||!"ready".equals(status)||!listener.current(mainGeneration,mainNonce)) return;
        if(currentCast(castRequest)) {
            if(castBackend()) cast.showConnected();
            else castStatus(castRequest,"opening","TV isteğin hazırlanıyor…");
            return;
        }
        cancelCast();
        if(!nextCommand()) return;
        CastRequest request=new CastRequest(view,opened,active,shell,mainGeneration,mainNonce,commandSerial); castRequest=request;
        castStatus(request,"opening","Bu telefondaki film TV için hazırlanıyor…");
        castTimeout(request,"Film TV için hazırlanamadı. Telefonda devam edebilir ve yeniden deneyebilirsin.");
        command(request.frame,"cast-source",null);
    }
    private NativeSiteCast.Listener castListener(CastRequest request) {
        return new NativeSiteCast.Listener() {
            @Override public boolean current() { return currentCast(request); }
            @Override public void status(String state,String text) {
                if(!currentCast(request)) return;
                castStatus(request,state,text);
                if(("error".equals(state)||"disconnected".equals(state))&&!request.backend) retireCast(request,request.pauseSerial>0);
            }
            @Override public void loaded() {
                if(!currentCast(request)||request.pauseSerial>0||request.backend||!nextCommand()) return;
                if(request.frame.pendingTask!=null) handler.removeCallbacks(request.frame.pendingTask);
                request.frame.pendingTask=null; request.frame.pending=null;
                request.pauseSerial=commandSerial;
                castTimeout(request,"Telefon oynatıcısı TV’ye devredilemedi. Telefonda devam edebilirsin.");
                command(request.frame,"cast-pause",null);
            }
            @Override public void state(boolean next,double target,double speed,double total,double level,boolean publish) {
                if(!currentCast(request)||!request.backend||!cast.active()||!SiteWatchPolicy.playback(target,speed)||!SiteWatchPolicy.media(total,level)) return;
                playing=next; position=target; rate=speed; duration=total; volume=level; sampledAt=SystemClock.elapsedRealtime(); updateChrome();
                if(!publish&&!request.connected) return;
                try { publishState(mediaSample(),false,!publish); } catch(org.json.JSONException ignored) { /* Finite receiver samples only. */ }
            }
            @Override public void ended() {
                if(!currentCast(request)) return;
                position=cursor(); playing=false; sampledAt=SystemClock.elapsedRealtime(); request.backend=false; clearCastTimeout(request);
                try { publishState(mediaSample(),false); } catch(org.json.JSONException ignored) { /* Parent preserves host-only authority. */ }
                retireCast(request,false); updateChrome();
            }
            @Override public void returned() {
                if(!currentCast(request)) return;
                request.backend=false; clearCastTimeout(request); retireCast(request,false); applyPhone(); updateChrome();
            }
        };
    }
    private JSONObject mediaSample() throws org.json.JSONException {
        return new JSONObject().put("playing",playing).put("position",cursor()).put("rate",rate).put("duration",duration).put("volume",volume);
    }
    private void castReply(JSONObject sample,String type,String origin,String document) throws org.json.JSONException {
        CastRequest request=castRequest;
        if(!currentCast(request)||!request.frame.origin.equals(origin)||!request.frame.document.equals(document)) return;
        if("cast-invalidated".equals(type)) {
            if(sample.length()!=3) return;
            castStatus(request,"error","Film kaynağı değişti; TV bağlantısı kapatıldı. Yeni filmi telefondan açabilirsin."); retireCast(request,false); return;
        }
        if(!(sample.opt("serial") instanceof Number)) return;
        if("cast-source".equals(type)) {
            if(request.sourceSerial==0||sample.getDouble("serial")!=request.sourceSerial||!sample.has("url")) return;
            if(sample.length()==5&&sample.isNull("url")) {
                castStatus(request,"error","TV bu videoya doğrudan erişemiyor. Telefonda devam et veya TV’ye göndermek için herkese açık bir MP4 ya da HLS bağlantısı kullan."); retireCast(request,false); return;
            }
            if(sample.length()!=10||!(sample.opt("url") instanceof String)||!(sample.opt("mime") instanceof String)||!(sample.opt("playing") instanceof Boolean)||
                !(sample.opt("position") instanceof Number)||!(sample.opt("duration") instanceof Number)||!(sample.opt("rate") instanceof Number)) return;
            SiteCastPolicy.Source source=SiteCastPolicy.source(sample.getString("url"),sample.getString("mime"),sample.getDouble("position"),sample.getDouble("duration"),sample.getDouble("rate"),sample.getBoolean("playing"));
            if(source==null) { castStatus(request,"error","Bu video bağlantısı TV’ye gönderilemiyor. Telefonda devam edebilirsin."); retireCast(request,false); return; }
            request.sourceSerial=0; clearCastTimeout(request); cast.choose(source,castListener(request)); return;
        }
        if(!"cast-paused".equals(type)||sample.length()!=5||request.pauseSerial==0||sample.getDouble("serial")!=request.pauseSerial||!(sample.opt("paused") instanceof Boolean)) return;
        clearCastTimeout(request);
        if(!sample.getBoolean("paused")||!cast.handoffPaused()) {
            castStatus(request,"error","TV’ye geçiş doğrulanamadı. Telefonda devam edebilirsin."); retireCast(request,true); return;
        }
        request.pauseSerial=0; request.backend=true;
        double target=cursor(); position=target; sampledAt=SystemClock.elapsedRealtime();
        cast.apply(playing,target,rate); cast.volume(volume,false); request.connected=true; cast.connectedStatus(); updateChrome();
    }
    private void changeVolume(double level,boolean unmute) {
        if(active==null||!SiteWatchPolicy.media(duration,level)||!listener.current(mainGeneration,mainNonce)) return;
        if(castBackend()) { cast.volume(level,unmute&&localStarted); return; }
        if(!nextCommand()) return;
        try { JSONObject request=new JSONObject().put("generation",viewerGeneration).put("document",active.document).put("serial",commandSerial).put("command","volume").put("value",level);
            if(unmute&&localStarted) request.put("unmute",true);
            active.proxy.postMessage(request.toString());
        } catch(RuntimeException|org.json.JSONException ignored) { /* Local volume never changes system audio. */ }
    }
    private void control(String action,Double target) {
        if(opened==null||layout==null||active==null||!localStarted||!listener.current(mainGeneration,mainNonce)||!localExpanded||!"sync".equals(action)&&!layout.canControl) return;
        try { JSONObject request=new JSONObject().put("session",opened.session).put("action",action);
            if("rate".equals(action)) { if(target==null||!SiteWatchPolicy.rateOption(target)) return; request.put("rate",target); }
            else if("seek".equals(action)) { if(target==null||!SiteWatchPolicy.playback(target,1)) return; request.put("position",target); }
            else if(!("toggle".equals(action)||"sync".equals(action))||target!=null) return;
            listener.event("adse-site-watch-control",request,mainGeneration);
        } catch(org.json.JSONException ignored) { /* Only finite primary controls; the room remains authoritative. */ }
    }
    private void updateChrome() { if(chrome!=null) {
        chrome.showDock(active != null && firstPlayed && localStarted && focusSerial == 0 &&
            "ready".equals(status) && "page".equals(presentation));
        chrome.media(playing,Math.min(duration>0?duration:86400,position+(playing?Math.max(0,SystemClock.elapsedRealtime()-sampledAt)/1000.0*rate:0)),duration,volume,rate,layout!=null&&layout.canControl,listener.quiet());
        chrome.fullscreen(localExpanded,active!=null&&firstPlayed&&playerFocused&&shellFocused,"error".equals(status)||"unsupported".equals(status));
    } }
    public void quietChanged() { updateChrome(); }
    private void updateMedia(JSONObject sample) throws org.json.JSONException {
        boolean next=sample.getBoolean("playing");
        if(next&&!playing&&"page".equals(presentation)&&focusSerial==0) focusAttempted=false;
        playing=next; if(playing) firstPlayed=true;
        position=sample.getDouble("position"); rate=sample.getDouble("rate"); duration=sample.getDouble("duration"); volume=sample.getDouble("volume"); sampledAt=SystemClock.elapsedRealtime(); updateChrome();
    }
    /** A same-film reload is normal; every known document/proxy from the old page is revoked. */
    private boolean retirePageFrames() {
        cancelCast();
        firstPlayed=false; focusAttempted=true; restorePage(null);
        if (retired.size() + frames.size() > 32 || ++commandSerial > 2147483600) { errorAndClose("Film sayfası çok sık yenilendi. ADSE'den yeniden açabilirsin."); return false; }
        for (Map.Entry<String, Frame> entry : frames.entrySet()) {
            Frame frame = entry.getValue();
            if (frame.pendingTask != null) handler.removeCallbacks(frame.pendingTask);
            frame.pendingTask = null; frame.pending = null;
            command(frame, "pause", null);
            retired.add(entry.getKey());
        }
        if(shell!=null) retired.add(shell.origin+"|"+shell.document);
        active = null; shell=null; localStarted = false; frames.clear(); focusAttempted=false;
        if (view != null) fullscreen.hide(view);
        return true;
    }
    private void recoverablePageError(String text, String shortText) {
        handler.removeCallbacks(timeout);
        if (!retirePageFrames()) return;
        status("unsupported", text);
        if (chrome != null) { chrome.status(shortText); chrome.retry(true); }
    }
    private void receive(String text, String origin, boolean mainFrame, JavaScriptReplyProxy reply, SiteWatchPolicy.Target target) {
        if (text == null || text.length() > SiteCastPolicy.MAX_REPLY || opened == null) return;
        try {
            JSONObject sample = new JSONObject(text);
            if (!viewerGeneration.equals(sample.optString("generation")) || !SiteWatchPolicy.nonce(sample.optString("document"))) return;
            String document = sample.getString("document"), type = sample.optString("type"), key = origin + "|" + document;
            if (retired.contains(key)) return;
            boolean topPlayer = target.playerInMainFrame();
            if ("embeds".equals(type)) {
                if (mainFrame && !target.direct) showEmbeds(sample,document,reply);
                return;
            }
            if ("embed-gone".equals(type) && sample.length()==3 && mainFrame && selectedTarget != null) {
                clearSelectedPlayer(view);
                if (!retirePageFrames()) return;
                status("opening","Oynatıcı değişti. Yeni kaynağı seçip Oynat’a dokun.");
                armReadinessTimeout();
                return;
            }
            if ("media-error".equals(type) && mainFrame && target.direct && sample.length()==3) {
                recoverablePageError("Bu bağlantı telefonda oynatılamadı. Adresi kontrol et veya başka bir video seç.", "Video açılamadı. Bağlantıyı kontrol et.");
                return;
            }
            if ("media-error".equals(type) && sample.length()==3 && active != null &&
                active.document.equals(document) && active.origin.equals(origin)) {
                cancelCast();
                playing = false; localStarted = false; firstPlayed = false; focusAttempted = false;
                restorePage(null);
                if (active.pendingTask != null) handler.removeCallbacks(active.pendingTask);
                if (shell == active) shell = null;
                frames.remove(key); active = null;
                status("unsupported","Video yüklenemedi. Sayfadaki oynatıcıyı yeniden başlat veya farklı bir kaynak seç.");
                return;
            }
            if("cast-source".equals(type)||"cast-paused".equals(type)||"cast-invalidated".equals(type)) {
                if(mainFrame==topPlayer) castReply(sample,type,origin,document);
                return;
            }
            if(text.length()>SiteWatchPolicy.MAX_MESSAGE) return;
            if(mainFrame&&!topPlayer) {
                if("shell-ready".equals(type)&&sample.length()==3) {
                    if(shell!=null&&shell.origin.equals(origin)&&shell.document.equals(document)) { shell.proxy=reply; tryFocus(); }
                    else {
                        if(shell!=null) { restorePage(null); retired.add(shell.origin+"|"+shell.document); }
                        shell=new Frame(origin,document,reply); focusAttempted=false; tryFocus();
                    }
                } else if("shell-gone".equals(type)&&sample.length()==3&&shell!=null&&shell.document.equals(document)) {
                    restorePage("Oynatıcı değişti. Site görünümünde yeniden hazırlanıyor…"); retired.add(key); shell=null; focusAttempted=false;
                } else if("presentation".equals(type)&&shell!=null&&shell.document.equals(document)) acknowledge(shell,sample);
                return;
            }
            if("presentation".equals(type)) { if(active!=null&&active.document.equals(document)&&active.origin.equals(origin)) acknowledge(active,sample); return; }
            if("media".equals(type)) {
                if(sample.length()!=5||active==null||!active.document.equals(document)||!active.origin.equals(origin)||!(sample.opt("duration") instanceof Number)||!(sample.opt("volume") instanceof Number)||!SiteWatchPolicy.media(sample.getDouble("duration"),sample.getDouble("volume"))) return;
                if(suppressPhoneState()) return;
                duration=sample.getDouble("duration"); volume=sample.getDouble("volume"); updateChrome(); status(status,message); return;
            }
            if ("gone".equals(type) || "ambiguous".equals(type)) {
                if (sample.length() != 3) return;
                if ("gone".equals(type)) {
                    if (retired.size() >= 32) { errorAndClose("Oynatıcı çok sık değişti. ADSE'den yeniden açabilirsin."); return; }
                    retired.add(key); frames.remove(key);
                }
                if (active != null && active.origin.equals(origin) && ("ambiguous".equals(type) || active.document.equals(document))) {
                    cancelCast();
                    firstPlayed=false; restorePage(null); focusAttempted=false;
                    active = null; if (topPlayer) shell=null; localStarted = false; status("opening", "Oynatıcı değişti; ortak kontrol yeniden doğrulanıyor…");
                    handler.removeCallbacks(timeout); handler.postDelayed(timeout, 20000);
                }
                if ("ambiguous".equals(type)) status("unsupported", "Birden fazla oynatıcı var; ortak kontrol güvenle seçilemedi.");
                return;
            }
            if ("blocked".equals(type)) {
                if (sample.length() == 3 && active != null && active.origin.equals(origin) && active.document.equals(document)) {
                    cancelCast();
                    playing=false; localStarted=false; firstPlayed=false; focusAttempted=false; restorePage(null); updateChrome();
                    status("opening", "Bu telefonda yeniden başlatman gerekiyor.");
                    status("ready", "Bu telefonda sitenin Oynat düğmesine yeniden dokun. Ardından film ADSE'ye geçer.");
                }
                return;
            }
            if (!("ready".equals(type) || "state".equals(type)) || sample.length() != 8 || !(sample.opt("playing") instanceof Boolean) ||
                !(sample.opt("position") instanceof Number) || !(sample.opt("rate") instanceof Number)||!(sample.opt("duration") instanceof Number)||!(sample.opt("volume") instanceof Number)) return;
            double position = sample.getDouble("position"), rate = sample.getDouble("rate");
            if (!SiteWatchPolicy.playback(position, rate)||!SiteWatchPolicy.media(sample.getDouble("duration"),sample.getDouble("volume"))) return;
            Frame frame = frames.get(key);
            if (frame == null) { if (!"ready".equals(type) || frames.size() >= 8) return; frame = new Frame(origin, document, reply); frames.put(key, frame); }
            frame.proxy = reply;
            if(active==frame&&suppressPhoneState()) return;
            if ("ready".equals(type)) {
                if (active != null && active != frame) {
                    cancelCast();
                    commandSerial++; command(active, "pause", null); command(frame, "pause", null);
                    retired.add(active.origin + "|" + active.document); retired.add(key); active = null; localStarted = false;
                    status("unsupported", "Birden fazla oynatıcı çerçevesi var; ADSE'den yeniden açabilirsin."); return;
                }
                if (active != frame) {
                    active = frame;
                    if (topPlayer) shell = frame;
                    localStarted = sample.getBoolean("playing");
                    handler.removeCallbacks(timeout); updateMedia(sample);
                    status("ready", "Oynatıcı hazır. Bu telefonda Oynat'a dokunduğunda film ADSE'ye geçer.");
                    publishState(sample, true); tryFocus();
                }
                return;
            }
            if (active != frame) return;
            if (SystemClock.elapsedRealtime() - frame.lastMessage < 100) {
                frame.pending = sample;
                if (frame.pendingTask == null) {
                    final Frame pendingFrame = frame;
                    frame.pendingTask = () -> {
                        pendingFrame.pendingTask = null;
                        JSONObject pending = pendingFrame.pending; pendingFrame.pending = null;
                        if (active != pendingFrame || view == null || !listener.current(mainGeneration, mainNonce) || pending == null || suppressPhoneState()) return;
                        try {
                            pendingFrame.lastMessage = SystemClock.elapsedRealtime();
                            if (pending.getBoolean("playing")) localStarted = true;
                            updateMedia(pending); tryFocus();
                            publishState(pending, false);
                        } catch (Exception ignored) { /* Frame departed or invalidated. */ }
                    };
                    handler.postDelayed(frame.pendingTask, 100);
                }
                return;
            }
            if (frame.pendingTask != null) handler.removeCallbacks(frame.pendingTask);
            frame.pendingTask = null; frame.pending = null;
            frame.lastMessage = SystemClock.elapsedRealtime();
            if (sample.getBoolean("playing")) localStarted = true;
            updateMedia(sample); tryFocus();
            publishState(sample, false);
        } catch (Exception ignored) { /* Bounded untrusted data never grants any app capability. */ }
    }
    private void publishState(JSONObject sample, boolean initial) throws org.json.JSONException {
        publishState(sample,initial,false);
    }
    private void publishState(JSONObject sample, boolean initial,boolean observed) throws org.json.JSONException {
        if (opened == null || ++sequence > 2147483600) return;
        JSONObject value = new JSONObject().put("session", opened.session).put("sequence", sequence).put("playing", sample.getBoolean("playing"))
            .put("position", sample.getDouble("position")).put("rate", sample.getDouble("rate")).put("duration",sample.getDouble("duration")).put("volume",sample.getDouble("volume"));
        if (initial) value.put("initial", true);
        else if(observed) value.put("observed",true);
        listener.event(observed?"adse-site-watch-observed":"adse-site-watch-state", value, mainGeneration);
    }
    private void command(Frame frame, String action, Double value) {
        try {
            JSONObject message = new JSONObject().put("generation", viewerGeneration).put("document", frame.document).put("serial", Math.max(1, commandSerial)).put("command", action);
            if (value != null) message.put("value", value);
            frame.proxy.postMessage(message.toString());
        } catch (RuntimeException | org.json.JSONException ignored) { /* A departed frame cannot receive commands. */ }
    }
    public void onPause() {
        if (view == null) return;
        status("closed", "Uygulama arka plana geçti; film penceresi kapatıldı."); close(false);
    }
    public void onResume() { if (view != null) view.onResume(); }
    public void close(boolean report) {
        cancelCast();
        WebView previous = view;
        view = null;
        if(chrome!=null) chrome.dispose();
        for (Frame frame : frames.values()) if (frame.pendingTask != null) handler.removeCallbacks(frame.pendingTask);
        if (previous != null) {
            clearSelectedPlayer(previous);
            observerSource = null;
            commandSerial++; for (Frame frame : frames.values()) command(frame, "pause", null);
            fullscreen.hide(previous); previous.onPause(); previous.stopLoading();
            try {
                if (script != null) script.remove();
                WebViewCompat.removeWebMessageListener(previous, "adseSitePlayer");
            } catch (RuntimeException ignored) { /* Departed renderer. */ }
            script = null;
            if (overlay != null) { root.removeView(overlay); overlay.removeAllViews(); }
            previous.destroy();
        }
        view = null; overlay = null; chrome = null; active = null; shell=null; frames.clear(); retired.clear(); handler.removeCallbacks(timeout); handler.removeCallbacks(focusTimeout); handler.removeCallbacks(chromeTick);
        layout=null; placement=null; firstPlayed=false; focusSerial=0; localExpanded=false; playerFocused=false; shellFocused=false; presentation="page";
        if (report && opened != null) status("closed", "Film penceresi kapandı; ADSE ve sesli görüşme açık kalır.");
        opened = null;
    }
    private void errorAndClose(String text) { status("error", text); close(false); }
    private void status(String value, String text) {
        if(!"ready".equals(value)) cancelCast();
        status = value; message = text;
        updateChrome();
        if (chrome != null) chrome.status(text);
        if (opened == null) return;
        try { listener.event("adse-site-watch-status", new JSONObject().put("session", opened.session).put("status", value).put("message", text).put("presentation",presentation).put("duration",duration).put("volume",volume), mainGeneration); }
        catch (org.json.JSONException ignored) { /* Fixed local text. */ }
    }
    private int dp(int value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }
}
