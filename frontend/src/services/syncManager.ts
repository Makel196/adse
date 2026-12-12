import type { CoupleAppState } from "@shared/types";
import { mergeAppState } from "@/utils/mergeState";
import { pullFromGist, pushToGist } from "./githubGistSync";
import type { SyncConfig } from "./storageService";
import { pullFromSupabase, pushToSupabase } from "./supabaseSync";

export interface SyncResult {
  mergedState: CoupleAppState;
  syncedAt: number;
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
): Promise<SyncResult> {
  if (config.mode === "github") {
    const remote = await pullFromGist(config.githubToken, config.githubGistId);
    const mergedState = remote ? mergeAppState(localState, remote) : localState;
    await pushToGist(config.githubToken, config.githubGistId, mergedState);
    return { mergedState, syncedAt: Date.now() };
  }

  if (config.mode === "supabase") {
    const remote = await pullFromSupabase(
      config.supabaseUrl,
      config.supabaseAnonKey,
      config.supabaseRoomCode,
    );
    const mergedState = remote ? mergeAppState(localState, remote) : localState;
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
