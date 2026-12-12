import publishedAndroid from "../../android-release.json";

export interface AndroidReleaseInfo {
  runtimeVersion: string;
  version: string;
  versionCode: number;
}

export interface NativeUpdateInfo {
  isNative: boolean;
  installedRuntime: string | null;
  hasUpdate: boolean;
  latestVersion: string;
}

function runtimeParts(value: unknown): number[] | null {
  if (typeof value !== "string" || value.length > 64 || !/^\d+(?:\.\d+)*$/.test(value))
    return null;
  const parts = value.split(".").map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

function validRelease(value: unknown): value is AndroidReleaseInfo {
  if (!value || typeof value !== "object") return false;
  const release = value as Partial<AndroidReleaseInfo>;
  return !!runtimeParts(release.runtimeVersion) &&
    typeof release.version === "string" &&
    /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(release.version) &&
    typeof release.versionCode === "number" &&
    Number.isSafeInteger(release.versionCode) &&
    release.versionCode > 0 && release.versionCode <= 2100000000;
}

function newerRuntime(latest: number[], installed: number[]): boolean {
  for (let i = 0; i < Math.max(latest.length, installed.length); i += 1) {
    const difference = (latest[i] ?? 0) - (installed[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/** The web release can change independently of the Android host installed on the phone. */
export function getNativeUpdate(
  userAgent: string,
  remote?: AndroidReleaseInfo | null,
): NativeUpdateInfo {
  const knownRuntime = runtimeParts(publishedAndroid.runtimeVersion)!;
  const release = validRelease(remote) && !newerRuntime(knownRuntime, runtimeParts(remote.runtimeVersion)!)
    ? remote
    : publishedAndroid;
  const marker = /\bADSEAndroid(?:\/([^\s;()]*))?(?=[\s;()]|$)/i.exec(userAgent);
  const installedRuntime = marker?.[1] ?? null;
  const installed = runtimeParts(installedRuntime);
  return {
    isNative: !!marker,
    installedRuntime: installed ? installedRuntime : null,
    hasUpdate: !!marker && (!installed || newerRuntime(runtimeParts(release.runtimeVersion)!, installed)),
    latestVersion: release.version,
  };
}
