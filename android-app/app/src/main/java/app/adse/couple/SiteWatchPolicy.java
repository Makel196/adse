package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Separate policy for the untrusted, user-opened film view. Never used by ADSE's authenticated WebView. */
public final class SiteWatchPolicy {
    public static final int MAX_MESSAGE = 512;
    private SiteWatchPolicy() {}
    public static Set<String> origins() { return new HashSet<>(Arrays.asList(
        "https://hdfilmcehennemi.nl", "https://www.hdfilmcehennemi.nl",
        "https://hdfilmcehennemi.mobi", "https://www.hdfilmcehennemi.mobi")); }
    public static boolean uuid(String value) { return value != null && value.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}"); }
    public static boolean nonce(String value) { return value != null && value.matches("[a-f0-9]{32}"); }
    private static boolean secure(URI uri) {
        return "https".equals(uri.getScheme()) && uri.getHost() != null && uri.getRawUserInfo() == null && uri.getPort() == -1;
    }
    public static String canonicalFilm(String value) {
        if (value == null || value.length() > 512) return null;
        try {
            URI uri = new URI(value);
            if (!secure(uri) || !("hdfilmcehennemi.nl".equals(uri.getHost()) || "www.hdfilmcehennemi.nl".equals(uri.getHost())) ||
                uri.getRawQuery() != null || uri.getRawFragment() != null || uri.getRawPath() == null ||
                !uri.getRawPath().matches("/[a-z0-9]+(?:-[a-z0-9]+)*/?")) return null;
            String path = uri.getRawPath() + (uri.getRawPath().endsWith("/") ? "" : "/");
            return path.length() <= 200 ? "https://www.hdfilmcehennemi.nl" + path : null;
        } catch (URISyntaxException ignored) { return null; }
    }
    public static boolean allowedOrigin(String value) { return origins().contains(value); }
    public static boolean playerOrigin(String value) { return "https://hdfilmcehennemi.mobi".equals(value) || "https://www.hdfilmcehennemi.mobi".equals(value); }
    public static boolean navigation(String value, String initial, boolean mainFrame) {
        if (value == null || value.length() > 8192) return false;
        try {
            URI uri = new URI(value);
            if (!secure(uri)) return false;
            if (mainFrame) {
                String withoutFragment = new URI(uri.getScheme(), uri.getRawAuthority(), uri.getRawPath(), uri.getRawQuery(), null).toString();
                return initial != null && initial.equals(canonicalFilm(withoutFragment));
            }
            // Load the site's ordinary verification widget, without granting it a message bridge.
            return allowedOrigin("https://" + uri.getHost()) || "challenges.cloudflare.com".equals(uri.getHost());
        } catch (URISyntaxException ignored) { return false; }
    }
    public static boolean resource(String value) {
        if (value == null || value.length() > 32768) return false;
        try {
            URI uri = new URI(value);
            return secure(uri) && !"makel196.github.io".equalsIgnoreCase(uri.getHost());
        } catch (URISyntaxException ignored) { return false; }
    }
    public static boolean playback(double position, double rate) {
        return Double.isFinite(position) && position >= 0 && position <= 86400 && Double.isFinite(rate) && rate >= 0.25 && rate <= 2;
    }
    public static final class Request {
        public final String action, session, url;
        public final boolean playing;
        public final double position, rate;
        private Request(String action, String session, String url, boolean playing, double position, double rate) {
            this.action = action; this.session = session; this.url = url; this.playing = playing; this.position = position; this.rate = rate;
        }
    }
    public static Request parse(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, boolean gesture, String expectedNonce) {
        if (!foreground || !mainFrame || !"GET".equals(method) || redirect || !TrustedNavigation.isTrusted(currentUrl) || !nonce(expectedNonce) || value == null || value.length() > 2500) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"site-watch".equals(uri.getRawAuthority()) || uri.getRawFragment() != null ||
                (uri.getRawPath() != null && !uri.getRawPath().isEmpty()) || uri.getRawQuery() == null) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : uri.getRawQuery().split("&", -1)) {
                String[] pair = field.split("=", -1);
                if (pair.length != 2 || fields.put(pair[0], pair[1]) != null) return null;
            }
            String action = fields.get("action"), session = fields.get("session");
            if (!expectedNonce.equals(fields.get("token")) || !uuid(session)) return null;
            if ("open".equals(action) && gesture && fields.size() == 4) {
                String url = canonicalFilm(URLDecoder.decode(fields.get("url"), StandardCharsets.UTF_8.name()));
                return url == null ? null : new Request(action, session, url, false, 0, 1);
            }
            if (("close".equals(action) || "status".equals(action)) && fields.size() == 3) return new Request(action, session, null, false, 0, 1);
            if (!"apply".equals(action) || fields.size() != 6 || !("0".equals(fields.get("playing")) || "1".equals(fields.get("playing")))) return null;
            String position = fields.get("position"), rate = fields.get("rate");
            if (position == null || rate == null || !position.matches("(?:0|[1-9][0-9]{0,4})(?:\\.[0-9]{1,6})?") || !rate.matches("(?:0|[1-9][0-9]{0,4})(?:\\.[0-9]{1,6})?")) return null;
            double seconds = Double.parseDouble(position), speed = Double.parseDouble(rate);
            return playback(seconds, speed) ? new Request(action, session, null, "1".equals(fields.get("playing")), seconds, speed) : null;
        } catch (Exception ignored) { return null; }
    }
}
