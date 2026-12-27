package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;

/** A gesture authorizes a source for one bounded race. Polling must match both. */
final class StepBridgePolicy {
    private StepBridgePolicy() {}

    static final long DAY = 86_400_000L;
    static final String SAMSUNG = "com.sec.android.app.shealth";
    private static final String HEX = "[a-f0-9]{32}";
    private static final String ALL_SUFFIX = "/all";
    private static final String DAY_SUFFIX = "/day";

    static boolean validTotal(long count) { return count >= 0 && count <= 10_000_000L; }

    /** One app's total. Two readings are never added together. */
    record Reading(String source, long total) {}

    /** Samsung Health when it has data, otherwise the most complete single source. */
    static Reading choose(Iterable<Reading> readings) {
        Reading best = null;
        for (Reading next : readings) {
            if (SAMSUNG.equals(next.source())) return next;
            if (best == null || next.total() > best.total() ||
                (next.total() == best.total() && next.source().compareTo(best.source()) < 0)) best = next;
        }
        return best;
    }

    // Android names its on-device counter "android" or, on newer releases, a per-device package.
    static String sourceKind(String source) {
        if (SAMSUNG.equals(source)) return "samsung";
        return "android".equals(source) || source.startsWith("com.android.healthconnect.phone.") ? "phone" : "other";
    }

    private static boolean dayLength(long duration) {
        long hour = DAY / 24;
        return duration >= 23 * hour && duration <= 25 * hour;
    }

    // A local calendar day may be shorter or longer than a 24-hour race.
    private static long nextMidnight(long start, ZoneId zone) {
        LocalDate date = Instant.ofEpochMilli(start).atZone(zone).toLocalDate();
        if (date.atStartOfDay(zone).toInstant().toEpochMilli() != start) return 0;
        long end = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        return dayLength(end - start) ? end : 0;
    }

    static final class Request {
        final String action;
        final String request;
        final long start;
        final long end;
        final boolean calendarRace;
        final long previewDayStart;

        private Request(String action, String request, long start, long end,
                        boolean calendarRace, long previewDayStart) {
            this.action = action;
            this.request = request;
            this.start = start;
            this.end = end;
            this.calendarRace = calendarRace;
            this.previewDayStart = previewDayStart;
        }

        String interval() { return start + "/" + end + (calendarRace ? DAY_SUFFIX : ""); }

        // Old releases saved only the interval, which grants Samsung access only.
        boolean approved(String stored) {
            String samsung = interval();
            if (calendarRace) return samsung.equals(stored);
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
            return "connect".equals(action) || "settings".equals(action) ||
                "days".equals(action) || approved(stored);
        }

        // A comparison is local and never authorizes a change to automatic reads.
        // An empty Samsung result can be the first read of a newly started race.
        String newGrant(String stored, Long total) {
            if (total != null && !validTotal(total)) return null;
            if ("connect".equals(action)) {
                if (total == null && (interval() + ALL_SUFFIX).equals(stored)) return null;
                return interval();
            }
            if ("connect-all".equals(action) && approved(stored) && total != null)
                return interval() + ALL_SUFFIX;
            return null;
        }

        // Allow late Samsung Health sync for at most one day after the finish.
        long readUntil(long now) {
            // A permission prompt can cross midnight or a time zone change.
            if ("days".equals(action)) {
                ZoneId zone = ZoneId.systemDefault();
                return now >= previewDayStart && now < end &&
                    nextMidnight(start, zone) == previewDayStart &&
                    nextMidnight(previewDayStart, zone) == end ? end : 0;
            }
            if (calendarRace) {
                return now >= start && now <= end + DAY &&
                    nextMidnight(start, ZoneId.systemDefault()) == end ? end : 0;
            }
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
            boolean calendarRace = "day".equals(fields.get("mode"));
            if (fields.size() != (calendarRace ? 6 : 5) || !expectedToken.equals(fields.get("token"))) return null;
            String action = fields.get("action");
            if (!"read".equals(action) && !"read-all".equals(action) && !"disconnect".equals(action) &&
                !(gesture && ("connect".equals(action) || "settings".equals(action) ||
                    "compare".equals(action) || "connect-all".equals(action) || "days".equals(action)))) return null;
            String request = fields.getOrDefault("request", "");
            String from = fields.getOrDefault("start", "");
            String to = fields.getOrDefault("end", "");
            if (!request.matches(HEX) || !from.matches("[1-9][0-9]{12}") || !to.matches("[1-9][0-9]{12}")) return null;
            long start = Long.parseLong(from);
            long end = Long.parseLong(to);
            long duration = end - start;
            long previewDayStart = 0;
            if (calendarRace) {
                if (!"connect".equals(action) && !"read".equals(action) &&
                    !"disconnect".equals(action) && !"settings".equals(action)) return null;
                // Revocation needs only the exact previously approved /day key.
                // Keep it possible if the user has since changed time zones.
                if ("disconnect".equals(action)) {
                    if (!dayLength(duration)) return null;
                } else if (nextMidnight(start, ZoneId.systemDefault()) != end) return null;
            } else if ("days".equals(action)) {
                ZoneId zone = ZoneId.systemDefault();
                previewDayStart = nextMidnight(start, zone);
                if (previewDayStart == 0 || nextMidnight(previewDayStart, zone) != end) return null;
            } else if (duration != DAY && duration != 3 * DAY && duration != 7 * DAY) return null;
            return new Request(action, request, start, end, calendarRace, previewDayStart);
        } catch (URISyntaxException malformed) {
            return null;
        }
    }
}
