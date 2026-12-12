package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** Finite notification commands share the already committed page's capability. */
public final class PushBridgePolicy {
    private PushBridgePolicy() {}

    public static final class Request {
        public final String action;
        public final String binding;
        private Request(String action, String binding) { this.action = action; this.binding = binding; }
    }

    public static boolean validBinding(String value) {
        return value != null && value.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}");
    }

    public static String notificationTitle(String value) {
        if (value == null || value.trim().isEmpty() || value.length() > 160) return "Dünyanızda yeni bir değişiklik var";
        for (int index = 0; index < value.length(); index++) {
            char character = value.charAt(index);
            if (Character.isISOControl(character) || Character.getType(character) == Character.FORMAT)
                return "Dünyanızda yeni bir değişiklik var";
        }
        return value.trim();
    }

    public static Request parse(String value, String currentUrl, boolean mainFrame,
            String method, boolean redirect, boolean foreground, boolean gesture, String expectedToken) {
        if (!foreground || !mainFrame || !"GET".equals(method) || redirect ||
            !TrustedNavigation.isTrusted(currentUrl) || expectedToken == null ||
            !expectedToken.matches("[a-f0-9]{32}")) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"notifications".equals(uri.getRawAuthority()) ||
                uri.getRawFragment() != null || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())) return null;
            String query = uri.getRawQuery();
            if (query == null || query.length() > 128) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : query.split("&", -1)) {
                String[] parts = field.split("=", -1);
                if (parts.length != 2 || fields.put(parts[0], parts[1]) != null) return null;
            }
            if (!expectedToken.equals(fields.get("token"))) return null;
            String action = fields.get("action");
            if ("bind".equals(action) && fields.size() == 3 && validBinding(fields.get("binding")))
                return new Request(action, fields.get("binding"));
            if (fields.size() != 2) return null;
            if ("status".equals(action) || "token".equals(action) || "unbind".equals(action)) return new Request(action, null);
            return "enable".equals(action) && gesture ? new Request(action, null) : null;
        } catch (URISyntaxException | NullPointerException ignored) { return null; }
    }

    public static boolean canPublish(int expectedGeneration, int currentGeneration,
            boolean foreground, boolean usablePage, String pageToken) {
        return foreground && usablePage && expectedGeneration >= 0 && expectedGeneration == currentGeneration &&
            pageToken != null && pageToken.matches("[a-f0-9]{32}");
    }

    public static boolean canDeliver(String type, String binding, String activeBinding, boolean configured, boolean permission) {
        return configured && permission && "adse-new-changes".equals(type) &&
            validBinding(binding) && binding.equals(activeBinding);
    }
}
