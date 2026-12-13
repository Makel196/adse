package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** A gesture can authorize one bounded race. Polling must match that exact interval. */
final class StepBridgePolicy {
    private StepBridgePolicy() {}

    static final long DAY = 86_400_000L;
    static final String SAMSUNG = "com.sec.android.app.shealth";
    private static final String HEX = "[a-f0-9]{32}";

    static final class Request {
        final String action;
        final String request;
        final long start;
        final long end;

        private Request(String action, String request, long start, long end) {
            this.action = action;
            this.request = request;
            this.start = start;
            this.end = end;
        }

        String interval() { return start + "/" + end; }
        boolean approved(String stored) { return interval().equals(stored); }

        // Allow late Samsung Health sync for at most one day after the finish.
        long readUntil(long now) {
            if (now <= start || now > end + DAY) return 0;
            return Math.min(now, end);
        }
    }

    static Request parse(String value, String currentUrl, boolean mainFrame, String method,
                         boolean redirect, boolean foreground, boolean gesture, String expectedToken) {
        if (!foreground || !mainFrame || redirect || !"GET".equals(method) ||
            !TrustedNavigation.isTrusted(currentUrl) || expectedToken == null || !expectedToken.matches(HEX) ||
            value == null || value.length() > 240) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"steps".equals(uri.getRawAuthority()) ||
                uri.getRawFragment() != null || !"".equals(uri.getRawPath()) || uri.getRawQuery() == null) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : uri.getRawQuery().split("&", -1)) {
                String[] pair = field.split("=", -1);
                if (pair.length != 2 || fields.put(pair[0], pair[1]) != null) return null;
            }
            if (fields.size() != 5 || !expectedToken.equals(fields.get("token"))) return null;
            String action = fields.get("action");
            if (!"read".equals(action) && !"disconnect".equals(action) &&
                !(gesture && ("connect".equals(action) || "settings".equals(action)))) return null;
            String request = fields.getOrDefault("request", "");
            String from = fields.getOrDefault("start", "");
            String to = fields.getOrDefault("end", "");
            if (!request.matches(HEX) || !from.matches("[1-9][0-9]{12}") || !to.matches("[1-9][0-9]{12}")) return null;
            long start = Long.parseLong(from);
            long end = Long.parseLong(to);
            long duration = end - start;
            if (duration != DAY && duration != 3 * DAY && duration != 7 * DAY) return null;
            return new Request(action, request, start, end);
        } catch (URISyntaxException malformed) {
            return null;
        }
    }
}
