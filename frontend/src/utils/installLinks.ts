export const APK_DOWNLOAD_URL =
  "https://github.com/Makel196/adse/releases/latest/download/ADSE.apk";
export const INSTALL_PAGE_URL = "https://makel196.github.io/adse/kur.html";
export const ANDROID_APP_PACKAGE = "app.adse.couple";

function appTarget(invite?: string | null): string {
  if (invite === undefined || invite === null) return "open";
  const token = invite.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new Error("Davet bağlantısı geçerli değil.");
  }
  return `join?invite=${token}`;
}

/** A visible user-activated link; only Chrome's fixed download fallback leaves ADSE. */
export function buildAndroidOpenLink(invite?: string | null): string {
  return `intent://${appTarget(invite)}#Intent;scheme=adse;package=${ANDROID_APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(APK_DOWNLOAD_URL)};end`;
}

/** Manual fallback for Android browsers that do not handle Chrome intent links. */
export function buildAndroidSchemeLink(invite?: string | null): string {
  return `adse://${appTarget(invite)}`;
}
