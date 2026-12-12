package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Pure policy for the direct-distribution updater; no caller-supplied endpoint. */
public final class UpdatePolicy {
    public static final String PACKAGE = "app.adse.couple";
    public static final String MANIFEST = "https://makel196.github.io/adse/version.json";
    public static final long MAX_APK_BYTES = 80L * 1024 * 1024;
    public static final int MAX_MANIFEST_BYTES = 32768;
    public static final int MAX_REDIRECTS = 4;
    public static final long MAX_DOWNLOAD_MS = 180000;
    private UpdatePolicy() {}

    public static String action(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, boolean gesture, String nonce) {
        if (!foreground || !mainFrame || !"GET".equals(method) || redirect || !TrustedNavigation.isTrusted(currentUrl) ||
            nonce == null || !nonce.matches("[a-f0-9]{32}")) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"update".equals(uri.getRawAuthority()) ||
                uri.getRawFragment() != null || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())) return null;
            String query = uri.getRawQuery();
            if (query == null || query.length() > 80) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : query.split("&", -1)) {
                String[] pair = field.split("=", -1);
                if (pair.length != 2 || fields.put(pair[0], pair[1]) != null) return null;
            }
            if (fields.size() != 2 || !nonce.equals(fields.get("token"))) return null;
            String action = fields.get("action");
            if ("status".equals(action)) return action;
            return gesture && ("check".equals(action) || "install".equals(action)) ? action : null;
        } catch (URISyntaxException | NullPointerException ignored) { return null; }
    }

    public static boolean validVersion(String version) {
        return version != null && version.length() <= 32 && version.matches("[0-9]+\\.[0-9]+\\.[0-9]+(?:\\.[0-9]+)?");
    }
    public static String apkUrl(String version) {
        if (!validVersion(version)) throw new IllegalArgumentException("Invalid version");
        return "https://github.com/Makel196/adse/releases/download/v" + version + "/ADSE.apk";
    }
    public static boolean validMetadata(String version, long code, String sha256, long size, String url) {
        return validVersion(version) && code > 0 && code <= 2100000000 && sha256 != null && sha256.matches("[a-f0-9]{64}") &&
            size > 0 && size <= MAX_APK_BYTES && apkUrl(version).equals(url);
    }
    public static boolean allowedDownloadUrl(String value, String version, int redirects) {
        if (!validVersion(version) || redirects < 0 || redirects > MAX_REDIRECTS || value == null || value.length() > 8192 || value.matches("(?s).*[\\s\\p{Cntrl}].*")) return false;
        try {
            URI uri = new URI(value);
            if (!"https".equals(uri.getScheme()) || uri.getRawUserInfo() != null || uri.getPort() != -1 || uri.getRawFragment() != null) return false;
            if ("github.com".equals(uri.getHost())) return apkUrl(version).equals(value);
            if (redirects == 0 || !("release-assets.githubusercontent.com".equals(uri.getHost()) || "objects.githubusercontent.com".equals(uri.getHost()))) return false;
            String path = uri.getRawPath();
            if (path == null || !path.startsWith("/") || path.length() < 2 || path.contains("\\") || !path.equals(uri.normalize().getRawPath())) return false;
            String lower = path.toLowerCase(Locale.ROOT);
            return !lower.contains("%2e") && !lower.contains("%2f") && !lower.contains("%5c");
        } catch (URISyntaxException | IllegalArgumentException ignored) { return false; }
    }
    public static boolean sameSigners(String[] archive, String[] installed) {
        if (archive == null || installed == null || archive.length == 0 || archive.length != installed.length) return false;
        String[] left = archive.clone();
        String[] right = installed.clone();
        for (String signer : left) if (signer == null || !signer.matches("[a-f0-9]{64}")) return false;
        for (String signer : right) if (signer == null || !signer.matches("[a-f0-9]{64}")) return false;
        Arrays.sort(left); Arrays.sort(right);
        for (int index = 1; index < left.length; index++) if (left[index].equals(left[index - 1]) || right[index].equals(right[index - 1])) return false;
        return Arrays.equals(left, right);
    }
    public static boolean acceptsPackage(String packageName, long code, long installedCode, long expectedCode,
            String[] archiveSigners, String[] installedSigners) {
        return PACKAGE.equals(packageName) && code > installedCode && code == expectedCode && sameSigners(archiveSigners, installedSigners);
    }
}
