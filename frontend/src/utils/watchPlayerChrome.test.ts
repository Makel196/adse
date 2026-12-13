import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SharedPlayerChrome } from "../components/organisms/SharedVideoPlayer/SharedVideoPlayer.types";
import type { WatchPlayerChromeProps } from "../components/organisms/SharedVideoPlayer/WatchPlayerChrome";
import { createWatchChromeVisibility } from "../components/organisms/SharedVideoPlayer/WatchPlayerChrome.visibility";

const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/SharedVideoPlayer/WatchPlayerChrome.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", external: ["react", "react/jsx-runtime"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)) },
})).outputFiles[0].text;
const module = { exports: {} as { WatchPlayerChrome(props: WatchPlayerChromeProps): React.ReactElement<any> } };
vm.runInNewContext(bundle, { module, exports: module.exports, require: createRequire(import.meta.url) });
const { WatchPlayerChrome } = module.exports;
function fixture(overrides: Partial<WatchPlayerChromeProps> = {}) {
  const calls: unknown[][] = [];
  const chrome: SharedPlayerChrome = {
    playing: true, ready: true, position: 5, duration: 8, volume: 60, rate: 1, quiet: false, canSync: true, localPlaybackRequired: false,
    onTogglePlayback: () => calls.push(["toggle"]), onSeek: value => calls.push(["seek", value]),
    onVolumeChange: value => calls.push(["volume", value]), onSync: () => calls.push(["sync"]),
    onEnableLocalPlayback: () => calls.push(["unlock"]), onCast: () => calls.push(["cast"]),
    onRateChange: value => calls.push(["rate", value]), onQuietChange: value => calls.push(["quiet", value]),
  };
  const props = { chrome, onFullscreen: () => calls.push(["fullscreen"]), ...overrides };
  const tree = WatchPlayerChrome(props);
  const find = (node: any, label: string): any => {
    if (!node || typeof node !== "object") return null;
    if (node.props?.["aria-label"] === label) return node;
    for (const child of React.Children.toArray(node.props?.children)) { const match = find(child, label); if (match) return match; }
    return null;
  };
  return { calls, props, tree, find: (label: string) => find(tree, label), html: () => renderToStaticMarkup(React.createElement(WatchPlayerChrome, props)) };
}

describe("controlled cinematic watch chrome", () => {
  it("routes explicit host intents to parent callbacks, bounds skips and never starts playback during render", () => {
    const f = fixture();
    assert.deepEqual(f.calls, []);
    f.find("10 saniye geri").props.onClick(); f.find("10 saniye ileri").props.onClick(); f.find("Duraklat").props.onClick();
    f.find("Aynı ana gel").props.onClick(); f.find("TV’ye ekranı yansıt").props.onClick(); f.find("Bu telefonda tam ekran").props.onClick();
    assert.deepEqual(f.calls, [["seek", 0], ["seek", 8], ["toggle"], ["sync"], ["cast"], ["fullscreen"]]);
    f.find("Video ses seviyesi").props.onChange({ currentTarget: { value: "120" } });
    f.find("Video zamanı").props.onChange({ currentTarget: { value: "100" } });
    assert.deepEqual(f.calls.slice(-2), [["volume", 100], ["seek", 8]]);
    f.find("Video hızı").props.onChange({ currentTarget: { value: "1.5" } });
    f.find("Video hızı").props.onChange({ currentTarget: { value: "4" } });
    const bell = f.find("İzlerken ADSE bildirimlerini gizle"); assert.equal(bell.props["aria-pressed"], false); bell.props.onClick();
    assert.deepEqual(f.calls.slice(-2), [["rate", 1.5], ["quiet", true]]);
  });
  it("keeps viewers' transport read-only while retaining independent volume, sync, TV and fullscreen", () => {
    const f = fixture({ canControl: false });
    for (const label of ["Duraklat", "Birlikte başlat", "10 saniye geri", "10 saniye ileri"]) assert.equal(f.find(label), null);
    assert.equal(f.find("Video zamanı").props.disabled, true);
    assert.equal(f.find("Video ses seviyesi").props.disabled, false);
    assert.equal(f.find("Aynı ana gel").props.disabled, false);
    assert.equal(f.find("Video hızı").type, "span");
    assert.equal(f.find("Video hızı").props.onChange, undefined);
    f.find("Video ses seviyesi").props.onChange({ currentTarget: { value: "25" } });
    f.find("Bu telefonda tam ekran").props.onClick();
    assert.deepEqual(f.calls, [["volume", 25], ["fullscreen"]]);
    assert.ok(f.html().includes("Oynatmayı odanın yöneticisi kontrol ediyor"));
  });
  it("requires the local-unlock gesture, disables hidden interactions and omits unsupported fullscreen", () => {
    const first = fixture();
    const f = fixture({ chrome: { ...first.props.chrome, localPlaybackRequired: true }, onFullscreen: undefined });
    assert.equal(f.find("Duraklat"), null); assert.equal(f.find("Bu telefonda tam ekran"), null);
    assert.match(f.html(), /Bu telefonda izlemeyi etkinleştir/);
    f.find("Bu telefonda izlemeyi etkinleştir").props.onClick(); assert.deepEqual(first.calls, [["unlock"]]);
    const hidden = fixture({ visible: false, fullscreen: true });
    assert.equal(hidden.tree.props.inert, true); assert.equal(hidden.tree.props["aria-hidden"], true);
    for (const label of ["Duraklat", "Video zamanı", "Video ses seviyesi", "TV’ye ekranı yansıt", "Tam ekrandan çık"])
      assert.equal(hidden.find(label).props.disabled, true);
    assert.match(hidden.html(), /visibility:hidden/);
    assert.deepEqual(hidden.calls, []);
  });
});

function visibilityFixture() {
  let now = 0, next = 0;
  const changes: boolean[] = [];
  const timers = new Map<number, { at: number; callback: () => void }>();
  const chrome = createWatchChromeVisibility({
    schedule(callback, delay) { const id = ++next; timers.set(id, { at: now + delay, callback }); return id; },
    cancel: id => timers.delete(id), onChange: visible => changes.push(visible),
  });
  return { chrome, timers, changes, advance(ms: number) {
    now += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.callback(); }
  } };
}
describe("fullscreen watch chrome visibility", () => {
  it("hides after three idle seconds and re-arms from the latest reveal gesture", () => {
    const f = visibilityFixture(); f.chrome.update(true);
    f.advance(2900); assert.deepEqual(f.changes, [true]);
    f.chrome.reveal(); f.advance(2900); assert.equal(f.changes.at(-1), true);
    f.advance(100); assert.equal(f.changes.at(-1), false);
    f.chrome.reveal(); assert.equal(f.changes.at(-1), true);
  });
  it("keeps focus and slider drags visible, and cancels hiding on pause/loading/error or teardown", () => {
    const f = visibilityFixture(); f.chrome.update(true); f.chrome.hold("focus"); f.chrome.hold("pointer");
    f.advance(10_000); assert.equal(f.changes.at(-1), true); assert.equal(f.timers.size, 0);
    f.chrome.release("focus"); f.advance(4000); assert.equal(f.changes.at(-1), true);
    f.chrome.release("pointer"); f.advance(3000); assert.equal(f.changes.at(-1), false);
    f.chrome.update(false); f.advance(4000); assert.equal(f.changes.at(-1), true); assert.equal(f.timers.size, 0);
    f.chrome.update(true); const late = [...f.timers.values()][0].callback;
    f.chrome.dispose(); assert.equal(f.timers.size, 0); const count = f.changes.length;
    late(); f.chrome.reveal(); f.chrome.release("pointer"); assert.equal(f.changes.length, count);
  });
});
