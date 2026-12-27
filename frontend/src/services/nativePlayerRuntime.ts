/** The Google Play edition has no website viewer, website casting or package installer. */
export const isPlayEdition = (userAgent: string) => /\bADSEDistribution\/Play\b/i.test(userAgent);
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=app.adse.couple";

export function nativeAtLeast(userAgent: string, minor: number): boolean {
  const version = userAgent.match(/\bADSEAndroid\/(\d+)\.(\d+)(?:\.\d+)*(?=[\s;()]|$)/i);
  if (!version) return false;
  const major = Number(version[1]), currentMinor = Number(version[2]);
  return Number.isSafeInteger(major) && Number.isSafeInteger(currentMinor) && (major > 2 || major === 2 && currentMinor >= minor);
}
