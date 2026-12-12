import type { CoupleAppState } from "@shared/types";
import { mergeAppState } from "@/utils/mergeState";
import { pullFromGist, pushToGist } from "./githubGistSync";
import type { SyncConfig } from "./storageService";
import { pullFromSupabase, pushToSupabase } from "./supabaseSync";

export interface SyncResult {
  mergedState: CoupleAppState;
  syncedAt: number;
}

/** Polling, focus events and manual sync share one queue per app instance. */
export function createSyncQueue() {
  let pending: Promise<void> = Promise.resolve();
  return (task: () => Promise<void>): Promise<void> => {
    const next = pending.then(task, task);
    pending = next.catch(() => undefined);
    return next;
  };
}

export function isSyncConfigured(config: SyncConfig): boolean {
  if (config.mode === "github") {
    return Boolean(config.githubToken.trim() && config.githubGistId.trim());
  }
  if (config.mode === "supabase") {
    return Boolean(
      config.supabaseUrl.trim() &&
        config.supabaseAnonKey.trim() &&
        config.supabaseRoomCode.trim(),
    );
  }
  return false;
}

export async function syncNow(
  localState: CoupleAppState,
  config: SyncConfig,
  getCurrentState: () => CoupleAppState = () => localState,
): Promise<SyncResult> {
  if (config.mode === "github") {
    const remote = await pullFromGist(config.githubToken, config.githubGistId);
    const current = getCurrentState();
    const mergedState = remote ? mergeAppState(current, remote) : current;
    await pushToGist(config.githubToken, config.githubGistId, mergedState);
    return { mergedState, syncedAt: Date.now() };
  }

  if (config.mode === "supabase") {
    const remote = await pullFromSupabase(
      config.supabaseUrl,
      config.supabaseAnonKey,
      config.supabaseRoomCode,
    );
    const current = getCurrentState();
    const mergedState = remote ? mergeAppState(current, remote) : current;
    await pushToSupabase(
      config.supabaseUrl,
      config.supabaseAnonKey,
      config.supabaseRoomCode,
      mergedState,
    );
    return { mergedState, syncedAt: Date.now() };
  }

  return { mergedState: localState, syncedAt: Date.now() };
}
