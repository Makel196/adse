package app.adse.couple;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;

/** Small local vector glyphs matching ADSE's web player, with no bitmap or network assets. */
final class PlayerGlyph extends Drawable {
    private final String name;
    private final int size;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    PlayerGlyph(String name,int color,int size) { this.name=name; this.size=size; paint.setColor(color); paint.setStrokeWidth(2f); paint.setStrokeCap(Paint.Cap.ROUND); paint.setStrokeJoin(Paint.Join.ROUND); }
    private void line(Canvas c,float... points) { Path p=new Path(); p.moveTo(points[0],points[1]); for(int i=2;i<points.length;i+=2) p.lineTo(points[i],points[i+1]); c.drawPath(p,paint); }
    private void roundedTurn(Canvas c,float ax,float ay,float bx,float by,float cx,float cy) {
        Path p=new Path(); p.moveTo(ax,ay); p.lineTo(bx+Math.signum(ax-bx)*2,by+Math.signum(ay-by)*2);
        p.quadTo(bx,by,bx+Math.signum(cx-bx)*2,by+Math.signum(cy-by)*2); p.lineTo(cx,cy); c.drawPath(p,paint);
    }
    @Override public void draw(Canvas canvas) {
        int save=canvas.save(); canvas.translate(getBounds().left,getBounds().top); canvas.scale(getBounds().width()/24f,getBounds().height()/24f); paint.setStyle(Paint.Style.STROKE);
        switch(name) {
            case "play": { Path p=new Path(); p.moveTo(8.8f,5.8f); p.cubicTo(8.8f,4.6f,9.8f,4.2f,10.8f,4.9f); p.lineTo(19.5f,10.6f); p.cubicTo(20.9f,11.5f,20.9f,12.5f,19.5f,13.4f); p.lineTo(10.8f,19.1f); p.cubicTo(9.8f,19.8f,8.8f,19.4f,8.8f,18.2f); p.close(); paint.setStyle(Paint.Style.FILL); canvas.drawPath(p,paint); break; }
            case "pause": paint.setStyle(Paint.Style.FILL); canvas.drawRoundRect(new RectF(5.5f,4.8f,10.2f,19.2f),2.35f,2.35f,paint); canvas.drawRoundRect(new RectF(13.8f,4.8f,18.5f,19.2f),2.35f,2.35f,paint); break;
            case "back": case "forward":
                if("forward".equals(name)) canvas.scale(-1,1,12,12);
                canvas.drawArc(new RectF(3,3,21,21),210,300,false,paint); roundedTurn(canvas,4,3,4,8,9,8);
                if("forward".equals(name)) canvas.scale(-1,1,12,12);
                paint.setStyle(Paint.Style.FILL); paint.setTextSize(8); paint.setTextAlign(Paint.Align.CENTER); paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD); canvas.drawText("10",12,16,paint); break;
            case "volume": { Path p=new Path(); p.moveTo(11,5.8f); p.quadTo(11,4.5f,9.9f,5.3f); p.lineTo(5.5f,8.6f); p.quadTo(5,9,4.2f,9); p.lineTo(3,9); p.quadTo(2,9,2,10); p.lineTo(2,14); p.quadTo(2,15,3,15); p.lineTo(4.2f,15); p.quadTo(5,15,5.5f,15.4f); p.lineTo(9.9f,18.7f); p.quadTo(11,19.5f,11,18.2f); p.close(); canvas.drawPath(p,paint); canvas.drawArc(new RectF(9,5,21,19),-55,110,false,paint); canvas.drawArc(new RectF(7,2,25,22),-50,100,false,paint); break; }
            case "sync": canvas.drawArc(new RectF(4,4,20,20),200,140,false,paint); canvas.drawArc(new RectF(4,4,20,20),20,140,false,paint); roundedTurn(canvas,3,3,3,8,8,8); roundedTurn(canvas,21,21,21,16,16,16); break;
            case "bell": { Path p=new Path(); p.moveTo(18,8); p.cubicTo(18,0,6,0,6,8); p.cubicTo(6,13,5,14.5f,3.8f,16); p.quadTo(2.9f,17.5f,4.5f,17.5f); p.lineTo(19.5f,17.5f); p.quadTo(21.1f,17.5f,20.2f,16); p.cubicTo(19,14.5f,18,13,18,8); canvas.drawPath(p,paint); line(canvas,10,21,14,21); break; }
            case "cast": { Path p=new Path(); p.moveTo(3,8); p.lineTo(3,5); p.quadTo(3,3,5,3); p.lineTo(19,3); p.quadTo(21,3,21,5); p.lineTo(21,17); p.quadTo(21,19,19,19); p.lineTo(16,19); canvas.drawPath(p,paint); canvas.drawArc(new RectF(-8,12,12,32),-90,90,false,paint); canvas.drawArc(new RectF(-3,17,7,27),-90,90,false,paint); paint.setStyle(Paint.Style.FILL); canvas.drawCircle(2,22,1,paint); break; }
            case "collapse": roundedTurn(canvas,3,8,8,8,8,3); roundedTurn(canvas,16,3,16,8,21,8); roundedTurn(canvas,8,21,8,16,3,16); roundedTurn(canvas,16,21,16,16,21,16); break;
            case "close": line(canvas,6,6,18,18); line(canvas,18,6,6,18); break;
            default: break;
        }
        canvas.restoreToCount(save);
    }
    @Override public int getIntrinsicWidth() { return size; }
    @Override public int getIntrinsicHeight() { return size; }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
