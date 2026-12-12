import type { IconAnimation } from "../components/atoms/Icon/Icon.types";

const INTERACTIVE = 'button, a[href], [role="button"], [role="tab"], summary';
const PLAY_MS = 900;
type VisibilityEntry = Pick<IntersectionObserverEntry, "target" | "isIntersecting" | "intersectionRatio">;
interface Observer {
  observe: (element: Element) => void;
  unobserve: (element: Element) => void;
  disconnect: () => void;
}
export interface IconMotionEnvironment {
  document: Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState">;
  reducedMotion: MediaQueryList | null;
  observe?: (notify: (entries: readonly VisibilityEntry[]) => void) => Observer;
  requestFrame: (callback: () => void) => number;
  cancelFrame: (id: number) => void;
  setTimer: (callback: () => void, delay: number) => number;
  clearTimer: (id: number) => void;
  now: () => number;
}
interface MotionRecord {
  element: HTMLElement;
  mode: IconAnimation;
  visible: boolean;
  appeared: boolean;
  queuedAt: number;
}

/** One visibility observer and one delegated activation listener serve every icon. */
export function createIconMotionManager(env: IconMotionEnvironment) {
  const records = new Map<Element, MotionRecord>();
  const queued = new Set<MotionRecord>();
  const playing = new Map<MotionRecord, number>();
  let observer: Observer | null = null;
  let frame: number | null = null;
  let timer: number | null = null;
  let attached = false;

  const allowed = (record: MotionRecord) => record.visible &&
    env.document.visibilityState !== "hidden" && !env.reducedMotion?.matches;
  function active(record: MotionRecord) {
    record.element.dataset.motionActive = String(allowed(record) &&
      (record.mode === "loop" || playing.has(record)));
  }
  function scheduleEnd() {
    if (timer !== null) env.clearTimer(timer);
    timer = null;
    if (!playing.size) return;
    const due = Math.min(...playing.values());
    timer = env.setTimer(() => {
      timer = null;
      for (const [record, end] of playing) {
        if (end <= env.now()) {
          playing.delete(record);
          record.element.classList.remove("adse-icon-play");
          active(record);
        }
      }
      scheduleEnd();
    }, Math.max(0, due - env.now()));
  }
  function cancelPlay(record: MotionRecord) {
    queued.delete(record);
    playing.delete(record);
    record.element.classList.remove("adse-icon-play");
    active(record);
  }
  function replay(record: MotionRecord) {
    if (!allowed(record) || record.mode === "loop") return;
    // A button's explicit trigger and its native click can arrive in the same frame.
    if (env.now() - record.queuedAt < 60) return;
    record.queuedAt = env.now();
    record.element.classList.remove("adse-icon-play");
    queued.add(record);
    if (frame !== null) return;
    frame = env.requestFrame(() => {
      frame = null;
      const batch = [...queued].filter((item) => records.has(item.element) && allowed(item));
      queued.clear();
      // Flush the removed animation class once for the whole batch, not once per icon.
      if (batch.length) void batch[0].element.offsetWidth;
      for (const item of batch) {
        item.element.classList.add("adse-icon-play");
        playing.set(item, env.now() + PLAY_MS);
        active(item);
      }
      scheduleEnd();
    });
  }
  function refresh(record: MotionRecord) {
    if (!allowed(record)) cancelPlay(record);
    else if (!record.appeared && (record.mode === "auto" || record.mode === "once")) {
      record.appeared = true;
      replay(record);
    }
    active(record);
  }
  const onVisibility = () => {
    for (const record of records.values()) refresh(record);
    scheduleEnd();
  };
  const onActivate = (event: Event) => {
    const target = event.target as Element | null;
    const owner = target?.closest?.(INTERACTIVE);
    if (!owner) return;
    for (const record of records.values()) {
      if (record.mode === "auto" && owner.contains(record.element)) replay(record);
    }
  };
  function attach() {
    if (attached) return;
    attached = true;
    env.document.addEventListener("click", onActivate, true);
    env.document.addEventListener("visibilitychange", onVisibility);
    if (env.reducedMotion?.addEventListener) env.reducedMotion.addEventListener("change", onVisibility);
    else env.reducedMotion?.addListener(onVisibility);
    observer = env.observe?.((entries) => {
      for (const entry of entries) {
        const record = records.get(entry.target);
        if (record) {
          record.visible = entry.isIntersecting && entry.intersectionRatio >= 0.1;
          refresh(record);
        }
      }
      scheduleEnd();
    }) ?? null;
  }
  function detach() {
    observer?.disconnect();
    observer = null;
    env.document.removeEventListener("click", onActivate, true);
    env.document.removeEventListener("visibilitychange", onVisibility);
    if (env.reducedMotion?.removeEventListener) env.reducedMotion.removeEventListener("change", onVisibility);
    else env.reducedMotion?.removeListener(onVisibility);
    if (frame !== null) env.cancelFrame(frame);
    if (timer !== null) env.clearTimer(timer);
    frame = timer = null;
    queued.clear();
    playing.clear();
    attached = false;
  }
  return {
    register(element: HTMLElement, mode: IconAnimation) {
      attach();
      const record: MotionRecord = { element, mode, visible: !observer, appeared: false, queuedAt: -Infinity };
      records.set(element, record);
      element.classList.toggle("adse-icon-loop", mode === "loop");
      active(record);
      observer?.observe(element);
      if (!observer) refresh(record);
      return {
        replay: () => replay(record),
        dispose: () => {
          cancelPlay(record);
          observer?.unobserve(element);
          records.delete(element);
          element.classList.remove("adse-icon-loop");
          delete element.dataset.motionActive;
          if (!records.size) detach();
          else scheduleEnd();
        },
      };
    },
  };
}

let manager: ReturnType<typeof createIconMotionManager> | null = null;
export function registerIconMotion(element: HTMLElement, mode: IconAnimation) {
  if (!manager) {
    let reducedMotion: MediaQueryList | null = null;
    try { reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)"); } catch { /* Optional platform preference. */ }
    manager = createIconMotionManager({
      document,
      reducedMotion,
      observe: typeof IntersectionObserver === "undefined" ? undefined : (notify) =>
        new IntersectionObserver(notify, { threshold: 0.1 }),
      requestFrame: (callback) => window.requestAnimationFrame(callback),
      cancelFrame: (id) => window.cancelAnimationFrame(id),
      setTimer: (callback, delay) => window.setTimeout(callback, delay),
      clearTimer: (id) => window.clearTimeout(id),
      now: () => Date.now(),
    });
  }
  return manager.register(element, mode);
}
