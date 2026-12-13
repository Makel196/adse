import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadYouTubeApi, youtubeEmbedUrl, youtubePlayerErrorMessage, type YouTubeApi } from "../services/youtubePlayer";

const API_URL = "https://www.youtube.com/iframe_api";
const api = { Player: class {} } as unknown as YouTubeApi;

async function withFakePage(run: (page: {
  host: { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void };
  scripts: Script[];
}) => Promise<void>) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const scripts: Script[] = [];
  const host: { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void } = {};
  const document = {
    querySelector: () => scripts.find(script => script.src === API_URL) ?? null,
    createElement: () => new Script(scripts),
    head: { appendChild: (script: Script) => { scripts.push(script); return script; } },
  };
  Object.defineProperty(globalThis, "window", { value: host, configurable: true });
  Object.defineProperty(globalThis, "document", { value: document, configurable: true });
  try { await run({ host, scripts }); }
  finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
}

class Script extends EventTarget {
  src = "";
  async = false;
  id = "";
  constructor(private scripts: Script[]) { super(); }
  remove() { const index = this.scripts.indexOf(this); if (index >= 0) this.scripts.splice(index, 1); }
}

describe("official YouTube player integration", () => {
  it("builds identified inline embeds and rejects unsafe identifiers and origins", () => {
    const url = new URL(youtubeEmbedUrl("M7lc1UVf-VE", "https://makel196.github.io/adse/"));
    assert.equal(url.origin, "https://www.youtube.com");
    assert.equal(url.pathname, "/embed/M7lc1UVf-VE");
    assert.equal(url.searchParams.get("origin"), "https://makel196.github.io");
    assert.equal(url.searchParams.get("enablejsapi"), "1");
    assert.equal(url.searchParams.get("playsinline"), "1");
    assert.equal(url.searchParams.get("fs"), "1");
    assert.equal(url.searchParams.get("autoplay"), "0");
    assert.equal(url.searchParams.get("controls"), "1");
    assert.equal(url.searchParams.get("disablekb"), "0");
    assert.equal(new URL(youtubeEmbedUrl("M7lc1UVf-VE", "http://127.0.0.1:3337")).searchParams.get("origin"), "http://127.0.0.1:3337");
    for (const id of ["", "too-short", "../bad-path", 'M7lc1UVf-"E']) assert.throws(() => youtubeEmbedUrl(id, "https://example.com"));
    for (const origin of ["file:///app", "javascript:alert(1)", "http://example.com", "https://user:secret@example.com"]) assert.throws(() => youtubeEmbedUrl("M7lc1UVf-VE", origin));
  });

  it("hides viewer transport and keyboard controls while keeping the official fullscreen permission", () => {
    const url = new URL(youtubeEmbedUrl("M7lc1UVf-VE", "https://makel196.github.io", false));
    assert.equal(url.searchParams.get("controls"), "0");
    assert.equal(url.searchParams.get("disablekb"), "1");
    assert.equal(url.searchParams.get("enablejsapi"), "1");
    assert.equal(url.searchParams.get("fs"), "1");
    assert.equal(url.searchParams.get("autoplay"), "0");
  });

  it("retries a blank iframe in the official privacy-enhanced player with the same source, role and origin", () => {
    for (const host of [true, false]) {
      const base = new URL(youtubeEmbedUrl("M7lc1UVf-VE", "https://makel196.github.io", host));
      const retry = new URL(youtubeEmbedUrl("M7lc1UVf-VE", "https://makel196.github.io", host, true));
      assert.equal(retry.origin, "https://www.youtube-nocookie.com");
      assert.equal(retry.pathname, base.pathname);
      assert.equal(retry.search, base.search);
    }
  });
  it("distinguishes embedding restrictions, missing videos and missing client identity", () => {
    assert.match(youtubePlayerErrorMessage(100), /bulunamadı|özel/);
    assert.match(youtubePlayerErrorMessage(101), /uygulama içinde izlenemiyor/);
    assert.equal(youtubePlayerErrorMessage(101), youtubePlayerErrorMessage(150));
    assert.match(youtubePlayerErrorMessage(153), /doğrulayamadı/);
  });

  it("deduplicates concurrent lazy requests and keeps an existing ready callback", async () => {
    await withFakePage(async ({ host, scripts }) => {
      let previousCalls = 0;
      const previous = () => previousCalls++;
      host.onYouTubeIframeAPIReady = previous;
      const first = loadYouTubeApi();
      const second = loadYouTubeApi();
      assert.equal(first, second);
      assert.equal(scripts.length, 1);
      assert.equal(scripts[0].src, API_URL);
      host.YT = api;
      host.onYouTubeIframeAPIReady!();
      assert.equal(await first, api);
      assert.equal(previousCalls, 1);
      assert.equal(host.onYouTubeIframeAPIReady, previous);
    });
  });

  it("removes a failed owned script and permits a clean retry", async () => {
    await withFakePage(async ({ host, scripts }) => {
      const failed = loadYouTubeApi();
      scripts[0].dispatchEvent(new Event("error"));
      await assert.rejects(failed, /YouTube yüklenemedi/);
      assert.equal(scripts.length, 0);
      const retry = loadYouTubeApi();
      assert.equal(scripts.length, 1);
      host.YT = api;
      host.onYouTubeIframeAPIReady!();
      assert.equal(await retry, api);
    });
  });

  it("times out unavailable API loading rather than leaving a permanent spinner", async () => {
    await withFakePage(async ({ scripts }) => {
      await assert.rejects(loadYouTubeApi({ timeoutMs: 5 }), /YouTube yüklenemedi/);
      assert.equal(scripts.length, 0);
    });
  });

  it("reuses a preloaded official API without injecting another script", async () => {
    await withFakePage(async ({ host, scripts }) => {
      host.YT = api;
      assert.equal(await loadYouTubeApi(), api);
      assert.equal(scripts.length, 0);
    });
  });
});
