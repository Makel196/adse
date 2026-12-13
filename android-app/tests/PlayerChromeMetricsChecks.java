package app.adse.couple;

public final class PlayerChromeMetricsChecks {
    private static int checks;
    private static void check(boolean value) { checks++; if(!value) throw new AssertionError("Player chrome metrics check "+checks+" failed"); }
    public static void main(String[] args) {
        check(PlayerChromeMetrics.time(0).equals("0:00")); check(PlayerChromeMetrics.time(59.9).equals("0:59"));
        check(PlayerChromeMetrics.time(60).equals("1:00")); check(PlayerChromeMetrics.time(3599).equals("59:59"));
        check(PlayerChromeMetrics.time(3600).equals("1:00:00")); check(PlayerChromeMetrics.time(7197).equals("1:59:57"));
        check(PlayerChromeMetrics.time(86400).equals("24:00:00")); check(PlayerChromeMetrics.time(-10).equals("0:00"));
        check(PlayerChromeMetrics.time(Double.NaN).equals("0:00")); check(PlayerChromeMetrics.time(Double.POSITIVE_INFINITY).equals("0:00"));
        check(PlayerChromeMetrics.rate(1).equals("1×")); check(PlayerChromeMetrics.rate(1.25).equals("1.25×"));
        check(PlayerChromeMetrics.rate(.75).equals("0.75×")); check(PlayerChromeMetrics.rate(2).equals("2×")); check(PlayerChromeMetrics.rate(Double.NaN).equals("1×"));
        for(float density:new float[]{1,2,3}) {
            check(PlayerChromeMetrics.secondaryWidth(Math.round(1000*density),density)==Math.round(392*density));
            check(PlayerChromeMetrics.secondaryWidth(Math.round(288*density),density)==Math.round(288*density));
            int portrait=PlayerChromeMetrics.menuWidth(Math.round(320*density),density,true),landscape=PlayerChromeMetrics.menuWidth(Math.round(640*density),density,true);
            check(portrait==Math.round(288*density)); check(landscape==Math.round(460*density));
            check(PlayerChromeMetrics.speedColumns(portrait,density)==3); check(PlayerChromeMetrics.speedColumns(landscape,density)==5);
            check(PlayerChromeMetrics.menuWidth(Math.round(640*density),density,false)==Math.round(340*density));
        }
        check(PlayerChromeMetrics.menuWidth(20,1,true)==0); check(PlayerChromeMetrics.secondaryWidth(-1,1)==0);
        System.out.println("Player chrome format/layout checks: "+checks);
    }
}
