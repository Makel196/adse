import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { cacheDir, findRunningPreview, openBrowser, rootDir } from "./preview-server.mjs";

async function launch() {
  const open = !process.argv.includes("--no-open");
  let preview = await findRunningPreview();
  if (preview) { if (open) openBrowser(preview.previewUrl); console.log(`ADSE hazır: ${preview.previewUrl}`); return; }
  fs.mkdirSync(cacheDir, { recursive: true });
  const lockPath = path.join(cacheDir, "launch.lock");
  let ownsLock = false;
  const lockDeadline = Date.now() + 35000;
  while (!ownsLock && Date.now() < lockDeadline) {
    try { fs.closeSync(fs.openSync(lockPath, "wx")); ownsLock = true; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      preview = await findRunningPreview();
      if (preview) { if (open) openBrowser(preview.previewUrl); console.log(`ADSE hazır: ${preview.previewUrl}`); return; }
      try { if (Date.now() - fs.statSync(lockPath).mtimeMs > 45000) fs.unlinkSync(lockPath); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  if (!ownsLock) throw new Error("ADSE hâlâ hazırlanıyor. Birkaç saniye sonra tekrar açın.");
  try {
  preview = await findRunningPreview();
  if (preview) { if (open) openBrowser(preview.previewUrl); console.log(`ADSE hazır: ${preview.previewUrl}`); return; }
  const logPath = path.join(cacheDir, "server.log");
  const log = fs.openSync(logPath, "a");
  const child = spawn(process.execPath, [path.join(rootDir, "scripts", "preview.mjs"), "--server", "--no-open"], { cwd: rootDir, detached: true, windowsHide: true, stdio: ["ignore", log, log] });
  fs.closeSync(log);
  let spawnError;
  let exitCode;
  child.on("error", (error) => { spawnError = error; });
  child.on("exit", (code) => { exitCode = code; });
  child.unref();
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    if (exitCode !== undefined) throw new Error(`Önizleme başlatılamadı. Ayrıntılar: ${logPath}`);
    preview = await findRunningPreview();
    if (preview) { if (open) openBrowser(preview.previewUrl); console.log(`ADSE hazır: ${preview.previewUrl}`); return; }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Önizleme zamanında açılamadı. Tekrar deneyin. Ayrıntılar: ${logPath}`);
  } finally { fs.rmSync(lockPath, { force: true }); }
}

try { await launch(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
