import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const publicDir = path.join(rootDir, "public");

function readAppMeta() {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
  );
  const version = pkg.version ?? "1.1.0";
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  return {
    version,
    buildId: `${version}-${stamp}`,
    builtAt: now.toISOString(),
  };
}

export function prepareDist(meta = readAppMeta()) {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, "assets"), { recursive: true });

  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, distDir, { recursive: true });
  }

  const swPath = path.join(distDir, "sw.js");
  if (fs.existsSync(swPath)) {
    const swRaw = fs.readFileSync(swPath, "utf8");
    fs.writeFileSync(
      swPath,
      swRaw.replace(/__ADSE_CACHE_VERSION__/g, `adse-cache-${meta.buildId}`),
      "utf8",
    );
  }

  fs.writeFileSync(
    path.join(distDir, "version.json"),
    JSON.stringify(
      {
        version: meta.version,
        buildId: meta.buildId,
        builtAt: meta.builtAt,
        notes:
          "Parçalı animasyonlu soft ikonlar, splash ekranları ve otomatik güncelleme desteği.",
      },
      null,
      2,
    ),
    "utf8",
  );

  const rawHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const builtHtml = rawHtml
    .replace(
      '<script type="module" src="/src/main.tsx"></script>',
      `<link rel="stylesheet" href="./assets/app.css?v=${meta.buildId}" />\n    <script type="module" src="./assets/app.js?v=${meta.buildId}"></script>`,
    )
    .replace("./sw.js", `./sw.js?v=${meta.buildId}`);
  fs.writeFileSync(path.join(distDir, "index.html"), builtHtml, "utf8");
  return meta;
}

export function createBuildOptions(minify = true, meta = readAppMeta()) {
  return {
    entryPoints: [path.join(rootDir, "src/main.tsx")],
    bundle: true,
    minify,
    sourcemap: true,
    format: "esm",
    target: ["es2020", "safari15"],
    jsx: "automatic",
    outfile: path.join(distDir, "assets/app.js"),
    alias: {
      "@": path.join(rootDir, "src"),
      "@shared": path.resolve(rootDir, "../shared"),
    },
    external: ["../fonts/*", "./fonts/*", "./icons/*"],
    define: {
      "process.env.NODE_ENV": JSON.stringify(minify ? "production" : "development"),
      __ADSE_APP_VERSION__: JSON.stringify(meta.version),
      __ADSE_BUILD_ID__: JSON.stringify(meta.buildId),
    },
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const meta = prepareDist();
  await esbuild.build(createBuildOptions(true, meta));
  console.log(`Build tamamlandi: dist/ (sürüm ${meta.buildId})`);
}
