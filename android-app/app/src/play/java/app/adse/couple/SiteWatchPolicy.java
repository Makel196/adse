package app.adse.couple;

/** Google Play edition: no website viewer. Only the page-token check shared with the quiet player remains. */
final class SiteWatchPolicy {
    private SiteWatchPolicy() {}
    static final class Request { private Request() {} }
    static boolean nonce(String value) { return value != null && value.matches("[a-f0-9]{32}"); }
    static Request parse(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, boolean gesture, String expectedNonce) { return null; }
}
