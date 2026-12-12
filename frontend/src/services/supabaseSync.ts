import type { CoupleAppState } from "@shared/types";

function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export async function pullFromSupabase(
  url: string,
  anonKey: string,
  roomCode: string,
): Promise<CoupleAppState | null> {
  const base = cleanBaseUrl(url);
  const endpoint = `${base}/rest/v1/couple_rooms?room_code=eq.${encodeURIComponent(roomCode.trim())}&select=payload`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      apikey: anonKey.trim(),
      Authorization: `Bearer ${anonKey.trim()}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Supabase okuma hatası (${response.status})`);
  }

  const rows = (await response.json()) as { payload?: CoupleAppState }[];
  return rows[0]?.payload ?? null;
}

export async function pushToSupabase(
  url: string,
  anonKey: string,
  roomCode: string,
  state: CoupleAppState,
): Promise<void> {
  const base = cleanBaseUrl(url);
  const endpoint = `${base}/rest/v1/couple_rooms`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: anonKey.trim(),
      Authorization: `Bearer ${anonKey.trim()}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify({
      room_code: roomCode.trim(),
      payload: state,
      updated_at: new Date().toISOString(),
    }),
  });

  if (!response.ok) {
    throw new Error(`Supabase yazma hatası (${response.status})`);
  }
}
