package app.adse.couple;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

/** Foreground-initiated direct APK updates. Every install still requires Android's confirmation. */
public final class NativeUpdateManager {
    public interface Listener {
        boolean canContinue(int generation, String nonce);
        void status(JSONObject detail, int generation);
    }
    private static final String GENERIC_ERROR = "Güncelleme tamamlanamadı. Bağlantını kontrol edip yeniden dene.";
    private final Activity activity;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final File prepared;
    private final File partial;
    private volatile long operation;
    private volatile HttpsURLConnection connection;
    private Future<?> task;
    private boolean destroyed;
    private boolean busy;
    private boolean automaticInstall;
    private boolean permissionPending;
    private boolean confirmationLaunched;
    private long permissionStarted;
    private int generation;
    private String nonce;
    private int sessionId = -1;
    private String status = "current";
    private String message = "Yeni sürüm için kontrol edebilirsin.";
    private Integer progress;
    private Metadata latest;

    private static final class Metadata {
        final String version;
        final long code;
        final String hash;
        final long size;
        final String url;
        Metadata(JSONObject android) throws JSONException, IOException {
            version = android.getString("version");
            code = integer(android, "versionCode");
            hash = android.optString("sha256", "");
            size = android.has("size") ? integer(android, "size") : 0;
            url = android.optString("url", "");
            if (!UpdatePolicy.validVersion(version) || code < 1 || code > 2100000000) throw new IOException();
        }
    }

    public NativeUpdateManager(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        File directory = new File(activity.getCacheDir(), "updates");
        File[] stale = directory.listFiles();
        if (stale != null) for (File file : stale) if (file.getName().matches("ADSE(?:-[a-f0-9-]{36})?\\.(?:apk|part)")) discard(file);
        String name = "ADSE-" + java.util.UUID.randomUUID();
        prepared = new File(directory, name + ".apk");
        partial = new File(directory, name + ".part");
        // A process/recreated Activity cannot resume an unverified or previously accepted install.
        discard(prepared); discard(partial);
        try {
            PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
            for (PackageInstaller.SessionInfo session : installer.getMySessions())
                if (UpdatePolicy.PACKAGE.equals(session.getAppPackageName())) installer.abandonSession(session.getSessionId());
        } catch (RuntimeException ignored) { /* A completed/expired session needs no cleanup. */ }
        UpdateInstallReceiver.attach(this);
    }

    public void handle(String action, int pageGeneration, String pageNonce) {
        if (destroyed) return;
        if ("status".equals(action)) { emit(pageGeneration); return; }
        generation = pageGeneration; nonce = pageNonce;
        if ("check".equals(action)) check();
        else if ("install".equals(action)) {
            if (!busy && latest != null && prepared.isFile()) { automaticInstall = true; continueInstall(); }
            else { automaticInstall = false; emit(pageGeneration); }
        }
    }

    private boolean supported() {
        if (!BuildConfig.SELF_UPDATE_ENABLED) return false;
        try {
            PackageManager packages = activity.getPackageManager();
            String installer = Build.VERSION.SDK_INT >= 30 ? packages.getInstallSourceInfo(activity.getPackageName()).getInstallingPackageName()
                : packages.getInstallerPackageName(activity.getPackageName());
            return !"com.android.vending".equals(installer);
        } catch (PackageManager.NameNotFoundException | RuntimeException ignored) { return false; }
    }
    public static boolean isStoreDistribution(Activity activity) {
        try {
            PackageManager packages = activity.getPackageManager();
            String installer = Build.VERSION.SDK_INT >= 30 ? packages.getInstallSourceInfo(activity.getPackageName()).getInstallingPackageName()
                : packages.getInstallerPackageName(activity.getPackageName());
            return "com.android.vending".equals(installer);
        } catch (PackageManager.NameNotFoundException | RuntimeException ignored) { return false; }
    }

    private void check() {
        cancelWork();
        automaticInstall = true;
        permissionPending = false;
        confirmationLaunched = false;
        latest = null;
        setStatus("checking", "Yeni sürüm kontrol ediliyor…", null);
        if (!supported()) { automaticInstall = false; setStatus("error", "Bu dağıtım uygulama içinden APK kurulumunu desteklemiyor.", null); return; }
        busy = true;
        long expected = operation;
        task = worker.submit(() -> {
            try {
                discard(prepared); discard(partial);
                long deadline = SystemClock.elapsedRealtime() + UpdatePolicy.MAX_DOWNLOAD_MS;
                JSONObject manifest = new JSONObject(new String(readManifest(expected, deadline), StandardCharsets.UTF_8));
                Metadata metadata = new Metadata(manifest.getJSONObject("android"));
                PackageInfo installed = installed();
                if (metadata.code <= code(installed)) {
                    post(expected, () -> { latest = metadata; busy = false; automaticInstall = false; setStatus("current", "ADSE'nin kurulu sürümü güncel.", null); });
                    return;
                }
                if (!UpdatePolicy.validMetadata(metadata.version, metadata.code, metadata.hash, metadata.size, metadata.url)) throw new IOException();
                post(expected, () -> { latest = metadata; setStatus("downloading", "Güncelleme uygulamanın içine indiriliyor…", 0); });
                download(metadata, expected, deadline);
                verify(prepared, metadata, expected, deadline);
                post(expected, () -> {
                    latest = metadata; busy = false;
                    setStatus("ready", "Güncelleme hazır. Android kurulum onayını gösterecek.", 100);
                    if (automaticInstall && listener.canContinue(generation, nonce)) continueInstall();
                });
            } catch (Exception ignored) {
                discard(partial);
                post(expected, () -> { busy = false; automaticInstall = false; setStatus("error", GENERIC_ERROR, null); });
            }
        });
    }

    private byte[] readManifest(long expected, long deadline) throws Exception {
        HttpsURLConnection request = open(UpdatePolicy.MANIFEST);
        connection = request;
        try {
            checkActive(expected, deadline);
            if (request.getResponseCode() != 200) throw new IOException();
            if (request.getContentLengthLong() > UpdatePolicy.MAX_MANIFEST_BYTES) throw new IOException();
            try (InputStream input = request.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) {
                    checkActive(expected, deadline);
                    if (output.size() + count > UpdatePolicy.MAX_MANIFEST_BYTES) throw new IOException();
                    output.write(buffer, 0, count);
                }
                return output.toByteArray();
            }
        } finally { request.disconnect(); if (connection == request) connection = null; }
    }

    private void download(Metadata metadata, long expected, long deadline) throws Exception {
        File parent = prepared.getParentFile();
        if (parent == null || (!parent.isDirectory() && !parent.mkdirs())) throw new IOException();
        String address = metadata.url;
        for (int redirects = 0; redirects <= UpdatePolicy.MAX_REDIRECTS; redirects++) {
            checkActive(expected, deadline);
            if (!UpdatePolicy.allowedDownloadUrl(address, metadata.version, redirects)) throw new IOException();
            HttpsURLConnection request = open(address);
            connection = request;
            try {
                int result = request.getResponseCode();
                if (result == 301 || result == 302 || result == 303 || result == 307 || result == 308) {
                    String location = request.getHeaderField("Location");
                    if (location == null || redirects == UpdatePolicy.MAX_REDIRECTS) throw new IOException();
                    address = new URI(address).resolve(location).toString();
                    continue;
                }
                if (result != 200 || (request.getContentLengthLong() >= 0 && request.getContentLengthLong() != metadata.size)) throw new IOException();
                String encoding = request.getContentEncoding();
                if (encoding != null && !"identity".equalsIgnoreCase(encoding)) throw new IOException();
                long total = 0; int previousProgress = -1;
                try (InputStream input = request.getInputStream(); FileOutputStream output = new FileOutputStream(partial)) {
                    byte[] buffer = new byte[32768]; int count;
                    while ((count = input.read(buffer)) != -1) {
                        checkActive(expected, deadline);
                        total += count;
                        if (total > metadata.size || total > UpdatePolicy.MAX_APK_BYTES) throw new IOException();
                        output.write(buffer, 0, count);
                        int percent = (int) (total * 100 / metadata.size);
                        if (percent / 5 != previousProgress / 5) {
                            previousProgress = percent;
                            post(expected, () -> setStatus("downloading", "Güncelleme uygulamanın içine indiriliyor…", percent));
                        }
                    }
                    output.getFD().sync();
                }
                checkActive(expected, deadline);
                if (total != metadata.size || !partial.renameTo(prepared)) throw new IOException();
                return;
            } finally { request.disconnect(); if (connection == request) connection = null; }
        }
        throw new IOException();
    }

    private HttpsURLConnection open(String address) throws IOException {
        HttpsURLConnection request = (HttpsURLConnection) new URL(address).openConnection();
        request.setInstanceFollowRedirects(false);
        request.setConnectTimeout(10000); request.setReadTimeout(10000);
        request.setUseCaches(false);
        request.setRequestProperty("Cache-Control", "no-cache");
        request.setRequestProperty("Accept-Encoding", "identity");
        return request;
    }

    @SuppressWarnings("deprecation")
    private PackageInfo installed() throws PackageManager.NameNotFoundException {
        return activity.getPackageManager().getPackageInfo(UpdatePolicy.PACKAGE,
            Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES);
    }
    @SuppressWarnings("deprecation")
    private static long code(PackageInfo info) { return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode; }
    @SuppressWarnings("deprecation")
    private static String[] signers(PackageInfo info) throws Exception {
        Signature[] certificates = Build.VERSION.SDK_INT >= 28 ? info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners() : info.signatures;
        if (certificates == null) return null;
        String[] hashes = new String[certificates.length];
        for (int index = 0; index < certificates.length; index++) hashes[index] = hex(MessageDigest.getInstance("SHA-256").digest(certificates[index].toByteArray()));
        return hashes;
    }
    @SuppressWarnings("deprecation")
    private void verify(File file, Metadata metadata, long expected, long deadline) throws Exception {
        if (!file.isFile() || file.length() != metadata.size) throw new IOException();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new FileInputStream(file)) {
            byte[] buffer = new byte[32768]; int count;
            while ((count = input.read(buffer)) != -1) { checkActive(expected, deadline); digest.update(buffer, 0, count); }
        }
        if (!MessageDigest.isEqual(hex(digest.digest()).getBytes(StandardCharsets.US_ASCII), metadata.hash.getBytes(StandardCharsets.US_ASCII))) throw new IOException();
        PackageInfo archive = activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(),
            Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES);
        PackageInfo installed = installed();
        if (archive == null || !metadata.version.equals(archive.versionName) ||
            !UpdatePolicy.acceptsPackage(archive.packageName, code(archive), code(installed), metadata.code, signers(archive), signers(installed))) throw new IOException();
    }

    private void continueInstall() {
        if (!automaticInstall || busy || !supported() || !listener.canContinue(generation, nonce) || latest == null || !prepared.isFile()) return;
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            permissionPending = true;
            permissionStarted = SystemClock.elapsedRealtime();
            setStatus("permission-required", "Android'de yalnız ADSE için uygulama yükleme izni gerekiyor.", null);
            try { activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + UpdatePolicy.PACKAGE))); }
            catch (RuntimeException ignored) { permissionPending = false; automaticInstall = false; setStatus("error", GENERIC_ERROR, null); }
            return;
        }
        permissionPending = false;
        busy = true;
        setStatus("installing", "Android kurulum onayı hazırlanıyor…", null);
        final Metadata metadata = latest;
        final long expected = operation;
        task = worker.submit(() -> {
            int created = -1;
            try {
                long deadline = SystemClock.elapsedRealtime() + 60000;
                verify(prepared, metadata, expected, deadline);
                PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(UpdatePolicy.PACKAGE); params.setSize(metadata.size);
                if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
                created = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(created); InputStream input = new FileInputStream(prepared);
                     OutputStream output = session.openWrite("base.apk", 0, metadata.size)) {
                    byte[] buffer = new byte[32768]; int count;
                    while ((count = input.read(buffer)) != -1) { checkActive(expected, deadline); output.write(buffer, 0, count); }
                    session.fsync(output);
                }
                final int readySession = created;
                main.post(() -> commit(expected, readySession));
            } catch (Exception ignored) {
                abandon(created);
                post(expected, () -> { busy = false; automaticInstall = false; setStatus("error", GENERIC_ERROR, null); });
            }
        });
    }

    private void commit(long expected, int id) {
        busy = false;
        if (destroyed || expected != operation || !automaticInstall || !listener.canContinue(generation, nonce)) {
            abandon(id); if (!destroyed) setStatus("ready", "Güncelleme hazır. Kurmak için yeniden onay ver.", 100); return;
        }
        sessionId = id;
        Intent result = new Intent(activity, UpdateInstallReceiver.class).setAction(UpdateInstallReceiver.ACTION);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        // PackageInstaller must fill status extras; the mutable PendingIntent has an explicit non-exported target.
        PendingIntent callback = PendingIntent.getBroadcast(activity, id, result, flags);
        try (PackageInstaller.Session session = activity.getPackageManager().getPackageInstaller().openSession(id)) {
            session.commit(callback.getIntentSender());
        } catch (Exception ignored) { abandon(id); sessionId = -1; automaticInstall = false; setStatus("error", GENERIC_ERROR, null); }
    }

    boolean ownsSession(int id) { return !destroyed && id >= 0 && id == sessionId; }
    @SuppressWarnings("deprecation")
    void onInstallResult(Intent result) {
        int value = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (value == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = Build.VERSION.SDK_INT >= 33 ? result.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class) : result.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm == null || !automaticInstall || !listener.canContinue(generation, nonce)) {
                abandon(sessionId); sessionId = -1; automaticInstall = false;
                setStatus("ready", "Güncelleme hazır. Kurmak için yeniden onay ver.", 100); return;
            }
            try { confirmationLaunched = true; activity.startActivity(confirm); }
            catch (RuntimeException ignored) { confirmationLaunched = false; abandon(sessionId); sessionId = -1; setStatus("error", GENERIC_ERROR, null); }
            return;
        }
        sessionId = -1; automaticInstall = false; confirmationLaunched = false;
        if (value == PackageInstaller.STATUS_SUCCESS) { discard(prepared); setStatus("current", "ADSE güncellendi.", null); }
        else setStatus("ready", "Kurulum tamamlanmadı. Hazır güncellemeyi yeniden deneyebilirsin.", 100);
    }

    public void onPause() { if (!permissionPending) automaticInstall = false; }
    public void onResume() {
        if (!permissionPending) return;
        permissionPending = false;
        if (SystemClock.elapsedRealtime() - permissionStarted > 300000 || !listener.canContinue(generation, nonce)) automaticInstall = false;
        if (automaticInstall && activity.getPackageManager().canRequestPackageInstalls()) continueInstall();
        else { automaticInstall = false; setStatus("permission-required", "Kurmak için ADSE yükleme iznini verip yeniden onayla.", null); }
    }
    public void contextLost() {
        automaticInstall = false; permissionPending = false;
        if (sessionId >= 0 && !confirmationLaunched) { abandon(sessionId); sessionId = -1; }
    }
    public void destroy() {
        destroyed = true; contextLost(); cancelWork(); worker.shutdownNow(); UpdateInstallReceiver.detach(this);
        discard(prepared); discard(partial);
    }
    private void cancelWork() {
        operation++;
        if (task != null) task.cancel(true);
        HttpsURLConnection current = connection; if (current != null) current.disconnect();
        busy = false;
        if (sessionId >= 0 && !confirmationLaunched) abandon(sessionId);
        sessionId = -1;
    }
    private void abandon(int id) {
        if (id < 0) return;
        try { activity.getPackageManager().getPackageInstaller().abandonSession(id); }
        catch (RuntimeException ignored) { /* Completed or already abandoned. */ }
    }
    private void checkActive(long expected, long deadline) throws IOException {
        if (destroyed || expected != operation || Thread.currentThread().isInterrupted() || SystemClock.elapsedRealtime() > deadline) throw new IOException();
    }
    private void post(long expected, Runnable action) { main.post(() -> { if (!destroyed && operation == expected) action.run(); }); }
    private void setStatus(String value, String text, Integer percent) { status = value; message = text; progress = percent; emit(generation); }
    private void emit(int pageGeneration) {
        try {
            JSONObject detail = new JSONObject().put("status", status).put("message", message);
            if (progress != null) detail.put("progress", progress);
            if (latest != null) detail.put("latestVersion", latest.version).put("versionCode", latest.code);
            listener.status(detail, pageGeneration);
        } catch (JSONException ignored) { /* Fixed primitive payload. */ }
    }
    private static long integer(JSONObject object, String key) throws JSONException, IOException {
        Object value = object.get(key);
        if (!(value instanceof Number)) throw new IOException();
        double number = ((Number) value).doubleValue(); long integer = ((Number) value).longValue();
        if (!Double.isFinite(number) || number != integer) throw new IOException();
        return integer;
    }
    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) text.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
        return text.toString();
    }
    private static void discard(File file) { if (file.exists() && !file.delete()) { /* Private stale cache is retried on the next creation. */ } }
}
