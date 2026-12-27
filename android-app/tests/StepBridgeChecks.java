package app.adse.couple;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.TimeZone;

public final class StepBridgeChecks {
    private static final long START = 1_795_000_000_000L;
    private static final long DAY = StepBridgePolicy.DAY;
    private static final String TOKEN = "a".repeat(32);
    private static final String REQUEST = "b".repeat(32);
    private static int checks;

    private static void check(boolean result) {
        if (!result) throw new AssertionError("Step bridge check " + (checks + 1) + " failed");
        checks++;
    }

    private static String url(String action, long start, long end) {
        return "adse://steps?action=" + action + "&request=" + REQUEST + "&start=" + start +
            "&end=" + end + "&token=" + TOKEN;
    }

    private static StepBridgePolicy.Request parse(String uri, boolean gesture) {
        return StepBridgePolicy.parse(uri, TrustedNavigation.HOME, true, "GET", false, true, gesture, TOKEN);
    }

    private static void checkCalendar(String zoneName, String localDate, int hours) {
        ZoneId zone = ZoneId.of(zoneName);
        TimeZone.setDefault(TimeZone.getTimeZone(zone));
        LocalDate today = LocalDate.parse(localDate);
        long previous = today.minusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        long start = today.atStartOfDay(zone).toInstant().toEpochMilli();
        long end = today.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        check(end - start == hours * 3_600_000L);
        String interval = start + "/" + end;
        String grant = interval + "/day";
        String mode = "&mode=day";
        for (String action : new String[] { "connect", "read", "settings", "disconnect" }) {
            String uri = url(action, start, end) + mode;
            StepBridgePolicy.Request req = parse(uri, true);
            check(req != null && req.calendarRace && grant.equals(req.interval()));
            check((parse(uri, false) != null) == ("read".equals(action) || "disconnect".equals(action)));
            check(req.approved(grant) && !req.approved(interval) && !req.approved(grant + "/all"));
            check(!req.approved(interval + "/all") && !req.approved(null));
            check(req.mayStart(null) == ("connect".equals(action) || "settings".equals(action)));
            check(req.readUntil(start - 1) == 0 && req.readUntil(start) == end);
            check(req.readUntil(start + 3000) == end && req.readUntil(end) == end);
            check(req.readUntil(end + DAY) == end && req.readUntil(end + DAY + 1) == 0);
            check(grant.equals(req.newGrant(null, 0L)) == "connect".equals(action));
            check(grant.equals(req.newGrant(null, null)) == "connect".equals(action));
            check(parse(uri + mode, true) == null);
            StepBridgePolicy.Request shifted = parse(url(action, start + 1, end + 1) + mode, true);
            StepBridgePolicy.Request partial = parse(url(action, start, end - 1) + mode, true);
            check(shifted == null || ("disconnect".equals(action) && !shifted.approved(grant)));
            check(partial == null || ("disconnect".equals(action) && !partial.approved(grant)));
            check(parse(url(action, previous, end) + mode, true) == null);
            if (hours == 24) check(!parse(url(action, start, end), true).approved(grant));
            else check(parse(url(action, start, end), true) == null);
        }
        for (String action : new String[] { "read-all", "connect-all", "compare", "days" })
            check(parse(url(action, start, end) + mode, true) == null);

        String previewUrl = url("days", previous, end);
        StepBridgePolicy.Request preview = parse(previewUrl, true);
        check(preview != null && preview.previewDayStart == start);
        check(parse(previewUrl, false) == null && parse(previewUrl + mode, true) == null);
        check(parse(url("days", previous, start), true) == null);
        check(parse(url("days", previous + 1, end + 1), true) == null);
        check(preview.mayStart(null) && !preview.approved(grant) && !preview.approved(preview.interval()));
        check(preview.newGrant(grant, null) == null && preview.newGrant(null, 10L) == null);
        check(preview.readUntil(start - 1) == 0 && preview.readUntil(start) == end);
        check(preview.readUntil(end - 1) == end && preview.readUntil(end) == 0);
        long next = today.plusDays(2).atStartOfDay(zone).toInstant().toEpochMilli();
        check(parse(url("days", start, next), true).readUntil(end) == next);
        StepBridgePolicy.Request race = parse(url("read", start, end) + mode, false);
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        check(preview.readUntil(start + 5000) == 0 && race.readUntil(start + 5000) == 0);
        check(parse(url("read", start, end) + mode, false) == null);
        check(parse(url("disconnect", start, end) + mode, false).approved(grant));
    }

    public static void main(String[] args) {
        TimeZone original = TimeZone.getDefault();
        try {
            checkCalendar("Europe/Istanbul", "2026-03-29", 24);
            checkCalendar("Europe/Berlin", "2026-03-29", 23);
            checkCalendar("Europe/Berlin", "2026-10-25", 25);
        } finally {
            TimeZone.setDefault(original);
        }
        check("com.sec.android.app.shealth".equals(StepBridgePolicy.SAMSUNG));
        check(StepBridgePolicy.validTotal(0) && StepBridgePolicy.validTotal(10_000_000L));
        check(!StepBridgePolicy.validTotal(-1) && !StepBridgePolicy.validTotal(10_000_001L));
        for (int days : new int[] { 1, 3, 7 }) {
            long end = START + days * DAY;
            String interval = START + "/" + end;
            String combined = interval + "/all";
            for (String action : new String[] { "connect", "read", "settings", "disconnect",
                "compare", "connect-all", "read-all" }) {
                String uri = url(action, START, end);
                StepBridgePolicy.Request req = parse(uri, true);
                check(req != null && action.equals(req.action) && REQUEST.equals(req.request));
                check((parse(uri, false) != null) ==
                    ("read".equals(action) || "read-all".equals(action) || "disconnect".equals(action)));
                check(req.approved(interval) == !"read-all".equals(action));
                check(req.approved(combined) == !"read".equals(action));
                check(!req.approved(null) && !req.approved((START - 1) + "/" + end));
                check(!req.approved(START + "/" + (end + 1)));
                check(!req.approved(START + "/" + (end + 1) + "/all"));
                check(!req.approved(interval + "/") && !req.approved(combined + "/all"));
                boolean standalone = "connect".equals(action) || "settings".equals(action);
                check(req.mayStart(null) == standalone);
                check(req.mayStart((START - 1) + "/" + end + "/all") == standalone);
                check(req.newGrant(interval, -1L) == null && req.newGrant(combined, 10_000_001L) == null);
                if ("connect".equals(action)) {
                    check(interval.equals(req.newGrant(null, null)));
                    check(interval.equals(req.newGrant(combined, 1321L)));
                    check(req.newGrant(combined, null) == null);
                    check(interval.equals(req.newGrant(combined, 0L)));
                } else if ("connect-all".equals(action)) {
                    check(req.newGrant(interval, null) == null && req.newGrant(combined, null) == null);
                    check(req.newGrant(null, 6174L) == null);
                    check(req.newGrant((START - 1) + "/" + end, 6174L) == null);
                    check(combined.equals(req.newGrant(interval, 6174L)));
                    check(combined.equals(req.newGrant(combined, 0L)));
                } else {
                    check(req.newGrant(interval, 6174L) == null && req.newGrant(combined, 1321L) == null);
                    check(req.newGrant(interval, null) == null);
                }
                check(req.readUntil(START - 1) == 0 && req.readUntil(START) == 0);
                check(req.readUntil(START + 50) == START + 50);
                check(req.readUntil(end) == end);
                check(req.readUntil(end + DAY) == end);
                check(req.readUntil(end + DAY + 1) == 0);
            }
        }
        StepBridgePolicy.Reading samsung = new StepBridgePolicy.Reading(StepBridgePolicy.SAMSUNG, 7500);
        StepBridgePolicy.Reading phone = new StepBridgePolicy.Reading("android", 5500);
        StepBridgePolicy.Reading fit = new StepBridgePolicy.Reading("com.google.android.apps.fitness", 6100);
        check(StepBridgePolicy.choose(List.of()) == null);
        check(StepBridgePolicy.choose(List.of(phone, samsung, fit)) == samsung);
        check(StepBridgePolicy.choose(List.of(new StepBridgePolicy.Reading(StepBridgePolicy.SAMSUNG, 0), phone)).total() == 0);
        check(StepBridgePolicy.choose(List.of(phone, fit)) == fit && StepBridgePolicy.choose(List.of(fit, phone)) == fit);
        StepBridgePolicy.Reading tie = new StepBridgePolicy.Reading("com.example.steps", 5500);
        check(StepBridgePolicy.choose(List.of(phone, tie)) == phone && StepBridgePolicy.choose(List.of(tie, phone)) == phone);
        check("samsung".equals(StepBridgePolicy.sourceKind(StepBridgePolicy.SAMSUNG)));
        check("phone".equals(StepBridgePolicy.sourceKind("android")));
        check("phone".equals(StepBridgePolicy.sourceKind("com.android.healthconnect.phone.jd5bdd37e1a8")));
        check("other".equals(StepBridgePolicy.sourceKind(fit.source())));

        String valid = url("read", START, START + DAY);
        for (String invalid : new String[] {
            null, "", "adse://steps", "adse://steps?", valid + "#", valid + "&", valid + "&foo=x",
            valid + "&action=connect", valid + "&token=" + TOKEN, valid.replace("read", "save"),
            valid.replace("read", "read_all"), valid.replace("read", "read%2Dall"),
            valid.replace("read", "compare-all"), valid.replace("read", "connect-All"),
            valid + "&source=all", valid.replace("read", "read-all") + "&source=samsung",
            valid + "&mode=other", valid + "&mode=Day", valid + "&mode=", valid + "&mode=%64ay",
            valid.replace("steps?", "steps/?"), valid.replace("adse://", "https://"),
            valid.replace("steps?", "user@steps?"), valid.replace("steps?", "steps:443?"),
            valid.replace("action=", "%61ction="), valid.replace("token=", "nonce="),
            valid.replace(REQUEST, "x".repeat(32)), valid.replace(REQUEST, "b".repeat(31)),
            valid.replace(TOKEN, "f".repeat(32)), valid.replace(TOKEN, "A".repeat(32)),
            valid.replace("start=", "start=-"), valid.replace("start=", "start=0"),
            valid.replace("end=", "end=5e"), valid.replace("end=", "end=00"),
            url("connect", START, START), url("connect", START, START - 1),
            url("connect", START, START + DAY - 1), url("read", START, START + 2 * DAY),
            url("connect", START, START + 5 * DAY),
            url("connect", START, START + 7 * DAY + 1)
        }) check(parse(invalid, true) == null);
        for (String page : new String[] { null, "https://example.org", "https://makel196.github.io/apps/",
            "http://makel196.github.io/adse/" }) {
            check(StepBridgePolicy.parse(valid, page, true, "GET", false, true, true, TOKEN) == null);
        }
        String home = TrustedNavigation.HOME;
        check(StepBridgePolicy.parse(valid, home, false, "GET", false, true, true, TOKEN) == null);
        check(StepBridgePolicy.parse(valid, home, true, "POST", false, true, true, TOKEN) == null);
        check(StepBridgePolicy.parse(valid, home, true, "GET", true, true, true, TOKEN) == null);
        check(StepBridgePolicy.parse(valid, home, true, "GET", false, false, true, TOKEN) == null);
        check(StepBridgePolicy.parse(valid, home, true, "GET", false, true, true, null) == null);
        System.out.println("Native step bridge checks passed: " + checks);
    }
}
