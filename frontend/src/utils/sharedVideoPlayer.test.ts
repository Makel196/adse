import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseWatchSource } from "./watchTogether";

const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/SharedVideoPlayer/SharedVideoPlayer.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-dom"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
})).outputFiles[0].text;

function render(url: string, userAgent = "Android ADSEAndroid/2.7") {
  const module = { exports: {} as { SharedVideoPlayer: React.ComponentType<any> } };
  vm.runInNewContext(bundle, { module, exports: module.exports, require: createRequire(import.meta.url),
    window: { location: { origin: "https://makel196.github.io" } }, navigator: { userAgent }, URL, URLSearchParams,
  });
  return renderToStaticMarkup(React.createElement(module.exports.SharedVideoPlayer, {
    source: parseWatchSource(url), scopeKey: "private-room+owner", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    connected: true, onReady() {}, onPlayback() {}, onError() {}, onAutoplayBlocked() {},
  }));
}

describe("shared player source isolation and full screen", () => {
  it("keeps official YouTube embeds inside the shared player with full-screen permission", () => {
    const html = render("https://youtu.be/M7lc1UVf-VE");
    assert.match(html, /<iframe[^>]+youtube\.com\/embed\/M7lc1UVf-VE/);
    assert.match(html, /allow="[^"]*fullscreen/);
    assert.match(html, /allowfullscreen=""/i);
    assert.match(html, /[?&](?:amp;)?fs=1(?:&|"|$)/);
    assert.ok(!html.includes("Film penceresi · Deneysel"));
  });
  it("keeps direct videos inline until users choose native full screen", () => {
    const html = render("https://media.example.invalid/movie.mp4?signature=a%2Fb");
    assert.match(html, /<video[^>]+src="https:\/\/media\.example\.invalid\/movie\.mp4\?signature=a%2Fb"/);
    assert.match(html, /playsinline=""/i);
    assert.match(html, /controls=""/);
    assert.ok(!html.includes("nofullscreen"));
    assert.ok(!html.includes("<iframe"));
  });
  it("renders site pages only as an explicit native-open choice, never as an ADSE iframe or video URL", () => {
    const url = "https://www.hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/";
    const html = render(url);
    assert.ok(html.includes("Bu telefonda film penceresini aç"));
    assert.ok(html.includes("Tam ekran"));
    assert.ok(!html.includes("<iframe"));
    assert.ok(!html.includes("<video"));
    assert.ok(!html.includes("adse://site-watch"));
    const old = render(url, "Android ADSEAndroid/2.3");
    const browser = render(url, "Android Chrome/140");
    for (const fallback of [old, browser]) {
      assert.ok(fallback.includes("Tarayıcıda ve eski kurulumlarda film sitesi eşitlenmez"));
      assert.ok(!fallback.includes("Bu telefonda film penceresini aç"));
    }
  });
});
