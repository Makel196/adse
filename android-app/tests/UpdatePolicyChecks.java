package app.adse.couple;

public final class UpdatePolicyChecks {
    private static int checks;
    private static final String TOKEN = "0123456789abcdef0123456789abcdef";
    private static final String HASH = "a".repeat(64);
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("Update check " + checks + " failed"); }
    private static String command(String action) { return "adse://update?action=" + action + "&token=" + TOKEN; }
    private static String parse(String value) { return UpdatePolicy.action(value, TrustedNavigation.HOME, true, "GET", false, true, true, TOKEN); }
    public static void main(String[] args) {
        for (String action : new String[] { "check", "status", "install" }) check(action.equals(parse(command(action))));
        for (String value : new String[] { command("other"), command("check") + "&url=https://evil.example", command("check") + "&action=install",
            command("check") + "&token=" + TOKEN, command("check") + "&", command("check") + "#", command("check").replace("update?", "update/?"),
            command("check").replace("update?", "user@update?"), command("check").replace("update?", "update:443?"), command("check").replace("adse://", "https://"),
            command("check").replace("action=", "%61ction="), command("check").replace(TOKEN, TOKEN.toUpperCase()), null }) check(parse(value) == null);
        check(UpdatePolicy.action(command("status"), TrustedNavigation.HOME, true, "GET", false, true, false, TOKEN).equals("status"));
        for (String action : new String[] { "check", "install" }) check(UpdatePolicy.action(command(action), TrustedNavigation.HOME, true, "GET", false, true, false, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), TrustedNavigation.HOME, false, "GET", false, true, true, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), TrustedNavigation.HOME, true, "POST", false, true, true, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), TrustedNavigation.HOME, true, "GET", true, true, true, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), TrustedNavigation.HOME, true, "GET", false, false, true, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), "https://evil.example/", true, "GET", false, true, true, TOKEN) == null);
        check(UpdatePolicy.action(command("check"), TrustedNavigation.HOME, true, "GET", false, true, true, "f".repeat(32)) == null);
        String apk = UpdatePolicy.apkUrl("2.6.0");
        check(UpdatePolicy.validMetadata("2.6.0", 7, HASH, 100, apk));
        check(!UpdatePolicy.validMetadata("2.6.0", 0, HASH, 100, apk));
        check(!UpdatePolicy.validMetadata("2.6.0", 7, HASH, 0, apk));
        check(!UpdatePolicy.validMetadata("2.6.0", 7, HASH, UpdatePolicy.MAX_APK_BYTES + 1, apk));
        check(!UpdatePolicy.validMetadata("2.6.0", 7, "bad", 100, apk));
        check(!UpdatePolicy.validMetadata("2.6.0", 7, HASH, 100, apk.replace("v2.6.0", "latest")));
        check(!UpdatePolicy.validMetadata("2.6.0-beta", 7, HASH, 100, apk));
        check(UpdatePolicy.allowedDownloadUrl(apk, "2.6.0", 0));
        String cdn = "https://release-assets.githubusercontent.com/github-production-release-asset/1/abc?sig=example%2Fvalue";
        check(UpdatePolicy.allowedDownloadUrl(cdn, "2.6.0", 1));
        check(UpdatePolicy.allowedDownloadUrl(cdn.replace("release-assets.", "objects."), "2.6.0", 4));
        check(!UpdatePolicy.allowedDownloadUrl(cdn, "2.6.0", 0));
        check(!UpdatePolicy.allowedDownloadUrl(cdn, "2.6.0", 5));
        for (String invalid : new String[] { cdn.replace("https:", "http:"), cdn.replace("release-assets.githubusercontent.com", "evil.example"),
            cdn.replace("release-assets.githubusercontent.com", "release-assets.githubusercontent.com.evil.example"), cdn.replace("https://", "https://user@"),
            cdn.replace(".com/", ".com:443/"), cdn + "#fragment", cdn.replace("/1/abc", "/../abc"), cdn.replace("/1/abc", "/%2e%2e/abc"),
            apk + "?extra=1", "file:///cache/ADSE.apk" }) check(!UpdatePolicy.allowedDownloadUrl(invalid, "2.6.0", 1));
        String[] signer = { HASH };
        check(UpdatePolicy.acceptsPackage("app.adse.couple", 7, 6, 7, signer, signer));
        check(!UpdatePolicy.acceptsPackage("other.package", 7, 6, 7, signer, signer));
        check(!UpdatePolicy.acceptsPackage("app.adse.couple", 6, 6, 6, signer, signer));
        check(!UpdatePolicy.acceptsPackage("app.adse.couple", 7, 6, 8, signer, signer));
        check(!UpdatePolicy.acceptsPackage("app.adse.couple", 7, 6, 7, new String[] { "b".repeat(64) }, signer));
        check(!UpdatePolicy.sameSigners(new String[0], new String[0]));
        check(!UpdatePolicy.sameSigners(new String[] { HASH, HASH }, new String[] { HASH, HASH }));
        check(UpdatePolicy.sameSigners(new String[] { HASH, "b".repeat(64) }, new String[] { "b".repeat(64), HASH }));
        System.out.println("Native update policy checks passed: " + checks);
    }
}
