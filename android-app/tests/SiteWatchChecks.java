package app.adse.couple;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public final class SiteWatchChecks {
    private static int checks;
    private static final String NONCE = "a".repeat(32), SESSION = "12345678-1234-4234-8234-123456789abc";
    private static final String FILM = "https://www.hdfilmcehennemi.nl/the-thing/";
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("SiteWatch policy check " + checks + " failed"); }
    private static String base(String action) { return "adse://site-watch?action=" + action + "&session=" + SESSION + "&token=" + NONCE; }
    private static SiteWatchPolicy.Request parse(String value) { return SiteWatchPolicy.parse(value, TrustedNavigation.HOME, true, "GET", false, true, true, NONCE); }
    public static void main(String[] args) {
        check(FILM.equals(SiteWatchPolicy.canonicalFilm(FILM)));
        check(FILM.equals(SiteWatchPolicy.canonicalFilm("https://hdfilmcehennemi.nl/the-thing")));
        for (String invalid : new String[] { "http://www.hdfilmcehennemi.nl/the-thing/", FILM + "?", FILM + "#", FILM.replace(".nl/", ".nl:443/"),
            FILM.replace("https://", "https://user@"), FILM.replace("www.", "evil."), FILM.replace(".nl/", ".mobi/"), FILM + "other/", FILM.replace("the-thing", "%74he-thing"), null }) check(SiteWatchPolicy.canonicalFilm(invalid) == null);
        String open = base("open") + "&url=" + URLEncoder.encode(FILM, StandardCharsets.UTF_8);
        check(parse(open) != null && FILM.equals(parse(open).url));
        check(parse(base("status")) != null); check(parse(base("close")) != null);
        String apply = base("apply") + "&playing=1&position=90.125&rate=1.25";
        check(parse(apply) != null && parse(apply).position == 90.125);
        for (String invalid : new String[] { open + "&extra=1", open + "&action=close", open + "&token=" + NONCE, open + "&", open + "#", open.replace("site-watch?", "site-watch/?"),
            open.replace("adse://", "https://"), open.replace(SESSION, "invalid"), open.replace(NONCE, "b".repeat(32)), apply + "&volume=1", apply.replace("rate=1.25", "rate=4"),
            apply.replace("position=90.125", "position=NaN"), apply.replace("position=90.125", "position=-1"), apply.replace("playing=1", "playing=true"), base("unknown") }) check(parse(invalid) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", false, true, false, NONCE) == null);
        check(SiteWatchPolicy.parse(apply, TrustedNavigation.HOME, true, "GET", false, true, false, NONCE) != null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, false, "GET", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "POST", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", true, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", false, false, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, "https://evil.example/", true, "GET", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.navigation(FILM, FILM, true)); check(SiteWatchPolicy.navigation(FILM + "#player", FILM, true));
        check(!SiteWatchPolicy.navigation(FILM.replace("the-thing", "other"), FILM, true));
        check(SiteWatchPolicy.navigation("https://www.hdfilmcehennemi.mobi/video/embed/abc", FILM, false));
        String challenge = "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/widget/turnstile?mode=normal";
        check(SiteWatchPolicy.navigation(challenge, FILM, false));
        check(!SiteWatchPolicy.navigation(challenge, FILM, true));
        check(!SiteWatchPolicy.allowedOrigin("https://challenges.cloudflare.com"));
        check(!SiteWatchPolicy.playerOrigin("https://challenges.cloudflare.com"));
        check(!SiteWatchPolicy.origins().contains("https://challenges.cloudflare.com"));
        for (String invalid : new String[] { challenge.replace("https:", "http:"), challenge.replace(".com/", ".com:443/"),
            challenge.replace("https://", "https://user@"), challenge.replace("challenges.cloudflare.com", "challenges.cloudflare.com.evil.example"),
            challenge.replace("challenges.cloudflare.com", "evil.challenges.cloudflare.com"), challenge.replace("challenges.cloudflare.com", "cloudflare.com") })
            check(!SiteWatchPolicy.navigation(invalid, FILM, false));
        for (String invalid : new String[] { "https://makel196.github.io/adse/", "https://makel196.github.io/other/", "file:///test", "content://test", "intent://test", "adse://notifications", "javascript:alert(1)", "http://www.hdfilmcehennemi.mobi/video" }) {
            check(!SiteWatchPolicy.navigation(invalid, FILM, false)); check(!SiteWatchPolicy.resource(invalid));
        }
        check(!SiteWatchPolicy.navigation("https://unknown-player.example/embed", FILM, false));
        check(SiteWatchPolicy.resource("https://cdn.example/video-resource"));
        check(SiteWatchPolicy.origins().size() == 4 && !SiteWatchPolicy.origins().contains("*"));
        check(SiteWatchPolicy.playerOrigin("https://www.hdfilmcehennemi.mobi")); check(!SiteWatchPolicy.playerOrigin("https://www.hdfilmcehennemi.nl"));
        check(SiteWatchPolicy.playback(86400, 2)); check(!SiteWatchPolicy.playback(Double.NaN, 1)); check(!SiteWatchPolicy.playback(0, Double.POSITIVE_INFINITY));
        System.out.println("Native SiteWatch policy checks passed: " + checks);
    }
}
