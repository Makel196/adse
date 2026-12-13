package app.adse.couple;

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

    public static void main(String[] args) {
        check("com.sec.android.app.shealth".equals(StepBridgePolicy.SAMSUNG));
        for (int days : new int[] { 1, 3, 7 }) {
            long end = START + days * DAY;
            String interval = START + "/" + end;
            for (String action : new String[] { "connect", "read", "settings", "disconnect" }) {
                String uri = url(action, START, end);
                StepBridgePolicy.Request req = parse(uri, true);
                check(req != null && action.equals(req.action) && REQUEST.equals(req.request));
                check((parse(uri, false) != null) == ("read".equals(action) || "disconnect".equals(action)));
                check(req.approved(interval));
                check(!req.approved(null) && !req.approved((START - 1) + "/" + end));
                check(!req.approved(START + "/" + (end + 1)));
                check(req.readUntil(START - 1) == 0 && req.readUntil(START) == 0);
                check(req.readUntil(START + 50) == START + 50);
                check(req.readUntil(end) == end);
                check(req.readUntil(end + DAY) == end);
                check(req.readUntil(end + DAY + 1) == 0);
            }
        }
        String valid = url("read", START, START + DAY);
        for (String invalid : new String[] {
            null, "", "adse://steps", "adse://steps?", valid + "#", valid + "&", valid + "&foo=x",
            valid + "&action=connect", valid + "&token=" + TOKEN, valid.replace("read", "save"),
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
