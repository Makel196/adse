import type { PartnerId } from "@shared/types";
import type { TabId } from "../constants/navigation";

export interface AppNotification {
  id: string;
  kind: "activity" | "release";
  category: string;
  action: string;
  title: string;
  body: string;
  actor: PartnerId | null;
  createdAt: number;
  read: boolean;
  targetTab?: TabId;
  buildId?: string;
  version?: string;
  entityId?: string;
  historical?: boolean;
}
export interface NotificationScope { userId: string; roomId: string }
export interface NotificationContext {
  scopeKey: string | null;
  roomId: string | null;
  userId: string | null;
  networkOnline: boolean;
}
export interface NotificationCache {
  version: 1;
  initialized: boolean;
  items: AppNotification[];
  processedIds: string[];
  readIds: string[];
  pendingReadIds: string[];
}
export interface NotificationInboxState {
  scopeKey: string | null;
  roomId: string | null;
  userId: string | null;
  items: AppNotification[];
  loading: boolean;
  error: string | null;
  setupReady: boolean;
  setupPending: boolean;
}
export interface LocalReleaseInfo { buildId: string; version: string; builtAt: string; notes?: string }

export const NOTIFICATION_CACHE_PREFIX = "adse_notifications_v1:";
export const NOTIFICATION_SETUP_MESSAGE = "Bildirim alanınız henüz hazır değil. Kurulum tamamlandığında burada görünecek.";
const MAX_ITEMS = 200;
const MAX_RECEIPTS = 4000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const LOCAL_RELEASE = /^release:[A-Za-z0-9._-]{1,180}$/;
const TABS = new Set<string>(["home", "movies", "savings", "games", "explore"]);
const unique = (ids: string[]) => [...new Set(ids)].slice(-MAX_RECEIPTS);
const validId = (value: unknown): value is string => typeof value === "string" && (UUID.test(value) || LOCAL_RELEASE.test(value));
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

/** A native tap can request one notification ID, never a URL or arbitrary route. */
export function notificationRequestId(detail: unknown): string | null {
  if (!detail || typeof detail !== "object" || Array.isArray(detail) || Object.keys(detail).length !== 1) return null;
  const id = (detail as { eventId?: unknown }).eventId;
  return typeof id === "string" && UUID.test(id) ? id.toLowerCase() : null;
}

export function notificationTarget(category: string): TabId {
  if (category === "movies" || category === "watch") return "movies";
  if (category === "savings") return "savings";
  if (category === "games") return "games";
  if (["places", "foods", "activities", "dates", "notes", "music"].includes(category)) return "explore";
  return "home";
}

/** Names come from the current world; notification text never exposes record content. */
export function notificationHeading(item: AppNotification, names: Record<PartnerId, string>): string {
  if (item.kind === "release" || item.category === "summary" || item.action === "summary" || !item.actor) return item.title;
  const name = names[item.actor]?.trim();
  if (!name) return item.title;
  if (item.category === "watch" && item.action === "invited") return `${name} seni birlikte izlemeye davet etti`;
  const phrases: Record<string, { added: string; updated: string; deleted: string }> = {
    movies: { added: "yeni bir film ekledi", updated: "bir filmi güncelledi", deleted: "bir filmi kaldırdı" },
    savings: { added: "kumbaraya yeni bir kayıt ekledi", updated: "kumbara planını güncelledi", deleted: "kumbaradan bir kayıt kaldırdı" },
    games: { added: "yarışlara yeni bir kayıt ekledi", updated: "yarışlarınızdaki bir kaydı güncelledi", deleted: "yarışlardan bir kayıt kaldırdı" },
    places: { added: "gezilecek yeni bir yer ekledi", updated: "gezilecek bir yeri güncelledi", deleted: "gezilecek bir yeri kaldırdı" },
    foods: { added: "yeni bir lezzet ekledi", updated: "bir lezzeti güncelledi", deleted: "bir lezzeti kaldırdı" },
    activities: { added: "yeni bir aktivite ekledi", updated: "bir aktiviteyi güncelledi", deleted: "bir aktiviteyi kaldırdı" },
    dates: { added: "yeni bir özel gün ekledi", updated: "bir özel günü güncelledi", deleted: "bir özel günü kaldırdı" },
    notes: { added: "yeni bir aşk notu bıraktı", updated: "bir aşk notunu güncelledi", deleted: "bir aşk notunu kaldırdı" },
    music: { added: "yeni bir şarkı ekledi", updated: "bir şarkıyı güncelledi", deleted: "bir şarkıyı kaldırdı" },
    poetry: { added: "yeni bir şiir bıraktı", updated: "bir şiiri güncelledi", deleted: "bir şiiri kaldırdı" },
    profiles: { added: "isimlerinizi güncelledi", updated: "isimlerinizi güncelledi", deleted: "bir ismi kaldırdı" },
    moods: { added: "ruh hâlini güncelledi", updated: "ruh hâlini güncelledi", deleted: "ruh hâli mesajını kaldırdı" },
    relationship: { added: "hikâyenizin başlangıcını ekledi", updated: "hikâyenizin başlangıcını güncelledi", deleted: "başlangıç tarihinizi kaldırdı" },
  };
  if (item.action !== "added" && item.action !== "updated" && item.action !== "deleted") return item.title;
  const phrase = phrases[item.category]?.[item.action];
  return phrase ? `${name} ${phrase}` : item.title;
}

function parseItem(value: unknown, remote: boolean): AppNotification {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Bildirimler okunamadı. Yeniden dene.");
  const item = value as Record<string, unknown>;
  const createdAt = remote && typeof item.createdAt === "string" ? Date.parse(item.createdAt) : item.createdAt;
  if (!validId(item.id) || remote && !UUID.test(item.id) ||
    (item.kind !== "activity" && item.kind !== "release") ||
    !text(item.category, 64) || !item.category || !text(item.action, 64) || !item.action ||
    !text(item.title, 240) || !item.title.trim() || !text(item.body, 1600) ||
    (item.actor !== null && item.actor !== "adil" && item.actor !== "sevgi") ||
    typeof createdAt !== "number" || !Number.isSafeInteger(createdAt) || createdAt < 0 ||
    typeof item.read !== "boolean" ||
    item.version !== undefined && !text(item.version, 64) ||
    item.buildId !== undefined && !text(item.buildId, 180) ||
    item.entityId !== undefined && (!text(item.entityId, 200) || !item.entityId.trim()) ||
    item.historical !== undefined && typeof item.historical !== "boolean") throw new Error("Bildirimler okunamadı. Yeniden dene.");
  return {
    id: item.id, kind: item.kind, category: item.category, action: item.action,
    title: item.title, body: item.body, actor: item.actor, createdAt, read: item.read,
    targetTab: typeof item.targetTab === "string" && TABS.has(item.targetTab) ? item.targetTab as TabId : notificationTarget(item.category),
    ...(typeof item.version === "string" ? { version: item.version } : {}),
    ...(typeof item.buildId === "string" ? { buildId: item.buildId } : {}),
    ...(typeof item.entityId === "string" ? { entityId: item.entityId } : {}),
    ...(typeof item.historical === "boolean" ? { historical: item.historical } : {}),
  };
}

function ordered(items: AppNotification[]): AppNotification[] {
  return [...new Map(items.map((item) => [item.id, item])).values()]
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)).slice(0, MAX_ITEMS);
}

export function parseNotifications(value: unknown): AppNotification[] {
  if (!Array.isArray(value) || value.length > 100) throw new Error("Bildirimler okunamadı. Yeniden dene.");
  return ordered(value.map((item) => parseItem(item, true)));
}

export function emptyNotificationCache(): NotificationCache {
  return { version: 1, initialized: false, items: [], processedIds: [], readIds: [], pendingReadIds: [] };
}

export function parseNotificationCache(raw: string | null): NotificationCache {
  if (!raw || raw.length > 1024 * 1024) return emptyNotificationCache();
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || value.version !== 1 || typeof value.initialized !== "boolean" || !Array.isArray(value.items) || value.items.length > MAX_ITEMS) throw new Error();
    const ids = (key: string) => {
      const list = value[key];
      if (!Array.isArray(list) || list.length > MAX_RECEIPTS || list.some((id) => !validId(id))) throw new Error();
      return unique(list as string[]);
    };
    return {
      version: 1, initialized: value.initialized, items: ordered(value.items.map((item) => parseItem(item, false))),
      processedIds: ids("processedIds"), readIds: ids("readIds"), pendingReadIds: ids("pendingReadIds").filter((id) => UUID.test(id)),
    };
  } catch { return emptyNotificationCache(); }
}

export function mergeNotificationInbox(cache: NotificationCache, incoming: AppNotification[]): { cache: NotificationCache; added: AppNotification[] } {
  const seen = new Set(cache.processedIds);
  const read = new Set(cache.readIds);
  const old = new Map(cache.items.map((item) => [item.id, item]));
  const replacedLocalIds = new Set<string>();
  const knownReleaseIds = new Set<string>();
  const transferredReadIds: string[] = [];
  for (const item of incoming) {
    if (item.kind !== "release" || !item.buildId || !UUID.test(item.id)) continue;
    const localId = `release:${item.buildId}`;
    replacedLocalIds.add(localId);
    if (seen.has(localId)) knownReleaseIds.add(item.id);
    if (read.has(localId) || old.get(localId)?.read) {
      read.add(item.id);
      if (!item.read) transferredReadIds.push(item.id);
    }
  }
  const received = ordered(incoming).map((item) => ({ ...item, read: item.read || read.has(item.id) || old.get(item.id)?.read === true }));
  const acknowledged = new Set(incoming.filter((item) => item.read).map((item) => item.id));
  return {
    cache: {
      ...cache, initialized: true, items: ordered([...cache.items.filter((item) => !replacedLocalIds.has(item.id)), ...received]),
      processedIds: unique([...cache.processedIds, ...received.map((item) => item.id)]),
      readIds: unique([...cache.readIds, ...received.filter((item) => item.read).map((item) => item.id)]),
      pendingReadIds: unique([...cache.pendingReadIds, ...transferredReadIds]).filter((id) => !acknowledged.has(id)),
    },
    added: cache.initialized ? received.filter((item) => !item.historical && !seen.has(item.id) && !knownReleaseIds.has(item.id)) : [],
  };
}

export function markNotificationCacheRead(cache: NotificationCache, ids: string[]): NotificationCache {
  const existing = new Set(cache.items.map((item) => item.id));
  const marked = ids.filter((id) => existing.has(id));
  const selected = new Set(marked);
  return {
    ...cache, items: cache.items.map((item) => selected.has(item.id) ? { ...item, read: true } : item),
    readIds: unique([...cache.readIds, ...marked]),
    pendingReadIds: unique([...cache.pendingReadIds, ...marked.filter((id) => UUID.test(id))]),
  };
}

export function isNotificationSetupPending(error: unknown): boolean {
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : null;
  return code === "PGRST202" || code === "42883" || code === "42P01" || code === "NOTIFICATIONS_SETUP_PENDING";
}

interface InboxDependencies {
  fetch: (scope: NotificationScope) => Promise<AppNotification[]>;
  markRead: (scope: NotificationScope, ids: string[]) => Promise<void>;
  load: (key: string) => NotificationCache;
  save: (key: string, cache: NotificationCache) => void;
  onChange: (state: NotificationInboxState) => void;
  onNew?: (items: AppNotification[]) => void;
}

/** Async ownership is separate from React, making scope races and receipt retries testable. */
export function createNotificationInbox(dependencies: InboxDependencies) {
  let context: NotificationContext = { scopeKey: null, roomId: null, userId: null, networkOnline: false };
  let generation = 0;
  let cache = emptyNotificationCache();
  let state: NotificationInboxState = { scopeKey: null, roomId: null, userId: null, items: [], loading: false, error: null, setupReady: false, setupPending: false };
  let tail = Promise.resolve();
  let refreshing: Promise<void> | null = null;
  const emit = () => dependencies.onChange({ ...state, items: cache.items });
  const ticket = () => ({ generation, scopeKey: context.scopeKey, roomId: context.roomId, userId: context.userId });
  const current = (owner: ReturnType<typeof ticket>) => generation === owner.generation && owner.scopeKey === context.scopeKey && owner.roomId === context.roomId && owner.userId === context.userId;
  const usable = () => !!context.scopeKey && !!context.roomId && !!context.userId;
  const scope = (): NotificationScope => ({ userId: context.userId!, roomId: context.roomId! });
  const persist = () => { if (context.scopeKey) { try { dependencies.save(context.scopeKey, cache); } catch { /* Current inbox remains usable without storage. */ } } };
  const enqueue = (job: () => Promise<void>) => {
    const result = tail.then(job, job);
    tail = result.catch(() => undefined);
    return result;
  };
  const fail = (error: unknown) => {
    const pending = isNotificationSetupPending(error);
    state = { ...state, error: pending ? NOTIFICATION_SETUP_MESSAGE : "Bildirimler şu an eşitlenemedi. Bağlantını kontrol edip yeniden dene.",
      ...(pending ? { setupReady: false, setupPending: true } : {}) };
    emit();
  };
  async function flushReads(owner: ReturnType<typeof ticket>, expected: NotificationScope) {
    const ids = [...cache.pendingReadIds];
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = ids.slice(offset, offset + 100);
      await dependencies.markRead(expected, batch);
      if (!current(owner)) return;
      const acknowledged = new Set(batch);
      cache = { ...cache, pendingReadIds: cache.pendingReadIds.filter((id) => !acknowledged.has(id)) };
      persist();
    }
  }

  return {
    setContext(next: NotificationContext) {
      const changed = context.scopeKey !== next.scopeKey || context.roomId !== next.roomId || context.userId !== next.userId;
      context = { ...next };
      if (!changed) {
        if (!next.networkOnline && state.loading) { state = { ...state, loading: false }; emit(); }
        return;
      }
      generation += 1;
      tail = Promise.resolve();
      refreshing = null;
      try { cache = usable() ? dependencies.load(context.scopeKey!) : emptyNotificationCache(); }
      catch { cache = emptyNotificationCache(); }
      state = { scopeKey: context.scopeKey, roomId: context.roomId, userId: context.userId, items: cache.items, loading: false, error: null, setupReady: cache.initialized, setupPending: false };
      emit();
    },
    refresh(): Promise<void> {
      if (!usable() || !context.networkOnline) return Promise.resolve();
      if (refreshing) return refreshing;
      const owner = ticket();
      const expected = scope();
      const work = enqueue(async () => {
        if (!current(owner) || !context.networkOnline) return;
        state = { ...state, loading: true, error: null };
        emit();
        try {
          await flushReads(owner, expected);
          if (!current(owner)) return;
          const incoming = await dependencies.fetch(expected);
          if (!current(owner)) return;
          const merged = mergeNotificationInbox(cache, incoming);
          cache = merged.cache;
          state = { ...state, setupReady: true, setupPending: false, error: null };
          persist();
          emit();
          if (merged.added.length) { try { dependencies.onNew?.(merged.added); } catch { /* A toast cannot break ingestion. */ } }
        } catch (error) { if (current(owner)) fail(error); }
        finally { if (current(owner)) { state = { ...state, loading: false }; emit(); } }
      });
      refreshing = work;
      void work.finally(() => { if (refreshing === work) refreshing = null; });
      return work;
    },
    markRead(ids: string[]): Promise<void> {
      if (!usable()) return Promise.resolve();
      cache = markNotificationCacheRead(cache, ids);
      persist();
      emit();
      if (!context.networkOnline) return Promise.resolve();
      const owner = ticket();
      const expected = scope();
      return enqueue(async () => {
        if (!current(owner) || !context.networkOnline) return;
        try { await flushReads(owner, expected); }
        catch (error) { if (current(owner)) fail(error); }
      });
    },
    addRelease(info: LocalReleaseInfo) {
      if (!usable() || !/^[A-Za-z0-9._-]{1,180}$/.test(info.buildId) || !info.version || info.version.length > 64) return;
      if (cache.items.some((item) => item.kind === "release" && item.buildId === info.buildId && UUID.test(item.id))) return;
      const createdAt = Date.parse(info.builtAt);
      if (!Number.isFinite(createdAt) || createdAt < 0) return;
      const item: AppNotification = {
        id: `release:${info.buildId}`, kind: "release", category: "release", action: "released",
        title: `ADSE v${info.version} hazır`, body: (info.notes || "Yeni sürümü uygulama ayarlarından yükleyebilirsin.").slice(0, 1600),
        actor: null, createdAt, read: false, targetTab: "home", buildId: info.buildId, version: info.version,
      };
      const initialized = cache.initialized;
      const merged = mergeNotificationInbox(cache, [item]);
      cache = { ...merged.cache, initialized };
      persist();
      emit();
      if (merged.added.length) { try { dependencies.onNew?.(merged.added); } catch { /* Optional notification presentation. */ } }
    },
    dispose() {
      generation += 1;
      refreshing = null;
      tail = Promise.resolve();
    },
    snapshot: () => ({ ...state, items: cache.items }),
  };
}
