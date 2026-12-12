import { supportsNativePackageUpdates } from "../utils/nativeUpdate";
import type { UpdateCheckResult } from "./updateService";

export type NativePackageStatus = "checking" | "downloading" | "permission-required" | "ready" | "installing" | "current" | "error";
export interface NativePackageUpdate {
  status: NativePackageStatus;
  progress?: number;
  message?: string;
  latestVersion?: string;
  versionCode?: number;
}
const STATUSES = new Set<NativePackageStatus>(["checking", "downloading", "permission-required", "ready", "installing", "current", "error"]);

export function parseNativePackageUpdate(value: unknown): NativePackageUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.status !== "string" || !STATUSES.has(item.status as NativePackageStatus) ||
    item.progress !== undefined && (typeof item.progress !== "number" || !Number.isFinite(item.progress) || item.progress < 0 || item.progress > 100) ||
    item.message !== undefined && (typeof item.message !== "string" || item.message.length > 320) ||
    item.latestVersion !== undefined && (typeof item.latestVersion !== "string" || !/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(item.latestVersion) || item.latestVersion.length > 32) ||
    item.versionCode !== undefined && (typeof item.versionCode !== "number" || !Number.isSafeInteger(item.versionCode) || item.versionCode < 1 || item.versionCode > 2100000000)) return null;
  return {
    status: item.status as NativePackageStatus,
    ...(typeof item.progress === "number" ? { progress: item.progress } : {}),
    ...(typeof item.message === "string" ? { message: item.message } : {}),
    ...(typeof item.latestVersion === "string" ? { latestVersion: item.latestVersion } : {}),
    ...(typeof item.versionCode === "number" ? { versionCode: item.versionCode } : {}),
  };
}

export function nativePackageUpdateSupported(): boolean {
  return typeof window !== "undefined" && supportsNativePackageUpdates(window.navigator.userAgent);
}

export function nativePackageUpdateReady(): boolean {
  return nativePackageUpdateSupported() && typeof document !== "undefined" &&
    /^[a-f0-9]{32}$/.test(document.documentElement.dataset.introToken ?? "");
}

/** check/install must be invoked synchronously from the actual button click. */
export function requestNativePackageUpdate(action: "check" | "status" | "install"): boolean {
  if (!["check", "status", "install"].includes(action) || !nativePackageUpdateReady() || document.visibilityState !== "visible") return false;
  try {
    window.location.href = `adse://update?action=${action}&token=${document.documentElement.dataset.introToken}`;
    return true;
  } catch { return false; }
}

export function nativePackageBusy(state: NativePackageUpdate | null): boolean {
  return !!state && (state.status === "checking" || state.status === "downloading" || state.status === "installing");
}

interface UpdateFlowDependencies {
  native: boolean;
  requestNative: (action: "check" | "status" | "install") => boolean;
  checkWeb: () => Promise<UpdateCheckResult>;
  applyWeb: () => Promise<boolean>;
  onWebResult: (result: UpdateCheckResult) => void;
  onChecking: (checking: boolean) => void;
  onNative: (state: NativePackageUpdate) => void;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}

/** Manual intent joins independent web/native checks without interrupting APK work. */
export function createManualUpdateFlow(dependencies: UpdateFlowDependencies) {
  const setTimer = dependencies.setTimer ?? setTimeout;
  const clearTimer = dependencies.clearTimer ?? clearTimeout;
  let alive = true;
  let lifecycle = 0;
  let reading = 0;
  let nativeState: NativePackageUpdate | null = null;
  let acknowledgement: ReturnType<typeof setTimeout> | null = null;
  let operation: { native: boolean; acknowledged: boolean; nativeCurrent: boolean; web: UpdateCheckResult | null } | null = null;
  const clearAcknowledgement = () => {
    if (acknowledgement !== null) clearTimer(acknowledgement);
    acknowledgement = null;
  };
  const emit = (state: NativePackageUpdate) => {
    nativeState = state;
    if (alive) dependencies.onNative(state);
  };
  const cancel = () => { clearAcknowledgement(); operation = null; };
  const applyIfReady = () => {
    const intent = operation;
    if (!alive || !intent?.web || intent.web.status !== "success" || !intent.web.hasUpdate ||
      intent.native && (!intent.acknowledged || !intent.nativeCurrent || nativePackageBusy(nativeState))) return;
    operation = null;
    void dependencies.applyWeb();
  };
  async function readWeb(intent: typeof operation): Promise<UpdateCheckResult> {
    const owner = lifecycle;
    reading += 1;
    if (alive) dependencies.onChecking(true);
    try {
      const result = await dependencies.checkWeb();
      if (alive && owner === lifecycle) {
        dependencies.onWebResult(result);
        if (intent && operation === intent) { intent.web = result; applyIfReady(); }
      }
      return result;
    } finally {
      if (alive && owner === lifecycle) {
        reading = Math.max(0, reading - 1);
        dependencies.onChecking(reading > 0);
      }
    }
  }
  return {
    start() { alive = true; lifecycle += 1; reading = 0; },
    passiveCheck: () => readWeb(null),
    manualCheck(): Promise<UpdateCheckResult> {
      if (dependencies.native && nativePackageBusy(nativeState)) return readWeb(null);
      cancel();
      const intent = { native: dependencies.native, acknowledged: false, nativeCurrent: false, web: null as UpdateCheckResult | null };
      operation = intent;
      if (dependencies.native) {
        emit({ status: "checking" });
        // Preserve the real click before fetching, waiting or rendering anything async.
        if (!dependencies.requestNative("check")) {
          operation = null;
          emit({ status: "error", message: "Güncelleme başlatılamadı. Birkaç saniye sonra yeniden dene." });
        } else acknowledgement = setTimer(() => {
          if (!alive || operation !== intent || intent.acknowledged) return;
          cancel();
          emit({ status: "error", message: "Güncelleme başlatılamadı. Yeniden deneyebilirsin." });
        }, 15000);
      }
      return readWeb(operation === intent ? intent : null);
    },
    receive(value: unknown) {
      if (!alive || !dependencies.native) return;
      const state = parseNativePackageUpdate(value);
      if (!state) return;
      // Ignore a delayed status-only "current" response until the new check starts.
      if (operation?.native && !operation.acknowledged && state.status === "current") return;
      emit(state);
      if (!operation?.native) return;
      if (state.status === "checking" || state.status === "downloading") {
        operation.acknowledged = true;
        clearAcknowledgement();
      } else if (state.status === "current" && operation.acknowledged) {
        operation.nativeCurrent = true;
        applyIfReady();
      } else cancel();
    },
    install(): boolean {
      cancel();
      if (!alive || !dependencies.native || nativePackageBusy(nativeState)) return false;
      const sent = dependencies.requestNative("install");
      emit(sent ? { status: "installing" } : { status: "error", message: "Kurulum açılamadı. Yeniden dene." });
      return sent;
    },
    status() { if (alive && dependencies.native) dependencies.requestNative("status"); },
    cancel,
    dispose() { alive = false; lifecycle += 1; reading = 0; cancel(); },
  };
}
