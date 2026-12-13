import { callPrivateRoomRpc, getConfiguredCloud } from "./cloudService";
import { parseWatchSource, type WatchSource } from "../utils/watchTogether";
import type { AppNotification } from "../utils/notifications";
import type { PartnerId } from "@shared/types";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const invalid = () => new Error("İzleme daveti okunamadı. Yeniden dene.");
export interface WatchInviteScope { project: string; userId: string; roomId: string }
export interface WatchInviteRequest { requestId: string; sessionId?: string | null; source?: WatchSource | null }
export interface WatchInviteReceipt { id: string; expiresAt: number }
export interface WatchInvitation extends WatchInviteReceipt {
  actor: PartnerId;
  status: "pending" | "accepted" | "declined" | "expired";
  sessionId?: string;
  source?: WatchSource;
}
const project = (value: string) => value.replace(/\/+$/, "");
export function watchInviteScopeKey(scope: WatchInviteScope): string {
  return JSON.stringify([project(scope.project), scope.userId, scope.roomId]);
}
function receipt(value: unknown): WatchInviteReceipt {
  if (!object(value) || typeof value.id !== "string" || !UUID.test(value.id)) throw invalid();
  const expiresAt = typeof value.expiresAt === "string" ? Date.parse(value.expiresAt) : value.expiresAt;
  if (typeof expiresAt !== "number" || !Number.isSafeInteger(expiresAt) || expiresAt < 0) throw invalid();
  return { id: value.id.toLowerCase(), expiresAt };
}
function source(value: unknown): WatchSource | undefined {
  if (value === undefined || value === null) return undefined;
  if (!object(value) || typeof value.url !== "string") throw invalid();
  let parsed: WatchSource;
  try { parsed = parseWatchSource(value.url); } catch { throw invalid(); }
  if (parsed.kind !== value.kind || parsed.kind === "youtube" && parsed.videoId !== value.videoId) throw invalid();
  return parsed;
}
export function parseWatchInvitation(value: unknown): WatchInvitation {
  const result = receipt(value);
  if (!object(value) || (value.actor !== "adil" && value.actor !== "sevgi") ||
    !["pending", "accepted", "declined", "expired"].includes(String(value.status)) ||
    value.sessionId !== undefined && value.sessionId !== null && (typeof value.sessionId !== "string" || !UUID.test(value.sessionId))) throw invalid();
  const selected = source(value.source);
  return { ...result, actor: value.actor, status: value.status as WatchInvitation["status"],
    ...(typeof value.sessionId === "string" ? { sessionId: value.sessionId.toLowerCase() } : {}), ...(selected ? { source: selected } : {}) };
}

type Rpc = "adse_invite_watch" | "adse_get_watch_invite" | "adse_reply_watch_invite";
interface InviteClientDependencies {
  project(): string | null;
  rpc(name: Rpc, args: Record<string, unknown>, expected: { userId: string; roomId: string }): Promise<unknown>;
}
export function createWatchInviteClient(dependencies: InviteClientDependencies) {
  const assertScope = (scope: WatchInviteScope) => {
    const configured = dependencies.project();
    if (!UUID.test(scope.userId) || !UUID.test(scope.roomId) || configured === null || project(configured) !== project(scope.project))
      throw new Error("İzleme davetinin hesabı veya dünyası değişti.");
  };
  const rpc = async (scope: WatchInviteScope, name: Rpc, args: Record<string, unknown>) => {
    const owner = { ...scope };
    assertScope(owner);
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("İzleme daveti zaman aşımına uğradı. Yeniden dene.")), 12000); });
    try {
      const result = await Promise.race([dependencies.rpc(name, args, { userId: owner.userId, roomId: owner.roomId }), timeout]);
      assertScope(owner);
      return result;
    } finally { clearTimeout(timer!); }
  };
  return {
    async inviteWatch(scope: WatchInviteScope, request: WatchInviteRequest): Promise<WatchInviteReceipt> {
      if (!UUID.test(request.requestId) || request.sessionId && !UUID.test(request.sessionId)) throw invalid();
      const selected = source(request.source);
      // The shared room already sends the current source on join. Keep arbitrary
      // site links and expiring media URLs out of the persisted invitation.
      const includeVideo = selected?.kind === "youtube" && !!request.sessionId;
      return receipt(await rpc(scope, "adse_invite_watch", {
        p_request: request.requestId, p_session: includeVideo ? request.sessionId : null, p_source: includeVideo ? selected : null,
      }));
    },
    async getWatchInvite(scope: WatchInviteScope, id: string): Promise<WatchInvitation> {
      if (!UUID.test(id)) throw invalid();
      const result = parseWatchInvitation(await rpc(scope, "adse_get_watch_invite", { p_invite: id }));
      if (result.id !== id.toLowerCase()) throw invalid();
      return result;
    },
    async replyWatchInvite(scope: WatchInviteScope, id: string, accept: boolean): Promise<WatchInvitation> {
      if (!UUID.test(id) || typeof accept !== "boolean") throw invalid();
      const result = parseWatchInvitation(await rpc(scope, "adse_reply_watch_invite", { p_invite: id, p_accept: accept }));
      if (result.id !== id.toLowerCase()) throw invalid();
      return result;
    },
  };
}
const client = createWatchInviteClient({ project: () => getConfiguredCloud()?.url ?? null, rpc: callPrivateRoomRpc });
export const inviteWatch = client.inviteWatch;
export const getWatchInvite = client.getWatchInvite;
export const replyWatchInvite = client.replyWatchInvite;

export interface WatchInvitePromptState {
  identity: string | null; open: boolean; loading: boolean; busy: boolean;
  notificationId: string | null; inviteId: string | null; invite: WatchInvitation | null; error: string | null;
}
const emptyPrompt = (identity: string | null = null): WatchInvitePromptState => ({ identity, open: false, loading: false, busy: false, notificationId: null, inviteId: null, invite: null, error: null });
export function isWatchInviteNotification(item: AppNotification): boolean {
  return UUID.test(item.id) && item.kind === "activity" && item.category === "watch" && item.action === "invited" && typeof item.entityId === "string" && UUID.test(item.entityId);
}
interface InviteFlowDependencies {
  get: typeof getWatchInvite; reply: typeof replyWatchInvite;
  onChange(state: WatchInvitePromptState): void;
  onAccept(invite: WatchInvitation, notificationId: string): void;
  markRead(notificationId: string): Promise<void>;
}
/** The invitation grants entry to the existing room, never playback ownership. */
export function createWatchInviteFlow(dependencies: InviteFlowDependencies) {
  let scope: WatchInviteScope | null = null, identity: string | null = null;
  let online = false, active = true, generation = 0, request = 0;
  let state = emptyPrompt();
  const processed = new Set<string>();
  const emit = () => dependencies.onChange({ ...state });
  const current = (ticket: { generation: number; request: number; identity: string | null }) => active && generation === ticket.generation && request === ticket.request && identity === ticket.identity;
  const read = (id: string) => { void dependencies.markRead(id).catch(() => {}); };
  const remember = (id: string) => { processed.add(id); if (processed.size > 200) processed.delete(processed.values().next().value!); };
  const load = async (item: AppNotification, explicit: boolean) => {
    if (!scope || !isWatchInviteNotification(item)) return;
    const expected = { ...scope };
    const ticket = { generation, request: ++request, identity };
    remember(item.id);
    state = { ...emptyPrompt(identity), notificationId: item.id, inviteId: item.entityId!, open: explicit, loading: true };
    emit();
    if (!online) { state = { ...state, open: explicit, loading: false, error: "İzleme davetini açmak için internete bağlan." }; emit(); return; }
    try {
      const invitation = await dependencies.get(expected, item.entityId!);
      if (!current(ticket)) return;
      state = { ...state, invite: invitation, loading: false, open: explicit || invitation.status === "pending", error: null };
      emit();
    } catch (error) {
      if (!current(ticket)) return;
      if (!explicit) processed.delete(item.id);
      state = { ...state, loading: false, open: explicit, error: error instanceof Error ? error.message : "İzleme daveti açılamadı. Yeniden dene." };
      emit();
    }
  };
  const reply = async (accept: boolean) => {
    if (!scope || !state.open || !state.inviteId || !state.notificationId || state.loading || state.busy) return;
    if (!online) { state = { ...state, error: "İzleme davetine yanıt vermek için internete bağlan." }; emit(); return; }
    const expected = { ...scope }, id = state.inviteId, notice = state.notificationId;
    const ticket = { generation, request: ++request, identity };
    state = { ...state, busy: true, error: null }; emit();
    try {
      const invitation = await dependencies.reply(expected, id, accept);
      if (!current(ticket)) return;
      state = { ...state, invite: invitation, busy: false };
      if (!accept && invitation.status === "declined") { read(notice); state = emptyPrompt(identity); }
      else if (accept && invitation.status === "accepted") { read(notice); state = emptyPrompt(identity); dependencies.onAccept(invitation, notice); }
      else state = { ...state, error: invitation.status === "expired" ? "Bu davetin süresi doldu. Sevgilinden yeni bir davet isteyebilirsin." : "Bu davet artık kullanılamıyor." };
      emit();
    } catch (error) {
      if (!current(ticket)) return;
      state = { ...state, busy: false, error: error instanceof Error ? error.message : "Davetin yanıtı iletilemedi. Yeniden dene." }; emit();
    }
  };
  return {
    setContext(next: WatchInviteScope | null, connected: boolean) {
      const key = next ? watchInviteScopeKey(next) : null;
      if (!active || key !== identity) {
        generation++; request++; active = true; identity = key; scope = next ? { ...next } : null; online = connected;
        processed.clear(); state = emptyPrompt(identity); emit(); return;
      }
      scope = next ? { ...next } : null;
      if (online && !connected) { request++; if (!state.open && state.notificationId) processed.delete(state.notificationId); state = { ...state, loading: false, busy: false, ...(state.open ? { error: "İzleme daveti için internet bağlantısı gerekiyor." } : {}) }; emit(); }
      online = connected;
    },
    offer(item: AppNotification): boolean {
      if (!active || !scope || !online || state.open || state.loading || item.read || item.historical || processed.has(item.id) || !isWatchInviteNotification(item)) return false;
      void load(item, false); return true;
    },
    open(item: AppNotification) { if (active && scope && isWatchInviteNotification(item)) void load(item, true); },
    retry() {
      if (!state.notificationId || !state.inviteId) return;
      void load({ id: state.notificationId, kind: "activity", category: "watch", action: "invited", entityId: state.inviteId, title: "İzleme daveti", body: "", actor: null, createdAt: 0, read: false }, true);
    },
    accept: () => reply(true), decline: () => reply(false),
    dismiss() { request++; if (state.notificationId) read(state.notificationId); state = emptyPrompt(identity); emit(); },
    dispose() { active = false; generation++; request++; },
  };
}
