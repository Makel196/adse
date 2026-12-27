import type { CoupleAppState, PartnerId } from "@shared/types";

const STATE_KEY = "adse_state_v1";
const PARTNER_KEY = "adse_partner_v1";
const SYNC_CONFIG_KEY = "adse_sync_config_v1";

export type SyncMode = "local" | "github" | "supabase";

export interface SyncConfig {
  mode: SyncMode;
  githubToken: string;
  githubGistId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseRoomCode: string;
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  mode: "local",
  githubToken: "",
  githubGistId: "",
  supabaseUrl: "",
  supabaseAnonKey: "",
  supabaseRoomCode: "",
};

export function loadStoredState(): CoupleAppState | null {
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CoupleAppState;
  } catch {
    return null;
  }
}

export function saveStoredState(state: CoupleAppState): void {
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Depolama kotası veya gizli mod kısıtında sessizce devam et
  }
}

export function loadStoredPartner(): PartnerId | null {
  try {
    const val = window.localStorage.getItem(PARTNER_KEY);
    return val === "adil" || val === "sevgi" ? val : null;
  } catch {
    return null;
  }
}

export function saveStoredPartner(partner: PartnerId): void {
  try {
    window.localStorage.setItem(PARTNER_KEY, partner);
  } catch {
    // Sessizce devam et
  }
}

const DEVICE_PREFERENCES = ["adse_theme_mode_v1", "adse_sound_settings_v1", "adse_cloud_config_v1", "adse_terms_v1"];
/** After account deletion this device keeps its look and sound, but nothing the person wrote. */
export function clearDeviceRecords(): void {
  for (const area of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[area];
      for (const key of Object.keys(storage))
        if (key.startsWith("adse") && !DEVICE_PREFERENCES.includes(key)) storage.removeItem(key);
    } catch { /* Storage may be blocked; then nothing was kept in it either. */ }
  }
}

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = window.localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return DEFAULT_SYNC_CONFIG;
    return { ...DEFAULT_SYNC_CONFIG, ...(JSON.parse(raw) as Partial<SyncConfig>) };
  } catch {
    return DEFAULT_SYNC_CONFIG;
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    window.localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Sessizce devam et
  }
}
