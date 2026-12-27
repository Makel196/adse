import type { PartnerId } from "@shared/types";

export interface WatchSource {
  kind: "youtube" | "video" | "site";
  url: string;
  videoId?: string;
}
export interface WatchSnapshot {
  sessionId: string;
  source: WatchSource;
  playing: boolean;
  position: number;
  rate: number;
  revision: number;
  controllerId: string;
  hostId: string;
  hostUserId: string;
  hostPartner: PartnerId;
  receivedAt: number;
  sequence: number;
}
export interface WatchPeer {
  instanceId: string;
  userId: string;
  partner: PartnerId;
  lastSeen: number;
}
export interface WatchEnvelope {
  version: 2;
  type: "watch-hello" | "watch-request" | "watch-leave" | "watch-state";
  from: string;
  serial: number;
  userId: string;
  partner: PartnerId;
  sessionId?: string;
  snapshot?: WatchSnapshot;
}
const idPattern = /^[a-zA-Z0-9_-]{8,80}$/;
const videoIdPattern = /^[a-zA-Z0-9_-]{11}$/;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const identifier = (value: unknown): value is string => typeof value === "string" && idPattern.test(value);
const counter = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const maxPosition = 7 * 24 * 60 * 60;
export const SITE_WATCH_MAX_POSITION = 24 * 60 * 60;
const siteSessionPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

const legacyFilm = /^https:\/\/(?:www\.)?hdfilmcehennemi\.nl\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const directMedia = /\.(?:mp4|m4v|webm|ogg|ogv|m3u8)$/i;
const youtubeHosts = ["youtube.com", "youtube-nocookie.com", "youtu.be", "googlevideo.com", "ytimg.com"];
const excludedHosts = ["localhost", "local", "internal", "lan", "home.arpa", "makel196.github.io", "challenges.cloudflare.com", "recaptcha.net", "hcaptcha.com"];
const isDomain = (host: string, domain: string) => host === domain || host.endsWith("." + domain);

export function isLegacyFilmUrl(input: string) {
  const slug = input.match(legacyFilm)?.[1];
  return !!slug && slug.length <= 198;
}

function publicVideoUrl(input: string): URL | null {
  if (!/^https:\/\/[^/?#:@\s\\]+(?:[/?#]|$)/i.test(input) || /[\u0000-\u001f\u007f\\]/.test(input)) return null;
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  const host = url.hostname;
  if (host.length > 253 || !host.includes(".") || /^[0-9.]+$/.test(host) ||
      !host.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      excludedHosts.some(domain => isDomain(host, domain))) return null;
  return url;
}

/** Native page and direct media adapters accept the same public sources as SiteWatchPolicy. */
export function parseSiteWatchUrl(input: string): string | null {
  if (typeof input !== "string" || input.length > 2048) return null;
  const text = input.trim();
  const url = publicVideoUrl(text);
  if (!url || url.href.length > 2048 || url.href.includes("#") || /%(?![a-f\d]{2})|[|{}^]/i.test(url.href)) return null;
  const host = url.hostname;
  if (isDomain(host, "hdfilmcehennemi.nl") || isDomain(host, "hdfilmcehennemi.mobi")) {
    const slug = text.match(legacyFilm)?.[1];
    return slug && slug.length <= 198 ? "https://www.hdfilmcehennemi.nl/" + slug + "/" : null;
  }
  if (isDomain(host, "invalid") || youtubeHosts.some(domain => isDomain(host, domain)) ||
      /(?:^|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be|hdfilmcehennemi\.nl)\./.test(host)) return null;
  return url.href;
}

export function watchMaxPosition(source: WatchSource): number {
  return source.kind === "site" ? SITE_WATCH_MAX_POSITION : maxPosition;
}

export function parseWatchSource(input: string): WatchSource {
  if (typeof input !== "string" || input.length > 4096) throw new Error("Geçerli bir video bağlantısı yapıştır.");
  const text = input.trim().replace(/^www\./i, "https://www.");
  const url = publicVideoUrl(text);
  if (!url || url.href.length > 4096) throw new Error("Herkese açık, https:// ile başlayan bir video bağlantısı yapıştır.");
  const host = url.hostname;
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be", "www.youtu.be"].includes(host)) {
    const videoId = isDomain(host, "youtu.be") ? url.pathname.match(/^\/([a-zA-Z0-9_-]{11})\/?$/)?.[1]
      : url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})\/?$/)?.[1];
    if (!videoId || !videoIdPattern.test(videoId)) throw new Error("YouTube video bağlantısını tam olarak yapıştır.");
    return { kind: "youtube", videoId, url: "https://www.youtube.com/watch?v=" + videoId };
  }
  if (youtubeHosts.some(domain => isDomain(host, domain))) throw new Error("YouTube’un paylaş menüsündeki video bağlantısını kullan.");
  if (directMedia.test(url.pathname) && !isDomain(host, "hdfilmcehennemi.nl") && !isDomain(host, "hdfilmcehennemi.mobi"))
    return { kind: "video", url: url.href };
  const siteUrl = parseSiteWatchUrl(text);
  if (!siteUrl) throw new Error("Video sayfasının tam HTTPS bağlantısını kullan. Sayfa içi işaretleri (#) kaldır.");
  return { kind: "site", url: siteUrl };
}

/** The Google Play edition shares YouTube and direct video links only; ADSE's own player opens the latter. */
export function parseShareableSource(input: string, playEdition: boolean): WatchSource {
  const source = parseWatchSource(input);
  if (playEdition && source.kind === "site")
    throw new Error("Bu bir web sayfası. YouTube bağlantısı ya da .mp4, .webm veya .m3u8 ile biten video bağlantısı ekle; ADSE oynatıcısında birlikte izleyin.");
  return source;
}

/** Extrapolate only from this device's receipt time, never another phone's clock. */
export function watchPosition(snapshot: WatchSnapshot, now = Date.now()): number {
  const elapsed = snapshot.playing ? Math.max(0, now - snapshot.receivedAt) / 1000 * snapshot.rate : 0;
  return Math.min(watchMaxPosition(snapshot.source), Math.max(0, snapshot.position + elapsed));
}

export function parseWatchEnvelope(value: unknown, receivedAt = Date.now()): WatchEnvelope | null {
  if (!object(value) || value.version !== 2 || !identifier(value.from) || !counter(value.serial) || !identifier(value.userId) ||
      (value.partner !== "adil" && value.partner !== "sevgi") ||
      !["watch-hello", "watch-request", "watch-leave", "watch-state"].includes(String(value.type))) return null;
  const envelope: WatchEnvelope = { version: 2, type: value.type as WatchEnvelope["type"], from: value.from, serial: value.serial, userId: value.userId, partner: value.partner };
  if (value.type === "watch-leave") {
    if (value.sessionId !== undefined && !identifier(value.sessionId)) return null;
    if (identifier(value.sessionId)) envelope.sessionId = value.sessionId;
  }
  if (value.type !== "watch-state") return envelope;
  const state = value.snapshot;
  if (!object(state) || !identifier(state.sessionId) || !identifier(state.controllerId) || !identifier(state.hostId) || !identifier(state.hostUserId) ||
      state.hostId !== value.from || state.controllerId !== state.hostId || state.hostUserId !== value.userId || state.hostPartner !== value.partner || !counter(state.revision) || !counter(state.sequence) ||
      typeof state.playing !== "boolean" || typeof state.position !== "number" || !Number.isFinite(state.position) || state.position < 0 || state.position > maxPosition ||
      typeof state.rate !== "number" || !Number.isFinite(state.rate) || state.rate < 0.25 || state.rate > 2 || !object(state.source) || typeof state.source.url !== "string") return null;
  let source: WatchSource;
  try { source = parseWatchSource(state.source.url); }
  catch { return null; }
  if (source.kind !== state.source.kind || (source.kind === "youtube" && source.videoId !== state.source.videoId)) return null;
  if (source.kind === "site" && (!siteSessionPattern.test(state.sessionId) || state.position > SITE_WATCH_MAX_POSITION)) return null;
  envelope.snapshot = { sessionId: state.sessionId, source, playing: state.playing, position: state.position, rate: state.rate, revision: state.revision, controllerId: state.controllerId, hostId: state.hostId, hostUserId: state.hostUserId, hostPartner: value.partner, sequence: state.sequence, receivedAt };
  return envelope;
}

/** Only the owner of this session may advance it; viewers never become controllers. */
export function isWatchHost(snapshot: WatchSnapshot | null, instanceId: string, userId?: string | null): boolean {
  return !!snapshot && snapshot.hostId === instanceId && (!userId || snapshot.hostUserId === userId);
}

interface WatchAcceptance {
  hostGone?: boolean;
  competingClaim?: boolean;
  retiredSessions?: ReadonlySet<string>;
}
/** Separate an initial simultaneous claim from control of an already established session. */
export function shouldAcceptWatchSnapshot(current: WatchSnapshot | null, incoming: WatchSnapshot, options: WatchAcceptance = {}): boolean {
  if (options.retiredSessions?.has(incoming.sessionId)) return false;
  if (!current) return true;
  const sameHost = incoming.hostId === current.hostId && incoming.hostUserId === current.hostUserId && incoming.hostPartner === current.hostPartner;
  if (incoming.sessionId === current.sessionId) {
    if (!sameHost || incoming.source.url !== current.source.url || incoming.source.kind !== current.source.kind) return false;
    if (incoming.revision !== current.revision) return incoming.revision > current.revision;
    return incoming.sequence > current.sequence;
  }
  if (!sameHost) {
    if (options.hostGone) return true;
    // The short initial election window converges on both peers without wall-clock ordering.
    return !!options.competingClaim && incoming.hostId > current.hostId;
  }
  return incoming.revision > current.revision;
}
