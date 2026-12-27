import { isPlayEdition, nativeAtLeast } from "./nativePlayerRuntime";
import { parseSiteWatchUrl, SITE_WATCH_MAX_POSITION } from "../utils/watchTogether";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const TOKEN = /^[a-f0-9]{32}$/;
export type NativeSiteWatchStatus = "opening" | "ready" | "unsupported" | "closed" | "error";
export type NativeSitePresentation = "page" | "player" | "fullscreen";
export type NativeSiteCastStatus = "opening" | "connected" | "error" | "disconnected";
export interface NativeSiteCastStatusEvent { session: string; status: NativeSiteCastStatus; message: string }
export interface SitePlayback { playing: boolean; position: number; rate: number }
interface SiteLocalMedia { duration?: number; volume?: number }
export interface NativeSiteWatchState extends SitePlayback, SiteLocalMedia { session: string; sequence: number; initial?: boolean; observed?: true }
export interface NativeSiteWatchStatusEvent extends SiteLocalMedia { session: string; status: NativeSiteWatchStatus; message: string; presentation?: NativeSitePresentation }
export interface NativeSiteLayout {
  x: number; y: number; width: number; height: number;
  clipX: number; clipY: number; clipWidth: number; clipHeight: number;
  viewportWidth: number; viewportHeight: number; visible: boolean; canControl: boolean;
}
export interface SiteRect { x: number; y: number; width: number; height: number }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const validPlayback = (value: Record<string, unknown>) => typeof value.playing === "boolean" &&
  typeof value.position === "number" && Number.isFinite(value.position) && value.position >= 0 && value.position <= SITE_WATCH_MAX_POSITION &&
  typeof value.rate === "number" && Number.isFinite(value.rate) && value.rate >= 0.25 && value.rate <= 2;

const siteHost = (userAgent: string, minor: number) => !isPlayEdition(userAgent) && nativeAtLeast(userAgent, minor);
export const supportsNativeSiteWatch = (userAgent: string) => siteHost(userAgent, 7);
export const supportsInlineNativeSiteWatch = (userAgent: string) => siteHost(userAgent, 9);
export const supportsNativeSiteCast = (userAgent: string) => siteHost(userAgent, 12);
export const supportsPublicVideoPages = (userAgent: string) => siteHost(userAgent, 13);

function validLocalMedia(value: Record<string, unknown>): boolean {
  return (value.duration === undefined || typeof value.duration === "number" && Number.isFinite(value.duration) && value.duration >= 0 && value.duration <= SITE_WATCH_MAX_POSITION) &&
    (value.volume === undefined || typeof value.volume === "number" && Number.isFinite(value.volume) && value.volume >= 0 && value.volume <= 1);
}
const localMedia = (value: SiteLocalMedia): SiteLocalMedia => ({
  ...(value.duration === undefined ? {} : { duration: value.duration }), ...(value.volume === undefined ? {} : { volume: value.volume }),
});

export function validNativeSiteLayout(value: unknown): value is NativeSiteLayout {
  if (!object(value) || Object.keys(value).length !== 12 || typeof value.visible !== "boolean" || typeof value.canControl !== "boolean") return false;
  const coordinates = ["x", "y", "width", "height", "clipX", "clipY", "clipWidth", "clipHeight", "viewportWidth", "viewportHeight"] as const;
  if (coordinates.some(key => typeof value[key] !== "number" || !Number.isFinite(value[key]) || (value[key] as number) < (["x", "y"].includes(key) ? -8192 : 0) || (value[key] as number) > 8192)) return false;
  const layout = value as unknown as NativeSiteLayout;
  if (layout.viewportWidth < 1 || layout.viewportHeight < 1) return false;
  if (!layout.visible) return [layout.x, layout.y, layout.width, layout.height, layout.clipX, layout.clipY, layout.clipWidth, layout.clipHeight].every(number => number === 0);
  return layout.width > 0 && layout.height > 0 && layout.clipWidth > 0 && layout.clipHeight > 0 &&
    layout.clipX >= Math.max(0, layout.x) - 0.1 && layout.clipY >= Math.max(0, layout.y) - 0.1 &&
    layout.clipX + layout.clipWidth <= Math.min(layout.viewportWidth, layout.x + layout.width) + 0.1 &&
    layout.clipY + layout.clipHeight <= Math.min(layout.viewportHeight, layout.y + layout.height) + 0.1;
}

/** Intersect the slot with the visual viewport and every scrolling/clipping ancestor. */
export function clipNativeSiteSlot(rect: SiteRect, viewport: SiteRect, clips: SiteRect[], canControl: boolean, visible = true): NativeSiteLayout {
  const rounded = (value: number) => Math.round(value * 100) / 100;
  const width = Math.max(1, Math.min(8192, Number.isFinite(viewport.width) ? viewport.width : 1));
  const height = Math.max(1, Math.min(8192, Number.isFinite(viewport.height) ? viewport.height : 1));
  const hidden: NativeSiteLayout = { x: 0, y: 0, width: 0, height: 0, clipX: 0, clipY: 0, clipWidth: 0, clipHeight: 0, viewportWidth: rounded(width), viewportHeight: rounded(height), visible: false, canControl };
  if (!visible || [rect, viewport, ...clips].some(box => [box.x, box.y, box.width, box.height].some(value => !Number.isFinite(value)) || box.width <= 0 || box.height <= 0)) return hidden;
  let left = Math.max(rect.x, viewport.x), top = Math.max(rect.y, viewport.y);
  let right = Math.min(rect.x + rect.width, viewport.x + viewport.width), bottom = Math.min(rect.y + rect.height, viewport.y + viewport.height);
  for (const clip of clips) { left = Math.max(left, clip.x); top = Math.max(top, clip.y); right = Math.min(right, clip.x + clip.width); bottom = Math.min(bottom, clip.y + clip.height); }
  if (right - left < 1 || bottom - top < 1) return hidden;
  const result: NativeSiteLayout = {
    x: rounded(rect.x - viewport.x), y: rounded(rect.y - viewport.y), width: rounded(rect.width), height: rounded(rect.height),
    clipX: rounded(left - viewport.x), clipY: rounded(top - viewport.y), clipWidth: rounded(right - left), clipHeight: rounded(bottom - top),
    viewportWidth: rounded(width), viewportHeight: rounded(height), visible: true, canControl,
  };
  return validNativeSiteLayout(result) ? result : hidden;
}

/** Native video is a sibling view, so DOM scrolling and modal occlusion must be mirrored. */
export function observeNativeSiteSlot(slot: HTMLElement, send: (layout: NativeSiteLayout) => void, canControl: () => boolean) {
  const doc = slot.ownerDocument;
  const view = doc.defaultView;
  if (!view) return { refresh() {}, dispose() {} };
  let disposed = false, frame: number | null = null;
  let last: NativeSiteLayout | null = null;
  const measure = () => {
    if (disposed) return;
    const visual = view.visualViewport;
    const viewport = { x: visual?.offsetLeft ?? 0, y: visual?.offsetTop ?? 0, width: visual?.width ?? view.innerWidth, height: visual?.height ?? view.innerHeight };
    const clips: SiteRect[] = [];
    let visible = slot.isConnected && doc.visibilityState === "visible" && slot.getClientRects().length > 0 && (!visual || Math.abs(visual.scale - 1) < 0.01);
    for (let element: HTMLElement | null = slot; element; element = element.parentElement) {
      const style = view.getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0 || element.hasAttribute("inert")) visible = false;
      if (element === slot) continue;
      const horizontal = /^(?:auto|scroll|hidden|clip)$/.test(style.overflowX);
      const vertical = /^(?:auto|scroll|hidden|clip)$/.test(style.overflowY);
      if (!horizontal && !vertical) continue;
      const box = element.getBoundingClientRect();
      clips.push({ x: horizontal ? box.x + element.clientLeft : viewport.x, y: vertical ? box.y + element.clientTop : viewport.y,
        width: horizontal ? element.clientWidth : viewport.width, height: vertical ? element.clientHeight : viewport.height });
    }
    let layout = clipNativeSiteSlot(slot.getBoundingClientRect(), viewport, clips, canControl(), visible);
    if (layout.visible && typeof doc.elementFromPoint === "function") {
      const hit = doc.elementFromPoint(viewport.x + layout.clipX + layout.clipWidth / 2, viewport.y + layout.clipY + layout.clipHeight / 2);
      // Another dialog's backdrop must never be covered by the native sibling view.
      if (hit && hit !== slot && !slot.contains(hit)) layout = clipNativeSiteSlot(slot.getBoundingClientRect(), viewport, clips, canControl(), false);
    }
    last = layout;
    send(layout);
  };
  const refresh = () => {
    if (disposed || frame !== null) return;
    frame = view.requestAnimationFrame(() => { frame = null; measure(); });
  };
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refresh);
  for (let element: HTMLElement | null = slot; element; element = element.parentElement) resize?.observe(element);
  const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(refresh);
  mutations?.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "aria-hidden", "inert"] });
  doc.addEventListener("scroll", refresh, true);
  doc.addEventListener("visibilitychange", refresh);
  view.addEventListener("resize", refresh);
  visualListener(true);
  function visualListener(add: boolean) {
    const method = add ? "addEventListener" : "removeEventListener";
    view!.visualViewport?.[method]("resize", refresh);
    view!.visualViewport?.[method]("scroll", refresh);
  }
  refresh();
  return {
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame !== null) view.cancelAnimationFrame(frame);
      frame = null;
      resize?.disconnect(); mutations?.disconnect();
      doc.removeEventListener("scroll", refresh, true); doc.removeEventListener("visibilitychange", refresh); view.removeEventListener("resize", refresh); visualListener(false);
      if (last) send({ ...last, x: 0, y: 0, width: 0, height: 0, clipX: 0, clipY: 0, clipWidth: 0, clipHeight: 0, visible: false });
    },
  };
}

export function parseNativeSiteWatchState(value: unknown): NativeSiteWatchState | null {
  if (!object(value) || typeof value.session !== "string" || !UUID.test(value.session) || !validPlayback(value) ||
    typeof value.sequence !== "number" || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    value.initial !== undefined && typeof value.initial !== "boolean" ||
    value.observed !== undefined && (value.observed !== true || Object.hasOwn(value, "initial")) || !validLocalMedia(value)) return null;
  return { session: value.session, sequence: value.sequence, playing: value.playing as boolean, position: value.position as number, rate: value.rate as number,
    ...(typeof value.initial === "boolean" ? { initial: value.initial } : {}), ...(value.observed === true ? { observed: true as const } : {}), ...localMedia(value as unknown as SiteLocalMedia) };
}

export function parseNativeSiteWatchStatus(value: unknown): NativeSiteWatchStatusEvent | null {
  if (!object(value) || typeof value.session !== "string" || !UUID.test(value.session) ||
    !["opening", "ready", "unsupported", "closed", "error"].includes(String(value.status)) ||
    typeof value.message !== "string" || value.message.length > 320 || !validLocalMedia(value) ||
    value.presentation !== undefined && !["page", "player", "fullscreen"].includes(String(value.presentation))) return null;
  return { session: value.session, status: value.status as NativeSiteWatchStatus, message: value.message,
    ...(value.presentation === undefined ? {} : { presentation: value.presentation as NativeSitePresentation }), ...localMedia(value as unknown as SiteLocalMedia) };
}

export function parseNativeSiteCastStatus(value: unknown): NativeSiteCastStatusEvent | null {
  if (!object(value) || Object.keys(value).length !== 3 || !Object.hasOwn(value, "session") || !Object.hasOwn(value, "status") || !Object.hasOwn(value, "message") ||
    typeof value.session !== "string" || !UUID.test(value.session) ||
    typeof value.status !== "string" || !["opening", "connected", "error", "disconnected"].includes(value.status) ||
    typeof value.message !== "string" || value.message.length > 320) return null;
  return { session: value.session, status: value.status as NativeSiteCastStatus, message: value.message };
}

interface SiteWatchDependencies {
  events: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  documentEvents: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  visible(): boolean;
  token(): string;
  supported(): boolean;
  inlineSupported?(): boolean;
  castSupported?(): boolean;
  postLayout?(message: Record<string, unknown>): boolean;
  newSession(): string;
  send(uri: string): void;
  now(): number;
  setTimer?(callback: () => void, milliseconds: number): unknown;
  clearTimer?(timer: unknown): void;
}
interface SiteWatchOptions {
  url: string;
  isCurrent(): boolean;
  canControl?(): boolean;
  onStatus(status: NativeSiteWatchStatus, message: string, presentation?: NativeSitePresentation | null): void;
  onState(state: SitePlayback): void;
  onSync?(): void;
  onDockRequest?(): void;
  onCastStatus?(status: NativeSiteCastStatus, message: string): void;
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
    inlineSupported: () => supportsInlineNativeSiteWatch(navigator.userAgent),
    castSupported: () => supportsNativeSiteCast(navigator.userAgent),
    postLayout: message => {
      const bridge = (window as Window & { adseSiteLayout?: { postMessage(message: string): void } }).adseSiteLayout;
      if (!bridge || typeof bridge.postMessage !== "function") return false;
      bridge.postMessage(JSON.stringify(message));
      return true;
    },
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
  let duration = 0, volume = 1;
  let presentation: NativeSitePresentation | null = null;
  let nativeAcknowledged = false;
  let lastLayout: NativeSiteLayout | null = null;
  let layoutKey = "";
  let acknowledgement: unknown = null;
  let castAcknowledgement: unknown = null;
  let castPhase: "opening" | "connected" | null = null;
  let castConnectedMessage = "";
  const clearCastAcknowledgement = () => {
    if (castAcknowledgement !== null) clearTimer(castAcknowledgement);
    castAcknowledgement = null;
  };
  const clearAcknowledgement = () => {
    if (acknowledgement !== null) clearTimer(acknowledgement);
    acknowledgement = null;
  };
  let playback: SitePlayback & { at: number } = { playing: false, position: 0, rate: 1, at: environment.now() };
  const current = () => alive && options.isCurrent();
  const validPage = () => current() && environment.visible() && nonce === environment.token() && TOKEN.test(nonce);
  const position = () => Math.min(SITE_WATCH_MAX_POSITION, playback.position + (playback.playing ? Math.max(0, environment.now() - playback.at) / 1000 * playback.rate : 0));
  const sample = (): SitePlayback => ({ playing: playback.playing, position: position(), rate: playback.rate });
  const flushLayout = (hide = false) => {
    if (!session || !nativeAcknowledged || !environment.inlineSupported?.() || !environment.postLayout || !lastLayout ||
        nonce !== environment.token() || !TOKEN.test(nonce) || !hide && !validPage()) return false;
    const geometry = hide ? { ...lastLayout, x: 0, y: 0, width: 0, height: 0, clipX: 0, clipY: 0, clipWidth: 0, clipHeight: 0, visible: false } : lastLayout;
    const message = { session, token: nonce, ...geometry };
    const key = JSON.stringify(message);
    if (key === layoutKey) return true;
    if (key.length > 2048) return false;
    try {
      if (!environment.postLayout(message)) return false;
      layoutKey = key;
      return true;
    } catch { return false; }
  };
  const updateMedia = (state: SiteLocalMedia) => {
    if (state.duration !== undefined) duration = state.duration;
    if (state.volume !== undefined) volume = state.volume;
  };
  const request = (action: "close" | "status" | "apply" | "volume" | "fullscreen" | "cast", fields = "") => {
    if (!session || !validPage()) return false;
    try { environment.send(`adse://site-watch?action=${action}&session=${session}${fields}&token=${nonce}`); return true; }
    catch { return false; }
  };
  const ended = (notify: boolean, message = "Film penceresi kapandı.", status: "closed" | "error" = "closed") => {
    clearAcknowledgement();
    clearCastAcknowledgement();
    castPhase = null;
    flushLayout(true);
    const previous = sample();
    session = null; ready = false; locallyStarted = false; applied = false; sequence = 0;
    duration = 0; volume = 1; presentation = null; nativeAcknowledged = false; layoutKey = "";
    playback = { ...previous, playing: false, at: environment.now() };
    if (notify && current()) { options.onStatus(status, message, null); options.onClosed({ ...previous, playing: false }); }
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
    if (state.observed && (!locallyStarted || castPhase !== "connected" || !environment.castSupported?.() || !environment.inlineSupported?.())) return;
    sequence = state.sequence;
    updateMedia(state);
    if (state.observed) {
      playback = { playing: state.playing, position: state.position, rate: state.rate, at: environment.now() };
      return;
    }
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
    nativeAcknowledged = true;
    updateMedia(state);
    if (state.status === "closed" || state.status === "error") { ended(true, state.message, state.status); return; }
    if (state.status === "opening" || state.presentation !== undefined && state.presentation !== presentation) layoutKey = "";
    if (state.presentation !== undefined) presentation = state.presentation;
    ready = state.status === "ready";
    if (!ready) { clearCastAcknowledgement(); castPhase = null; }
    if (state.status === "opening") { locallyStarted = false; applied = false; playback = { ...sample(), playing: false, at: environment.now() }; }
    options.onStatus(state.status, state.message, presentation);
    flushLayout();
  };
  const onControl: EventListener = event => {
    if (!validPage() || !ready || !locallyStarted || !environment.inlineSupported?.()) return;
    const value: unknown = (event as CustomEvent).detail;
    if (!object(value) || value.session !== session) return;
    if (value.action === "dock" && Object.keys(value).length === 2 && presentation === "page") {
      layoutKey = "";
      options.onDockRequest?.();
      return;
    }
    if (value.action === "sync" && Object.keys(value).length === 2) { options.onSync?.(); return; }
    if (options.canControl?.() === false) return;
    const previous = sample();
    if (value.action === "toggle" && Object.keys(value).length === 2) options.onState({ ...previous, playing: !previous.playing });
    else if (value.action === "seek" && Object.keys(value).length === 3 && typeof value.position === "number" &&
      Number.isFinite(value.position) && value.position >= 0 && value.position <= SITE_WATCH_MAX_POSITION) options.onState({ ...previous, position: value.position });
    else if (value.action === "rate" && Object.keys(value).length === 3 && typeof value.rate === "number" &&
      [0.75, 1, 1.25, 1.5, 2].includes(value.rate)) options.onState({ ...previous, rate: value.rate });
  };
  const onCast: EventListener = event => {
    const state = parseNativeSiteCastStatus((event as CustomEvent).detail);
    if (!validPage() || !ready || !environment.castSupported?.() || !environment.inlineSupported?.() || !locallyStarted || !state || state.session !== session) return;
    if (state.status === "connected") {
      if (castPhase !== "opening" && castPhase !== "connected" || castPhase === "connected" && state.message === castConnectedMessage) return;
      castConnectedMessage = state.message;
    }
    castPhase = state.status === "opening" || state.status === "connected" ? state.status : null;
    clearCastAcknowledgement();
    options.onCastStatus?.(state.status, state.message);
  };
  // Older frontends must never mistake passive receiver telemetry for room controls.
  const onObserved: EventListener = event => {
    const value: unknown = (event as CustomEvent).detail;
    if (object(value) && value.observed === true) onState(event);
  };
  const hidden = () => { if (!environment.visible()) close(); };
  const background = () => close();
  environment.events.addEventListener("adse-site-watch-state", onState);
  environment.events.addEventListener("adse-site-watch-observed", onObserved);
  environment.events.addEventListener("adse-site-watch-status", onStatus);
  environment.events.addEventListener("adse-site-watch-control", onControl);
  environment.events.addEventListener("adse-site-watch-cast", onCast);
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
      duration = 0; volume = 1; nativeAcknowledged = false; layoutKey = "";
      presentation = environment.inlineSupported?.() ? "page" : null;
      playback = { playing: false, position: 0, rate: 1, at: environment.now() };
      options.onStatus("opening", "Film penceresi açılıyor…", presentation);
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
      if (!ready || !validPage() || !validPlayback(next as unknown as Record<string, unknown>)) return false;
      // Seeking or pausing a metadata-only player can strand a guest on a black frame.
      // Hold the target locally. A genuine Play follows the latest snapshot, not this stale offset.
      if (!locallyStarted) {
        applied = true;
        playback = { ...next, playing: false, at: environment.now() };
        return true;
      }
      const playing = next.playing;
      if (!request("apply", `&playing=${playing ? 1 : 0}&position=${next.position.toFixed(3)}&rate=${next.rate.toFixed(6)}`)) return false;
      applied = true;
      playback = { ...next, playing, at: environment.now() };
      return true;
    },
    layout(geometry: NativeSiteLayout): boolean {
      if (!validNativeSiteLayout(geometry)) return false;
      lastLayout = { ...geometry };
      return flushLayout();
    },
    hideLayout: () => flushLayout(true),
    setVolume(next: number, userInitiated = false): boolean {
      if (!environment.inlineSupported?.() || !ready || !Number.isFinite(next) || next < 0 || next > 1) return false;
      return request("volume", `&value=${next.toFixed(3)}${userInitiated === true ? "&unmute=1" : ""}`);
    },
    fullscreen(): boolean {
      return !!environment.inlineSupported?.() && ready && locallyStarted && presentation !== "page" && request("fullscreen");
    },
    /** No URL is exposed to the primary WebView; native owns the explicit TV selection. */
    cast(): boolean {
      if (!environment.castSupported?.() || !environment.inlineSupported?.() || !ready || !locallyStarted || !validPage() || !session) return false;
      if (castPhase === "connected") return request("cast");
      clearCastAcknowledgement();
      castPhase = "opening";
      const expected = session;
      options.onCastStatus?.("opening", "TV seçimi isteniyor…");
      castAcknowledgement = setTimer(() => {
        castAcknowledgement = null;
        if (session === expected && validPage()) { castPhase = null; options.onCastStatus?.("error", "TV seçimi açılamadı. Yeniden deneyebilirsin."); }
      }, 15000);
      if (request("cast")) return true;
      clearCastAcknowledgement();
      castPhase = null;
      return false;
    },
    close, status: () => request("status"),
    getCurrentTime: position,
    isPlaying: () => playback.playing,
    getRate: () => playback.rate,
    getDuration: () => duration,
    getVolume: () => volume,
    getPresentation: () => presentation,
    isReady: () => ready && validPage(),
    hasStarted: () => locallyStarted,
    dispose() {
      close(false); clearAcknowledgement(); clearCastAcknowledgement(); alive = false;
      environment.events.removeEventListener("adse-site-watch-state", onState);
      environment.events.removeEventListener("adse-site-watch-observed", onObserved);
      environment.events.removeEventListener("adse-site-watch-status", onStatus);
      environment.events.removeEventListener("adse-site-watch-control", onControl);
      environment.events.removeEventListener("adse-site-watch-cast", onCast);
      environment.events.removeEventListener("adse-app-hidden", background);
      environment.events.removeEventListener("pagehide", background);
      environment.documentEvents.removeEventListener("visibilitychange", hidden);
    },
  };
}

export type NativeSiteWatchController = ReturnType<typeof createNativeSiteWatchController>;
