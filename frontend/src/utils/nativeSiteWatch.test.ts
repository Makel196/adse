import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clipNativeSiteSlot, createNativeSiteWatchController, observeNativeSiteSlot, parseNativeSiteWatchState, parseNativeSiteWatchStatus, supportsInlineNativeSiteWatch, supportsNativeSiteWatch, validNativeSiteLayout, type NativeSiteLayout } from "../services/nativeSiteWatchService";

const film = "https://www.hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/";
const token = "a".repeat(32);
function fixture() {
  const model = { visible: true, current: true, token, supported: true, inline: false, canControl: true, syncs: 0, layouts: [] as Record<string, unknown>[], now: 1000, next: 0, failSession: false, sent: [] as string[], status: [] as string[], messages: [] as string[], states: [] as any[], localStarts: [] as any[], closed: [] as any[] };
  const events = new EventTarget();
  const documentEvents = new EventTarget();
  const timers = new Map<number, () => void>(); let timerId = 0;
  const player = createNativeSiteWatchController({
    url: film, isCurrent: () => model.current, canControl: () => model.canControl,
    onStatus: (status, message) => { model.status.push(status); model.messages.push(message); },
    onState: state => model.states.push(state), onLocalStart: state => model.localStarts.push(state), onClosed: state => model.closed.push(state),
    onSync: () => { model.syncs++; },
  }, {
    events, documentEvents, visible: () => model.visible, token: () => model.token, supported: () => model.supported,
    inlineSupported: () => model.inline, postLayout: message => { model.layouts.push(message); return true; },
    newSession: () => { if (model.failSession) throw new Error("Unavailable randomUUID"); return `aaaaaaaa-aaaa-4aaa-8aaa-${String(++model.next).padStart(12, "0")}`; },
    send: uri => model.sent.push(uri), now: () => model.now,
    setTimer: callback => { const id = ++timerId; timers.set(id, callback); return id; }, clearTimer: id => { timers.delete(id as number); },
  });
  const fire = (name: string, detail: unknown) => events.dispatchEvent(Object.assign(new Event(name), { detail }));
  const session = () => new URL(model.sent.findLast(uri => uri.includes("action=open"))!).searchParams.get("session")!;
  const status = (value = "ready", id = session(), changes = {}) => fire("adse-site-watch-status", { session: id, status: value, message: value, ...changes });
  const state = (changes = {}, id = session()) => fire("adse-site-watch-state", { session: id, sequence: 1, playing: false, position: 0, rate: 1, ...changes });
  return { model, player, events, documentEvents, session, status, state, timers, timeout: () => { for (const callback of [...timers.values()]) callback(); } };
}

describe("bounded native site watch", () => {
  it("supports Android2.7 including Play but never advertises browser or old wrapper capability", () => {
    for (const ua of ["Android ADSEAndroid/2.7", "ADSEAndroid/2.7 ADSEDistribution/Play", "ADSEAndroid/2.8", "ADSEAndroid/3.0"]) assert.equal(supportsNativeSiteWatch(ua), true);
    for (const ua of ["Android Chrome/140", "ADSEAndroid/2.6", "ADSEAndroid/2.3", "ADSEAndroid/2", "ADSEAndroid/2.x"]) assert.equal(supportsNativeSiteWatch(ua), false);
  });
  it("opens only by explicit call and keeps initial baseline or remote apply from broadcasting/starting first playback", () => {
    const f = fixture();
    assert.equal(f.model.sent.length, 0);
    assert.equal(f.player.apply({ playing: true, position: 30, rate: 1 }), false);
    assert.equal(f.player.open(), true);
    const open = new URL(f.model.sent[0]);
    assert.equal(open.host, "site-watch");
    assert.equal(open.searchParams.get("url"), film);
    assert.equal(open.searchParams.get("token"), token);
    assert.deepEqual([...open.searchParams.keys()], ["action", "session", "url", "token"]);
    f.status(); f.state({ initial: true });
    assert.equal(f.player.isReady(), true);
    assert.equal(f.model.states.length, 0, "new viewer's paused baseline must not stop the room");
    assert.equal(f.player.apply({ playing: true, position: 90.1234, rate: 1.25 }), true);
    const firstApply = new URL(f.model.sent.at(-1)!);
    assert.equal(firstApply.searchParams.get("playing"), "0");
    assert.equal(firstApply.searchParams.get("position"), "90.123");
    assert.equal(firstApply.searchParams.get("rate"), "1.250000");
    assert.equal(f.player.hasStarted(), false);
    f.state({ sequence: 2, initial: true, position: 0 });
    assert.equal(f.player.getCurrentTime(), 90.1234, "late initial baseline cannot replace a newer ready-triggered remote seek");
    f.state({ sequence: 3, playing: true, position: 90.2, rate: 1.25 });
    assert.equal(f.player.hasStarted(), true);
    assert.equal(f.model.states.length, 1);
    assert.equal(f.player.apply({ playing: true, position: 100, rate: 2 }), true);
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("playing"), "1");
    assert.equal(f.model.states.length, 1, "applying a remote control must not echo as a local change");
    f.player.dispose();
  });
  it("a first local Play in an already-playing baseline unlocks follow mode without replacing its remote cursor", () => {
    const f = fixture(); f.player.open(); f.status();
    f.player.apply({ playing: false, position: 45, rate: 1.25 });
    f.state({ initial: true, playing: true, position: 0, rate: 1 });
    assert.equal(f.player.hasStarted(), true);
    assert.equal(f.model.states.length, 0, "a host's first baseline must never publish a playback change");
    assert.equal(f.model.localStarts.length, 1, "the viewer can reapply the host after its local Play unlocks");
    assert.equal(f.model.localStarts[0].playing, true, "the viewer must correct actual observed Play even while its held host sample is paused");
    assert.equal(f.model.localStarts[0].position, 0, "the callback reports the real player, while the held host cursor stays unchanged");
    assert.equal(f.player.getCurrentTime(), 45, "the observed baseline never overwrites the newer applied host cursor");
    f.player.apply({ playing: false, position: 45, rate: 1.25 });
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("playing"), "0");
    assert.equal(f.player.hasStarted(), true, "following a paused host retains this document's real Play unlock");
    f.player.apply({ playing: true, position: 50, rate: 1.25 });
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("playing"), "1");
    assert.equal(f.model.states.length, 0, "follow corrections do not echo as local controls");
    f.state({ sequence: 2, initial: true, playing: true });
    assert.equal(f.model.localStarts.length, 1, "an already unlocked baseline does not request a second correction");
    f.player.dispose();
  });
  it("a viewer's first Play can be corrected to a paused host and a new document requires a fresh local Play", () => {
    const f = fixture(); f.player.open(); f.status(); f.state({ initial: true });
    f.state({ sequence: 2, playing: true, position: 10 });
    assert.equal(f.player.hasStarted(), true);
    assert.equal(f.model.states.length, 1);
    f.player.apply({ playing: false, position: 30, rate: 1 });
    assert.equal(f.player.isPlaying(), false);
    assert.equal(f.player.hasStarted(), true);
    f.player.apply({ playing: true, position: 30, rate: 1 });
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("playing"), "1");
    f.status("opening"); f.status("ready");
    assert.equal(f.player.hasStarted(), false);
    f.player.apply({ playing: true, position: 40, rate: 1 });
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("playing"), "0", "a reload cannot inherit an old document's autoplay unlock");
    f.state({ sequence: 3, initial: true, playing: true });
    assert.equal(f.model.localStarts.length, 1);
    f.player.dispose();
  });
  it("rejects duplicate, out-of-order, wrong-view and retired-open samples while allowing a new open's sequence", () => {
    const f = fixture(); f.player.open(); const old = f.session(); f.status();
    f.state({ sequence: 5, playing: true, position: 60 });
    f.state({ sequence: 4, position: 1 }); f.state({ sequence: 5, position: 2 });
    f.state({ sequence: 6 }, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    assert.equal(f.model.states.length, 1);
    f.status("closed");
    assert.equal(f.model.closed.length, 1);
    assert.equal(f.model.closed[0].playing, false);
    f.state({ sequence: 6 }, old);
    assert.equal(f.player.open(), true); const fresh = f.session();
    assert.notEqual(fresh, old);
    f.status("ready", old); f.state({ sequence: 99, playing: true }, old);
    assert.equal(f.player.isReady(), false);
    f.status("ready", fresh); f.state({ sequence: 1, position: 12 }, fresh);
    assert.equal(f.model.states.length, 2);
    f.status("closed", old);
    assert.equal(f.player.isReady(), true);
    assert.equal(f.model.closed.length, 1);
    f.player.dispose();
  });
  it("closes on hidden without resuming or opening when returning; scope and page nonce guard every later callback", () => {
    const f = fixture(); f.player.open(); f.status(); f.state({ playing: true, position: 10, sequence: 1 });
    f.model.now += 2500;
    f.model.visible = false; f.documentEvents.dispatchEvent(new Event("visibilitychange"));
    assert.equal(f.model.closed[0].position, 12.5);
    assert.equal(f.player.isReady(), false);
    const count = f.model.sent.length;
    f.model.visible = true; f.documentEvents.dispatchEvent(new Event("visibilitychange"));
    assert.equal(f.model.sent.length, count);
    f.player.open(); f.status(); f.model.token = "b".repeat(32);
    assert.equal(f.player.apply({ playing: false, position: 5, rate: 1 }), false);
    f.state({ sequence: 10, position: 100 });
    assert.equal(f.model.states.length, 1);
    f.player.dispose();
    assert.equal(f.model.sent.length, count + 1, "cleanup never sends an old session using a replacement page token");
    const g = fixture(); g.player.open(); g.status(); g.model.current = false;
    g.state({ playing: true, sequence: 1 });
    assert.equal(g.model.states.length, 0);
    assert.equal(g.player.open(), false);
    g.player.dispose();
    assert.equal(new URL(g.model.sent.at(-1)!).searchParams.get("action"), "close", "old scope still closes its own native overlay");
  });
  it("marks unsupported honestly, ignores state before readiness, and removes listeners on cleanup", () => {
    const f = fixture(); f.player.open();
    f.state({ sequence: 1, playing: true });
    assert.equal(f.model.states.length, 0);
    f.status("unsupported"); assert.equal(f.player.isReady(), false);
    assert.equal(f.player.apply({ playing: true, position: 0, rate: 1 }), false);
    f.status("ready"); f.player.dispose();
    const count = f.model.status.length;
    f.status("ready"); f.state({ sequence: 2, playing: true });
    assert.equal(f.model.status.length, count);
    assert.equal(f.model.states.length, 0);
    assert.equal(f.model.closed.length, 0, "unmount must not dispatch into a new room");
  });
  it("clears terminal failures so retry opens a fresh view and retains the native failure reason", () => {
    const f = fixture(); f.player.open(); const old = f.session(); f.status("error");
    assert.equal(f.player.isReady(), false);
    assert.equal(f.model.status.at(-1), "error");
    assert.equal(f.model.closed.length, 1);
    assert.equal(f.player.open(), true);
    assert.notEqual(f.session(), old);
    f.events.dispatchEvent(Object.assign(new Event("adse-site-watch-status"), { detail: { session: f.session(), status: "closed", message: "Bu telefonda oynatıcı desteklenmiyor." } }));
    assert.equal(f.model.messages.at(-1), "Bu telefonda oynatıcı desteklenmiyor.");
    f.player.dispose();
  });
  it("bounds a missing native acknowledgement and catches unavailable UUID generation without disabling retry", () => {
    const f = fixture(); f.model.failSession = true;
    assert.doesNotThrow(() => assert.equal(f.player.open(), false));
    assert.equal(f.model.status.at(-1), "error");
    assert.equal(f.model.sent.length, 0);
    f.model.failSession = false; f.player.open(); const old = f.session();
    assert.equal(f.timers.size, 1); f.timeout();
    assert.equal(f.model.status.at(-1), "error");
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("action"), "close");
    assert.equal(f.timers.size, 0);
    f.status("ready", old); assert.equal(f.player.isReady(), false);
    f.player.open(); assert.notEqual(f.session(), old);
    f.status("opening"); assert.equal(f.timers.size, 0, "native acknowledgement leaves its separate player-readiness timeout in charge");
    f.player.dispose(); assert.equal(f.timers.size, 0);
    const g = fixture(); g.player.open(); g.player.dispose(); const count = g.model.status.length;
    g.timeout(); assert.equal(g.model.status.length, count);
  });
  it("rejects malformed native data and out-of-range commands without navigation", () => {
    const base = { session: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", sequence: 1, playing: false, position: 0, rate: 1 };
    assert.ok(parseNativeSiteWatchState(base));
    const localOnly = parseNativeSiteWatchState({ ...base, fullscreen: true, volume: 0.5 });
    assert.deepEqual(localOnly, { ...base, volume: 0.5 }, "local volume is read back without accepting fullscreen as shared state");
    for (const change of [{ position: NaN }, { position: 86400.001 }, { position: -1 }, { rate: 4 }, { rate: 0.24 }, { playing: 1 }, { sequence: 0 }, { sequence: 1.5 }, { session: "javascript:bad" }, { initial: "yes" }]) assert.equal(parseNativeSiteWatchState({ ...base, ...change }), null);
    assert.equal(parseNativeSiteWatchStatus({ session: base.session, status: "ready", message: "x".repeat(321) }), null);
    assert.equal(parseNativeSiteWatchStatus({ session: base.session, status: "synced", message: "" }), null);
    const f = fixture(); f.player.open(); f.status(); const count = f.model.sent.length;
    assert.equal(f.player.apply({ playing: false, position: 86401, rate: 1 }), false);
    assert.equal(f.player.apply({ playing: true, position: 1, rate: Infinity }), false);
    assert.equal(f.model.sent.length, count);
    f.player.dispose();
  });
});

describe("inline native player presentation", () => {
  const geometry = (): NativeSiteLayout => ({ x: 20, y: 100, width: 320, height: 180, clipX: 20, clipY: 100, clipWidth: 320, clipHeight: 180, viewportWidth: 360, viewportHeight: 700, visible: true, canControl: true });

  it("advertises inline playback only on a finite Android 2.9 or newer runtime", () => {
    for (const ua of ["ADSEAndroid/2.9", "Android ADSEAndroid/2.9.0", "ADSEAndroid/2.10 ADSEDistribution/Play", "ADSEAndroid/3.0"]) assert.equal(supportsInlineNativeSiteWatch(ua), true);
    for (const ua of ["ADSEAndroid/2.8", "ADSEAndroid/2.9-beta", "ADSEAndroidish/2.9", "ADSEAndroid/999999999999999999999999.0", "Chrome/150 Android"]) assert.equal(supportsInlineNativeSiteWatch(ua), false);
  });

  it("clips a partially scrolled player against the viewport and sheet scroll area", () => {
    const result = clipNativeSiteSlot({ x: 10, y: -40, width: 320, height: 180 }, { x: 0, y: 0, width: 360, height: 700 }, [{ x: 20, y: 80, width: 300, height: 500 }], false);
    assert.deepEqual(result, { x: 10, y: -40, width: 320, height: 180, clipX: 20, clipY: 80, clipWidth: 300, clipHeight: 60, viewportWidth: 360, viewportHeight: 700, visible: true, canControl: false });
    assert.equal(validNativeSiteLayout(result), true);
    for (const rect of [{ x: 0, y: 800, width: 320, height: 180 }, { x: Infinity, y: 0, width: 320, height: 180 }]) {
      const hidden = clipNativeSiteSlot(rect, { x: 0, y: 0, width: 360, height: 700 }, [], true);
      assert.equal(hidden.visible, false);
      assert.equal(hidden.width, 0);
      assert.equal(validNativeSiteLayout(hidden), true);
    }
    assert.equal(validNativeSiteLayout({ ...geometry(), clipHeight: 700 }), false);
    assert.equal(validNativeSiteLayout({ ...geometry(), extra: "not a layout capability" }), false);
    assert.equal(validNativeSiteLayout({ ...geometry(), canControl: "yes" }), false);
  });

  it("waits for the native session ACK, deduplicates layout, and force-resends after presentation changes", () => {
    const f = fixture(); f.model.inline = true;
    f.player.layout(geometry()); f.player.open();
    assert.equal(f.model.layouts.length, 0, "layout cannot race ahead of the open URI on another bridge");
    f.status("opening", f.session(), { presentation: "page" });
    assert.equal(f.model.layouts.length, 1);
    assert.deepEqual(Object.keys(f.model.layouts[0]).sort(), ["session", "token", ...Object.keys(geometry())].sort());
    assert.equal(f.model.layouts[0].session, f.session());
    assert.equal(f.model.layouts[0].token, token);
    f.player.layout(geometry());
    assert.equal(f.model.layouts.length, 1);
    f.status("ready", f.session(), { presentation: "player", duration: 7200, volume: 0.35 });
    assert.equal(f.model.layouts.length, 2, "new native presentation gets a fresh placement even when coordinates match");
    assert.equal(f.player.getDuration(), 7200);
    assert.equal(f.player.getVolume(), 0.35);
    assert.equal(f.player.getPresentation(), "player");
    f.state({ playing: true, duration: 7200, volume: 0.2 });
    assert.deepEqual(Object.keys(f.model.states[0]).sort(), ["playing", "position", "rate"]);
    assert.equal(f.player.getVolume(), 0.2);
    assert.equal(f.player.setVolume(0.6), true);
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.has("unmute"), false);
    assert.equal(f.player.setVolume(0.6, true), true);
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("unmute"), "1");
    assert.equal(f.player.fullscreen(), true);
    assert.equal(new URL(f.model.sent.at(-1)!).searchParams.get("action"), "fullscreen");
    f.model.current = false;
    assert.equal(f.player.layout({ ...geometry(), y: 120, clipY: 120 }), false);
    f.player.dispose();
    assert.equal(f.model.layouts.at(-1)!.visible, false, "the old session can hide only its own native surface on cleanup");
    assert.equal(f.model.layouts.at(-1)!.session, f.session());
    const count = f.model.layouts.length;
    assert.equal(f.player.layout(geometry()), false);
    assert.equal(f.model.layouts.length, count);
  });

  it("routes fullscreen host controls through playback publication and rejects stale, viewer or malformed controls", () => {
    const f = fixture(); f.model.inline = true; f.player.open(); f.status("ready", f.session(), { presentation: "fullscreen" }); f.state({ playing: true, position: 20 });
    f.model.states.length = 0;
    const event = (value: unknown) => f.events.dispatchEvent(Object.assign(new Event("adse-site-watch-control"), { detail: value }));
    const sent = f.model.sent.length;
    event({ session: f.session(), action: "toggle" });
    assert.deepEqual(f.model.states.at(-1), { playing: false, position: 20, rate: 1 });
    event({ session: f.session(), action: "seek", position: 120 });
    assert.deepEqual(f.model.states.at(-1), { playing: true, position: 120, rate: 1 });
    event({ session: f.session(), action: "rate", rate: 1.5 });
    assert.deepEqual(f.model.states.at(-1), { playing: true, position: 20, rate: 1.5 });
    assert.equal(f.model.sent.length, sent, "native controls do not directly play or seek before the host publisher applies its state");
    const count = f.model.states.length;
    f.model.canControl = false; event({ session: f.session(), action: "toggle" }); event({ session: f.session(), action: "rate", rate: 2 }); f.model.canControl = true;
    for (const value of [{ session: f.session(), action: "rate", rate: 3 }, { session: f.session(), action: "rate", rate: NaN }, { session: f.session(), action: "rate", rate: 1.5, position: 4 }]) event(value);
    for (const value of [{ session: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", action: "toggle" }, { session: f.session(), action: "toggle", position: 4 }, { session: f.session(), action: "seek", position: NaN }, { session: f.session(), action: "seek", position: 86401 }]) event(value);
    assert.equal(f.model.states.length, count);
    f.player.dispose(); event({ session: f.session(), action: "toggle" });
    assert.equal(f.model.states.length, count);
  });

  it("allows a ready host or viewer to request sync without granting transport authority", () => {
    const f = fixture(); f.model.inline = true; f.player.open();
    const event = (value: unknown = { session: f.session(), action: "sync" }) => f.events.dispatchEvent(Object.assign(new Event("adse-site-watch-control"), { detail: value }));
    event(); f.status(); event();
    assert.equal(f.model.syncs, 0, "sync cannot replace this phone's first real Play");
    f.state({ playing: true }); f.model.states.length = 0;
    const sent = f.model.sent.length;
    event(); f.model.canControl = false; event();
    assert.equal(f.model.syncs, 2);
    event({ session: f.session(), action: "sync", rate: 2 });
    event({ session: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", action: "sync" });
    f.model.token = "b".repeat(32); event(); f.model.token = token;
    f.model.visible = false; event(); f.model.visible = true;
    f.model.current = false; event(); f.model.current = true;
    f.model.inline = false; event(); f.model.inline = true;
    assert.equal(f.model.syncs, 2);
    assert.equal(f.model.states.length, 0, "sync requests never publish a local playback change");
    assert.equal(f.model.sent.length, sent, "sync requests never directly issue native transport commands");
    f.player.dispose(); event();
    assert.equal(f.model.syncs, 2);
  });

  it("rejects invalid local media metadata without accepting shared volume or fullscreen fields", () => {
    const base = { session: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", sequence: 1, playing: false, position: 0, rate: 1 };
    for (const invalid of [{ duration: NaN }, { duration: 86401 }, { volume: -0.01 }, { volume: 1.01 }]) {
      assert.equal(parseNativeSiteWatchState({ ...base, ...invalid }), null);
      assert.equal(parseNativeSiteWatchStatus({ session: base.session, status: "ready", message: "", ...invalid }), null);
    }
    assert.equal(parseNativeSiteWatchStatus({ session: base.session, status: "ready", message: "", presentation: "floating-other-app" }), null);
  });

  it("tracks sheet clipping and modal occlusion with one animation frame, then disconnects every observer", () => {
    const originalResize = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
    const originalMutation = Object.getOwnPropertyDescriptor(globalThis, "MutationObserver");
    const observers: Array<{ callback: () => void; disconnected: boolean }> = [];
    class Observer {
      disconnected = false;
      constructor(public callback: () => void) { observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    }
    Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: Observer });
    Object.defineProperty(globalThis, "MutationObserver", { configurable: true, value: Observer });
    try {
      const frames = new Map<number, FrameRequestCallback>(); let frameId = 0;
      const doc = Object.assign(new EventTarget(), { visibilityState: "visible", documentElement: {} });
      const view = Object.assign(new EventTarget(), { innerWidth: 360, innerHeight: 700,
        visualViewport: Object.assign(new EventTarget(), { width: 360, height: 700, offsetLeft: 0, offsetTop: 0, scale: 1 }),
        requestAnimationFrame(callback: FrameRequestCallback) { frames.set(++frameId, callback); return frameId; },
        cancelAnimationFrame(id: number) { frames.delete(id); },
        getComputedStyle(element: unknown) { return { opacity: "1", display: "block", visibility: "visible", overflowX: "visible", overflowY: element === parent ? "auto" : "visible" }; },
      });
      const parent = { parentElement: null, hasAttribute: () => false, clientLeft: 0, clientTop: 0, clientWidth: 320, clientHeight: 400,
        getBoundingClientRect: () => ({ x: 20, y: 100, width: 320, height: 400 }) };
      const slot = { ownerDocument: doc, isConnected: true, parentElement: parent, hasAttribute: () => false,
        getClientRects: () => [{}], getBoundingClientRect: () => ({ x: 20, y: 60, width: 320, height: 180 }), contains: () => false };
      let hit: unknown = slot;
      Object.assign(doc, { defaultView: view, elementFromPoint: () => hit });
      const sent: NativeSiteLayout[] = [];
      const tracking = observeNativeSiteSlot(slot as unknown as HTMLElement, value => sent.push(value), () => false);
      const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(0)); };
      tracking.refresh(); doc.dispatchEvent(new Event("scroll")); view.dispatchEvent(new Event("resize")); observers.forEach(observer => observer.callback());
      assert.equal(frames.size, 1, "scroll/resize/mutation updates coalesce before measuring");
      flush();
      assert.equal(sent[0].visible, true);
      assert.equal(sent[0].clipY, 100, "native video cannot paint over the sheet header above its scrolling content");
      assert.equal(sent[0].clipHeight, 140);
      assert.equal(sent[0].canControl, false);
      hit = { role: "dialog", backdrop: true }; observers[1].callback(); flush();
      assert.equal(sent.at(-1)!.visible, false, "a new modal's backdrop occludes the native sibling view");
      tracking.refresh();
      const staleFrame = [...frames.values()][0];
      tracking.dispose();
      assert.equal(frames.size, 0);
      assert.ok(observers.every(observer => observer.disconnected));
      assert.equal(sent.at(-1)!.visible, false);
      const count = sent.length;
      staleFrame(0); doc.dispatchEvent(new Event("scroll")); view.dispatchEvent(new Event("resize"));
      assert.equal(frames.size, 0);
      assert.equal(sent.length, count, "old callbacks cannot measure or redisplay an unmounted slot");
    } finally {
      if (originalResize) Object.defineProperty(globalThis, "ResizeObserver", originalResize); else Reflect.deleteProperty(globalThis, "ResizeObserver");
      if (originalMutation) Object.defineProperty(globalThis, "MutationObserver", originalMutation); else Reflect.deleteProperty(globalThis, "MutationObserver");
    }
  });
});
