import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { createBuildOptions, readLegal, readPublicCloudConfig, renderLegalPage, validateAndroidRelease } from "./build.mjs";

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "adse-build-check-"));
const envFile = path.join(scratch, "public.env");
const missingFile = path.join(scratch, "missing.env");
const publicKey = `sb_publishable_${"p".repeat(40)}`;
const validEnv = {
  ADSE_SUPABASE_URL: "https://example.supabase.co",
  ADSE_SUPABASE_PUBLISHABLE_KEY: publicKey,
};
after(() => {
  if (fs.existsSync(envFile)) fs.unlinkSync(envFile);
  fs.rmdirSync(scratch);
});

test("published Android metadata matches the native runtime and APK build defaults", () => {
  const release = JSON.parse(fs.readFileSync(new URL("../android-release.json", import.meta.url), "utf8"));
  const activity = fs.readFileSync(new URL("../../android-app/app/src/main/java/app/adse/couple/MainActivity.java", import.meta.url), "utf8");
  const androidBuild = fs.readFileSync(new URL("../../scripts/Build-Android.ps1", import.meta.url), "utf8");
  assert.equal(release.runtimeVersion, activity.match(/ADSEAndroid\/(\d+(?:\.\d+)*)/)?.[1]);
  assert.equal(release.version, androidBuild.match(/\$VersionName\s*=\s*'([^']+)'/)?.[1]);
  assert.equal(release.versionCode, Number(androidBuild.match(/\$VersionCode\s*=\s*(\d+)/)?.[1]));
  assert.ok(release.version === release.runtimeVersion || release.version.startsWith(`${release.runtimeVersion}.`));
  assert.deepEqual(validateAndroidRelease(release), release);
});

test("public account pages show the configured contact and leave no placeholder", () => {
  const cloud = { url: validEnv.ADSE_SUPABASE_URL, publishableKey: publicKey };
  assert.equal(typeof readLegal().contactEmail, "string");
  for (const name of ["gizlilik.html", "sartlar.html", "hesap-sil.html"]) {
    const source = fs.readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");
    const page = renderLegalPage(source, cloud, { operator: "<b>Ad</b>", contactEmail: "destek@example.com" });
    assert.ok(page.includes("mailto:destek@example.com") && !page.includes("<b>Ad</b>"));
    for (const text of [page, renderLegalPage(source, cloud, { operator: "", contactEmail: "" })])
      assert.doesNotMatch(text, /ADSE_(?:CONTACT|OPERATOR|LOST_KEY|SUPABASE)/);
  }
  fs.writeFileSync(envFile, JSON.stringify({ operator: "A", contactEmail: '"><script>@x.y' }));
  assert.throws(() => readLegal(envFile), /legal\.json/);
  fs.unlinkSync(envFile);
});

test("installer releases require a bounded hash, size and immutable matching APK URL", () => {
  const release = { runtimeVersion: "2.6", version: "2.6.0", versionCode: 7, sha256: "a".repeat(64), size: 3000000, url: "https://github.com/Makel196/adse/releases/download/v2.6.0/ADSE.apk" };
  assert.deepEqual(validateAndroidRelease(release), release);
  assert.deepEqual(validateAndroidRelease({ runtimeVersion: "2.5", version: "2.5.0", versionCode: 6 }), { runtimeVersion: "2.5", version: "2.5.0", versionCode: 6 });
  for (const invalid of [
    { ...release, sha256: undefined }, { ...release, sha256: "a".repeat(63) }, { ...release, sha256: "A".repeat(64) },
    { ...release, size: 0 }, { ...release, size: 80 * 1024 * 1024 + 1 }, { ...release, versionCode: 0 },
    { ...release, url: "https://github.com/Makel196/adse/releases/latest/download/ADSE.apk" },
    { ...release, url: "https://github.com/Makel196/adse/releases/download/v2.5.0/ADSE.apk" },
    { ...release, url: release.url.replace("github.com", "github.com.evil.example") },
    { ...release, url: release.url.replace("https:", "http:") },
    { ...release, credentials: "must-never-enter-the-web-manifest" },
  ]) assert.throws(() => validateAndroidRelease(invalid), /Android/);
});

test("patch-level native runtimes can match the APK version without accepting a different patch", () => {
  const patch = { runtimeVersion: "2.12.1", version: "2.12.1", versionCode: 14, sha256: "a".repeat(64), size: 3000000, url: "https://github.com/Makel196/adse/releases/download/v2.12.1/ADSE.apk" };
  assert.deepEqual(validateAndroidRelease(patch), patch);
  for (const runtimeVersion of ["2.12.2", "2.120", "2.12.10"]) assert.throws(() => validateAndroidRelease({ ...patch, runtimeVersion }), /Android/);
});

test("empty local preview configuration is allowed but online release requires both values", () => {
  assert.deepEqual(readPublicCloudConfig({ env: {}, envFile: missingFile }), {
    url: "",
    publishableKey: "",
  });
  assert.throws(
    () =>
      readPublicCloudConfig({
        env: { ADSE_REQUIRE_CLOUD: "true" },
        envFile: missingFile,
      }),
    /birlikte/,
  );
  assert.throws(
    () =>
      readPublicCloudConfig({
        env: { ADSE_SUPABASE_URL: validEnv.ADSE_SUPABASE_URL },
        envFile: missingFile,
      }),
    /birlikte/,
  );
});

test("only HTTPS origins and publishable keys may enter a release", () => {
  for (const url of [
    "http://example.supabase.co",
    "https://user:pass@example.supabase.co",
    "https://example.supabase.co/path",
    "https://example.supabase.co/?key=x",
    "bad",
  ]) {
    assert.throws(() =>
      readPublicCloudConfig({
        env: { ...validEnv, ADSE_SUPABASE_URL: url },
        envFile: missingFile,
      }),
    );
  }
  for (const key of [
    "sb_secret_" + "x".repeat(40),
    "service_role",
    "eyJhbGciOiJIUzI1NiJ9.example.signature",
    "sb_publishable_short",
  ]) {
    assert.throws(
      () =>
        readPublicCloudConfig({
          env: { ...validEnv, ADSE_SUPABASE_PUBLISHABLE_KEY: key },
          envFile: missingFile,
        }),
      /sb_publishable_/,
    );
  }
  assert.deepEqual(
    readPublicCloudConfig({
      env: { ...validEnv, ADSE_SUPABASE_URL: validEnv.ADSE_SUPABASE_URL + "/" },
      envFile: missingFile,
    }),
    { url: validEnv.ADSE_SUPABASE_URL, publishableKey: publicKey },
  );
});

test("local env parsing is allowlisted and explicit environment values win", () => {
  fs.writeFileSync(
    envFile,
    `# local values\nADSE_SUPABASE_URL='https://local.supabase.co' # comment\nexport ADSE_SUPABASE_PUBLISHABLE_KEY="${publicKey}"\nOTHER_PRIVATE_VALUE=do-not-copy\n`,
    "utf8",
  );
  assert.deepEqual(readPublicCloudConfig({ env: {}, envFile }), {
    url: "https://local.supabase.co",
    publishableKey: publicKey,
  });
  assert.deepEqual(readPublicCloudConfig({ env: validEnv, envFile }), {
    url: validEnv.ADSE_SUPABASE_URL,
    publishableKey: publicKey,
  });
  assert.throws(
    () =>
      readPublicCloudConfig({
        env: {
          ADSE_SUPABASE_URL: "",
          ADSE_SUPABASE_PUBLISHABLE_KEY: publicKey,
        },
        envFile,
      }),
    /birlikte/,
  );
  fs.writeFileSync(
    envFile,
    'ADSE_SUPABASE_URL="https://broken.supabase.co\n',
    "utf8",
  );
  assert.throws(() => readPublicCloudConfig({ env: {}, envFile }), /okunamadı/);
});

test("production paths work under a repository subpath and only public defines are exposed", () => {
  const options = createBuildOptions(true, {
    version: "test",
    buildId: "test",
  });
  assert.equal(options.sourcemap, false);
  assert.equal(options.define.__ADSE_APP_VERSION__, JSON.stringify("test"));
  assert.equal(
    typeof JSON.parse(options.define.__ADSE_SUPABASE_URL__),
    "string",
  );
  assert.equal(
    typeof JSON.parse(options.define.__ADSE_SUPABASE_PUBLISHABLE_KEY__),
    "string",
  );
  assert.deepEqual(
    Object.keys(options.define).sort(),
    [
      "process.env.NODE_ENV",
      "__ADSE_APP_VERSION__",
      "__ADSE_BUILD_ID__",
      "__ADSE_SUPABASE_URL__",
      "__ADSE_SUPABASE_PUBLISHABLE_KEY__",
    ].sort(),
  );
});
