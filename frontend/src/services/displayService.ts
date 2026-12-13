export type DisplayMirrorTarget = "cast-settings" | "google-home";

export const GOOGLE_HOME_PLAY_URL = "https://play.google.com/store/apps/details?id=com.google.android.apps.chromecast.app";
export const GOOGLE_HOME_MIRROR_HELP_URL = "https://support.google.com/chromecast/answer/6059461";

export function supportsDisplayMirrorBridge(): boolean {
  if (typeof window === "undefined") return false;
  const runtime = /\bADSEAndroid\/(\d+(?:\.\d+)*)(?=[\s;()]|$)/i.exec(window.navigator.userAgent)?.[1];
  if (!runtime) return false;
  const parts = runtime.split(".").map(Number);
  return parts.every(Number.isSafeInteger) && (parts[0] > 2 || parts[0] === 2 && (parts[1] ?? 0) >= 10);
}

/** Dispatch from the real click; Android independently verifies the gesture and current page. */
export function openDisplayMirror(target: DisplayMirrorTarget): boolean {
  if (target !== "cast-settings" && target !== "google-home" || !supportsDisplayMirrorBridge() ||
    typeof document === "undefined" || document.visibilityState !== "visible") return false;
  const token = document.documentElement.dataset.introToken;
  if (!token || !/^[a-f0-9]{32}$/.test(token)) return false;
  try {
    window.location.href = `adse://display?action=${target}&token=${token}`;
    // This confirms dispatch only. The user still chooses a TV and starts mirroring.
    return true;
  } catch { return false; }
}
