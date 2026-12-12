package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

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
}
