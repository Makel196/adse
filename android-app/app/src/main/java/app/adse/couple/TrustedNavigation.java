package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.HashMap;
import java.util.Map;

/** Pure URL policy: no arbitrary URL can enter the embedded authenticated view. */
public final class TrustedNavigation {
    public static final String HOME = "https://makel196.github.io/adse/";
    private TrustedNavigation() {}
    public static boolean isTrusted(String value) {
        try {
            URI uri = new URI(value);
            String raw = uri.getRawPath();
            if (raw == null) return false;
            String lowered = raw.toLowerCase(Locale.ROOT);
            if (lowered.contains("%2e") || lowered.contains("%2f") || lowered.contains("%5c")) return false;
            String path = uri.normalize().getPath();
            return "https".equalsIgnoreCase(uri.getScheme()) && "makel196.github.io".equalsIgnoreCase(uri.getHost()) && uri.getRawUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443) && ("/adse".equals(path) || path.startsWith("/adse/"));
        } catch (URISyntaxException | NullPointerException ignored) { return false; }
    }
    /** Only the official inline video player may navigate inside a trusted ADSE page. */
    public static boolean isAllowedVideoFrame(String value, String currentUrl, boolean mainFrame) {
        if (mainFrame || !isTrusted(currentUrl)) return false;
        try {
            URI uri = new URI(value);
            String host = uri.getHost();
            String path = uri.getRawPath();
            return "https".equalsIgnoreCase(uri.getScheme()) &&
                ("www.youtube.com".equalsIgnoreCase(host) || "www.youtube-nocookie.com".equalsIgnoreCase(host)) &&
                uri.getRawUserInfo() == null && uri.getPort() == -1 && uri.getRawFragment() == null &&
                path != null && path.matches("/embed/[A-Za-z0-9_-]{11}");
        } catch (URISyntaxException | NullPointerException ignored) { return false; }
    }
    /** A capture request must originate at ADSE's exact HTTPS origin and trusted top page. */
    public static boolean canUseMicrophone(String origin, String currentUrl) {
        if (!isTrusted(currentUrl)) return false;
        try {
            URI uri = new URI(origin);
            String path = uri.getRawPath();
            return "https".equalsIgnoreCase(uri.getScheme()) &&
                "makel196.github.io".equalsIgnoreCase(uri.getHost()) &&
                uri.getRawUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443) &&
                (path == null || path.isEmpty() || "/".equals(path)) &&
                uri.getRawQuery() == null && uri.getRawFragment() == null;
        } catch (URISyntaxException | NullPointerException ignored) { return false; }
    }
    public static String invitationTarget(String value) {
        try {
            URI uri = new URI(value);
            if (!"adse".equalsIgnoreCase(uri.getScheme()) || uri.getRawUserInfo() != null || uri.getPort() != -1 || uri.getRawFragment() != null) return null;
            String path = uri.getRawPath();
            if (path != null && !path.isEmpty() && !"/".equals(path)) return null;
            String query = uri.getRawQuery();
            if ("open".equalsIgnoreCase(uri.getHost()) && query == null) return HOME;
            if (!"join".equalsIgnoreCase(uri.getHost()) || query == null || !query.matches("invite=[a-fA-F0-9]{64}")) return null;
            return HOME + "#invite=" + query.substring(7).toLowerCase(Locale.ROOT);
        } catch (URISyntaxException | NullPointerException ignored) { return null; }
    }

    /** Cosmetic theme messages are accepted only from our current top-level page. */
    public static String[] themeSettings(String value, String currentUrl, boolean mainFrame) {
        if (!mainFrame || !isTrusted(currentUrl)) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equalsIgnoreCase(uri.getScheme()) || !"theme".equalsIgnoreCase(uri.getHost()) || uri.getRawUserInfo() != null || uri.getPort() != -1 || uri.getRawFragment() != null) return null;
            String path = uri.getRawPath();
            if (path != null && !path.isEmpty()) return null;
            String query = uri.getRawQuery();
            if (query == null || !query.matches("mode=(system|light|dark)&resolved=(light|dark)")) return null;
            String[] fields = query.split("&");
            String mode = fields[0].substring(5);
            String resolved = fields[1].substring(9);
            if (!"system".equals(mode) && !mode.equals(resolved)) return null;
            return new String[] { mode, resolved };
        } catch (URISyntaxException | NullPointerException ignored) { return null; }
    }

    public static final class IntroRequest {
        public final boolean play;
        public final String theme;
        public final int volume;
        private IntroRequest(boolean play, String theme, int volume) {
            this.play = play;
            this.theme = theme;
            this.volume = volume;
        }
    }

    /** A page-bound capability accepts only a finite intro sound, never arbitrary media. */
    public static IntroRequest introSoundSettings(String value, String currentUrl, boolean mainFrame, String expectedToken) {
        if (!mainFrame || !isTrusted(currentUrl) || expectedToken == null || !expectedToken.matches("[a-f0-9]{32}")) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"intro".equals(uri.getRawAuthority()) ||
                uri.getRawFragment() != null || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())) return null;
            String query = uri.getRawQuery();
            if (query == null || query.length() > 128) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : query.split("&", -1)) {
                String[] parts = field.split("=", -1);
                if (parts.length != 2 || fields.put(parts[0], parts[1]) != null) return null;
            }
            if (!expectedToken.equals(fields.get("token"))) return null;
            if ("stop".equals(fields.get("action")) && fields.size() == 2) return new IntroRequest(false, "", 0);
            if (!"play".equals(fields.get("action")) || fields.size() != 4) return null;
            String theme = fields.get("theme");
            String volume = fields.get("volume");
            if ((!"petal".equals(theme) && !"moonlight".equals(theme)) ||
                volume == null || !volume.matches("(?:[1-9]|[1-9][0-9]|100)")) return null;
            return new IntroRequest(true, theme, Integer.parseInt(volume));
        } catch (URISyntaxException | NullPointerException ignored) { return null; }
    }
}
