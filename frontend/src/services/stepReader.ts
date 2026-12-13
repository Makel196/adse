import type { StepRace } from "@shared/types";
import { MAX_STEP_TOTAL, RACE_DAY, RACE_DAYS } from "../utils/gameScores";
import { nativeAtLeast } from "./nativePlayerRuntime";

export type StepAction = "connect" | "read" | "settings" | "disconnect" | "compare" | "connect-all" | "read-all";
export type StepComparison = { status: "comparison"; samsungTotal: number | null; combinedTotal: number | null; measuredAt: number };
const responses = ["no-data", "permission", "unsupported", "unavailable", "busy", "cancelled", "settings", "disconnected", "error"] as const;
export type StepResult = StepComparison | { status: "ok"; total: number; measuredAt: number } | { status: typeof responses[number] | "update" | "timeout" };
export const hasStepReader = () => typeof navigator !== "undefined" && nativeAtLeast(navigator.userAgent, 14);
export const hasStepComparison = () => typeof navigator !== "undefined" && nativeAtLeast(navigator.userAgent, 16);

function validCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_STEP_TOTAL;
}

export function parseStepResult(data: unknown, request: string, race: StepRace, now: number, action: StepAction = "read"): StepResult | null {
  if (!data || typeof data !== "object") return null;
  const { request: id, status, total, measuredAt, samsungTotal, combinedTotal } = data as Record<string, unknown>;
  if (id !== request) return null;
  if (typeof measuredAt === "number" && Number.isSafeInteger(measuredAt) && measuredAt >= race.startedAt &&
      measuredAt <= race.endsAt + RACE_DAY && measuredAt <= now + 60_000) {
    if (action === "compare" && status === "comparison" &&
        (samsungTotal === null || validCount(samsungTotal)) && (combinedTotal === null || validCount(combinedTotal))) {
      return { status, samsungTotal, combinedTotal, measuredAt };
    }
    if (status === "ok" && (action === "read" || action === "read-all" || action === "connect" || action === "connect-all") &&
        validCount(total)) return { status, total, measuredAt };
  }
  return { status: responses.find(code => code === status) ?? "error" };
}

/** A call belongs to one interval. Stale native responses cannot update a later race. */
export function requestSteps(action: StepAction, race: StepRace, signal?: AbortSignal): Promise<StepResult> {
  if (!hasStepReader()) return Promise.resolve({ status: "update" });
  if ((action === "compare" || action === "read-all" || action === "connect-all") && !hasStepComparison())
    return Promise.resolve({ status: "update" });
  const token = document.documentElement.dataset.introToken;
  if (!token || !/^[a-f0-9]{32}$/.test(token) || !Number.isSafeInteger(race.startedAt) ||
      race.startedAt < 1_000_000_000_000 || race.endsAt > 9_999_999_999_999 ||
      !RACE_DAYS.some(n => race.endsAt - race.startedAt === n * RACE_DAY)) return Promise.resolve({ status: "error" });
  if (signal?.aborted || document.visibilityState !== "visible") return Promise.resolve({ status: "cancelled" });
  const request = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
  return new Promise(resolve => {
    const finish = (result: StepResult) => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      window.removeEventListener("adse-steps-result", receive);
      resolve(result);
    };
    const receive = (event: Event) => {
      const result = parseStepResult((event as CustomEvent).detail, request, race, Date.now(), action);
      if (result) finish(result);
    };
    const cancel = () => finish({ status: "cancelled" });
    const timer = window.setTimeout(() => finish({ status: "timeout" }), action === "connect" ? 120_000 : 20_000);
    signal?.addEventListener("abort", cancel, { once: true });
    window.addEventListener("adse-steps-result", receive);
    try {
      const params = new URLSearchParams({ action, request, start: String(race.startedAt), end: String(race.endsAt), token });
      window.location.assign("adse://steps?" + params);
    } catch { finish({ status: "error" }); }
  });
}
