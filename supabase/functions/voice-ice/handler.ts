interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

interface Dependencies {
  getEnv: (name: string) => string | undefined;
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

const APP_ORIGIN = "https://makel196.github.io";
const CACHE_MS = 5 * 60 * 1000;
const MAX_RESPONSE_BYTES = 64 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_READY = "Sesli görüşme aktarıcısı henüz hazır değil.";
const UNAVAILABLE = "Sesli görüşme şu an açılamıyor. Birazdan yeniden dene.";
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

function allowedOrigin(origin: string | null, local: boolean): boolean {
  if (origin === null || origin === APP_ORIGIN) return true;
  if (!local) return false;
  const match = /^http:\/\/(localhost|127\.0\.0\.1)(?::([1-9][0-9]{0,4}))?$/.exec(origin);
  return !!match && (!match[2] || Number(match[2]) <= 65535);
}

function responseHeaders(origin: string | null): Headers {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Origin" });
  if (origin !== null) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function publicKey(value: string | undefined): string | null {
  if (!value || value.length > 4096) return null;
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(value)) return value;
  try {
    const parts = value.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload?.role === "anon" ? value : null;
  } catch { return null; }
}

function supabaseConfig(getEnv: Dependencies["getEnv"]): { url: string; key: string } | null {
  const key = publicKey(getEnv("SUPABASE_ANON_KEY"));
  try {
    const url = new URL(getEnv("SUPABASE_URL") ?? "");
    if (!key || url.protocol !== "https:" || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) return null;
    return { url: url.origin, key };
  } catch { return null; }
}

function meteredConfig(getEnv: Dependencies["getEnv"]): { domain: string; key: string } | null {
  const domain = getEnv("METERED_DOMAIN") ?? "";
  const key = getEnv("METERED_TURN_API_KEY") ?? "";
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.metered\.live$/.test(domain) || !/^[\x21-\x7e]{16,2048}$/.test(key)) return null;
  return { domain, key };
}

async function readBounded(body: ReadableStream<Uint8Array> | null, maxBytes: number, signal?: AbortSignal): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const onAbort = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", onAbort, { once: true });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let result = "";
  try {
    while (true) {
      if (signal?.aborted) throw new Error("Read timed out");
      const { done, value } = await reader.read();
      if (signal?.aborted) throw new Error("Read timed out");
      if (done) return result + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("Bounded response exceeded");
      result += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally { signal?.removeEventListener("abort", onAbort); reader.releaseLock(); }
}

function validIceUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512) return false;
  const match = /^(stun|turn|turns):([a-z0-9.-]+)(?::([1-9][0-9]{0,4}))?(?:\?transport=(udp|tcp))?$/i.exec(value);
  if (!match || (match[3] && Number(match[3]) > 65535) || (match[1].toLowerCase() === "stun" && match[4])) return false;
  const hostname = match[2].toLowerCase();
  if (!hostname.endsWith(".metered.ca") && !hostname.endsWith(".metered.live")) return false;
  return hostname.length <= 253 && hostname.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

function parseIceServers(value: unknown, hiddenValues: string[]): IceServer[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) throw new Error("Invalid relay response");
  let urlCount = 0;
  let relayFound = false;
  const servers = value.map(item => {
    if (!object(item)) throw new Error("Invalid relay response");
    const urls = Array.isArray(item.urls) ? item.urls : [item.urls];
    if (!urls.length || urls.length > 8 || (urlCount += urls.length) > 24 || !urls.every(validIceUrl)) throw new Error("Invalid relay response");
    const result: IceServer = { urls: Array.isArray(item.urls) ? [...urls] : urls[0] };
    const needsCredential = urls.some(url => /^turns?:/i.test(url));
    if (needsCredential) {
      if (typeof item.username !== "string" || item.username.length < 1 || item.username.length > 256 ||
          typeof item.credential !== "string" || item.credential.length < 1 || item.credential.length > 512 ||
          /[\p{Cc}\u2028\u2029]/u.test(item.username + item.credential)) throw new Error("Invalid relay response");
      result.username = item.username;
      result.credential = item.credential;
      relayFound = true;
    }
    const exposed = [...urls, result.username ?? "", result.credential ?? ""];
    if (hiddenValues.some(secret => secret.length > 0 && exposed.some(field => field.includes(secret)))) throw new Error("Invalid relay response");
    return result;
  });
  if (!relayFound) throw new Error("Relay missing");
  return servers;
}

/** All identity checks run per request; only the provider's ICE list is briefly cached. */
export function createVoiceIceHandler({ getEnv, fetcher = fetch, now = Date.now, timeoutMs = 5000 }: Dependencies) {
  let cache: { domain: string; key: string; iceServers: IceServer[]; expiresAt: number } | null = null;
  let pending: { domain: string; key: string; promise: Promise<IceServer[]> } | null = null;

  async function fetchJson(url: string, init: RequestInit): Promise<{ status: number; data: unknown }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(url, { ...init, redirect: "error", signal: controller.signal });
      if (response.status >= 300 && response.status < 400) throw new Error("Redirect refused");
      if (!response.ok) { void response.body?.cancel().catch(() => {}); return { status: response.status, data: null }; }
      const length = Number(response.headers.get("Content-Length"));
      if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) { void response.body?.cancel().catch(() => {}); throw new Error("Bounded response exceeded"); }
      return { status: response.status, data: JSON.parse(await readBounded(response.body, MAX_RESPONSE_BYTES, controller.signal)) };
    } finally { clearTimeout(timer); }
  }

  return async function voiceIce(request: Request): Promise<Response> {
    const origin = request.headers.get("Origin");
    if (!allowedOrigin(origin, getEnv("VOICE_ICE_ALLOW_LOCALHOST") === "true"))
      return Response.json({ error: "Bu kaynaktan sesli görüşme açılamaz." }, { status: 403, headers: responseHeaders(null) });
    const headers = responseHeaders(origin);
    const reply = (status: number, error: string) => Response.json({ error }, { status, headers });
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version");
      headers.set("Access-Control-Max-Age", "600");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") { headers.set("Allow", "POST, OPTIONS"); return reply(405, "Bu işlem desteklenmiyor."); }
    const authorization = request.headers.get("Authorization");
    if (!authorization || authorization.length > 8192 || !/^Bearer [A-Za-z0-9._~-]+$/i.test(authorization))
      return reply(401, "Önce kendi dünyana giriş yap.");
    const bodyController = new AbortController();
    const bodyTimer = setTimeout(() => bodyController.abort(), timeoutMs);
    try {
      if (new URL(request.url).search) return reply(400, "Bu istek okunamadı.");
      const body = (await readBounded(request.body, 1024, bodyController.signal)).trim();
      if (body) {
        const parsed: unknown = JSON.parse(body);
        if (!object(parsed) || Object.keys(parsed).length !== 0) return reply(400, "Bu istek okunamadı.");
      }
    } catch { return reply(400, "Bu istek okunamadı."); }
    finally { clearTimeout(bodyTimer); }

    try {
      const project = supabaseConfig(getEnv);
      if (!project) return reply(503, NOT_READY);
      const callerHeaders = { Authorization: authorization, apikey: project.key, "Content-Type": "application/json" };
      const authenticated = await fetchJson(`${project.url}/auth/v1/user`, { method: "GET", headers: callerHeaders });
      if (authenticated.status === 401 || authenticated.status === 403) return reply(401, "Önce kendi dünyana giriş yap.");
      if (authenticated.status !== 200 || !object(authenticated.data) || typeof authenticated.data.id !== "string" || !UUID.test(authenticated.data.id))
        return reply(503, UNAVAILABLE);
      const userId = authenticated.data.id;
      const room = await fetchJson(`${project.url}/rest/v1/rpc/adse_my_room`, { method: "POST", headers: callerHeaders, body: "{}" });
      const membership = room.data;
      if (room.status === 401) return reply(401, "Önce kendi dünyana giriş yap.");
      if (room.status === 403 || room.status === 200 && membership === null) return reply(403, "Sesli görüşme için kendi dünyana katıl.");
      if (room.status !== 200) return reply(503, UNAVAILABLE);
      if (!object(membership) || typeof membership.id !== "string" || !UUID.test(membership.id) ||
          !["adil", "sevgi"].includes(String(membership.partner)) || !Array.isArray(membership.members) ||
          !membership.members.some(member => object(member) && member.userId === userId && member.partner === membership.partner))
        return reply(403, "Sesli görüşme için kendi dünyana katıl.");

      const relay = meteredConfig(getEnv);
      if (!relay) return reply(503, NOT_READY);
      let iceServers: IceServer[];
      if (cache && cache.domain === relay.domain && cache.key === relay.key && cache.expiresAt > now()) iceServers = cache.iceServers;
      else {
        if (!pending || pending.domain !== relay.domain || pending.key !== relay.key) {
          const endpoint = new URL(`https://${relay.domain}/api/v1/turn/credentials`);
          endpoint.searchParams.set("apiKey", relay.key);
          const promise = fetchJson(endpoint.href, { method: "GET", headers: { Accept: "application/json" } }).then(result => {
            if (result.status !== 200) throw new Error("Relay unavailable");
            const validated = parseIceServers(result.data, [relay.key, project.key, authorization.slice(7)]);
            cache = { ...relay, iceServers: validated, expiresAt: now() + CACHE_MS };
            return validated;
          });
          pending = { ...relay, promise };
        }
        const current = pending;
        try { iceServers = await current.promise; }
        finally { if (pending === current) pending = null; }
      }
      return Response.json({ iceServers, relayConfigured: true }, { status: 200, headers });
    } catch {
      // Provider/network error text can contain a URL with credentials. Never expose or log it.
      return reply(503, UNAVAILABLE);
    }
  };
}
