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
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.accessibility.AccessibilityManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.GridLayout;
import android.widget.TextView;
import java.util.function.DoubleConsumer;
import java.util.function.BooleanSupplier;

/** ADSE's local player chrome. It never owns shared playback state. */
final class SiteWatchChrome {
    final LinearLayout page, fullscreenPanel, fullscreenTop, fullscreenTransport;
    final FrameLayout fullscreenExit;
    private final Activity activity;
    private final TextView caption, title, subtitle, retry, play, clock, durationClock, viewer, backTen, forwardTen, tv, cinemaTitle, speed, quiet, volumeButton, sync;
    private final SeekBar seek;
    private SeekBar volume;
    private TextView menuTitle;
    private final FrameLayout pageClose;
    private final Typeface font;
    private final Runnable toggle;
    private final DoubleConsumer seekTo, changeVolume, changeRate;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final FullscreenControls controls = new FullscreenControls();
    private final Runnable hideControls = this::refreshControls;
    private double duration, position, level, currentRate=1;
    private boolean canControl, trackingSeek, trackingVolume;
    private boolean ready, failed, choosingMenu;
    private AlertDialog playerMenu;
    private String menuKind;
    private int ink, soft, rose;

    SiteWatchChrome(Activity activity, Runnable close, Runnable retryPage, Runnable leaveFullscreen, Runnable toggle, DoubleConsumer seekTo, DoubleConsumer changeVolume, DoubleConsumer changeRate, Runnable displaySettings, Runnable toggleQuiet, Runnable syncPlayback) {
        this.activity=activity; this.toggle=toggle; this.seekTo=seekTo; this.changeVolume=changeVolume; this.changeRate=changeRate;
        Typeface local;
        try { local=Typeface.createFromAsset(activity.getAssets(), "Manrope_600SemiBold.ttf"); }
        catch (RuntimeException ignored) { local=Typeface.DEFAULT; }
        font=local;
        page=new LinearLayout(activity); page.setOrientation(LinearLayout.VERTICAL); page.setPadding(dp(16),dp(8),dp(12),dp(8));
        LinearLayout row=new LinearLayout(activity); row.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon=new ImageView(activity); icon.setImageResource(R.mipmap.ic_launcher); icon.setContentDescription("ADSE");
        row.addView(icon,new LinearLayout.LayoutParams(dp(40),dp(40)));
        LinearLayout names=new LinearLayout(activity); names.setOrientation(LinearLayout.VERTICAL); names.setPadding(dp(10),0,dp(6),0);
        title=text("ADSE",18); subtitle=text("Birlikte izleyelim",10); names.addView(title); names.addView(subtitle);
        row.addView(names,new LinearLayout.LayoutParams(0,-2,1));
        retry=button("Yeniden dene",retryPage); retry.setVisibility(View.GONE); row.addView(retry,new LinearLayout.LayoutParams(-2,dp(44)));
        pageClose=closeButton(close); row.addView(pageClose,new LinearLayout.LayoutParams(dp(44),dp(44)));
        page.addView(row,new LinearLayout.LayoutParams(-1,dp(44)));
        caption=text("Film hazırlanıyor…",11); caption.setPadding(dp(2),dp(7),dp(2),0); caption.setMaxLines(3);
        page.addView(caption,new LinearLayout.LayoutParams(-1,dp(48)));
        fullscreenExit=closeButton(leaveFullscreen); fullscreenExit.setContentDescription("Tam ekrandan çık");
        ((TextView)fullscreenExit.getChildAt(0)).setText("↙");
        fullscreenTop=new LinearLayout(activity); fullscreenTop.setGravity(Gravity.CENTER_VERTICAL); fullscreenTop.setPadding(dp(16),dp(8),dp(8),dp(20));
        cinemaTitle=text("adse.",10); cinemaTitle.setLetterSpacing(0); cinemaTitle.setTypeface(font,Typeface.BOLD); fullscreenTop.addView(cinemaTitle,new LinearLayout.LayoutParams(0,dp(44),1)); cinemaTitle.setGravity(Gravity.CENTER_VERTICAL);
        tv=button("Filmi TV’ye gönder",()->{ reveal(); displaySettings.run(); });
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
        fullscreenPanel=new LinearLayout(activity); fullscreenPanel.setOrientation(LinearLayout.VERTICAL); fullscreenPanel.setPadding(dp(16),dp(20),dp(16),dp(12));
        viewer=text("Oynatıcı yöneticiyi takip ediyor",11); viewer.setPadding(0,0,0,dp(5)); fullscreenPanel.addView(viewer);
        LinearLayout times=new LinearLayout(activity); clock=text("0:00",11); durationClock=text("0:00",11); durationClock.setGravity(Gravity.RIGHT);
        times.addView(clock,new LinearLayout.LayoutParams(0,-2,1)); times.addView(durationClock,new LinearLayout.LayoutParams(0,-2,1)); fullscreenPanel.addView(times);
        seek=new SeekBar(activity); seek.setMax(1000); seek.setContentDescription("Video zamanı");
        fullscreenPanel.addView(seek,new LinearLayout.LayoutParams(-1,dp(44)));
        LinearLayout audio=new LinearLayout(activity); audio.setGravity(Gravity.CENTER_VERTICAL);
        volumeButton=button("Ses",()->showMenu("volume")); secondary(volumeButton,"volume",0xFFC5B9C8);
        speed=button("1×\nHız",()->showMenu("speed")); speed.setTextSize(12);
        sync=button("Eşitle",()->{ reveal(); syncPlayback.run(); }); secondary(sync,"sync",0xFFC5B9C8);
        quiet=button("Bildirim",()->{ reveal(); toggleQuiet.run(); }); secondary(quiet,"bell",0xFFC5B9C8);
        for(TextView item:new TextView[]{volumeButton,speed,sync,quiet}) {
            item.setBackground(new SoftDrawable(0x0DFFFFFF,dp(12)));
            LinearLayout.LayoutParams cell=new LinearLayout.LayoutParams(0,dp(52),1); if(item!=volumeButton) cell.leftMargin=dp(8); audio.addView(item,cell);
        }
        fullscreenPanel.addView(audio,new LinearLayout.LayoutParams(-1,dp(52)));
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar,int value,boolean user) { if(user) clock.setText(time(duration*value/1000)); }
            @Override public void onStartTrackingTouch(SeekBar bar) { trackingSeek=true; reveal(); }
            @Override public void onStopTrackingTouch(SeekBar bar) { trackingSeek=false; if(canControl && duration>0) SiteWatchChrome.this.seekTo.accept(duration*bar.getProgress()/1000); reveal(); }
        });
        for(View item:new View[]{play,backTen,forwardTen,tv,fullscreenExit,seek,volumeButton,speed,sync,quiet}) item.setOnFocusChangeListener((view,focused)->refreshControls());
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
        for(TextView item:new TextView[]{clock,durationClock,viewer,cinemaTitle,backTen,forwardTen,tv,speed,quiet,volumeButton,sync}) item.setTextColor(0xFFF8F1F5);
        android.text.SpannableString brand=new android.text.SpannableString("adse.");
        brand.setSpan(new android.text.style.ForegroundColorSpan(dark?0xFFF198B1:0xFFB83F60),4,5,android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE); cinemaTitle.setText(brand);
        play.setTextColor(0xFF301620); play.setTextSize(22); play.setBackground(new SoftDrawable(0xFFF6A0BC,dp(12)));
        for(TextView item:new TextView[]{backTen,forwardTen,tv}) item.setBackground(new SoftDrawable(0x17FFFFFF,dp(12)));
        TextView exitFace=(TextView)fullscreenExit.getChildAt(0); exitFace.setTextColor(0xFFF8F1F5); exitFace.setBackground(new SoftDrawable(0x66372B3D,dp(12)));
        tintSeek(seek);
    }
    void status(String message) { caption.setText(message); }
    void retry(boolean visible) { retry.setVisibility(visible?View.VISIBLE:View.GONE); }
    void media(boolean playing,double position,double duration,double level,double rate,boolean canControl,boolean quietEnabled) {
        this.duration=duration; this.position=position; this.canControl=canControl; this.level=level; this.currentRate=rate;
        iconButton(play,playing?"pause":"play",0xFF301620); play.setContentDescription(playing?"Duraklat":"Oynat"); viewer.setVisibility(canControl?View.GONE:View.VISIBLE);
        fullscreenTransport.setVisibility(controls.active()&&controls.visible()&&canControl?View.VISIBLE:View.GONE);
        seek.setEnabled(canControl&&duration>0); backTen.setEnabled(canControl&&duration>0); forwardTen.setEnabled(canControl&&duration>0);
        speed.setText(rate+"×\n"+(canControl?"Hız":"Yönetici")); speed.setEnabled(canControl); speed.setContentDescription(canControl?"Video hızını seç":"Video hızı: "+rate+" kat, yöneticiyi takip ediyor");
        if(!canControl&&"speed".equals(menuKind)) dismissMenu();
        quiet.setText(quietEnabled?"Gizli":"Bildirim"); secondary(quiet,"bell",quietEnabled?0xFFF6A0BC:0xFFC5B9C8); quiet.setContentDescription(quietEnabled?"ADSE bildirimlerini göster":"İzlerken ADSE bildirimlerini gizle");
        if(!trackingSeek) { seek.setProgress(duration>0?(int)Math.round(Math.min(1,position/duration)*1000):0); clock.setText(time(position)); durationClock.setText(time(duration)); }
        if(volume!=null&&!trackingVolume) volume.setProgress((int)Math.round(level*100));
        this.playing=playing; refreshControls();
    }
    private boolean playing;
    void fullscreen(boolean active,boolean ready,boolean failed) {
        this.ready=ready; this.failed=failed;
        if(active&&!controls.active()) controls.activate(SystemClock.elapsedRealtime());
        else if(!active) { controls.deactivate(); dismissMenu(); }
        refreshControls();
    }
    boolean hidden() { return controls.active()&&!controls.visible(); }
    void reveal() { controls.reveal(SystemClock.elapsedRealtime()); refreshControls(); }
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
    private void showMenu(String kind) {
        if(!controls.active()||choosingMenu||"speed".equals(kind)&&!canControl) return;
        reveal(); choosingMenu=true; menuKind=kind; refreshControls();
        LinearLayout panel=new LinearLayout(activity); panel.setOrientation(LinearLayout.VERTICAL); panel.setPadding(dp(12),dp(10),dp(12),dp(14)); panel.setBackground(new SoftDrawable(0xFF27202E,dp(12)));
        LinearLayout heading=new LinearLayout(activity); heading.setGravity(Gravity.CENTER_VERTICAL);
        menuTitle=text("speed".equals(kind)?"Oynatma hızı":"Video sesi · "+Math.round(level*100)+"%",12); menuTitle.setTextColor(0xFFFFF5F8); heading.addView(menuTitle,new LinearLayout.LayoutParams(0,-2,1));
        FrameLayout close=closeButton(this::dismissMenu); close.setContentDescription("Oynatıcı menüsünü kapat"); TextView face=(TextView)close.getChildAt(0); iconButton(face,"close",0xFFFFF5F8); face.setBackground(new SoftDrawable(0xFF382E40,dp(12)));
        heading.addView(close,new LinearLayout.LayoutParams(dp(44),dp(44))); panel.addView(heading);
        if("speed".equals(kind)) {
            GridLayout choices=new GridLayout(activity); choices.setColumnCount(3);
            for(double value:new double[]{.75,1,1.25,1.5,2}) {
                boolean selected=value==currentRate;
                TextView option=button((selected?"✓ ":"")+value+"×",()->{ if(canControl&&controls.active()) changeRate.accept(value); dismissMenu(); });
                option.setTextColor(selected?0xFF301620:0xFFFFF5F8); option.setTextSize(13); option.setBackground(new SoftDrawable(selected?0xFFF6A0BC:0xFF382E40,dp(12))); option.setSelected(selected); option.setContentDescription(value+" kat"+(selected?", seçili":""));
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
        playerMenu=new AlertDialog.Builder(activity).setView(panel).create();
        playerMenu.setOnDismissListener(dialog->{ choosingMenu=false; playerMenu=null; menuKind=null; volume=null; menuTitle=null; trackingVolume=false; reveal(); });
        playerMenu.show();
        if(playerMenu.getWindow()!=null) {
            playerMenu.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
            playerMenu.getWindow().setLayout(Math.min(dp(340),activity.getResources().getDisplayMetrics().widthPixels-dp(32)),-2);
        }
    }
    private void dismissMenu() { if(playerMenu!=null) playerMenu.dismiss(); }
    private void tintSeek(SeekBar item) { item.setProgressTintList(ColorStateList.valueOf(0xFFF6A0BC)); item.setThumbTintList(ColorStateList.valueOf(0xFFF6A0BC)); item.setProgressBackgroundTintList(ColorStateList.valueOf(0x665B4B61)); }
    private void iconButton(TextView item,String glyph,int color) { item.setText(""); item.setPadding(0,0,0,0); item.setCompoundDrawablesWithIntrinsicBounds(new PlayerGlyph(glyph,color,dp(22)),null,null,null); }
    private void secondary(TextView item,String glyph,int color) { item.setTextSize(10); item.setTextColor(color); item.setPadding(dp(4),dp(4),dp(4),dp(4)); item.setCompoundDrawablePadding(dp(3)); item.setCompoundDrawablesWithIntrinsicBounds(null,new PlayerGlyph(glyph,color,dp(22)),null,null); }
    void dispose() { handler.removeCallbacks(hideControls); controls.deactivate(); dismissMenu(); }
    private TextView text(String value,int size) { TextView item=new TextView(activity); item.setText(value); item.setTextSize(size); item.setTypeface(font); return item; }
    private TextView button(String label,Runnable action) { TextView item=text(label,12); item.setGravity(Gravity.CENTER); item.setPadding(dp(12),0,dp(12),0); item.setContentDescription(label); item.setClickable(true); item.setFocusable(true); item.setOnClickListener(v->action.run()); return item; }
    private FrameLayout closeButton(Runnable action) {
        FrameLayout touch=new FrameLayout(activity); TextView face=text("×",18); face.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams bounds=new FrameLayout.LayoutParams(dp(30),dp(30),Gravity.CENTER); touch.addView(face,bounds);
        touch.setContentDescription("Film penceresini kapat"); touch.setClickable(true); touch.setFocusable(true); touch.setOnClickListener(v->action.run()); return touch;
    }
    private void paintClose(FrameLayout touch) { TextView face=(TextView)touch.getChildAt(0); face.setTextColor(ink); face.setBackground(new SoftDrawable(soft,dp(12))); }
    private int dp(int value) { return Math.round(value*activity.getResources().getDisplayMetrics().density); }
    private static String time(double value) { int seconds=(int)Math.max(0,value); return seconds/60+":"+String.format(java.util.Locale.ROOT,"%02d",seconds%60); }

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
        private boolean revealGesture;
        private BooleanSupplier fullscreenHidden;
        private Runnable revealControls, touchControls;
        private float fullWidth,fullHeight,offsetX,offsetY,radius;
        ClipFrame(Activity activity) { super(activity); setClipChildren(true); setClipToPadding(true); }
        void clip(float width,float height,float x,float y,float radius) { rounded=radius>0; fullWidth=width; fullHeight=height; offsetX=x; offsetY=y; this.radius=radius; invalidate(); }
        void interactive(boolean value) { interactive=value; setAlpha(value?1:0); setImportantForAccessibility(value?View.IMPORTANT_FOR_ACCESSIBILITY_AUTO:View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); }
        void fullscreenTouch(BooleanSupplier hidden,Runnable reveal,Runnable touch) { fullscreenHidden=hidden; revealControls=reveal; touchControls=touch; revealGesture=false; }
        @Override public boolean dispatchTouchEvent(MotionEvent event) {
            if(!interactive) return false;
            if(event.getActionMasked()==MotionEvent.ACTION_DOWN) {
                revealGesture=fullscreenHidden!=null&&fullscreenHidden.getAsBoolean();
                if(!revealGesture&&touchControls!=null) touchControls.run();
            }
            // A hidden-controls gesture never reaches the website or toggles shared playback.
            if(revealGesture) {
                if(event.getActionMasked()==MotionEvent.ACTION_UP) { revealGesture=false; if(revealControls!=null) revealControls.run(); }
                else if(event.getActionMasked()==MotionEvent.ACTION_CANCEL) revealGesture=false;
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
