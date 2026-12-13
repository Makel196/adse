import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type * as NotificationService from "../services/notificationService";
import {
  createNotificationInbox, emptyNotificationCache, markNotificationCacheRead, mergeNotificationInbox,
  NOTIFICATION_SETUP_MESSAGE, notificationHeading, notificationRequestId, notificationTarget, parseNotificationCache, parseNotifications,
  type AppNotification, type NotificationCache, type NotificationContext, type NotificationInboxState,
} from "./notifications";

const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const notice = (index: number, options: Partial<AppNotification> = {}): AppNotification => ({
  id: uuid(index), kind: "activity", category: "movies", action: "added", title: "Yeni bir film eklendi",
  body: "Ortak dünyanızda yeni bir plan var.", actor: "adil", createdAt: 1000 + index, read: false, targetTab: "movies", ...options,
});
const context = (id = "a", online = true): NotificationContext => ({
  scopeKey: `project|user-${id}|room-${id}`, userId: `user-${id}`, roomId: `room-${id}`, networkOnline: online,
});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

function harness() {
  const storage = new Map<string, NotificationCache>();
  const changes: NotificationInboxState[] = [];
  const presented: AppNotification[][] = [];
  const fetches: string[] = [];
  const reads: { room: string; ids: string[] }[] = [];
  let list = async () => [] as AppNotification[];
  let mark = async () => {};
  const inbox = createNotificationInbox({
    load: (key) => parseNotificationCache(JSON.stringify(storage.get(key) ?? emptyNotificationCache())),
    save: (key, cache) => storage.set(key, parseNotificationCache(JSON.stringify(cache))),
    fetch: async (scope) => { fetches.push(scope.roomId); return list(); },
    markRead: async (scope, ids) => { reads.push({ room: scope.roomId, ids: [...ids] }); await mark(); },
    onChange: (state) => changes.push(state), onNew: (items) => presented.push(items),
  });
  return { inbox, storage, changes, presented, fetches, reads,
    setList: (fetcher: typeof list) => { list = fetcher; }, setMark: (handler: typeof mark) => { mark = handler; } };
}

describe("private notification inbox", () => {
  it("accepts only one UUID from a native notification tap and preserves legacy inbox fallback", () => {
    assert.equal(notificationRequestId({ eventId: uuid(1) }), uuid(1));
    const uppercase = "ABCDEFAB-CDEF-4ABC-8ABC-ABCDEFABCDEF";
    assert.equal(notificationRequestId({ eventId: uppercase }), uppercase.toLowerCase());
    for (const detail of [undefined, null, {}, [], uuid(1), { eventId: "https://example.com" },
      { eventId: "release:old-build" }, { eventId: uuid(1), url: "https://example.com" }]) {
      assert.equal(notificationRequestId(detail), null);
    }
  });

  it("presents actions using the current actor name without disclosing record content", () => {
    const names = { adil: "Adil", sevgi: "Sevgi" };
    assert.equal(notificationHeading(notice(1), names), "Adil yeni bir film ekledi");
    assert.equal(notificationHeading(notice(1, { actor: "sevgi", action: "updated" }), names), "Sevgi bir filmi güncelledi");
    assert.equal(notificationHeading(notice(1, { category: "music", action: "deleted" }), names), "Adil bir şarkıyı kaldırdı");
    assert.equal(notificationHeading(notice(1, { category: "poetry", actor: "sevgi" }), names), "Sevgi yeni bir şiir bıraktı");
    assert.equal(notificationHeading(notice(1, { category: "moods", action: "updated" }), { adil: "  Deniz  ", sevgi: "Ece" }), "Deniz ruh hâlini güncelledi");
    assert.equal(notificationHeading(notice(1, { category: "watch", action: "invited", actor: "sevgi" }), names), "Sevgi seni birlikte izlemeye davet etti");
  });

  it("retains server headings for releases, summaries, unknown changes and unnamed actors", () => {
    const names = { adil: "Adil", sevgi: "Sevgi" };
    for (const item of [
      notice(1, { kind: "release" }), notice(1, { category: "summary", action: "summary" }),
      notice(1, { actor: null }), notice(1, { category: "future-category" }), notice(1, { action: "future-action" }),
    ]) assert.equal(notificationHeading(item, names), item.title);
    assert.equal(notificationHeading(notice(1), { adil: "  ", sevgi: "Sevgi" }), notice(1).title);
  });

  it("validates server records, retains real actors and maps categories to app tabs", () => {
    const raw = { ...notice(1), createdAt: "2026-12-12T12:00:00+00:00", targetTab: undefined };
    const items = parseNotifications([raw, raw, { ...raw, id: uuid(2), kind: "release", category: "release", action: "released", actor: null, buildId: "2.4.0-new", version: "2.4.0" }]);
    assert.equal(items.length, 2);
    assert.equal(items.find((item) => item.id === uuid(1))!.actor, "adil");
    assert.equal(items.find((item) => item.id === uuid(2))!.actor, null);
    assert.equal(items.find((item) => item.id === uuid(2))!.targetTab, "home");
    assert.equal(notificationTarget("savings"), "savings");
    assert.equal(notificationTarget("games"), "games");
    assert.equal(notificationTarget("watch"), "movies");
    for (const category of ["places", "foods", "activities", "dates", "notes", "music"]) assert.equal(notificationTarget(category), "explore");
    assert.equal(notificationTarget("poetry"), "home");
    for (const changed of [null, {}, { ...raw, id: "wrong" }, { ...raw, actor: "unknown" }, { ...raw, createdAt: "bad" }, { ...raw, read: "yes" }]) {
      assert.throws(() => parseNotifications([changed]));
    }
    assert.throws(() => parseNotifications({}));
  });

  it("does not present an initial batch and deduplicates by ID despite older/equal timestamps", () => {
    const first = mergeNotificationInbox(emptyNotificationCache(), [notice(1)]);
    assert.equal(first.added.length, 0);
    assert.equal(first.cache.initialized, true);
    const second = mergeNotificationInbox(first.cache, [notice(1), notice(2, { createdAt: 1 }), notice(3, { createdAt: 1001 })]);
    assert.deepEqual(new Set(second.added.map((item) => item.id)), new Set([uuid(2), uuid(3)]));
    assert.equal(mergeNotificationInbox(second.cache, [notice(1), notice(2), notice(3)]).added.length, 0);
    const empty = mergeNotificationInbox(emptyNotificationCache(), []);
    assert.equal(mergeNotificationInbox(empty.cache, [notice(1)]).added.length, 1);
  });

  it("preserves optional historical entity routing through server parsing and offline cache", () => {
    const raw = { ...notice(2), createdAt: "2026-12-12T12:00:00Z", entityId: "movie-existing", historical: true };
    const parsed = parseNotifications([raw]);
    assert.equal(parsed[0].entityId, "movie-existing");
    assert.equal(parsed[0].historical, true);
    const cache = mergeNotificationInbox(emptyNotificationCache(), parsed).cache;
    const restored = parseNotificationCache(JSON.stringify(cache));
    assert.equal(restored.items[0].entityId, "movie-existing");
    assert.equal(restored.items[0].historical, true);
    const legacy = parseNotifications([{ ...notice(1), createdAt: "2026-12-12T12:00:00Z" }])[0];
    assert.equal(legacy.entityId, undefined);
    assert.equal(legacy.historical, undefined);
    for (const changed of [{ entityId: "" }, { entityId: "x".repeat(201) }, { entityId: [] }, { historical: "true" }]) {
      assert.throws(() => parseNotifications([{ ...raw, ...changed }]));
    }
  });

  it("shows seeded history silently even when an existing release cache was already initialized", () => {
    const initialized = mergeNotificationInbox(emptyNotificationCache(), [notice(1, { kind: "release", category: "release", actor: null })]).cache;
    const history = notice(2, { historical: true, entityId: "old-movie", createdAt: 1 });
    const live = notice(3, { entityId: "new-movie" });
    const merged = mergeNotificationInbox(initialized, [history, live]);
    assert.deepEqual(merged.added.map((item) => item.id), [live.id]);
    assert.equal(merged.cache.items.find((item) => item.id === history.id)!.historical, true);
    assert.ok(merged.cache.processedIds.includes(history.id));
    assert.equal(mergeNotificationInbox(merged.cache, [history]).added.length, 0);
    assert.equal(mergeNotificationInbox(merged.cache, [{ ...history, historical: false }]).added.length, 0);
  });

  it("persists scoped items, processed IDs and optimistic read receipts safely", () => {
    const merged = mergeNotificationInbox(emptyNotificationCache(), [notice(1), notice(2)]).cache;
    const marked = markNotificationCacheRead(merged, [uuid(1), "unknown"]);
    const restored = parseNotificationCache(JSON.stringify(marked));
    assert.deepEqual(restored, marked);
    assert.equal(restored.items.find((item) => item.id === uuid(1))!.read, true);
    assert.deepEqual(restored.pendingReadIds, [uuid(1)]);
    assert.equal(mergeNotificationInbox(restored, [notice(1)]).cache.items.find((item) => item.id === uuid(1))!.read, true);
    assert.deepEqual(mergeNotificationInbox(restored, [notice(1, { read: true })]).cache.pendingReadIds, []);
    for (const value of [null, "bad", "{}", '{"version":2}', JSON.stringify({ ...marked, items: [notice(1, { actor: "bad" as "adil" })] })]) {
      assert.deepEqual(parseNotificationCache(value), emptyNotificationCache());
    }
  });

  it("restores a persisted baseline without replay and reports later notices to either partner", async () => {
    const h = harness();
    h.inbox.setContext(context());
    h.setList(async () => [notice(1)]);
    await h.inbox.refresh();
    assert.equal(h.presented.length, 0);
    h.setList(async () => [notice(1), notice(2, { actor: "sevgi" })]);
    await h.inbox.refresh();
    await h.inbox.refresh();
    assert.equal(h.presented.length, 1);
    assert.equal(h.presented[0][0].actor, "sevgi");
    h.inbox.setContext(context("b"));
    assert.equal(h.inbox.snapshot().items.length, 0);
    h.inbox.setContext(context());
    await h.inbox.refresh();
    assert.equal(h.presented.length, 1);
    assert.equal(h.inbox.snapshot().items.length, 2);
  });

  it("preserves cached data on errors and retries offline read marks when reconnected", async () => {
    const h = harness();
    h.inbox.setContext(context());
    h.setList(async () => [notice(1)]);
    await h.inbox.refresh();
    h.inbox.setContext(context("a", false));
    await h.inbox.markRead([uuid(1)]);
    assert.equal(h.reads.length, 0);
    assert.equal(h.inbox.snapshot().items[0].read, true);
    h.inbox.setContext(context());
    h.setMark(async () => { throw new Error("offline"); });
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().items.length, 1);
    assert.ok(h.inbox.snapshot().error);
    assert.deepEqual(h.storage.get(context().scopeKey!)!.pendingReadIds, [uuid(1)]);
    h.setMark(async () => {});
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().error, null);
    assert.deepEqual(h.storage.get(context().scopeKey!)!.pendingReadIds, []);
    assert.equal(h.inbox.snapshot().items[0].read, true);
  });

  it("serializes reads with refresh and preserves a read made during a slow fetch", async () => {
    const h = harness();
    h.storage.set(context().scopeKey!, mergeNotificationInbox(emptyNotificationCache(), [notice(1)]).cache);
    h.inbox.setContext(context());
    const pending = deferred<AppNotification[]>();
    h.setList(() => pending.promise);
    const first = h.inbox.refresh();
    const second = h.inbox.refresh();
    assert.equal(first, second);
    await tick();
    const read = h.inbox.markRead([uuid(1)]);
    assert.equal(h.reads.length, 0);
    pending.resolve([notice(1)]);
    await Promise.all([first, read]);
    assert.equal(h.fetches.length, 1);
    assert.equal(h.reads.length, 1);
    assert.equal(h.inbox.snapshot().items[0].read, true);
  });

  it("rejects old-world fetch results without blocking a new world's request", async () => {
    const h = harness();
    h.inbox.setContext(context());
    const old = deferred<AppNotification[]>();
    h.setList(() => old.promise);
    const first = h.inbox.refresh();
    await tick();
    h.inbox.setContext(context("b"));
    h.setList(async () => [notice(2)]);
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().items[0].id, uuid(2));
    old.resolve([notice(1)]);
    await first;
    assert.deepEqual(h.inbox.snapshot().items.map((item) => item.id), [uuid(2)]);
    assert.equal(h.storage.has(context().scopeKey!), false);
    assert.equal(h.storage.get(context("b").scopeKey!)!.items[0].id, uuid(2));
  });

  it("drops old-world read acknowledgements and can refresh after effect disposal", async () => {
    const h = harness();
    h.storage.set(context().scopeKey!, markNotificationCacheRead(mergeNotificationInbox(emptyNotificationCache(), [notice(1)]).cache, [uuid(1)]));
    h.inbox.setContext(context());
    const old = deferred<void>();
    h.setMark(() => old.promise);
    const first = h.inbox.refresh();
    await tick();
    h.inbox.setContext(context("b"));
    h.setList(async () => [notice(2)]);
    await h.inbox.refresh();
    old.resolve();
    await first;
    assert.equal(h.inbox.snapshot().items[0].id, uuid(2));
    h.inbox.dispose();
    h.inbox.setContext(context("b"));
    h.setList(async () => [notice(2), notice(3)]);
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().items.length, 2);
  });

  it("reports missing setup honestly while retaining the cache, then recovers", async () => {
    const h = harness();
    h.storage.set(context().scopeKey!, mergeNotificationInbox(emptyNotificationCache(), [notice(1)]).cache);
    h.inbox.setContext(context());
    h.setList(async () => { throw { code: "PGRST202" }; });
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().setupPending, true);
    assert.equal(h.inbox.snapshot().setupReady, false);
    assert.equal(h.inbox.snapshot().error, NOTIFICATION_SETUP_MESSAGE);
    assert.equal(h.inbox.snapshot().items.length, 1);
    h.setList(async () => [notice(1)]);
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().setupReady, true);
    assert.equal(h.inbox.snapshot().setupPending, false);
  });

  it("keeps local release fallback read state without passing local IDs to server UUID RPCs", async () => {
    const h = harness();
    h.inbox.setContext(context("a", false));
    const release = { buildId: "2.4.0-new", version: "2.4.0", builtAt: "2026-12-12T12:00:00Z", notes: "Yeni sürüm hazır." };
    h.inbox.addRelease(release);
    h.inbox.addRelease(release);
    assert.equal(h.inbox.snapshot().items.length, 1);
    assert.equal(h.inbox.snapshot().setupReady, false);
    await h.inbox.markRead(["release:2.4.0-new"]);
    h.inbox.setContext(context());
    await h.inbox.refresh();
    assert.deepEqual(h.reads, []);
    assert.equal(h.inbox.snapshot().items[0].read, true);
  });

  it("replaces a local release with its server ID without a second alert and transfers its read receipt", async () => {
    const h = harness();
    h.inbox.setContext(context());
    await h.inbox.refresh();
    const info = { buildId: "2.4.0-new", version: "2.4.0", builtAt: "2026-12-12T12:00:00Z" };
    h.inbox.addRelease(info);
    assert.equal(h.presented.length, 1);
    await h.inbox.markRead(["release:2.4.0-new"]);
    h.setList(async () => [notice(10, { kind: "release", category: "release", actor: null, buildId: info.buildId, version: info.version })]);
    await h.inbox.refresh();
    assert.equal(h.inbox.snapshot().items.length, 1);
    assert.equal(h.inbox.snapshot().items[0].id, uuid(10));
    assert.equal(h.inbox.snapshot().items[0].read, true);
    assert.equal(h.presented.length, 1);
    await h.inbox.refresh();
    assert.deepEqual(h.reads[0].ids, [uuid(10)]);
    h.inbox.addRelease(info);
    assert.equal(h.inbox.snapshot().items.length, 1);
    assert.equal(h.inbox.snapshot().items[0].id, uuid(10));
    assert.equal(h.presented.length, 1);
  });
});

const serviceSource = (await build({
  entryPoints: [fileURLToPath(new URL("../services/notificationService.ts", import.meta.url))],
  bundle: true, write: false, format: "iife", globalName: "service", platform: "browser",
  plugins: [{ name: "private-rpc-fixture", setup(build) {
    build.onResolve({ filter: /^\.\/cloudService$/ }, () => ({ path: "private-rpc", namespace: "fixture" }));
    build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export async function callPrivateRoomRpc(name,args,expected){return globalThis.rpcMock(name,args,expected)}" }));
  } }],
})).outputFiles![0].text;

function serviceHarness(userAgent = "ADSEAndroid/2.5") {
  const urls: string[] = [];
  const calls: { name: string; args: Record<string, unknown>; expected: { userId: string; roomId: string } }[] = [];
  let reply = async (_name: string): Promise<unknown> => [];
  let now = 0;
  let nextTimer = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const window = {
    navigator: { userAgent }, location: { set href(value: string) { urls.push(value); } },
    localStorage: { getItem: () => null, setItem() {} },
  };
  const document = { visibilityState: "visible", documentElement: { dataset: { introToken: "a".repeat(32) } } };
  const sandbox = vm.createContext({ window, document,
    setTimeout: (callback: () => void, delay: number) => { const id = ++nextTimer; timers.set(id, { at: now + delay, callback }); return id; },
    clearTimeout: (id: number) => timers.delete(id),
    rpcMock: async (name: string, args: Record<string, unknown>, expected: { userId: string; roomId: string }) => {
      calls.push({ name, args, expected }); return reply(name);
    },
  });
  vm.runInContext(serviceSource, sandbox);
  (sandbox.service as typeof NotificationService).setNotificationDeviceContext({
    scopeKey: "test-project|test-user|test-room", userId: uuid(1), roomId: uuid(2), networkOnline: true,
  });
  urls.length = 0;
  return { service: sandbox.service as typeof NotificationService, urls, calls, window, document,
    setReply: (handler: typeof reply) => { reply = handler; },
    advance(milliseconds: number) {
      now += milliseconds;
      for (const [id, timer] of [...timers]) {
        if (timer.at <= now) { timers.delete(id); timer.callback(); }
      }
    } };
}

describe("native notification transport", () => {
  it("times out a missing status acknowledgement and permits a new probe without duplicate sends", () => {
    const h = serviceHarness();
    let failed = 0;
    const probe = h.service.createNotificationStatusProbe(() => failed++);
    assert.equal(probe.request(), true);
    assert.equal(probe.request(), true);
    assert.equal(h.urls.length, 1);
    h.advance(7999);
    assert.equal(failed, 0);
    h.advance(1);
    assert.equal(failed, 1);
    assert.equal(probe.request(), true);
    assert.equal(h.urls.length, 2);
    probe.acknowledge();
    h.advance(8000);
    assert.equal(failed, 1, "a late timer must not overwrite an acknowledged native status");
  });

  it("reports an unsent status request immediately and cancels old probes on page cleanup", () => {
    const h = serviceHarness();
    let failed = 0;
    const probe = h.service.createNotificationStatusProbe(() => failed++);
    h.document.documentElement.dataset.introToken = "";
    assert.equal(probe.request(), false);
    assert.equal(failed, 1);
    assert.deepEqual(h.urls, []);
    h.advance(8000);
    assert.equal(failed, 1);
    h.document.documentElement.dataset.introToken = "a".repeat(32);
    assert.equal(probe.request(), true);
    probe.cancel();
    h.advance(8000);
    assert.equal(failed, 1, "disposed page's pending probe must not report a new-scope error");
  });

  it("sends only the finite nonce-bound commands on capable visible native hosts", () => {
    const h = serviceHarness();
    assert.equal(h.service.getNotificationPushStatus(), "checking");
    assert.equal(h.service.requestNotificationPush("status"), true);
    assert.equal(h.urls[0], `adse://notifications?action=status&token=${"a".repeat(32)}`);
    h.document.visibilityState = "hidden";
    assert.equal(h.service.requestNotificationPush("enable"), false);
    h.document.visibilityState = "visible";
    h.document.documentElement.dataset.introToken = "A".repeat(32);
    assert.equal(h.service.requestNotificationPush("enable"), false);
    for (const runtime of ["Browser", "ADSEAndroid/2.4", "ADSEAndroid/2.5-beta"]) {
      h.window.navigator.userAgent = runtime;
      assert.equal(h.service.requestNotificationPush("enable"), false);
      assert.equal(h.service.getNotificationPushStatus(), "unavailable");
    }
    for (const runtime of ["ADSEAndroid/2.5", "ADSEAndroid/2.10", "ADSEAndroid/3.0"]) {
      h.window.navigator.userAgent = runtime;
      assert.equal(h.service.supportsNativeNotificationPush(), true);
    }
  });

  it("passes the exact room/auth expectation to the shared RPC and reports setup failures", async () => {
    const h = serviceHarness();
    const expected = { userId: uuid(1), roomId: uuid(2) };
    await h.service.fetchNotifications(expected);
    assert.equal(h.calls[0].name, "adse_list_notifications");
    assert.equal(h.calls[0].args.p_room, expected.roomId);
    assert.equal(h.calls[0].expected, expected);
    h.setReply(async () => { throw { code: "42883" }; });
    await assert.rejects(h.service.fetchNotifications(expected), (error: unknown) =>
      !!error && typeof error === "object" && (error as { code: string }).code === "NOTIFICATIONS_SETUP_PENDING");
  });

  it("binds only a successfully registered current device and unbinds synchronously before logout", async () => {
    const h = serviceHarness();
    const expected = { userId: uuid(1), roomId: uuid(2) };
    h.setReply(async () => ({ bindingId: uuid(3) }));
    const binding = await h.service.registerNotificationPushToken(expected, "test-device-token", uuid(4));
    assert.equal(binding, uuid(3));
    assert.equal(h.urls.length, 0);
    assert.equal(h.service.activateNotificationDevice(binding), true);
    assert.equal(h.urls[0], `adse://notifications?action=bind&binding=${uuid(3)}&token=${"a".repeat(32)}`);
    h.service.deactivateNotificationDevice();
    assert.equal(h.urls[1], `adse://notifications?action=unbind&token=${"a".repeat(32)}`);
    assert.equal(h.service.activateNotificationDevice(binding), false);
    await h.service.unregisterCurrentNotificationDevice(expected);
    assert.equal(h.calls[1].name, "adse_unregister_push_token");
    assert.equal(h.calls[1].args.p_device, uuid(4));
  });

  it("does not reactivate a device when an old registration finishes after deactivation", async () => {
    const h = serviceHarness();
    const pending = deferred<unknown>();
    h.setReply(() => pending.promise);
    const registration = h.service.registerNotificationPushToken({ userId: uuid(1), roomId: uuid(2) }, "test-device-token", uuid(4));
    await tick();
    h.service.deactivateNotificationDevice();
    pending.resolve({ bindingId: uuid(3) });
    await assert.rejects(registration);
    assert.equal(h.service.activateNotificationDevice(uuid(3)), false);
    assert.equal(h.urls.filter((url) => url.includes("action=bind&")).length, 0);
  });

  it("pauses same-scope automatic registration until explicit enable or an exact context change", async () => {
    const h = serviceHarness();
    const owner = { scopeKey: "test-project|test-user|test-room", userId: uuid(1), roomId: uuid(2), networkOnline: true };
    h.service.deactivateNotificationDevice();
    assert.equal(h.service.isNotificationDeviceActive(), false);
    h.service.setNotificationDeviceContext(owner);
    assert.equal(h.service.isNotificationDeviceActive(), false);
    assert.equal(h.service.requestNotificationPush("status"), false);
    assert.equal(h.service.requestNotificationPush("token"), false);
    await assert.rejects(h.service.registerNotificationPushToken(owner, "test-device-token", uuid(4)));
    assert.equal(h.service.requestNotificationPush("enable"), true);
    assert.equal(h.service.isNotificationDeviceActive(), true);
    h.service.deactivateNotificationDevice();
    h.service.setNotificationDeviceContext({ ...owner, scopeKey: "other-project|other-user|other-room", userId: uuid(8), roomId: uuid(9) });
    assert.equal(h.service.isNotificationDeviceActive(), true);
    h.service.deactivateNotificationDevice(owner);
    assert.equal(h.service.isNotificationDeviceActive(), true, "old effect cleanup must not pause the new scope");
  });

  it("bounds a stalled old-owner registration so a new owner can register and late completion cannot bind", async () => {
    const h = serviceHarness();
    const old = deferred<unknown>();
    h.setReply(() => old.promise);
    const first = h.service.registerNotificationPushToken({ userId: uuid(1), roomId: uuid(2) }, "old-device-token", uuid(4));
    const failure = assert.rejects(first);
    await tick();
    h.service.deactivateNotificationDevice();
    h.service.setNotificationDeviceContext({ scopeKey: "next-scope", userId: uuid(8), roomId: uuid(9), networkOnline: true });
    h.setReply(async () => ({ bindingId: uuid(10) }));
    const next = h.service.registerNotificationPushToken({ userId: uuid(8), roomId: uuid(9) }, "new-device-token", uuid(4));
    h.advance(12000);
    await failure;
    const binding = await next;
    assert.equal(binding, uuid(10));
    assert.equal(h.service.activateNotificationDevice(binding), true);
    old.resolve({ bindingId: uuid(3) });
    await tick();
    assert.equal(h.service.activateNotificationDevice(uuid(3)), false);
    assert.equal(h.calls[1].expected.userId, uuid(8));
    assert.equal(h.calls[1].args.p_room, uuid(9));
  });
});
