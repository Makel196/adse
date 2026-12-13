import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  parseWatchEnvelope, parseWatchSource, shouldAcceptWatchSnapshot, watchPosition,
  type WatchSnapshot,
} from "./watchTogether";

const video = "M7lc1UVf-VE";
const first = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function snapshot(changes: Partial<WatchSnapshot> = {}): WatchSnapshot {
  return {
    sessionId: "session-one", source: parseWatchSource(`https://youtu.be/${video}`),
    playing: true, position: 60, rate: 1, revision: 2, controllerId: first, hostId: first, hostUserId: first, hostPartner: "adil",
    receivedAt: 1000, sequence: 3, ...changes,
  };
}
const wire = (state: unknown = snapshot()) => ({ version: 2, serial: 1, type: "watch-state", from: first, userId: first, partner: "adil", snapshot: state });

describe("private shared watching", () => {
  it("recognizes official YouTube formats without trusting suffix lookalikes", () => {
    for (const input of [
      `https://www.youtube.com/watch?v=${video}&list=anything`,
      `https://youtu.be/${video}?si=anything`,
      `https://m.youtube.com/shorts/${video}`,
      `https://www.youtube-nocookie.com/embed/${video}`,
      `www.youtube.com/live/${video}`,
    ]) assert.deepEqual(parseWatchSource(input), { kind: "youtube", videoId: video, url: `https://www.youtube.com/watch?v=${video}` });
    for (const input of [
      `https://youtube.com.evil.invalid/watch?v=${video}`, `https://youtu.be.evil.invalid/${video}`,
      "https://youtube.com/watch?v=bad", `https://youtube.com:8443/watch?v=${video}`,
      `https://user:secret@youtube.com/watch?v=${video}`,
    ]) assert.throws(() => parseWatchSource(input));
  });
  it("preserves signed direct-video URLs and rejects invalid schemes and credentials", () => {
    const signed = "https://media.example.org/Film.MP4?expires=42&signature=a%2Fb%2Bc#part";
    assert.deepEqual(parseWatchSource(signed), { kind: "video", url: signed });
    assert.equal(parseWatchSource("https://media.example.org/film.webm").kind, "video");
    for (const input of ["http://media.example.org/film.mp4", "javascript:alert(1)", "data:video/mp4,anything", "/film.mp4", "https://user:password@example.org/film.mp4"]) assert.throws(() => parseWatchSource(input));
  });
  it("keeps the original film adapter strict for legacy URLs", () => {
    const slug = "the-thing-sey-1-hd-hdf-hdf-7";
    const canonical = `https://www.hdfilmcehennemi.nl/${slug}/`;
    for (const input of [canonical, `https://hdfilmcehennemi.nl/${slug}`, `https://hdfilmcehennemi.nl/${slug}/`])
      assert.deepEqual(parseWatchSource(input), { kind: "site", url: canonical });
    for (const input of [
      `http://hdfilmcehennemi.nl/${slug}/`, `https://hdfilmcehennemi.nl:443/${slug}/`,
      `https://@hdfilmcehennemi.nl/${slug}/`, `https://user@hdfilmcehennemi.nl/${slug}/`,
      `https://www.hdfilmcehennemi.nl.evil.invalid/${slug}/`, `https://hdfilmcehennemi.mobi/${slug}/`,
      `https://hdfilmcehennemi.nl/${slug}/?`, `https://hdfilmcehennemi.nl/${slug}/#`,
      `https://hdfilmcehennemi.nl/${slug}/?signed=private`, `https://hdfilmcehennemi.nl/category/${slug}/`,
      `https://hdfilmcehennemi.nl/other/../${slug}/`, `https://hdfilmcehennemi.nl/%74he-thing/`,
      "https://hdfilmcehennemi.nl/", `https://hdfilmcehennemi.nl/${slug}/video.mp4`,
      `https://hdfilmcehennemi.nl/${"a".repeat(199)}/`,
    ]) assert.throws(() => parseWatchSource(input), input);
  });
  it("keeps page URLs distinct from direct videos and never routes YouTube through the general adapter", () => {
    for (const page of ["https://vimeo.com/1234", "https://player.vimeo.com/video/1234?title=0", "https://example.org/?url=film.mp4", "https://example.org/watch/film"]) {
      assert.deepEqual(parseWatchSource(page), { kind: "site", url: page });
    }
    for (const ext of ["m4v", "m3u8", "webm", "mp4", "ogg", "ogv"]) {
      const url = "https://video.example.org/path/film." + ext + "?a=1&b=2";
      assert.deepEqual(parseWatchSource(url), { kind: "video", url });
    }
    assert.equal(parseWatchSource("https://music.youtube.com/watch?v=" + video).kind, "youtube");
    for (const url of [
      "https://youtube.com/a.mp4", "https://video.googlevideo.com/film.mp4", "https://embed.youtube.com/show",
      "https://example.org:444/watch", "https://user@media.example.org/watch", "https://example.org/" + "x".repeat(2048),
      "https://127.0.0.1/film", "https://0x7f000001/film", "https://localhost/film", "https://tv.local/film",
      "https://makel196.github.io/adse/", "https://example.org/a#fragment", "https://example.org/%ZZ",
    ]) assert.throws(() => parseWatchSource(url), url);
  });
  it("keeps site sessions ephemeral and bounds their native-compatible position and playback rate", () => {
    const source = parseWatchSource("https://hdfilmcehennemi.nl/the-thing-sey-1-hd-hdf-hdf-7/");
    const site = snapshot({ sessionId: first, source, position: 86400, rate: 2 });
    assert.equal(parseWatchEnvelope(wire(site))?.snapshot?.source.kind, "site");
    const extra = parseWatchEnvelope(wire({ ...site, fullscreen: true, volume: 0.5 }))?.snapshot;
    assert.ok(extra && !("fullscreen" in extra) && !("volume" in extra));
    assert.equal(parseWatchEnvelope(wire({ ...site, position: 86401 })), null);
    assert.equal(parseWatchEnvelope(wire({ ...site, sessionId: "not-a-native-uuid" })), null);
    assert.equal(parseWatchEnvelope(wire({ ...site, rate: 2.01 })), null);
    assert.equal(watchPosition(site, 10000000000), 86400);
  });
  it("validates snapshots and replaces untrusted receipt timestamps locally", () => {
    const parsed = parseWatchEnvelope(wire({ ...snapshot(), receivedAt: 9999999999999 }), 5000);
    assert.equal(parsed?.snapshot?.receivedAt, 5000);
    assert.equal(parsed?.snapshot?.source.videoId, video);
    for (const changes of [
      { position: -1 }, { position: Infinity }, { position: 604801 }, { rate: 0 },
      { rate: 100 }, { revision: 0 }, { revision: 1.5 }, { sequence: 0 },
      { playing: "yes" }, { controllerId: "" }, { sessionId: "" },
      { source: { kind: "video", url: `https://youtu.be/${video}` } },
      { source: { kind: "youtube", url: `https://youtu.be/${video}`, videoId: "wrong" } },
    ]) assert.equal(parseWatchEnvelope(wire({ ...snapshot(), ...changes })), null);
    assert.equal(parseWatchEnvelope({ ...wire(), from: "" }), null);
    assert.equal(parseWatchEnvelope({ ...wire(), type: "voice-offer" }), null);
  });
  it("keeps the established session host despite a viewer's newer revision", () => {
    const current = snapshot({ revision: 7, position: 10 });
    const viewer = snapshot({ sessionId: "viewer-session", revision: 999, controllerId: second, hostId: second, hostUserId: second, hostPartner: "sevgi", position: 70 });
    assert.equal(shouldAcceptWatchSnapshot(current, viewer), false);
    assert.equal(shouldAcceptWatchSnapshot(current, viewer, { hostGone: true }), true);
    assert.equal(shouldAcceptWatchSnapshot(current, viewer, { competingClaim: true }), true);
    assert.equal(shouldAcceptWatchSnapshot(viewer, current, { competingClaim: true }), false);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ revision: 8 })), true);
    assert.equal(shouldAcceptWatchSnapshot(current, { ...viewer, sessionId: current.sessionId }), false);
  });
  it("binds state to its declared host and rejects old collaborative clients", () => {
    assert.equal(parseWatchEnvelope({ ...wire(), version: 1 }), null);
    for (const changes of [{ hostId: second }, { hostUserId: second }, { hostPartner: "sevgi" }, { controllerId: second }])
      assert.equal(parseWatchEnvelope(wire({ ...snapshot(), ...changes })), null);
    assert.equal(shouldAcceptWatchSnapshot(snapshot(), snapshot({ revision: 999, sessionId: "retired" }), { retiredSessions: new Set(["retired"]) }), false);
  });
  it("rejects replayed controls and delayed heartbeats from retired sessions", () => {
    const current = snapshot({ sequence: 20 });
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ sequence: 19 })), false);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ sequence: 20 })), false);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ sequence: 21 })), true);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ sequence: 99, sessionId: "retired-session" })), false);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ revision: 1, sequence: 99 })), false);
    assert.equal(shouldAcceptWatchSnapshot(current, snapshot({ sequence: 99, source: parseWatchSource("https://example.org/other.mp4") })), false);
    assert.equal(shouldAcceptWatchSnapshot(null, snapshot()), true);
  });
  it("uses local elapsed time and preserves paused or backwards-clock positions", () => {
    assert.equal(watchPosition(snapshot(), 6000), 65);
    assert.equal(watchPosition(snapshot({ playing: false }), 600000), 60);
    assert.equal(watchPosition(snapshot(), 0), 60);
    assert.equal(watchPosition(snapshot({ rate: 2 }), 6000), 70);
    assert.equal(watchPosition(snapshot(), 999999999999), 604800);
  });
  it("accepts bounded viewer discovery and explicit leave independently of media", () => {
    for (const type of ["watch-hello", "watch-request", "watch-leave"]) {
      const parsed = parseWatchEnvelope({ version: 2, serial: 1, type, from: first, userId: second, partner: "sevgi" });
      assert.equal(parsed?.type, type);
      assert.equal(parsed?.snapshot, undefined);
    }
    assert.equal(parseWatchEnvelope({ version: 1, serial: 1, type: "watch-hello", from: first, userId: second, partner: "sevgi" }), null);
    assert.equal(parseWatchEnvelope({ version: 2, serial: 1, type: "watch-hello", from: first, userId: second, partner: "someone" }), null);
  });
});

const frontendRoot = fileURLToPath(new URL("../../", import.meta.url));
let brokerBundle: Promise<string> | null = null;
function compiledBroker() {
  brokerBundle ??= build({
    absWorkingDir: frontendRoot, entryPoints: ["src/services/cloudService.ts"], bundle: true,
    platform: "node", format: "cjs", write: false, logLevel: "silent",
    plugins: [{ name: "fake-sdk", setup(builder) {
      builder.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({ path: "sdk", namespace: "fake-sdk" }));
      builder.onLoad({ filter: /.*/, namespace: "fake-sdk" }, () => ({ contents: "export const createClient = (...args) => globalThis.fixtureCreateClient(...args);" }));
    } }],
    alias: { "@": path.join(frontendRoot, "src"), "@shared": path.join(frontendRoot, "../shared") },
  }).then(result => result.outputFiles[0].text);
  return brokerBundle;
}
async function brokerFixture() {
  const roomId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const model: any = {
    user: { id: first, email: null, is_anonymous: true },
    room: { id: roomId, partner: "adil", revision: 1, serverNow: "2026-12-12T12:00:00.000Z", members: [{ userId: first, partner: "adil", lastSeenAt: null, activeUntil: null }, { userId: second, partner: "sevgi", lastSeenAt: null, activeUntil: null }] },
    channels: [], sent: [], rpcCalls: [], removed: 0, socketConnected: true, authCallback: null,
    documentListeners: new Map(), invoked: [], voiceIce: { data: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }, error: null },
  };
  const storage = new Map<string, string>();
  const client: any = {
    auth: {
      getSession: async () => ({ data: { session: { user: model.user } }, error: null }),
      onAuthStateChange: (callback: unknown) => { model.authCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; },
    },
    rpc: async (name: string, args: unknown) => { model.rpcCalls.push({ name, args }); return { data: model.room, error: null }; },
    functions: { invoke: async (name: string, options: unknown) => { model.invoked.push({ name, options }); return model.voiceIceInvoke ? model.voiceIceInvoke() : model.voiceIce; } },
    channel: (name: string, options: any) => {
      const channel: any = {
        name, options, state: "closed", handlers: [], socket: { isConnected: () => model.socketConnected },
        on(type: string, filter: any, callback: any) { assert.notEqual(channel.state, "joined", "handlers must be added before subscribe"); channel.handlers.push({ type, filter, callback }); return channel; },
        subscribe(callback: any) { channel.status = callback; channel.state = "joined"; callback("SUBSCRIBED"); return channel; },
        async send(message: unknown) { assert.equal(channel.state, "joined"); assert.equal(model.socketConnected, true); model.sent.push(message); if (model.sendThrows) throw model.sendThrows; return model.sendResult ?? "ok"; },
      };
      model.channels.push(channel);
      return channel;
    },
    removeChannel: async (channel: any) => { channel.state = "closed"; model.removed++; return "ok"; },
    removeAllChannels: async () => {},
  };
  const module = { exports: {} as any };
  model.document = { visibilityState: "visible", addEventListener(name: string, listener: unknown) { model.documentListeners.set(name, listener); }, removeEventListener(name: string) { model.documentListeners.delete(name); } };
  const context = vm.createContext({
    module, exports: module.exports, fixtureCreateClient: (_url: unknown, _key: unknown, options: unknown) => { model.clientOptions = options; return client; },
    URL, TextEncoder, Uint8Array, crypto: globalThis.crypto, performance,
    setInterval: () => 1, clearInterval() {}, queueMicrotask,
    navigator: { onLine: true },
    document: model.document,
    window: { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) }, addEventListener() {}, removeEventListener() {} },
  });
  vm.runInContext(await compiledBroker(), context);
  const api = module.exports;
  api.configureCloud({ url: "https://watch.example.invalid", publishableKey: "sb_publishable_fixture_only_123456" });
  const room = await api.getMyRoom();
  return {
    api, model, room,
    emit(payload: unknown, channel = model.channels.at(-1)) { channel.handlers.find((entry: any) => entry.type === "broadcast").callback({ payload }); },
    notify(payload: unknown, channel = model.channels.at(-1)) { channel.handlers.find((entry: any) => entry.type === "postgres_changes" && entry.filter.table === "adse_notifications").callback(payload); },
  };
}

describe("private watch channel broker", () => {
  it("shares the existing presence channel and removes only the watch listener on close", async () => {
    const { api, model, room, emit } = await brokerFixture();
    const messages: unknown[] = []; const connections: string[] = [];
    const stopWatch = api.subscribeRoomWatch(room.id, (value: unknown) => messages.push(value), (value: string) => connections.push(value));
    assert.deepEqual(connections, ["connecting"]);
    const stopPresence = api.subscribeRoomPresence(room, () => {}, () => {});
    assert.equal(model.channels.length, 1);
    assert.equal(connections.at(-1), "connected");
    assert.equal(model.channels[0].options.config.private, true);
    assert.equal(model.channels[0].options.config.broadcast.ack, true);
    assert.equal(model.clientOptions.realtime.params.eventsPerSecond, 20);
    emit({ type: "voice-offer", callId: "one" });
    assert.equal(messages.length, 1);
    await api.sendRoomWatch(room.id, { type: "watch-request" });
    assert.equal(model.sent[0].event, "adse-watch-v1");
    stopWatch();
    emit({ type: "voice-answer" });
    assert.equal(messages.length, 1);
    assert.equal(model.removed, 0);
    stopPresence();
    assert.equal(model.removed, 1);
  });
  it("rejects disconnected, wrong-room and oversized sends without invoking SDK fallback", async () => {
    const { api, model, room, emit } = await brokerFixture();
    let received = 0;
    api.subscribeRoomWatch(room.id, () => received++, () => {});
    const stop = api.subscribeRoomPresence(room, () => {}, () => {});
    await assert.rejects(api.sendRoomWatch(second, { type: "watch-request" }), { code: "WATCH_NOT_READY" });
    await assert.rejects(api.sendRoomWatch(room.id, { text: "x".repeat(65536) }), /büyük/);
    emit({ text: "x".repeat(65536) });
    assert.equal(received, 0);
    model.socketConnected = false;
    await assert.rejects(api.sendRoomWatch(room.id, { type: "voice-offer" }), /kesildi/);
    model.socketConnected = true; model.channels[0].state = "closed";
    await assert.rejects(api.sendRoomWatch(room.id, { type: "voice-offer" }), /kesildi/);
    assert.equal(model.sent.length, 0);
    stop();
  });
  it("rejects stale-owner delivery and sends after authentication changes", async () => {
    const { api, model, room, emit } = await brokerFixture();
    let received = 0; const statuses: string[] = [];
    api.subscribeRoomWatch(room.id, () => received++, (status: string) => statuses.push(status));
    const stop = api.subscribeRoomPresence(room, () => {}, () => {});
    model.authCallback("SIGNED_IN", { user: { id: second, email: null, is_anonymous: true } });
    emit({ type: "voice-offer" });
    await assert.rejects(api.sendRoomWatch(room.id, { type: "watch-request" }), { code: "WATCH_NOT_READY" });
    assert.equal(received, 0);
    assert.equal(model.sent.length, 0);
    stop();
    assert.equal(statuses.at(-1), "offline");
  });
  it("never delivers from an old room after the same owner's verified room changes", async () => {
    const { api, model, room, emit } = await brokerFixture();
    let received = 0;
    api.subscribeRoomWatch(room.id, () => received++, () => {});
    const stopOld = api.subscribeRoomPresence(room, () => {}, () => {});
    const oldChannel = model.channels[0];
    model.room = { ...model.room, id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" };
    const nextRoom = await api.getMyRoom();
    emit({ type: "voice-offer" }, oldChannel);
    await assert.rejects(api.sendRoomWatch(room.id, { type: "watch-request" }), { code: "WATCH_NOT_READY" });
    assert.equal(received, 0);
    const stopNew = api.subscribeRoomPresence(nextRoom, () => {}, () => {});
    stopOld(); stopOld();
    await api.sendRoomWatch(nextRoom.id, { type: "watch-request" });
    assert.equal(model.sent.length, 1);
    stopNew();
  });
  it("keeps socket connection during a permission dialog while allowing only terminal hidden messages", async () => {
    const { api, model, room, emit } = await brokerFixture();
    const statuses: string[] = []; const received: unknown[] = [];
    api.subscribeRoomWatch(room.id, (payload: unknown) => received.push(payload), (status: string) => statuses.push(status));
    const stop = api.subscribeRoomPresence(room, () => {}, () => {});
    model.document.visibilityState = "hidden";
    model.documentListeners.get("visibilitychange")();
    assert.equal(statuses.at(-1), "connected");
    emit({ type: "voice-offer" });
    emit({ type: "watch-state" });
    assert.equal(received.length, 0);
    for (const type of ["voice-end", "voice-decline", "watch-leave"]) {
      await api.sendRoomWatch(room.id, { type });
      emit({ type });
    }
    assert.equal(received.length, 3);
    await assert.rejects(api.sendRoomWatch(room.id, { type: "voice-offer" }), /kesildi/);
    await assert.rejects(api.sendRoomWatch(room.id, { type: "watch-state" }), /kesildi/);
    assert.equal(model.sent.length, 3);
    stop();
  });
  it("distinguishes unconfirmed ACKs from failed sends without exposing provider details", async () => {
    const { api, model, room } = await brokerFixture();
    const stop = api.subscribeRoomPresence(room, () => {}, () => {});
    model.sendResult = "timed out";
    await assert.rejects(api.sendRoomWatch(room.id, { type: "watch-request" }), (error: any) =>
      api.isWatchTransportError(error) && error.code === "WATCH_SEND_UNCONFIRMED" && /doğrulanamadı/.test(error.message));
    model.sendResult = "error";
    await assert.rejects(api.sendRoomWatch(room.id, { type: "voice-offer" }), (error: any) => api.isWatchTransportError(error) && error.code === "WATCH_SEND_FAILED");
    model.sendThrows = new Error("provider-private-detail");
    await assert.rejects(api.sendRoomWatch(room.id, { type: "watch-request" }), (error: any) =>
      api.isWatchTransportError(error) && error.code === "WATCH_SEND_FAILED" && !error.message.includes("provider-private-detail"));
    assert.equal(api.isWatchTransportError(new Error("player error")), false);
    stop();
  });
  it("fans out exact-room notification invalidations without adding or owning a channel", async () => {
    const { api, model, room, notify } = await brokerFixture();
    let changed = 0, other = 0;
    const stopInbox = api.subscribeRoomNotifications(room.id, () => changed++);
    const stopOther = api.subscribeRoomNotifications(second, () => other++);
    assert.equal(model.channels.length, 0);
    const stopPresence = api.subscribeRoomPresence(room, () => {}, () => {});
    assert.equal(model.channels.length, 1);
    notify({ new: { room_id: second } }); assert.equal(changed, 0);
    notify({ new: { room_id: room.id } }); assert.equal(changed, 1); assert.equal(other, 0);
    model.document.visibilityState = "hidden"; notify({ new: { room_id: room.id } }); assert.equal(changed, 1);
    model.document.visibilityState = "visible";
    stopInbox(); notify({ new: { room_id: room.id } }); assert.equal(changed, 1); assert.equal(model.removed, 0);
    const stopNext = api.subscribeRoomNotifications(room.id, () => changed++);
    model.authCallback("SIGNED_IN", { user: { id: second, email: null, is_anonymous: true } });
    notify({ new: { room_id: room.id } }); assert.equal(changed, 1);
    stopNext(); stopOther(); stopPresence();
  });
  it("allows only the private watch invitation RPCs with the verified user and exact room", async () => {
    const { api, model, room } = await brokerFixture();
    for (const name of ["adse_invite_watch", "adse_get_watch_invite", "adse_reply_watch_invite"]) {
      await api.callPrivateRoomRpc(name, { p_room: second, p_invite: first }, { userId: first, roomId: room.id });
      assert.equal(model.rpcCalls.at(-1).name, name); assert.equal(model.rpcCalls.at(-1).args.p_room, room.id);
    }
    const before = model.rpcCalls.length;
    await assert.rejects(api.callPrivateRoomRpc("adse_invite_watch", {}, { userId: second, roomId: room.id }), /Hesap/);
    await assert.rejects(api.callPrivateRoomRpc("adse_invite_watch", {}, { userId: first, roomId: second }), /Hesap/);
    await assert.rejects(api.callPrivateRoomRpc("adse_arbitrary", {}, { userId: first, roomId: room.id }), /tanınmıyor/);
    assert.equal(model.rpcCalls.length, before);
  });
});

describe("room-scoped voice ICE credentials", () => {
  it("uses the authenticated SDK function and accepts bounded STUN/TURN credentials", async () => {
    const { api, model, room } = await brokerFixture();
    model.voiceIce = { data: { iceServers: [{ urls: ["turns:relay.example.org:443?transport=tcp", "turn:relay.example.org:3478?transport=udp"], username: "temporary-user", credential: "temporary-password" }] }, error: null };
    const servers = await api.getRoomVoiceIceServers(room.id);
    assert.equal(model.invoked[0].name, "voice-ice");
    assert.equal(model.invoked[0].options.timeout, 6500);
    assert.equal(servers[0].urls.length, 2);
    assert.equal(servers[0].username, "temporary-user");
    assert.equal(servers[0].credential, "temporary-password");
  });
  it("uses direct discovery if preflight fails without a response, but never on explicit denials", async () => {
    const { api, model, room } = await brokerFixture();
    model.voiceIce = { data: null, error: { name: "FunctionsFetchError", context: new TypeError("fetch failed") } };
    const direct = await api.getRoomVoiceIceServers(room.id);
    assert.equal(direct.length, 2);
    assert.ok(direct.every((server: RTCIceServer) => typeof server.urls === "string" && server.urls.startsWith("stun:") && !server.credential));
    for (const error of [{ name: "FunctionsFetchError", context: { status: 403 } }, { name: "FunctionsHttpError" }]) {
      model.voiceIce = { data: null, error };
      await assert.rejects(api.getRoomVoiceIceServers(room.id), /sunucusuna ulaşılamadı/);
    }
  });
  it("falls back for missing/unconfigured relay and rejects auth/provider errors", async () => {
    const { api, model, room } = await brokerFixture();
    for (const status of [404, 503]) {
      model.voiceIce = { data: null, error: { context: { status }, message: "private-provider-detail" } };
      const servers = await api.getRoomVoiceIceServers(room.id);
      assert.equal(servers.length, 2);
      assert.equal(servers.every((server: any) => server.urls.startsWith("stun:")), true);
    }
    for (const status of [401, 403, 429, 500]) {
      model.voiceIce = { data: null, error: { context: { status }, message: "private-provider-detail" } };
      await assert.rejects(api.getRoomVoiceIceServers(room.id), error => /sunucusuna ulaşılamadı/.test(String(error)) && !String(error).includes("private-provider-detail"));
    }
  });
  it("rejects arbitrary URLs, excessive entries and missing relay passwords", async () => {
    const { api, model, room } = await brokerFixture();
    for (const iceServers of [
      [{ urls: "https://example.org/steal" }], [{ urls: "turn:user:password@relay.example.org:3478" }],
      [{ urls: "turn:relay.example.org:3478" }], [{ urls: "stun:relay.example.org:99999" }],
      Array.from({ length: 13 }, () => ({ urls: "stun:stun.example.org:3478" })),
      [{ urls: "turn:relay.example.org:3478", username: "x", credential: "x".repeat(2049) }],
    ]) {
      model.voiceIce = { data: { iceServers }, error: null };
      await assert.rejects(api.getRoomVoiceIceServers(room.id), /ayarları okunamadı/);
    }
  });
  it("rejects a credential response if the account changed while awaiting the function", async () => {
    const { api, model, room } = await brokerFixture();
    let resolveResponse!: (value: unknown) => void;
    let notifyStarted!: () => void;
    const started = new Promise<void>(resolve => { notifyStarted = resolve; });
    model.voiceIceInvoke = () => { notifyStarted(); return new Promise(resolve => { resolveResponse = resolve; }); };
    const pending = api.getRoomVoiceIceServers(room.id);
    await started;
    model.authCallback("SIGNED_IN", { user: { id: second, email: null, is_anonymous: true } });
    resolveResponse(model.voiceIce);
    await assert.rejects(pending, /Hesap veya bağlantı değişti/);
  });
});
