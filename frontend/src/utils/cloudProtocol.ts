import type { CoupleAppState, PartnerId } from "@shared/types";
import { mergeAppState } from "./mergeState";

export interface CloudUser {
  id: string;
  email: string | null;
  isAnonymous?: boolean;
}
export interface CloudMember {
  userId: string;
  partner: PartnerId;
  lastSeenAt: string | null;
  activeUntil: string | null;
}
export interface CloudRoom {
  id: string;
  partner: PartnerId;
  revision: number;
  serverNow: string;
  members: CloudMember[];
}
export interface PartnerPresence {
  status: "online" | "offline" | "unknown";
  lastSeenAt: string | null;
}
export interface CloudPresence {
  connection: "connecting" | "connected" | "offline" | "error";
  partners: Record<PartnerId, PartnerPresence>;
}
export interface CloudSnapshot {
  payload: CoupleAppState;
  revision: number;
}
export type CloudConnection = CloudPresence["connection"];

/** Presence payloads from another browser are never treated as proof of identity. */
export function roomPresence(
  room: CloudRoom,
  connection: CloudConnection,
  serverNowMs: number,
): CloudPresence {
  const partners: CloudPresence["partners"] = {
    adil: { status: "unknown", lastSeenAt: null },
    sevgi: { status: "unknown", lastSeenAt: null },
  };
  for (const member of room.members) {
    const activeUntil = member.activeUntil
      ? Date.parse(member.activeUntil)
      : NaN;
    partners[member.partner] = {
      status:
        connection !== "connected"
          ? "unknown"
          : Number.isFinite(activeUntil) && activeUntil > serverNowMs
            ? "online"
            : "offline",
      lastSeenAt: member.lastSeenAt,
    };
  }
  return { connection, partners };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value.every(
      (item) => item && typeof item === "object" && typeof item.id === "string",
    )
      ? [...value].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      : value;
    return `[${items.map(canonical).join(",")}]`;
  }
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`,
      )
      .join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

/** Optimistic compare-and-swap prevents overwriting a concurrent device's document. */
export async function syncWithRevision(
  getCurrent: () => CoupleAppState,
  read: () => Promise<CloudSnapshot>,
  write: (
    state: CoupleAppState,
    revision: number,
  ) => Promise<{ applied: boolean; revision: number }>,
  attempts = 5,
): Promise<CoupleAppState> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const remote = await read();
    const merged = mergeAppState(getCurrent(), remote.payload);
    // A remote refresh must not emit another identical UPDATE and create a realtime loop.
    if (canonical(merged) === canonical(remote.payload))
      return mergeAppState(getCurrent(), merged);
    const result = await write(merged, remote.revision);
    if (result.applied) return mergeAppState(getCurrent(), merged);
  }
  throw new Error(
    "İkiniz de aynı anda düzenleme yapıyorsunuz. Planların bu telefonda güvende; birazdan yeniden deneyeceğiz.",
  );
}

export function normalizeInviteToken(value: string): string {
  const token = value.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new Error("Davet bağlantısı geçerli değil.");
  return token;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function timestamp(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" && Number.isFinite(Date.parse(value)))
  );
}
export function parseCloudRoom(value: unknown): CloudRoom {
  if (
    !object(value) ||
    typeof value.id !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
      value.id,
    ) ||
    !["adil", "sevgi"].includes(String(value.partner)) ||
    !Number.isSafeInteger(value.revision) ||
    Number(value.revision) < 0 ||
    typeof value.serverNow !== "string" ||
    !Number.isFinite(Date.parse(value.serverNow)) ||
    !Array.isArray(value.members) ||
    value.members.length > 2
  ) {
    throw new Error("Ortak alan bilgileri okunamadı. Bağlantıyı yenile.");
  }
  const users = new Set<string>();
  const roles = new Set<string>();
  for (const member of value.members) {
    if (
      !object(member) ||
      typeof member.userId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
        member.userId,
      ) ||
      !["adil", "sevgi"].includes(String(member.partner)) ||
      !timestamp(member.lastSeenAt) ||
      !timestamp(member.activeUntil) ||
      users.has(member.userId) ||
      roles.has(String(member.partner))
    ) {
      throw new Error("Ortak alan üyeleri doğrulanamadı.");
    }
    users.add(member.userId);
    roles.add(String(member.partner));
  }
  if (!roles.has(String(value.partner)))
    throw new Error("Bu hesabın ortak alan üyeliği bulunamadı.");
  return value as unknown as CloudRoom;
}

export function normalizeDeviceRecoveryKey(value: string): string {
  const key = value.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(key))
    throw new Error("Giriş anahtarı geçerli değil.");
  return key;
}
