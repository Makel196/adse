import assert from "node:assert/strict";
import { it } from "node:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import spec from "../../../shared/player-glyphs.json";

const required = ["play", "pause", "back", "forward", "volume", "sync", "cast", "expand", "collapse", "bell", "close"] as const;
const root = new URL("../../../", import.meta.url);
const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/SharedVideoPlayer/PlayerGlyph.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", external: ["react", "react/jsx-runtime"],
})).outputFiles[0].text;
const module = { exports: {} as { PlayerGlyph(props: { name: typeof required[number] }): React.ReactElement } };
vm.runInNewContext(bundle, { module, exports: module.exports, require: createRequire(import.meta.url) });

it("renders every web and native player glyph from the same path-only geometry and paint rules", async () => {
  assert.deepEqual(Object.keys(spec.glyphs).sort(), [...required].sort());
  const wrapper = await readFile(new URL("android-app/app/src/direct/java/app/adse/couple/PlayerGlyph.java", root), "utf8");
  const resources = Object.fromEntries([...wrapper.matchAll(/case "([a-z]+)": return R\.drawable\.player_([a-z]+);/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(Object.keys(resources).sort(), [...required].sort(), "native binding covers the same complete family");
  for (const name of required) {
    assert.equal(resources[name], name, `${name}: native wrapper binds its matching canonical vector`);
    const web = renderToStaticMarkup(React.createElement(module.exports.PlayerGlyph, { name }));
    const native = await readFile(new URL(`android-app/app/src/direct/res/drawable/player_${name}.xml`, root), "utf8");
    assert.match(web, /width="22" height="22" viewBox="0 0 24 24"/);
    assert.match(web, /stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/);
    assert.match(native, /android:viewportWidth="24" android:viewportHeight="24"/);
    assert.doesNotMatch(web, /<(?:text|rect|circle|image|use)\b/, name);
    const webPaths = [...web.matchAll(/<path\b([^>]+)>/g)].map(match => ({
      d: match[1].match(/\bd="([^"]+)"/)?.[1],
      fill: /\bfill="currentColor"/.test(match[1]),
      stroke: /\bstroke="currentColor"/.test(match[1]),
    }));
    const nativePaths = [...native.matchAll(/<path\b([^>]+)>/g)].map(match => ({
      d: match[1].match(/android:pathData="([^"]+)"/)?.[1],
      fill: /android:fillColor="#FFFFFFFF"/.test(match[1]),
      stroke: /android:strokeColor="#FFFFFFFF"/.test(match[1]),
    }));
    assert.deepEqual(webPaths, nativePaths, `${name}: web/native path and fill/stroke parity`);
    assert.deepEqual(webPaths.map(({ d, fill }) => ({ d, fill })), spec.glyphs[name]);
    for (const path of [...native.matchAll(/<path\b([^>]+)>/g)]) if (path[1].includes('android:strokeColor="#FFFFFFFF"')) {
      assert.match(path[1], /android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round"/);
    }
  }
});

it("checks generated resources without rewriting them and pins the skip digits to bundled Manrope 800 outlines", async () => {
  const command = spawnSync(process.execPath, [fileURLToPath(new URL("frontend/scripts/generate-player-glyphs.mjs", root)), "--check"], { encoding: "utf8" });
  assert.equal(command.status, 0, command.stderr);
  assert.match(command.stdout, /11 canonical player vectors verified/);
  const font = await readFile(new URL(`android-app/app/src/main/assets/${spec.digitOutline.font}`, root));
  assert.equal(createHash("sha256").update(font).digest("hex"), spec.digitOutline.fontSha256);
  assert.equal(spec.digitOutline.fontSize, 9); assert.equal(spec.digitOutline.anchorX, 12); assert.equal(spec.digitOutline.baselineY, 16);
  assert.equal(spec.glyphs.back[1].d, spec.glyphs.forward[1].d, "both skip icons use the same unmirrored outlined digits");
  assert.equal(spec.glyphs.back[1].fill, true);
});
