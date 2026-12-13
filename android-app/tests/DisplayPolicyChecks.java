package app.adse.couple;

public final class DisplayPolicyChecks {
    private static int checks;
    private static final String TOKEN = "a".repeat(32);
    private static void check(boolean value) { checks++; if(!value) throw new AssertionError("Display policy check " + checks + " failed"); }
    private static String request(String action) { return "adse://display?action="+action+"&token="+TOKEN; }
    private static String parse(String value) { return DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",false,true,true,TOKEN); }
    public static void main(String[] args) {
        for(String action:new String[]{"cast-settings","google-home"}) {
            String value=request(action);
            check(action.equals(parse(value)));
            check(action.equals(parse("adse://display?token="+TOKEN+"&action="+action)));
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,false,"GET",false,true,true,TOKEN)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"POST",false,true,true,TOKEN)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",true,true,true,TOKEN)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",false,false,true,TOKEN)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",false,true,false,TOKEN)==null);
            for(String page:new String[]{"https://evil.example/adse/","https://makel196.github.io/other/","https://makel196.github.io.evil.example/adse/","http://makel196.github.io/adse/",null})
                check(DisplayPolicy.action(value,page,true,"GET",false,true,true,TOKEN)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",false,true,true,null)==null);
            check(DisplayPolicy.action(value,TrustedNavigation.HOME,true,"GET",false,true,true,"b".repeat(32))==null);
            for(String invalid:new String[]{value+"&url=https://evil.example",value+"&session=private",value+"&account=1",value+"&token="+TOKEN,value+"&action=google-home",value+"&",value+"#",value.replace("display?","display/?"),value.replace("display?","display:443?"),value.replace("display?","user@display?"),value.replace("adse://","https://"),value.replace("action=","%61ction="),value.replace(TOKEN,"%61"+TOKEN.substring(1)),value.replace("display?","DISPLAY?"),value+"&source=video"}) check(parse(invalid)==null);
        }
        for(String invalid:new String[]{request("unknown"),request("https://evil.example"),request("google-home/‮"),"adse://display",null,"adse://display?action=google-home&token="+"a".repeat(300)}) check(parse(invalid)==null);
        System.out.println("Display policy checks: "+checks);
    }
}
