import type { CoupleAppState } from "@shared/types";
import { restoreAppState } from "./mergeState";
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
/** A browser's legacy records may be claimed once; another account starts separately. */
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
    previous,
    previousScope,
    nextScope,
    claimedOwner,
  } = options;
  if (!nextScope) return restoreAppState(defaults, legacy);
  if (scoped) return restoreAppState(defaults, scoped);
  if (
    previousScope &&
    cloudOwner(previousScope) === cloudOwner(nextScope) &&
    !previousScope.roomId &&
    nextScope.roomId
  )
    return previous;
  return !claimedOwner || claimedOwner === cloudOwner(nextScope)
    ? restoreAppState(defaults, legacy)
    : defaults;
}
