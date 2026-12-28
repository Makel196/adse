import {
  createClient,
  type SupabaseClient,
  type User,
  type AuthChangeEvent,
} from "@supabase/supabase-js";
import type { CoupleAppState, PartnerId } from "@shared/types";
import { parseAppStateBackup } from "@/utils/validateBackup";
import { DEFAULT_VOICE_ICE_SERVERS } from "@/utils/watchVoice";
import {
  createCloudEpoch,
  newPresenceInstanceId,
  matchesCloudAuth,
  type CloudAuthKind,
  type CloudEpochTicket,
} from "@/utils/cloudEpoch";
import { DEMO_ROOM_ID } from "@/utils/demoWorld";
import {
  normalizeInviteToken,
  normalizeDeviceRecoveryKey,
  parseCloudRoom,
  roomPresence,
  syncWithRevision,
  type CloudRoom,
  type CloudUser,
  type CloudPresence,
  type CloudConnection,
} from "@/utils/cloudProtocol";
export type {
  CloudRoom,
  CloudUser,
  CloudPresence,
  CloudConnection,
  PartnerPresence,
  CloudMember,
} from "@/utils/cloudProtocol";

/** Reasons match the check constraint on adse_reports. */
export type ReportReason = "harassment" | "threat" | "sexual" | "self_harm" | "minor" | "spam" | "other";
export interface PartnerReport { reason: ReportReason; details: string; noteId?: string }

export interface CloudConfig {
  url: string;
  publishableKey: string;
}
const CONFIG_KEY = "adse_cloud_config_v1";
let client: SupabaseClient | null = null;
let clientConfig: CloudConfig | null = null;
let cachedRoom: CloudRoom | null = null;
let cachedRoomOwner: CloudEpochTicket | null = null;
const identityEpoch = createCloudEpoch();
let internalAuthCleanup: (() => void) | null = null;
let authActionId = 0;
let activeAuth: {
  id: number;
  kind: CloudAuthKind;
  email?: string;
} | null = null;
let defaultPresenceInstance: string | null = null;
interface CloudRequest {
  client: SupabaseClient;
  owner: CloudEpochTicket;
}
function clearRoomCache() {
  cachedRoom = null;
  cachedRoomOwner = null;
}
function staleRequest(): Error {
  return new Error("Hesap veya bağlantı değişti. Ortak alanı yeniden aç.");
}
function assertRequest(request: CloudRequest) {
  if (client !== request.client || !identityEpoch.current(request.owner))
    throw staleRequest();
}
function cacheRoom(request: CloudRequest, room: CloudRoom | null) {
  assertRequest(request);
  cachedRoom = room;
  cachedRoomOwner = { ...request.owner };
  return room;
}
async function cloudRequest(): Promise<CloudRequest> {
  const requestClient = requireClient();
  const user = await getCloudUser();
  if (!user || client !== requestClient) throw staleRequest();
  const owner = identityEpoch.capture();
  if (owner.userId !== user.id) throw staleRequest();
  return { client: requestClient, owner };
}

export type PrivateNotificationRpc =
  | "adse_list_notifications"
  | "adse_mark_notifications_read"
  | "adse_register_push_token"
  | "adse_unregister_push_token"
  | "adse_invite_watch"
  | "adse_get_watch_invite"
  | "adse_reply_watch_invite";

/** Reuse the existing authenticated client; the server also checks the exact room. */
export async function callPrivateRoomRpc(
  name: PrivateNotificationRpc,
  args: Record<string, unknown>,
  expected: { userId: string; roomId: string },
): Promise<unknown> {
  const allowed: readonly string[] = ["adse_list_notifications", "adse_mark_notifications_read", "adse_register_push_token", "adse_unregister_push_token", "adse_invite_watch", "adse_get_watch_invite", "adse_reply_watch_invite"];
  if (!allowed.includes(name)) throw new Error("Bildirim işlemi tanınmıyor.");
  const request = await cloudRequest();
  if (request.owner.userId !== expected.userId) throw staleRequest();
  const room = cachedRoomOwner && identityEpoch.current(cachedRoomOwner) ? cachedRoom : await getMyRoom();
  assertRequest(request);
  if (room?.id !== expected.roomId) throw staleRequest();
  const { data, error } = await request.client.rpc(name, { ...args, p_room: expected.roomId });
  assertRequest(request);
  if (cachedRoom?.id !== expected.roomId) throw staleRequest();
  if (error) {
    throw Object.assign(new Error(error.code === "42501" ? "Bu dünyanın bildirimlerine erişimin yok." : "Bildirimler şu an güncellenemedi. Yeniden deneyebilirsin."), { code: error.code });
  }
  return data;
}
function beginAuth(kind: CloudAuthKind, email?: string) {
  const requestClient = requireClient();
  const id = ++authActionId;
  activeAuth = { id, kind, email: email?.trim().toLowerCase() };
  identityEpoch.invalidate();
  clearRoomCache();
  return { client: requestClient, id };
}
function assertAuth(action: { client: SupabaseClient; id: number }) {
  if (client !== action.client || authActionId !== action.id)
    throw staleRequest();
}

const presenceCleanups = new Set<() => void>();

interface RoomWatchListener {
  client: SupabaseClient;
  owner: CloudEpochTicket;
  message: (payload: unknown) => void;
  connection: (status: CloudConnection) => void;
  lastConnection?: CloudConnection;
}
interface RoomWatchBinding {
  client: SupabaseClient;
  owner: CloudEpochTicket;
  connection: CloudConnection;
  current: () => boolean;
  send: (payload: Record<string, unknown>) => Promise<void>;
}
interface RoomNotificationListener {
  client: SupabaseClient;
  owner: CloudEpochTicket;
  change: () => void;
}
const roomWatchListeners = new Map<string, Set<RoomWatchListener>>();
const roomWatchBindings = new Map<string, RoomWatchBinding>();
const roomNotificationListeners = new Map<string, Set<RoomNotificationListener>>();
export type WatchTransportErrorCode = "WATCH_NOT_READY" | "WATCH_DISCONNECTED" | "WATCH_SEND_UNCONFIRMED" | "WATCH_SEND_FAILED";
const watchTransportMessages: Record<WatchTransportErrorCode, string> = {
  WATCH_NOT_READY: "İzleme odasına bağlanılıyor. Birkaç saniye sonra yeniden dene.",
  WATCH_DISCONNECTED: "İzleme bağlantısı kesildi. İnternetini kontrol edip yeniden eşitle.",
  WATCH_SEND_UNCONFIRMED: "İzleme mesajının alındığı doğrulanamadı. Bağlantını kontrol edip yeniden eşitle.",
  WATCH_SEND_FAILED: "İzleme mesajı gönderilemedi. Yeniden eşitleyip tekrar dene.",
};
export class WatchTransportError extends Error {
  readonly code: WatchTransportErrorCode;
  constructor(code: WatchTransportErrorCode) { super(watchTransportMessages[code]); this.name = "WatchTransportError"; this.code = code; }
}
export function isWatchTransportError(error: unknown): error is WatchTransportError {
  return error instanceof Error && "code" in error && typeof error.code === "string" && Object.hasOwn(watchTransportMessages, error.code);
}
const watchEvent = "adse-watch-v1";
const isTerminalWatchPayload = (payload: Record<string, unknown>) =>
  payload.type === "voice-end" || payload.type === "voice-decline" || payload.type === "watch-leave";
function validWatchPayload(payload: unknown): payload is Record<string, unknown> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  try { return new TextEncoder().encode(JSON.stringify(payload)).byteLength <= 65536; }
  catch { return false; }
}
function watchListenerCurrent(listener: RoomWatchListener): boolean {
  return listener.client === client && identityEpoch.current(listener.owner);
}
function reportWatchConnection(roomId: string, binding: RoomWatchBinding) {
  if (roomWatchBindings.get(roomId) !== binding) return;
  for (const listener of roomWatchListeners.get(roomId) ?? []) {
    const status = watchListenerCurrent(listener) && binding.current() ? binding.connection : "offline";
    if (listener.lastConnection !== status) {
      listener.lastConnection = status;
      listener.connection(status);
    }
  }
}
/** A shared broker keeps presence as the sole owner of the authorized room topic. */
export function subscribeRoomWatch(
  roomId: string,
  onMessage: (payload: unknown) => void,
  onConnection: (status: CloudConnection) => void,
): () => void {
  // The example world has a room of one: the player works, nothing leaves this phone.
  if (roomId === DEMO_ROOM_ID) { onConnection("connected"); return () => {}; }
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(roomId))
    throw new Error("Önce kendi dünyana bağlan.");
  const requestClient = requireClient();
  const owner = identityEpoch.capture();
  if (!owner.userId) throw staleRequest();
  const listener: RoomWatchListener = { client: requestClient, owner, message: onMessage, connection: onConnection };
  let listeners = roomWatchListeners.get(roomId);
  if (!listeners) { listeners = new Set(); roomWatchListeners.set(roomId, listeners); }
  listeners.add(listener);
  const binding = roomWatchBindings.get(roomId);
  if (binding) reportWatchConnection(roomId, binding);
  else { listener.lastConnection = "connecting"; onConnection("connecting"); }
  return () => {
    listeners!.delete(listener);
    if (!listeners!.size && roomWatchListeners.get(roomId) === listeners) roomWatchListeners.delete(roomId);
  };
}
/** Notification inserts are only invalidation hints on the existing authorized presence channel. */
export function subscribeRoomNotifications(roomId: string, onChange: () => void): () => void {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(roomId)) throw new Error("Önce kendi dünyana bağlan.");
  const requestClient = requireClient();
  const owner = identityEpoch.capture();
  if (!owner.userId) throw staleRequest();
  const listener: RoomNotificationListener = { client: requestClient, owner, change: onChange };
  let listeners = roomNotificationListeners.get(roomId);
  if (!listeners) { listeners = new Set(); roomNotificationListeners.set(roomId, listeners); }
  listeners.add(listener);
  return () => {
    listeners!.delete(listener);
    if (!listeners!.size && roomNotificationListeners.get(roomId) === listeners) roomNotificationListeners.delete(roomId);
  };
}
export async function sendRoomWatch(roomId: string, payload: unknown): Promise<void> {
  if (roomId === DEMO_ROOM_ID) return;
  if (!validWatchPayload(payload)) throw new Error("İzleme mesajı geçersiz veya çok büyük.");
  const binding = roomWatchBindings.get(roomId);
  if (!binding || !binding.current() || binding.connection !== "connected" ||
      cachedRoom?.id !== roomId || !cachedRoomOwner || !identityEpoch.current(cachedRoomOwner))
    throw new WatchTransportError("WATCH_NOT_READY");
  await binding.send(payload);
  if (roomWatchBindings.get(roomId) !== binding || !binding.current()) throw staleRequest();
}

function voiceIceServers(value: unknown): RTCIceServer[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as { iceServers?: unknown }).iceServers))
    throw new Error("Ses bağlantısı ayarları okunamadı. Yeniden dene.");
  const servers = (value as { iceServers: unknown[] }).iceServers;
  if (!servers.length || servers.length > 12) throw new Error("Ses bağlantısı ayarları okunamadı. Yeniden dene.");
  return servers.map(entry => {
    if (!entry || typeof entry !== "object") throw new Error("Ses bağlantısı ayarları okunamadı. Yeniden dene.");
    const server = entry as { urls?: unknown; username?: unknown; credential?: unknown; credentialType?: unknown };
    const urls = typeof server.urls === "string" ? [server.urls] : server.urls;
    if (!Array.isArray(urls) || !urls.length || urls.length > 8 || urls.some(url => {
      if (typeof url !== "string" || url.length > 512 || !/^(?:stun|stuns|turn|turns):(?:[a-z0-9][a-z0-9.-]*|\[[a-f0-9:]+\])(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/i.test(url)) return true;
      const port = url.split("?")[0].match(/:(\d+)$/)?.[1];
      return port !== undefined && (Number(port) < 1 || Number(port) > 65535);
    }) || (server.username !== undefined && (typeof server.username !== "string" || server.username.length > 512)) ||
        (server.credential !== undefined && (typeof server.credential !== "string" || server.credential.length > 2048)) ||
        (server.credentialType !== undefined && server.credentialType !== "password") ||
        (urls.some(url => /^turns?:/i.test(url)) && (!server.username || !server.credential)))
      throw new Error("Ses bağlantısı ayarları okunamadı. Yeniden dene.");
    return { urls: [...urls] as string[], ...(server.username !== undefined ? { username: server.username as string } : {}), ...(server.credential !== undefined ? { credential: server.credential as string } : {}) };
  });
}
/** Server credentials are scoped by the current authenticated room; master keys stay server-side. */
export async function getRoomVoiceIceServers(roomId: string): Promise<RTCIceServer[]> {
  const request = await cloudRequest();
  const assertRoom = () => {
    assertRequest(request);
    if (cachedRoom?.id !== roomId || !cachedRoomOwner || !identityEpoch.current(cachedRoomOwner) ||
        !cachedRoom.members.some(member => member.userId === request.owner.userId)) throw staleRequest();
  };
  assertRoom();
  const { data, error } = await request.client.functions.invoke("voice-ice", { body: {}, timeout: 6500 });
  assertRoom();
  if (error) {
    const status = error.context && typeof error.context === "object" ? (error.context as { status?: unknown }).status : null;
    // A missing function can fail the browser's OPTIONS request before the SDK
    // receives the 404. Use direct WebRTC only after rechecking the room above.
    const unreachable = status == null && error.name === "FunctionsFetchError";
    if (status === 404 || status === 503 || unreachable) return DEFAULT_VOICE_ICE_SERVERS;
    throw new Error("Ses bağlantısı sunucusuna ulaşılamadı. Yeniden dene.");
  }
  return voiceIceServers(data);
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
/** Read only the SDK's persisted owner for selecting this device's local copy. */
export function getStoredCloudUserId(config: CloudConfig): string | null {
  try {
    const raw = browserStorage()?.getItem(
      `adse-cloud-auth-${new URL(config.url).hostname}`,
    );
    if (!raw) return null;
    const session = JSON.parse(raw) as {
      user?: { id?: unknown };
      access_token?: unknown;
      refresh_token?: unknown;
    } | null;
    const id = session?.user?.id;
    return typeof id === "string" &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) &&
      typeof session?.access_token === "string" && session.access_token.length > 0 &&
      typeof session?.refresh_token === "string" && session.refresh_token.length > 0
      ? id
      : null;
  } catch {
    return null;
  }
}
function normalizeConfig(config: CloudConfig): CloudConfig {
  const url = new URL(config.url.trim());
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error("Geçerli bir Supabase proje adresi gir.");
  }
  const publishableKey = config.publishableKey.trim();
  if (publishableKey.startsWith("sb_secret_") || publishableKey.length < 20) {
    throw new Error("Yalnızca projenin publishable anahtarını kullan.");
  }
  if (publishableKey.startsWith("eyJ")) {
    try {
      const claims = JSON.parse(
        atob(
          publishableKey.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"),
        ),
      );
      if (claims.role !== "anon") throw new Error();
    } catch {
      throw new Error(
        "Yönetici anahtarları uygulamada kullanılamaz. Publishable anahtarını seç.",
      );
    }
  } else if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("Yalnızca projenin publishable anahtarını kullan.");
  }
  return { url: url.origin, publishableKey };
}
export function getConfiguredCloud(): CloudConfig | null {
  if (clientConfig) return { ...clientConfig };
  try {
    const raw = browserStorage()?.getItem(CONFIG_KEY);
    if (!raw) return null;
    return normalizeConfig(JSON.parse(raw) as CloudConfig);
  } catch {
    return null;
  }
}
export function configureCloud(config: CloudConfig): CloudConfig {
  const normalized = normalizeConfig(config);
  if (
    clientConfig?.url !== normalized.url ||
    clientConfig.publishableKey !== normalized.publishableKey
  ) {
    for (const cleanup of [...presenceCleanups]) cleanup();
    if (client) void client.removeAllChannels();
    internalAuthCleanup?.();
    internalAuthCleanup = null;
    identityEpoch.invalidate();
    identityEpoch.observe(null);
    authActionId += 1;
    activeAuth = null;
    client = null;
    clearRoomCache();
  }
  clientConfig = normalized;
  try {
    browserStorage()?.setItem(CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    /* Current session still works. */
  }
  return { ...normalized };
}
function requireClient(): SupabaseClient {
  const config = getConfiguredCloud();
  if (!config) throw new Error("Önce ortak alan bağlantısını tamamla.");
  if (!client) {
    clientConfig = config;
    client = createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
        storageKey: `adse-cloud-auth-${new URL(config.url).hostname}`,
      },
      realtime: { params: { eventsPerSecond: 20 } },
    });
    const created = client;
    const { data } = created.auth.onAuthStateChange((event, session) => {
      if (client !== created) return;
      const nextId = session?.user.id ?? null;
      if (activeAuth && (event === "SIGNED_IN" || event === "SIGNED_OUT")) {
        const expected = matchesCloudAuth(
          activeAuth.kind,
          userInfo(session?.user ?? null),
          activeAuth.email,
        );
        if (!expected) {
          authActionId += 1;
          activeAuth = null;
        }
      }
      if (identityEpoch.observe(nextId) || event === "SIGNED_OUT") {
        if (event === "SIGNED_OUT") identityEpoch.invalidate();
        clearRoomCache();
      }
    });
    internalAuthCleanup = () => data.subscription.unsubscribe();
  }
  return client;
}
function userInfo(user: User | null): CloudUser | null {
  return user
    ? {
        id: user.id,
        email: user.email ?? null,
        isAnonymous: user.is_anonymous === true,
      }
    : null;
}
function cloudError(
  error: { message?: string; code?: string } | null | undefined,
): Error {
  const code = error?.code;
  if (code === "anonymous_provider_disabled")
    return new Error(
      "Şifresiz cihaz bağlantısı henüz etkin değil. Birazdan yeniden dene.",
    );
  if (code === "captcha_failed")
    return new Error(
      "Cihaz bağlantısı doğrulanamadı. Biraz bekleyip yeniden dene.",
    );
  if (code === "session_not_found" || code === "refresh_token_not_found")
    return new Error(
      "Bu cihazın oturumu bulunamadı. Mevcut uygulama verilerini silmeden bağlantını kontrol edelim.",
    );
  if (code === "invalid_credentials")
    return new Error("E-posta veya şifre eşleşmedi.");
  if (code === "email_not_confirmed")
    return new Error(
      "Gelen kutundaki bağlantıdan e-postanı doğrula, sonra yeniden giriş yap.",
    );
  if (code === "user_already_exists")
    return new Error("Bu e-posta zaten kayıtlı. Giriş yapmayı dene.");
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit"
  )
    return new Error("Çok hızlı denedik. Biraz bekleyip tekrar dene.");
  if (code === "PGRST202" || code === "42P01")
    return new Error(
      "Ortak alan henüz hazırlanmamış. Supabase kurulumunu tamamla.",
    );
  if (code === "42501")
    return new Error(error?.message || "Bu ortak alana erişimin yok.");
  return new Error(
    error?.message ||
      "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.",
  );
}
function assertCredentials(
  email: string,
  password: string,
  signingUp: boolean,
) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    throw new Error("Geçerli bir e-posta adresi gir.");
  if (!password || (signingUp && password.length < 8))
    throw new Error("En az 8 karakterli bir şifre seç.");
}
export async function getCloudUser(): Promise<CloudUser | null> {
  if (!getConfiguredCloud()) return null;
  const requestClient = requireClient();
  const before = identityEpoch.capture();
  const { data, error } = await requestClient.auth.getSession();
  if (client !== requestClient) throw staleRequest();
  const nextId = data.session?.user.id ?? null;
  const after = identityEpoch.capture();
  if (before.generation !== after.generation && nextId !== after.userId)
    throw staleRequest();
  if (error) throw cloudError(error);
  if (identityEpoch.observe(nextId)) clearRoomCache();
  return userInfo(data.session?.user ?? null);
}
export function subscribeCloudAuth(
  listener: (user: CloudUser | null, event?: AuthChangeEvent) => void,
): () => void {
  if (!getConfiguredCloud()) return () => {};
  const requestClient = requireClient();
  let active = true;
  const { data } = requestClient.auth.onAuthStateChange((event, session) => {
    const next = userInfo(session?.user ?? null);
    const owner = identityEpoch.capture();
    queueMicrotask(() => {
      if (active && client === requestClient && identityEpoch.current(owner))
        listener(next, event);
    });
  });
  return () => {
    active = false;
    data.subscription.unsubscribe();
  };
}
/** Reuse this device's authenticated identity; create a new anonymous identity only when absent. */
export async function signInDeviceCloud(): Promise<CloudUser> {
  const requestClient = requireClient();
  const previousAction = authActionId;
  const existing = await getCloudUser();
  if (client !== requestClient || previousAction !== authActionId)
    throw staleRequest();
  if (existing) return existing;
  const action = beginAuth("device");
  try {
    const { data, error } = await action.client.auth.signInAnonymously();
    assertAuth(action);
    if (error) throw cloudError(error);
    const user = userInfo(data.user);
    if (!data.session || !user || !user.isAnonymous)
      throw new Error("Cihazın ortak alanınıza bağlanamadı. Yeniden dene.");
    if (identityEpoch.observe(user.id)) clearRoomCache();
    return user;
  } finally {
    if (activeAuth?.id === action.id) activeAuth = null;
  }
}

export async function signInCloud(
  email: string,
  password: string,
): Promise<CloudUser> {
  assertCredentials(email, password, false);
  const action = beginAuth("signin", email);
  try {
    const { data, error } = await action.client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    assertAuth(action);
    if (error) throw cloudError(error);
    const user = userInfo(data.user);
    if (!user) throw new Error("Hesabına giriş yapılamadı.");
    if (identityEpoch.observe(user.id)) clearRoomCache();
    return user;
  } finally {
    if (activeAuth?.id === action.id) activeAuth = null;
  }
}
export async function signUpCloud(
  email: string,
  password: string,
): Promise<{ user: CloudUser | null; confirmationRequired: boolean }> {
  assertCredentials(email, password, true);
  const action = beginAuth("signup", email);
  const redirect =
    typeof window === "undefined"
      ? undefined
      : window.location.origin + window.location.pathname;
  try {
    const { data, error } = await action.client.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: redirect },
    });
    assertAuth(action);
    if (error) throw cloudError(error);
    return { user: userInfo(data.user), confirmationRequired: !data.session };
  } finally {
    if (activeAuth?.id === action.id) activeAuth = null;
  }
}
export async function signOutCloud(): Promise<void> {
  for (const cleanup of [...presenceCleanups]) cleanup();
  const action = beginAuth("signout");
  try {
    const { error } = await action.client.auth.signOut({ scope: "local" });
    assertAuth(action);
    if (error) throw cloudError(error);
    identityEpoch.observe(null);
    clearRoomCache();
  } finally {
    if (activeAuth?.id === action.id) activeAuth = null;
  }
}
export async function getMyRoom(): Promise<CloudRoom | null> {
  if (!(await getCloudUser())) return null;
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_my_room");
  assertRequest(request);
  if (error) throw cloudError(error);
  return cacheRoom(request, data ? parseCloudRoom(data) : null);
}
export async function createCloudRoom(
  partner: PartnerId,
  state: CoupleAppState,
): Promise<{ room: CloudRoom; inviteToken: string }> {
  const payload = parseAppStateBackup(JSON.stringify(state));
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_create_room", {
    p_partner: partner,
    p_payload: payload,
  });
  assertRequest(request);
  if (error) throw cloudError(error);
  if (!data || typeof data.inviteToken !== "string")
    throw new Error("Ortak alan oluşturulamadı.");
  const room = parseCloudRoom(data.room);
  const inviteToken = normalizeInviteToken(data.inviteToken);
  cacheRoom(request, room);
  return { room, inviteToken };
}
export async function rotateCloudInvite(): Promise<string> {
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_rotate_invite");
  assertRequest(request);
  if (error) throw cloudError(error);
  return normalizeInviteToken(data as string);
}
export async function joinCloudRoom(inviteToken: string): Promise<CloudRoom> {
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_join_room", {
    p_invite_token: normalizeInviteToken(inviteToken),
  });
  assertRequest(request);
  if (error) throw cloudError(error);
  return cacheRoom(request, parseCloudRoom(data))!;
}

/** Membership-checked read used to hydrate a world before its first local edit. */
export async function readCloudRoomState(roomId: string): Promise<CoupleAppState> {
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_read_state", { p_room: roomId });
  assertRequest(request);
  if (error) throw cloudError(error);
  if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0)
    throw new Error("Dünyanızın kayıtları okunamadı. Bağlantıyı yeniden dene.");
  return parseAppStateBackup(JSON.stringify(data.payload));
}
export async function makeRecoveryKeyCloud(): Promise<string> {
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_make_recovery_key");
  assertRequest(request);
  if (error) throw cloudError(error);
  return normalizeDeviceRecoveryKey(data as string);
}
export async function recoverDeviceCloud(
  recoveryKey: string,
): Promise<CloudRoom> {
  const key = normalizeDeviceRecoveryKey(recoveryKey);
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_recover_device", {
    p_recovery_token: key,
  });
  assertRequest(request);
  if (error) throw cloudError(error);
  return cacheRoom(request, parseCloudRoom(data))!;
}

/** Ends the account on the server. The caller clears this device afterwards. */
export async function deleteAccountCloud(roomId: string | null): Promise<void> {
  const request = await cloudRequest();
  const { error } = await request.client.rpc("adse_delete_account", { p_room: roomId });
  if (error) throw cloudError(error);
}
/** Moves this person to a world of their own; the other one stays behind. */
export async function blockPartnerCloud(roomId: string): Promise<CloudRoom> {
  const request = await cloudRequest();
  const { data, error } = await request.client.rpc("adse_block_partner", { p_room: roomId });
  assertRequest(request);
  if (error) throw cloudError(error);
  return cacheRoom(request, parseCloudRoom(data))!;
}
export async function reportPartnerCloud(roomId: string, report: PartnerReport): Promise<void> {
  const request = await cloudRequest();
  const { error } = await request.client.rpc("adse_report_partner", {
    p_room: roomId, p_reason: report.reason, p_details: report.details, p_note: report.noteId ?? null,
  });
  if (error) throw cloudError(error);
}

export async function syncCloudState(
  state: CoupleAppState,
  getCurrent: () => CoupleAppState = () => state,
): Promise<CoupleAppState> {
  const request = await cloudRequest();
  const supabase = request.client;
  const room =
    cachedRoomOwner && identityEpoch.current(cachedRoomOwner)
      ? cachedRoom
      : await getMyRoom();
  assertRequest(request);
  if (!room)
    throw new Error("Önce ortak alanını oluştur veya davet bağlantısını aç.");
  const roomId = room.id;
  const checkAccount = async () => {
    assertRequest(request);
  };
  return syncWithRevision(
    getCurrent,
    async () => {
      await checkAccount();
      const { data, error } = await supabase.rpc("adse_read_state", {
        p_room: roomId,
      });
      assertRequest(request);
      if (error) throw cloudError(error);
      if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0)
        throw new Error("Ortak planlar okunamadı.");
      return {
        payload: parseAppStateBackup(JSON.stringify(data.payload)),
        revision: data.revision as number,
      };
    },
    async (payload, revision) => {
      await checkAccount();
      const { data, error } = await supabase.rpc("adse_write_state", {
        p_room: roomId,
        p_expected_revision: revision,
        p_payload: payload,
      });
      assertRequest(request);
      if (error) throw cloudError(error);
      if (
        !data ||
        typeof data.applied !== "boolean" ||
        !Number.isSafeInteger(data.revision)
      )
        throw new Error("Planlar kaydedilemedi.");
      if (cachedRoom?.id === roomId)
        cachedRoom = { ...cachedRoom, revision: data.revision };
      return {
        applied: data.applied as boolean,
        revision: data.revision as number,
      };
    },
  );
}
async function touchPresence(
  request: CloudRequest,
  roomId: string,
  active: boolean,
  instanceId: string,
): Promise<CloudRoom> {
  assertRequest(request);
  const { data, error } = await request.client.rpc("adse_touch_presence", {
    p_room: roomId,
    p_active: active,
    p_instance: instanceId,
  });
  assertRequest(request);
  if (error) throw cloudError(error);
  return cacheRoom(request, parseCloudRoom(data))!;
}
export async function recordLastSeen(
  roomId?: string,
  active = true,
  instanceId?: string,
): Promise<CloudRoom> {
  const request = await cloudRequest();
  const id =
    roomId ??
    (cachedRoomOwner && identityEpoch.current(cachedRoomOwner)
      ? cachedRoom?.id
      : null);
  if (!id) throw new Error("Ortak alan bulunamadı.");
  defaultPresenceInstance ??= newPresenceInstanceId();
  return touchPresence(
    request,
    id,
    active,
    instanceId ?? defaultPresenceInstance,
  );
}

/** The heartbeat is server-authenticated; private realtime is only a refresh hint. */
export function subscribeRoomPresence(
  room: CloudRoom,
  onPresence: (presence: CloudPresence) => void,
  onRemoteChange: () => void,
): () => void {
  const supabase = requireClient();
  const request: CloudRequest = {
    client: supabase,
    owner: identityEpoch.capture(),
  };
  const instanceId = newPresenceInstanceId();
  const current = () =>
    client === request.client && identityEpoch.current(request.owner);
  let alive = true;
  let connected = false;
  let connection: CloudConnection = "connecting";
  let snapshot = room;
  let sampledServerMs = Date.parse(room.serverNow);
  let sampleAt = performance.now();
  let pendingHeartbeat = false;
  let requestedActivity = true;
  let refreshing = false;
  let nextRefresh = false;
  let watchBinding: RoomWatchBinding | null = null;
  const hidden = () =>
    typeof document !== "undefined" && document.visibilityState !== "visible";
  const emit = () => {
    if (watchBinding) {
      watchBinding.connection = alive && current() && connected ? "connected" : connection;
      reportWatchConnection(room.id, watchBinding);
    }
    if (alive && current())
      onPresence(
        roomPresence(
          snapshot,
          connection,
          sampledServerMs + (performance.now() - sampleAt),
        ),
      );
  };
  const accept = (next: CloudRoom) => {
    snapshot = next;
    sampledServerMs = Date.parse(next.serverNow);
    sampleAt = performance.now();
    emit();
  };
  const refresh = async () => {
    if (!alive || !current() || hidden()) return;
    if (refreshing) {
      nextRefresh = true;
      return;
    }
    refreshing = true;
    try {
      const next = await getMyRoom();
      if (alive && current() && next?.id === room.id) accept(next);
    } catch {
      if (alive) {
        connection = "error";
        emit();
      }
    } finally {
      refreshing = false;
      if (alive && nextRefresh) {
        nextRefresh = false;
        void refresh();
      }
    }
  };
  const heartbeat = async (active: boolean) => {
    requestedActivity = active;
    if (
      !alive ||
      !current() ||
      pendingHeartbeat ||
      (active && (!connected || hidden()))
    )
      return;
    pendingHeartbeat = true;
    try {
      const next = await touchPresence(request, room.id, active, instanceId);
      if (alive) {
        connection = active && connected && !hidden() ? "connected" : "offline";
        accept(next);
      }
    } catch {
      if (alive) {
        connection = "error";
        emit();
      }
    } finally {
      pendingHeartbeat = false;
      if (alive && requestedActivity !== active)
        void heartbeat(requestedActivity);
    }
  };
  emit();
  const channel = supabase
    .channel(`room:${room.id}`, { config: { private: true, broadcast: { ack: true, self: false } } })
    .on("broadcast", { event: watchEvent }, ({ payload }) => {
      if (!alive || !current() || cachedRoom?.id !== room.id || !cachedRoomOwner || !identityEpoch.current(cachedRoomOwner) || !validWatchPayload(payload) || (hidden() && !isTerminalWatchPayload(payload))) return;
      for (const listener of roomWatchListeners.get(room.id) ?? []) {
        if (watchListenerCurrent(listener) && listener.client === request.client && listener.owner.userId === request.owner.userId)
          listener.message(payload);
      }
    })
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "adse_members",
        filter: `room_id=eq.${room.id}`,
      },
      () => {
        void refresh();
      },
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "adse_states",
        filter: `room_id=eq.${room.id}`,
      },
      () => {
        if (alive && current() && !hidden()) onRemoteChange();
      },
    )
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "adse_notifications", filter: `room_id=eq.${room.id}` }, payload => {
      if (!alive || !current() || hidden() || payload.new?.room_id !== room.id || cachedRoom?.id !== room.id || !cachedRoomOwner || !identityEpoch.current(cachedRoomOwner)) return;
      onRemoteChange();
      for (const listener of roomNotificationListeners.get(room.id) ?? []) {
        if (listener.client === request.client && listener.client === client && listener.owner.userId === request.owner.userId && identityEpoch.current(listener.owner)) listener.change();
      }
    })
    .on("presence", { event: "sync" }, () => {
      void refresh();
    });
  watchBinding = {
    ...request,
    connection: "connecting",
    current: () => alive && current() && cachedRoom?.id === room.id && !!cachedRoomOwner && identityEpoch.current(cachedRoomOwner),
    send: async (payload) => {
      // These synchronous checks mirror the SDK's canPush gate, avoiding its REST fallback.
      if (!alive || !current() || !connected || (hidden() && !isTerminalWatchPayload(payload)) || channel.state !== "joined" || !channel.socket.isConnected())
        throw new WatchTransportError("WATCH_DISCONNECTED");
      let result: string;
      try { result = await channel.send({ type: "broadcast", event: watchEvent, payload }, { timeout: 5000 }); }
      catch {
        if (!alive || !current()) throw staleRequest();
        throw new WatchTransportError("WATCH_SEND_FAILED");
      }
      if (!alive || !current()) throw staleRequest();
      if (result === "timed out") throw new WatchTransportError("WATCH_SEND_UNCONFIRMED");
      if (result !== "ok") throw new WatchTransportError("WATCH_SEND_FAILED");
    },
  };
  roomWatchBindings.set(room.id, watchBinding);
  reportWatchConnection(room.id, watchBinding);
  channel.subscribe((status) => {
      if (!alive) return;
      if (status === "SUBSCRIBED") {
        connected = true;
        connection = hidden() ? "offline" : "connecting";
        emit();
        void heartbeat(!hidden());
      } else if (
        status === "CHANNEL_ERROR" ||
        status === "TIMED_OUT" ||
        status === "CLOSED"
      ) {
        connected = false;
        connection = "error";
        emit();
      }
    });
  const visibility = () => {
    if (!alive) return;
    if (hidden()) {
      connection = "offline";
      emit();
      void heartbeat(false);
    } else {
      connection = "connecting";
      emit();
      void heartbeat(true);
      void refresh();
    }
  };
  const offline = () => {
    connected = false;
    connection = "offline";
    emit();
  };
  const online = () => {
    connection = "connecting";
    emit();
    void refresh();
  };
  const leaving = () => {
    void heartbeat(false);
  };
  if (typeof document !== "undefined")
    document.addEventListener("visibilitychange", visibility);
  if (typeof window !== "undefined") {
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    window.addEventListener("pagehide", leaving);
  }
  const heartbeatTimer = setInterval(() => {
    void heartbeat(true);
  }, 15000);
  const expiryTimer = setInterval(emit, 3000);
  const cleanup = () => {
    if (!alive) return;
    alive = false;
    if (watchBinding && roomWatchBindings.get(room.id) === watchBinding) {
      watchBinding.connection = "offline";
      reportWatchConnection(room.id, watchBinding);
      roomWatchBindings.delete(room.id);
    }
    presenceCleanups.delete(cleanup);
    clearInterval(heartbeatTimer);
    clearInterval(expiryTimer);
    if (typeof document !== "undefined")
      document.removeEventListener("visibilitychange", visibility);
    if (typeof window !== "undefined") {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      window.removeEventListener("pagehide", leaving);
    }
    // Best effort; a crash/lost network expires on the server in at most 45 seconds.
    if (typeof navigator === "undefined" || navigator.onLine !== false)
      void touchPresence(request, room.id, false, instanceId).catch(() => {});
    void supabase.removeChannel(channel);
  };
  presenceCleanups.add(cleanup);
  return cleanup;
}
