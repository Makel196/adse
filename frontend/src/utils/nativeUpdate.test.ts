import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getNativeUpdate, type AndroidReleaseInfo } from "./nativeUpdate";

describe("Android host updates", () => {
  it("does not offer an APK to a browser or a similarly named user agent", () => {
    for (const userAgent of ["Mozilla/5.0 Android Chrome/130", "ADSEAndroidish/2.0", ""]) {
      assert.deepEqual(getNativeUpdate(userAgent), {
        isNative: false,
        installedRuntime: null,
        hasUpdate: false,
        latestVersion: "2.5.0",
      });
    }
  });

  it("uses the published APK metadata when offline or when the server has no native metadata", () => {
    for (const remote of [undefined, null]) {
      assert.deepEqual(getNativeUpdate("Mozilla/5.0 ADSEAndroid/2.0", remote), {
        isNative: true,
        installedRuntime: "2.0",
        hasUpdate: true,
        latestVersion: "2.5.0",
      });
    }
  });

  it("keeps the current or a newer Android host instead of suggesting a downgrade", () => {
    for (const runtime of ["2.5", "2.5.0", "2.6", "3.0"]) {
      const result = getNativeUpdate(`Mozilla/5.0 ADSEAndroid/${runtime}`);
      assert.equal(result.installedRuntime, runtime);
      assert.equal(result.hasUpdate, false);
    }
  });

  it("compares numeric runtime components and accepts a newer published descriptor", () => {
    const remote = { runtimeVersion: "2.10", version: "2.10.0", versionCode: 5 };
    assert.equal(getNativeUpdate("ADSEAndroid/2.9", remote).hasUpdate, true);
    assert.equal(getNativeUpdate("ADSEAndroid/2.10.0", remote).hasUpdate, false);
    assert.equal(getNativeUpdate("ADSEAndroid/2.11", remote).hasUpdate, false);
    assert.equal(getNativeUpdate("ADSEAndroid/2.9", remote).latestVersion, "2.10.0");
  });

  it("does not let an older server descriptor hide a known APK update", () => {
    const remote = { runtimeVersion: "2.0", version: "2.0.0", versionCode: 3 };
    const result = getNativeUpdate("ADSEAndroid/2.0", remote);
    assert.equal(result.hasUpdate, true);
    assert.equal(result.latestVersion, "2.5.0");
    assert.equal(getNativeUpdate("ADSEAndroid/2.1", remote).hasUpdate, true);
    assert.equal(getNativeUpdate("ADSEAndroid/2.3", remote).hasUpdate, true);
    assert.equal(getNativeUpdate("ADSEAndroid/2.5", remote).hasUpdate, false);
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
      const result = getNativeUpdate("ADSEAndroid/2.5", remote as AndroidReleaseInfo);
      assert.equal(result.hasUpdate, false);
      assert.equal(result.latestVersion, "2.5.0");
    }
  });
});
