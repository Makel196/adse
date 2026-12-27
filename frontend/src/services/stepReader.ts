import type { StepRace } from "@shared/types";
import { calendarWindow, MAX_STEP_TOTAL, RACE_DAY, validRaceWindow } from "../utils/gameScores";
import { isPlayEdition, nativeAtLeast } from "./nativePlayerRuntime";

export type StepAction = "connect" | "read" | "settings" | "disconnect";
const sources = ["samsung", "phone", "other"] as const;
/** The one app a total came from. Android packages before 2.19 read Samsung Health only and omit it. */
export type StepSource = typeof sources[number];
export type SamsungDays = { status: "days"; todayTotal: number | null; yesterdayTotal: number | null; dayStart: number; measuredAt: number };
const responses = ["no-data", "permission", "unsupported", "unavailable", "busy", "cancelled", "settings", "disconnected", "error"] as const;
type StepFailure = { status: typeof responses[number] | "update" | "timeout" };
export type StepResult = { status: "ok"; total: number; measuredAt: number; source?: StepSource } | StepFailure;
export type DailyResult = SamsungDays | StepFailure;
/** The Google Play edition has no step reading code. Its users type their steps in. */
export const typesSteps = () => typeof navigator !== "undefined" && isPlayEdition(navigator.userAgent);
const readsSteps = (minor: number) => typeof navigator !== "undefined" && !typesSteps() && nativeAtLeast(navigator.userAgent, minor);
export const hasStepReader = () => readsSteps(14);
export const hasDailySteps = () => readsSteps(18);
/** From 2.19 a phone without Samsung Health can use one other source. Sources are never added together. */
export const hasSingleSource = () => readsSteps(19);

function validCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_STEP_TOTAL;
}

export function matchesLocalDay({ startedAt, endsAt }: StepRace) {
  const local = calendarWindow(startedAt);
  return startedAt === local.startedAt && endsAt === local.endsAt;
}

/** A private preview has no race, source switch, stored grant or scoring callback. */
export function requestDailySteps(signal: AbortSignal): Promise<DailyResult> {
  if (!hasDailySteps()) return Promise.resolve({ status: "update" });
  const today = calendarWindow(Date.now());
  const yesterday = calendarWindow(today.startedAt - 1);
  return send<DailyResult>("days", { startedAt: yesterday.startedAt, endsAt: today.endsAt },
    signal, (data, request) => {
      if (!data || typeof data !== "object") return null;
      const { request: id, status, todayTotal, yesterdayTotal, dayStart, measuredAt } = data as Record<string, unknown>;
      if (id !== request) return null;
      const now = Date.now();
      if (status === "days" && dayStart === today.startedAt && calendarWindow(now).startedAt === dayStart &&
          typeof measuredAt === "number" && Number.isSafeInteger(measuredAt) &&
          measuredAt >= dayStart && measuredAt < today.endsAt && measuredAt <= now + 60_000 &&
          (todayTotal === null || validCount(todayTotal)) && (yesterdayTotal === null || validCount(yesterdayTotal)))
        return { status, todayTotal, yesterdayTotal, dayStart, measuredAt };
      return { status: responses.find(code => code === status) ?? "error" };
    });
}

export function parseStepResult(data: unknown, request: string, race: StepRace, now: number): StepResult | null {
  if (!data || typeof data !== "object") return null;
  const { request: id, status, total, measuredAt, source } = data as Record<string, unknown>;
  if (id !== request) return null;
  if (typeof measuredAt === "number" && Number.isSafeInteger(measuredAt) && measuredAt >= race.startedAt &&
      measuredAt <= race.endsAt + RACE_DAY && measuredAt <= now + 60_000) {
    const known = sources.find(item => item === source);
    if (status === "ok" && validCount(total)) return { status, total, measuredAt, ...(known ? { source: known } : {}) };
  }
  return { status: responses.find(code => code === status) ?? "error" };
}

/** A call belongs to one interval. Stale native responses cannot update a later race. */
export function requestSteps(action: StepAction, race: StepRace, signal?: AbortSignal): Promise<StepResult> {
  if (!hasStepReader()) return Promise.resolve({ status: "update" });
  if (race.calendarDay) {
    if (!hasDailySteps()) return Promise.resolve({ status: "update" });
    if (action !== "disconnect" && !matchesLocalDay(race)) return Promise.resolve({ status: "error" });
  }
  if (!validRaceWindow(race)) return Promise.resolve({ status: "error" });
  return send<StepResult>(action, race, signal, (data, id) => parseStepResult(data, id, race, Date.now()));
}

function send<T extends StepResult | DailyResult>(action: StepAction | "days",
    race: Pick<StepRace, "startedAt" | "endsAt" | "calendarDay">, signal: AbortSignal | undefined,
    parse: (data: unknown, request: string) => T | null): Promise<T | StepFailure> {
  const token = document.documentElement.dataset.introToken;
  if (!token || !/^[a-f0-9]{32}$/.test(token) || !Number.isSafeInteger(race.startedAt) || !Number.isSafeInteger(race.endsAt) ||
      race.startedAt < 1_000_000_000_000 || race.endsAt > 9_999_999_999_999) return Promise.resolve({ status: "error" });
  if (signal?.aborted || document.visibilityState !== "visible") return Promise.resolve({ status: "cancelled" });
  const request = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
  return new Promise(resolve => {
    const finish = (result: T | StepFailure) => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      window.removeEventListener("adse-steps-result", receive);
      resolve(result);
    };
    const receive = (event: Event) => {
      const result = parse((event as CustomEvent).detail, request);
      if (result) finish(result);
    };
    const cancel = () => finish({ status: "cancelled" });
    const timer = window.setTimeout(() => finish({ status: "timeout" }), action === "connect" || action === "days" ? 120_000 : 20_000);
    signal?.addEventListener("abort", cancel, { once: true });
    window.addEventListener("adse-steps-result", receive);
    try {
      const params = new URLSearchParams({ action, request, start: String(race.startedAt), end: String(race.endsAt), token });
      if (race.calendarDay) params.set("mode", "day");
      window.location.assign("adse://steps?" + params);
    } catch { finish({ status: "error" }); }
  });
}
