package app.adse.couple;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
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
    private final Runnable entered;
    private final Runnable restored;
    private final Runnable hideAfterLayout = this::hideBars;
    private final Set<WebChromeClient.CustomViewCallback> completed = Collections.newSetFromMap(new WeakHashMap<>());
    private WebView owner;
    private FrameLayout container;
    private View custom;
    private WebChromeClient.CustomViewCallback callback;
    private Runnable surfaceRestore;
    private int systemUi, behavior, cutoutMode;
    private boolean capturedBehavior;
    private boolean statusVisible, navigationVisible;
    private int[] padding;
    public VideoFullscreen(Activity activity, FrameLayout root, Runnable entered, Runnable restored) {
        this.activity = activity;
        this.root = root;
        this.entered = entered;
        this.restored = restored;
    }
    public boolean isShowing() { return owner != null; }
    public void show(WebView source, View view, WebChromeClient.CustomViewCallback reply, BooleanSupplier permitted) {
        if (source == null || view == null || reply == null || completed.contains(reply) || owner != null ||
            activity.isFinishing() || activity.isDestroyed() || !permitted.getAsBoolean() || view.getParent() != null) { finish(reply); return; }
        owner = source; custom = view; callback = reply;
        try {
            prepareWindow();
            container = new FrameLayout(activity);
            container.setBackgroundColor(Color.BLACK);
            container.addView(view, new FrameLayout.LayoutParams(-1, -1));
            root.addView(container, new FrameLayout.LayoutParams(-1, -1));
            refresh();
        } catch (RuntimeException detached) {
            exit();
        }
    }
    /** Expand an existing attached surface in place; no detach, media command or HTML fullscreen call. */
    public boolean expand(WebView source, BooleanSupplier permitted, Runnable enter, Runnable restore) {
        if(source==null||owner!=null||activity.isFinishing()||activity.isDestroyed()||!permitted.getAsBoolean()) return false;
        owner=source; surfaceRestore=restore;
        try { prepareWindow(); enter.run(); refresh(); return true; }
        catch(RuntimeException ignored) { exit(); return false; }
    }
    private void prepareWindow() {
        Window window = activity.getWindow();
        systemUi = window.getDecorView().getSystemUiVisibility();
        padding = new int[] { root.getPaddingLeft(), root.getPaddingTop(), root.getPaddingRight(), root.getPaddingBottom() };
        capturedBehavior = false;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsets insets = root.getRootWindowInsets();
            statusVisible = insets == null || insets.isVisible(WindowInsets.Type.statusBars());
            navigationVisible = insets == null || insets.isVisible(WindowInsets.Type.navigationBars());
        }
        if (Build.VERSION.SDK_INT >= 28) {
            cutoutMode = window.getAttributes().layoutInDisplayCutoutMode;
            setCutoutMode(Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES);
        }
        entered.run();
    }
    private void setCutoutMode(int mode) {
        if (Build.VERSION.SDK_INT < 28) return;
        Window window = activity.getWindow();
        WindowManager.LayoutParams attributes = window.getAttributes();
        if (attributes.layoutInDisplayCutoutMode == mode) return;
        attributes.layoutInDisplayCutoutMode = mode;
        window.setAttributes(attributes);
    }
    /** Reassert immersion after Chromium attaches its surface or the display rotates.
     * Do not capture a second snapshot of already hidden bars or zero padding. */
    public void refresh() {
        if (!isShowing()) return;
        root.setPadding(0, 0, 0, 0);
        root.requestApplyInsets();
        hideBars();
        root.removeCallbacks(hideAfterLayout);
        root.postOnAnimation(hideAfterLayout);
    }
    private void hideBars() {
        if (!isShowing() || activity.isFinishing() || activity.isDestroyed()) return;
        Window window = activity.getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                if (!capturedBehavior) {
                    behavior = controller.getSystemBarsBehavior();
                    capturedBehavior = true;
                }
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            int layout = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            int hidden = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            window.getDecorView().setSystemUiVisibility((systemUi & ~light) | layout | hidden);
        }
    }
    public boolean exit() {
        if (owner == null) return false;
        WebChromeClient.CustomViewCallback reply = callback;
        owner = null; callback = null;
        root.removeCallbacks(hideAfterLayout);
        if (custom != null && custom.getParent() instanceof ViewGroup) ((ViewGroup) custom.getParent()).removeView(custom);
        custom = null;
        if (container != null) root.removeView(container);
        container = null;
        setCutoutMode(cutoutMode);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = activity.getWindow().getInsetsController();
            if (controller != null) {
                if (capturedBehavior) controller.setSystemBarsBehavior(behavior);
                if (statusVisible) controller.show(WindowInsets.Type.statusBars()); else controller.hide(WindowInsets.Type.statusBars());
                if (navigationVisible) controller.show(WindowInsets.Type.navigationBars()); else controller.hide(WindowInsets.Type.navigationBars());
            }
        } else activity.getWindow().getDecorView().setSystemUiVisibility(systemUi);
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
