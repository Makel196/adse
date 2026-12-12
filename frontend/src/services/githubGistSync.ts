import type { CoupleAppState } from "@shared/types";
import type { SyncConfig } from "./storageService";

const GIST_FILENAME = "adse-couple-data.json";
const GITHUB_API = "https://api.github.com/gists";

function githubHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token.trim()}`,
    "Content-Type": "application/json",
  };
}

export async function createSharedGist(
  token: string,
  initialState: CoupleAppState,
): Promise<string> {
  const response = await fetch(GITHUB_API, {
    method: "POST",
    headers: githubHeaders(token),
    body: JSON.stringify({
      description: "ADSE — Adil & Sevgi Ortak Veri Odasi",
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(initialState, null, 2),
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub Gist oluşturulamadı (${response.status})`);
  }

  const data = (await response.json()) as { id?: string };
  if (!data.id) {
    throw new Error("GitHub Gist kimliği alınamadı");
  }
  return data.id;
}

export async function pullFromGist(
  token: string,
  gistId: string,
): Promise<CoupleAppState | null> {
  const response = await fetch(`${GITHUB_API}/${gistId.trim()}`, {
    method: "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.trim()}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Gist verisi okunamadı (${response.status})`);
  }

  const data = (await response.json()) as {
    files?: Record<string, { content?: string }>;
  };
  const file = data.files?.[GIST_FILENAME];
  if (!file?.content) return null;
  return JSON.parse(file.content) as CoupleAppState;
}

export async function pushToGist(
  token: string,
  gistId: string,
  state: CoupleAppState,
): Promise<void> {
  const response = await fetch(`${GITHUB_API}/${gistId.trim()}`, {
    method: "PATCH",
    headers: githubHeaders(token),
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(state),
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gist güncellenemedi (${response.status})`);
  }
}

export function encodeInvitePayload(config: SyncConfig): string {
  const payload =
    config.mode === "github"
      ? {
          mode: "github",
          githubToken: config.githubToken,
          githubGistId: config.githubGistId,
        }
      : config.mode === "supabase"
        ? {
            mode: "supabase",
            supabaseUrl: config.supabaseUrl,
            supabaseAnonKey: config.supabaseAnonKey,
            supabaseRoomCode: config.supabaseRoomCode,
          }
        : null;

  if (!payload) return "";
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export function decodeInvitePayload(rawHash: string): Partial<SyncConfig> | null {
  try {
    const clean = rawHash.replace(/^#/, "");
    const params = new URLSearchParams(clean);
    const encoded = params.get("sync");
    if (!encoded) return null;
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SyncConfig>;
    if (parsed.mode === "github" || parsed.mode === "supabase") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
