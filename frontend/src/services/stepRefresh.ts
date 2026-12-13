import type { StepRace } from "@shared/types";
import { RACE_DAY } from "../utils/gameScores";

interface RefreshOptions {
  race: Pick<StepRace, "startedAt" | "endsAt" | "closedAt">;
  /** True only when a foreground read was actually dispatched. */
  read: () => boolean;
  lastChecked: () => number;
}

const POLL_MS = 120_000;
const MIN_GAP_MS = 5_000;
const events = ["pagehide", "pageshow", "focus", "adse-app-hidden", "adse-app-resumed",
  "adse-intro-ready", "adse-steps-refresh"];

/** One timer per consented race. Samsung can publish more steps after a successful read. */
export function scheduleStepRefresh({ race, read, lastChecked }: RefreshOptions): () => void {
  const cutoff = race.endsAt + RACE_DAY;
  let timer: number | undefined;
  let pageHidden = false;
  let nativeHidden = false;
  let stopped = false;
  let lastDispatch = 0;
  let batchStarted = -Infinity;
  let pending: number[] = [];
  let retries = 0;

  function cancelTimer() {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  }

  function dispose() {
    stopped = true;
    cancelTimer();
    document.removeEventListener("visibilitychange", onEvent);
    for (const event of events) window.removeEventListener(event, onEvent);
  }

  function active(now: number) {
    if (!stopped && (race.closedAt !== undefined || now >= cutoff)) dispose();
    return !stopped && !pageHidden && !nativeHidden && document.visibilityState === "visible";
  }

  function schedule(at: number) {
    cancelTimer();
    const now = Date.now();
    // A phone with a misconfigured clock may put the start beyond the browser timer range.
    const delay = Math.max(0, Math.min(at, cutoff, now + POLL_MS) - now);
    if (active(now)) timer = window.setTimeout(tick, delay);
  }

  function tick() {
    timer = undefined;
    const now = Date.now();
    if (!active(now)) return;
    const earliest = Math.max(race.startedAt + 1, lastDispatch + MIN_GAP_MS, lastChecked() + MIN_GAP_MS);
    if (now < earliest) return schedule(earliest);
    if (document.documentElement.dataset.introToken && read()) {
      lastDispatch = now;
    } else if (retries < 2) {
      // A prior request may still be releasing the bridge after Android resumed.
      retries++;
      return schedule(now + retries * 2_000);
    }
    retries = 0;
    // Skip missed slots after suspension, never replay them in a burst.
    pending = pending.filter(at => at > now);
    schedule(pending[0] ?? now + POLL_MS);
  }

  function onEvent(event?: Event) {
    const type = event?.type;
    if (type === "pagehide") pageHidden = true;
    if (type === "pageshow") pageHidden = false;
    if (type === "adse-app-hidden") nativeHidden = true;
    // Older Android packages publish the intro token again on resume.
    if (type === "adse-app-resumed" || type === "adse-intro-ready") nativeHidden = false;
    const now = Date.now();
    if (!active(now)) {
      batchStarted = -Infinity;
      return cancelTimer();
    }
    const manual = type === "adse-steps-refresh";
    if (!manual && now - batchStarted < 2_000) return;
    batchStarted = now;
    retries = 0;
    const start = Math.max(now, race.startedAt + 1);
    pending = [start + 15_000, start + 45_000, start + POLL_MS];
    // Manual reads and newly granted connections have already requested the first sample.
    if (manual) lastDispatch = now;
    if (!manual && (event || now - lastChecked() >= MIN_GAP_MS)) pending.unshift(start + (event ? 1_000 : 0));
    schedule(pending[0]);
  }

  document.addEventListener("visibilitychange", onEvent);
  for (const event of events) window.addEventListener(event, onEvent);
  onEvent();
  return dispose;
}
