import { callPrivateRoomRpc } from "./cloudService";
import {
  isNotificationSetupPending,
  NOTIFICATION_CACHE_PREFIX,
  NOTIFICATION_SETUP_MESSAGE,
  parseNotificationCache,
  parseNotifications,
  type NotificationCache,
  type NotificationScope,
  type NotificationContext,
} from "../utils/notifications";

export type NotificationPushStatus = "unavailable" | "checking" | "permission-required" | "denied" | "registering" | "enabled" | "setup-pending" | "error";
type NotificationRpcName = "adse_list_notifications" | "adse_mark_notifications_read" | "adse_register_push_token" | "adse_unregister_push_token";
let pushRegistrationQueue = Promise.resolve();
let deviceGeneration = 0;
let devicePaused = true;
let deviceContext: NotificationContext | null = null;
let deviceContextKey: string | null | undefined;
let registeredDevice: (NotificationScope & { deviceId: string; bindingId: string; generation: number }) | null = null;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const contextKey = (value: NotificationContext) => value.scopeKey && value.roomId && value.userId
  ? JSON.stringify([value.scopeKey, value.userId, value.roomId]) : null;

export function isNotificationDeviceActive(): boolean {
  return !devicePaused && !!deviceContextKey;
}

export function setNotificationDeviceContext(next: NotificationContext): void {
  const key = contextKey(next);
  if (key === deviceContextKey) return;
  deactivateNotificationDevice();
  deviceContext = { ...next };
  deviceContextKey = key;
  devicePaused = !key;
}

function assertDeviceScope(scope: NotificationScope) {
  if (!isNotificationDeviceActive() || deviceContext?.userId !== scope.userId || deviceContext.roomId !== scope.roomId) {
    throw new Error("Bildirim oturumu değişti.");
  }
}

async function rpc(scope: NotificationScope, name: NotificationRpcName, args: Record<string, unknown>): Promise<unknown> {
  try { return await callPrivateRoomRpc(name, { ...args, p_room: scope.roomId }, scope); }
  catch (error) {
    if (isNotificationSetupPending(error)) {
      throw Object.assign(new Error(NOTIFICATION_SETUP_MESSAGE), { code: "NOTIFICATIONS_SETUP_PENDING" });
    }
    throw error;
  }
}

function withInboxTimeout<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("Bildirim bağlantısı zaman aşımına uğradı. Yeniden dene.")), 12000);
  });
  return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
}

export async function fetchNotifications(scope: NotificationScope) {
  return parseNotifications(await withInboxTimeout(rpc(scope, "adse_list_notifications", { p_limit: 100 })));
}

export async function markNotificationsRead(scope: NotificationScope, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await withInboxTimeout(rpc(scope, "adse_mark_notifications_read", { p_ids: ids }));
}

export async function registerNotificationPushToken(scope: NotificationScope, token: string, deviceId: string): Promise<string> {
  assertDeviceScope(scope);
  if (!UUID.test(deviceId) ||
    !token || token.length > 4096 || /[\s\u0000-\u001f\u007f]/u.test(token)) {
    throw new Error("Telefonun bildirim bilgisi okunamadı. Yeniden dene.");
  }
  const expectedGeneration = deviceGeneration;
  const registration = pushRegistrationQueue.then(() => {
    assertDeviceScope(scope);
    if (expectedGeneration !== deviceGeneration) throw new Error("Bildirim oturumu değişti.");
    return withInboxTimeout(rpc(scope, "adse_register_push_token", { p_token: token, p_device: deviceId }));
  });
  pushRegistrationQueue = registration.then(() => undefined, () => undefined);
  const result = await registration;
  const bindingId = result && typeof result === "object" ? (result as { bindingId?: unknown }).bindingId : null;
  if (!isNotificationDeviceActive() || expectedGeneration !== deviceGeneration || typeof bindingId !== "string" || !UUID.test(bindingId)) {
    throw new Error("Telefonun bildirim bağlantısı doğrulanamadı. Yeniden dene.");
  }
  registeredDevice = { ...scope, deviceId, bindingId: bindingId.toLowerCase(), generation: expectedGeneration };
  return bindingId.toLowerCase();
}

export async function unregisterNotificationPushToken(scope: NotificationScope, deviceId: string): Promise<void> {
  await rpc(scope, "adse_unregister_push_token", { p_device: deviceId });
  if (registeredDevice?.userId === scope.userId && registeredDevice.roomId === scope.roomId && registeredDevice.deviceId === deviceId) registeredDevice = null;
}

/** Call before changing auth; local filtering takes effect even without a network. */
export function deactivateNotificationDevice(expected?: NotificationContext): void {
  if (expected && contextKey(expected) !== deviceContextKey) return;
  deviceGeneration += 1;
  devicePaused = true;
  nativeAction("unbind", undefined, false);
}

/** Revoke an obsolete OS-permission binding while keeping status checks available. */
export function resetNotificationDeviceBinding(): void {
  deviceGeneration += 1;
  nativeAction("unbind", undefined, false);
}

export async function unregisterCurrentNotificationDevice(scope: NotificationScope): Promise<void> {
  const device = registeredDevice;
  if (device?.userId !== scope.userId || device.roomId !== scope.roomId) return;
  await unregisterNotificationPushToken(scope, device.deviceId);
}

export function activateNotificationDevice(bindingId: string): boolean {
  if (!isNotificationDeviceActive() || !registeredDevice || registeredDevice.bindingId !== bindingId || registeredDevice.generation !== deviceGeneration) return false;
  return nativeAction("bind", bindingId);
}

export function loadNotificationCache(scopeKey: string): NotificationCache {
  try { return parseNotificationCache(window.localStorage.getItem(NOTIFICATION_CACHE_PREFIX + scopeKey)); }
  catch { return parseNotificationCache(null); }
}

export function saveNotificationCache(scopeKey: string, cache: NotificationCache): void {
  try { window.localStorage.setItem(NOTIFICATION_CACHE_PREFIX + scopeKey, JSON.stringify(cache)); }
  catch { /* Offline inbox remains available for this session if storage is restricted. */ }
}

export function supportsNativeNotificationPush(): boolean {
  if (typeof window === "undefined") return false;
  const runtime = /\bADSEAndroid\/(\d+(?:\.\d+)*)(?=[\s;()]|$)/i.exec(window.navigator.userAgent)?.[1];
  if (!runtime) return false;
  const parts = runtime.split(".").map(Number);
  return parts.every(Number.isSafeInteger) && (parts[0] > 2 || parts[0] === 2 && (parts[1] ?? 0) >= 5);
}

/** Permission and token registration are confirmed asynchronously by the native host. */
export function getNotificationPushStatus(): NotificationPushStatus {
  return supportsNativeNotificationPush() ? "checking" : "unavailable";
}

function nativeAction(action: "status" | "enable" | "token" | "bind" | "unbind", binding?: string, requireVisible = true): boolean {
  if (!supportsNativeNotificationPush() || typeof document === "undefined" || requireVisible && document.visibilityState !== "visible") return false;
  const token = document.documentElement.dataset.introToken;
  if (!token || !/^[a-f0-9]{32}$/.test(token)) return false;
  try {
    // Keep enable synchronous with the actual click: Android also checks hasGesture().
    window.location.href = `adse://notifications?action=${action}${binding ? `&binding=${binding}` : ""}&token=${token}`;
    return true;
  } catch { return false; }
}

export function requestNotificationPush(action: "status" | "enable" | "token" = "enable"): boolean {
  if (action === "enable") {
    if (!deviceContextKey) return false;
    const sent = nativeAction(action);
    if (sent) devicePaused = false;
    return sent;
  } else if (!isNotificationDeviceActive()) return false;
  return nativeAction(action);
}

/** A missing native reply must not leave the notification screen checking forever. */
export function createNotificationStatusProbe(onFailure: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const failed = () => { cancel(); onFailure(); };
  return {
    request(): boolean {
      if (timer !== null) return true;
      // Set before sending: even a synchronous native reply can acknowledge it.
      timer = setTimeout(failed, 8000);
      if (requestNotificationPush("status")) return true;
      failed();
      return false;
    },
    acknowledge: cancel,
    cancel,
  };
}
