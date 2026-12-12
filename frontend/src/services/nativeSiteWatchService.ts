import { parseSiteWatchUrl, SITE_WATCH_MAX_POSITION } from "../utils/watchTogether";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const TOKEN = /^[a-f0-9]{32}$/;
export type NativeSiteWatchStatus = "opening" | "ready" | "unsupported" | "closed" | "error";
export interface SitePlayback { playing: boolean; position: number; rate: number }
export interface NativeSiteWatchState extends SitePlayback { session: string; sequence: number; initial?: boolean }
export interface NativeSiteWatchStatusEvent { session: string; status: NativeSiteWatchStatus; message: string }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const validPlayback = (value: Record<string, unknown>) => typeof value.playing === "boolean" &&
  typeof value.position === "number" && Number.isFinite(value.position) && value.position >= 0 && value.position <= SITE_WATCH_MAX_POSITION &&
  typeof value.rate === "number" && Number.isFinite(value.rate) && value.rate >= 0.25 && value.rate <= 2;

export function supportsNativeSiteWatch(userAgent: string): boolean {
  const version = userAgent.match(/\bADSEAndroid\/(\d+)\.(\d+)(?:\b|\.)/i);
  return !!version && (Number(version[1]) > 2 || Number(version[1]) === 2 && Number(version[2]) >= 7);
}

export function parseNativeSiteWatchState(value: unknown): NativeSiteWatchState | null {
  if (!object(value) || typeof value.session !== "string" || !UUID.test(value.session) || !validPlayback(value) ||
    typeof value.sequence !== "number" || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    value.initial !== undefined && typeof value.initial !== "boolean") return null;
  return { session: value.session, sequence: value.sequence, playing: value.playing as boolean, position: value.position as number, rate: value.rate as number,
    ...(typeof value.initial === "boolean" ? { initial: value.initial } : {}) };
}

export function parseNativeSiteWatchStatus(value: unknown): NativeSiteWatchStatusEvent | null {
  if (!object(value) || typeof value.session !== "string" || !UUID.test(value.session) ||
    !["opening", "ready", "unsupported", "closed", "error"].includes(String(value.status)) ||
    typeof value.message !== "string" || value.message.length > 320) return null;
  return { session: value.session, status: value.status as NativeSiteWatchStatus, message: value.message };
}

interface SiteWatchDependencies {
  events: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  documentEvents: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  visible(): boolean;
  token(): string;
  supported(): boolean;
  newSession(): string;
  send(uri: string): void;
  now(): number;
  setTimer?(callback: () => void, milliseconds: number): unknown;
  clearTimer?(timer: unknown): void;
}
interface SiteWatchOptions {
  url: string;
  isCurrent(): boolean;
  onStatus(status: NativeSiteWatchStatus, message: string): void;
  onState(state: SitePlayback): void;
  /** A local Play may arrive in the first baseline after a ready-triggered follow command. */
  onLocalStart?(state: SitePlayback): void;
  onClosed(state: SitePlayback): void;
}
function browserDependencies(): SiteWatchDependencies {
  return {
    events: window, documentEvents: document,
    visible: () => document.visibilityState === "visible",
    token: () => document.documentElement.dataset.introToken ?? "",
    supported: () => supportsNativeSiteWatch(navigator.userAgent),
    newSession: () => crypto.randomUUID(),
    send: uri => { window.location.href = uri; }, now: () => Date.now(),
  };
}

/** Each explicit open gets a local UUID, separate from the private room's shared session. */
export function createNativeSiteWatchController(options: SiteWatchOptions, dependencies?: SiteWatchDependencies) {
  const environment = dependencies ?? browserDependencies();
  const setTimer = environment.setTimer ?? ((callback: () => void, milliseconds: number) => setTimeout(callback, milliseconds));
  const clearTimer = environment.clearTimer ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const url = parseSiteWatchUrl(options.url);
  let alive = true;
  let session: string | null = null;
  let nonce = "";
  let ready = false;
  let locallyStarted = false;
  let applied = false;
  let sequence = 0;
  let acknowledgement: unknown = null;
  const clearAcknowledgement = () => {
    if (acknowledgement !== null) clearTimer(acknowledgement);
    acknowledgement = null;
  };
  let playback: SitePlayback & { at: number } = { playing: false, position: 0, rate: 1, at: environment.now() };
  const current = () => alive && options.isCurrent();
  const validPage = () => current() && environment.visible() && nonce === environment.token() && TOKEN.test(nonce);
  const position = () => Math.min(SITE_WATCH_MAX_POSITION, playback.position + (playback.playing ? Math.max(0, environment.now() - playback.at) / 1000 * playback.rate : 0));
  const sample = (): SitePlayback => ({ playing: playback.playing, position: position(), rate: playback.rate });
  const request = (action: "close" | "status" | "apply", fields = "") => {
    if (!session || !validPage()) return false;
    try { environment.send(`adse://site-watch?action=${action}&session=${session}${fields}&token=${nonce}`); return true; }
    catch { return false; }
  };
  const ended = (notify: boolean, message = "Film penceresi kapandı.", status: "closed" | "error" = "closed") => {
    clearAcknowledgement();
    const previous = sample();
    session = null; ready = false; locallyStarted = false; applied = false; sequence = 0;
    playback = { ...previous, playing: false, at: environment.now() };
    if (notify && current()) { options.onStatus(status, message); options.onClosed({ ...previous, playing: false }); }
  };
  const close = (notify = true) => {
    if (!session) return;
    // Cleanup may run after a scope render changed; closing the old view is still safe.
    if (environment.visible() && nonce === environment.token() && TOKEN.test(nonce)) {
      try { environment.send(`adse://site-watch?action=close&session=${session}&token=${nonce}`); } catch { /* Native also closes on page/background changes. */ }
    }
    ended(notify);
  };
  const onState: EventListener = event => {
    const state = parseNativeSiteWatchState((event as CustomEvent).detail);
    if (!validPage() || !ready || !state || state.session !== session || state.sequence <= sequence) return;
    sequence = state.sequence;
    const firstLocalPlay = state.playing && !locallyStarted;
    if (state.playing) locallyStarted = true;
    if (state.initial && applied) {
      if (firstLocalPlay) options.onLocalStart?.({ playing: state.playing, position: state.position, rate: state.rate });
      return;
    }
    playback = { playing: state.playing, position: state.position, rate: state.rate, at: environment.now() };
    if (!state.initial) options.onState(sample());
    else if (firstLocalPlay) options.onLocalStart?.(sample());
  };
  const onStatus: EventListener = event => {
    const state = parseNativeSiteWatchStatus((event as CustomEvent).detail);
    if (!validPage() || !state || state.session !== session) return;
    clearAcknowledgement();
    if (state.status === "closed" || state.status === "error") { ended(true, state.message, state.status); return; }
    ready = state.status === "ready";
    if (state.status === "opening") { locallyStarted = false; applied = false; playback = { ...sample(), playing: false, at: environment.now() }; }
    options.onStatus(state.status, state.message);
  };
  const hidden = () => { if (!environment.visible()) close(); };
  const background = () => close();
  environment.events.addEventListener("adse-site-watch-state", onState);
  environment.events.addEventListener("adse-site-watch-status", onStatus);
  environment.events.addEventListener("adse-app-hidden", background);
  environment.events.addEventListener("pagehide", background);
  environment.documentEvents.addEventListener("visibilitychange", hidden);
  return {
    /** Call synchronously inside the actual tap; no effect or remote event opens a website. */
    open(): boolean {
      if (!current() || !url || !environment.supported() || !environment.visible() || !TOKEN.test(environment.token())) return false;
      if (session) return true;
      let fresh: string;
      try { fresh = environment.newSession(); }
      catch { options.onStatus("error", "Film penceresi bu telefonda başlatılamadı. ADSE’yi güncelleyip yeniden dene."); return false; }
      if (!UUID.test(fresh)) return false;
      session = fresh; nonce = environment.token(); ready = false; locallyStarted = false; applied = false; sequence = 0;
      playback = { playing: false, position: 0, rate: 1, at: environment.now() };
      options.onStatus("opening", "Film penceresi açılıyor…");
      try {
        acknowledgement = setTimer(() => {
          if (session !== fresh || !current()) return;
          request("close");
          ended(true, "Film penceresi açılmadı. Yeniden deneyebilirsin.", "error");
        }, 15000);
        environment.send(`adse://site-watch?action=open&session=${session}&url=${encodeURIComponent(url)}&token=${nonce}`);
        return true;
      } catch { ended(false); options.onStatus("error", "Film penceresi açılamadı. Yeniden dene."); return false; }
    },
    apply(next: SitePlayback): boolean {
      if (!ready || !validPlayback(next as unknown as Record<string, unknown>)) return false;
      // Remote commands can seek/pause, but the site's first Play belongs to this phone's user.
      const playing = next.playing && locallyStarted;
      if (!request("apply", `&playing=${playing ? 1 : 0}&position=${next.position.toFixed(3)}&rate=${next.rate.toFixed(6)}`)) return false;
      applied = true;
      playback = { ...next, playing, at: environment.now() };
      return true;
    },
    close, status: () => request("status"),
    getCurrentTime: position,
    isPlaying: () => playback.playing,
    getRate: () => playback.rate,
    isReady: () => ready && validPage(),
    hasStarted: () => locallyStarted,
    dispose() {
      close(false); clearAcknowledgement(); alive = false;
      environment.events.removeEventListener("adse-site-watch-state", onState);
      environment.events.removeEventListener("adse-site-watch-status", onStatus);
      environment.events.removeEventListener("adse-app-hidden", background);
      environment.events.removeEventListener("pagehide", background);
      environment.documentEvents.removeEventListener("visibilitychange", hidden);
    },
  };
}

export type NativeSiteWatchController = ReturnType<typeof createNativeSiteWatchController>;
