import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANDROID_APP_PACKAGE,
  APK_DOWNLOAD_URL,
  INSTALL_PAGE_URL,
  buildAndroidOpenLink,
  buildAndroidSchemeLink,
} from "./installLinks";

describe("Android install and open links", () => {
  it("pins the intended app and a public APK-only fallback", () => {
    const link = buildAndroidOpenLink();
    assert.equal(
      link,
      `intent://open#Intent;scheme=adse;package=${ANDROID_APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(APK_DOWNLOAD_URL)};end`,
    );
    assert.equal(buildAndroidSchemeLink(), "adse://open");
    assert.equal(INSTALL_PAGE_URL, "https://makel196.github.io/adse/kur.html");
    assert.equal(new URL(APK_DOWNLOAD_URL).protocol, "https:");
  });

  it("passes an invitation only to the app, never to the download provider", () => {
    const token = "AB".repeat(32);
    const link = buildAndroidOpenLink(token);
    assert.ok(link.startsWith(`intent://join?invite=${token.toLowerCase()}#Intent;`));
    assert.equal(buildAndroidSchemeLink(token), `adse://join?invite=${token.toLowerCase()}`);
    const fallback = link.match(/;S\.browser_fallback_url=([^;]+);end$/)?.[1];
    assert.equal(decodeURIComponent(fallback!), APK_DOWNLOAD_URL);
    assert.ok(!decodeURIComponent(fallback!).includes(token.toLowerCase()));
    assert.equal(new URL(decodeURIComponent(fallback!)).hash, "");
  });

  it("rejects malformed capabilities and intent parameter injection", () => {
    for (const token of ["", "a".repeat(63), "g".repeat(64), "adse://open", `${"a".repeat(64)};package=other`, `https://example.com/#invite=${"a".repeat(64)}`]) {
      assert.throws(() => buildAndroidOpenLink(token), /Davet/);
      assert.throws(() => buildAndroidSchemeLink(token), /Davet/);
    }
  });
});
