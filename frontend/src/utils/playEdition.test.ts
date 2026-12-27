import assert from "node:assert/strict";
import test from "node:test";
import { isPlayEdition } from "../services/nativePlayerRuntime";
import { hasDailySteps, hasSingleSource, hasStepReader, requestDailySteps, typesSteps } from "../services/stepReader";
import { supportsInlineNativeSiteWatch, supportsNativeSiteCast, supportsNativeSiteWatch, supportsPublicVideoPages } from "../services/nativeSiteWatchService";
import { parseShareableSource } from "./watchTogether";

const direct = "Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile ADSEAndroid/2.19.0";
const play = `${direct} ADSEDistribution/Play`;

test("only the direct Android edition offers the website viewer", () => {
  assert.equal(isPlayEdition(direct), false);
  assert.equal(isPlayEdition(play), true);
  for (const supported of [supportsNativeSiteWatch, supportsInlineNativeSiteWatch, supportsNativeSiteCast, supportsPublicVideoPages]) {
    assert.equal(supported(direct), true);
    assert.equal(supported(play), false);
  }
});

test("only the direct Android edition reads steps", async t => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => before ? Object.defineProperty(globalThis, "navigator", before) : Reflect.deleteProperty(globalThis, "navigator"));
  for (const [userAgent, reads] of [[direct, true], [play, false]] as const) {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent } });
    for (const supported of [hasStepReader, hasDailySteps, hasSingleSource]) assert.equal(supported(), reads);
    assert.equal(typesSteps(), !reads);
  }
  assert.deepEqual(await requestDailySteps(new AbortController().signal), { status: "update" });
});

test("the Play edition shares YouTube and direct videos but not web pages", () => {
  assert.equal(parseShareableSource("https://youtu.be/dQw4w9WgXcQ", true).kind, "youtube");
  for (const file of ["film.mp4", "film.webm", "canli.m3u8?x=1"])
    assert.equal(parseShareableSource(`https://cdn.example.com/${file}`, true).kind, "video");
  assert.throws(() => parseShareableSource("https://example.com/film/izle", true), /web sayfası/);
  assert.equal(parseShareableSource("https://example.com/film/izle", false).kind, "site");
});
