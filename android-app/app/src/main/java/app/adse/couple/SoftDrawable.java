package app.adse.couple;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;

final class SoftDrawable extends Drawable {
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
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG); private final float radius;
    SoftDrawable(int color,float radius) { paint.setColor(color); this.radius=radius; }
    @Override public void draw(Canvas canvas) { canvas.drawPath(shape(getBounds().width(),getBounds().height(),radius),paint); }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
