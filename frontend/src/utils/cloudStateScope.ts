import type { CoupleAppState } from "@shared/types";
import { restoreAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";
export interface CloudStateScope {
  project: string;
  userId: string;
  roomId: string | null;
}
export function cloudOwner(scope: CloudStateScope): string {
  return `${scope.project}|${scope.userId}`;
}
export function cloudScopeKey(scope: CloudStateScope): string {
  return `adse_state_cloud_v1:${encodeURIComponent(cloudOwner(scope))}:${scope.roomId ?? "unpaired"}`;
}
const roomHandoffs = new Map<string, CoupleAppState>();

/** Select a verified room's own initial data before React exposes its membership. */
export function rememberCloudRoomState(scope: CloudStateScope, state: CoupleAppState): void {
  if (!scope.roomId) throw new Error("Dünya verisi için doğrulanmış bir alan gerekiyor.");
  const key = cloudScopeKey(scope);
  roomHandoffs.set(key, state);
  if (roomHandoffs.size > 8) roomHandoffs.delete(roomHandoffs.keys().next().value!);
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // The exact-scope in-memory handoff also works when device storage is unavailable.
  }
}

export function hasCloudRoomState(scope: CloudStateScope): boolean {
  if (roomHandoffs.has(cloudScopeKey(scope))) return true;
  try {
    const raw = window.localStorage.getItem(cloudScopeKey(scope));
    if (!raw) return false;
    parseAppStateBackup(raw);
    return true;
  } catch {
    return false;
  }
}

/** Cloud worlds never claim unrelated legacy or unpaired records automatically. */
export function stateForCloudScope(options: {
  defaults: CoupleAppState;
  legacy: CoupleAppState | null;
  scoped: CoupleAppState | null;
  previous: CoupleAppState;
  previousScope: CloudStateScope | null;
  nextScope: CloudStateScope | null;
  claimedOwner: string | null;
}): CoupleAppState {
  const {
    defaults,
    legacy,
    scoped,
    nextScope,
  } = options;
  if (!nextScope) return restoreAppState(defaults, legacy);
  const key = cloudScopeKey(nextScope);
  const handoff = roomHandoffs.get(key);
  if (handoff) {
    roomHandoffs.delete(key);
    return restoreAppState(defaults, handoff);
  }
  return scoped ? restoreAppState(defaults, scoped) : defaults;
}
