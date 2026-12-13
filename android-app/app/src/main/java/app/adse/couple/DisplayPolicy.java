package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** Only two local, user-requested display destinations. No URL or media arguments. */
public final class DisplayPolicy {
    private DisplayPolicy() {}
    public static String action(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, boolean gesture, String expectedToken) {
        if (!foreground || !gesture || !mainFrame || !"GET".equals(method) || redirect ||
            !TrustedNavigation.isTrusted(currentUrl) || !SiteWatchPolicy.nonce(expectedToken) || value == null || value.length() > 200) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"display".equals(uri.getRawAuthority()) || uri.getRawFragment() != null ||
                (uri.getRawPath() != null && !uri.getRawPath().isEmpty()) || uri.getRawQuery() == null) return null;
            Map<String,String> fields = new HashMap<>();
            for (String field : uri.getRawQuery().split("&", -1)) {
                String[] parts = field.split("=", -1);
                if (parts.length != 2 || fields.put(parts[0], parts[1]) != null) return null;
            }
            if (fields.size() != 2 || !expectedToken.equals(fields.get("token"))) return null;
            String action = fields.get("action");
            return "cast-settings".equals(action) || "google-home".equals(action) ? action : null;
        } catch (URISyntaxException ignored) { return null; }
    }
}
