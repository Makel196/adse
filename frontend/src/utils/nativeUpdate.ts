import { isPlayEdition } from "../services/nativePlayerRuntime";
import publishedAndroid from "../../android-release.json";

export interface AndroidReleaseInfo {
  runtimeVersion: string;
  version: string;
  versionCode: number;
  sha256?: string;
  size?: number;
  url?: string;
}
export type NativeAndroidRelease = AndroidReleaseInfo;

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
    release.version.length <= 32 &&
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

/** Direct Android hosts gained the finite internal installer bridge in runtime 2.6. */
export function supportsNativePackageUpdates(userAgent: string): boolean {
  if (isPlayEdition(userAgent)) return false;
  const runtime = /\bADSEAndroid\/(\d+(?:\.\d+)*)(?=[\s;()]|$)/i.exec(userAgent)?.[1];
  const parts = runtimeParts(runtime);
  return !!parts && !newerRuntime([2, 6], parts);
}

/** Legacy metadata stays readable; an APK offer needs the complete integrity tuple. */
export function parseNativeAndroidRelease(value: unknown): NativeAndroidRelease | null {
  if (!validRelease(value)) return null;
  const release: NativeAndroidRelease = {
    runtimeVersion: value.runtimeVersion, version: value.version, versionCode: value.versionCode,
  };
  if (typeof value.sha256 === "string" && /^[a-f0-9]{64}$/.test(value.sha256) &&
    typeof value.size === "number" && Number.isSafeInteger(value.size) && value.size > 0 && value.size <= 80 * 1024 * 1024 &&
    value.url === `https://github.com/Makel196/adse/releases/download/v${value.version}/ADSE.apk`) {
    release.sha256 = value.sha256;
    release.size = value.size;
    release.url = value.url;
  }
  return release;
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
  const playDistribution = isPlayEdition(userAgent);
  return {
    isNative: !!marker,
    installedRuntime: installed ? installedRuntime : null,
    hasUpdate: !!marker && !playDistribution && (!installed || newerRuntime(runtimeParts(release.runtimeVersion)!, installed)),
    latestVersion: release.version,
  };
}
