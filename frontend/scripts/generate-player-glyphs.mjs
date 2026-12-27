import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const requiredPlayerGlyphs = Object.freeze(["play", "pause", "back", "forward", "volume", "sync", "cast", "expand", "collapse", "bell", "close"]);
const root = new URL("../../", import.meta.url);
const destination = new URL("android-app/app/src/direct/res/drawable/", root);
const specPath = new URL("shared/player-glyphs.json", root);

export function validatePlayerGlyphs(spec) {
  if (spec?.version !== 1 || spec.viewportSize !== 24 || spec.renderSize !== 22 || spec.strokeWidth !== 2 ||
      spec.strokeLinecap !== "round" || spec.strokeLinejoin !== "round" || !spec.glyphs ||
      Object.keys(spec.glyphs).sort().join(",") !== [...requiredPlayerGlyphs].sort().join(",")) throw new Error("Invalid canonical player glyph family");
  for (const name of requiredPlayerGlyphs) {
    const paths = spec.glyphs[name];
    if (!Array.isArray(paths) || !paths.length) throw new Error(`Missing paths: ${name}`);
    for (const path of paths) {
      if (!path || Object.keys(path).sort().join(",") !== "d,fill" || typeof path.fill !== "boolean" ||
          typeof path.d !== "string" || !/^[Mm]/.test(path.d) || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(path.d) ||
          [...path.d.matchAll(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g)].some(value => !Number.isFinite(Number(value[0])))) {
        throw new Error(`Invalid canonical path: ${name}`);
      }
    }
  }
  return spec;
}

export function androidPlayerVector(spec, name) {
  const paths = spec.glyphs[name].map(path => path.fill
    ? `    <path android:fillColor="#FFFFFFFF" android:pathData="${path.d}" />`
    : `    <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="${spec.strokeWidth}" android:strokeLineCap="${spec.strokeLinecap}" android:strokeLineJoin="${spec.strokeLinejoin}" android:pathData="${path.d}" />`);
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated from shared/player-glyphs.json. Run node frontend/scripts/generate-player-glyphs.mjs. -->\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="${spec.viewportSize}dp" android:height="${spec.viewportSize}dp"\n    android:viewportWidth="${spec.viewportSize}" android:viewportHeight="${spec.viewportSize}">\n${paths.join("\n")}\n</vector>\n`;
}

export async function generatePlayerGlyphs(check = false) {
  const spec = validatePlayerGlyphs(JSON.parse(await readFile(specPath, "utf8")));
  const expected = new Set(requiredPlayerGlyphs.map(name => `player_${name}.xml`));
  if (!check) await mkdir(destination, { recursive: true });
  const extras = (await readdir(destination)).filter(file => /^player_.*\.xml$/.test(file) && !expected.has(file));
  if (extras.length) throw new Error(`Unexpected generated player resource: ${extras.join(", ")}`);
  for (const name of requiredPlayerGlyphs) {
    const file = new URL(`player_${name}.xml`, destination);
    const xml = androidPlayerVector(spec, name);
    if (!check) await writeFile(file, xml, "utf8");
    else {
      const actual = await readFile(file, "utf8").catch(() => null);
      if (actual?.replaceAll("\r\n", "\n") !== xml) throw new Error(`Player vector drift: player_${name}.xml; run node frontend/scripts/generate-player-glyphs.mjs`);
    }
  }
  return requiredPlayerGlyphs.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2);
  if (flags.some(flag => flag !== "--check")) throw new Error("Usage: node frontend/scripts/generate-player-glyphs.mjs [--check]");
  const count = await generatePlayerGlyphs(flags.includes("--check"));
  console.log(`${count} canonical player vectors ${flags.includes("--check") ? "verified" : "generated"}.`);
}
