import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { createBuildOptions, prepareDist } from "./build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const noOpen = process.argv.includes("--no-open");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function getLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [iface, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const item of list) {
      if (item.family !== "IPv4" || item.internal) continue;
      if (item.address.startsWith("169.254.")) continue;
      const isWifiOrEth = /wi-?fi|wlan|ethernet/i.test(iface);
      candidates.push({ address: item.address, priority: isWifiOrEth ? 0 : 1 });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address ?? null;
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "0.0.0.0", () => probe.close(() => resolve(true)));
  });
}

async function findFreePort(start = 5174, end = 5184) {
  for (let port = start; port <= end; port += 1) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error("Önizleme sunucusu için boş port bulunamadı.");
}

function openBrowser(url) {
  if (noOpen) return;
  const cmd =
    process.platform === "win32"
      ? "rundll32.exe"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open";
  const args =
    process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
  const child = spawn(cmd, args, {
    stdio: "ignore",
    windowsHide: true,
    detached: true,
  });
  child.unref();
}

function buildPreviewHtml(phoneUrl) {
  return `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>ADSE — Telefon Prototip Önizleme</title>
    <link rel="icon" type="image/svg+xml" href="./icons/icon.svg" />
    <style>
      @font-face {
        font-family: "Manrope";
        src: url("./fonts/Manrope_500Medium.ttf") format("truetype");
        font-weight: 500;
      }
      @font-face {
        font-family: "Manrope";
        src: url("./fonts/Manrope_700Bold.ttf") format("truetype");
        font-weight: 700;
      }
      @font-face {
        font-family: "Manrope";
        src: url("./fonts/Manrope_800ExtraBold.ttf") format("truetype");
        font-weight: 800;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        background: #ECE8DE;
        color: #172727;
        font-family: "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 20px 16px 28px;
        gap: 16px;
      }
      .toolbar {
        width: 100%;
        max-width: 720px;
        background: #FFFEFA;
        border: 1px solid #E0E4DB;
        border-radius: 24px;
        padding: 10px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        box-shadow: 0 6px 24px rgba(23, 39, 39, 0.06);
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .brand img {
        width: 34px;
        height: 34px;
        border-radius: 10px;
      }
      .brand-title {
        font-size: 15px;
        font-weight: 800;
        letter-spacing: -0.4px;
      }
      .brand-sub {
        font-size: 11px;
        color: #65716C;
        font-weight: 700;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .btn {
        border: 1px solid #E0E4DB;
        background: #F6F4EF;
        color: #172727;
        border-radius: 14px;
        padding: 7px 12px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .btn.active {
        background: #172727;
        border-color: #172727;
        color: #FFFEFA;
      }
      .btn.primary {
        background: #315EF5;
        border-color: #315EF5;
        color: #FFFFFF;
      }
      .phone-bezel {
        background: #172727;
        padding: 12px;
        border-radius: 48px;
        box-shadow: 0 28px 70px rgba(23, 39, 39, 0.24), inset 0 0 0 2px rgba(255,255,255,0.12);
        transition: width 240ms ease, height 240ms ease;
        position: relative;
        display: flex;
      }
      .phone-viewport {
        width: 100%;
        height: 100%;
        border-radius: 36px;
        background: #F6F4EF;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .phone-statusbar {
        height: 36px;
        background: #F6F4EF;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 22px;
        flex-shrink: 0;
        position: relative;
      }
      .status-time {
        font-size: 12px;
        font-weight: 800;
        color: #172727;
      }
      .phone-notch {
        position: absolute;
        top: 8px;
        left: 50%;
        transform: translateX(-50%);
        width: 96px;
        height: 22px;
        border-radius: 999px;
        background: #0E1717;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        padding-right: 8px;
      }
      .phone-camera {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #223B4E;
      }
      .status-battery {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .status-signal {
        width: 14px;
        height: 9px;
        border-radius: 3px;
        background: #172727;
        opacity: 0.78;
      }
      .status-cell {
        width: 22px;
        height: 11px;
        border-radius: 4px;
        background: #286B51;
      }
      .phone-screen {
        width: 100%;
        flex: 1;
        min-height: 0;
        border: 0;
        background: #F6F4EF;
        display: block;
      }
    </style>
  </head>
  <body>
    <div class="toolbar">
      <div class="brand">
        <img src="./icons/icon.svg" alt="ADSE" />
        <div>
          <div class="brand-title">ADSE — Telefon Prototipi</div>
          <div class="brand-sub">Adil &amp; Sevgi Mobil Görünüm</div>
        </div>
      </div>

      <div class="actions">
        <button class="btn active" id="btn-iphone" type="button">iPhone · 390×844</button>
        <button class="btn" id="btn-android" type="button">Android · 360×800</button>
        <button class="btn" id="btn-reload" type="button">Yenile</button>
        <a class="btn primary" href="./" target="_blank" rel="noreferrer">Tam Ekran Aç</a>
      </div>
      ${
        phoneUrl
          ? `<div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid #E0E4DB;font-size:12px;">
              <span><strong>Telefondan Aç (Aynı Wi-Fi):</strong> <code>${phoneUrl}</code></span>
              <button class="btn" id="btn-copy-lan" type="button" data-url="${phoneUrl}">Linki Kopyala</button>
            </div>`
          : ""
      }
    </div>

    <div class="phone-bezel" id="bezel" style="width: 414px; height: 820px;">
      <div class="phone-viewport">
        <div class="phone-statusbar">
          <span class="status-time" id="status-clock">12:30</span>
          <div class="phone-notch"><div class="phone-camera"></div></div>
          <div class="status-battery">
            <span class="status-signal"></span>
            <span class="status-cell"></span>
          </div>
        </div>
        <iframe class="phone-screen" id="app-frame" src="./" title="ADSE Telefon Önizleme"></iframe>
      </div>
    </div>

    <script>
      const bezel = document.getElementById("bezel");
      const frame = document.getElementById("app-frame");
      const btnIphone = document.getElementById("btn-iphone");
      const btnAndroid = document.getElementById("btn-android");
      const btnReload = document.getElementById("btn-reload");
      const clock = document.getElementById("status-clock");

      function updateClock() {
        const now = new Date();
        clock.textContent = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
      }
      updateClock();
      setInterval(updateClock, 30000);

      function setSize(w, h, activeBtn, otherBtn) {
        const maxH = Math.min(h, window.innerHeight - 120);
        bezel.style.width = (w + 24) + "px";
        bezel.style.height = (maxH + 24) + "px";
        activeBtn.classList.add("active");
        otherBtn.classList.remove("active");
      }

      btnIphone.addEventListener("click", () => setSize(390, 844, btnIphone, btnAndroid));
      btnAndroid.addEventListener("click", () => setSize(360, 800, btnAndroid, btnIphone));
      btnReload.addEventListener("click", () => {
        frame.contentWindow.location.reload();
      });
      const copyLanBtn = document.getElementById("btn-copy-lan");
      if (copyLanBtn) {
        copyLanBtn.addEventListener("click", async () => {
          const url = copyLanBtn.getAttribute("data-url") || "";
          try {
            await navigator.clipboard.writeText(url);
            copyLanBtn.textContent = "Kopyalandı ✓";
            setTimeout(() => (copyLanBtn.textContent = "Linki Kopyala"), 1800);
          } catch {}
        });
      }
    </script>
  </body>
</html>`;
}

const buildMeta = prepareDist();
await esbuild.build(createBuildOptions(true, buildMeta));

const port = await findFreePort(5174, 5184);
const lanIp = getLanIp();
const phoneUrl = lanIp ? `http://${lanIp}:${port}/` : null;
const previewHtml = buildPreviewHtml(phoneUrl);

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === "/preview" || pathname === "/preview/") {
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(previewHtml);
    return;
  }

  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const safePath = path.normalize(path.join(distDir, relativePath));
  if (!safePath.startsWith(distDir) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bulunamadi");
    return;
  }

  const ext = path.extname(safePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(safePath).pipe(res);
});

server.listen(port, "0.0.0.0", () => {
  const previewUrl = `http://127.0.0.1:${port}/preview`;
  console.log(`ADSE Telefon Prototip Önizleme: ${previewUrl}`);
  console.log(`Doğrudan Mobil Görünüm: http://127.0.0.1:${port}/`);
  if (phoneUrl) {
    console.log(`Telefondan Aç (Aynı Wi-Fi): ${phoneUrl}`);
  }
  openBrowser(previewUrl);
});
