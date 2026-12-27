package app.adse.couple;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.json.JSONObject;
import com.google.firebase.messaging.FirebaseMessaging;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;

/** A small Android host for the same trusted, independently updated ADSE app. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://makel196.github.io/adse/";
    private static final int CREAM = Color.rgb(255, 248, 245);
    private static final int DARK = Color.rgb(27, 21, 30);
    private static final int INK = Color.rgb(73, 51, 64);
    private static final int MICROPHONE_PERMISSION = 21;
    private static final int NOTIFICATIONS_PERMISSION = 25;
    private FrameLayout root;
    private WebView webView;
    private LinearLayout message;
    private TextView messageText;
    private ProgressBar progress;
    private Button retry;
    private boolean rendererGone;
    private boolean failedNavigation;
    private String pendingTarget = HOME;
    private String themeMode = "system";
    private boolean darkTheme;
    private PermissionRequest pendingMicrophoneRequest;
    private boolean microphonePromptOpen;
    private boolean foreground;
    private int pageGeneration;
    private int microphonePageGeneration;
    private final IntroSoundSession introSession = new IntroSoundSession();
    private final NativeIntroSound introSound = new NativeIntroSound();
    private final NotificationTapQueue notificationTaps = new NotificationTapQueue();
    private long notificationTapInFlight;
    private int pushReadyGeneration = -1;
    private boolean notificationPromptOpen;
    private boolean tokenRequestInFlight;
    private SharedPreferences pushPreferences;
    private NativeUpdateManager updater;
    private NativeSteps steps;
    private VideoFullscreen fullscreen;
    private SiteWatchController siteWatch;
    private NativeSiteCast siteCast;
    private final SharedPreferences.OnSharedPreferenceChangeListener pushPreferenceListener = (preferences, key) -> {
        if (PushNotifications.TOKEN_KEY.equals(key)) publishPushToken(pageGeneration);
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        setTheme(isSystemDark() ? R.style.AppThemeDark : R.style.AppTheme);
        super.onCreate(state);
        PlayerQuietState.LIVE.reset();
        steps = new NativeSteps(this, new NativeSteps.Listener() {
            @Override public boolean current(int generation, String nonce) {
                return canContinuePageAction(generation, nonce);
            }
            @Override public boolean canPrompt() {
                return !microphonePromptOpen && !notificationPromptOpen;
            }
            @Override public void result(JSONObject detail, int generation) {
                publishPushEvent("adse-steps-result", detail.toString(), generation, null);
            }
        });
        updater = new NativeUpdateManager(this, new NativeUpdateManager.Listener() {
            @Override public boolean canContinue(int generation, String nonce) { return canContinueNativeUpdate(generation, nonce); }
            @Override public void status(JSONObject detail, int generation) { publishPushEvent("adse-update-status", detail.toString(), generation, null); }
        });
        pushPreferences = PushNotifications.preferences(this);
        pushPreferences.registerOnSharedPreferenceChangeListener(pushPreferenceListener);
        if (state != null && state.getBoolean("pending_notification_open", false))
            notificationTaps.enqueue(state.getString("pending_notification_event"), state.getString("pending_notification_binding"));
        captureNotificationTap(getIntent());
        themeMode = getPreferences(MODE_PRIVATE).getString("theme_mode", "system");
        if (!"light".equals(themeMode) && !"dark".equals(themeMode)) themeMode = "system";
        darkTheme = "dark".equals(themeMode) || ("system".equals(themeMode) && isSystemDark());
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        root = new FrameLayout(this);
        root.setBackgroundColor(darkTheme ? DARK : CREAM);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (fullscreen != null && fullscreen.isShowing()) {
                view.setPadding(0, 0, 0, 0);
                // The Chromium fullscreen view must not apply the same safe area again.
                if (Build.VERSION.SDK_INT >= 30) return WindowInsets.CONSUMED;
                WindowInsets consumed = insets.consumeSystemWindowInsets().consumeStableInsets();
                return Build.VERSION.SDK_INT >= 28 ? consumed.consumeDisplayCutout() : consumed;
            }
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            } else view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        siteCast = new NativeSiteCast(this);
        fullscreen = new VideoFullscreen(this, root, this::applyNativeTheme, () -> {
            applyNativeTheme();
            if (siteWatch != null) siteWatch.onFullscreenRestored();
        });
        webView = new WebView(this);
        webView.setBackgroundColor(CREAM);
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings = webView.getSettings();
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ADSEAndroid/2.19.0" +
            (!BuildConfig.SELF_UPDATE_ENABLED || NativeUpdateManager.isStoreDistribution(this) ? " ADSEDistribution/Play" : ""));
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        // A joined room receives YouTube play commands and remote call audio asynchronously.
        // The separate WebView for third-party film pages still requires a local Play.
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= 33) settings.setAlgorithmicDarkeningAllowed(false);
        else if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        if (Build.VERSION.SDK_INT >= 29) webView.setForceDarkAllowed(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        createMessage(root);
        siteWatch = new SiteWatchController(this, root, webView, fullscreen, siteCast, new SiteWatchController.Listener() {
            @Override public boolean current(int generation, String nonce) { return canContinuePageAction(generation, nonce); }
            @Override public void event(String type, JSONObject detail, int generation) { publishPushEvent(type, detail.toString(), generation, null); }
            @Override public boolean quiet() { return PlayerQuietState.LIVE.suppress(); }
            @Override public void toggleQuiet() { togglePlayerQuiet(); }
        });
        if (BuildConfig.SITE_WATCH_ENABLED && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView,"adseSiteLayout",Collections.singleton("https://makel196.github.io"),(browser,payload,origin,mainFrame,reply)->{
                if(browser!=webView || !mainFrame || !"https://makel196.github.io".equals(origin.toString()) || payload.getType()!=WebMessageCompat.TYPE_STRING) return;
                String nonce=introSession.currentToken(pageGeneration);
                if(canContinuePageAction(pageGeneration,nonce)) siteWatch.layout(payload.getData(),pageGeneration,nonce);
            });
        }
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View custom, CustomViewCallback callback) {
                WebView owner = webView; int generation = pageGeneration; String nonce = introSession.currentToken(pageGeneration);
                fullscreen.show(owner, custom, callback, () -> owner == webView && canContinuePageAction(generation, nonce));
            }
            @Override public void onHideCustomView() { fullscreen.hide(webView); }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> requestMicrophone(request));
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (pendingMicrophoneRequest == request) pendingMicrophoneRequest = null;
                });
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "steps".equalsIgnoreCase(request.getUrl().getHost())) {
                    String nonce = introSession.currentToken(pageGeneration);
                    StepBridgePolicy.Request step = StepBridgePolicy.parse(url, view.getUrl(), request.isForMainFrame(),
                        request.getMethod(), request.isRedirect(), view == webView && canContinuePageAction(pageGeneration, nonce),
                        request.hasGesture(), nonce);
                    if (step != null) steps.handle(step, pageGeneration, nonce);
                    return true;
                }
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "player-quiet".equalsIgnoreCase(request.getUrl().getHost())) {
                    Boolean enabled = PlayerQuietPolicy.parse(url, view.getUrl(), request.isForMainFrame(), request.getMethod(), request.isRedirect(),
                        foreground && !failedNavigation && !rendererGone && !isFinishing() && !isDestroyed(), introSession.currentToken(pageGeneration));
                    if(enabled != null && PlayerQuietState.LIVE.set(enabled) && siteWatch != null) siteWatch.quietChanged();
                    return true;
                }
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "site-watch".equalsIgnoreCase(request.getUrl().getHost())) {
                    SiteWatchPolicy.Request site = SiteWatchPolicy.parse(url, view.getUrl(), request.isForMainFrame(), request.getMethod(), request.isRedirect(),
                        foreground && !failedNavigation && !rendererGone && !isFinishing() && !isDestroyed(), request.hasGesture(), introSession.currentToken(pageGeneration));
                    if (site != null) siteWatch.handle(site, pageGeneration, introSession.currentToken(pageGeneration));
                    return true;
                }
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "update".equalsIgnoreCase(request.getUrl().getHost())) {
                    String action = UpdatePolicy.action(url, view.getUrl(), request.isForMainFrame(), request.getMethod(), request.isRedirect(),
                        foreground && !failedNavigation && !rendererGone && !isFinishing() && !isDestroyed(), request.hasGesture(), introSession.currentToken(pageGeneration));
                    if (action != null) updater.handle(action, pageGeneration, introSession.currentToken(pageGeneration));
                    return true;
                }
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "notifications".equalsIgnoreCase(request.getUrl().getHost())) {
                    PushBridgePolicy.Request push = PushBridgePolicy.parse(url, view.getUrl(), request.isForMainFrame(),
                        request.getMethod(), request.isRedirect(), foreground && !failedNavigation && !rendererGone && !isFinishing() && !isDestroyed(),
                        request.hasGesture(), introSession.currentToken(pageGeneration));
                    if (push != null) handlePushRequest(push);
                    return true;
                }
                if ("adse".equalsIgnoreCase(request.getUrl().getScheme()) && "intro".equalsIgnoreCase(request.getUrl().getHost())) {
                    if (!"GET".equals(request.getMethod()) || request.isRedirect()) return true;
                    TrustedNavigation.IntroRequest intro = TrustedNavigation.introSoundSettings(
                        url, view.getUrl(), request.isForMainFrame(), introSession.currentToken(pageGeneration));
                    if (intro != null) {
                        if (!intro.play) introSound.stop();
                        else if (!failedNavigation && !rendererGone && !isFinishing() && !isDestroyed() &&
                            introSession.consumePlay(pageGeneration, foreground)) introSound.play(intro.theme, intro.volume);
                    }
                    return true;
                }
                String[] theme = TrustedNavigation.themeSettings(url, view.getUrl(), request.isForMainFrame());
                if (theme != null) {
                    themeMode = theme[0];
                    darkTheme = "system".equals(themeMode) ? isSystemDark() : "dark".equals(theme[1]);
                    getPreferences(MODE_PRIVATE).edit().putString("theme_mode", themeMode).putString("theme_resolved", darkTheme ? "dark" : "light").apply();
                    applyNativeTheme();
                    notifyWebSystemTheme();
                    return true;
                }
                if (isTrusted(url)) return false;
                if (TrustedNavigation.isAllowedVideoFrame(url, view.getUrl(), request.isForMainFrame())) return false;
                if (request.isForMainFrame()) { introSound.stop(); introSession.invalidate(); updater.contextLost(); steps.contextLost(); fullscreen.hide(view); siteWatch.close(false); }
                String invitation = invitationTarget(request.getUrl());
                if (request.isForMainFrame() && invitation != null) { view.loadUrl(invitation); return true; }
                if (request.isForMainFrame() && request.hasGesture()) openExternal(request.getUrl());
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                PlayerQuietState.LIVE.reset();
                pageGeneration++;
                steps.contextLost();
                fullscreen.hide(view); siteWatch.close(false);
                updater.contextLost();
                pushReadyGeneration = -1;
                notificationTapInFlight = 0;
                introSound.stop();
                introSession.newPage(pageGeneration);
                denyPendingMicrophone();
                failedNavigation = false;
                if (!isTrusted(url)) { view.stopLoading(); showError("Bu bağlantı ADSE uygulamasına ait değil."); }
                else pendingTarget = url;
            }
            @Override public void onPageCommitVisible(WebView view, String url) {
                if (isTrusted(url) && !failedNavigation) {
                    pendingTarget = HOME;
                    getIntent().setData(null);
                    message.setVisibility(View.GONE);
                    notifyWebSystemTheme();
                    publishIntroToken(view, url, true);
                }
            }
            @Override public void onPageFinished(WebView view, String url) {
                publishIntroToken(view, url, true);
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showError("Bağlantı kurulamadı. İnternetini kontrol edip yeniden deneyebilirsin.");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showError("ADSE şu an açılamadı. Birazdan yeniden deneyelim.");
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                showError("Güvenli bağlantı doğrulanamadı. Telefonunun tarihini ve internet bağlantını kontrol et.");
            }
            @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                PlayerQuietState.LIVE.reset();
                fullscreen.hide(view); siteWatch.close(false);
                denyPendingMicrophone();
                introSound.stop();
                introSession.invalidate();
                rendererGone = true;
                ((android.view.ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                webView = null;
                showError("Uygulamayı yeniden açalım. Kayıtların hesabında duruyor.");
                return true;
            }
        });
        webView.setDownloadListener((url, userAgent, disposition, mime, length) -> openExternal(Uri.parse(url)));
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        String initial = invitationTarget(getIntent().getData());
        pendingTarget = initial == null ? HOME : initial;
        webView.loadUrl(pendingTarget);
        root.post(root::requestApplyInsets);
        applyNativeTheme();
        root.post(this::applyNativeTheme);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (captureNotificationTap(intent)) { deliverNotificationTap(); return; }
        String target = invitationTarget(intent.getData());
        if (target != null && webView != null && !rendererGone) { pendingTarget = target; webView.loadUrl(target); }
    }
    private boolean captureNotificationTap(Intent intent) {
        if (intent == null || !PushNotifications.OPEN_INBOX.equals(intent.getAction())) return false;
        String binding = intent.getStringExtra("adse_notification_binding");
        String event = intent.getStringExtra("adse_notification_event");
        if (!PushBridgePolicy.validBinding(binding) || !binding.equals(PushNotifications.binding(this)) || !PushBridgePolicy.validBinding(event)) return true;
        notificationTaps.enqueue(event, binding);
        // The fixed local action is consumed once; no payload URL or personal data is accepted.
        intent.setAction(Intent.ACTION_MAIN);
        intent.setData(null);
        return true;
    }
    private static String invitationTarget(Uri uri) { return uri == null ? null : TrustedNavigation.invitationTarget(uri.toString()); }
    public static boolean isTrusted(String value) { return TrustedNavigation.isTrusted(value); }
    private boolean isTrustedAudioRequest(PermissionRequest request) {
        String[] resources = request.getResources();
        return webView != null && !rendererGone && !isFinishing() && !isDestroyed() &&
            resources.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]) &&
            TrustedNavigation.canUseMicrophone(request.getOrigin().toString(), webView.getUrl());
    }
    private void requestMicrophone(PermissionRequest request) {
        if (!foreground || !isTrustedAudioRequest(request) || pendingMicrophoneRequest != null || microphonePromptOpen || steps.promptOpen()) {
            request.deny();
            return;
        }
        pendingMicrophoneRequest = request;
        microphonePageGeneration = pageGeneration;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            resolvePendingMicrophone();
            return;
        }
        microphonePromptOpen = true;
        requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MICROPHONE_PERMISSION);
    }
    private void resolvePendingMicrophone() {
        PermissionRequest request = pendingMicrophoneRequest;
        if (request == null || microphonePromptOpen || !foreground) return;
        pendingMicrophoneRequest = null;
        if (microphonePageGeneration == pageGeneration && isTrustedAudioRequest(request) &&
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else request.deny();
    }
    private void denyPendingMicrophone() {
        PermissionRequest request = pendingMicrophoneRequest;
        pendingMicrophoneRequest = null;
        if (request != null) request.deny();
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == NativeSteps.PERMISSION_REQUEST) steps.permissionReturned();
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NativeSteps.PERMISSION_REQUEST) {
            steps.permissionReturned();
            return;
        }
        if (requestCode == NOTIFICATIONS_PERMISSION) {
            notificationPromptOpen = false;
            publishPushStatus();
            if (PushNotifications.granted(this)) requestPushToken();
            return;
        }
        if (requestCode != MICROPHONE_PERMISSION) return;
        microphonePromptOpen = false;
        if (grantResults.length != 1 || grantResults[0] != PackageManager.PERMISSION_GRANTED) denyPendingMicrophone();
        else resolvePendingMicrophone();
    }
    private void openExternal(Uri uri) {
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) return;
        introSound.stop();
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (ActivityNotFoundException ignored) { showError("Bu bağlantıyı açmak için bir tarayıcı gerekiyor."); }
    }
    private void createMessage(FrameLayout root) {
        message = new LinearLayout(this);
        message.setOrientation(LinearLayout.VERTICAL);
        message.setGravity(Gravity.CENTER);
        message.setPadding(dp(32), dp(24), dp(32), dp(24));
        message.setBackgroundColor(CREAM);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.mipmap.ic_launcher_foreground);
        message.addView(mark, new LinearLayout.LayoutParams(dp(86), dp(86)));
        messageText = new TextView(this);
        messageText.setText("İkimizin küçük dünyası açılıyor…");
        messageText.setTextColor(INK);
        messageText.setTextSize(16);
        messageText.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams text = new LinearLayout.LayoutParams(-1, -2);
        text.setMargins(0, dp(22), 0, dp(18));
        message.addView(messageText, text);
        progress = new ProgressBar(this);
        message.addView(progress, new LinearLayout.LayoutParams(dp(30), dp(30)));
        retry = new Button(this);
        retry.setText("Yeniden dene");
        retry.setAllCaps(false);
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(view -> {
            if (rendererGone) { recreate(); return; }
            retry.setVisibility(View.GONE); progress.setVisibility(View.VISIBLE);
            messageText.setText("İkimizin küçük dünyası açılıyor…");
            webView.loadUrl(pendingTarget);
        });
        message.addView(retry, new LinearLayout.LayoutParams(-2, dp(52)));
        root.addView(message, new FrameLayout.LayoutParams(-1, -1));
    }
    private void showError(String text) {
        PlayerQuietState.LIVE.reset();
        if (fullscreen != null) fullscreen.exit();
        if (siteWatch != null) siteWatch.close(false);
        if (updater != null) updater.contextLost();
        if (steps != null) steps.contextLost();
        introSound.stop();
        introSession.invalidate();
        pushReadyGeneration = -1;
        notificationTapInFlight = 0;
        failedNavigation = true;
        messageText.setText(text); progress.setVisibility(View.GONE); retry.setVisibility(View.VISIBLE); message.setVisibility(View.VISIBLE);
    }
    private boolean isSystemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }
    @SuppressWarnings("deprecation")
    private void applyNativeTheme() {
        boolean immersive = fullscreen != null && fullscreen.isShowing();
        int background = immersive ? Color.BLACK : darkTheme ? DARK : CREAM;
        int text = darkTheme ? Color.rgb(245, 234, 240) : INK;
        int accent = darkTheme ? Color.rgb(241, 152, 177) : Color.rgb(184, 63, 96);
        getWindow().setBackgroundDrawable(new ColorDrawable(background));
        getWindow().getDecorView().setBackgroundColor(background);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);
        if (root != null) root.setBackgroundColor(background);
        if (webView != null && !rendererGone) webView.setBackgroundColor(background);
        if (siteWatch != null) siteWatch.theme(darkTheme);
        if (message != null) message.setBackgroundColor(background);
        if (messageText != null) messageText.setTextColor(text);
        if (progress != null) progress.setIndeterminateTintList(ColorStateList.valueOf(accent));
        if (retry != null) {
            retry.setTextColor(text);
            retry.setBackgroundTintList(ColorStateList.valueOf(darkTheme ? Color.rgb(56, 43, 63) : Color.rgb(251, 229, 237)));
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(immersive || darkTheme ? 0 : mask, mask);
            }
        } else {
            View decor = getWindow().getDecorView();
            int flags = decor.getSystemUiVisibility();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility(immersive || darkTheme ? flags & ~mask : flags | mask);
        }
    }
    private void refreshSystemTheme() {
        getTheme().applyStyle(isSystemDark() ? R.style.AppThemeDark : R.style.AppTheme, true);
        if ("system".equals(themeMode)) {
            darkTheme = isSystemDark();
            getPreferences(MODE_PRIVATE).edit().putString("theme_resolved", darkTheme ? "dark" : "light").apply();
        }
        applyNativeTheme();
        notifyWebSystemTheme();
    }
    /** A finite, one-way OS appearance hint; exposes no Java object or privileged API. */
    private void notifyWebSystemTheme() {
        if (webView == null || rendererGone || !isTrusted(webView.getUrl())) return;
        String dark = isSystemDark() ? "true" : "false";
        webView.evaluateJavascript("(function(){document.documentElement.dataset.systemDark='" + dark + "';window.dispatchEvent(new CustomEvent('adse-system-theme',{detail:{dark:" + dark + "}}));})()", null);
    }
    /** One page-bound random capability, exposed only to the trusted top document. */
    private void publishIntroToken(WebView view, String url, boolean committed) {
        if (view == null || view != webView || rendererGone || failedNavigation || !isTrusted(url) ||
            !isTrusted(view.getUrl()) || isFinishing() || isDestroyed()) return;
        String expected = Uri.parse(url).buildUpon().fragment(null).build().toString();
        String current = Uri.parse(view.getUrl()).buildUpon().fragment(null).build().toString();
        if (!expected.equals(current)) return;
        String token = committed ? introSession.committedToken(pageGeneration) : introSession.currentToken(pageGeneration);
        if (token == null) return;
        view.evaluateJavascript("(function(){if(window.top!==window||location.origin!=='https://makel196.github.io'||location.href.split('#')[0]!==" + JSONObject.quote(expected) + "||!(location.pathname==='/adse'||location.pathname.startsWith('/adse/')))return;document.documentElement.dataset.introToken='" + token + "';window.dispatchEvent(new Event('adse-intro-ready'));})()", null);
    }
    private boolean canContinueNativeUpdate(int expectedGeneration, String nonce) {
        return BuildConfig.SELF_UPDATE_ENABLED && foreground && webView != null && !rendererGone && !failedNavigation &&
            !isFinishing() && !isDestroyed() && expectedGeneration == pageGeneration && isTrusted(webView.getUrl()) &&
            nonce != null && nonce.equals(introSession.currentToken(pageGeneration));
    }
    private boolean canContinuePageAction(int expectedGeneration, String nonce) {
        return foreground && webView != null && !rendererGone && !failedNavigation && !isFinishing() && !isDestroyed() &&
            expectedGeneration == pageGeneration && isTrusted(webView.getUrl()) && nonce != null && nonce.equals(introSession.currentToken(pageGeneration));
    }
    private void togglePlayerQuiet() {
        if(!canContinuePageAction(pageGeneration,introSession.currentToken(pageGeneration))) return;
        boolean quiet=!PlayerQuietState.LIVE.suppress();
        if(!PlayerQuietState.LIVE.set(quiet)) return;
        if(siteWatch!=null) siteWatch.quietChanged();
        publishPushEvent("adse-player-quiet","{\"quiet\":"+quiet+"}",pageGeneration,null);
    }
    private void handlePushRequest(PushBridgePolicy.Request request) {
        if ("unbind".equals(request.action)) { PushNotifications.setBinding(this, null); return; }
        if ("bind".equals(request.action)) {
            if (PushNotifications.configured() && PushNotifications.granted(this)) PushNotifications.setBinding(this, request.binding);
            return;
        }
        if ("status".equals(request.action)) {
            // The web listeners are installed before their first status request.
            pushReadyGeneration = pageGeneration;
            publishPushStatus();
            deliverNotificationTap();
            return;
        }
        if ("token".equals(request.action)) {
            if (!PushNotifications.configured() || !PushNotifications.granted(this)) publishPushStatus();
            else requestPushToken();
            return;
        }
        if ("enable".equals(request.action)) {
            if (!PushNotifications.configured()) { publishPushStatus(); return; }
            PushNotifications.createChannel(this);
            if ("denied".equals(PushNotifications.status(this))) {
                // A blocked app/channel or a previous denial may suppress another prompt.
                // The existing gesture-checked action opens only this app's OS settings.
                publishPushStatus();
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
                } catch (ActivityNotFoundException ignored) {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName())));
                    } catch (ActivityNotFoundException unavailable) { publishPushStatus(); }
                }
                return;
            }
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                if (notificationPromptOpen || microphonePromptOpen || steps.promptOpen()) { publishPushStatus(); return; }
                notificationPromptOpen = true;
                pushPreferences.edit().putBoolean("permission_asked", true).apply();
                requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFICATIONS_PERMISSION);
                return;
            }
        }
        publishPushStatus();
        requestPushToken();
    }
    private void publishPushStatus() {
        publishPushEvent("adse-push-status", "{\"status\":" + JSONObject.quote(PushNotifications.status(this)) +
            ",\"configured\":" + PushNotifications.configured() + "}", pageGeneration, null);
    }
    @SuppressWarnings("deprecation")
    private void requestPushToken() {
        if (!foreground || !PushNotifications.configured() || !PushNotifications.granted(this) || tokenRequestInFlight) return;
        int generation = pageGeneration;
        tokenRequestInFlight = true;
        try {
            FirebaseMessaging messaging = FirebaseMessaging.getInstance();
            messaging.setAutoInitEnabled(true);
            messaging.getToken().addOnCompleteListener(task -> {
                tokenRequestInFlight = false;
                if (task.isSuccessful()) {
                    PushNotifications.storeToken(this, task.getResult());
                    publishPushToken(generation);
                }
            });
        } catch (RuntimeException ignored) {
            tokenRequestInFlight = false;
            // The web request owns a timeout; repeating granted would trigger
            // another automatic token request while the network is unavailable.
        }
    }
    private void publishPushToken(int generation) {
        if (pushReadyGeneration != generation || !PushNotifications.configured() || !PushNotifications.granted(this)) return;
        String value = PushNotifications.token(this);
        if (!PushNotifications.validToken(value)) return;
        publishPushEvent("adse-push-token", "{\"token\":" + JSONObject.quote(value) +
            ",\"deviceId\":" + JSONObject.quote(PushNotifications.deviceId(this)) + "}", generation, null);
    }
    private boolean publishPushEvent(String event, String detail, int generation, android.webkit.ValueCallback<String> callback) {
        boolean usable = webView != null && !rendererGone && !failedNavigation && !isFinishing() && !isDestroyed() && isTrusted(webView.getUrl());
        String nonce = introSession.currentToken(pageGeneration);
        if (!PushBridgePolicy.canPublish(generation, pageGeneration, foreground, usable, nonce)) return false;
        String expected = Uri.parse(webView.getUrl()).buildUpon().fragment(null).build().toString();
        String dispatch = detail == null ? "new Event(" + JSONObject.quote(event) + ")" :
            "new CustomEvent(" + JSONObject.quote(event) + ",{detail:" + detail + "})";
        webView.evaluateJavascript("(function(){if(window.top!==window||location.origin!=='https://makel196.github.io'||location.href.split('#')[0]!==" +
            JSONObject.quote(expected) + "||document.documentElement.dataset.introToken!==" + JSONObject.quote(nonce) +
            ")return false;window.dispatchEvent(" + dispatch + ");return true;})()", callback);
        return true;
    }
    private void deliverNotificationTap() {
        long request = notificationTaps.pending();
        if (request == 0 || notificationTapInFlight == request || pushReadyGeneration != pageGeneration) return;
        String binding = notificationTaps.bindingId();
        if (binding != null && !binding.equals(PushNotifications.binding(this))) { notificationTaps.delivered(request); return; }
        notificationTapInFlight = request;
        String eventId = notificationTaps.eventId();
        String detail = eventId == null ? null : "{\"eventId\":" + JSONObject.quote(eventId) + "}";
        if (!publishPushEvent("adse-open-notifications", detail, pageGeneration, delivered -> {
            if (notificationTapInFlight == request) notificationTapInFlight = 0;
            if ("true".equals(delivered)) notificationTaps.delivered(request);
        })) notificationTapInFlight = 0;
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private void handleBack() {
        if (fullscreen != null && fullscreen.exit()) return;
        if (siteWatch != null && siteWatch.isOpen()) { siteWatch.close(true); return; }
        if (rendererGone) { finish(); return; }
        if (isTrusted(webView.getUrl())) {
            webView.evaluateJavascript("(function(){if(document.querySelector('[role=dialog]')){window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true;}return false;})()", handled -> { if (!"true".equals(handled)) backOrFinish(); });
        } else backOrFinish();
    }
    private void backOrFinish() {
        if (isFinishing() || isDestroyed()) return;
        if (webView == null || rendererGone) { finish(); return; }
        if (webView.canGoBack()) webView.goBack(); else finish();
    }
    // API 33+ uses OnBackInvokedDispatcher above; this is only the API 26-32 fallback.
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { handleBack(); }
    @Override protected void onPause() {
        PlayerQuietState.LIVE.foreground(false);
        if (fullscreen != null) fullscreen.exit();
        if (siteWatch != null) siteWatch.onPause();
        foreground = false;
        if (steps != null) steps.onPause();
        if (updater != null) updater.onPause();
        introSound.stop();
        if (!microphonePromptOpen && !notificationPromptOpen) { denyPendingMicrophone(); notifyAppHidden(); }
        if (webView != null) webView.onPause();
        super.onPause();
    }
    private void notifyAppHidden() {
        if (webView != null && !rendererGone && isTrusted(webView.getUrl()))
            webView.evaluateJavascript("window.dispatchEvent(new Event('adse-app-hidden'));", null);
    }
    @Override protected void onStop() { introSound.stop(); denyPendingMicrophone(); notifyAppHidden(); super.onStop(); }
    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        PlayerQuietState.LIVE.foreground(true);
        if (webView != null) webView.onResume();
        resolvePendingMicrophone();
        refreshSystemTheme();
        if (webView != null) publishIntroToken(webView, webView.getUrl(), false);
        if (webView != null && !rendererGone && isTrusted(webView.getUrl())) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('adse-app-resumed'));", null);
        }
        if (steps != null) steps.onResume();
        if (updater != null) updater.onResume();
        if (siteWatch != null) siteWatch.onResume();
        deliverNotificationTap();
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("pending_notification_open", notificationTaps.pending() != 0);
        state.putString("pending_notification_event", notificationTaps.eventId());
        state.putString("pending_notification_binding", notificationTaps.bindingId());
        super.onSaveInstanceState(state);
    }
    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && fullscreen != null) fullscreen.refresh();
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        refreshSystemTheme();
        if (fullscreen != null) fullscreen.refresh();
    }
    @Override protected void onDestroy() {
        PlayerQuietState.LIVE.foreground(false);
        if (fullscreen != null) fullscreen.exit();
        if (siteWatch != null) siteWatch.close(false);
        if (siteCast != null) siteCast.destroy();
        if (updater != null) updater.destroy();
        if (steps != null) steps.destroy();
        introSound.stop(); introSession.invalidate(); denyPendingMicrophone();
        if (pushPreferences != null) pushPreferences.unregisterOnSharedPreferenceChangeListener(pushPreferenceListener);
        if (webView != null) { webView.stopLoading(); webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
