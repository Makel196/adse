import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWatchInviteClient, createWatchInviteFlow, parseWatchInvitation, type WatchInvitation, type WatchInvitePromptState, type WatchInviteScope } from "../services/watchInviteService";
import type { AppNotification } from "./notifications";

const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const scope = (index = 1): WatchInviteScope => ({ project: `https://project-${index}.supabase.co`, userId: uuid(index), roomId: uuid(index + 10) });
const selected = { kind: "youtube" as const, videoId: "M7lc1UVf-VE", url: "https://www.youtube.com/watch?v=M7lc1UVf-VE" };
const invitation = (id = uuid(50), status: WatchInvitation["status"] = "pending"): WatchInvitation => ({ id, actor: "sevgi", expiresAt: 1800000000000, status, sessionId: uuid(60), source: selected });
const notice = (index = 50): AppNotification => ({ id: uuid(index + 100), kind: "activity", category: "watch", action: "invited", title: "Birlikte izleme daveti", body: "Davetini aç.", actor: "sevgi", createdAt: 1000 + index, read: false, targetTab: "movies", entityId: uuid(index) });
const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; };
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

function flow() {
  const views: WatchInvitePromptState[] = [];
  const accepted: Array<{ invite: WatchInvitation; notice: string }> = [];
  const reads: string[] = [];
  const requests: Array<{ scope: WatchInviteScope; id: string }> = [];
  let get = async (_scope: WatchInviteScope, id: string) => invitation(id);
  let reply = async (_scope: WatchInviteScope, id: string, accept: boolean) => invitation(id, accept ? "accepted" : "declined");
  const controller = createWatchInviteFlow({
    get: (owner, id) => { requests.push({ scope: owner, id }); return get(owner, id); }, reply: (owner, id, accept) => reply(owner, id, accept),
    onChange: value => views.push(value), onAccept: (invite, notificationId) => accepted.push({ invite, notice: notificationId }),
    markRead: async id => { reads.push(id); },
  });
  controller.setContext(scope(), true);
  return { controller, accepted, reads, requests, state: () => views.at(-1)!, setGet: (next: typeof get) => { get = next; }, setReply: (next: typeof reply) => { reply = next; } };
}

describe("private watch invitation client", () => {
  it("sends only the current room RPC fields and reuses the caller's idempotency key", async () => {
    const calls: Array<{ name: string; args: Record<string, unknown>; owner: unknown }> = [];
    const client = createWatchInviteClient({ project: () => scope().project, rpc: async (name, args, owner) => { calls.push({ name, args, owner }); return { id: uuid(50), expiresAt: "2027-01-15T08:00:00Z" }; } });
    const request = { requestId: uuid(70), sessionId: uuid(60), source: selected };
    const result = await client.inviteWatch(scope(), request);
    await client.inviteWatch(scope(), request);
    assert.equal(result.id, uuid(50));
    assert.equal(result.expiresAt, Date.parse("2027-01-15T08:00:00Z"));
    assert.deepEqual(calls[0], { name: "adse_invite_watch", args: { p_request: uuid(70), p_session: uuid(60), p_source: selected }, owner: { userId: scope().userId, roomId: scope().roomId } });
    assert.deepEqual(calls[0].args, calls[1].args, "an ambiguous retry does not invent a new invitation");
    assert.ok(!("actor" in calls[0].args) && !("recipient" in calls[0].args));
  });

  it("invites to the room without persisting a third-party page or a signed video URL", async () => {
    const calls: Record<string, unknown>[] = [];
    const client = createWatchInviteClient({ project: () => scope().project, rpc: async (_, args) => {
      calls.push(args); return { id: uuid(50), expiresAt: 1800000000000 };
    } });
    for (const source of [{kind: "site", url: "https://player.example.org/movie?id=123"}, {kind: "video", url: "https://media.example.org/film.mp4?expires=10"}] as const) {
      await client.inviteWatch(scope(), {requestId: uuid(70), sessionId: uuid(60), source});
      assert.deepEqual(calls.at(-1), { p_request: uuid(70), p_source: null, p_session: null });
    }
  });

  it("rejects unsafe source data and project changes before or after a private request", async () => {
    let project = scope().project;
    let calls = 0;
    const wait = deferred<unknown>();
    const client = createWatchInviteClient({ project: () => project, rpc: async () => { calls++; return wait.promise; } });
    await assert.rejects(client.inviteWatch(scope(), { requestId: uuid(70), source: { kind: "video", url: "javascript:alert(1)" } }), /okunamadı/);
    await assert.rejects(client.getWatchInvite(scope(2), uuid(50)), /hesabı|dünyası/);
    assert.equal(calls, 0);
    const mutableScope = { ...scope() };
    const pending = client.getWatchInvite(mutableScope, uuid(50));
    project = scope(2).project;
    mutableScope.project = project;
    wait.resolve(invitation());
    await assert.rejects(pending, /hesabı|dünyası/, "the response stays bound to the captured project even if the caller object changes");
  });

  it("parses only bounded invitations and never accepts a route URL as invitation identity", () => {
    assert.deepEqual(parseWatchInvitation(invitation()), invitation());
    const empty = parseWatchInvitation({ ...invitation(), sessionId: null, source: null });
    assert.equal(empty.source, undefined);
    assert.equal(empty.sessionId, undefined);
    for (const change of [{ id: "https://example.com" }, { actor: "somebody" }, { status: "superseded" }, { expiresAt: "never" }, { sessionId: "not-a-session" }, { source: { kind: "video", url: selected.url } }]) assert.throws(() => parseWatchInvitation({ ...invitation(), ...change }));
  });
});

describe("watch invitation acceptance lifecycle", () => {
  it("offers one prompt and enters only after the server confirms explicit acceptance", async () => {
    const f = flow();
    assert.equal(f.controller.offer(notice()), true);
    assert.equal(f.controller.offer(notice()), false);
    await tick();
    assert.equal(f.requests.length, 1);
    assert.equal(f.state().open, true);
    assert.equal(f.accepted.length, 0, "fetching an invitation never joins, shares or plays the film");
    assert.deepEqual(f.reads, []);
    await f.controller.accept();
    assert.equal(f.accepted.length, 1);
    assert.equal(f.accepted[0].invite.source?.url, selected.url, "the source is returned only as a private prefill");
    assert.equal(f.accepted[0].notice, notice().id);
    assert.equal(f.state().open, false);
    assert.deepEqual(f.reads, [notice().id]);
    assert.equal(f.controller.offer(notice()), false);
  });

  it("keeps expired automatic invitations quiet and shows an explicit tap without joining", async () => {
    const f = flow(); f.setGet(async (_owner, id) => invitation(id, "expired")); f.setReply(async (_owner, id) => invitation(id, "expired"));
    f.controller.offer(notice()); await tick();
    assert.equal(f.state().open, false);
    f.controller.open(notice()); await tick();
    assert.equal(f.state().open, true);
    assert.equal(f.state().invite?.status, "expired");
    await f.controller.accept();
    assert.equal(f.accepted.length, 0);
    assert.match(f.state().error!, /süresi doldu/);
  });

  it("ignores late loads and acceptance after the full project/user/room scope changes", async () => {
    const f = flow(); const first = deferred<WatchInvitation>(); f.setGet(() => first.promise);
    f.controller.open(notice()); f.controller.setContext(scope(2), true); first.resolve(invitation()); await tick();
    assert.equal(f.state().open, false);
    assert.equal(f.state().invite, null);
    f.setGet(async (_owner, id) => invitation(id)); f.controller.open(notice(51)); await tick();
    const answer = deferred<WatchInvitation>(); f.setReply(() => answer.promise);
    const pending = f.controller.accept();
    f.controller.setContext({ ...scope(2), project: scope(3).project }, true);
    answer.resolve(invitation(uuid(51), "accepted")); await pending;
    assert.equal(f.accepted.length, 0);
    assert.deepEqual(f.reads, []);
    assert.equal(f.state().open, false);
  });

  it("a later notification tap wins over an older asynchronous invitation", async () => {
    const f = flow(); const old = deferred<WatchInvitation>(); const next = deferred<WatchInvitation>();
    f.setGet((_owner, id) => id === uuid(50) ? old.promise : next.promise);
    f.controller.open(notice()); f.controller.open(notice(51));
    next.resolve(invitation(uuid(51))); await tick(); old.resolve(invitation()); await tick();
    assert.equal(f.state().invite?.id, uuid(51));
  });

  it("supports decline, offline retry and StrictMode cleanup without reopening a dismissed invitation", async () => {
    const f = flow(); f.controller.setContext(scope(), false);
    f.controller.open(notice());
    assert.match(f.state().error!, /internete/);
    assert.equal(f.requests.length, 0);
    f.controller.setContext(scope(), true); f.controller.retry(); await tick();
    await f.controller.decline();
    assert.equal(f.state().open, false);
    assert.deepEqual(f.reads, [notice().id]);
    assert.equal(f.controller.offer(notice()), false);
    f.controller.dispose(); f.controller.setContext(scope(), true);
    f.controller.open(notice(52)); await tick();
    assert.equal(f.state().invite?.id, uuid(52));
    f.controller.dismiss();
    assert.equal(f.state().open, false);
    assert.equal(f.accepted.length, 0);
  });
});
