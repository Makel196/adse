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
  it("uses ADSE controls for direct video and only the official YouTube player for YouTube sources", () => {
    const chrome: SharedPlayerChrome = { playing: false, position: 0, duration: 300, volume: 60, rate: 1, quiet: false, ready: true, canSync: true, localPlaybackRequired: false,
      onTogglePlayback() {}, onSeek() {}, onVolumeChange() {}, onSync() {}, onEnableLocalPlayback() {}, onCast() {}, onRateChange() {}, onQuietChange() {} };
    const direct = render("https://media.example.invalid/movie.mp4", undefined, true, chrome);
    assert.ok(!/<video[^>]*\scontrols(?:=|\s|>)/.test(direct));
    assert.match(direct, /data-player-overlay="true"/); assert.match(direct, /aria-label="10 saniye geri"/);
    assert.doesNotMatch(direct, /data-adse-player="video"[^>]*background:/);
    assert.match(direct, /data-squircle-radius="14"/);
    assert.doesNotMatch(direct, /ekranı yansıt|noremoteplayback/i);
    const youtube = render("https://youtu.be/M7lc1UVf-VE", undefined, true, chrome);
    assert.match(youtube, /[?&](?:amp;)?controls=1(?:&|"|$)/);
    assert.match(youtube, /allowfullscreen=""/i);
    assert.ok(!youtube.includes("data-watch-player-chrome"));
    assert.ok(!youtube.includes("data-player-overlay"));
    assert.ok(!youtube.includes('aria-label="10 saniye geri"'));
    assert.ok(!youtube.includes('aria-label="Video zamanı"'));
    const viewer = render("https://youtu.be/M7lc1UVf-VE", undefined, false, chrome);
    assert.match(viewer, /[?&](?:amp;)?controls=0(?:&|"|$)/);
    assert.ok(!viewer.includes("data-watch-player-chrome"));
    assert.ok(viewer.includes("Bu telefonda tam ekran"));
    const localStart = render("https://youtu.be/M7lc1UVf-VE", undefined, false, { ...chrome, localPlaybackRequired: true });
    assert.ok(localStart.includes("Bu telefonda izlemeyi etkinleştir"));
  });
  it("uses the Android media adapter on public pages and direct media while YouTube stays in its iframe", () => {
    for (const url of ["https://media.example.org/movie.mp4", "https://video.example.org/film.m3u8?id=2", "https://player.example.org/watch?id=27"]) {
      const html = render(url, "Android ADSEAndroid/2.13.0");
      assert.ok(html.includes("data-native-site-slot"));
      assert.ok(html.includes("Filmi bu telefonda aç"));
      assert.ok(!/<iframe|<video|ekranı yansıt/i.test(html));
    }
    const legacy = render("https://player.example.org/watch?id=27", "Android ADSEAndroid/2.12.2");
    assert.ok(!legacy.includes("data-native-site-slot"));
    const youtube = render("https://www.youtube.com/shorts/M7lc1UVf-VE", "Android ADSEAndroid/2.13.0");
    assert.match(youtube, /<iframe[^>]+youtube\.com\/embed\//);
    assert.ok(!youtube.includes("data-native-site-slot"));
  });
  it("keeps official YouTube embeds inside the shared player with full-screen permission", () => {
    const html = render("https://youtu.be/M7lc1UVf-VE");
    assert.match(html, /<iframe[^>]+youtube\.com\/embed\/M7lc1UVf-VE/);
    assert.match(html, /allow="[^"]*fullscreen/);
    assert.match(html, /allowfullscreen=""/i);
    assert.match(html, /[?&](?:amp;)?fs=1(?:&|"|$)/);
    assert.ok(html.includes("YouTube’u yeniden yükle"));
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
    assert.ok(inline.includes("İzleme odasına katıldın"));
    assert.ok(inline.includes("Bu telefonda da filmi aç"));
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
    openSite() {
      const launch = find(slot, node => node.props?.children === "Filmi bu telefonda aç");
      assert.ok(launch, "the launch panel must be inside the slot used for Android hit testing");
      launch.props.onClick();
    },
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
  assert.equal(f.readyCount(), 0, "metadata does not unlock a viewer or trigger an early room seek");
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

// Runs the real component's event handlers and effects with a deterministic local clock.
// No browser, media URL, UI driver, or app account is opened by this fixture.
function fullscreenGestureFixture(playing = false, youtubeRole?: "host" | "guest") {
  const states = new Map<number, any>();
  const effects = new Map<number, { deps: unknown[]; cleanup?: () => void }>();
  const timers = new Map<number, { at: number; callback: () => void }>();
  const playback: unknown[][] = [];
  let clock = 0, timerId = 0, cursor = 0, dirty = false;
  let pending: Array<() => void> = [];
  const handle = { current: null as any };
  const document = Object.assign(new EventTarget(), { visibilityState: "visible", fullscreenElement: null as any,
    exitFullscreen() { document.fullscreenElement = null; document.dispatchEvent(new Event("fullscreenchange")); return Promise.resolve(); } });
  const window = Object.assign(new EventTarget(), { location: { origin: "https://adse.example.invalid" },
    YT: { Player: class {} },
    setTimeout(callback: () => void, delay: number) { timers.set(++timerId, { at: clock + delay, callback }); return timerId; },
    clearTimeout(id: number) { timers.delete(id); }, setInterval() { return 1; }, clearInterval() {},
  });
  const hooks = { ...React,
    useState(initial: any) { const index = cursor++; if (!states.has(index)) states.set(index, typeof initial === "function" ? initial() : initial);
      return [states.get(index), (next: any) => { const value = typeof next === "function" ? next(states.get(index)) : next;
        if (!Object.is(value, states.get(index))) { states.set(index, value); dirty = true; } }]; },
    useRef(initial: unknown) { const index = cursor++; if (!states.has(index)) states.set(index, { current: initial }); return states.get(index); },
    useImperativeHandle(ref: any, create: () => unknown) { ref.current = create(); },
    useEffect(callback: () => void | (() => void), deps: unknown[]) {
      const index = cursor++, previous = effects.get(index);
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) pending.push(() => {
        previous?.cleanup?.(); const cleanup = callback(); effects.set(index, { deps, cleanup: typeof cleanup === "function" ? cleanup : undefined });
      });
    },
    useLayoutEffect(callback: () => void | (() => void), deps: unknown[]) { hooks.useEffect(callback, deps); },
  };
  const actualRequire = createRequire(import.meta.url);
  const module = { exports: {} as any };
  vm.runInNewContext(bundle, { module, exports: module.exports, require: (name: string) => name === "react" ? hooks : actualRequire(name),
    document, window, setTimeout: window.setTimeout, clearTimeout: window.clearTimeout, performance: { now: () => clock }, navigator: { userAgent: "Chrome" }, URL, URLSearchParams, DOMException });
  let props = { source: parseWatchSource(youtubeRole ? "https://youtu.be/M7lc1UVf-VE" : "https://media.example.invalid/gesture.mp4"), canControl: youtubeRole !== "guest", connected: true,
    chrome: { playing, ready: true, position: 20, duration: 300, volume: 60, rate: 1, quiet: false, canSync: true, localPlaybackRequired: false,
      onTogglePlayback() {}, onSeek() {}, onVolumeChange() {}, onSync() {}, onEnableLocalPlayback() {}, onCast() {}, onRateChange() {}, onQuietChange() {} },
    onReady() {}, onPlayback: (...args: unknown[]) => playback.push(args), onError() {}, onAutoplayBlocked() {} };
  const rootDom = { contains: () => false, requestFullscreen() { document.fullscreenElement = rootDom; document.dispatchEvent(new Event("fullscreenchange")); return Promise.resolve(); } };
  const media = { paused: true, ended: false, seeking: false, readyState: 4, duration: 300, volume: 1,
    currentTime: 0, playbackRate: 1, pause() {}, removeAttribute() {}, load() {} };
  const find = (node: any, predicate: (value: any) => boolean): any => {
    if (!node || typeof node !== "object") return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props?.children)) { const result = find(child, predicate); if (result) return result; }
    return null;
  };
  let tree: any;
  const chrome = () => find(tree, node => node.props?.chrome && typeof node.props?.onMenuOpenChange === "function");
  const video = () => find(tree, node => node.type === "video");
  function render() {
    do {
      dirty = false; cursor = 0; pending = [];
      const outer = module.exports.SharedVideoPlayer.render(props, handle);
      tree = outer.type.render(outer.props, handle);
      tree.props.ref.current = rootDom;
      if (video()) video().props.ref.current = media;
      pending.forEach(effect => effect());
    } while (dirty);
  }
  render(); video()?.props.onLoadedMetadata(); render();
  const blank = { closest: () => null };
  const control = { closest: () => ({}) };
  const event = (target: any = blank, extra: Record<string, unknown> = {}) => ({
    target, currentTarget: rootDom, pointerId: 1, pointerType: "touch", button: 0, buttons: 1, isPrimary: true,
    clientX: 100, clientY: 100, detail: 1, defaultPrevented: false, stopped: false,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...extra,
  });
  function fire(name: string, target = blank, extra = {}) {
    const e = event(target, extra); tree.props[name](e); render(); return e;
  }
  return { playback, blank, control, fire,
    get visible() { return chrome().props.visible; }, get timers() { return timers.size; },
    enter() {
      if (youtubeRole) find(tree, node => node.props?.children === "Bu telefonda tam ekran").props.onClick();
      else chrome().props.onFullscreen();
      render();
    },
    iframe() { return find(tree, node => node.type === "iframe"); },
    extraContent() { return find(tree, node => node.type === "p" || node.props?.onClick || node.props?.onMenuOpenChange); },
    exit() { void document.exitFullscreen(); render(); },
    update(next: Partial<typeof props.chrome>) { props = { ...props, chrome: { ...props.chrome, ...next } }; render(); },
    menu(open: boolean) { chrome().props.onMenuOpenChange(open); render(); },
    focus() { fire("onFocusCapture", { matches: () => true } as any); },
    blur() { fire("onBlurCapture", blank, { relatedTarget: null }); },
    tap(target = blank) { fire("onPointerDownCapture", target); const up = fire("onPointerUpCapture", target);
      // Even a redundant window pointer-up must not undo manual hiding.
      window.dispatchEvent(new Event("pointerup")); render();
      const click = fire("onClickCapture", target); return { up, click }; },
    advance(ms: number) { clock += ms; for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.callback(); } render(); },
    error() { video().props.onError(); render(); },
    dispose() { effects.forEach(effect => effect.cleanup?.()); },
  };
}

describe("real fullscreen blank-tap handlers", () => {
  it("keeps the same YouTube iframe without any ADSE footer for each role until local exit", () => {
    for (const role of ["host", "guest"] as const) {
      const f = fullscreenGestureFixture(true, role);
      const player = f.iframe();
      assert.ok(f.extraContent());
      f.enter();
      assert.equal(f.extraContent(), null);
      assert.equal(f.iframe().key, player.key);
      assert.equal(f.iframe().props.src, player.props.src);
      f.exit();
      assert.ok(f.extraContent());
      assert.deepEqual(f.playback, []);
      f.dispose();
    }
  });
  it("leaves the inline video unobstructed while playing and reveals controls on tap or pause", () => {
    const f = fullscreenGestureFixture(true);
    f.advance(3000); assert.equal(f.visible, false);
    f.tap(); assert.equal(f.visible, true);
    f.tap(); assert.equal(f.visible, false);
    f.update({ playing: false }); assert.equal(f.visible, true);
    assert.deepEqual(f.playback, []); f.dispose();
  });
  it("hides paused controls, consumes the next reveal tap, preserves manual hiding across playback changes and restores inline", () => {
    const f = fullscreenGestureFixture();
    f.tap(); assert.equal(f.visible, true, "inline blank taps cannot hide controls");
    f.enter();
    const hide = f.tap(); assert.equal(f.visible, false); assert.equal(hide.up.defaultPrevented, true); assert.equal(hide.click.stopped, true);
    f.update({ playing: true }); f.advance(4000); f.update({ playing: false }); assert.equal(f.visible, false);
    f.fire("onPointerMoveCapture", f.blank, { clientX: 140 }); assert.equal(f.visible, false, "touch movement does not reveal hidden chrome");
    const reveal = f.tap(); assert.equal(f.visible, true); assert.equal(reveal.up.stopped, true); assert.equal(reveal.click.defaultPrevented, true);
    f.tap(); f.exit(); assert.equal(f.visible, true);
    assert.deepEqual(f.playback, [], "blank taps never become playback commands"); f.dispose();
  });
  it("keeps controls stable during drag, control/menu/focus input and long or cancelled touches", () => {
    const f = fullscreenGestureFixture(true); f.enter();
    f.fire("onPointerDownCapture"); f.advance(4000); assert.equal(f.visible, true, "blank dragging blocks automatic hiding");
    f.fire("onPointerMoveCapture", f.blank, { clientX: 130 }); f.fire("onPointerUpCapture", f.blank, { clientX: 130 });
    assert.equal(f.visible, true); f.tap(f.control); assert.equal(f.visible, true, "buttons and inputs keep chrome visible");
    f.menu(true); f.tap(); f.advance(4000); assert.equal(f.visible, true); f.menu(false);
    f.focus(); f.tap(); f.advance(4000); assert.equal(f.visible, true); f.blur();
    f.fire("onPointerDownCapture"); f.advance(650); f.fire("onPointerUpCapture"); assert.equal(f.visible, true);
    f.fire("onPointerDownCapture"); f.fire("onPointerCancel"); f.fire("onPointerUpCapture"); assert.equal(f.visible, true);
    f.advance(3000); assert.equal(f.visible, false, "automatic hiding still runs after interaction ends");
    f.fire("onPointerMoveCapture", f.blank, { pointerType: "mouse", buttons: 0 }); assert.equal(f.visible, true);
    assert.deepEqual(f.playback, []); f.dispose();
  });
  it("ignores multi-touch/keyboard activation as blank taps and reveals controls on error", () => {
    const f = fullscreenGestureFixture(); f.enter();
    f.fire("onPointerDownCapture"); f.fire("onPointerDownCapture", f.blank, { pointerId: 2, isPrimary: false });
    f.fire("onPointerUpCapture"); assert.equal(f.visible, true);
    f.fire("onClickCapture", f.blank, { detail: 0 }); assert.equal(f.visible, true, "accessibility/keyboard clicks do not hide chrome");
    f.tap(); assert.equal(f.visible, false); f.error(); assert.equal(f.visible, true);
    f.dispose(); assert.equal(f.timers, 0);
  });
});
