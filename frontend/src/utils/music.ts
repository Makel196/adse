export const MUSIC_MARKER = "[müzik:v1]\n";
export const MAX_MUSIC_TITLE_LENGTH = 120;
export const MAX_MUSIC_ARTIST_LENGTH = 100;
export const MAX_MUSIC_URL_LENGTH = 2048;
export const MAX_MUSIC_NOTE_LENGTH = 1200;

export interface MusicContent {
  title: string;
  artist: string;
  url: string;
  note: string;
}

function singleLine(value: unknown, label: string, limit: number): string {
  if (typeof value !== "string" || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error(`${label} tek satır metin olmalı.`);
  }
  const normalized = value.trim();
  if (normalized.length > limit) throw new Error(`${label} en fazla ${limit} karakter olabilir.`);
  return normalized;
}

function musicUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("Müzik bağlantısı metin olmalı.");
  if (!value) return "";
  if (value.length > MAX_MUSIC_URL_LENGTH) {
    throw new Error(`Müzik bağlantısı en fazla ${MAX_MUSIC_URL_LENGTH} karakter olabilir.`);
  }
  if (/[\s\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error("Müzik bağlantısı boşluk veya kontrol karakteri içeremez.");
  }
  try {
    const address = /^www\./i.test(value) ? `https://${value}` : value;
    const parsed = new URL(address);
    if (!/^https:\/\//i.test(address) || parsed.protocol !== "https:" || !parsed.hostname ||
      parsed.username || parsed.password || /^https:\/\/[^/?#]*@/i.test(address)) {
      throw new Error();
    }
    if (parsed.href.length > MAX_MUSIC_URL_LENGTH) throw new Error();
    return parsed.href;
  } catch {
    throw new Error("Geçerli bir HTTPS müzik bağlantısı gir; kullanıcı adı veya şifre içermesin.");
  }
}

function normalizeMusic(input: MusicContent): MusicContent {
  if (!input || typeof input !== "object") throw new Error("Müzik bilgilerini kontrol et.");
  const title = singleLine(input.title, "Şarkı adı", MAX_MUSIC_TITLE_LENGTH);
  if (!title) throw new Error("Önce şarkının adını yaz.");
  const artist = singleLine(input.artist, "Sanatçı adı", MAX_MUSIC_ARTIST_LENGTH);
  const url = musicUrl(input.url);
  if (typeof input.note !== "string") throw new Error("Notunuz metin olmalı.");
  const note = input.note.replace(/\r\n?/g, "\n").trim();
  if (note.length > MAX_MUSIC_NOTE_LENGTH) {
    throw new Error(`Notunuz en fazla ${MAX_MUSIC_NOTE_LENGTH} karakter olabilir.`);
  }
  return { title, artist, url, note };
}

/** Readable note text keeps music usable by partners running an older app. */
export function serializeMusic(input: MusicContent): string {
  const music = normalizeMusic(input);
  return `${MUSIC_MARKER}Şarkı: ${music.title}\nSanatçı: ${music.artist}\nBağlantı: ${music.url}\nNotumuz:\n${music.note}`;
}

export function parseMusic(text: unknown): MusicContent | null {
  if (typeof text !== "string") return null;
  const normalized = text.replace(/\r\n?/g, "\n");
  if (!normalized.startsWith(MUSIC_MARKER)) return null;
  const lines = normalized.slice(MUSIC_MARKER.length).split("\n");
  const prefixes = ["Şarkı: ", "Sanatçı: ", "Bağlantı: "];
  if (lines.length < 4 || lines[3] !== "Notumuz:" ||
    prefixes.some((prefix, index) => !lines[index].startsWith(prefix))) return null;
  try {
    return normalizeMusic({
      title: lines[0].slice(prefixes[0].length),
      artist: lines[1].slice(prefixes[1].length),
      url: lines[2].slice(prefixes[2].length),
      note: lines.slice(4).join("\n"),
    });
  } catch {
    return null;
  }
}

/** Invalid or future music records remain readable in the ordinary notes list. */
export function isMusicText(text: unknown): boolean {
  return parseMusic(text) !== null;
}
