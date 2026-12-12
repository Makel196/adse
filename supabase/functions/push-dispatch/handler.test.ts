import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createPushDispatchHandler } from "./handler.ts";

const API = "https://aaaaaaaaaaaaaaaaaaaa.supabase.co";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET = "f".repeat(64);
const SERVICE = "fixture_service_role_key_not_a_real_credential";
const OAUTH_TOKEN = "fixture_oauth_access_token_only";
const JOB = "11111111-1111-4111-8111-111111111111";
const CLAIM = "22222222-2222-4222-8222-222222222222";
const EVENT = "33333333-3333-4333-8333-333333333333";
const ROOM = "44444444-4444-4444-8444-444444444444";
const DEVICE_A = "55555555-5555-4555-8555-555555555555";
const DEVICE_B = "66666666-6666-4666-8666-666666666666";
const USER_A = "77777777-7777-4777-8777-777777777777";
const USER_B = "88888888-8888-4888-8888-888888888888";
const BIND_A = "99999999-9999-4999-8999-999999999999";
const BIND_B = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEVICE_TOKEN_A = "fixture_device_token_A_123456789";
const DEVICE_TOKEN_B = "fixture_device_token_B_123456789";
const NOW = Date.parse("2026-12-12T12:00:00Z");
const manifest = { version: "2.4.0", buildId: "2.4.0-20261212115500000", builtAt: "2026-12-12T11:55:00Z", notes: "PRIVATE DETAILS MUST NOT BE FORWARDED" };
const job = { id: JOB, claim: CLAIM, notificationId: EVENT, roomId: ROOM, kind: "activity", targetTab: "movies", devices: [{ id: DEVICE_A }, { id: DEVICE_B }] };
let credential: string;
let publicKey: CryptoKey;
before(async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  publicKey = pair.publicKey as CryptoKey;
  const der = await webcrypto.subtle.exportKey("pkcs8", pair.privateKey);
  const base64 = Buffer.from(der).toString("base64").match(/.{1,64}/g)!.join("\n");
  credential = JSON.stringify({ type: "service_account", project_id: "fixture-push", client_email: "sender@fixture-push.iam.gserviceaccount.com",
    private_key: `-----BEGIN ${"PRIVATE KEY"}-----\n${base64}\n-----END ${"PRIVATE KEY"}-----\n`, token_uri: "https://evil.example/not-used" });
});
const json = (value: unknown, status = 200) => Response.json(value, { status });

function fixture(options: {
  environment?: Record<string, string | undefined>;
  claims?: unknown;
  recipient?: (device: string) => unknown;
  provider?: (token: string) => Response;
  manifest?: unknown;
  oauth?: (init: RequestInit) => Promise<Response> | Response;
  timeoutMs?: number;
} = {}) {
  const env: Record<string, string | undefined> = { SUPABASE_URL: API, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    ADSE_PUSH_WEBHOOK_SECRET: SECRET, FIREBASE_SERVICE_ACCOUNT_JSON: credential, ...options.environment };
  const calls: { url: string; init: RequestInit }[] = [];
  const completions: Record<string, unknown>[] = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    assert.equal(init.redirect, "error");
    assert.ok(init.signal instanceof AbortSignal);
    if (url === "https://oauth2.googleapis.com/token") return options.oauth?.(init) ?? json({ access_token: OAUTH_TOKEN, token_type: "Bearer", expires_in: 3600 });
    if (url.startsWith("https://makel196.github.io/adse/version.json?")) return json(options.manifest ?? manifest);
    if (url.startsWith(`${API}/rest/v1/rpc/`)) {
      assert.equal(new Headers(init.headers).get("apikey"), SERVICE);
      assert.equal(new Headers(init.headers).get("Authorization"), `Bearer ${SERVICE}`);
      const payload = JSON.parse(String(init.body));
      if (url.endsWith("adse_claim_push_jobs")) { assert.deepEqual(payload, { p_limit: 4 }); return json(options.claims ?? [job]); }
      if (url.endsWith("adse_resolve_push_recipient")) {
        assert.equal(payload.p_job, JOB); assert.equal(payload.p_claim, CLAIM);
        return json(options.recipient ? options.recipient(payload.p_device) : (payload.p_device === DEVICE_A
          ? { token: DEVICE_TOKEN_A, userId: USER_A, bindingId: BIND_A, title: "Adil yeni bir film ekledi" }
          : { token: DEVICE_TOKEN_B, userId: USER_B, bindingId: BIND_B, title: "Adil yeni bir film ekledi" }));
      }
      if (url.endsWith("adse_complete_push_job")) { completions.push(payload); return json(null); }
      if (url.endsWith("adse_configure_push")) { assert.deepEqual(payload, { p_url: `${API}/functions/v1/push-dispatch`, p_secret: SECRET, p_enabled: true }); return json(null); }
      if (url.endsWith("adse_publish_release")) { assert.deepEqual(payload, { p_version: manifest.version, p_build_id: manifest.buildId, p_built_at: manifest.builtAt }); return json(2); }
    }
    assert.equal(url, "https://fcm.googleapis.com/v1/projects/fixture-push/messages:send");
    assert.equal(new Headers(init.headers).get("Authorization"), `Bearer ${OAUTH_TOKEN}`);
    return options.provider?.(JSON.parse(String(init.body)).message.token) ?? json({ name: "projects/fixture-push/messages/fixture" });
  };
  return { calls, completions, handler: createPushDispatchHandler({ getEnv: name => env[name], fetcher, now: () => NOW, crypto: webcrypto as Crypto, timeoutMs: options.timeoutMs }) };
}

function request(body: unknown = { action: "dispatch" }, options: { secret?: string | null; method?: string; origin?: string } = {}) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (options.secret !== null) headers.set("x-adse-push-secret", options.secret ?? SECRET);
  if (options.origin) headers.set("Origin", options.origin);
  return new Request(`${API}/functions/v1/push-dispatch`, { method: options.method ?? "POST", headers,
    body: options.method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
}

describe("protected push dispatcher", () => {
  it("does not let public/user requests, browser origins or extra recipient/text/URL fields authorize sending", async () => {
    for (const req of [request(undefined, { secret: null }), request(undefined, { secret: "bad" }), request(undefined, { origin: "https://makel196.github.io" }), request(undefined, { method: "GET" })]) {
      const f = fixture();
      assert.ok([401, 403, 405].includes((await f.handler(req)).status));
      assert.equal(f.calls.length, 0);
    }
    for (const body of [{ action: "dispatch", token: DEVICE_TOKEN_A }, { action: "release", url: "https://evil.example" }, { action: "release", title: "own title" }, { action: "other" }, "x".repeat(1025)]) {
      const f = fixture(); assert.equal((await f.handler(request(body))).status, 400); assert.equal(f.calls.length, 0);
    }
  });

  it("keeps delivery unclaimed until Firebase is configured and never returns credentials", async () => {
    for (const environment of [{ FIREBASE_SERVICE_ACCOUNT_JSON: undefined }, { ADSE_PUSH_WEBHOOK_SECRET: undefined }, { SUPABASE_SERVICE_ROLE_KEY: undefined }]) {
      const f = fixture({ environment });
      const result = await f.handler(request());
      assert.equal(result.status, 503); assert.equal(f.calls.length, 0);
      const body = await result.text(); assert.ok(!body.includes(SECRET) && !body.includes(SERVICE));
    }
  });

  it("configures only the validated runtime project with its existing secret and never returns the values", async () => {
    const f = fixture({ environment: { FIREBASE_SERVICE_ACCOUNT_JSON: undefined } });
    const result = await f.handler(request({ action: "configure" }));
    assert.equal(result.status, 200); assert.deepEqual(await result.json(), { configured: true });
    assert.equal(f.calls.length, 1); assert.equal(f.calls[0].url, `${API}/rest/v1/rpc/adse_configure_push`);
    for (const req of [request({ action: "configure" }, { secret: null }), request({ action: "configure" }, { origin: "https://makel196.github.io" }), request({ action: "configure", p_url: "https://evil.example" })]) {
      const blocked = fixture(); assert.ok([400, 401, 403].includes((await blocked.handler(req)).status)); assert.equal(blocked.calls.length, 0);
    }
  });

  it("signs Google OAuth with the private key and fixed scope/audience, then sends both members data-only binding-scoped messages", async () => {
    const f = fixture();
    const result = await f.handler(request());
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { jobs: 1, sent: 2 });
    const oauth = f.calls.find(call => call.url === "https://oauth2.googleapis.com/token")!;
    const assertion = new URLSearchParams(String(oauth.init.body)).get("assertion")!;
    const [header, claim, signature] = assertion.split(".");
    assert.deepEqual(JSON.parse(Buffer.from(header, "base64url").toString()), { alg: "RS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(claim, "base64url").toString());
    assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
    assert.equal(claims.scope, "https://www.googleapis.com/auth/firebase.messaging");
    assert.equal(claims.exp - claims.iat, 3600);
    assert.equal(await webcrypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, Buffer.from(signature, "base64url"), new TextEncoder().encode(`${header}.${claim}`)), true);
    const messages = f.calls.filter(call => call.url.startsWith("https://fcm.googleapis.com/"));
    assert.equal(messages.length, 2);
    for (const [index, call] of messages.entries()) {
      const payload = JSON.parse(String(call.init.body));
      assert.deepEqual(Object.keys(payload.message).sort(), ["android", "data", "token"]);
      assert.deepEqual(payload.message.data, { type: "adse-new-changes", eventId: EVENT, bindingId: index === 0 ? BIND_A : BIND_B, title: "Adil yeni bir film ekledi" });
      assert.equal(payload.message.android.priority, "high");
      assert.equal(payload.message.android.ttl, "86400s");
      assert.equal(payload.message.android.collapse_key, undefined);
      assert.ok(!String(call.init.body).includes(ROOM));
      assert.ok(!String(call.init.body).includes("notification"));
    }
    assert.deepEqual(f.completions[0].p_results, [{ device: DEVICE_A, status: "sent" }, { device: DEVICE_B, status: "sent" }]);
    assert.equal(f.calls.filter(call => call.url.endsWith("adse_resolve_push_recipient")).length, 2);
  });

  it("rechecks a removed membership and does not send to a stale device binding", async () => {
    const f = fixture({ recipient: device => device === DEVICE_A ? null : { token: DEVICE_TOKEN_B, userId: USER_B, bindingId: BIND_B } });
    assert.deepEqual(await (await f.handler(request())).json(), { jobs: 1, sent: 1 });
    assert.deepEqual(f.completions[0].p_results, [{ device: DEVICE_A, status: "skipped" }, { device: DEVICE_B, status: "sent" }]);
    assert.equal(f.calls.filter(call => call.url.startsWith("https://fcm.googleapis.com/")).length, 1);
  });

  it("disables only explicit UNREGISTERED tokens while preserving transient failures for SQL backoff", async () => {
    const f = fixture({ provider: token => token === DEVICE_TOKEN_A
      ? json({ error: { details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }] } }, 404)
      : json({ error: { status: "UNAVAILABLE", message: credential } }, 503) });
    const result = await f.handler(request());
    assert.equal(result.status, 200);
    assert.deepEqual(f.completions[0].p_results, [{ device: DEVICE_A, status: "invalid", token: DEVICE_TOKEN_A }, { device: DEVICE_B, status: "retry" }]);
    assert.ok(!(await result.text()).includes("PRIVATE KEY"));
    const generic404 = fixture({ claims: [{ ...job, devices: [{ id: DEVICE_A }] }], provider: () => json({ error: { status: "NOT_FOUND" } }, 404) });
    await generic404.handler(request());
    assert.deepEqual(generic404.completions[0].p_results, [{ device: DEVICE_A, status: "retry" }]);
  });

  it("rejects malformed or missing binding IDs before any provider message", async () => {
    const f = fixture({ claims: [{ ...job, devices: [{ id: DEVICE_A }] }], recipient: () => ({ token: DEVICE_TOKEN_A, userId: USER_A, bindingId: "bad" }) });
    await f.handler(request());
    assert.equal(f.calls.filter(call => call.url.startsWith("https://fcm.googleapis.com/")).length, 0);
    assert.deepEqual(f.completions[0].p_results, [{ device: DEVICE_A, status: "retry" }]);
    const oversized = fixture({ claims: Array(5).fill(job) });
    assert.equal((await oversized.handler(request())).status, 502);
    assert.equal(oversized.calls.filter(call => call.url.startsWith("https://fcm.googleapis.com/")).length, 0);
  });

  it("uses only a bounded printable server title and falls back from unsafe text", async () => {
    const f = fixture({ claims: [{ ...job, devices: [{ id: DEVICE_A }] }], recipient: () => ({ token: DEVICE_TOKEN_A, userId: USER_A, bindingId: BIND_A, title: "unsafe\nname" }) });
    await f.handler(request());
    const payload = JSON.parse(String(f.calls.find(call => call.url.startsWith("https://fcm.googleapis.com/"))!.init.body));
    assert.equal(payload.message.data.title, "ADSE’de yeni bir şey var");
    assert.deepEqual(Object.keys(payload.message.data).sort(), ["bindingId", "eventId", "title", "type"]);
  });

  it("release requests fetch only the fixed manifest and ignore its freeform notes", async () => {
    const f = fixture({ environment: { FIREBASE_SERVICE_ACCOUNT_JSON: undefined } });
    const result = await f.handler(request({ action: "release" }));
    assert.deepEqual(await result.json(), { created: 2, pushReady: false });
    assert.equal(f.calls.length, 2);
    assert.ok(f.calls[0].url.startsWith("https://makel196.github.io/adse/version.json?t="));
    assert.ok(!String(f.calls[1].init.body).includes(manifest.notes));
    for (const altered of [{ ...manifest, buildId: "https://evil.example" }, { ...manifest, builtAt: "2027-01-01T00:00:00Z" }, { version: "2.4.0" }]) {
      const invalid = fixture({ manifest: altered }); assert.equal((await invalid.handler(request({ action: "release" }))).status, 502); assert.equal(invalid.calls.length, 1);
    }
  });

  it("provider error bodies and oversized responses cannot expose credentials", async () => {
    const f = fixture({ oauth: () => new Response("x".repeat(32769)) });
    const result = await f.handler(request());
    assert.equal(result.status, 502); assert.equal(f.calls.length, 1);
    const text = await result.text(); assert.ok(!text.includes(SERVICE) && !text.includes(SECRET) && !text.includes("PRIVATE KEY"));
  });

  it("bounds stalled network calls and caches only the short-lived OAuth token", async () => {
    const stalled = fixture({ timeoutMs: 50, oauth: init => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error(credential)), { once: true });
    }) });
    const result = await stalled.handler(request());
    assert.equal(result.status, 502); assert.equal(stalled.calls.length, 1); assert.ok(!(await result.text()).includes("PRIVATE KEY"));
    const cached = fixture({ claims: [] });
    await cached.handler(request()); await cached.handler(request());
    assert.equal(cached.calls.filter(call => call.url === "https://oauth2.googleapis.com/token").length, 1);
    assert.equal(cached.calls.filter(call => call.url.endsWith("adse_claim_push_jobs")).length, 2);
  });
});

describe("notification SQL static permission guards (not a live PostgreSQL execution)", () => {
  const sql = readFileSync(new URL("../../migrations/202612120005_notifications.sql", import.meta.url), "utf8");
  it("keeps client scope explicit and private send functions service-only", () => {
    for (const name of ["adse_list_notifications", "adse_mark_notifications_read", "adse_register_push_token", "adse_unregister_push_token"]) {
      const body = sql.split(`function public.${name}(`)[1].split("end $$;")[0];
      assert.match(body, /^p_room uuid/);
      assert.match(body, /perform public\.adse_notification_require_room\(p_room\)/);
    }
    assert.match(sql, /user_id=auth\.uid\(\) and room_id=p_room/);
    assert.match(sql, /auth\.role\(\),''\)<>'service_role'/);
    assert.match(sql, /from public,anon,authenticated/);
    assert.match(sql, /revoke all on public\.adse_notifications[\s\S]+public\.adse_push_config/);
    assert.match(sql, /returns jsonb[\s\S]+jsonb_build_object\('bindingId',binding\)/);
    assert.match(sql, /existing\.token<>p_token/);
  });
  it("uses update-only authenticated server events, bounded summaries and durable leases/retries", () => {
    const schema = readFileSync(new URL("../../schema.sql", import.meta.url), "utf8").replace(/\r\n?/g, "\n").trimEnd();
    assert.ok(schema.endsWith(sql.replace(/\r\n?/g, "\n").trimEnd()));
    assert.match(sql, /create trigger adse_state_notifications after update of payload/);
    assert.match(sql, /auth\.uid\(\) is null or auth\.role\(\)<>'authenticated'/);
    for (const key of ["movies", "savingEntries", "savingGoals", "challenges", "quizRounds", "places", "foods", "activities", "specialDates", "loveNotes", "monthlyTargets", "partnerProfiles", "partnerStatuses", "reflexRecords", "bonusPoints", "relationshipStartDate"]) assert.ok(sql.includes(`'${key}'`));
    assert.match(sql, /changed>8/); assert.match(sql, /least\(greatest\(p_count,1\),9999\)/);
    assert.match(sql, /skip locked/); assert.match(sql, /attempts>=8/);
    assert.match(sql, /claimed_until>=now\(\)/);
    assert.match(sql, /join public\.adse_members m on m\.user_id=d\.user_id and m\.room_id=o\.room_id/);
    assert.match(sql, /unique \(room_id, source_key\)/);
    assert.match(sql, /built_at>=p_built_at/);
  });
});

// Optional real PostgreSQL/WASM execution with an isolated test-only PGlite install.
// No Supabase project, credentials, HTTP extension or application dependency is used.
it("executes notification migration semantics in isolated PostgreSQL fixtures", { skip: !process.env.ADSE_PGLITE_MODULE }, async (t) => {
  const { PGlite } = await import(pathToFileURL(process.env.ADSE_PGLITE_MODULE!).href);
  const db = new PGlite();
  const OTHER_ROOM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const OUTSIDER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const INSTALL_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const INSTALL_B = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const baseline = {
    version: 1, lastModifiedAt: 1000, relationshipStartDate: "2025-10-25",
    partnerProfiles: { adil: { name: "First", updatedAt: 1000 }, sevgi: { name: "Second", updatedAt: 1000 } },
    partnerStatuses: { adil: { mood: "mutlu", message: "", updatedAt: 1000 }, sevgi: { mood: "sakin", message: "", updatedAt: 1000 } },
    movies: [], savingEntries: [], savingGoals: [], challenges: [], quizRounds: [], places: [], foods: [], activities: [], loveNotes: [],
    specialDates: [{ id: "milestone-relationship", title: "Story", date: "2025-10-25", repeatYearly: true, icon: "heart", updatedAt: 1000 }],
    monthlyTargets: {}, reflexRecords: {}, bonusPoints: { adil: 0, sevgi: 0 },
  };
  let state: any = structuredClone(baseline);
  let revision = 0;
  const scalar = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0]?.value;
  const identity = async (user = USER_A, role = "authenticated") => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)", [user, role]);
  };
  const reset = async () => {
    await db.exec("reset role; truncate public.adse_notifications cascade; truncate public.adse_push_devices cascade; truncate public.adse_release_builds; truncate public.adse_notification_history_rooms;");
    await identity(USER_A, "service_role");
    state = structuredClone(baseline); revision = 0;
    await db.query("update public.adse_states set payload=$1::jsonb,revision=0 where room_id=$2", [JSON.stringify(state), ROOM]);
    await identity();
  };
  const mutate = async (change: (next: any) => void, expected = revision) => {
    const next = structuredClone(state); next.lastModifiedAt += 100; change(next);
    const value = await scalar("select public.adse_write_state($1,$2,$3::jsonb) as value", [ROOM, expected, JSON.stringify(next)]);
    if (value.applied) { state = next; revision++; }
    return value;
  };
  const events = () => db.query("select id,kind,category,action,title,body,actor,target_tab,entity_id,historical from public.adse_notifications where room_id=$1 order by created_at,id", [ROOM]).then((result: any) => result.rows);
  const movie = (id = "movie-1") => ({ id, title: "PRIVATE FILM TITLE", mediaType: "film", genre: "", status: "watchlist", addedBy: "adil", note: "private note", ratings: {}, updatedAt: 2000 });
  const register = (token: string, device: string, room = ROOM) => scalar("select public.adse_register_push_token($1,$2,$3) as value", [room, token, device]);
  const claim = () => scalar("select public.adse_claim_push_jobs(4) as value");
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role',true) $$;
      grant usage on schema auth to anon,authenticated,service_role;
      create table public.adse_rooms(id uuid primary key);
      create table public.adse_members(user_id uuid primary key references auth.users(id),room_id uuid references public.adse_rooms(id),partner text);
      create table public.adse_states(room_id uuid primary key references public.adse_rooms(id),payload jsonb,revision bigint,updated_at timestamptz default now());
      create function public.adse_is_member(p_room uuid) returns boolean language sql stable security definer as $$ select exists(select 1 from public.adse_members where room_id=p_room and user_id=auth.uid()) $$;
      create schema extensions;
      -- External extension substitute only for deterministic event source IDs, not security verification.
      create function extensions.digest(text,text) returns bytea language sql immutable as $$ select decode(md5($1),'hex') $$;`);
    const original = readFileSync(new URL("../../schema.sql", import.meta.url), "utf8");
    for (const name of ["adse_validate_payload", "adse_write_state"]) {
      const existing = original.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`));
      assert.ok(existing); await db.exec(existing[0]);
    }
    await db.query("insert into auth.users(id) values($1),($2),($3)", [USER_A, USER_B, OUTSIDER]);
    await db.query("insert into public.adse_rooms(id) values($1),($2)", [ROOM, OTHER_ROOM]);
    await db.query("insert into public.adse_members(user_id,room_id,partner) values($1,$3,'adil'),($2,$3,'sevgi'),($4,$5,'adil')", [USER_A, USER_B, ROOM, OUTSIDER, OTHER_ROOM]);
    await db.query("insert into public.adse_states(room_id,payload,revision) values($1,$2::jsonb,0)", [ROOM, JSON.stringify(state)]);
    await db.exec(readFileSync(new URL("../../migrations/202612120005_notifications.sql", import.meta.url), "utf8"));

    await t.test("no backfill, failed CAS, metadata, ordering, tombstones and replay are silent", async () => {
      await reset();
      assert.equal((await events()).length, 0);
      assert.equal((await mutate(next => next.movies.push(movie()), 99)).applied, false);
      assert.equal((await events()).length, 0);
      await mutate(next => next.movies.push(movie(), movie("movie-2")));
      assert.equal((await events()).length, 2);
      await mutate(next => { next.version++; next.movies.reverse(); next.movies.forEach((item: any) => { item.updatedAt++; item.createdAt = "metadata"; }); });
      assert.equal((await events()).length, 2);
      await mutate(next => next.movies.push({ ...movie("missing-tombstone"), deleted: true }));
      assert.equal((await events()).length, 2);
      await mutate(next => { next.movies[0].deleted = true; next.movies[0].updatedAt += 10; });
      assert.equal((await events()).length, 3);
      await mutate(next => { next.movies[0].note = "changed while deleted"; next.movies[0].updatedAt++; });
      assert.equal((await events()).length, 3);
      await mutate(next => { next.movies = next.movies.filter((item: any) => !item.deleted); });
      assert.equal((await events()).length, 3);
      await mutate(next => { next.movies[0].title = "stale replay"; next.movies[0].updatedAt = 1; });
      assert.equal((await events()).length, 3);
    });

    await t.test("story/milestone, quiz/reflex bonus coalesce while independent bonus remains", async () => {
      await reset();
      await mutate(next => { next.relationshipStartDate = "2025-11-01"; Object.assign(next.specialDates[0], { date: next.relationshipStartDate, updatedAt: 2000 }); });
      assert.deepEqual((await events()).map((event: any) => event.category), ["relationship"]);
      await reset();
      await mutate(next => { next.quizRounds.push({ id: "quiz", question: "PRIVATE", author: "sevgi", secretAnswer: "SECRET", options: ["B", "A"], guessedAnswer: "SECRET", guessedBy: "adil", isCorrect: true, updatedAt: 2000 }); next.bonusPoints.adil = 5; });
      assert.equal((await events()).length, 1);
      assert.ok(!JSON.stringify(await events()).includes("SECRET"));
      await reset();
      await mutate(next => { next.reflexRecords.adil = { partner: "adil", bestMs: 200, updatedAt: 2000 }; next.bonusPoints.adil = 3; });
      assert.equal((await events()).length, 1);
      await reset();
      await mutate(next => { next.reflexRecords.adil = { partner: "adil", bestMs: 200, updatedAt: 2000 }; next.bonusPoints.adil = 3; next.bonusPoints.sevgi = 2; });
      assert.equal((await events()).length, 2);
      assert.ok(!(JSON.stringify(await events())).includes("SECRET"));
      await reset(); await mutate(next => { next.bonusPoints.adil = 7; }); await mutate(next => { next.bonusPoints.adil = 3; });
      assert.equal((await events()).length, 2);
    });

    await t.test("legacy hydration of empty collections and zero-stamp profiles/statuses is silent", async () => {
      for (const names of [["", ""], ["Adil", "Sevgi"]]) {
        await reset(); await identity(USER_A, "service_role");
        state = { version: 1, lastModifiedAt: 1000 };
        await db.query("update public.adse_states set payload=$1::jsonb,revision=0 where room_id=$2", [JSON.stringify(state), ROOM]);
        await identity();
        await mutate(next => {
          const timestamp = next.lastModifiedAt;
          Object.assign(next, structuredClone(baseline), {
            relationshipStartDate: "", specialDates: [], lastModifiedAt: timestamp,
            partnerProfiles: { adil: { name: names[0], updatedAt: 0 }, sevgi: { name: names[1], updatedAt: 0 } },
            partnerStatuses: { adil: { mood: "sakin", message: "", updatedAt: 0 }, sevgi: { mood: "sakin", message: "", updatedAt: 0 } },
          });
        });
        assert.equal((await events()).length, 0);
      }
      await mutate(next => {
        next.partnerProfiles.sevgi = { name: "Ece", updatedAt: 2000 };
        next.partnerStatuses.adil = { mood: "romantik", message: "Real user edit", updatedAt: 2000 };
      });
      assert.deepEqual((await events()).map((event: any) => event.category).sort(), ["moods", "profiles"]);
      await reset(); await identity(USER_A, "service_role");
      state.movies.push({ ...movie("legacy-sample"), updatedAt: 1765500000000 });
      state.monthlyTargets["2025-12"] = { amount: 5000, updatedAt: 1765500000000 };
      state.partnerStatuses.adil = { mood: "ozledim", message: "Old sample", updatedAt: 1765500000000 };
      await db.query("update public.adse_states set payload=$1::jsonb where room_id=$2", [JSON.stringify(state), ROOM]);
      await identity(); await mutate(next => {
        next.movies[0] = { ...next.movies[0], deleted: true, updatedAt: 1765500000001 };
        next.monthlyTargets["2025-12"] = { amount: 0, updatedAt: 1765500000001 };
        next.partnerStatuses.adil = { mood: "sakin", message: "", updatedAt: 1765500000001 };
      });
      assert.equal((await events()).length, 0);
    });

    await t.test("maps, semantic dates and note subtypes produce bounded generic events", async () => {
      for (const [category, change] of [
        ["profiles", (next: any) => { next.partnerProfiles.adil.name = "CHANGED PRIVATE NAME"; next.partnerProfiles.adil.updatedAt = 2000; }],
        ["moods", (next: any) => { next.partnerStatuses.sevgi.message = "PRIVATE MESSAGE"; next.partnerStatuses.sevgi.updatedAt = 2000; }],
        ["savings", (next: any) => { next.monthlyTargets["2026-12"] = { monthKey: "2026-12", amount: 12345, updatedAt: 2000 }; }],
        ["music", (next: any) => next.loveNotes.push({ id: "song", author: "adil", text: "[müzik:v1]\nŞarkı: PRIVATE", updatedAt: 2000 })],
        ["poetry", (next: any) => next.loveNotes.push({ id: "poem", author: "adil", text: "[şiir]\nPRIVATE", updatedAt: 2000 })],
      ] as const) {
        await reset(); await mutate(change); const list = await events(); assert.equal(list.length, 1); assert.equal(list[0].category, category); assert.ok(!JSON.stringify(list).includes("PRIVATE"));
        if (category === "poetry") assert.equal(list[0].target_tab, "home");
      }
      for (const [key, category, item] of [
        ["savingEntries", "savings", { id: "entry", amount: 10, monthKey: "2026-12", addedBy: "adil", note: "private", updatedAt: 2000 }],
        ["savingGoals", "savings", { id: "goal", title: "private", targetAmount: 100, icon: "heart", accent: "rose", updatedAt: 2000 }],
        ["challenges", "games", { id: "challenge", title: "private", description: "", scores: { adil: 1, sevgi: 0 }, targetScore: 10, createdBy: "adil", updatedAt: 2000 }],
        ["quizRounds", "games", { id: "quiz", question: "private", author: "adil", secretAnswer: "secret", options: ["a", "b"], updatedAt: 2000 }],
        ["places", "places", { id: "place", name: "private", city: "", category: "kafe", visited: false, addedBy: "adil", note: "", updatedAt: 2000 }],
        ["foods", "foods", { id: "food", name: "private", placeName: "", category: "kahve", tried: false, addedBy: "adil", ratings: {}, note: "", updatedAt: 2000 }],
        ["activities", "activities", { id: "activity", title: "private", description: "", category: "romantik", completed: false, addedBy: "adil", updatedAt: 2000 }],
        ["specialDates", "dates", { id: "custom-date", title: "private", date: "2026-12-12", repeatYearly: true, icon: "heart", updatedAt: 2000 }],
        ["loveNotes", "notes", { id: "note", author: "adil", text: "private", updatedAt: 2000 }],
      ] as const) {
        await reset(); await mutate(next => next[key].push(item)); const list = await events(); assert.equal(list.length, 1); assert.equal(list[0].category, category);
      }
      await reset(); await mutate(next => next.movies.push(movie()));
      const before = (await events()).length;
      await mutate(next => { next.movies[0].watchedAt = "2026-12-12"; next.movies[0].updatedAt++; });
      assert.equal((await events()).length, before + 1);
      await reset(); await mutate(next => { for (let index = 0; index < 20; index++) next.movies.push(movie(`import-${index}`)); });
      const summary = await events(); assert.equal(summary.length, 1); assert.equal(summary[0].action, "summary"); assert.ok(summary[0].title.includes("20"));
    });

    await t.test("lazy history restores only real current records once, marks both read and never queues old pushes/releases", async () => {
      await reset(); await identity(USER_A, "service_role");
      const sourceTime = Date.parse("2025-03-04T12:34:56Z");
      state = { ...structuredClone(baseline), relationshipStartDate: "", specialDates: [], lastModifiedAt: sourceTime,
        partnerProfiles: { adil: { name: "", updatedAt: 0 }, sevgi: { name: "", updatedAt: 0 } },
        partnerStatuses: { adil: { mood: "sakin", message: "", updatedAt: 0 }, sevgi: { mood: "sakin", message: "", updatedAt: 0 } },
        movies: [{ ...movie("old-film"), updatedAt: sourceTime }, { ...movie("deleted-film"), updatedAt: sourceTime, deleted: true }, { ...movie("sample-film"), updatedAt: 1765500000000 }],
        savingEntries: [{ id: "old-saving", amount: 10, addedBy: "sevgi", createdAt: "2024-02-03T04:05:06Z", updatedAt: sourceTime }],
        loveNotes: [{ id: "old-note", text: "private note", author: "adil", createdAt: "2025-01-02", updatedAt: sourceTime },
          { id: "old-song", text: "[müzik:v1]\nold song", author: "sevgi", updatedAt: sourceTime },
          { id: "old-poem", text: "[şiir]\nold poem", author: "adil", updatedAt: sourceTime }],
        activities: [{ id: "system-sample", title: "sample", addedBy: "sistem", updatedAt: sourceTime }],
        quizRounds: [{ id: "old-quiz", question: "private question", author: "adil", updatedAt: sourceTime }],
        monthlyTargets: { "2025-03": { amount: 0, updatedAt: sourceTime } },
      };
      await db.query("update public.adse_states set payload=$1::jsonb,revision=0 where room_id=$2", [JSON.stringify(state), ROOM]);
      await identity(); await mutate(next => next.movies.push(movie("already-live")));
      assert.equal(await scalar("select count(*)::int as value from public.adse_push_outbox"), 1);
      await db.exec("set role authenticated");
      const first = await scalar("select public.adse_list_notifications($1,100) as value", [ROOM]);
      const history = first.filter((item: any) => item.historical);
      assert.equal(history.length, 6); assert.equal(first.length, 7);
      assert.ok(history.every((item: any) => item.read && item.kind === "activity" && item.entityId));
      assert.ok(!history.some((item: any) => ["deleted-film", "sample-film", "system-sample", "already-live"].includes(item.entityId)));
      assert.equal(Date.parse(history.find((item: any) => item.entityId === "old-film").createdAt), sourceTime);
      assert.equal(Date.parse(history.find((item: any) => item.entityId === "old-saving").createdAt), Date.parse("2024-02-03T04:05:06Z"));
      assert.equal(Date.parse(history.find((item: any) => item.entityId === "old-note").createdAt), Date.parse("2025-01-02T00:00:00Z"));
      assert.equal(history.find((item: any) => item.entityId === "old-poem").targetTab, "home");
      await identity(USER_B);
      assert.equal((await scalar("select public.adse_list_notifications($1,100) as value", [ROOM])).filter((item: any) => item.historical).length, 6);
      assert.ok((await scalar("select public.adse_list_notifications($1,100) as value", [ROOM])).filter((item: any) => item.historical).every((item: any) => item.read));
      await db.exec("reset role");
      assert.equal(await scalar("select count(*)::int as value from public.adse_notification_history_rooms where room_id=$1", [ROOM]), 1);
      assert.equal(await scalar("select count(*)::int as value from public.adse_push_outbox"), 1);
      assert.equal(await scalar("select count(*)::int as value from public.adse_notifications where historical and kind='release'"), 0);
    });

    await t.test("both members see activity and have independent read receipts; outsiders and wrong rooms fail", async () => {
      await reset(); await mutate(next => next.movies.push(movie()));
      const id = (await events())[0].id;
      await db.exec("set role authenticated");
      let list = await scalar("select public.adse_list_notifications($1,100) as value", [ROOM]);
      assert.equal(list[0].actor, "adil"); assert.equal(list[0].read, false);
      assert.equal(list[0].entityId, "movie-1"); assert.equal(list[0].historical, false);
      await db.query("select public.adse_mark_notifications_read($1,$2::uuid[])", [ROOM, [id]]);
      list = await scalar("select public.adse_list_notifications($1,100) as value", [ROOM]); assert.equal(list[0].read, true);
      await identity(USER_B); list = await scalar("select public.adse_list_notifications($1,100) as value", [ROOM]); assert.equal(list[0].read, false);
      await mutate(next => { next.movies[0].note = "Another seat edited"; next.movies[0].updatedAt = 3000; });
      assert.equal((await scalar("select public.adse_list_notifications($1,100) as value", [ROOM])).find((event: any) => event.id !== id).actor, "sevgi");
      await assert.rejects(db.query("select public.adse_list_notifications($1,100)", [OTHER_ROOM]), (error: any) => error.code === "42501");
      await identity(OUTSIDER); await assert.rejects(db.query("select public.adse_list_notifications($1,100)", [ROOM]), (error: any) => error.code === "42501");
      await db.exec("set role anon"); await assert.rejects(db.query("select * from public.adse_notifications"), (error: any) => error.code === "42501");
      await db.exec("reset role");
    });

    await t.test("registration keeps a stable binding and requires token proof for another owner", async () => {
      await reset(); await db.exec("set role authenticated");
      const first = await register(DEVICE_TOKEN_A, INSTALL_A);
      assert.ok(UUID.test(first.bindingId)); assert.deepEqual(await register(DEVICE_TOKEN_A, INSTALL_A), first);
      await identity(USER_B);
      await assert.rejects(register(DEVICE_TOKEN_B, INSTALL_A), (error: any) => error.code === "42501");
      const reassigned = await register(DEVICE_TOKEN_A, INSTALL_A); assert.notEqual(reassigned.bindingId, first.bindingId);
      await identity(USER_A);
      assert.equal(await scalar("select count(*)::int as value from public.adse_push_devices"), 0);
      await db.exec("reset role");
      await identity(USER_B);
      await db.query("update public.adse_members set room_id=$1,partner='sevgi' where user_id=$2", [OTHER_ROOM, USER_B]);
      const anotherRoom = await register(DEVICE_TOKEN_A, INSTALL_A, OTHER_ROOM);
      assert.notEqual(anotherRoom.bindingId, reassigned.bindingId);
      await db.query("update public.adse_members set room_id=$1,partner='sevgi' where user_id=$2", [ROOM, USER_B]);
    });

    await t.test("outbox leases deduplicate, recheck membership and back off/revoke invalid tokens", async () => {
      await reset(); const bindingA = await register(DEVICE_TOKEN_A, INSTALL_A); await identity(USER_B); await register(DEVICE_TOKEN_B, INSTALL_B); await identity();
      await mutate(next => next.movies.push(movie()));
      await identity(USER_A, "service_role");
      const claimed = (await claim())[0]; assert.equal(claimed.devices.length, 2); assert.deepEqual(await claim(), []);
      const devices = (await db.query("select id,user_id from public.adse_push_devices")).rows;
      const deviceA = devices.find((item: any) => item.user_id === USER_A).id;
      const deviceB = devices.find((item: any) => item.user_id === USER_B).id;
      const resolved = await scalar("select public.adse_resolve_push_recipient($1,$2,$3) as value", [claimed.id, claimed.claim, deviceA]);
      assert.equal(resolved.bindingId, bindingA.bindingId); assert.equal(resolved.title, "First yeni bir film ekledi");
      await db.query("update public.adse_states set payload=jsonb_set(payload,'{partnerProfiles,adil,name}',to_jsonb($1::text)) where room_id=$2", ["Current actor", ROOM]);
      assert.equal((await scalar("select public.adse_resolve_push_recipient($1,$2,$3) as value", [claimed.id, claimed.claim, deviceA])).title, "Current actor yeni bir film ekledi");
      await db.query("update public.adse_states set payload=jsonb_set(payload,'{partnerProfiles,adil,name}',to_jsonb($1::text)) where room_id=$2", ["unsafe\nname", ROOM]);
      assert.equal((await scalar("select public.adse_resolve_push_recipient($1,$2,$3) as value", [claimed.id, claimed.claim, deviceA])).title, "Birinci kişi yeni bir film ekledi");
      await db.query("delete from public.adse_members where user_id=$1", [USER_B]);
      assert.equal(await scalar("select public.adse_resolve_push_recipient($1,$2,$3) as value", [claimed.id, claimed.claim, deviceB]), null);
      await db.query("select public.adse_complete_push_job($1,$2,$3::jsonb)", [claimed.id, claimed.claim, JSON.stringify([{ device: deviceA, status: "retry" }])]);
      assert.equal(await scalar("select status as value from public.adse_push_outbox where id=$1", [claimed.id]), "pending"); assert.deepEqual(await claim(), []);
      assert.equal(await scalar("select (next_attempt_at>now()+interval '20 seconds') as value from public.adse_push_outbox where id=$1", [claimed.id]), true);
      await db.query("update public.adse_push_outbox set next_attempt_at=now()-interval '1 second' where id=$1", [claimed.id]);
      const retry = (await claim())[0]; assert.notEqual(retry.claim, claimed.claim);
      await db.query("select public.adse_complete_push_job($1,$2,$3::jsonb)", [retry.id, claimed.claim, "[]"]);
      assert.equal(await scalar("select claim_token as value from public.adse_push_outbox where id=$1", [retry.id]), retry.claim);
      await identity(); await register(DEVICE_TOKEN_A + "_rotated", INSTALL_A); await identity(USER_A, "service_role");
      await db.query("select public.adse_complete_push_job($1,$2,$3::jsonb)", [retry.id, retry.claim, JSON.stringify([{ device: deviceA, status: "invalid", token: DEVICE_TOKEN_A }])]);
      assert.equal(await scalar("select enabled as value from public.adse_push_devices where id=$1", [deviceA]), true);
      await db.query("update public.adse_push_outbox set next_attempt_at=now()-interval '1 second' where id=$1", [retry.id]);
      const rotatedRetry = (await claim())[0];
      await db.query("select public.adse_complete_push_job($1,$2,$3::jsonb)", [rotatedRetry.id, rotatedRetry.claim, JSON.stringify([{ device: deviceA, status: "invalid", token: DEVICE_TOKEN_A + "_rotated" }])]);
      assert.equal(await scalar("select enabled as value from public.adse_push_devices where id=$1", [deviceA]), false);
      assert.equal(await scalar("select status as value from public.adse_push_outbox where id=$1", [retry.id]), "complete");
      await db.query("update public.adse_push_outbox set status='pending',attempts=8,next_attempt_at=now()-interval '1 second' where id=$1", [retry.id]);
      assert.deepEqual(await claim(), []);
      assert.equal(await scalar("select status as value from public.adse_push_outbox where id=$1", [retry.id]), "failed");
      await db.query("insert into public.adse_members(user_id,room_id,partner) values($1,$2,'sevgi')", [USER_B, ROOM]);
    });

    await t.test("release broadcasts are service-only, deduplicated and reject stale/future manifests", async () => {
      await reset();
      await assert.rejects(db.query("select public.adse_publish_release($1,$2,$3)", [manifest.version, manifest.buildId, manifest.builtAt]), (error: any) => error.code === "42501");
      await identity(USER_A, "service_role");
      const args = [manifest.version, manifest.buildId, manifest.builtAt];
      assert.equal(await scalar("select public.adse_publish_release($1,$2,$3) as value", args), 2);
      assert.equal(await scalar("select public.adse_publish_release($1,$2,$3) as value", args), 0);
      assert.equal(await scalar("select public.adse_publish_release('1.0.0','older','2025-01-01T00:00:00Z') as value"), 0);
      await assert.rejects(db.query("select public.adse_publish_release('99.0.0','future',now()+interval '1 day')"), (error: any) => error.code === "22023");
      assert.equal(await scalar("select public.adse_kick_push() as value"), null);
    });
  } finally { await db.close(); }
});
