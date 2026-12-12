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
        System.out.println("Native navigation and invitation checks passed: " + checks);
    }
}
