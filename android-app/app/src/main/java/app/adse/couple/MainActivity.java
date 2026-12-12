package app.adse.couple;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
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

/** A small Android host for the same trusted, independently updated ADSE app. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://makel196.github.io/adse/";
    private static final int CREAM = Color.rgb(255, 248, 245);
    private static final int INK = Color.rgb(73, 51, 64);
    private WebView webView;
    private LinearLayout message;
    private TextView messageText;
    private ProgressBar progress;
    private Button retry;
    private boolean rendererGone;
    private boolean failedNavigation;
    private String pendingTarget = HOME;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(CREAM);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            } else view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        webView = new WebView(this);
        webView.setBackgroundColor(CREAM);
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ADSEAndroid/1.0");
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        createMessage(root);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (isTrusted(url)) return false;
                String invitation = invitationTarget(request.getUrl());
                if (request.isForMainFrame() && invitation != null) { view.loadUrl(invitation); return true; }
                if (request.isForMainFrame() && request.hasGesture()) openExternal(request.getUrl());
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                failedNavigation = false;
                if (!isTrusted(url)) { view.stopLoading(); showError("Bu bağlantı ADSE uygulamasına ait değil."); }
                else pendingTarget = url;
            }
            @Override public void onPageCommitVisible(WebView view, String url) {
                if (isTrusted(url) && !failedNavigation) {
                    pendingTarget = HOME;
                    getIntent().setData(null);
                    message.setVisibility(View.GONE);
                }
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
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String target = invitationTarget(intent.getData());
        if (target != null && webView != null && !rendererGone) { pendingTarget = target; webView.loadUrl(target); }
    }
    private static String invitationTarget(Uri uri) { return uri == null ? null : TrustedNavigation.invitationTarget(uri.toString()); }
    public static boolean isTrusted(String value) { return TrustedNavigation.isTrusted(value); }
    private void openExternal(Uri uri) {
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) return;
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
        failedNavigation = true;
        messageText.setText(text); progress.setVisibility(View.GONE); retry.setVisibility(View.VISIBLE); message.setVisibility(View.VISIBLE);
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private void handleBack() {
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
    @Override protected void onPause() { super.onPause(); if (webView != null) webView.onPause(); }
    @Override protected void onResume() { super.onResume(); if (webView != null) webView.onResume(); }
    @Override protected void onDestroy() { if (webView != null) { webView.stopLoading(); webView.destroy(); webView = null; } super.onDestroy(); }
}
