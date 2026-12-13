import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import React from "react";
import { supportsInlineNativeSiteWatch, supportsNativeSiteCast, supportsNativeSiteWatch } from "../services/nativeSiteWatchService";
import type { SharedVideoPlayerProps } from "../components/organisms/SharedVideoPlayer/SharedVideoPlayer.types";

const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/SharedVideoPlayer/NativeSitePlayer.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime"],
  plugins: [{ name: "native-cast-test-controller", setup(api) {
    api.onResolve({ filter: /nativeSiteWatchService(?:\.ts)?$/ }, () => ({ path: "native-site-watch-test-service", external: true }));
  } }],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)) },
})).outputFiles[0].text;
function fixture(userAgent = "Android ADSEAndroid/2.12") {
  const model = { fallbackCasts: 0, syncs: 0, playback: [] as unknown[][], ready: 0 };
  const controllers: any[] = [];
  const state = new Map<number, any>();
  const effects = new Map<number, { deps: unknown[]; cleanup?: () => void }>();
  let index = 0, dirty = false;
  let pending: Array<() => void> = [];
  const useEffect = (callback: () => void | (() => void), deps: unknown[]) => {
    const key = index++, previous = effects.get(key);
    if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) pending.push(() => {
      previous?.cleanup?.(); const cleanup = callback(); effects.set(key, { deps, cleanup: typeof cleanup === "function" ? cleanup : undefined });
    });
  };
  const hooks = { ...React,
    useRef(initial: unknown) { const key = index++; if (!state.has(key)) state.set(key, { current: initial }); return state.get(key); },
    useState(initial: unknown) { const key = index++; if (!state.has(key)) state.set(key, initial); return [state.get(key), (next: unknown) => {
      const value = typeof next === "function" ? next(state.get(key)) : next;
      if (!Object.is(value, state.get(key))) { state.set(key, value); dirty = true; }
    }]; },
    useEffect, useLayoutEffect: useEffect,
    useImperativeHandle(ref: any, create: () => unknown) { ref.current = create(); },
  };
  const service = {
    supportsNativeSiteWatch, supportsInlineNativeSiteWatch, supportsNativeSiteCast,
    observeNativeSiteSlot() { return { refresh() {}, dispose() {} }; },
    createNativeSiteWatchController(options: any) {
      const record = { options, allowCast: true, castCalls: 0, disposed: false, api: {} as any };
      record.api = {
        cast() { record.castCalls++; if (!record.allowCast) return false; options.onCastStatus("opening", "TV seçimi isteniyor…"); return true; },
        open: () => true, fullscreen: () => true, apply: () => true, layout() {}, hideLayout() {},
        isReady: () => true, hasStarted: () => true, getCurrentTime: () => 20, getRate: () => 1,
        getDuration: () => 300, isPlaying: () => true, setVolume() {},
        close() { options.onStatus("closed", "Kapandı", null); options.onClosed({ playing: false, position: 20, rate: 1 }); },
        dispose() { record.disposed = true; },
      };
      controllers.push(record); return record.api;
    },
  };
  const actualRequire = createRequire(import.meta.url), module = { exports: {} as any };
  vm.runInNewContext(bundle, {
    module, exports: module.exports,
    require: (name: string) => name === "react" ? hooks : name === "native-site-watch-test-service" ? service : actualRequire(name),
    window: new EventTarget(), document: { documentElement: { dataset: { introToken: "a".repeat(32) } } }, navigator: { userAgent },
  });
  let props: SharedVideoPlayerProps = {
    source: { kind: "site", url: "https://www.hdfilmcehennemi.nl/the-thing/" }, scopeKey: "project:user:room", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", connected: true,
    onReady() { model.ready++; }, onPlayback: (...args) => model.playback.push(args), onError() {}, onAutoplayBlocked() {},
    chrome: { playing: true, position: 20, duration: 300, volume: 60, rate: 1, quiet: false, ready: true, canSync: true, localPlaybackRequired: false,
      onTogglePlayback() {}, onSeek() {}, onVolumeChange() {}, onSync() { model.syncs++; }, onEnableLocalPlayback() {},
      onCast() { model.fallbackCasts++; }, onRateChange() {}, onQuietChange() {} },
  };
  let tree: any;
  const ref = { current: null };
  const find = (node: any, predicate: (value: any) => boolean): any => {
    if (!node || typeof node !== "object") return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props?.children)) { const result = find(child, predicate); if (result) return result; }
    return null;
  };
  function render() {
    do {
      dirty = false; index = 0; pending = [];
      tree = module.exports.NativeSitePlayer.render(props, ref);
      const slot = find(tree, node => "data-native-site-slot" in (node.props ?? {}));
      if (slot) slot.props.ref.current = { scrollIntoView() {} };
      pending.forEach(effect => effect());
    } while (dirty);
  }
  render();
  return { model, controllers, get current() { return controllers.at(-1)!; },
    ready() { controllers.at(-1)!.options.onStatus("ready", "Hazır", "player"); render(); },
    cast() { find(tree, node => node.props?.chrome && typeof node.props.onFullscreen === "function").props.chrome.onCast(); render(); },
    chrome: () => find(tree, node => node.props?.chrome && typeof node.props.onFullscreen === "function"),
    castStatus(status: string, message = status) { controllers.at(-1)!.options.onCastStatus(status, message); render(); },
    readout: () => find(tree, node => Boolean(node.props?.["data-native-site-cast-status"])),
    update(next: Partial<SharedVideoPlayerProps>) { props = { ...props, ...next }; render(); },
    flush: render,
    dispose() { effects.forEach(effect => effect.cleanup?.()); },
  };
}

describe("site Cast chrome integration", () => {
  it("casts only the current film on 2.12 and never offers screen mirroring on older runtimes", () => {
    const current = fixture(); current.ready(); current.cast();
    assert.equal(current.current.castCalls, 1); assert.equal(current.model.fallbackCasts, 0);
    assert.equal(current.chrome().props.castLabel, "Filmi TV’ye gönder");
    assert.equal(current.readout().props["data-native-site-cast-status"], "opening");
    assert.deepEqual(current.model.playback, []);
    const old = fixture("Android ADSEAndroid/2.11"); old.ready(); assert.equal(old.chrome().props.chrome.onCast, undefined);
    assert.equal(old.current.castCalls, 0); assert.equal(old.model.fallbackCasts, 0); assert.equal(old.chrome().props.castLabel, undefined);
    current.dispose(); old.dispose();
  });
  it("requests the shared timeline once after actual connection and keeps Cast errors visible while player stays ready", () => {
    const f = fixture(); f.ready(); f.castStatus("connected"); assert.equal(f.model.syncs, 0, "unsolicited connection does not request shared playback");
    f.cast(); f.castStatus("connected", "Film TV’de oynatılıyor."); f.castStatus("connected");
    assert.equal(f.model.syncs, 1); assert.equal(f.readout().props["data-native-site-cast-status"], "connected");
    f.castStatus("error", "TV videoyu açamadı; telefonda devam edebilirsin."); f.ready();
    assert.equal(f.readout().props.role, "alert"); assert.match(f.readout().props.children, /TV videoyu açamadı/);
    assert.equal(f.model.ready, 1, "Cast status cannot reset the media-ready lifecycle");
    assert.deepEqual(f.model.playback, []); f.dispose();
  });
  it("rejects unstarted Cast and retires old source callbacks before a replacement player can be affected", () => {
    const f = fixture(); f.ready(); f.current.allowCast = false; f.cast();
    assert.equal(f.readout().props.role, "alert"); assert.match(f.readout().props.children, /Oynat’a dokun/);
    f.current.allowCast = true; f.cast();
    const previous = f.current, staleCast = f.chrome().props.chrome.onCast;
    f.update({ scopeKey: "new-project:user:new-room", sessionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }); f.ready();
    previous.options.onCastStatus("connected", "Stale"); staleCast(); f.flush();
    assert.equal(previous.disposed, true); assert.equal(f.current.castCalls, 0); assert.equal(f.readout(), null); assert.equal(f.model.syncs, 0);
    f.cast(); f.update({ connected: false }); f.castStatus("connected");
    assert.equal(f.model.syncs, 0, "a disconnected room cannot resample the shared timeline");
    f.dispose();
  });
});
