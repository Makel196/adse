import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { createBuildOptions, prepareDist, writeAppHtml, writeLegalPages } from "./build.mjs";
import { buildPreviewHtml } from "./preview-template.mjs";

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const cacheDir = path.join(rootDir, "node_modules", ".cache", "adse-preview");
const distDir = path.join(cacheDir, "dist");
const HEALTH_PATH = "/__adse_preview/health";
const MIME_TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf", ".webmanifest": "application/manifest+json; charset=utf-8", ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8" };

export function openBrowser(url) {
  const command = process.platform === "win32" ? "rundll32.exe" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
  const child = spawn(command, args, { stdio: "ignore", windowsHide: true, detached: true });
  child.on("error", () => console.log(`Tarayıcıdan açabilirsiniz: ${url}`));
  child.unref();
}

export async function findRunningPreview() {
  const ports = Array.from({ length: 12 }, (_, i) => 5173 + i);
  const results = await Promise.all(ports.map(async (port) => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}${HEALTH_PATH}`, { signal: AbortSignal.timeout(500), cache: "no-store" });
      if (!response.ok) return null;
      const data = await response.json();
      return data.app === "adse-preview" && data.protocol === 2 && data.workspace === rootDir ? data : null;
    } catch { return null; }
  }));
  return results.find(Boolean) ?? null;
}

function getLanUrls(port) {
  return Object.entries(os.networkInterfaces()).flatMap(([name, items]) =>
    (items ?? []).filter((item) => item.family === "IPv4" && !item.internal && !item.address.startsWith("169.254."))
      .map((item) => ({ url: `http://${item.address}:${port}/`, priority: /wi-?fi|wlan|ethernet/i.test(name) ? 0 : 1 })),
  ).sort((a, b) => a.priority - b.priority).map((item) => item.url);
}

const reloadScript = `<script>
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
const updates = new EventSource('/__adse_preview/events');
let revision;
updates.onmessage = e => { if (revision !== undefined && revision !== e.data) location.reload(); revision = e.data; };
</script>`;

export async function startPreview({ preferredPort = 5174, open = true } = {}) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const meta = prepareDist(undefined, distDir);
  const streams = new Set();
  let revision = 0;
  let buildError = null;
  let port;
  let closing = false;
  const options = createBuildOptions(false, meta, distDir);
  options.plugins = [{ name: "adse-preview-reload", setup(build) {
    build.onEnd((result) => {
      buildError = result.errors.length ? "Derleme hatası var. Kod düzeltildiğinde önizleme kendiliğinden yenilenecek." : null;
      if (!buildError) {
        revision += 1;
        for (const stream of streams) stream.write(`data: ${revision}\n\n`);
      }
    });
  } }];
  const ctx = await esbuild.context(options);
  await ctx.rebuild();
  await ctx.watch();

  const server = http.createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname); }
    catch { res.writeHead(400); res.end("Geçersiz adres"); return; }
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); res.end(); return; }
    if (pathname === HEALTH_PATH) {
      res.writeHead(200, { "Content-Type": MIME_TYPES[".json"] });
      res.end(JSON.stringify({ app: "adse-preview", protocol: 2, workspace: rootDir, previewUrl: `http://127.0.0.1:${port}/preview`, port, buildError }));
      return;
    }
    if (pathname === "/__adse_preview/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", Connection: "keep-alive" });
      res.write(`data: ${revision}\n\n`);
      streams.add(res);
      req.on("close", () => streams.delete(res));
      return;
    }
    if (pathname === "/preview" || pathname === "/preview/") {
      res.writeHead(200, { "Content-Type": MIME_TYPES[".html"] });
      res.end(buildPreviewHtml(getLanUrls(port)));
      return;
    }
    const file = path.resolve(distDir, `.${pathname === "/" ? "/index.html" : pathname}`);
    const relative = path.relative(distDir, file);
    if (relative.startsWith("..") || path.isAbsolute(relative)) { res.writeHead(404); res.end("Bulunamadı"); return; }
    let stat;
    try { stat = fs.statSync(file); } catch { res.writeHead(404); res.end("Bulunamadı"); return; }
    if (!stat.isFile()) { res.writeHead(404); res.end("Bulunamadı"); return; }
    res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(file)] ?? "application/octet-stream" });
    if (req.method === "HEAD") { res.end(); return; }
    if (file === path.join(distDir, "index.html")) {
      const html = fs.readFileSync(file, "utf8").replace('if ("serviceWorker" in navigator)', 'if (false && "serviceWorker" in navigator)').replace("</body>", `${reloadScript}</body>`);
      res.end(html);
    } else {
      fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
    }
  });

  try {
    for (let candidate = preferredPort; candidate <= 5184; candidate += 1) {
      try {
        await new Promise((resolve, reject) => {
          const fail = (error) => { server.off("listening", ready); reject(error); };
          const ready = () => { server.off("error", fail); resolve(); };
          server.once("error", fail);
          server.once("listening", ready);
          server.listen(candidate, "0.0.0.0");
        });
        port = candidate;
        break;
      } catch (error) { if (error.code !== "EADDRINUSE") throw error; }
    }
    if (!port) throw new Error("5173–5184 aralığında boş port yok. Açık ADSE önizlemesini kullanın veya daha sonra tekrar deneyin.");
  } catch (error) { await ctx.dispose(); throw error; }

  let assetsTimer;
  const watcher = fs.watch(path.join(rootDir, "public"), { recursive: true }, () => {
    clearTimeout(assetsTimer);
    assetsTimer = setTimeout(() => {
      try {
        fs.cpSync(path.join(rootDir, "public"), distDir, { recursive: true });
        writeLegalPages(distDir);
        revision += 1;
        for (const stream of streams) stream.write(`data: ${revision}\n\n`);
      } catch (error) { console.error(`Görseller güncellenemedi: ${error.message}`); }
    }, 150);
  });
  const heartbeat = setInterval(() => { for (const stream of streams) stream.write(": keep-alive\n\n"); }, 20000);
  const htmlWatcher = fs.watch(path.join(rootDir, "index.html"), () => {
    try {
      writeAppHtml(meta, distDir);
      revision += 1;
      for (const stream of streams) stream.write(`data: ${revision}\n\n`);
    } catch (error) { console.error(`Sayfa güncellenemedi: ${error.message}`); }
  });
  async function stop() {
    if (closing) return;
    closing = true;
    clearInterval(heartbeat);
    clearTimeout(assetsTimer);
    watcher.close();
    htmlWatcher.close();
    for (const stream of streams) stream.end();
    server.close();
    await ctx.dispose();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  const previewUrl = `http://127.0.0.1:${port}/preview`;
  console.log(`ADSE önizleme: ${previewUrl}`);
  console.log(`Uygulama: http://127.0.0.1:${port}/`);
  for (const url of getLanUrls(port)) console.log(`Aynı Wi-Fi üzerinden telefon: ${url}`);
  console.log("Değişiklikler otomatik yenilenir. Durdurmak için Ctrl+C.");
  if (open) openBrowser(previewUrl);
  return { server, stop, port };
}
