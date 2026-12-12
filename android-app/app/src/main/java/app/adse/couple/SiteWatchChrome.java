package app.adse.couple;

import android.app.Activity;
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
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import java.util.function.DoubleConsumer;

/** ADSE's local player chrome. It never owns shared playback state. */
final class SiteWatchChrome {
    final LinearLayout page, fullscreenPanel;
    final FrameLayout fullscreenExit;
    private final Activity activity;
    private final TextView caption, title, subtitle, retry, play, clock, viewer, volumeLabel;
    private final SeekBar seek, volume;
    private final FrameLayout pageClose;
    private final Typeface font;
    private final Runnable toggle;
    private final DoubleConsumer seekTo, changeVolume;
    private double duration;
    private boolean canControl, trackingSeek, trackingVolume;
    private int ink, soft, rose;

    SiteWatchChrome(Activity activity, Runnable close, Runnable retryPage, Runnable leaveFullscreen, Runnable toggle, DoubleConsumer seekTo, DoubleConsumer changeVolume) {
        this.activity=activity; this.toggle=toggle; this.seekTo=seekTo; this.changeVolume=changeVolume;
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
        fullscreenPanel=new LinearLayout(activity); fullscreenPanel.setOrientation(LinearLayout.VERTICAL); fullscreenPanel.setPadding(dp(16),dp(10),dp(16),dp(12));
        play=button("Başlat",()->{ if(canControl) this.toggle.run(); });
        viewer=text("Oynatıcı yöneticiyi takip ediyor",12); viewer.setPadding(0,dp(5),0,dp(5));
        fullscreenPanel.addView(play,new LinearLayout.LayoutParams(-1,dp(44))); fullscreenPanel.addView(viewer);
        clock=text("0:00 / 0:00",10); clock.setPadding(0,dp(4),0,0); fullscreenPanel.addView(clock);
        seek=new SeekBar(activity); seek.setMax(1000); seek.setContentDescription("Video zamanı");
        fullscreenPanel.addView(seek,new LinearLayout.LayoutParams(-1,dp(38)));
        LinearLayout audio=new LinearLayout(activity); audio.setGravity(Gravity.CENTER_VERTICAL);
        volumeLabel=text("Ses",11); audio.addView(volumeLabel,new LinearLayout.LayoutParams(dp(32),-2));
        volume=new SeekBar(activity); volume.setMax(100); volume.setContentDescription("Bu telefonun video sesi");
        audio.addView(volume,new LinearLayout.LayoutParams(0,dp(38),1)); fullscreenPanel.addView(audio);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar,int value,boolean user) { if(user) clock.setText(time(duration*value/1000)+" / "+time(duration)); }
            @Override public void onStartTrackingTouch(SeekBar bar) { trackingSeek=true; }
            @Override public void onStopTrackingTouch(SeekBar bar) { trackingSeek=false; if(canControl && duration>0) SiteWatchChrome.this.seekTo.accept(duration*bar.getProgress()/1000); }
        });
        volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar,int value,boolean user) {}
            @Override public void onStartTrackingTouch(SeekBar bar) { trackingVolume=true; }
            @Override public void onStopTrackingTouch(SeekBar bar) { trackingVolume=false; SiteWatchChrome.this.changeVolume.accept(bar.getProgress()/100.0); }
        });
        theme(false);
    }
    void theme(boolean dark) {
        int background=dark?Color.rgb(27,21,30):Color.rgb(255,248,245);
        ink=dark?Color.rgb(245,234,240):Color.rgb(73,51,64);
        soft=dark?Color.rgb(66,38,51):Color.rgb(251,229,237); rose=dark?Color.rgb(241,152,177):Color.rgb(213,85,119);
        page.setBackgroundColor(background); fullscreenPanel.setBackground(new SoftDrawable(dark?Color.rgb(38,30,42):background,dp(12)));
        for(TextView item:new TextView[]{caption,title,subtitle,clock,viewer,volumeLabel}) item.setTextColor(ink);
        for(TextView item:new TextView[]{retry,play}) { item.setTextColor(ink); item.setBackground(new SoftDrawable(soft,dp(12))); }
        paintClose(pageClose); paintClose(fullscreenExit);
        for(SeekBar item:new SeekBar[]{seek,volume}) { item.setProgressTintList(ColorStateList.valueOf(rose)); item.setThumbTintList(ColorStateList.valueOf(rose)); item.setProgressBackgroundTintList(ColorStateList.valueOf(soft)); }
    }
    void status(String message) { caption.setText(message); }
    void retry(boolean visible) { retry.setVisibility(visible?View.VISIBLE:View.GONE); }
    void media(boolean playing,double position,double duration,double level,boolean canControl) {
        this.duration=duration; this.canControl=canControl;
        play.setText(playing?"Duraklat":"Başlat"); play.setVisibility(canControl?View.VISIBLE:View.GONE); viewer.setVisibility(canControl?View.GONE:View.VISIBLE);
        seek.setVisibility(canControl?View.VISIBLE:View.GONE); clock.setVisibility(canControl?View.VISIBLE:View.GONE); seek.setEnabled(duration>0);
        if(!trackingSeek) { seek.setProgress(duration>0?(int)Math.round(Math.min(1,position/duration)*1000):0); clock.setText(time(position)+" / "+time(duration)); }
        if(!trackingVolume) volume.setProgress((int)Math.round(level*100));
    }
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
        private float fullWidth,fullHeight,offsetX,offsetY,radius;
        ClipFrame(Activity activity) { super(activity); setClipChildren(true); setClipToPadding(true); }
        void clip(float width,float height,float x,float y,float radius) { rounded=radius>0; fullWidth=width; fullHeight=height; offsetX=x; offsetY=y; this.radius=radius; invalidate(); }
        void interactive(boolean value) { interactive=value; setAlpha(value?1:0); setImportantForAccessibility(value?View.IMPORTANT_FOR_ACCESSIBILITY_AUTO:View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); }
        @Override public boolean dispatchTouchEvent(MotionEvent event) { return interactive && super.dispatchTouchEvent(event); }
        @Override public void draw(Canvas canvas) {
            int save=canvas.save();
            if(rounded) { Path path=shape(fullWidth,fullHeight,radius); path.offset(offsetX,offsetY); canvas.clipPath(path); }
            super.draw(canvas); canvas.restoreToCount(save);
        }
    }
}
