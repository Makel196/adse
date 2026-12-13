package app.adse.couple;

public final class PlayerQuietChecks {
    private static int checks;
    private static final String TOKEN="a".repeat(32);
    private static void check(boolean value) { checks++; if(!value) throw new AssertionError("Player quiet check "+checks+" failed"); }
    private static String request(String enabled) { return "adse://player-quiet?enabled="+enabled+"&token="+TOKEN; }
    private static Boolean parse(String value) { return PlayerQuietPolicy.parse(value,TrustedNavigation.HOME,true,"GET",false,true,TOKEN); }
    public static void main(String[] args) {
        check(Boolean.TRUE.equals(parse(request("1")))); check(Boolean.FALSE.equals(parse(request("0"))));
        check(Boolean.TRUE.equals(parse("adse://player-quiet?token="+TOKEN+"&enabled=1")));
        for(String invalid:new String[]{request("true"),request("false"),request("2"),request("-1"),request(""),request("%31"),request("1")+"&enabled=0",request("1")+"&token="+TOKEN,request("1")+"&url=https://evil.example",request("1")+"&session=private",request("1")+"#",request("1")+"&",request("1").replace("quiet?","quiet/?"),request("1").replace("quiet?","quiet:443?"),request("1").replace("player-quiet?","user@player-quiet?"),request("1").replace("adse://","https://"),request("1").replace(TOKEN,"b".repeat(32)),null}) check(parse(invalid)==null);
        check(PlayerQuietPolicy.parse(request("1"),TrustedNavigation.HOME,false,"GET",false,true,TOKEN)==null);
        check(PlayerQuietPolicy.parse(request("1"),TrustedNavigation.HOME,true,"POST",false,true,TOKEN)==null);
        check(PlayerQuietPolicy.parse(request("1"),TrustedNavigation.HOME,true,"GET",true,true,TOKEN)==null);
        check(PlayerQuietPolicy.parse(request("1"),TrustedNavigation.HOME,true,"GET",false,false,TOKEN)==null);
        check(PlayerQuietPolicy.parse(request("1"),TrustedNavigation.HOME,true,"GET",false,true,null)==null);
        for(String page:new String[]{"https://evil.example/adse/","https://makel196.github.io/other/","https://makel196.github.io.evil.example/adse/",null}) check(PlayerQuietPolicy.parse(request("1"),page,true,"GET",false,true,TOKEN)==null);
        PlayerQuietState state=new PlayerQuietState();
        check(!state.suppress()); check(!state.set(true)); check(!state.suppress());
        state.foreground(true); check(!state.suppress()); check(state.set(true)); check(state.suppress());
        check(state.set(false)); check(!state.suppress()); state.set(true); state.reset(); check(!state.suppress());
        state.set(true); state.foreground(false); check(!state.suppress()); check(!state.set(true));
        state.foreground(true); check(!state.suppress()); // Returning never silently restores an old page's setting.
        state.set(true); state.reset(); check(!state.suppress()); // Navigation/render failure retires the page's choice.
        state.foreground(false); check(!state.suppress()); // Closed/background FCM delivery remains available.
        for(double rate:new double[]{.75,1,1.25,1.5,2}) check(SiteWatchPolicy.rateOption(rate));
        for(double rate:new double[]{0,.25,.5,1.1,2.5,Double.NaN,Double.POSITIVE_INFINITY}) check(!SiteWatchPolicy.rateOption(rate));
        System.out.println("Player quiet and rate checks: "+checks);
    }
}
