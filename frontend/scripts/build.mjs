import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const publicDir = path.join(rootDir, "public");

export function prepareDist() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, "assets"), { recursive: true });

  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, distDir, { recursive: true });
  }

  const rawHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const builtHtml = rawHtml.replace(
    '<script type="module" src="/src/main.tsx"></script>',
    '<link rel="stylesheet" href="./assets/app.css" />\n    <script type="module" src="./assets/app.js"></script>',
  );
  fs.writeFileSync(path.join(distDir, "index.html"), builtHtml, "utf8");
}

export function createBuildOptions(minify = true) {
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
    },
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  prepareDist();
  await esbuild.build(createBuildOptions(true));
  console.log("Build tamamlandi: dist/");
}
