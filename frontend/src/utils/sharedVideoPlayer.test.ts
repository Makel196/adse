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

function render(url: string, userAgent = "Android ADSEAndroid/2.7", canControl = true) {
  const module = { exports: {} as { SharedVideoPlayer: React.ComponentType<any> } };
  vm.runInNewContext(bundle, { module, exports: module.exports, require: createRequire(import.meta.url),
    window: { location: { origin: "https://makel196.github.io" } }, navigator: { userAgent }, URL, URLSearchParams,
  });
  return renderToStaticMarkup(React.createElement(module.exports.SharedVideoPlayer, {
    source: parseWatchSource(url), scopeKey: "private-room+owner", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    connected: true, canControl, onReady() {}, onPlayback() {}, onError() {}, onAutoplayBlocked() {},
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
});

function mountedPlayer(url: string, canControl = true) {
  const layout: Array<() => void> = [];
  const effects: Array<() => void> = [];
  const intervals = new Map<number, () => void>();
  const playback: unknown[][] = [];
  const errors: string[] = [];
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
  const document = { visibilityState: "visible", fullscreenElement: null, addEventListener() {}, removeEventListener() {}, exitFullscreen: () => Promise.resolve() };
  vm.runInNewContext(bundle, {
    module, exports: module.exports, require: (name: string) => name === "react" ? hooks : actualRequire(name),
    window: {
      location: { origin: "https://makel196.github.io" },
      setInterval: (callback: () => void) => { intervals.set(++intervalId, callback); return intervalId; },
      clearInterval: (id: number) => intervals.delete(id),
      YT: { Player: class { constructor(_element: unknown, options: any) { youtubeEvents = options.events; return yt; } } },
    },
    document, navigator: { userAgent: "Android ADSEAndroid/2.8" }, performance: { now: () => clock },
    URL, URLSearchParams, setTimeout, clearTimeout, DOMException,
  });
  const props = { source: parseWatchSource(url), canControl, connected: true, onReady() {}, onPlayback: (...args: unknown[]) => playback.push(args), onError: (message: string) => errors.push(message), onAutoplayBlocked() {} };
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
  tree.props.ref.current = { requestFullscreen() { fullscreenRequests++; return Promise.resolve(); } };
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
  effects.forEach(effect => effect());
  if (video) video.props.onLoadedMetadata();
  return {
    handle, media, yt, playback, errors,
    async readyYoutube() { await Promise.resolve(); await Promise.resolve(); youtubeEvents.onReady(); },
    settle() { for (let step = 0; step < 2; step++) { clock += 500; intervals.forEach(callback => callback()); } },
    fullscreen() { find(tree, node => node.props?.children === "Bu telefonda tam ekran").props.onClick(); },
    fullscreenRequests: () => fullscreenRequests,
    manualYoutubeRate(value: number) { yt.setPlaybackRate(value); },
    deferYoutubePlay() { deferYoutubePlay = true; },
    deliverYoutubePlay() { youtubeState = 1; youtubeEvents.onStateChange({ data: 1 }); },
  };
}

describe("host playback applied to standard players", () => {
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
