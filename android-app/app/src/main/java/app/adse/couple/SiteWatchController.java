package app.adse.couple;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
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
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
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
    }
    private final Activity activity;
    private final FrameLayout root;
    private final VideoFullscreen fullscreen;
    private final Listener listener;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Map<String, Frame> frames = new LinkedHashMap<>();
    private final Set<String> retired = new HashSet<>();
    private volatile WebView view;
    private FrameLayout overlay;
    private TextView caption;
    private Button retry;
    private ScriptHandler script;
    private SiteWatchPolicy.Request opened;
    private String viewerGeneration, mainNonce, status = "closed", message = "Film penceresi kapalı.";
    private int mainGeneration, sequence, commandSerial;
    private Frame active;
    private boolean topStarted, localStarted;
    private final Runnable timeout = () -> { if (view != null && active == null) status("unsupported", "Bu oynatıcıda ortak kontrol doğrulanamadı. Her film desteklenmeyebilir."); };
    private static final class Frame {
        final String origin, document;
        JavaScriptReplyProxy proxy;
        long lastMessage;
        JSONObject pending;
        Runnable pendingTask;
        Frame(String origin, String document, JavaScriptReplyProxy proxy) { this.origin = origin; this.document = document; this.proxy = proxy; }
    }
    public SiteWatchController(Activity activity, FrameLayout root, VideoFullscreen fullscreen, Listener listener) {
        this.activity = activity; this.root = root; this.fullscreen = fullscreen; this.listener = listener;
    }
    public boolean isOpen() { return view != null; }
    public void handle(SiteWatchPolicy.Request request, int generation, String nonce) {
        if ("open".equals(request.action)) { open(request, generation, nonce); return; }
        if (opened == null || !request.session.equals(opened.session) || generation != mainGeneration || !nonce.equals(mainNonce)) return;
        if ("close".equals(request.action)) close(true);
        else if ("status".equals(request.action)) status(status, message);
        else if ("apply".equals(request.action) && active != null && listener.current(mainGeneration, mainNonce)) {
            if (active.pendingTask != null) handler.removeCallbacks(active.pendingTask);
            active.pendingTask = null; active.pending = null;
            if (++commandSerial > 2147483600) { close(true); return; }
            command(active, "rate", request.rate); command(active, "seek", request.position);
            if (!request.playing) command(active, "pause", null);
            else if (localStarted) command(active, "play", null);
            else status("ready", "Bu telefonda oynatıcıdaki Oynat düğmesine bir kez dokun.");
        }
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void open(SiteWatchPolicy.Request request, int generation, String nonce) {
        close(false);
        opened = request; mainGeneration = generation; mainNonce = nonce;
        viewerGeneration = UUID.randomUUID().toString().replace("-", "");
        sequence = 0; commandSerial = 0; topStarted = false; localStarted = false;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            status("unsupported", "Android System WebView'ı Play Store'dan güncelleyip ADSE'yi yeniden aç. Bu sürüm ayrı film penceresini desteklemiyor.");
            status("closed", message); opened = null; return;
        }
        overlay = new FrameLayout(activity); overlay.setBackgroundColor(Color.BLACK);
        LinearLayout bar = new LinearLayout(activity); bar.setPadding(dp(10), 0, dp(8), 0); bar.setGravity(android.view.Gravity.CENTER_VERTICAL); bar.setBackgroundColor(Color.rgb(27, 21, 30));
        caption = new TextView(activity); caption.setTextColor(Color.WHITE); caption.setTextSize(12);
        bar.addView(caption, new LinearLayout.LayoutParams(0, -1, 1)); caption.setGravity(android.view.Gravity.CENTER_VERTICAL);
        Button close = new Button(activity); close.setText("ADSE'ye dön"); close.setAllCaps(false); close.setOnClickListener(button -> close(true));
        bar.addView(close, new LinearLayout.LayoutParams(-2, dp(48)));
        final WebView player = new WebView(activity); view = player;
        try { WebViewCompat.setProfile(player, "ADSESiteWatch"); }
        catch (RuntimeException ignored) { errorAndClose("Ayrı film profili açılamadı. Android System WebView'ı Play Store'dan güncelleyip ADSE'yi yeniden aç."); return; }
        player.setBackgroundColor(Color.BLACK);
        WebSettings settings = player.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); settings.setSafeBrowsingEnabled(true); settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false); settings.setSupportMultipleWindows(true); settings.setGeolocationEnabled(false);
        WebViewCompat.getProfile(player).getCookieManager().setAcceptThirdPartyCookies(player, false);
        retry = new Button(activity); retry.setText("Yeniden dene"); retry.setAllCaps(false); retry.setVisibility(View.GONE);
        retry.setOnClickListener(button -> {
            if (view != player || opened == null || !listener.current(mainGeneration, mainNonce)) return;
            retry.setVisibility(View.GONE);
            status("opening", "Film sayfası yeniden açılıyor…");
            armReadinessTimeout();
            player.loadUrl(request.url);
        });
        bar.addView(retry, 1, new LinearLayout.LayoutParams(-2, dp(48)));
        player.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest permission) { permission.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) { callback.invoke(origin, false, false); }
            @Override public boolean onShowFileChooser(WebView browser, ValueCallback<Uri[]> callback, FileChooserParams parameters) { callback.onReceiveValue(null); return true; }
            @Override public boolean onCreateWindow(WebView browser, boolean dialog, boolean gesture, android.os.Message result) { return false; }
            @Override public void onShowCustomView(View custom, CustomViewCallback callback) { fullscreen.show(player, custom, callback, () -> view == player && active != null && listener.current(mainGeneration, mainNonce)); }
            @Override public void onHideCustomView() { fullscreen.hide(player); }
        });
        player.setDownloadListener((url, agent, disposition, mime, length) -> { if (view == player) status("unsupported", "Film penceresi dosya indirme veya dış bağlantı açmaz."); });
        player.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView browser, WebResourceRequest navigation) {
                if (view != player) return true;
                boolean allowed = SiteWatchPolicy.navigation(navigation.getUrl().toString(), request.url, navigation.isForMainFrame());
                if (!allowed && active == null) status("unsupported", "Bu oynatıcı bağlantısı ortak kontrol için desteklenmiyor.");
                return !allowed;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView browser, WebResourceRequest resource) {
                String address = resource.getUrl().toString();
                boolean allowed = view == player && SiteWatchPolicy.resource(address);
                if (resource.isForMainFrame()) allowed &= SiteWatchPolicy.navigation(address, request.url, true);
                for (Map.Entry<String, String> header : resource.getRequestHeaders().entrySet()) if ("Sec-Fetch-Dest".equalsIgnoreCase(header.getKey()) &&
                    ("iframe".equals(header.getValue()) || "document".equals(header.getValue()))) allowed &= SiteWatchPolicy.navigation(address, request.url, resource.isForMainFrame());
                return allowed ? null : new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView browser, String url, android.graphics.Bitmap icon) {
                if (view != player) return;
                if (!SiteWatchPolicy.navigation(url, request.url, true)) { errorAndClose("Film sayfası değişti. ADSE'den yeniden açabilirsin."); return; }
                if (topStarted && !retirePageFrames()) return;
                topStarted = true;
                if (retry != null) retry.setVisibility(View.GONE);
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
            WebViewCompat.addWebMessageListener(player, "adseSitePlayer", SiteWatchPolicy.origins(), (browser, payload, origin, mainFrame, reply) -> {
                if (view != player || payload.getType() != WebMessageCompat.TYPE_STRING || !SiteWatchPolicy.allowedOrigin(origin.toString()) || !SiteWatchPolicy.playerOrigin(origin.toString()) ||
                    !listener.current(mainGeneration, mainNonce)) return;
                receive(payload.getData(), origin.toString(), reply);
            });
            String source;
            try (InputStream input = activity.getAssets().open("site-watch-observer.js"); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) { if (output.size() + count > 32768) throw new java.io.IOException(); output.write(buffer, 0, count); }
                source = new String(output.toByteArray(), StandardCharsets.UTF_8).replace("__ADSE_GENERATION__", viewerGeneration);
            }
            script = WebViewCompat.addDocumentStartJavaScript(player, source, SiteWatchPolicy.origins());
            FrameLayout.LayoutParams content = new FrameLayout.LayoutParams(-1, -1); content.topMargin = dp(56);
            overlay.addView(player, content); overlay.addView(bar, new FrameLayout.LayoutParams(-1, dp(56)));
            root.addView(overlay, new FrameLayout.LayoutParams(-1, -1));
            status("opening", "Film penceresi açılıyor. Her telefonda oynatıcıdan başlat; tam ekran bu telefona özeldir.");
            armReadinessTimeout(); player.loadUrl(request.url);
        } catch (Exception ignored) { errorAndClose("Bu cihazda ortak site oynatıcısı başlatılamadı."); }
    }
    private void armReadinessTimeout() { handler.removeCallbacks(timeout); handler.postDelayed(timeout, 20000); }
    /** A same-film reload is normal; every known document/proxy from the old page is revoked. */
    private boolean retirePageFrames() {
        if (retired.size() + frames.size() > 32 || ++commandSerial > 2147483600) { errorAndClose("Film sayfası çok sık yenilendi. ADSE'den yeniden açabilirsin."); return false; }
        for (Map.Entry<String, Frame> entry : frames.entrySet()) {
            Frame frame = entry.getValue();
            if (frame.pendingTask != null) handler.removeCallbacks(frame.pendingTask);
            frame.pendingTask = null; frame.pending = null;
            command(frame, "pause", null);
            retired.add(entry.getKey());
        }
        active = null; localStarted = false; frames.clear();
        if (view != null) fullscreen.hide(view);
        return true;
    }
    private void recoverablePageError(String text, String shortText) {
        handler.removeCallbacks(timeout);
        if (!retirePageFrames()) return;
        status("unsupported", text);
        if (caption != null) caption.setText(shortText);
        if (retry != null) retry.setVisibility(View.VISIBLE);
    }
    private void receive(String text, String origin, JavaScriptReplyProxy reply) {
        if (text == null || text.length() > SiteWatchPolicy.MAX_MESSAGE || opened == null) return;
        try {
            JSONObject sample = new JSONObject(text);
            if (!viewerGeneration.equals(sample.optString("generation")) || !SiteWatchPolicy.nonce(sample.optString("document"))) return;
            String document = sample.getString("document"), type = sample.optString("type"), key = origin + "|" + document;
            if (retired.contains(key)) return;
            if ("gone".equals(type) || "ambiguous".equals(type)) {
                if (sample.length() != 3) return;
                if ("gone".equals(type)) {
                    if (retired.size() >= 32) { errorAndClose("Oynatıcı çok sık değişti. ADSE'den yeniden açabilirsin."); return; }
                    retired.add(key); frames.remove(key);
                }
                if (active != null && active.origin.equals(origin) && ("ambiguous".equals(type) || active.document.equals(document))) {
                    active = null; localStarted = false; status("opening", "Oynatıcı değişti; ortak kontrol yeniden doğrulanıyor…");
                    handler.removeCallbacks(timeout); handler.postDelayed(timeout, 20000);
                }
                if ("ambiguous".equals(type)) status("unsupported", "Birden fazla oynatıcı var; ortak kontrol güvenle seçilemedi.");
                return;
            }
            if ("blocked".equals(type)) {
                if (sample.length() == 3 && active != null && active.origin.equals(origin) && active.document.equals(document)) status("ready", "Bu telefonda oynatıcıdaki Oynat düğmesine dokun.");
                return;
            }
            if (!("ready".equals(type) || "state".equals(type)) || sample.length() != 6 || !(sample.opt("playing") instanceof Boolean) ||
                !(sample.opt("position") instanceof Number) || !(sample.opt("rate") instanceof Number)) return;
            double position = sample.getDouble("position"), rate = sample.getDouble("rate");
            if (!SiteWatchPolicy.playback(position, rate)) return;
            Frame frame = frames.get(key);
            if (frame == null) { if (!"ready".equals(type) || frames.size() >= 8) return; frame = new Frame(origin, document, reply); frames.put(key, frame); }
            frame.proxy = reply;
            if ("ready".equals(type)) {
                if (active != null && active != frame) {
                    commandSerial++; command(active, "pause", null); command(frame, "pause", null);
                    retired.add(active.origin + "|" + active.document); retired.add(key); active = null; localStarted = false;
                    status("unsupported", "Birden fazla oynatıcı çerçevesi var; ADSE'den yeniden açabilirsin."); return;
                }
                if (active != frame) { active = frame; localStarted = sample.getBoolean("playing"); handler.removeCallbacks(timeout); status("ready", "Ortak oynatıcı hazır. Oynatma/duraklatma ve süre paylaşılır; ses ve tam ekran bu telefona özeldir."); publishState(sample, true); }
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
                        if (active != pendingFrame || view == null || !listener.current(mainGeneration, mainNonce) || pending == null) return;
                        try {
                            pendingFrame.lastMessage = SystemClock.elapsedRealtime();
                            if (pending.getBoolean("playing")) localStarted = true;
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
            publishState(sample, false);
        } catch (Exception ignored) { /* Bounded untrusted data never grants any app capability. */ }
    }
    private void publishState(JSONObject sample, boolean initial) throws Exception {
        if (opened == null || ++sequence > 2147483600) return;
        JSONObject value = new JSONObject().put("session", opened.session).put("sequence", sequence).put("playing", sample.getBoolean("playing"))
            .put("position", sample.getDouble("position")).put("rate", sample.getDouble("rate"));
        if (initial) value.put("initial", true);
        listener.event("adse-site-watch-state", value, mainGeneration);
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
        WebView previous = view;
        view = null;
        for (Frame frame : frames.values()) if (frame.pendingTask != null) handler.removeCallbacks(frame.pendingTask);
        if (previous != null) {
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
        view = null; overlay = null; caption = null; retry = null; active = null; frames.clear(); retired.clear(); handler.removeCallbacks(timeout);
        if (report && opened != null) status("closed", "Film penceresi kapandı; ADSE ve sesli görüşme açık kalır.");
        opened = null;
    }
    private void errorAndClose(String text) { status("error", text); close(false); }
    private void status(String value, String text) {
        status = value; message = text;
        if (caption != null) caption.setText(text);
        if (opened == null) return;
        try { listener.event("adse-site-watch-status", new JSONObject().put("session", opened.session).put("status", value).put("message", text), mainGeneration); }
        catch (org.json.JSONException ignored) { /* Fixed local text. */ }
    }
    private int dp(int value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }
}
