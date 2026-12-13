import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseWatchSource } from "./watchTogether";
import type { SharedPlayerChrome } from "../components/organisms/SharedVideoPlayer/SharedVideoPlayer.types";

const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/SharedVideoPlayer/SharedVideoPlayer.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-dom"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
})).outputFiles[0].text;

function render(url: string, userAgent = "Android ADSEAndroid/2.7", canControl = true, chrome?: SharedPlayerChrome) {
  const module = { exports: {} as { SharedVideoPlayer: React.ComponentType<any> } };
  vm.runInNewContext(bundle, { module, exports: module.exports, require: createRequire(import.meta.url),
    window: { location: { origin: "https://makel196.github.io" } }, navigator: { userAgent }, URL, URLSearchParams,
  });
  return renderToStaticMarkup(React.createElement(module.exports.SharedVideoPlayer, {
    source: parseWatchSource(url), scopeKey: "private-room+owner", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    connected: true, canControl, chrome, onReady() {}, onPlayback() {}, onError() {}, onAutoplayBlocked() {},
  }));
}

describe("shared player source isolation and full screen", () => {
  it("uses ADSE controls for direct video but keeps its YouTube chrome outside the untouched official iframe", () => {
    const chrome: SharedPlayerChrome = { playing: false, position: 0, duration: 300, volume: 60, rate: 1, quiet: false, ready: true, canSync: true, localPlaybackRequired: false,
      onTogglePlayback() {}, onSeek() {}, onVolumeChange() {}, onSync() {}, onEnableLocalPlayback() {}, onCast() {}, onRateChange() {}, onQuietChange() {} };
    const direct = render("https://media.example.invalid/movie.mp4", undefined, true, chrome);
    assert.ok(!/<video[^>]*\scontrols(?:=|\s|>)/.test(direct));
    assert.match(direct, /data-player-overlay="true"/); assert.match(direct, /aria-label="10 saniye geri"/);
    assert.match(direct, /aria-label="TV’ye ekranı yansıt"/);
    const youtube = render("https://youtu.be/M7lc1UVf-VE", undefined, true, chrome);
    assert.match(youtube, /[?&](?:amp;)?controls=1(?:&|"|$)/);
    assert.match(youtube, /allowfullscreen=""/i);
    assert.ok(youtube.indexOf("data-watch-player-chrome") > youtube.indexOf("</iframe>"));
    assert.ok(!youtube.includes("data-player-overlay"));
  });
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
  it("removes viewer transport controls but leaves a separate local fullscreen action", () => {
    const youtube = render("https://youtu.be/M7lc1UVf-VE", undefined, false);
    assert.match(youtube, /[?&](?:amp;)?controls=0(?:&|"|$)/);
    assert.match(youtube, /[?&](?:amp;)?disablekb=1(?:&|"|$)/);
    assert.match(youtube, /allowfullscreen=""/i);
    const direct = render("https://media.example.invalid/movie.mp4", undefined, false);
    assert.match(direct, /<video/);
    assert.ok(!/<video[^>]*\scontrols(?:=|\s|>)/.test(direct));
    for (const html of [youtube, direct]) {
      assert.ok(html.includes("Bu telefonda tam ekran"));
      assert.ok(html.includes("Oynatmayı odanın yöneticisi kontrol ediyor"));
    }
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
  it("reserves an ADSE player slot on Android 2.9 while retaining the legacy page flow on 2.8", () => {
    const url = "https://www.hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/";
    const inline = render(url, "Android ADSEAndroid/2.9", false);
    assert.ok(inline.includes("data-native-site-slot"));
    assert.ok(inline.includes("Filmimiz burada oynayacak"));
    assert.ok(inline.includes("Filmi bu telefonda aç"));
    assert.ok(!inline.includes("<video"));
    assert.ok(!inline.includes("<iframe"));
    const legacy = render(url, "Android ADSEAndroid/2.8", false);
    assert.ok(!legacy.includes("data-native-site-slot"));
    assert.ok(legacy.includes("Bu telefonda film penceresini aç"));
  });
});

function mountedPlayer(url: string, canControl = true, chrome?: SharedPlayerChrome) {
  const layout: Array<() => void> = [];
  const effects: Array<() => void> = [];
  const intervals = new Map<number, () => void>();
  const playback: unknown[][] = [];
  const errors: string[] = [];
  const presentations: unknown[] = [];
  const navigations: string[] = [];
  let readyCount = 0;
  const handle = { current: null as any };
  let clock = 0;
  let intervalId = 0;
  let youtubeEvents: any;
  let fullscreenRequests = 0;
  let youtubeState = 2, youtubePosition = 0, youtubeRate = 1;
  let deferYoutubePlay = false;
  const yt = {
    playVideo() { if (!deferYoutubePlay) { youtubeState = 1; youtubeEvents.onStateChange({ data: 1 }); } },
    pauseVideo() { youtubeState = 2; youtubeEvents.onStateChange({ data: 2 }); },
    seekTo(value: number) { youtubePosition = value; },
    getCurrentTime: () => youtubePosition, getDuration: () => 300, getPlayerState: () => youtubeState,
    getPlaybackRate: () => youtubeRate,
    setPlaybackRate(value: number) { youtubeRate = value; youtubeEvents.onPlaybackRateChange({ data: value }); },
    setVolume() {}, destroy() {},
  };
  const hooks = {
    ...React,
    useRef: (value: unknown) => ({ current: value }),
    useState: (value: unknown) => [typeof value === "function" ? value() : value, () => {}],
    useLayoutEffect: (effect: () => void) => layout.push(effect),
    useEffect: (effect: () => void) => effects.push(effect),
    useImperativeHandle: (ref: any, create: () => unknown) => { ref.current = create(); },
  };
  const actualRequire = createRequire(import.meta.url);
  const module = { exports: {} as any };
  const document = Object.assign(new EventTarget(), { visibilityState: "visible", fullscreenElement: null, documentElement: { dataset: { introToken: "a".repeat(32) } }, exitFullscreen: () => Promise.resolve() });
  const window = Object.assign(new EventTarget(), {
    location: { origin: "https://makel196.github.io", set href(uri: string) { navigations.push(uri); } },
    setInterval: (callback: () => void) => { intervals.set(++intervalId, callback); return intervalId; },
    clearInterval: (id: number) => intervals.delete(id),
    YT: { Player: class { constructor(_element: unknown, options: any) { youtubeEvents = options.events; return yt; } } },
  });
  vm.runInNewContext(bundle, {
    module, exports: module.exports, require: (name: string) => name === "react" ? hooks : actualRequire(name),
    window, document, navigator: { userAgent: "Android ADSEAndroid/2.9" }, performance: { now: () => clock },
    crypto: { randomUUID: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    URL, URLSearchParams, setTimeout, clearTimeout, DOMException,
  });
  const props = { source: parseWatchSource(url), canControl, chrome, connected: true, onReady() { readyCount++; }, onPresentationChange: (value: unknown) => presentations.push(value), onPlayback: (...args: unknown[]) => playback.push(args), onError: (message: string) => errors.push(message), onAutoplayBlocked() {} };
  const outer = module.exports.SharedVideoPlayer.render(props, handle);
  const tree = outer.type.render(outer.props, handle);
  const find = (node: any, predicate: (value: any) => boolean): any => {
    if (!node || typeof node !== "object") return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props?.children)) {
      const found = find(child, predicate);
      if (found) return found;
    }
    return null;
  };
  if (tree.props.ref) tree.props.ref.current = { requestFullscreen() { fullscreenRequests++; return Promise.resolve(); } };
  const slot = find(tree, node => "data-native-site-slot" in (node.props ?? {}));
  if (slot) slot.props.ref.current = { scrollIntoView() {} };
  const video = find(tree, node => node.type === "video");
  const iframe = find(tree, node => node.type === "iframe");
  let directPosition = 0, directRate = 1;
  const media = {
    paused: true, ended: false, seeking: false, readyState: 4, duration: 300, volume: 1,
    get currentTime() { return directPosition; },
    set currentTime(value: number) { directPosition = value; video.props.onSeeked(); },
    get playbackRate() { return directRate; },
    set playbackRate(value: number) { directRate = value; video.props.onRateChange(); },
    play() { this.paused = false; video.props.onPlaying(); return Promise.resolve(); },
    pause() { this.paused = true; video.props.onPause(); }, removeAttribute() {}, load() {},
  };
  if (video) video.props.ref.current = media;
  if (iframe) iframe.props.ref.current = {};
  layout.forEach(effect => effect());
  if (props.source.kind !== "site") effects.forEach(effect => effect());
  if (video) video.props.onLoadedMetadata();
  return {
    handle, media, yt, playback, errors, presentations, readyCount: () => readyCount,
    chromeElement: find(tree, node => node.props?.chrome && typeof node.props?.onMenuOpenChange === "function"),
    async readyYoutube() { await Promise.resolve(); await Promise.resolve(); youtubeEvents.onReady(); },
    settle() { for (let step = 0; step < 2; step++) { clock += 500; intervals.forEach(callback => callback()); } },
    fullscreen() { find(tree, node => node.props?.children === "Bu telefonda tam ekran").props.onClick(); },
    fullscreenRequests: () => fullscreenRequests,
    manualYoutubeRate(value: number) { yt.setPlaybackRate(value); },
    deferYoutubePlay() { deferYoutubePlay = true; },
    deliverYoutubePlay() { youtubeState = 1; youtubeEvents.onStateChange({ data: 1 }); },
    openSite() { find(tree, node => node.props?.children === "Filmi bu telefonda aç").props.onClick(); },
    nativeStatus(status: string, presentation: string, metadata = {}) {
      const session = new URL(navigations.find(uri => uri.includes("action=open"))!).searchParams.get("session");
      window.dispatchEvent(Object.assign(new Event("adse-site-watch-status"), { detail: { session, status, presentation, message: "Oynatıcı", ...metadata } }));
    },
  };
}

describe("host playback applied to standard players", () => {
  it("retires local menus when the video source or control role changes", () => {
    const chrome: SharedPlayerChrome = { playing: false, position: 0, duration: 300, volume: 60, rate: 1, quiet: false, ready: true, canSync: true, localPlaybackRequired: false,
      onTogglePlayback() {}, onSeek() {}, onVolumeChange() {}, onSync() {}, onEnableLocalPlayback() {}, onCast() {}, onRateChange() {}, onQuietChange() {} };
    const first = mountedPlayer("https://media.example.invalid/first.mp4", true, chrome);
    const second = mountedPlayer("https://media.example.invalid/second.mp4", true, chrome);
    const viewer = mountedPlayer("https://media.example.invalid/first.mp4", false, chrome);
    assert.ok(first.chromeElement.key);
    assert.notEqual(first.chromeElement.key, second.chromeElement.key, "a prior source's menu cannot outlive its visibility controller");
    assert.notEqual(first.chromeElement.key, viewer.chromeElement.key, "role changes also retire menu state");
    assert.deepEqual(first.playback, []); assert.deepEqual(viewer.playback, []);
  });
  it("applies direct-video rate, position and pause without echoing them as host commands", async () => {
    const f = mountedPlayer("https://media.example.invalid/movie.mp4");
    f.handle.current.apply({ playing: true, position: 45, rate: 1.5 });
    await Promise.resolve();
    assert.equal(f.media.currentTime, 45);
    assert.equal(f.media.playbackRate, 1.5);
    assert.equal(f.media.paused, false);
    assert.deepEqual(f.playback, []);
    f.settle();
    f.media.playbackRate = 1.25;
    assert.deepEqual(f.playback, [[true, 45, 1.25]], "a real host rate change includes the actual speed");
    f.playback.length = 0;
    f.handle.current.apply({ playing: false, position: 10, rate: 0.75 });
    assert.equal(f.media.currentTime, 10);
    assert.equal(f.media.playbackRate, 0.75);
    assert.equal(f.media.paused, true);
    assert.deepEqual(f.playback, []);
    assert.deepEqual(f.errors, []);
  });

  it("applies YouTube speed and playback atomically while fullscreen remains a local viewer action", async () => {
    const f = mountedPlayer("https://youtu.be/M7lc1UVf-VE", false);
    await f.readyYoutube();
    f.handle.current.apply({ playing: true, position: 60, rate: 1.5 });
    assert.equal(f.yt.getCurrentTime(), 60);
    assert.equal(f.yt.getPlaybackRate(), 1.5);
    assert.equal(f.yt.getPlayerState(), 1);
    assert.deepEqual(f.playback, []);
    f.fullscreen();
    assert.equal(f.fullscreenRequests(), 1);
    assert.deepEqual(f.playback, [], "local fullscreen never becomes a shared playback command");
    f.settle();
    f.manualYoutubeRate(1.25);
    assert.deepEqual(f.playback, [[true, 60, 1.25]]);
    f.playback.length = 0;
    f.handle.current.apply({ playing: false, position: 20, rate: 1 });
    assert.equal(f.yt.getCurrentTime(), 20);
    assert.equal(f.yt.getPlayerState(), 2);
    assert.equal(f.yt.getPlaybackRate(), 1);
    assert.deepEqual(f.playback, []);
    assert.deepEqual(f.errors, []);
  });

  it("a paused host cancels a viewer's pending YouTube start before its delayed PLAYING event", async () => {
    const f = mountedPlayer("https://youtu.be/M7lc1UVf-VE", false);
    await f.readyYoutube();
    f.deferYoutubePlay();
    await f.handle.current.play();
    assert.equal(f.yt.getPlayerState(), 2, "the iframe has not acknowledged the local gesture yet");
    f.handle.current.apply({ playing: false, position: 0, rate: 1 });
    f.deliverYoutubePlay();
    assert.equal(f.yt.getPlayerState(), 2, "the paused host intent stops a late queued start");
    assert.deepEqual(f.playback, []);
  });
});

it("site presentation and metadata changes do not rerun the parent's readiness or reset its volume", () => {
  const f = mountedPlayer("https://www.hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/");
  f.openSite();
  f.nativeStatus("ready", "page", { duration: 7200, volume: 0.25 });
  assert.equal(f.readyCount(), 1);
  f.nativeStatus("ready", "player", { duration: 7200, volume: 0.4 });
  f.nativeStatus("ready", "player", { duration: 7200, volume: 0.5 });
  f.nativeStatus("ready", "fullscreen", { duration: 7200, volume: 0.6 });
  assert.equal(f.readyCount(), 1, "the ready callback applies initial local volume only once per readiness transition");
  assert.equal(f.handle.current.getDuration(), 7200);
  assert.deepEqual(f.presentations, [null, "page", "player", "fullscreen"]);
  f.nativeStatus("opening", "page");
  f.nativeStatus("ready", "player", { duration: 7200, volume: 0.6 });
  assert.equal(f.readyCount(), 2, "a new readiness cycle still informs the parent");
  f.nativeStatus("closed", "page");
});
