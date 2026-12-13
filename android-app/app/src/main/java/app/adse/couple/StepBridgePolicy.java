package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** A gesture authorizes a source for one bounded race. Polling must match both. */
final class StepBridgePolicy {
    private StepBridgePolicy() {}

    static final long DAY = 86_400_000L;
    static final String SAMSUNG = "com.sec.android.app.shealth";
    private static final String HEX = "[a-f0-9]{32}";
    private static final String ALL_SUFFIX = "/all";

    static boolean validTotal(long count) { return count >= 0 && count <= 10_000_000L; }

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
        boolean combined() { return "read-all".equals(action) || "connect-all".equals(action); }

        // Old releases saved only the interval, which grants Samsung access only.
        boolean approved(String stored) {
            String samsung = interval();
            String all = samsung + ALL_SUFFIX;
            return switch (action) {
                case "read" -> samsung.equals(stored);
                case "read-all" -> all.equals(stored);
                case "compare", "connect-all", "disconnect", "connect", "settings" ->
                    samsung.equals(stored) || all.equals(stored);
                default -> false;
            };
        }

        boolean mayStart(String stored) {
            return "connect".equals(action) || "settings".equals(action) || approved(stored);
        }

        // A comparison is local and never authorizes a change to automatic reads.
        // An empty Samsung result can be the first read of a newly started race.
        String newGrant(String stored, Long total) {
            if (total != null && !validTotal(total)) return null;
            if ("connect".equals(action)) return interval();
            if ("connect-all".equals(action) && approved(stored) && total != null)
                return interval() + ALL_SUFFIX;
            return null;
        }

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
            if (!"read".equals(action) && !"read-all".equals(action) && !"disconnect".equals(action) &&
                !(gesture && ("connect".equals(action) || "settings".equals(action) ||
                    "compare".equals(action) || "connect-all".equals(action)))) return null;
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
