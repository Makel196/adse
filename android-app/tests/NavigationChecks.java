package app.adse.couple;

public final class NavigationChecks {
    private static int checks;
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("URL policy check " + checks + " failed"); }
    public static void main(String[] args) {
        for (String value : new String[] { TrustedNavigation.HOME, "https://makel196.github.io/adse", "https://makel196.github.io:443/adse/?code=example#invite=abc", "https://makel196.github.io/adse/index.html" }) check(TrustedNavigation.isTrusted(value));
        for (String value : new String[] { "http://makel196.github.io/adse/", "https://makel196.github.io/Kestrim/", "https://evil.example/adse/", "https://makel196.github.io.evil.example/adse/", "https://user@makel196.github.io/adse/", "https://makel196.github.io/adse/../Kestrim/", "https://makel196.github.io/adse/%2e%2e/Kestrim/", "https://makel196.github.io/adse%2f../Kestrim/", "file:///data/private", "javascript:alert(1)", null }) check(!TrustedNavigation.isTrusted(value));
        String token = "a".repeat(64);
        check((TrustedNavigation.HOME + "#invite=" + token).equals(TrustedNavigation.invitationTarget("adse://join?invite=" + token)));
        check(TrustedNavigation.HOME.equals(TrustedNavigation.invitationTarget("adse://open")));
        for (String value : new String[] { "adse://evil?invite=" + token, "adse://join?invite=short", "adse://join?invite=" + token + "&url=https://evil.example", "adse://join?invite=" + token + "&invite=" + token, "adse://join/path?invite=" + token, "adse://join?invite=" + token + "#fragment", "adse://user@join?invite=" + token, "https://join?invite=" + token, "adse://open?url=https://evil.example", null }) check(TrustedNavigation.invitationTarget(value) == null);
        for (String[] expected : new String[][] { { "light", "light" }, { "dark", "dark" }, { "system", "light" }, { "system", "dark" } }) {
            String target = "adse://theme?mode=" + expected[0] + "&resolved=" + expected[1];
            String[] actual = TrustedNavigation.themeSettings(target, TrustedNavigation.HOME, true);
            check(actual != null && expected[0].equals(actual[0]) && expected[1].equals(actual[1]));
            check(TrustedNavigation.invitationTarget(target) == null);
        }
        for (String target : new String[] {
            "adse://theme?mode=light&resolved=dark", "adse://theme?mode=dark&resolved=light",
            "adse://theme?mode=auto&resolved=dark", "adse://theme?mode=system&resolved=auto",
            "adse://theme?mode=dark&resolved=dark&url=https://evil.example",
            "adse://theme?mode=dark&mode=light&resolved=dark", "adse://theme?mode=dark&resolved=dark&resolved=light",
            "adse://theme?resolved=dark&mode=dark", "adse://theme?mode=%64ark&resolved=dark",
            "adse://theme/path?mode=dark&resolved=dark", "adse://theme/?mode=dark&resolved=dark",
            "adse://theme?mode=dark&resolved=dark#fragment", "adse://theme?mode=dark&resolved=dark#",
            "adse://user@theme?mode=dark&resolved=dark", "adse://theme:443?mode=dark&resolved=dark",
            "https://theme?mode=dark&resolved=dark", "adse://other?mode=dark&resolved=dark", null
        }) check(TrustedNavigation.themeSettings(target, TrustedNavigation.HOME, true) == null);
        String darkTarget = "adse://theme?mode=dark&resolved=dark";
        check(TrustedNavigation.themeSettings(darkTarget, TrustedNavigation.HOME, false) == null);
        check(TrustedNavigation.themeSettings(darkTarget, "https://evil.example/", true) == null);
        check(TrustedNavigation.themeSettings(darkTarget, "https://makel196.github.io/Kestrim/", true) == null);
        check(TrustedNavigation.themeSettings(darkTarget, null, true) == null);
        String video = "https://www.youtube.com/embed/M7lc1UVf-VE?playsinline=1&origin=https%3A%2F%2Fmakel196.github.io";
        check(TrustedNavigation.isAllowedVideoFrame(video, TrustedNavigation.HOME, false));
        check(TrustedNavigation.isAllowedVideoFrame("https://www.youtube-nocookie.com/embed/M7lc1UVf-VE", TrustedNavigation.HOME, false));
        check(!TrustedNavigation.isTrusted(video));
        check(!TrustedNavigation.isAllowedVideoFrame(video, TrustedNavigation.HOME, true));
        check(!TrustedNavigation.isAllowedVideoFrame(video, "https://evil.example/", false));
        for (String value : new String[] {
            "http://www.youtube.com/embed/M7lc1UVf-VE", "https://www.youtube.com:443/embed/M7lc1UVf-VE",
            "https://www.youtube.com:8443/embed/M7lc1UVf-VE", "https://user@www.youtube.com/embed/M7lc1UVf-VE",
            "https://www.youtube.com.evil.example/embed/M7lc1UVf-VE", "https://evil.example/embed/M7lc1UVf-VE",
            "https://youtube.com/embed/M7lc1UVf-VE", "https://m.youtube.com/embed/M7lc1UVf-VE",
            "https://www.youtube.com/watch?v=M7lc1UVf-VE", "https://www.youtube.com/embed/../watch",
            "https://www.youtube.com/embed/%4D7lc1UVf-VE", "https://www.youtube.com/embed/short",
            "https://www.youtube.com/embed/M7lc1UVf-VE/other", "https://www.youtube.com/embed/M7lc1UVf-VE#fragment",
            "file:///embed/M7lc1UVf-VE", "javascript:alert(1)", null
        }) check(!TrustedNavigation.isAllowedVideoFrame(value, TrustedNavigation.HOME, false));
        for (String origin : new String[] { "https://makel196.github.io", "https://makel196.github.io/", "https://makel196.github.io:443/" })
            check(TrustedNavigation.canUseMicrophone(origin, TrustedNavigation.HOME));
        for (String origin : new String[] {
            "http://makel196.github.io/", "https://makel196.github.io:8443/", "https://makel196.github.io.evil.example/",
            "https://user@makel196.github.io/", "https://www.youtube.com/", "https://evil.example/",
            "https://makel196.github.io/adse/", "https://makel196.github.io/?query=1", "https://makel196.github.io/#fragment",
            "file:///", "null", null
        }) check(!TrustedNavigation.canUseMicrophone(origin, TrustedNavigation.HOME));
        check(!TrustedNavigation.canUseMicrophone("https://makel196.github.io", "https://makel196.github.io/Kestrim/"));
        check(!TrustedNavigation.canUseMicrophone("https://makel196.github.io", "https://evil.example/"));
        check(!TrustedNavigation.canUseMicrophone("https://makel196.github.io", null));
        System.out.println("Native navigation and invitation checks passed: " + checks);
    }
}
