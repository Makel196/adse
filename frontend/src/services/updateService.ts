export interface RemoteVersionInfo {
  version: string;
  buildId: string;
  builtAt: string;
  notes?: string;
  android?: {
    runtimeVersion: string;
    version: string;
    versionCode: number;
  };
}

export interface UpdateCheckResult {
  status: "success" | "error";
  error: string | null;
  hasUpdate: boolean;
  currentVersion: string;
  currentBuildId: string;
  remote: RemoteVersionInfo | null;
}

export class UpdateApplyError extends Error {}

export function getCurrentBuildInfo() {
  const version =
    typeof __ADSE_APP_VERSION__ !== "undefined"
      ? __ADSE_APP_VERSION__
      : "1.1.0";
  const buildId =
    typeof __ADSE_BUILD_ID__ !== "undefined" ? __ADSE_BUILD_ID__ : "dev";
  return { version, buildId };
}

const CHECK_TIMEOUT_MS = 12000;
const WORKER_TIMEOUT_MS = 20000;
let pendingCheck: Promise<UpdateCheckResult> | null = null;

function parseRemoteVersion(value: unknown): RemoteVersionInfo {
  if (!value || typeof value !== "object") throw new Error("Invalid version manifest");
  const remote = value as Record<string, unknown>;
  if (
    typeof remote.version !== "string" || !remote.version.trim() ||
    typeof remote.buildId !== "string" || !/^[A-Za-z0-9.-]{1,128}$/.test(remote.buildId) ||
    typeof remote.builtAt !== "string" || !Number.isFinite(Date.parse(remote.builtAt))
  ) throw new Error("Invalid version manifest");

  const result: RemoteVersionInfo = {
    version: remote.version,
    buildId: remote.buildId,
    builtAt: remote.builtAt,
  };
  if (typeof remote.notes === "string") result.notes = remote.notes;
  if (remote.android && typeof remote.android === "object") {
    const android = remote.android as Record<string, unknown>;
    if (
      typeof android.runtimeVersion === "string" && /^\d+(?:\.\d+)+$/.test(android.runtimeVersion) &&
      typeof android.version === "string" && android.version.trim() &&
      typeof android.versionCode === "number" && Number.isInteger(android.versionCode) && android.versionCode > 0
    ) {
      result.android = {
        runtimeVersion: android.runtimeVersion,
        version: android.version,
        versionCode: android.versionCode,
      };
    }
  }
  return result;
}

async function fetchVersion(): Promise<UpdateCheckResult> {
  const current = getCurrentBuildInfo();
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(`./version.json?t=${Date.now()}`, {
      cache: "no-store",
      signal: abort.signal,
    });
    if (!response.ok) throw new Error(`Version check failed: ${response.status}`);
    const remote = parseRemoteVersion(await response.json());
    const hasUpdate = Boolean(
      remote?.buildId &&
      current.buildId !== "dev" &&
      remote.buildId !== current.buildId,
    );
    return {
      status: "success",
      error: null,
      hasUpdate,
      currentVersion: current.version,
      currentBuildId: current.buildId,
      remote,
    };
  } catch {
    return {
      status: "error",
      error: "Güncelleme kontrol edilemedi. İnternet bağlantını kontrol edip yeniden dene.",
      hasUpdate: false,
      currentVersion: current.version,
      currentBuildId: current.buildId,
      remote: null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function checkForUpdate(): Promise<UpdateCheckResult> {
  // Resume, reconnect and manual checks can arrive together on a phone.
  if (!pendingCheck) {
    pendingCheck = fetchVersion().finally(() => { pendingCheck = null; });
  }
  return pendingCheck;
}

function withWorkerTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new UpdateApplyError("Güncelleme hazırlanamadı. Yeniden deneyebilirsin.")), WORKER_TIMEOUT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

function waitForWorker(worker: ServiceWorker, container: ServiceWorkerContainer): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", changed);
      container.removeEventListener("controllerchange", changed);
      if (error) reject(error);
      else resolve();
    };
    const changed = () => {
      if (worker.state === "redundant") {
        finish(new UpdateApplyError("Güncelleme indirilemedi. Mevcut sürümün korunuyor; yeniden deneyebilirsin."));
      } else if (worker.state === "activated" && container.controller === worker) {
        finish();
      } else if (worker.state === "installed") {
        try {
          worker.postMessage({ type: "SKIP_WAITING" });
        } catch {
          finish(new UpdateApplyError("Güncelleme hazırlanamadı. Yeniden deneyebilirsin."));
        }
      }
    };
    const timeout = setTimeout(() => finish(new UpdateApplyError("Güncelleme hazırlanamadı. Yeniden deneyebilirsin.")), WORKER_TIMEOUT_MS);
    worker.addEventListener("statechange", changed);
    container.addEventListener("controllerchange", changed);
    changed();
  });
}

export async function applyUpdate(): Promise<void> {
  // A failed/offline attempt must leave the usable offline copy intact.
  const result = await checkForUpdate();
  if (result.status === "error") throw new UpdateApplyError(result.error!);

  if ("serviceWorker" in navigator) {
    const container = navigator.serviceWorker;
    const reg = await withWorkerTimeout(container.getRegistration());
    if (reg) {
      const previousActive = reg.active;
      let worker = reg.installing ?? reg.waiting;
      const found = () => { worker = reg.installing ?? worker; };
      reg.addEventListener("updatefound", found);
      try {
        try {
          await withWorkerTimeout(reg.update());
        } catch {
          throw new UpdateApplyError("Güncelleme indirilemedi. İnternet bağlantını kontrol edip yeniden dene.");
        }
        worker = reg.installing ?? reg.waiting ?? worker;
        if (!worker && reg.active !== previousActive) worker = reg.active;
        if (worker) await waitForWorker(worker, container);
      } finally {
        reg.removeEventListener("updatefound", found);
      }
    }
  }
  // The active worker removes obsolete ADSE caches after a successful install.
  // A unique build marker also bypasses cached Pages HTML in browsers without SW.
  const freshUrl = new URL(window.location.href);
  freshUrl.searchParams.set("adse_update", result.remote!.buildId);
  window.location.replace(freshUrl.href);
}
