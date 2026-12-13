import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const first = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const room = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const video = { kind: "youtube", url: "https://www.youtube.com/watch?v=M7lc1UVf-VE", videoId: "M7lc1UVf-VE" };
const otherVideo = { kind: "video", url: "https://example.org/other.mp4" };
const root = fileURLToPath(new URL("../../", import.meta.url));
const code = (await build({
  absWorkingDir: root, entryPoints: ["src/hooks/useWatchTogether.ts"], bundle: true, write: false,
  platform: "node", format: "cjs", logLevel: "silent",
  alias: { "@": path.join(root, "src"), "@shared": path.join(root, "../shared") },
  plugins: [{ name: "watch-hook-fixture", setup(builder) {
    builder.onResolve({ filter: /^(react|@\/services\/cloudService|@\/utils\/cloudEpoch)$/ }, args => ({ path: args.path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "react"
      ? "export const { useState, useRef, useCallback, useEffect } = globalThis.fixtureReact;"
      : args.path.endsWith("cloudEpoch") ? "export const newPresenceInstanceId = () => globalThis.fixtureNewId();"
        : "export const sendRoomWatch = (...args) => globalThis.fixtureSend(...args); export const subscribeRoomWatch = (...args) => globalThis.fixtureSubscribe(...args); export class WatchTransportError extends Error { constructor(code) { super('İzleme bağlantısı hazır değil.'); this.code=code; } }" }));
  } }],
})).outputFiles[0].text;

function harness() {
  let now = 0;
  let timerId = 0;
  const timers = new Map<number, { at: number; delay: number | null; fn: () => void }>();
  const clients: any[] = [];
  const outbox: { source: any; roomId: string; message: any }[] = [];
  const sent: { source: any; roomId: string; message: any }[] = [];
  function timer(fn: () => void, delay: number, interval = false) {
    const id = ++timerId; timers.set(id, { at: now + delay, delay: interval ? delay : null, fn }); return id;
  }
  const clone = (value: unknown) => JSON.parse(JSON.stringify(value));
  function flush() { for (const client of clients) client.render(); }
  function advance(milliseconds: number) {
    const target = now + milliseconds;
    let count = 0;
    while (true) {
      const next = [...timers.entries()].filter(([, value]) => value.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      assert.ok(++count < 500, "timer loop must stay bounded");
      now = next[1].at;
      if (next[1].delay === null) timers.delete(next[0]); else next[1].at += next[1].delay;
      next[1].fn(); flush();
    }
    now = target; flush();
  }
  function deliver() {
    let count = 0;
    while (outbox.length) {
      assert.ok(++count < 100, "viewer sync must not cause an echo loop");
      const packet = outbox.shift()!;
      for (const client of clients) {
        if (client === packet.source || !client.connected || client.subscription?.roomId !== packet.roomId) continue;
        if (client.document.visibilityState !== "visible" && packet.message.type !== "watch-leave") continue;
        client.subscription.message(clone(packet.message));
      }
      flush();
    }
  }
  function peer(id: string, partner: "adil" | "sevgi") {
    let cursor = 0;
    let dirty = true;
    let mounted = true;
    let serial = 0;
    let effects: (() => void)[] = [];
    const slots: any[] = [];
    const docListeners = new Map<string, () => void>();
    const windowListeners = new Map<string, () => void>();
    const client: any = { connected: true, subscription: null, value: null, options: { enabled: true, roomId: room, userId: id, partner } };
    client.document = { visibilityState: "visible", addEventListener: (name: string, fn: () => void) => docListeners.set(name, fn), removeEventListener: (name: string) => docListeners.delete(name) };
    const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((value, index) => value === b[index]);
    const react = {
      useState(initial: any) {
        const index = cursor++;
        slots[index] ??= { value: typeof initial === "function" ? initial() : initial };
        return [slots[index].value, (value: any) => { const next = typeof value === "function" ? value(slots[index].value) : value; if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; } }];
      },
      useRef(initial: any) { const index = cursor++; slots[index] ??= { value: { current: initial } }; return slots[index].value; },
      useCallback(fn: any, deps: any[]) { const index = cursor++; if (!slots[index] || !same(slots[index].deps, deps)) slots[index] = { value: fn, deps }; return slots[index].value; },
      useEffect(fn: () => any, deps: any[]) {
        const index = cursor++;
        if (slots[index] && same(slots[index].deps, deps)) return;
        const previous = slots[index]?.cleanup;
        slots[index] = { deps, effect: true };
        effects.push(() => { previous?.(); slots[index].cleanup = fn(); });
      },
    };
    const module = { exports: {} as any };
    const context = vm.createContext({
      module, exports: module.exports, fixtureReact: react,
      fixtureNewId: () => serial++ === 0 ? id : `${partner === "adil" ? "dddddddd" : "eeeeeeee"}-0000-4000-8000-${String(serial).padStart(12, "0")}`,
      fixtureSubscribe: (roomId: string, message: any, connection: any) => { const subscription = { roomId, message, connection }; client.subscription = subscription; connection("connected"); return () => { if (client.subscription === subscription) client.subscription = null; }; },
      fixtureSend: async (roomId: string, message: any) => {
        if (!client.connected) throw new Error("offline");
        const packet = { source: client, roomId, message: clone(message) }; sent.push(packet); outbox.push(packet);
        if (client.deferSends) return new Promise((resolve, reject) => client.pendingSends.push({ message: clone(message), resolve, reject }));
      },
      Date: class extends Date { static now() { return now; } },
      setTimeout: (fn: () => void, delay: number) => timer(fn, delay), clearTimeout: (id: number) => timers.delete(id),
      document: client.document,
      window: {
        setInterval: (fn: () => void, delay: number) => timer(fn, delay, true), clearInterval: (id: number) => timers.delete(id),
        addEventListener: (name: string, fn: () => void) => windowListeners.set(name, fn), removeEventListener: (name: string) => windowListeners.delete(name),
      }, URL, Error,
    });
    vm.runInContext(code, context);
    client.render = () => {
      if (!mounted) return;
      let count = 0;
      while (dirty) {
        assert.ok(++count < 30, "render loop must settle");
        dirty = false; cursor = 0; effects = [];
        client.value = module.exports.useWatchTogether(client.options);
        for (const effect of effects) effect();
      }
    };
    client.connection = (status: string) => { client.connected = status === "connected"; client.subscription.connection(status); flush(); };
    client.visibility = (visible: boolean) => { client.document.visibilityState = visible ? "visible" : "hidden"; docListeners.get("visibilitychange")?.(); flush(); };
    client.background = () => { windowListeners.get("adse-app-hidden")?.(); flush(); };
      client.resume = () => { windowListeners.get("adse-app-resumed")?.(); flush(); };
    client.defer = () => { client.deferSends = true; client.pendingSends = []; };
    client.switchRoom = (roomId: string, userId = id) => { client.options = { ...client.options, roomId, userId }; dirty = true; flush(); };
    client.unmount = () => { mounted = false; for (const slot of slots) if (slot?.effect) slot.cleanup?.(); };
    clients.push(client); flush();
    return client;
  }
  return { peer, advance, deliver, flush, sent, outbox, inject(client: any, payload: unknown) { client.subscription.message(clone(payload)); flush(); } };
}

describe("host-led two-peer watch sessions", () => {
  it("lets the sharer control while viewer sync and local control attempts never publish a state", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200);
    await host.value.shareSource(video); h.deliver();
    assert.equal(host.value.isHost, true); assert.equal(viewer.value.isHost, false);
    assert.equal(viewer.value.hostPresent, true); assert.equal(viewer.value.canShare, false);
    await host.value.updatePlayback(true, 41, 1.5); h.deliver();
    assert.equal(viewer.value.snapshot.position, 41); assert.equal(viewer.value.snapshot.rate, 1.5);
    const before = h.sent.filter(packet => packet.source === viewer && packet.message.type === "watch-state").length;
    await assert.rejects(viewer.value.updatePlayback(false, 3), /yöneticisinde/);
    await assert.rejects(viewer.value.shareSource(otherVideo), /yöneticisi/);
    await viewer.value.requestSync(); h.deliver();
    assert.equal(h.sent.filter(packet => packet.source === viewer && packet.message.type === "watch-state").length, before);
    const attempted = { version: 2, serial: 1000, type: "watch-state", from: second, userId: second, partner: "sevgi", snapshot: { ...viewer.value.snapshot, sessionId: "viewer-attempt", controllerId: second, hostId: second, hostUserId: second, hostPartner: "sevgi", revision: 9999, position: 4 } };
    h.advance(1600); h.inject(host, attempted); h.inject(viewer, { ...attempted, from: "unknown-peer" });
    assert.equal(host.value.snapshot.position, 41); assert.equal(viewer.value.snapshot.position, 41);
    await host.value.updatePlayback(false, 58); h.deliver();
    assert.equal(viewer.value.snapshot.playing, false); assert.equal(viewer.value.snapshot.position, 58);
  });

  it("accepts only the opener’s playback for public pages and direct streams, with either partner as opener", async () => {
    for (const source of [{ kind: "site", url: "https://player.example.org/watch?id=123" }, { kind: "video", url: "https://video.example.org/film.m3u8" }]) {
      for (const reverse of [false, true]) {
        const h = harness();
        const peers = [h.peer(first, "adil"), h.peer(second, "sevgi")];
        const [opener, follower] = reverse ? peers.reverse() : peers;
        h.deliver(); h.advance(1200);
        await opener.value.shareSource(source); h.deliver();
        assert.deepEqual(JSON.parse(JSON.stringify(follower.value.snapshot.source)), source);
        for (const [playing, cursor, rate] of [[true, 3, 1], [true, 45, 1.5], [false, 47, 1.5], [true, 15, 1]]) {
          await Promise.all([opener.value.updatePlayback(playing, cursor, rate),
            assert.rejects(follower.value.updatePlayback(!playing, 88, 2), /yöneticisinde/)]);
          h.deliver();
          const state = follower.value.snapshot;
          assert.deepEqual([state.playing, state.position, state.rate], [playing, cursor, rate]);
        }
        assert.equal(h.sent.filter(p => p.source === follower && p.message.type === "watch-state").length, 0);
        assert.equal(follower.value.canShare, false);
      }
    }
  });

  it("converges simultaneous initial shares and ignores delayed old sessions after a host replacement", async () => {
    const h = harness(); const a = h.peer(first, "adil"); const b = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200);
    await a.value.shareSource(video); await b.value.shareSource(otherVideo); h.deliver();
    assert.equal(a.value.snapshot.hostId, second); assert.equal(b.value.snapshot.hostId, second);
    assert.equal(a.value.isHost, false); assert.equal(b.value.isHost, true);
    const retired = JSON.parse(JSON.stringify(b.value.snapshot));
    await b.value.shareSource(video); h.deliver();
    const currentSession = a.value.snapshot.sessionId;
    h.inject(a, { version: 2, serial: 1000, type: "watch-state", from: second, userId: second, partner: "sevgi", snapshot: { ...retired, revision: 99999 } });
    assert.equal(a.value.snapshot.sessionId, currentSession);
    h.inject(a, { version: 2, serial: 1001, type: "watch-leave", from: second, userId: second, partner: "sevgi", sessionId: retired.sessionId });
    assert.equal(a.value.hostPresent, true, "an old session's delayed leave cannot remove the new session host");
    h.inject(a, { version: 2, serial: 1002, type: "watch-hello", from: second, userId: first, partner: "adil" });
    assert.equal(a.value.hostPresent, true, "a changed peer identity cannot poison the known host's presence");
  });

  it("does not reopen host election when an established host changes the video", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver(); h.advance(1600);
    await host.value.shareSource(otherVideo); h.deliver();
    const established = JSON.parse(JSON.stringify(host.value.snapshot));
    const foreign = { ...established, sessionId: "foreign-session", controllerId: second, hostId: second, hostUserId: second, hostPartner: "sevgi", revision: 99999 };
    h.inject(host, { version: 2, serial: 1000, type: "watch-state", from: second, userId: second, partner: "sevgi", snapshot: foreign });
    assert.equal(host.value.snapshot.sessionId, established.sessionId);
    assert.equal(host.value.isHost, true);
  });

  it("pauses when the host leaves, gives no automatic ownership and allows an explicit new share", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver();
    await host.value.updatePlayback(true, 20); h.deliver(); h.advance(500);
    const previous = JSON.parse(JSON.stringify(viewer.value.snapshot));
    host.visibility(false); h.deliver();
    assert.equal(viewer.value.hostPresent, false); assert.equal(viewer.value.snapshot.playing, false);
    assert.equal(viewer.value.isHost, false); assert.equal(viewer.value.canShare, true);
    await assert.rejects(viewer.value.updatePlayback(true, 30), /yöneticisinde/);
    await viewer.value.shareSource(otherVideo); h.deliver();
    assert.equal(viewer.value.isHost, true);
    h.inject(viewer, { version: 2, serial: 1000, type: "watch-state", from: first, userId: first, partner: "adil", snapshot: { ...previous, revision: 99999 } });
    assert.equal(viewer.value.snapshot.hostId, second);
  });

  it("retains the owner across a short reconnect and times out a vanished host without promotion", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver();
    await host.value.updatePlayback(true, 12); h.deliver();
    viewer.connection("error"); h.advance(500); viewer.connection("connected");
    assert.equal(viewer.value.isHost, false); assert.equal(viewer.value.canShare, false);
    h.deliver(); assert.equal(viewer.value.hostPresent, true);
    host.connection("error"); h.advance(30000); h.deliver();
    assert.equal(viewer.value.hostPresent, false); assert.equal(viewer.value.snapshot.playing, false);
    assert.equal(viewer.value.isHost, false); assert.equal(viewer.value.canShare, true);
  });

  it("rejects reordered states and hellos after host leave while allowing a genuine resume", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver();
    await host.value.updatePlayback(true, 21); h.deliver();
    const priorState = h.sent.filter(packet => packet.source === host && packet.message.type === "watch-state").at(-1)!.message;
    const priorHello = h.sent.find(packet => packet.source === host && packet.message.type === "watch-hello")!.message;
    host.background(); h.deliver();
    const leaveIndex = h.sent.length;
    h.inject(viewer, priorState); h.inject(viewer, priorHello);
    assert.equal(viewer.value.hostPresent, false); assert.equal(viewer.value.snapshot.playing, false);
    await viewer.value.requestSync(); h.deliver(); h.advance(5000); h.deliver();
    assert.equal(h.sent.slice(leaveIndex).filter(packet => packet.source === host && packet.message.type !== "watch-leave").length, 0,
      "native background must stop host responses even before document.visibility changes");
    host.visibility(true); h.deliver();
    assert.equal(viewer.value.hostPresent, true); assert.equal(viewer.value.snapshot.playing, false);
    await host.value.updatePlayback(true, 22); h.deliver();
    assert.equal(viewer.value.snapshot.playing, true);
  });

  it("recovers from a native pause without a browser visibility event, without replaying the film", async () => {
    const h = harness(), host = h.peer(first, "adil"), viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver();
    await host.value.updatePlayback(true, 16); h.deliver();
    host.background(); h.deliver();
    assert.equal(viewer.value.hostPresent, false);
    host.resume(); h.deliver();
    assert.equal(viewer.value.hostPresent, true);
    assert.equal(viewer.value.snapshot.playing, false);
    const count = h.sent.length;
    host.resume(); h.deliver();
    assert.equal(h.sent.length, count);
    await host.value.updatePlayback(true, 17); h.deliver();
    assert.equal(viewer.value.snapshot.playing, true);
  });

  it("ignores old collaborative packets and stale room callbacks after an identity change", async () => {
    const h = harness(); const host = h.peer(first, "adil"); const viewer = h.peer(second, "sevgi");
    h.deliver(); h.advance(1200); await host.value.shareSource(video); h.deliver();
    const snapshot = JSON.parse(JSON.stringify(viewer.value.snapshot));
    const oldCallback = viewer.subscription.message;
    h.inject(viewer, { version: 1, type: "watch-state", from: first, userId: first, partner: "adil", snapshot: { ...snapshot, revision: 9999 } });
    assert.equal(viewer.value.snapshot.revision, snapshot.revision);
    const previousInstance = viewer.value.instanceId;
    viewer.switchRoom("ffffffff-ffff-4fff-8fff-ffffffffffff");
    oldCallback({ version: 2, serial: 1000, type: "watch-state", from: first, userId: first, partner: "adil", snapshot }); h.flush();
    assert.equal(viewer.value.snapshot, null); assert.equal(viewer.value.isHost, false);
    assert.notEqual(viewer.value.instanceId, previousInstance, "a new scope cannot reuse a departed peer's serial/identity");
  });

  it("clears a failed ACK only with a newer successful send and ignores an older late failure", async () => {
    const h = harness(); const client = h.peer(first, "adil"); h.advance(1200);
    await client.value.requestSync(); h.flush(); client.defer();
    const firstSend = client.value.requestSync(); const firstFailure = assert.rejects(firstSend, /first failure/);
    client.pendingSends[0].reject(new Error("first failure")); await firstFailure; h.flush();
    assert.equal(client.value.error, "first failure");
    const lateSend = client.value.requestSync(); const lateFailure = assert.rejects(lateSend, /late failure/);
    const newSend = client.value.requestSync(); client.pendingSends[2].resolve(); await newSend; h.flush();
    assert.equal(client.value.error, null);
    client.pendingSends[1].reject(new Error("late failure")); await lateFailure; h.flush();
    assert.equal(client.value.error, null, "an old error cannot overwrite a newer ACK");
  });

  it("keeps a newer send failure when an older pending send later succeeds", async () => {
    const h = harness(); const client = h.peer(first, "adil"); h.advance(1200);
    await client.value.requestSync(); h.flush(); client.defer();
    const oldSend = client.value.requestSync();
    const newSend = client.value.requestSync(); const failed = assert.rejects(newSend, /new failure/);
    client.pendingSends[1].reject(new Error("new failure")); await failed; h.flush();
    assert.equal(client.value.error, "new failure");
    client.pendingSends[0].resolve(); await oldSend; h.flush(); assert.equal(client.value.error, "new failure");
    const recovered = client.value.requestSync(); client.pendingSends[2].resolve(); await recovered; h.flush();
    assert.equal(client.value.error, null);
  });

  it("ignores pending send outcomes from a retired connection or room", async () => {
    const h = harness(); const client = h.peer(first, "adil"); h.advance(1200);
    await client.value.requestSync(); h.flush(); client.defer();
    const oldSend = client.value.requestSync(); const oldFailure = assert.rejects(oldSend, /old socket/);
    client.connection("error"); client.connection("connected");
    client.pendingSends[0].reject(new Error("old socket")); await oldFailure; h.flush();
    assert.equal(client.value.error, null, "reconnected room must ignore an old socket timeout before its new ACK");
    client.pendingSends[1].resolve(); await Promise.resolve(); await Promise.resolve(); h.flush();
    h.advance(1200);
    const previousRoomSend = client.value.requestSync(); const roomFailure = assert.rejects(previousRoomSend, /previous room/);
    const pending = client.pendingSends.at(-1);
    client.switchRoom("ffffffff-ffff-4fff-8fff-ffffffffffff");
    pending.reject(new Error("previous room")); await roomFailure; h.flush();
    assert.equal(client.value.error, null); assert.equal(client.value.snapshot, null);
  });
});
