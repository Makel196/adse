package app.adse.couple;

public final class PushNotificationChecks {
    private static int checks;
    private static final String TOKEN = "0123456789abcdef0123456789abcdef";
    private static final String BINDING = "12345678-1234-4234-8234-123456789abc";
    private static void check(boolean value) {
        checks++;
        if (!value) throw new AssertionError("Push notification check " + checks + " failed");
    }
    private static PushBridgePolicy.Request parse(String url) {
        return PushBridgePolicy.parse(url, TrustedNavigation.HOME, true, "GET", false, true, true, TOKEN);
    }
    private static String url(String action) { return "adse://notifications?action=" + action + "&token=" + TOKEN; }

    public static void main(String[] args) {
        for (String action : new String[] { "status", "enable", "token", "unbind" }) {
            PushBridgePolicy.Request request = parse(url(action));
            check(request != null && action.equals(request.action) && request.binding == null);
        }
        String bind = url("bind") + "&binding=" + BINDING;
        check(parse(bind) != null && BINDING.equals(parse(bind).binding));
        check(parse("adse://notifications?token=" + TOKEN + "&binding=" + BINDING + "&action=bind") != null);
        for (String invalid : new String[] {
            url("unknown"), url("bind"), url("enable") + "&binding=" + BINDING,
            bind + "&extra=1", bind.replace(BINDING, BINDING.toUpperCase(java.util.Locale.ROOT)),
            bind.replace(BINDING, "bad"), bind.replace(BINDING, ""),
            url("status") + "&action=token", url("status") + "&token=" + TOKEN,
            url("status") + "&other=1", url("status") + "&", url("status") + "#",
            url("status").replace("notifications?", "notifications/?"),
            url("status").replace("notifications?", "notifications:443?"),
            url("status").replace("notifications?", "user@notifications?"),
            url("status").replace("adse://", "https://"),
            url("status").replace("notifications?", "intro?"),
            url("status").replace("action=", "%61ction="),
            url("status").replace(TOKEN, TOKEN.toUpperCase(java.util.Locale.ROOT)),
            url("status").replace(TOKEN, "short"),
            "adse://notifications", "adse://notifications?", null
        }) check(parse(invalid) == null);
        for (String current : new String[] { "https://evil.example/", "http://makel196.github.io/adse/", "https://makel196.github.io/other/", null })
            check(PushBridgePolicy.parse(url("status"), current, true, "GET", false, true, true, TOKEN) == null);
        check(PushBridgePolicy.parse(url("status"), TrustedNavigation.HOME, false, "GET", false, true, true, TOKEN) == null);
        check(PushBridgePolicy.parse(url("status"), TrustedNavigation.HOME, true, "POST", false, true, true, TOKEN) == null);
        check(PushBridgePolicy.parse(url("status"), TrustedNavigation.HOME, true, "GET", true, true, true, TOKEN) == null);
        check(PushBridgePolicy.parse(url("status"), TrustedNavigation.HOME, true, "GET", false, false, true, TOKEN) == null);
        check(PushBridgePolicy.parse(url("enable"), TrustedNavigation.HOME, true, "GET", false, true, false, TOKEN) == null);
        for (String action : new String[] { "status", "token", "unbind" })
            check(PushBridgePolicy.parse(url(action), TrustedNavigation.HOME, true, "GET", false, true, false, TOKEN) != null);
        check(PushBridgePolicy.parse(bind, TrustedNavigation.HOME, true, "GET", false, true, false, TOKEN) != null);
        for (String expected : new String[] { null, "", "short", "f".repeat(32) })
            check(PushBridgePolicy.parse(url("status"), TrustedNavigation.HOME, true, "GET", false, true, true, expected) == null);
        check(PushBridgePolicy.canPublish(2, 2, true, true, TOKEN));
        check(!PushBridgePolicy.canPublish(1, 2, true, true, TOKEN));
        check(!PushBridgePolicy.canPublish(2, 2, false, true, TOKEN));
        check(!PushBridgePolicy.canPublish(2, 2, true, false, TOKEN));
        check(!PushBridgePolicy.canPublish(2, 2, true, true, null));
        check(!PushBridgePolicy.canPublish(2, 2, true, true, TOKEN.toUpperCase(java.util.Locale.ROOT)));
        check(!PushBridgePolicy.canPublish(-1, -1, true, true, TOKEN));
        check(PushBridgePolicy.canDeliver("adse-new-changes", BINDING, BINDING, true, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", BINDING, null, true, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", BINDING, "aaaaaaaa-1234-4234-8234-123456789abc", true, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", BINDING, BINDING, false, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", BINDING, BINDING, true, false));
        check(!PushBridgePolicy.canDeliver("other", BINDING, BINDING, true, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", null, BINDING, true, true));
        check(!PushBridgePolicy.canDeliver("adse-new-changes", "bad", "bad", true, true));
        check(PushBridgePolicy.notificationTitle("Adil yeni bir film ekledi").equals("Adil yeni bir film ekledi"));
        for (String invalidTitle : new String[] { null, "", " ", "a".repeat(161), "Adil\nfilm ekledi", "Adil\u202e film ekledi" })
            check(PushBridgePolicy.notificationTitle(invalidTitle).equals("Dünyanızda yeni bir değişiklik var"));

        IntroSoundSession page = new IntroSoundSession();
        page.newPage(1);
        check(page.currentToken(1) == null);
        String first = page.committedToken(1);
        check(PushBridgePolicy.parse("adse://notifications?action=status&token=" + first, TrustedNavigation.HOME, true, "GET", false, true, false, page.currentToken(1)) != null);
        page.newPage(2);
        check(PushBridgePolicy.parse("adse://notifications?action=status&token=" + first, TrustedNavigation.HOME, true, "GET", false, true, false, page.currentToken(2)) == null);
        String second = page.committedToken(2);
        check(!first.equals(second));
        page.invalidate();
        check(!PushBridgePolicy.canPublish(2, 2, true, true, page.currentToken(2)));

        NotificationTapQueue taps = new NotificationTapQueue();
        check(taps.pending() == 0);
        taps.enqueue();
        long coldTap = taps.pending();
        check(coldTap != 0 && taps.pending() == coldTap);
        taps.delivered(coldTap);
        check(taps.pending() == 0);
        taps.delivered(coldTap);
        check(taps.pending() == 0);
        taps.enqueue();
        long firstTap = taps.pending();
        taps.enqueue();
        long newTap = taps.pending();
        check(firstTap != newTap);
        taps.delivered(firstTap);
        check(taps.pending() == newTap);
        taps.delivered(newTap);
        check(taps.pending() == 0);
        taps.enqueue(BINDING, BINDING);
        long namedTap = taps.pending();
        check(BINDING.equals(taps.eventId()) && BINDING.equals(taps.bindingId()));
        taps.enqueue("bad", BINDING);
        check(taps.eventId() == null && BINDING.equals(taps.bindingId()));
        taps.delivered(namedTap);
        check(taps.pending() != 0);
        taps.delivered(taps.pending());
        check(taps.eventId() == null && taps.bindingId() == null);
        System.out.println("Native push bridge and tap queue checks passed: " + checks);
    }
}
