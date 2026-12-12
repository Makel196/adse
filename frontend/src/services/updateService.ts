export interface RemoteVersionInfo {
  version: string;
  buildId: string;
  builtAt: string;
  notes?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  currentBuildId: string;
  remote: RemoteVersionInfo | null;
}

export function getCurrentBuildInfo() {
  const version =
    typeof __ADSE_APP_VERSION__ !== "undefined"
      ? __ADSE_APP_VERSION__
      : "1.1.0";
  const buildId =
    typeof __ADSE_BUILD_ID__ !== "undefined" ? __ADSE_BUILD_ID__ : "dev";
  return { version, buildId };
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const current = getCurrentBuildInfo();
  try {
    const response = await fetch(`./version.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        hasUpdate: false,
        currentVersion: current.version,
        currentBuildId: current.buildId,
        remote: null,
      };
    }
    const remote = (await response.json()) as RemoteVersionInfo;
    const hasUpdate = Boolean(
      remote?.buildId &&
      current.buildId !== "dev" &&
      remote.buildId !== current.buildId,
    );
    return {
      hasUpdate,
      currentVersion: current.version,
      currentBuildId: current.buildId,
      remote,
    };
  } catch {
    return {
      hasUpdate: false,
      currentVersion: current.version,
      currentBuildId: current.buildId,
      remote: null,
    };
  }
}

export async function applyUpdate(): Promise<void> {
  try {
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("adse-cache-"))
          .map((key) => window.caches.delete(key)),
      );
    }
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      }
    }
  } catch {
    // Sessizce temiz yenilemeye geç
  }
  window.location.reload();
}
