// Usage: node Check-PlayPackage.mjs <apk> <aapt.exe> <jar.exe>
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [apk, aapt, jar] = process.argv.slice(2);
const problems = [];
const run = (file, args, cwd) => execFileSync(file, args, { cwd, maxBuffer: 64 * 1024 * 1024 });
const manifest = run(aapt, ["dump", "xmltree", apk, "AndroidManifest.xml"]).toString();
for (const word of ["REQUEST_INSTALL_PACKAGES", "UpdateInstallReceiver", "gms.cast", "MediaRouteProviderService", "QUERY_ALL_PACKAGES", "permission.health", "healthdata", "StepsRationale"])
  if (manifest.includes(word)) problems.push(`Manifest: ${word}`);
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "adse-play-"));
try {
  run(jar, ["xf", path.resolve(apk)], folder);
  const files = fs.readdirSync(folder, { recursive: true }).map(String);
  if (files.some(name => name.includes("site-watch-observer"))) problems.push("Dosya: site-watch-observer.js");
  const dex = files.filter(name => /^classes\d*\.dex$/.test(name));
  if (!dex.length) problems.push("classes.dex bulunamadı");
  for (const name of dex) {
    const bytes = fs.readFileSync(path.join(folder, name));
    for (const word of ["hdfilmcehennemi", "ADSE.apk", "app/adse/couple/SiteWatchChrome", "com/google/android/gms/cast/framework", "UpdateInstallReceiver", "MANAGE_UNKNOWN_APP_SOURCES", "androidx/health", "READ_STEPS"])
      if (bytes.includes(word)) problems.push(`${name}: ${word}`);
  }
} finally { fs.rmSync(folder, { recursive: true, force: true }); }
if (problems.length) { console.error(`Play paketinde olmaması gerekenler:\n${problems.join("\n")}`); process.exit(1); }
console.log("Play paketi temiz: film sitesi, TV aktarımı, APK kurulumu ve adım okuma yok.");
