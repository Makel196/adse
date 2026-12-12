import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createNativeSiteWatchController, parseNativeSiteWatchState, parseNativeSiteWatchStatus, supportsNativeSiteWatch } from "../services/nativeSiteWatchService";

const film = "https://www.hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/";
const token = "a".repeat(32);
function fixture() {
  const model = { visible: true, current: true, token, supported: true, now: 1000, next: 0, failSession: false, sent: [] as string[], status: [] as string[], messages: [] as string[], states: [] as any[], localStarts: [] as any[], closed: [] as any[] };
  const events = new EventTarget();
  const documentEvents = new EventTarget();
  const timers = new Map<number, () => void>(); let timerId = 0;
  const player = createNativeSiteWatchController({
    url: film, isCurrent: () => model.current,
    onStatus: (status, message) => { model.status.push(status); model.messages.push(message); },
    onState: state => model.states.push(state), onLocalStart: state => model.localStarts.push(state), onClosed: state => model.closed.push(state),
  }, {
    events, documentEvents, visible: () => model.visible, token: () => model.token, supported: () => model.supported,
    newSession: () => { if (model.failSession) throw new Error("Unavailable randomUUID"); return `aaaaaaaa-aaaa-4aaa-8aaa-${String(++model.next).padStart(12, "0")}`; },
    send: uri => model.sent.push(uri), now: () => model.now,
    setTimer: callback => { const id = ++timerId; timers.set(id, callback); return id; }, clearTimer: id => { timers.delete(id as number); },
  });
  const fire = (name: string, detail: unknown) => events.dispatchEvent(Object.assign(new Event(name), { detail }));
  const session = () => new URL(model.sent.findLast(uri => uri.includes("action=open"))!).searchParams.get("session")!;
  const status = (value = "ready", id = session()) => fire("adse-site-watch-status", { session: id, status: value, message: value });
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
    assert.deepEqual(localOnly, base, "screen size and volume never become shared playback fields");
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
