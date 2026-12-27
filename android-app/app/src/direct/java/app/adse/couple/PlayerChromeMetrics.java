package app.adse.couple;

import java.math.BigDecimal;
import java.util.Locale;

/** Shared native-player labels and width limits, independent of media/room state. */
public final class PlayerChromeMetrics {
    private PlayerChromeMetrics() {}
    public static String time(double value) {
        int seconds=(int)Math.floor(Double.isFinite(value)?Math.max(0,Math.min(7*86400,value)):0);
        int hours=seconds/3600;
        return hours>0?String.format(Locale.ROOT,"%d:%02d:%02d",hours,seconds/60%60,seconds%60):String.format(Locale.ROOT,"%d:%02d",seconds/60,seconds%60);
    }
    public static String rate(double value) {
        double safe=Double.isFinite(value)&&value>=.25&&value<=2?value:1;
        return BigDecimal.valueOf(safe).stripTrailingZeros().toPlainString()+"×";
    }
    public static int secondaryWidth(int available,float density) { return Math.max(0,Math.min(available,Math.round(392*density))); }
    public static int menuWidth(int available,float density,boolean speed) { return Math.max(0,Math.min(Math.round((speed?460:340)*density),available-Math.round(32*density))); }
    public static int speedColumns(int menuWidth,float density) { return menuWidth>=Math.round(392*density)?5:3; }
}
