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
  const menuChanges: boolean[] = [];
  const chrome: SharedPlayerChrome = {
    playing: true, ready: true, position: 5, duration: 8, volume: 60, rate: 1, quiet: false, canSync: true, localPlaybackRequired: false,
    onTogglePlayback: () => calls.push(["toggle"]), onSeek: value => calls.push(["seek", value]),
    onVolumeChange: value => calls.push(["volume", value]), onSync: () => calls.push(["sync"]),
    onEnableLocalPlayback: () => calls.push(["unlock"]), onCast: () => calls.push(["cast"]),
    onRateChange: value => calls.push(["rate", value]), onQuietChange: value => calls.push(["quiet", value]),
  };
  let props: WatchPlayerChromeProps = { chrome, onFullscreen: () => calls.push(["fullscreen"]), ...overrides,
    onMenuOpenChange: value => { menuChanges.push(value); overrides.onMenuOpenChange?.(value); } };
  const states = new Map<number, any>();
  const effects = new Map<number, { deps: unknown[]; cleanup?: () => void }>();
  let cursor = 0, dirty = false, disposed = false;
  let pending: Array<() => void> = [];
  const focused: string[] = [];
  const document = Object.assign(new EventTarget(), { activeElement: null as any, defaultView: new EventTarget() });
  const hooks = {
    ...React,
    useState(initial: unknown) { const index = cursor++; if (!states.has(index)) states.set(index, initial); return [states.get(index), (next: any) => {
      if (disposed) return; const value = typeof next === "function" ? next(states.get(index)) : next;
      if (!Object.is(value, states.get(index))) { states.set(index, value); dirty = true; }
    }]; },
    useRef(initial: unknown) { const index = cursor++; if (!states.has(index)) states.set(index, { current: initial }); return states.get(index); },
    useId() { return `menu-${cursor++}`; },
    useEffect(callback: () => void | (() => void), deps: unknown[]) {
      const index = cursor++, previous = effects.get(index);
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) pending.push(() => {
        previous?.cleanup?.(); const cleanup = callback(); effects.set(index, { deps, cleanup: typeof cleanup === "function" ? cleanup : undefined });
      });
    },
  };
  const actualRequire = createRequire(import.meta.url);
  const mounted = { exports: {} as typeof module.exports };
  vm.runInNewContext(bundle, { module: mounted, exports: mounted.exports, require: (name: string) => name === "react" ? hooks : actualRequire(name) });
  let tree: React.ReactElement<any>;
  const find = (node: any, label: string): any => {
    if (!node || typeof node !== "object") return null;
    if (node.props?.["aria-label"] === label) return node;
    for (const child of React.Children.toArray(node.props?.children)) { const match = find(child, label); if (match) return match; }
    return null;
  };
  const all = (node: any, predicate: (value: any) => boolean): any[] => !node || typeof node !== "object" ? [] : [
    ...(predicate(node) ? [node] : []), ...React.Children.toArray(node.props?.children).flatMap(child => all(child, predicate)),
  ];
  const dom = (label: string) => {
    const element = { label, focus() { document.activeElement = element; focused.push(label); }, contains: (node: unknown) => node === element };
    return element;
  };
  function render() {
    do {
      dirty = false; cursor = 0; pending = [];
      tree = mounted.exports.WatchPlayerChrome(props);
      const panel = all(tree, node => Boolean(node.props?.["data-player-menu"]))[0];
      if (panel) {
        const options = all(panel, node => node.props?.role === "menuitemradio").map(node => Object.assign(dom(node.props["aria-label"]), { checked: node.props["aria-checked"] }));
        const input = dom("Video ses seviyesi");
        panel.props.ref.current = { ownerDocument: document, contains: (target: unknown) => target === input || options.includes(target as any), scrollIntoView() {},
          querySelector: (selector: string) => selector.includes("input") ? input : selector.includes("aria-checked") ? options.find(option => option.checked) : options[0],
          querySelectorAll: () => options };
      }
      pending.forEach(effect => effect());
    } while (dirty);
  }
  render();
  return {
    calls, menuChanges, focused, get props() { return props; }, get tree() { return tree; }, find: (label: string) => find(tree, label),
    click(label: string) { const node = find(tree, label); assert.ok(node, label); node.props.onClick({ currentTarget: dom(label) }); render(); },
    openByKeyboard(label: string) { const event = { key: "ArrowDown", currentTarget: dom(label), preventDefault() {}, stopPropagation() {} }; find(tree, label).props.onKeyDown(event); render(); },
    change(label: string, value: string) { find(tree, label).props.onChange({ currentTarget: { value } }); render(); },
    update(next: Partial<WatchPlayerChromeProps>) { props = { ...props, ...next }; render(); },
    key(value: string) { const event = Object.assign(new Event("keydown", { cancelable: true }), { key: value }); document.defaultView.dispatchEvent(event); render(); return event; },
    outside() { document.dispatchEvent(new Event("pointerdown")); render(); },
    menu: () => all(tree, node => Boolean(node.props?.["data-player-menu"]))[0],
    dispose() { disposed = true; effects.forEach(effect => effect.cleanup?.()); },
    html: () => renderToStaticMarkup(React.createElement(WatchPlayerChrome, props)),
  };
}

describe("controlled cinematic watch chrome", () => {
  it("routes explicit host intents to parent callbacks, bounds skips and never starts playback during render", () => {
    const f = fixture();
    assert.deepEqual(f.calls, []);
    f.find("10 saniye geri").props.onClick(); f.find("10 saniye ileri").props.onClick(); f.find("Duraklat").props.onClick();
    f.find("Aynı ana gel").props.onClick(); f.find("TV’ye ekranı yansıt").props.onClick(); f.find("Bu telefonda tam ekran").props.onClick();
    assert.deepEqual(f.calls, [["seek", 0], ["seek", 8], ["toggle"], ["sync"], ["cast"], ["fullscreen"]]);
    f.click("Video sesi"); f.change("Video ses seviyesi", "120"); f.click("Oynatıcı menüsünü kapat");
    f.find("Video zamanı").props.onChange({ currentTarget: { value: "100" } });
    assert.deepEqual(f.calls.slice(-2), [["volume", 100], ["seek", 8]]);
    f.click("Video hızı"); f.click("1.5×");
    const bell = f.find("İzlerken ADSE bildirimlerini gizle"); assert.equal(bell.props["aria-pressed"], false); bell.props.onClick();
    assert.deepEqual(f.calls.slice(-2), [["rate", 1.5], ["quiet", true]]);
  });
  it("keeps viewers' transport read-only while retaining independent volume, sync, TV and fullscreen", () => {
    const f = fixture({ canControl: false });
    for (const label of ["Duraklat", "Birlikte başlat", "10 saniye geri", "10 saniye ileri"]) assert.equal(f.find(label), null);
    assert.equal(f.find("Video zamanı").props.disabled, true);
    assert.equal(f.find("Video sesi").props.disabled, false);
    assert.equal(f.find("Aynı ana gel").props.disabled, false);
    assert.equal(f.find("Video hızı").type, "span");
    assert.equal(f.find("Video hızı").props.onChange, undefined);
    f.click("Video sesi"); f.change("Video ses seviyesi", "25");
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
    for (const label of ["Duraklat", "Video zamanı", "Video sesi", "TV’ye ekranı yansıt", "Tam ekrandan çık"])
      assert.equal(hidden.find(label).props.disabled, true);
    assert.match(hidden.html(), /visibility:hidden/);
    assert.deepEqual(hidden.calls, []);
  });
  it("uses contained custom speed pills, keyboard focus and Escape/outside dismissal without native selects", () => {
    const f = fixture();
    assert.ok(!f.html().includes("<select"));
    f.openByKeyboard("Video hızı"); assert.equal(f.find("Video hızı").props["aria-expanded"], true);
    assert.equal(f.menu().props.style.position, undefined, "native-inline menus grow below the sibling video slot");
    assert.equal(f.focused.at(-1), "1×"); assert.equal(f.find("1×").props["aria-checked"], true);
    for (const label of ["0.75×", "1×", "1.25×", "1.5×", "2×"]) assert.equal(f.find(label).props.role, "menuitemradio");
    assert.equal(f.find("4×"), null);
    f.key("ArrowRight"); assert.equal(f.focused.at(-1), "1.25×");
    f.key("Home"); assert.equal(f.focused.at(-1), "0.75×");
    f.key("End"); assert.equal(f.focused.at(-1), "2×");
    const escape = f.key("Escape"); assert.equal(escape.defaultPrevented, true); assert.equal(f.menu(), undefined);
    assert.equal(f.focused.at(-1), "Video hızı");
    f.click("Video hızı"); f.outside(); assert.equal(f.menu(), undefined);
    assert.deepEqual(f.calls, []); assert.equal(f.menuChanges.at(-1), false);
    f.dispose();
  });
  it("holds overlay auto-hide only while a menu is open, restores fallback focus and retires hidden/viewer menus", () => {
    const seed = fixture();
    const f = fixture({ overlay: true, chrome: { ...seed.props.chrome, rate: 0.5 } });
    f.click("Video hızı"); assert.equal(f.menu().props.style.position, "absolute"); assert.equal(f.menuChanges.at(-1), true);
    assert.equal(f.focused.at(-1), "0.75×", "nonpreset host rates still leave an accessible menu focus");
    f.update({ canControl: false }); assert.equal(f.menu(), undefined); assert.equal(f.menuChanges.at(-1), false);
    f.click("Video sesi"); assert.equal(f.menuChanges.at(-1), true);
    f.update({ visible: false }); assert.equal(f.menu(), undefined); assert.equal(f.menuChanges.at(-1), false);
    f.update({ visible: true, canControl: true }); f.click("Video hızı"); f.dispose(); assert.equal(f.menuChanges.at(-1), false);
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
  it("allows paused fullscreen blank taps to hide and reveal while no-op releases preserve the choice", () => {
    const f = visibilityFixture(); f.chrome.update(false, true);
    assert.equal(f.chrome.toggle(), true); assert.equal(f.changes.at(-1), false);
    f.chrome.release("pointer"); f.chrome.release("menu"); f.advance(10_000);
    assert.equal(f.changes.at(-1), false); assert.equal(f.timers.size, 0);
    f.chrome.update(true, true); f.chrome.update(false, true);
    assert.equal(f.changes.at(-1), false, "play/pause changes preserve explicit manual hiding");
    assert.equal(f.chrome.toggle(), true); assert.equal(f.changes.at(-1), true);
    f.chrome.toggle(); f.chrome.update(false, false);
    assert.equal(f.changes.at(-1), true, "leaving fullscreen/loading/error restores visible controls");
    assert.equal(f.chrome.toggle(), false, "inline controls cannot be hidden");
  });
  it("holds a blank drag without revealing hidden controls, and protects focus/menu input", () => {
    const f = visibilityFixture(); f.chrome.update(true, true); f.chrome.toggle();
    f.chrome.hold("blank", false); f.advance(4000);
    assert.equal(f.changes.at(-1), false); assert.equal(f.chrome.toggle(), false);
    f.chrome.release("blank", false); assert.equal(f.changes.at(-1), false);
    f.chrome.hold("focus"); assert.equal(f.changes.at(-1), true);
    assert.equal(f.chrome.toggle(), false); f.advance(4000); assert.equal(f.timers.size, 0);
    f.chrome.hold("menu"); f.chrome.release("focus"); assert.equal(f.chrome.toggle(), false);
    f.chrome.release("menu"); f.advance(3000); assert.equal(f.changes.at(-1), false);
  });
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
