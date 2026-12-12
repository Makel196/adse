import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createVoiceIceHandler } from "./handler.ts";

const ORIGIN = "https://makel196.github.io";
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ROOM = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const TOKEN = "fixture_user_session_token";
const KEY = "fixture_per_credential_api_key_only";
const PUBLIC_KEY = "sb_publishable_fixture_only_123456789";
const ICE = [
  { urls: "stun:stun.relay.metered.ca:80" },
  { urls: ["turn:global.relay.metered.ca:80", "turns:global.relay.metered.ca:443?transport=tcp"], username: "fixture_turn_user", credential: "fixture_turn_password" },
];
const room = { id: ROOM, partner: "adil", members: [{ userId: USER, partner: "adil" }, { userId: OTHER, partner: "sevgi" }] };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

function fixture(options: { auth?: Response; member?: Response; relay?: () => Response; relayError?: string; missing?: string[]; environment?: Record<string, string> } = {}) {
  const environment: Record<string, string> = {
    SUPABASE_URL: "https://project.example.invalid",
    SUPABASE_ANON_KEY: PUBLIC_KEY,
    METERED_DOMAIN: "adse-fixture.metered.live",
    METERED_TURN_API_KEY: KEY,
    ...options.environment,
  };
  for (const key of options.missing ?? []) delete environment[key];
  let clock = 1000;
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    assert.equal(init.redirect, "error");
    assert.ok(init.signal instanceof AbortSignal);
    if (url.endsWith("/auth/v1/user")) return options.auth?.clone() ?? json({ id: USER });
    if (url.endsWith("/rpc/adse_my_room")) return options.member?.clone() ?? json(room);
    if (options.relayError) throw new Error(options.relayError);
    assert.equal(new URL(url).host, "adse-fixture.metered.live");
    assert.equal(new URL(url).pathname, "/api/v1/turn/credentials");
    assert.deepEqual([...new URL(url).searchParams.keys()], ["apiKey"]);
    assert.equal(new URL(url).searchParams.get("apiKey"), environment.METERED_TURN_API_KEY);
    assert.equal(init.method, "GET");
    assert.equal(new Headers(init.headers).get("Authorization"), null);
    return options.relay?.() ?? json(ICE);
  };
  return {
    calls, environment,
    setAuth: (response: Response | undefined) => { options.auth = response; },
    setMember: (response: Response | undefined) => { options.member = response; },
    advance: (milliseconds: number) => { clock += milliseconds; },
    handler: createVoiceIceHandler({ getEnv: name => environment[name], fetcher, now: () => clock }),
  };
}

function request(options: { method?: string; origin?: string | null; bearer?: string | null; body?: string; query?: string } = {}) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (options.origin !== null) headers.set("Origin", options.origin ?? ORIGIN);
  if (options.bearer !== null) headers.set("Authorization", options.bearer ?? `Bearer ${TOKEN}`);
  return new Request(`https://project.example.invalid/functions/v1/voice-ice${options.query ?? ""}`, {
    method: options.method ?? "POST", headers,
    body: options.method === "OPTIONS" || options.method === "GET" ? undefined : options.body,
  });
}

describe("voice ICE broker", () => {
  it("preflight needs no auth and CORS never reflects an unrelated origin", async () => {
    const f = fixture();
    const preflight = await f.handler(request({ method: "OPTIONS", bearer: null }));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), ORIGIN);
    assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
    assert.equal(f.calls.length, 0);
    for (const origin of ["https://evil.example", "https://makel196.github.io.evil.example", "null", "http://localhost:3000"]) {
      const response = await f.handler(request({ origin }));
      assert.equal(response.status, 403);
      assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    }
  });

  it("anonymous, invalid-session and out-of-world callers never fetch relay credentials", async () => {
    const anonymous = fixture();
    assert.equal((await anonymous.handler(request({ bearer: null }))).status, 401);
    assert.equal(anonymous.calls.length, 0);
    const invalid = fixture({ auth: json({ error: TOKEN }, 401) });
    assert.equal((await invalid.handler(request())).status, 401);
    assert.equal(invalid.calls.length, 1);
    for (const member of [null, { ...room, members: [{ userId: OTHER, partner: "adil" }] }, { ...room, partner: "sevgi" }]) {
      const f = fixture({ member: json(member) });
      assert.equal((await f.handler(request())).status, 403);
      assert.equal(f.calls.length, 2);
    }
  });

  it("checks caller auth and membership before returning a bounded sanitized ICE list", async () => {
    const f = fixture({ relay: () => json(ICE.map(item => ({ ...item, ignoredField: "not-returned" }))) });
    const response = await f.handler(request({ body: "{}" }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), ORIGIN);
    assert.deepEqual(await response.json(), { iceServers: ICE, relayConfigured: true });
    assert.equal(f.calls.length, 3);
    for (const call of f.calls.slice(0, 2)) {
      assert.equal(new Headers(call.init.headers).get("Authorization"), `Bearer ${TOKEN}`);
      assert.equal(new Headers(call.init.headers).get("apikey"), PUBLIC_KEY);
    }
    assert.equal(f.calls[1].init.method, "POST");
    assert.equal(f.calls[1].init.body, "{}");
  });

  it("the five-minute cache skips only Metered, never user or room verification", async () => {
    const f = fixture();
    assert.equal((await f.handler(request())).status, 200);
    assert.equal((await f.handler(request())).status, 200);
    assert.equal(f.calls.length, 5);
    f.advance(5 * 60 * 1000);
    assert.equal((await f.handler(request())).status, 200);
    assert.equal(f.calls.length, 8);
    f.setAuth(json({}, 401));
    assert.equal((await f.handler(request())).status, 401);
    assert.equal(f.calls.length, 9);
    f.setAuth(undefined);
    f.setMember(json(null));
    assert.equal((await f.handler(request())).status, 403);
    assert.equal(f.calls.length, 11);
  });

  it("missing relay settings are explicit, and caller input cannot select an endpoint", async () => {
    for (const key of ["METERED_DOMAIN", "METERED_TURN_API_KEY"]) {
      const f = fixture({ missing: [key] });
      const response = await f.handler(request());
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: "Sesli görüşme aktarıcısı henüz hazır değil." });
      assert.equal(f.calls.length, 2);
    }
    const f = fixture();
    for (const body of ['{"url":"https://evil.example"}', '"https://evil.example"', "[]", "not json", "x".repeat(1025)])
      assert.equal((await f.handler(request({ body }))).status, 400);
    assert.equal((await f.handler(request({ query: "?url=https://evil.example" }))).status, 400);
    assert.equal((await f.handler(request({ method: "GET" }))).status, 405);
    assert.equal(f.calls.length, 0);
    for (const domain of ["https://safe.metered.live", "safe.metered.live.evil.example", "127.0.0.1", "safe.metered.live/path", "safe.metered.live:443"])
      assert.equal((await fixture({ environment: { METERED_DOMAIN: domain } }).handler(request())).status, 503);
  });

  it("originless server requests still need membership; development origins are opt-in", async () => {
    const f = fixture();
    const response = await f.handler(request({ origin: null }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal((await f.handler(request({ origin: null, bearer: null }))).status, 401);
    const local = fixture({ environment: { VOICE_ICE_ALLOW_LOCALHOST: "true" } });
    assert.equal((await local.handler(request({ origin: "http://127.0.0.1:3000" }))).status, 200);
    assert.equal((await local.handler(request({ origin: "http://localhost:65536" }))).status, 403);
  });

  it("redirects and upstream error secrets are never followed or exposed", async () => {
    const redirect = fixture({ relay: () => new Response(null, { status: 302, headers: { Location: `https://evil.example/?key=${KEY}` } }) });
    assert.equal((await redirect.handler(request())).status, 503);
    assert.equal(redirect.calls.length, 3);
    const failed = fixture({ relayError: `https://adse-fixture.metered.live/?apiKey=${KEY} ${TOKEN} ${PUBLIC_KEY}` });
    const response = await failed.handler(request());
    const body = await response.text();
    assert.equal(response.status, 503);
    for (const secret of [KEY, TOKEN, PUBLIC_KEY]) assert.equal(body.includes(secret), false);
    const reflected = fixture({ relay: () => json([{ urls: "turn:global.relay.metered.ca:443", username: "user", credential: KEY }]) });
    const reflection = await reflected.handler(request());
    assert.equal(reflection.status, 503);
    assert.equal((await reflection.text()).includes(KEY), false);
    const escapedKey = 'fixture_"escaped\\credential_key';
    const special = fixture({ environment: { METERED_TURN_API_KEY: escapedKey } });
    assert.equal((await special.handler(request())).status, 200);
    const escapedReflection = fixture({
      environment: { METERED_TURN_API_KEY: escapedKey },
      relay: () => json([{ urls: "turn:global.relay.metered.ca:443", username: "user", credential: escapedKey }]),
    });
    assert.equal((await escapedReflection.handler(request())).status, 503);
  });

  it("rejects oversized, credential-less or non-Metered ICE responses", async () => {
    for (const value of [
      [], Array.from({ length: 13 }, () => ICE[1]), [{ urls: "stun:stun.relay.metered.ca:80" }],
      [{ urls: "turn:global.relay.metered.ca:443" }], [{ ...ICE[1], urls: "https://evil.example/" }],
      [{ ...ICE[1], urls: "turn:127.0.0.1:80" }], [{ ...ICE[1], urls: "turn:relay.metered.ca.evil.example:80" }],
      [{ ...ICE[1], urls: "turn:global.relay.metered.ca:70000" }], [{ ...ICE[1], urls: "turn:global.relay.metered.ca:443?apiKey=leak" }],
      [{ ...ICE[1], credential: "x".repeat(513) }],
    ]) assert.equal((await fixture({ relay: () => json(value) }).handler(request())).status, 503);
    const large = fixture({ relay: () => new Response(" ".repeat(65537)) });
    assert.equal((await large.handler(request())).status, 503);
    const chunked = fixture({ relay: () => new Response(new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(40000)); controller.enqueue(new Uint8Array(40000)); controller.close();
    } })) });
    assert.equal((await chunked.handler(request())).status, 503);
    const declared = fixture({ relay: () => new Response(JSON.stringify(ICE), { headers: { "Content-Length": "70000" } }) });
    assert.equal((await declared.handler(request())).status, 503);
  });

  it("never uses an elevated server key for caller checks", async () => {
    const elevated = `e30.${btoa(JSON.stringify({ role: "service_role" }))}.signature`;
    for (const key of [elevated, "sb_secret_" + "fixture_value_only"]) {
      const f = fixture({ environment: { SUPABASE_ANON_KEY: key } });
      assert.equal((await f.handler(request())).status, 503);
      assert.equal(f.calls.length, 0);
    }
  });

  it("aborts a slow upstream request and returns only the bounded generic error", async () => {
    const f = createVoiceIceHandler({
      getEnv: name => ({ SUPABASE_URL: "https://project.example.invalid", SUPABASE_ANON_KEY: PUBLIC_KEY }[name]),
      timeoutMs: 5,
      fetcher: async (_input, init) => await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error(`timeout ${KEY}`)), { once: true });
      }),
    });
    const response = await f(request());
    assert.equal(response.status, 503);
    assert.equal((await response.text()).includes(KEY), false);
    const stalledBody = createVoiceIceHandler({
      getEnv: name => ({ SUPABASE_URL: "https://project.example.invalid", SUPABASE_ANON_KEY: PUBLIC_KEY }[name]),
      timeoutMs: 5,
      fetcher: async () => new Response(new ReadableStream({ start() {} })),
    });
    assert.equal((await stalledBody(request())).status, 503);
  });

  it("membership outages stay unavailable rather than claiming the caller has no world", async () => {
    for (const status of [429, 500, 503]) {
      const f = fixture({ member: json({ error: KEY }, status) });
      const response = await f.handler(request());
      assert.equal(response.status, 503);
      assert.equal((await response.text()).includes(KEY), false);
      assert.equal(f.calls.length, 2);
    }
  });
});
