package app.adse.couple;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Build;
import android.os.Looper;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.GridLayout;
import android.widget.TextView;
import java.util.function.DoubleConsumer;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/** ADSE's local player chrome. It never owns shared playback state. */
final class SiteWatchChrome {
    final LinearLayout page, fullscreenPanel, fullscreenTop, fullscreenTransport;
    final FrameLayout fullscreenExit;
    private final Activity activity;
    private final TextView caption, title, subtitle, retry, siteAction, dock, play, clock, durationClock, viewer, backTen, forwardTen, tv, cinemaTitle, speed, quiet, volumeButton, sync;
    private final SeekBar seek;
    private SeekBar volume;
    private TextView menuTitle;
    private final FrameLayout pageClose;
    private final Typeface font, strongFont;
    private final Runnable toggle;
    private final DoubleConsumer seekTo, changeVolume, changeRate;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final FullscreenControls controls = new FullscreenControls();
    private final Runnable hideControls = this::refreshControls;
    private double duration, position, level, currentRate=1;
    private boolean canControl, trackingSeek, trackingVolume;
    private boolean ready, failed, choosingMenu;
    private AlertDialog playerMenu, embedMenu;
    private GridLayout menuChoices;
    private String menuKind;
    private int ink, soft, rose;
    private int safeLeft,safeTop,safeRight,safeBottom,layoutWidth,layoutHeight;

    SiteWatchChrome(Activity activity, Runnable close, Runnable retryPage, Runnable leaveFullscreen, Runnable toggle, DoubleConsumer seekTo, DoubleConsumer changeVolume, DoubleConsumer changeRate, Runnable castVideo, Runnable toggleQuiet, Runnable syncPlayback) {
        this.activity=activity; this.toggle=toggle; this.seekTo=seekTo; this.changeVolume=changeVolume; this.changeRate=changeRate;
        Typeface local;
        try { local=Typeface.createFromAsset(activity.getAssets(), "Manrope_600SemiBold.ttf"); }
        catch (RuntimeException ignored) { local=Typeface.DEFAULT; }
        font=local;
        try { local=Typeface.createFromAsset(activity.getAssets(), "Manrope_800ExtraBold.ttf"); }
        catch (RuntimeException ignored) { local=Typeface.create(font,Typeface.BOLD); }
        strongFont=local;
        page=new LinearLayout(activity); page.setOrientation(LinearLayout.VERTICAL); page.setPadding(dp(16),dp(8),dp(12),dp(8));
        LinearLayout row=new LinearLayout(activity); row.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon=new ImageView(activity); icon.setImageResource(R.mipmap.ic_launcher); icon.setContentDescription("ADSE");
        row.addView(icon,new LinearLayout.LayoutParams(dp(40),dp(40)));
        LinearLayout names=new LinearLayout(activity); names.setOrientation(LinearLayout.VERTICAL); names.setPadding(dp(10),0,dp(6),0);
        title=text("ADSE",18); subtitle=text("Birlikte izleyelim",10); names.addView(title); names.addView(subtitle);
        row.addView(names,new LinearLayout.LayoutParams(0,-2,1));
        siteAction=button("Oynatıcı seç",()->{}); siteAction.setVisibility(View.GONE); row.addView(siteAction,new LinearLayout.LayoutParams(-2,dp(44)));
        retry=button("Yeniden dene",retryPage); retry.setVisibility(View.GONE); row.addView(retry,new LinearLayout.LayoutParams(-2,dp(44)));
        pageClose=closeButton(close); row.addView(pageClose,new LinearLayout.LayoutParams(dp(44),dp(44)));
        page.addView(row,new LinearLayout.LayoutParams(-1,dp(44)));
        LinearLayout info=new LinearLayout(activity); info.setGravity(Gravity.CENTER_VERTICAL);
        caption=text("Film hazırlanıyor…",11); caption.setPadding(dp(2),0,dp(6),0); caption.setMaxLines(3);
        caption.setEllipsize(TextUtils.TruncateAt.END);
        info.addView(caption,new LinearLayout.LayoutParams(0,-2,1));
        dock=button("ADSE’ye dön",()->{}); dock.setVisibility(View.GONE);
        info.addView(dock,new LinearLayout.LayoutParams(-2,dp(44)));
        page.addView(info,new LinearLayout.LayoutParams(-1,dp(48)));
        fullscreenExit=closeButton(leaveFullscreen); fullscreenExit.setContentDescription("Tam ekrandan çık");
        ((TextView)fullscreenExit.getChildAt(0)).setText("↙");
        fullscreenTop=new LinearLayout(activity); fullscreenTop.setGravity(Gravity.CENTER_VERTICAL); fullscreenTop.setPadding(dp(16),dp(8),dp(8),dp(20));
        cinemaTitle=text("adse.",20); cinemaTitle.setLetterSpacing(-.02f);
        cinemaTitle.setTypeface(strongFont);
        fullscreenTop.addView(cinemaTitle,new LinearLayout.LayoutParams(0,dp(44),1)); cinemaTitle.setGravity(Gravity.CENTER_VERTICAL);
        tv=button("Filmi TV’ye gönder",()->{ reveal(); castVideo.run(); });
        iconButton(tv,"cast",0xFFF8F1F5); iconButton((TextView)fullscreenExit.getChildAt(0),"collapse",0xFFF8F1F5);
        fullscreenTop.addView(tv,new LinearLayout.LayoutParams(dp(44),dp(44))); fullscreenTop.addView(fullscreenExit,new LinearLayout.LayoutParams(dp(44),dp(44)));
        fullscreenTransport=new LinearLayout(activity); fullscreenTransport.setGravity(Gravity.CENTER);
        backTen=button("↶ 10",()->{ reveal(); if(canControl) this.seekTo.accept(Math.max(0,position-10)); }); backTen.setContentDescription("10 saniye geri");
        play=button("▶",()->{ reveal(); if(canControl) this.toggle.run(); });
        forwardTen=button("10 ↷",()->{ reveal(); if(canControl&&duration>0) this.seekTo.accept(Math.min(duration,position+10)); }); forwardTen.setContentDescription("10 saniye ileri");
        iconButton(backTen,"back",0xFFF8F1F5); iconButton(forwardTen,"forward",0xFFF8F1F5);
        fullscreenTransport.addView(backTen,new LinearLayout.LayoutParams(dp(44),dp(44)));
        LinearLayout.LayoutParams centerPlay=new LinearLayout.LayoutParams(dp(56),dp(56)); centerPlay.leftMargin=dp(24); centerPlay.rightMargin=dp(24); fullscreenTransport.addView(play,centerPlay);
        fullscreenTransport.addView(forwardTen,new LinearLayout.LayoutParams(dp(44),dp(44)));
        fullscreenPanel=new LinearLayout(activity); fullscreenPanel.setOrientation(LinearLayout.VERTICAL); fullscreenPanel.setPadding(dp(16),dp(8),dp(16),dp(12));
        viewer=text("Oynatıcı yöneticiyi takip ediyor",11); viewer.setPadding(0,0,0,dp(5)); fullscreenPanel.addView(viewer);
        LinearLayout times=new LinearLayout(activity); clock=text("0:00",11); durationClock=text("0:00",11); durationClock.setGravity(Gravity.RIGHT);
        times.addView(clock,new LinearLayout.LayoutParams(0,-2,1)); times.addView(durationClock,new LinearLayout.LayoutParams(0,-2,1)); fullscreenPanel.addView(times);
        seek=new SeekBar(activity); seek.setMax(1000); seek.setContentDescription("Video zamanı");
        fullscreenPanel.addView(seek,new LinearLayout.LayoutParams(-1,dp(44)));
        LinearLayout audio=new SecondaryRow(activity); audio.setGravity(Gravity.CENTER_VERTICAL);
        volumeButton=button("Ses",()->showMenu("volume")); secondary(volumeButton,"volume",0xFFC5B9C8);
        speed=button("1×\nHız",()->showMenu("speed")); speed.setTextColor(0xFFC5B9C8); ((CenteredGlyphTextView)speed).stackText(strongFont);
        sync=button("Eşitle",()->{ reveal(); syncPlayback.run(); }); secondary(sync,"sync",0xFFC5B9C8);
        quiet=button("Bildirim",()->{ reveal(); toggleQuiet.run(); }); secondary(quiet,"bell",0xFFC5B9C8);
        for(TextView item:new TextView[]{volumeButton,speed,sync,quiet}) {
            item.setBackground(new SoftDrawable(0x0DFFFFFF,dp(12)));
            LinearLayout.LayoutParams cell=new LinearLayout.LayoutParams(0,dp(52),1); if(item!=volumeButton) cell.leftMargin=dp(8); audio.addView(item,cell);
        }
        LinearLayout.LayoutParams secondaryBounds=new LinearLayout.LayoutParams(-1,dp(52)); secondaryBounds.gravity=Gravity.CENTER_HORIZONTAL; fullscreenPanel.addView(audio,secondaryBounds);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar,int value,boolean user) { if(user) clock.setText(time(duration*value/1000)); }
            @Override public void onStartTrackingTouch(SeekBar bar) { trackingSeek=true; reveal(); }
            @Override public void onStopTrackingTouch(SeekBar bar) { trackingSeek=false; if(canControl && duration>0) SiteWatchChrome.this.seekTo.accept(duration*bar.getProgress()/1000); reveal(); }
        });
        for(View item:new View[]{play,backTen,forwardTen,tv,fullscreenExit,seek,volumeButton,speed,sync,quiet}) item.setOnFocusChangeListener((view,focused)->refreshControls());
        View.OnLayoutChangeListener arrange=(view,left,top,right,bottom,oldLeft,oldTop,oldRight,oldBottom)->arrangeChrome();
        fullscreenTop.addOnLayoutChangeListener(arrange); fullscreenPanel.addOnLayoutChangeListener(arrange); fullscreenTransport.addOnLayoutChangeListener(arrange);
        fullscreenTop.setOnApplyWindowInsetsListener((view,insets)->{ safeInsets(insets); return insets; });
        fullscreenPanel.setOnApplyWindowInsetsListener((view,insets)->{ safeInsets(insets); return insets; });
        theme(false);
        fullscreen(false,false,false);
    }
    void theme(boolean dark) {
        int background=dark?Color.rgb(27,21,30):Color.rgb(255,248,245);
        ink=dark?Color.rgb(245,234,240):Color.rgb(73,51,64);
        soft=dark?Color.rgb(66,38,51):Color.rgb(251,229,237); rose=dark?Color.rgb(241,152,177):Color.rgb(213,85,119);
        page.setBackgroundColor(background);
        fullscreenTop.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xD9100D16,0x00100D16}));
        fullscreenPanel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x00100D16,0xEB100D16}));
        for(TextView item:new TextView[]{caption,title,subtitle}) item.setTextColor(ink);
        retry.setTextColor(ink); retry.setBackground(new SoftDrawable(soft,dp(12))); paintClose(pageClose);
        siteAction.setTextColor(ink); siteAction.setBackground(new SoftDrawable(soft,dp(12)));
        dock.setTextColor(ink); dock.setBackground(new SoftDrawable(soft,dp(12)));
        for(TextView item:new TextView[]{clock,durationClock,viewer,cinemaTitle,backTen,forwardTen,tv}) item.setTextColor(0xFFF8F1F5);
        android.text.SpannableString brand=new android.text.SpannableString("adse.");
        brand.setSpan(new android.text.style.ForegroundColorSpan(dark?0xFFF198B1:0xFFB83F60),4,5,android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE); cinemaTitle.setText(brand);
        play.setTextColor(0xFF301620); play.setTextSize(22); play.setBackground(new SoftDrawable(0xFFF6A0BC,dp(12)));
        for(TextView item:new TextView[]{backTen,forwardTen,tv}) item.setBackground(new SoftDrawable(0x17FFFFFF,dp(12)));
        TextView exitFace=(TextView)fullscreenExit.getChildAt(0); exitFace.setTextColor(0xFFF8F1F5); exitFace.setBackground(new SoftDrawable(0x66372B3D,dp(12)));
        tintSeek(seek);
    }
    void status(String message) { caption.setText(message); }
    void onDock(Runnable retryDock) { dock.setOnClickListener(view -> retryDock.run()); }
    void showDock(boolean visible) { dock.setVisibility(visible ? View.VISIBLE : View.GONE); }
    void retry(boolean visible) {
        retry.setVisibility(visible?View.VISIBLE:View.GONE);
        if (visible) siteAction.setVisibility(View.GONE);
    }
    void siteHost(String host) {
        subtitle.setSingleLine(true); subtitle.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        subtitle.setText(host);
    }
    void siteAction(String label, Runnable action) {
        siteAction.setText(label); siteAction.setContentDescription(label);
        siteAction.setOnClickListener(action == null ? null : view -> action.run());
        siteAction.setVisibility(action != null && retry.getVisibility()!=View.VISIBLE ? View.VISIBLE : View.GONE);
    }
    void embedChoices(String[] origins, Consumer<String> select) {
        if (embedMenu!=null) embedMenu.dismiss();
        siteAction("Oynatıcı seç", origins.length==0 ? null : () -> {
            LinearLayout panel=new LinearLayout(activity); panel.setOrientation(LinearLayout.VERTICAL);
            panel.setPadding(dp(16),dp(16),dp(16),dp(16));
            TextView heading=text("Oynatıcı seç",16); heading.setTextColor(0xFFFFF5F8); panel.addView(heading);
            TextView hint=text("Yalnızca seçtiğin oynatıcı yenilenir. Açıldığında Oynat’a dokun.",12);
            hint.setTextColor(0xFFE6D9E6); hint.setPadding(0,dp(6),0,dp(8)); panel.addView(hint);
            for (String origin : origins) {
                TextView option=button(origin.substring("https://".length()),()->{
                    if (embedMenu!=null) embedMenu.dismiss();
                    select.accept(origin);
                });
                option.setMinHeight(dp(48)); option.setTextColor(0xFFFFF5F8);
                option.setBackground(new SoftDrawable(0xFF382E40,dp(12)));
                LinearLayout.LayoutParams row=new LinearLayout.LayoutParams(-1,-2); row.topMargin=dp(6); panel.addView(option,row);
            }
            TextView cancel=button("Vazgeç",()->{ if (embedMenu!=null) embedMenu.dismiss(); });
            cancel.setTextColor(0xFFF6A0BC); panel.addView(cancel,new LinearLayout.LayoutParams(-1,dp(48)));
            embedMenu = panelDialog(activity, panel, dp(16));
            embedMenu.setOnDismissListener(dialog->{ if (dialog==embedMenu) embedMenu=null; });
            embedMenu.show();
            if (embedMenu.getWindow()!=null) {
                embedMenu.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
                embedMenu.getWindow().setLayout(Math.min(dp(360),activity.getResources().getDisplayMetrics().widthPixels-dp(32)),-2);
            }
        });
    }
    void media(boolean playing,double position,double duration,double level,double rate,boolean canControl,boolean quietEnabled) {
        this.duration=duration; this.position=position; this.canControl=canControl; this.level=level; this.currentRate=rate;
        iconButton(play,playing?"pause":"play",0xFF301620); play.setContentDescription(playing?"Duraklat":"Oynat"); viewer.setVisibility(canControl?View.GONE:View.VISIBLE);
        fullscreenTransport.setVisibility(controls.active()&&controls.visible()&&canControl?View.VISIBLE:View.GONE);
        seek.setEnabled(canControl&&duration>0); backTen.setEnabled(canControl&&duration>0); forwardTen.setEnabled(canControl&&duration>0);
        speed.setText(PlayerChromeMetrics.rate(rate)+"\nHız"); speed.setEnabled(canControl); speed.setContentDescription(canControl?"Video hızını seç":"Video hızı: "+PlayerChromeMetrics.rate(rate)+", yöneticiyi takip ediyor");
        if(!canControl&&"speed".equals(menuKind)) dismissMenu();
        quiet.setText(quietEnabled?"Gizli":"Bildirim"); secondary(quiet,"bell",quietEnabled?0xFFF6A0BC:0xFFC5B9C8); quiet.setContentDescription(quietEnabled?"ADSE bildirimlerini göster":"İzlerken ADSE bildirimlerini gizle");
        if(!trackingSeek) { seek.setProgress(duration>0?(int)Math.round(Math.min(1,position/duration)*1000):0); clock.setText(time(position)); durationClock.setText(time(duration)); }
        if(volume!=null&&!trackingVolume) volume.setProgress((int)Math.round(level*100));
        this.playing=playing; refreshControls();
    }
    private boolean playing;
    void fullscreen(boolean active,boolean ready,boolean failed) {
        this.ready=ready; this.failed=failed;
        if(active&&!controls.active()) { controls.activate(SystemClock.elapsedRealtime()); fullscreenTop.requestApplyInsets(); fullscreenPanel.requestApplyInsets(); }
        else if(!active) { controls.deactivate(); dismissMenu(); }
        refreshControls();
    }
    boolean hidden() { return controls.active()&&!controls.visible(); }
    void reveal() { controls.reveal(SystemClock.elapsedRealtime()); refreshControls(); }
    void hide() { refreshControls(); controls.hide(); refreshControls(); }
    private void refreshControls() {
        handler.removeCallbacks(hideControls);
        long now=SystemClock.elapsedRealtime();
        AccessibilityManager accessibility=(AccessibilityManager)activity.getSystemService(Activity.ACCESSIBILITY_SERVICE);
        boolean focused=fullscreenTop.hasFocus()||fullscreenPanel.hasFocus()||fullscreenTransport.hasFocus();
        boolean exploring=accessibility!=null&&accessibility.isTouchExplorationEnabled();
        controls.update(now,ready,playing,failed||trackingSeek||trackingVolume||choosingMenu||focused||exploring); controls.tick(now);
        boolean visible=controls.active()&&controls.visible();
        for(View item:new View[]{fullscreenTop,fullscreenPanel,fullscreenTransport}) {
            boolean show=visible&&(item!=fullscreenTransport||canControl);
            item.setVisibility(show?View.VISIBLE:View.GONE);
            item.setImportantForAccessibility(show?View.IMPORTANT_FOR_ACCESSIBILITY_AUTO:View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        }
        long remaining=controls.remaining(now); if(remaining>=0) handler.postDelayed(hideControls,Math.max(1,remaining));
    }
    /** Keep the continuous corners fixed when a long list scrolls inside the dialog. */
    static AlertDialog panelDialog(Activity context, LinearLayout panel, int radius) {
        ScrollView scroll = new ScrollView(context);
        scroll.setBackground(new SoftDrawable(0xFF27202E, radius));
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setPadding(0, panel.getPaddingTop(), 0, panel.getPaddingBottom());
        panel.setPadding(panel.getPaddingLeft(), 0, panel.getPaddingRight(), 0);
        scroll.addView(panel);
        return new AlertDialog.Builder(context).setView(scroll).create();
    }
    private void showMenu(String kind) {
        if(!controls.active()||choosingMenu||"speed".equals(kind)&&!canControl) return;
        reveal(); choosingMenu=true; menuKind=kind; refreshControls();
        LinearLayout panel=new LinearLayout(activity); panel.setOrientation(LinearLayout.VERTICAL); panel.setPadding(dp(12),dp(10),dp(12),dp(14));
        LinearLayout heading=new LinearLayout(activity); heading.setGravity(Gravity.CENTER_VERTICAL);
        menuTitle=text("speed".equals(kind)?"Oynatma hızı":"Video sesi · "+Math.round(level*100)+"%",12); menuTitle.setTextColor(0xFFFFF5F8); heading.addView(menuTitle,new LinearLayout.LayoutParams(0,-2,1));
        FrameLayout close=closeButton(this::dismissMenu); close.setContentDescription("Oynatıcı menüsünü kapat"); TextView face=(TextView)close.getChildAt(0); iconButton(face,"close",0xFFFFF5F8); face.setBackground(new SoftDrawable(0xFF382E40,dp(12)));
        heading.addView(close,new LinearLayout.LayoutParams(dp(44),dp(44))); panel.addView(heading);
        if("speed".equals(kind)) {
            GridLayout choices=new GridLayout(activity); menuChoices=choices; choices.setColumnCount(3);
            for(double value:new double[]{.75,1,1.25,1.5,2}) {
                boolean selected=value==currentRate;
                TextView option=button(PlayerChromeMetrics.rate(value),()->{ if(canControl&&controls.active()) changeRate.accept(value); dismissMenu(); });
                option.setPadding(dp(8),0,dp(8),0); option.setSingleLine(true); option.setTextColor(selected?0xFF301620:0xFFFFF5F8); option.setTextSize(13); option.setBackground(new SoftDrawable(selected?0xFFF6A0BC:0xFF382E40,dp(12))); option.setSelected(selected); option.setContentDescription(PlayerChromeMetrics.rate(value)+(selected?", seçili":""));
                GridLayout.LayoutParams cell=new GridLayout.LayoutParams(); cell.width=0; cell.height=dp(44); cell.columnSpec=GridLayout.spec(GridLayout.UNDEFINED,1f); cell.setMargins(dp(4),dp(4),dp(4),dp(4)); choices.addView(option,cell);
            }
            panel.addView(choices,new LinearLayout.LayoutParams(-1,-2));
        } else {
            volume=new SeekBar(activity); volume.setMax(100); volume.setProgress((int)Math.round(level*100)); volume.setContentDescription("Bu telefonun video sesi"); tintSeek(volume);
            volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override public void onProgressChanged(SeekBar bar,int value,boolean user) { if(menuTitle!=null) menuTitle.setText("Video sesi · "+value+"%"); if(user&&controls.active()) changeVolume.accept(value/100.0); }
                @Override public void onStartTrackingTouch(SeekBar bar) { trackingVolume=true; reveal(); }
                @Override public void onStopTrackingTouch(SeekBar bar) { trackingVolume=false; reveal(); }
            });
            panel.addView(volume,new LinearLayout.LayoutParams(-1,dp(44)));
        }
        playerMenu=panelDialog(activity, panel, dp(12));
        playerMenu.setOnDismissListener(dialog->{ choosingMenu=false; playerMenu=null; menuKind=null; menuChoices=null; volume=null; menuTitle=null; trackingVolume=false; reveal(); });
        playerMenu.show();
        if(playerMenu.getWindow()!=null) {
            playerMenu.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
            resizeMenu();
        }
    }
    private void resizeMenu() {
        if(playerMenu==null||playerMenu.getWindow()==null) return;
        int window=activity.getWindow().getDecorView().getWidth(); if(window<1) window=activity.getResources().getDisplayMetrics().widthPixels;
        float density=activity.getResources().getDisplayMetrics().density;
        int width=PlayerChromeMetrics.menuWidth(Math.max(0,window-safeLeft-safeRight),density,"speed".equals(menuKind));
        if(menuChoices!=null) menuChoices.setColumnCount(PlayerChromeMetrics.speedColumns(width,density));
        playerMenu.getWindow().setLayout(width,-2);
    }
    private void safeInsets(WindowInsets insets) {
        int left=0,top=0,right=0,bottom=0;
        if(Build.VERSION.SDK_INT>=28&&insets.getDisplayCutout()!=null) { left=insets.getDisplayCutout().getSafeInsetLeft(); top=insets.getDisplayCutout().getSafeInsetTop(); right=insets.getDisplayCutout().getSafeInsetRight(); bottom=insets.getDisplayCutout().getSafeInsetBottom(); }
        if(Build.VERSION.SDK_INT>=29) { android.graphics.Insets gestures=insets.getSystemGestureInsets(); left=Math.max(left,gestures.left); top=Math.max(top,gestures.top); right=Math.max(right,gestures.right); bottom=Math.max(bottom,gestures.bottom); }
        if(safeLeft==left&&safeTop==top&&safeRight==right&&safeBottom==bottom) return;
        safeLeft=left; safeTop=top; safeRight=right; safeBottom=bottom;
        fullscreenTop.setPadding(dp(16)+left,dp(8)+top,dp(8)+right,dp(20));
        fullscreenPanel.setPadding(dp(16)+left,dp(8),dp(16)+right,dp(12)+bottom); resizeMenu();
    }
    private void arrangeChrome() {
        View parent=fullscreenTransport.getParent() instanceof View?(View)fullscreenTransport.getParent():null;
        if(parent==null) return;
        if(parent.getWidth()!=layoutWidth||parent.getHeight()!=layoutHeight) { layoutWidth=parent.getWidth(); layoutHeight=parent.getHeight(); resizeMenu(); }
        if(!controls.active()||!controls.visible()||fullscreenTransport.getVisibility()!=View.VISIBLE||fullscreenTransport.getHeight()<1) return;
        float half=fullscreenTransport.getHeight()/2f;
        float minimum=fullscreenTop.getBottom()+dp(8)+half,maximum=fullscreenPanel.getTop()-dp(8)-half;
        float center=layoutHeight/2f;
        center=minimum<=maximum?Math.max(minimum,Math.min(maximum,center)):(fullscreenTop.getBottom()+fullscreenPanel.getTop())/2f;
        fullscreenTransport.setTranslationY(center-(fullscreenTransport.getTop()+half));
    }
    private void dismissMenu() { if(playerMenu!=null) playerMenu.dismiss(); }
    private void tintSeek(SeekBar item) { item.setProgressTintList(ColorStateList.valueOf(0xFFF6A0BC)); item.setThumbTintList(ColorStateList.valueOf(0xFFF6A0BC)); item.setProgressBackgroundTintList(ColorStateList.valueOf(0x665B4B61)); }
    private void iconButton(TextView item,String glyph,int color) { ((CenteredGlyphTextView)item).icon(glyph,color,dp(22)); }
    private void secondary(TextView item,String glyph,int color) { item.setTextColor(color); ((CenteredGlyphTextView)item).stackIcon(glyph,color,dp(22)); }
    void dispose() { handler.removeCallbacks(hideControls); controls.deactivate(); dismissMenu(); if (embedMenu!=null) embedMenu.dismiss(); }
    private TextView text(String value,int size) { TextView item=new CenteredGlyphTextView(activity); item.setText(value); item.setTextSize(size); item.setTypeface(font); return item; }
    private TextView button(String label,Runnable action) { TextView item=text(label,12); item.setGravity(Gravity.CENTER); item.setPadding(dp(12),0,dp(12),0); item.setContentDescription(label); item.setClickable(true); item.setFocusable(true); item.setOnClickListener(v->action.run()); return item; }
    private FrameLayout closeButton(Runnable action) {
        FrameLayout touch=new FrameLayout(activity); TextView face=text("×",18); face.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams bounds=new FrameLayout.LayoutParams(dp(30),dp(30),Gravity.CENTER); touch.addView(face,bounds);
        touch.setContentDescription("Film penceresini kapat"); touch.setClickable(true); touch.setFocusable(true); touch.setOnClickListener(v->action.run()); return touch;
    }
    private void paintClose(FrameLayout touch) { TextView face=(TextView)touch.getChildAt(0); face.setTextColor(ink); face.setBackground(new SoftDrawable(soft,dp(12))); }
    private int dp(int value) { return Math.round(value*activity.getResources().getDisplayMetrics().density); }
    private static String time(double value) { return PlayerChromeMetrics.time(value); }

    private static final class CenteredGlyphTextView extends TextView {
        private Drawable glyph;
        private String glyphName;
        private int glyphColor,glyphSize;
        private boolean stacked,textTop;
        private Typeface strongFont;
        private final android.text.TextPaint stackPaint=new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        CenteredGlyphTextView(Activity activity) { super(activity); }
        private void useGlyph(String name,int color,int size) {
            if(glyph==null||!name.equals(glyphName)||size!=glyphSize) {
                if(glyph!=null) glyph.setCallback(null);
                glyph=new PlayerGlyph(getContext(),name,color,size); glyph.setCallback(this); glyphName=name; glyphSize=size;
            } else if(color!=glyphColor) glyph.setTint(color);
            glyphColor=color; setCompoundDrawables(null,null,null,null);
        }
        void icon(String name,int color,int size) { useGlyph(name,color,size); stacked=false; textTop=false; setText(""); invalidate(); }
        private void stackPadding() { int padding=Math.round(4*getResources().getDisplayMetrics().density); setPadding(padding,padding,padding,padding); }
        void stackIcon(String name,int color,int size) { useGlyph(name,color,size); stacked=true; textTop=false; setTextSize(10); stackPadding(); invalidate(); }
        void stackText(Typeface strong) {
            if(glyph!=null) glyph.setCallback(null);
            glyph=null; glyphName=null; stacked=true; textTop=true; strongFont=strong;
            setCompoundDrawables(null,null,null,null); setTextSize(10); invalidate();
        }
        @Override protected boolean verifyDrawable(Drawable value) { return value==glyph||super.verifyDrawable(value); }
        @Override protected void drawableStateChanged() { super.drawableStateChanged(); if(glyph!=null) glyph.setState(getDrawableState()); }
        @Override protected void onDraw(Canvas canvas) {
            if(stacked) { drawStack(canvas); return; }
            if(glyph==null) { super.onDraw(canvas); return; }
            int width=Math.min(getWidth(),glyph.getIntrinsicWidth()),height=Math.min(getHeight(),glyph.getIntrinsicHeight());
            int save=canvas.save(); canvas.translate((getWidth()-width)/2f,(getHeight()-height)/2f);
            glyph.setAlpha(isEnabled()?255:100); glyph.setBounds(0,0,width,height); glyph.draw(canvas); canvas.restoreToCount(save);
        }
        private void drawStack(Canvas canvas) {
            float density=getResources().getDisplayMetrics().density,scaled=getResources().getDisplayMetrics().scaledDensity;
            float topHeight=textTop?22*scaled:22*density,gap=3*density,line=15*scaled;
            float top=(getHeight()-topHeight-gap-line)/2f;
            String value=getText().toString(),caption=value;
            if(textTop) {
                int split=value.indexOf('\n'); String headline=split<0?value:value.substring(0,split); caption=split<0?"":value.substring(split+1);
                drawLine(canvas,headline,top,topHeight,16*scaled,strongFont);
            } else if(glyph!=null) {
                int width=Math.min(getWidth(),glyph.getIntrinsicWidth()),height=Math.min(Math.round(topHeight),glyph.getIntrinsicHeight());
                int save=canvas.save(); canvas.translate((getWidth()-width)/2f,top+(topHeight-height)/2f);
                glyph.setAlpha(isEnabled()?255:100); glyph.setBounds(0,0,width,height); glyph.draw(canvas); canvas.restoreToCount(save);
            }
            drawLine(canvas,caption,top+topHeight+gap,line,10*scaled,getTypeface());
        }
        private void drawLine(Canvas canvas,String value,float top,float height,float size,Typeface typeface) {
            stackPaint.setTypeface(typeface); stackPaint.setTextSize(size); stackPaint.setTextAlign(Paint.Align.CENTER); stackPaint.setColor(getCurrentTextColor());
            // A viewer's rate is readonly information, matching the undimmed web speed label.
            stackPaint.setAlpha(Math.round(Color.alpha(getCurrentTextColor())*(isEnabled()||textTop?1f:.4f)));
            CharSequence label=TextUtils.ellipsize(value,stackPaint,Math.max(0,getWidth()-getPaddingLeft()-getPaddingRight()),TextUtils.TruncateAt.END);
            Paint.FontMetrics metrics=stackPaint.getFontMetrics();
            canvas.drawText(label.toString(),getWidth()/2f,top+(height-metrics.descent-metrics.ascent)/2f,stackPaint);
        }
    }
    private static final class SecondaryRow extends LinearLayout {
        SecondaryRow(Activity activity) { super(activity); }
        @Override protected void onMeasure(int width,int height) {
            int available=MeasureSpec.getMode(width)==MeasureSpec.UNSPECIFIED?Integer.MAX_VALUE:MeasureSpec.getSize(width);
            int capped=PlayerChromeMetrics.secondaryWidth(available,getResources().getDisplayMetrics().density);
            super.onMeasure(MeasureSpec.makeMeasureSpec(capped,MeasureSpec.EXACTLY),height);
        }
    }

    /** 0.6 continuous corners, adapted from figma-squircle (MIT; see assets/figma-squircle-LICENSE.txt). */
    static Path shape(float width,float height,float radius) {
        Path path=new Path(); if(width<=0||height<=0) return path;
        double r=Math.min(radius,Math.min(width,height)/2), budget=Math.min(width,height)/2, s=.6, p=(1+s)*r;
        if(r<=0) { path.addRect(0,0,width,height,Path.Direction.CW); return path; }
        double arc=90*(1-s), length=Math.sin(Math.toRadians(arc/2))*r*Math.sqrt(2), distance=r*Math.tan(Math.toRadians((90-arc)/4));
        double c=distance*Math.cos(Math.toRadians(45*s)), d=c*Math.tan(Math.toRadians(45*s)), b=(p-length-c-d)/3, a=2*b;
        if(p>budget) { double available=budget-d-length-c; b=Math.min(b,available-available/6); a=available-b; p=budget; }
        path.moveTo((float)(width-p),0); path.rCubicTo((float)a,0,(float)(a+b),0,(float)(a+b+c),(float)d);
        path.arcTo(new RectF((float)(width-2*r),0,width,(float)(2*r)),(float)(-90+45*s),(float)arc);
        path.rCubicTo((float)d,(float)c,(float)d,(float)(b+c),(float)d,(float)(a+b+c)); path.lineTo(width,(float)(height-p));
        path.rCubicTo(0,(float)a,0,(float)(a+b),(float)-d,(float)(a+b+c));
        path.arcTo(new RectF((float)(width-2*r),(float)(height-2*r),width,height),(float)(45*s),(float)arc);
        path.rCubicTo((float)-c,(float)d,(float)(-b-c),(float)d,(float)(-a-b-c),(float)d); path.lineTo((float)p,height);
        path.rCubicTo((float)-a,0,(float)(-a-b),0,(float)(-a-b-c),(float)-d);
        path.arcTo(new RectF(0,(float)(height-2*r),(float)(2*r),height),(float)(90+45*s),(float)arc);
        path.rCubicTo((float)-d,(float)-c,(float)-d,(float)(-b-c),(float)-d,(float)(-a-b-c)); path.lineTo(0,(float)p);
        path.rCubicTo(0,(float)-a,0,(float)(-a-b),(float)d,(float)(-a-b-c));
        path.arcTo(new RectF(0,0,(float)(2*r),(float)(2*r)),(float)(180+45*s),(float)arc);
        path.rCubicTo((float)c,(float)-d,(float)(b+c),(float)-d,(float)(a+b+c),(float)-d); path.close(); return path;
    }
    static final class SoftDrawable extends Drawable {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG); private final float radius;
        SoftDrawable(int color,float radius) { paint.setColor(color); this.radius=radius; }
        @Override public void draw(Canvas canvas) { canvas.drawPath(shape(getBounds().width(),getBounds().height(),radius),paint); }
        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
        @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
    static final class ClipFrame extends FrameLayout {
        private boolean interactive=true, rounded;
        private boolean blankGesture, tapCandidate, hiddenAtStart;
        private int pointerId;
        private float downX,downY;
        private long downTime;
        private final int touchSlop;
        private BooleanSupplier fullscreenHidden;
        private Runnable revealControls, touchControls, hideControls;
        private View[] nativeControls=new View[0];
        private float fullWidth,fullHeight,offsetX,offsetY,radius;
        ClipFrame(Activity activity) { super(activity); setClipChildren(true); setClipToPadding(true); touchSlop=ViewConfiguration.get(activity).getScaledTouchSlop(); }
        void clip(float width,float height,float x,float y,float radius) { rounded=radius>0; fullWidth=width; fullHeight=height; offsetX=x; offsetY=y; this.radius=radius; invalidate(); }
        void interactive(boolean value) { interactive=value; if(!value) { blankGesture=false; tapCandidate=false; } setAlpha(value?1:0); setImportantForAccessibility(value?View.IMPORTANT_FOR_ACCESSIBILITY_AUTO:View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); }
        void fullscreenTouch(BooleanSupplier hidden,Runnable reveal,Runnable touch) { fullscreenTouch(hidden,reveal,touch,null); }
        void fullscreenTouch(BooleanSupplier hidden,Runnable reveal,Runnable touch,Runnable hide,View... controls) {
            fullscreenHidden=hidden; revealControls=reveal; touchControls=touch; hideControls=hide;
            nativeControls=controls==null?new View[0]:controls.clone(); blankGesture=false; tapCandidate=false;
        }
        private boolean controlAt(float x,float y) {
            for(View root:nativeControls) if(controlAt(root,x,y)) return true;
            return false;
        }
        private boolean controlAt(View item,float x,float y) {
            if(item==null||item.getVisibility()!=View.VISIBLE) return false;
            Rect bounds=new Rect();
            if(!item.getGlobalVisibleRect(bounds)||x<bounds.left||x>=bounds.right||y<bounds.top||y>=bounds.bottom) return false;
            // Disabled native controls still consume their area; their tap must not reach the film.
            if(item.isClickable()||item.isLongClickable()||item instanceof SeekBar) return true;
            if(item instanceof ViewGroup) {
                ViewGroup group=(ViewGroup)item;
                for(int index=group.getChildCount()-1;index>=0;index--) if(controlAt(group.getChildAt(index),x,y)) return true;
            }
            return false;
        }
        @Override public boolean dispatchTouchEvent(MotionEvent event) {
            if(!interactive) return false;
            if(event.getActionMasked()==MotionEvent.ACTION_DOWN) {
                hiddenAtStart=fullscreenHidden!=null&&fullscreenHidden.getAsBoolean();
                blankGesture=hiddenAtStart||(hideControls!=null&&!controlAt(event.getRawX(),event.getRawY()));
                tapCandidate=blankGesture&&event.getPointerCount()==1;
                pointerId=event.getPointerId(0); downX=event.getX(); downY=event.getY(); downTime=event.getEventTime();
                if(!blankGesture&&touchControls!=null) touchControls.run();
            }
            // Consume the entire blank gesture, including canceled drags: it never reaches the film.
            if(blankGesture) {
                int index=event.findPointerIndex(pointerId);
                if(index<0||event.getPointerCount()!=1||event.getActionMasked()==MotionEvent.ACTION_POINTER_DOWN) tapCandidate=false;
                if(index>=0) {
                    float dx=event.getX(index)-downX,dy=event.getY(index)-downY;
                    if(dx*dx+dy*dy>touchSlop*touchSlop) tapCandidate=false;
                }
                if(event.getActionMasked()==MotionEvent.ACTION_UP) {
                    boolean tap=tapCandidate&&event.getEventTime()-downTime<=ViewConfiguration.getLongPressTimeout()
                            &&(hiddenAtStart||!controlAt(event.getRawX(),event.getRawY()));
                    blankGesture=false; tapCandidate=false;
                    Runnable action=hiddenAtStart?revealControls:hideControls;
                    if(tap&&action!=null) action.run();
                } else if(event.getActionMasked()==MotionEvent.ACTION_CANCEL) { blankGesture=false; tapCandidate=false; }
                return true;
            }
            return super.dispatchTouchEvent(event);
        }
        @Override public void draw(Canvas canvas) {
            int save=canvas.save();
            if(rounded) { Path path=shape(fullWidth,fullHeight,radius); path.offset(offsetX,offsetY); canvas.clipPath(path); }
            super.draw(canvas); canvas.restoreToCount(save);
        }
    }
}
