import type { PartnerId } from "@shared/types";
import { cloudScopeKey } from "../utils/cloudStateScope";
import { parseAppStateBackup } from "../utils/validateBackup";

/** Selects an existing local copy; it never authorizes a cloud request. */
export interface OfflineWorld {
  project: string;
  userId: string;
  roomId: string;
  partner: PartnerId;
  verifiedAt: number;
}

const OFFLINE_WORLD_KEY = "adse_offline_world_v1";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function validWorld(value: unknown): value is OfflineWorld {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const world = value as Record<string, unknown>;
  return (
    typeof world.project === "string" &&
    typeof world.userId === "string" && uuid.test(world.userId) &&
    typeof world.roomId === "string" && uuid.test(world.roomId) &&
    (world.partner === "adil" || world.partner === "sevgi") &&
    typeof world.verifiedAt === "number" &&
    Number.isSafeInteger(world.verifiedAt) && world.verifiedAt > 0
  );
}

/** Call only after the server has returned this user's room membership. */
export function saveOfflineWorld(world: OfflineWorld): void {
  if (!validWorld(world)) return;
  const { project, userId, roomId, partner, verifiedAt } = world;
  try {
    storage()?.setItem(
      OFFLINE_WORLD_KEY,
      JSON.stringify({ project, userId, roomId, partner, verifiedAt }),
    );
  } catch {
    // Online use remains available when device storage is unavailable.
  }
}

export function clearOfflineWorld(): void {
  try {
    storage()?.removeItem(OFFLINE_WORLD_KEY);
  } catch {
    // The current view still drops its offline selection.
  }
}

export function loadOfflineWorld(
  project: string,
  storedUserId: string | null,
): OfflineWorld | null {
  if (!storedUserId) return null;
  try {
    const saved = storage();
    const raw = saved?.getItem(OFFLINE_WORLD_KEY);
    if (!raw) return null;
    const world: unknown = JSON.parse(raw);
    if (!validWorld(world) || world.project !== project || world.userId !== storedUserId)
      return null;
    const state = saved?.getItem(cloudScopeKey(world));
    if (!state) return null;
    parseAppStateBackup(state);
    const { userId, roomId, partner, verifiedAt } = world;
    return { project, userId, roomId, partner, verifiedAt };
  } catch {
    return null;
  }
}
