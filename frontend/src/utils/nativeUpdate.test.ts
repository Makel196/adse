import assert from "node:assert/strict";
import { describe, it } from "node:test";
import publishedAndroid from "../../android-release.json";
import { getNativeUpdate, parseNativeAndroidRelease, supportsNativePackageUpdates, type AndroidReleaseInfo } from "./nativeUpdate";

describe("Android host updates", () => {
  it("does not offer an APK to a browser or a similarly named user agent", () => {
    for (const userAgent of ["Mozilla/5.0 Android Chrome/130", "ADSEAndroidish/2.0", ""]) {
      assert.deepEqual(getNativeUpdate(userAgent), {
        isNative: false,
        installedRuntime: null,
        hasUpdate: false,
        latestVersion: publishedAndroid.version,
      });
    }
  });

  it("uses the published APK metadata when offline or when the server has no native metadata", () => {
    for (const remote of [undefined, null]) {
      assert.deepEqual(getNativeUpdate("Mozilla/5.0 ADSEAndroid/2.0", remote), {
        isNative: true,
        installedRuntime: "2.0",
        hasUpdate: true,
        latestVersion: publishedAndroid.version,
      });
    }
  });

  it("keeps the current or a newer Android host instead of suggesting a downgrade", () => {
    for (const runtime of [publishedAndroid.runtimeVersion, `${publishedAndroid.runtimeVersion}.0`, "3.0"]) {
      const result = getNativeUpdate(`Mozilla/5.0 ADSEAndroid/${runtime}`);
      assert.equal(result.installedRuntime, runtime);
      assert.equal(result.hasUpdate, false);
    }
  });

  it("compares numeric runtime components and accepts a newer published descriptor", () => {
    const futureMajor = Number(publishedAndroid.runtimeVersion.split(".")[0]) + 1;
    const remote = { runtimeVersion: `${futureMajor}.10`, version: `${futureMajor}.10.0`, versionCode: publishedAndroid.versionCode + 1 };
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.9`, remote).hasUpdate, true);
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.10.0`, remote).hasUpdate, false);
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.11`, remote).hasUpdate, false);
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.9`, remote).latestVersion, remote.version);
    const patch = { runtimeVersion: `${futureMajor}.10.1`, version: `${futureMajor}.10.1`, versionCode: remote.versionCode + 1 };
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.10`, patch).hasUpdate, true);
    assert.equal(getNativeUpdate(`ADSEAndroid/${futureMajor}.10.1`, patch).hasUpdate, false);
  });

  it("does not let an older server descriptor hide a known APK update", () => {
    const remote = { runtimeVersion: "2.0", version: "2.0.0", versionCode: 3 };
    const result = getNativeUpdate("ADSEAndroid/2.0", remote);
    assert.equal(result.hasUpdate, true);
    assert.equal(result.latestVersion, publishedAndroid.version);
    assert.equal(getNativeUpdate("ADSEAndroid/2.1", remote).hasUpdate, true);
    assert.equal(getNativeUpdate("ADSEAndroid/2.3", remote).hasUpdate, true);
    assert.equal(getNativeUpdate(`ADSEAndroid/${publishedAndroid.runtimeVersion}`, remote).hasUpdate, false);
  });

  it("offers the published APK when the native marker has an unknown runtime", () => {
    for (const userAgent of ["ADSEAndroid", "ADSEAndroid/", "ADSEAndroid/unknown", "ADSEAndroid/2..1", "ADSEAndroid/2.1-beta"]) {
      const result = getNativeUpdate(userAgent);
      assert.equal(result.isNative, true);
      assert.equal(result.installedRuntime, null);
      assert.equal(result.hasUpdate, true);
    }
  });

  it("ignores malformed remote descriptors and retains the known published release", () => {
    for (const remote of [
      {},
      { runtimeVersion: "2.2", version: "2.2.0" },
      { runtimeVersion: "2.2-beta", version: "2.2.0", versionCode: 5 },
      { runtimeVersion: "9007199254740992.0", version: "2.2.0", versionCode: 5 },
      { runtimeVersion: "2.2", version: "latest", versionCode: 5 },
      { runtimeVersion: "2.2", version: "2.2.0", versionCode: -1 },
      { runtimeVersion: "2.2", version: "2.2.0", versionCode: 4.5 },
    ]) {
      const result = getNativeUpdate(`ADSEAndroid/${publishedAndroid.runtimeVersion}`, remote as AndroidReleaseInfo);
      assert.equal(result.hasUpdate, false);
      assert.equal(result.latestVersion, publishedAndroid.version);
    }
  });

  it("offers the internal installer only on numeric direct runtimes 2.6 or newer", () => {
    for (const userAgent of ["ADSEAndroid/2.6", "Android ADSEAndroid/2.6.0", "ADSEAndroid/2.10", "ADSEAndroid/3.0"]) {
      assert.equal(supportsNativePackageUpdates(userAgent), true);
    }
    for (const userAgent of ["Browser", "ADSEAndroid/2.5", "ADSEAndroid/2.5 ADSEDistribution/Play", "ADSEAndroid/2.6 ADSEDistribution/Play", "ADSEAndroid/2.6-beta", "ADSEAndroidish/2.6"]) {
      assert.equal(supportsNativePackageUpdates(userAgent), false);
    }
    assert.equal(getNativeUpdate("ADSEAndroid/2.5 ADSEDistribution/Play", { runtimeVersion: "3.0", version: "3.0.0", versionCode: 20 }).hasUpdate, false);
  });

  it("retains only complete valid APK integrity metadata while keeping legacy version information", () => {
    const legacy = { runtimeVersion: "2.6", version: "2.6.0", versionCode: 7 };
    const full = { ...legacy, sha256: "a".repeat(64), size: 1024, url: "https://github.com/Makel196/adse/releases/download/v2.6.0/ADSE.apk" };
    assert.deepEqual(parseNativeAndroidRelease(legacy), legacy);
    assert.deepEqual(parseNativeAndroidRelease(full), full);
    for (const altered of [
      { ...full, sha256: "A".repeat(64) }, { ...full, size: 80 * 1024 * 1024 + 1 },
      { ...full, size: 0 }, { ...full, size: 1.5 }, { ...full, url: "https://evil.example/ADSE.apk" },
      { ...full, url: "https://github.com/Makel196/adse/releases/latest/download/ADSE.apk" },
      { ...full, url: "https://github.com/Makel196/adse/releases/download/v2.7.0/ADSE.apk" },
      { ...legacy, sha256: full.sha256 },
    ]) assert.deepEqual(parseNativeAndroidRelease(altered), legacy);
  });
});
