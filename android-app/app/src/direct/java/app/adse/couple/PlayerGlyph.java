package app.adse.couple;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PorterDuff;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** Platform vectors generated from the same canonical paths as ADSE's web player. */
final class PlayerGlyph extends Drawable implements Drawable.Callback {
    private final Drawable vector;
    private final int size;

    PlayerGlyph(Context context,String name,int color,int size) {
        this.size=size;
        vector=context.getDrawable(resource(name)).mutate();
        vector.setTint(color); vector.setCallback(this);
    }
    private static int resource(String name) {
        switch(name) {
            case "play": return R.drawable.player_play;
            case "pause": return R.drawable.player_pause;
            case "back": return R.drawable.player_back;
            case "forward": return R.drawable.player_forward;
            case "volume": return R.drawable.player_volume;
            case "sync": return R.drawable.player_sync;
            case "cast": return R.drawable.player_cast;
            case "expand": return R.drawable.player_expand;
            case "collapse": return R.drawable.player_collapse;
            case "bell": return R.drawable.player_bell;
            case "close": return R.drawable.player_close;
            default: throw new IllegalArgumentException("Unknown player glyph");
        }
    }
    @Override public void draw(Canvas canvas) { vector.draw(canvas); }
    @Override protected void onBoundsChange(Rect bounds) { vector.setBounds(bounds); }
    @Override public int getIntrinsicWidth() { return size; }
    @Override public int getIntrinsicHeight() { return size; }
    @Override public void setAlpha(int alpha) { vector.setAlpha(alpha); }
    @Override public int getAlpha() { return vector.getAlpha(); }
    @Override public void setColorFilter(ColorFilter filter) { vector.setColorFilter(filter); }
    @Override public ColorFilter getColorFilter() { return vector.getColorFilter(); }
    @Override public void setTint(int color) { vector.setTint(color); }
    @Override public void setTintList(ColorStateList tint) { vector.setTintList(tint); }
    @Override public void setTintMode(PorterDuff.Mode mode) { vector.setTintMode(mode); }
    @Override public boolean isStateful() { return vector.isStateful(); }
    @Override protected boolean onStateChange(int[] state) { return vector.setState(state); }
    @Override protected boolean onLevelChange(int level) { return vector.setLevel(level); }
    @Override public int getOpacity() { return vector.getOpacity(); }
    @Override public void invalidateDrawable(Drawable who) { invalidateSelf(); }
    @Override public void scheduleDrawable(Drawable who,Runnable what,long when) { scheduleSelf(what,when); }
    @Override public void unscheduleDrawable(Drawable who,Runnable what) { unscheduleSelf(what); }
}
