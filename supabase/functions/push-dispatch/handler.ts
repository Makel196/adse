interface Dependencies {
  getEnv: (name: string) => string | undefined;
  fetcher?: typeof fetch;
  now?: () => number;
  crypto?: Crypto;
  timeoutMs?: number;
}

interface Job {
  id: string;
  claim: string;
  notificationId: string;
  roomId: string;
  kind: "activity" | "release";
  targetTab: string;
  devices: { id: string }[];
}

interface ServiceAccount { projectId: string; email: string; privateKey: string; }
interface Delivery { device: string; status: "sent" | "invalid" | "retry" | "skipped"; token?: string; }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEVICE_TOKEN = /^[A-Za-z0-9:_-]{20,4096}$/;
const TABS = new Set(["home", "movies", "savings", "games", "explore"]);
const MANIFEST = "https://makel196.github.io/adse/version.json";
const OAUTH = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const GENERIC_ERROR = "Bildirimler şu an gönderilemedi.";
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

function response(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function equalSecret(actual: string | null, expected: string): boolean {
  if (!actual || actual.length !== expected.length) return false;
  let different = 0;
  for (let index = 0; index < expected.length; index++) different |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  return different === 0;
}

async function readBounded(body: ReadableStream<Uint8Array> | null, maximum: number, signal: AbortSignal): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", abort, { once: true });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  try {
    while (true) {
      const part = await reader.read();
      if (signal.aborted) throw new Error(GENERIC_ERROR);
      if (part.done) return text + decoder.decode();
      length += part.value.byteLength;
      if (length > maximum) { await reader.cancel(); throw new Error(GENERIC_ERROR); }
      text += decoder.decode(part.value, { stream: true });
    }
  } finally { signal.removeEventListener("abort", abort); reader.releaseLock(); }
}

function serviceAccount(value: string | undefined): ServiceAccount | null {
  if (!value || value.length > 24000) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (!object(data) || data.type !== "service_account" ||
      typeof data.project_id !== "string" || !/^[a-z][a-z0-9-]{4,62}$/.test(data.project_id) ||
      typeof data.client_email !== "string" || data.client_email.length > 320 || !/^[A-Za-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/.test(data.client_email) ||
      typeof data.private_key !== "string" || data.private_key.length > 16000 ||
      !/^-----BEGIN (?:PRIVATE) KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END (?:PRIVATE) KEY-----\s*$/.test(data.private_key)) return null;
    return { projectId: data.project_id, email: data.client_email, privateKey: data.private_key };
  } catch { return null; }
}

function jobs(value: unknown): Job[] {
  if (!Array.isArray(value) || value.length > 4) throw new Error(GENERIC_ERROR);
  return value.map((job: unknown) => {
    if (!object(job) || ![job.id, job.claim, job.notificationId, job.roomId].every(item => typeof item === "string" && UUID.test(item)) ||
      (job.kind !== "activity" && job.kind !== "release") || !Array.isArray(job.devices) || job.devices.length > 10) throw new Error(GENERIC_ERROR);
    const devices = job.devices.map((device: unknown) => {
      if (!object(device) || typeof device.id !== "string" || !UUID.test(device.id)) throw new Error(GENERIC_ERROR);
      return { id: device.id };
    });
    if (new Set(devices.map(device => device.id)).size !== devices.length) throw new Error(GENERIC_ERROR);
    return { id: job.id as string, claim: job.claim as string, notificationId: job.notificationId as string,
      roomId: job.roomId as string, kind: job.kind,
      targetTab: typeof job.targetTab === "string" && TABS.has(job.targetTab) ? job.targetTab : "home", devices };
  });
}

function base64url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Internal webhook only. No user JWT, public API key, title, recipient or URL grants send authority. */
export function createPushDispatchHandler(dependencies: Dependencies) {
  const fetcher = dependencies.fetcher ?? fetch;
  const clock = dependencies.now ?? Date.now;
  const cryptography = dependencies.crypto ?? globalThis.crypto;
  const timeoutMs = Math.min(10000, Math.max(50, dependencies.timeoutMs ?? 5000));
  let cachedAccess: { credential: string; token: string; expires: number } | null = null;

  async function fetchJson(url: string, init: RequestInit, maximum = 131072): Promise<{ ok: boolean; status: number; data: unknown }> {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const result = await fetcher(url, { ...init, redirect: "error", cache: "no-store", signal: abort.signal });
      const text = await readBounded(result.body, maximum, abort.signal);
      return { ok: result.ok, status: result.status, data: text ? JSON.parse(text) : null };
    } finally { clearTimeout(timeout); }
  }

  async function accessToken(account: ServiceAccount, credential: string): Promise<string> {
    if (cachedAccess?.credential === credential && cachedAccess.expires > clock()) return cachedAccess.token;
    const pem = account.privateKey.replace(/-----BEGIN (?:PRIVATE) KEY-----|-----END (?:PRIVATE) KEY-----|\s/g, "");
    const der = Uint8Array.from(atob(pem), character => character.charCodeAt(0));
    const key = await cryptography.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const seconds = Math.floor(clock() / 1000);
    const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify({
      iss: account.email, scope: SCOPE, aud: OAUTH, iat: seconds, exp: seconds + 3600,
    }))}`;
    const signature = new Uint8Array(await cryptography.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
    const result = await fetchJson(OAUTH, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${base64url(signature)}` }).toString(),
    }, 32768);
    if (!result.ok || !object(result.data) || typeof result.data.access_token !== "string" ||
      !/^[A-Za-z0-9._~+/-]{16,8192}$/.test(result.data.access_token) || result.data.token_type !== "Bearer") throw new Error(GENERIC_ERROR);
    const lifetime = typeof result.data.expires_in === "number" ? Math.max(60, Math.min(3600, result.data.expires_in)) : 3600;
    cachedAccess = { credential, token: result.data.access_token, expires: clock() + (lifetime - 60) * 1000 };
    return cachedAccess.token;
  }

  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") return response(405, { error: "Yalnızca POST kabul edilir." });
    if (request.headers.has("Origin")) return response(403, { error: "Bu uç nokta yalnızca sunucu içindir." });
    const secret = dependencies.getEnv("ADSE_PUSH_WEBHOOK_SECRET");
    if (!secret || !/^[a-f0-9]{64}$/.test(secret)) return response(503, { error: "Bildirim sunucusu henüz hazır değil." });
    if (!equalSecret(request.headers.get("x-adse-push-secret"), secret)) return response(401, { error: "Yetkisiz bildirim isteği." });
    let action: "dispatch" | "release" | "configure";
    const incoming = new AbortController();
    const readTimer = setTimeout(() => incoming.abort(), timeoutMs);
    try {
      const value: unknown = JSON.parse(await readBounded(request.body, 1024, incoming.signal));
      if (!object(value) || Object.keys(value).length !== 1 || (value.action !== "dispatch" && value.action !== "release" && value.action !== "configure")) return response(400, { error: "Geçersiz bildirim isteği." });
      action = value.action;
    } catch { return response(400, { error: "Geçersiz bildirim isteği." }); }
    finally { clearTimeout(readTimer); }
    let api: string;
    const key = dependencies.getEnv("SUPABASE_SERVICE_ROLE_KEY");
    try {
      const url = new URL(dependencies.getEnv("SUPABASE_URL") ?? "");
      if (url.protocol !== "https:" || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) || url.port || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash || !key || key.length < 32 || key.length > 8192 || /[^\x21-\x7e]/.test(key)) throw new Error();
      api = url.origin;
    } catch { return response(503, { error: "Bildirim sunucusu henüz hazır değil." }); }
    const rpc = async (name: string, body: unknown): Promise<unknown> => {
      const result = await fetchJson(`${api}/rest/v1/rpc/${name}`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: key!, Authorization: `Bearer ${key}` }, body: JSON.stringify(body),
      });
      if (!result.ok) throw new Error(GENERIC_ERROR);
      return result.data;
    };
    try {
      if (action === "configure") {
        await rpc("adse_configure_push", { p_url: `${api}/functions/v1/push-dispatch`, p_secret: secret, p_enabled: true });
        return response(200, { configured: true });
      }
      if (action === "release") {
        const result = await fetchJson(`${MANIFEST}?t=${clock()}`, { method: "GET" }, 32768);
        const manifest = result.data;
        if (!result.ok || !object(manifest) || typeof manifest.version !== "string" || manifest.version.length > 32 ||
          !/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(manifest.version) || typeof manifest.buildId !== "string" ||
          !/^[A-Za-z0-9.-]{1,128}$/.test(manifest.buildId) || typeof manifest.builtAt !== "string" ||
          !Number.isFinite(Date.parse(manifest.builtAt)) || Date.parse(manifest.builtAt) > clock() + 300000) throw new Error(GENERIC_ERROR);
        const created = await rpc("adse_publish_release", { p_version: manifest.version, p_build_id: manifest.buildId, p_built_at: manifest.builtAt });
        if (typeof created !== "number" || !Number.isInteger(created) || created < 0) throw new Error(GENERIC_ERROR);
        return response(200, { created, pushReady: serviceAccount(dependencies.getEnv("FIREBASE_SERVICE_ACCOUNT_JSON")) !== null });
      }
      const credential = dependencies.getEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
      const account = serviceAccount(credential);
      if (!account || !credential) return response(503, { error: "Telefon bildirimleri henüz bağlanmadı." });
      const oauth = await accessToken(account, credential);
      const claimed = jobs(await rpc("adse_claim_push_jobs", { p_limit: 4 }));
      let sent = 0;
      let completed = 0;
      const deadline = clock() + 45000;
      for (const job of claimed) {
        const results: Delivery[] = [];
        for (const device of job.devices) {
          if (clock() >= deadline) break;
          let token: string | undefined;
          try {
            // Recheck current membership, device binding, lease and previous delivery
            // immediately before every provider call, including retries.
            const recipient = await rpc("adse_resolve_push_recipient", { p_job: job.id, p_claim: job.claim, p_device: device.id });
            if (recipient === null) { results.push({ device: device.id, status: "skipped" }); continue; }
            if (!object(recipient) || typeof recipient.token !== "string" || !DEVICE_TOKEN.test(recipient.token) ||
              typeof recipient.userId !== "string" || !UUID.test(recipient.userId) ||
              typeof recipient.bindingId !== "string" || !UUID.test(recipient.bindingId)) throw new Error(GENERIC_ERROR);
            token = recipient.token;
            const title = typeof recipient.title === "string" && recipient.title.trim().length > 0 && recipient.title.length <= 160 &&
              !/[\p{Cc}\u2028\u2029]/u.test(recipient.title) ? recipient.title : "ADSE’de yeni bir şey var";
            const delivered = await fetchJson(`https://fcm.googleapis.com/v1/projects/${account.projectId}/messages:send`, {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${oauth}` },
              body: JSON.stringify({ message: {
                token,
                data: { type: "adse-new-changes", eventId: job.notificationId, bindingId: recipient.bindingId, title },
                android: { priority: "high", ttl: "86400s" },
              } }),
            }, 32768);
            if (delivered.ok && object(delivered.data) && typeof delivered.data.name === "string" &&
              delivered.data.name.startsWith(`projects/${account.projectId}/messages/`) && delivered.data.name.length <= 512) {
              sent++; results.push({ device: device.id, status: "sent" });
            }
            else {
              const error = object(delivered.data) && object(delivered.data.error) ? delivered.data.error : null;
              const invalid = error && Array.isArray(error.details) && error.details.some((detail: unknown) => object(detail) &&
                detail["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError" && detail.errorCode === "UNREGISTERED");
              results.push({ device: device.id, status: invalid ? "invalid" : "retry", ...(invalid ? { token } : {}) });
              if (delivered.status === 401) cachedAccess = null;
            }
          } catch { results.push({ device: device.id, status: "retry" }); }
        }
        await rpc("adse_complete_push_job", { p_job: job.id, p_claim: job.claim, p_results: results });
        completed++;
        if (clock() >= deadline) break;
      }
      return response(200, { jobs: completed, sent });
    } catch { return response(502, { error: GENERIC_ERROR }); }
  };
}
