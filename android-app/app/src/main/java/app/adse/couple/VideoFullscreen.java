package app.adse.couple;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;
import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;
import java.util.function.BooleanSupplier;

/** One local fullscreen owner. It never changes media state, volume or screen orientation. */
public final class VideoFullscreen {
    private final Activity activity;
    private final FrameLayout root;
    private final Runnable restored;
    private final Set<WebChromeClient.CustomViewCallback> completed = Collections.newSetFromMap(new WeakHashMap<>());
    private WebView owner;
    private FrameLayout container;
    private View custom;
    private WebChromeClient.CustomViewCallback callback;
    private Runnable surfaceRestore;
    private int systemUi, behavior;
    private boolean statusVisible, navigationVisible;
    private int[] padding;
    public VideoFullscreen(Activity activity, FrameLayout root, Runnable restored) { this.activity = activity; this.root = root; this.restored = restored; }
    public boolean isShowing() { return owner != null; }
    public void show(WebView source, View view, WebChromeClient.CustomViewCallback reply, BooleanSupplier permitted) {
        if (source == null || view == null || reply == null || completed.contains(reply) || owner != null ||
            activity.isFinishing() || activity.isDestroyed() || !permitted.getAsBoolean() || view.getParent() != null) { finish(reply); return; }
        owner = source; custom = view; callback = reply;
        concealBars();
        container = new FrameLayout(activity); container.setBackgroundColor(Color.BLACK);
        container.addView(view, new FrameLayout.LayoutParams(-1, -1));
        root.addView(container, new FrameLayout.LayoutParams(-1, -1));
    }
    /** Expand an existing attached surface in place; no detach, media command or HTML fullscreen call. */
    public boolean expand(WebView source, BooleanSupplier permitted, Runnable enter, Runnable restore) {
        if(source==null||owner!=null||activity.isFinishing()||activity.isDestroyed()||!permitted.getAsBoolean()) return false;
        owner=source; surfaceRestore=restore; concealBars();
        try { enter.run(); return true; } catch(RuntimeException ignored) { exit(); return false; }
    }
    private void concealBars() {
        systemUi = activity.getWindow().getDecorView().getSystemUiVisibility();
        padding = new int[] { root.getPaddingLeft(), root.getPaddingTop(), root.getPaddingRight(), root.getPaddingBottom() };
        root.setPadding(0, 0, 0, 0);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsets insets = root.getRootWindowInsets();
            statusVisible = insets == null || insets.isVisible(WindowInsets.Type.statusBars());
            navigationVisible = insets == null || insets.isVisible(WindowInsets.Type.navigationBars());
            WindowInsetsController controller = activity.getWindow().getInsetsController();
            if (controller != null) {
                behavior = controller.getSystemBarsBehavior();
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else activity.getWindow().getDecorView().setSystemUiVisibility(systemUi | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
    public boolean exit() {
        if (owner == null) return false;
        WebChromeClient.CustomViewCallback reply = callback;
        owner = null; callback = null;
        if (custom != null && custom.getParent() instanceof ViewGroup) ((ViewGroup) custom.getParent()).removeView(custom);
        custom = null;
        if (container != null) root.removeView(container);
        container = null;
        activity.getWindow().getDecorView().setSystemUiVisibility(systemUi);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = activity.getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(behavior);
                if (statusVisible) controller.show(WindowInsets.Type.statusBars()); else controller.hide(WindowInsets.Type.statusBars());
                if (navigationVisible) controller.show(WindowInsets.Type.navigationBars()); else controller.hide(WindowInsets.Type.navigationBars());
            }
        }
        if (padding != null) root.setPadding(padding[0], padding[1], padding[2], padding[3]);
        padding = null;
        Runnable restore=surfaceRestore; surfaceRestore=null;
        if(restore!=null) restore.run();
        finish(reply); restored.run(); root.requestApplyInsets();
        return true;
    }
    public void hide(WebView source) { if (owner == source) exit(); }
    private void finish(WebChromeClient.CustomViewCallback reply) {
        if (reply == null || !completed.add(reply)) return;
        try { reply.onCustomViewHidden(); } catch (RuntimeException ignored) { /* Renderer already gone. */ }
    }
}
