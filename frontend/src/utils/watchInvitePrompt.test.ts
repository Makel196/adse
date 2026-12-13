import assert from "node:assert/strict";
import { it } from "node:test";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { WatchInvitation } from "../services/watchInviteService";

const source = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/WatchInvitePrompt/WatchInvitePrompt.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", external: ["react", "react/jsx-runtime"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
  plugins: [{ name: "prompt-context", setup(builder) {
    builder.onResolve({ filter: /^@\/hooks\/useAppStore$/ }, () => ({ path: "store", namespace: "fixture" }));
    builder.onResolve({ filter: /^@\/components\/molecules\/BottomSheet$/ }, () => ({ path: "sheet", namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "store" ? "export const useAppStore=()=>storeFixture;" : 'import {jsx} from "react/jsx-runtime"; export const BottomSheet=({open,children,title})=>open?jsx("section",{role:"dialog","aria-label":title,children}):null;', loader: "js" }));
  } }],
})).outputFiles[0].text;

function render(status: WatchInvitation["status"]) {
  let actions = 0;
  const module = { exports: {} as any };
  const storeFixture = { state: { partnerProfiles: { adil: { name: "Adil" }, sevgi: { name: "Sevgi" } } }, watchInvites: {
    state: { open: true, loading: false, busy: false, error: null, invite: { actor: "sevgi", status, source: { kind: "video", url: "https://media.example/private.mp4?signature=private" } } },
    accept() { actions++; }, decline() { actions++; }, dismiss() { actions++; }, retry() { actions++; },
  } };
  vm.runInNewContext(source, { module, exports: module.exports, require: createRequire(import.meta.url), storeFixture });
  const html = renderToStaticMarkup(React.createElement(module.exports.WatchInvitePrompt));
  return { html, actions };
}

it("the watch invitation prompt requires an explicit action and exposes no private source URL", () => {
  const pending = render("pending");
  assert.ok(pending.html.includes("Davete katıl"));
  assert.ok(pending.html.includes("Şimdi değil"));
  assert.ok(pending.html.includes("mikrofonunu açmaz"));
  assert.ok(!pending.html.includes("media.example"));
  assert.equal(pending.actions, 0);
  const accepted = render("accepted");
  assert.ok(accepted.html.includes("İzleme odasına dön"));
  for (const state of ["expired", "declined"] as const) {
    const result = render(state);
    assert.ok(!result.html.includes("Davete katıl"));
    assert.ok(!result.html.includes("İzleme odasına dön"));
    assert.ok(result.html.includes("Kapat"));
    assert.equal(result.actions, 0);
  }
});
