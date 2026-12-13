import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildSync } from "esbuild";
import type { DisplayMirrorTarget } from "../services/displayService";

const source = buildSync({
  entryPoints: [fileURLToPath(new URL("../services/displayService.ts", import.meta.url))],
  bundle: true, write: false, format: "cjs", platform: "browser",
}).outputFiles[0].text;

function harness(options: { window?: boolean; document?: boolean; throws?: boolean } = {}) {
  const urls: string[] = [];
  const document = { visibilityState: "visible", documentElement: { dataset: { introToken: "a".repeat(32) } } };
  const window = {
    navigator: { userAgent: "Mozilla/5.0 ADSEAndroid/2.10" },
    location: { set href(value: string) {
      if (options.throws) throw new Error("Navigation unavailable");
      urls.push(value);
    } },
  };
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports,
    ...(options.window === false ? {} : { window }),
    ...(options.document === false ? {} : { document }),
  });
  return { urls, document, window, service: module.exports as typeof import("../services/displayService") };
}

describe("local display mirror bridge", () => {
  it("recognizes only complete supported Android runtime versions", () => {
    const h = harness();
    for (const runtime of [
      "Chrome/140.0", "ADSEAndroid/2.9", "ADSEAndroid/2.1.0", "ADSEAndroid/2.10-beta", "ADSEAndroid/2.10x",
      "ADSEAndroid/2.10.", "ADSEAndroid/9007199254740992.10", "NotADSEAndroid/2.10",
    ]) {
      h.window.navigator.userAgent = runtime;
      assert.equal(h.service.supportsDisplayMirrorBridge(), false, runtime);
      assert.equal(h.service.openDisplayMirror("google-home"), false, runtime);
    }
    for (const runtime of ["ADSEAndroid/2.10", "ADSEAndroid/2.10.0", "ADSEAndroid/2.11", "ADSEAndroid/3.0 (Android)"]) {
      h.window.navigator.userAgent = runtime;
      assert.equal(h.service.supportsDisplayMirrorBridge(), true, runtime);
    }
    assert.deepEqual(h.urls, []);
  });

  it("dispatches the two exact commands synchronously using the current native nonce", () => {
    const h = harness();
    assert.equal(h.service.openDisplayMirror("google-home"), true);
    assert.equal(h.urls[0], `adse://display?action=google-home&token=${"a".repeat(32)}`);
    h.document.documentElement.dataset.introToken = "b".repeat(32);
    assert.equal(h.service.openDisplayMirror("cast-settings"), true);
    assert.equal(h.urls[1], `adse://display?action=cast-settings&token=${"b".repeat(32)}`);
    for (const value of h.urls) {
      const url = new URL(value);
      assert.deepEqual([...url.searchParams.keys()], ["action", "token"]);
      assert.equal(url.hostname, "display");
      assert.equal(url.pathname, "");
    }
  });

  it("rejects missing or malformed readiness tokens and background documents", () => {
    const h = harness();
    for (const token of ["", "A".repeat(32), "a".repeat(31), "a".repeat(33), `${"a".repeat(32)}&url=https://example.com`, "g".repeat(32)]) {
      h.document.documentElement.dataset.introToken = token;
      assert.equal(h.service.openDisplayMirror("google-home"), false);
    }
    h.document.documentElement.dataset.introToken = "a".repeat(32);
    for (const visibility of ["hidden", "prerender", ""]) {
      h.document.visibilityState = visibility;
      assert.equal(h.service.openDisplayMirror("cast-settings"), false);
    }
    assert.deepEqual(h.urls, []);
    assert.equal(harness({ window: false }).service.openDisplayMirror("google-home"), false);
    assert.equal(harness({ document: false }).service.openDisplayMirror("google-home"), false);
  });

  it("accepts no arbitrary destinations or extra command arguments", () => {
    const h = harness();
    for (const target of ["https://example.com", "cast-settings&url=https://example.com", "google-home&session=other", "settings", "", null])
      assert.equal(h.service.openDisplayMirror(target as DisplayMirrorTarget), false);
    assert.deepEqual(h.urls, []);
    assert.equal(h.service.GOOGLE_HOME_PLAY_URL, "https://play.google.com/store/apps/details?id=com.google.android.apps.chromecast.app");
    assert.equal(h.service.GOOGLE_HOME_MIRROR_HELP_URL, "https://support.google.com/chromecast/answer/6059461");
  });

  it("returns false on a blocked dispatch without opening any fallback or claiming connection", () => {
    const h = harness({ throws: true });
    assert.equal(h.service.openDisplayMirror("google-home"), false);
    assert.deepEqual(h.urls, []);
  });
});
