import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildSync } from "esbuild";

const source = buildSync({
  entryPoints: [fileURLToPath(new URL("../services/playerQuietService.ts", import.meta.url))],
  bundle: true, write: false, format: "cjs", platform: "browser", external: ["react"],
}).outputFiles[0].text;

function setup(browser = true) {
  const urls: string[] = [];
  let storageCalls = 0;
  const document = Object.assign(new EventTarget(), { visibilityState: "visible", documentElement: { dataset: { introToken: "a".repeat(32) } } });
  const window = Object.assign(new EventTarget(), {
    navigator: { userAgent: "ADSEAndroid/2.10" },
    location: { set href(value: string) { urls.push(value); } },
    localStorage: { getItem() { storageCalls++; }, setItem() { storageCalls++; } },
  });
  const module = { exports: {} };
  vm.runInNewContext(source, { module, exports: module.exports,
    require: (id: string) => { assert.equal(id, "react"); return { useSyncExternalStore: (_subscribe: unknown, get: () => boolean) => get() }; },
    ...(browser ? { window, document } : {}),
  });
  const service = module.exports as typeof import("../services/playerQuietService");
  return { service, window, document, urls, storageCalls: () => storageCalls,
    emit(name: string, detail?: unknown) { const event = new Event(name); if (detail !== undefined) Object.defineProperty(event, "detail", { value: detail }); window.dispatchEvent(event); },
    visibility(value: string) { document.visibilityState = value; document.dispatchEvent(new Event("visibilitychange")); },
  };
}

describe("temporary player quiet leases", () => {
  it("resets on player scope replacement and rejects stale handles and disposal", () => {
    const h = setup();
    const changes: boolean[] = [];
    const unsubscribe = h.service.subscribePlayerQuiet(() => changes.push(h.service.isPlayerQuiet()));
    const old = h.service.acquirePlayerQuiet("world-a:source-a");
    old.setQuiet(true);
    assert.equal(h.service.isPlayerQuiet(), true);
    const current = h.service.acquirePlayerQuiet("world-a:source-b");
    assert.equal(h.service.isPlayerQuiet(), false);
    current.setQuiet(true);
    old.setQuiet(false); old.dispose();
    assert.equal(h.service.isPlayerQuiet(), true);
    current.dispose(); current.setQuiet(true); current.dispose();
    assert.equal(h.service.isPlayerQuiet(), false);
    assert.deepEqual(changes, [true, false, true, false]);
    unsubscribe();
    assert.equal(h.storageCalls(), 0);
  });

  it("shares a bounded current scope without a stale lease disabling another owner", () => {
    const h = setup();
    const first = h.service.acquirePlayerQuiet("world:source");
    const second = h.service.acquirePlayerQuiet("world:source");
    first.setQuiet(true); second.setQuiet(true); first.dispose();
    assert.equal(h.service.isPlayerQuiet(), true);
    second.setQuiet(false);
    assert.equal(h.service.isPlayerQuiet(), false);
    second.setQuiet(true);
    const more = Array.from({ length: 8 }, () => h.service.acquirePlayerQuiet("world:source"));
    assert.equal(h.service.isPlayerQuiet(), false, "evicted owner cannot leave quiet active indefinitely");
    second.setQuiet(true); second.dispose();
    assert.equal(h.service.isPlayerQuiet(), false);
    more[7].setQuiet(true);
    assert.equal(h.service.isPlayerQuiet(), true);
    h.service.acquirePlayerQuiet("").setQuiet(false);
    h.service.acquirePlayerQuiet("x".repeat(2049)).setQuiet(false);
    assert.equal(h.service.isPlayerQuiet(), true);
    for (const lease of more) lease.dispose();
  });

  it("suppresses only while visible and restores the active preference after resume", () => {
    const h = setup();
    const lease = h.service.acquirePlayerQuiet("world:source"); lease.setQuiet(true);
    const count = h.urls.length;
    h.visibility("hidden");
    assert.equal(h.service.isPlayerQuiet(), false);
    assert.equal(h.urls.length, count, "background sends cannot reach a foreground-only bridge");
    h.visibility("visible");
    assert.equal(h.service.isPlayerQuiet(), true);
    assert.match(h.urls.at(-1)!, /enabled=1&token=/);
    h.emit("adse-app-hidden");
    assert.equal(h.service.isPlayerQuiet(), false, "native background wins even before DOM visibility changes");
    h.emit("adse-intro-ready");
    assert.equal(h.service.isPlayerQuiet(), true);
    h.emit("pagehide"); lease.setQuiet(false); h.emit("pageshow");
    assert.equal(h.service.isPlayerQuiet(), false);
    lease.dispose();
  });

  it("renews the finite native state after token readiness and sends off on final cleanup", () => {
    const h = setup(); h.document.documentElement.dataset.introToken = "";
    const lease = h.service.acquirePlayerQuiet("world:source"); lease.setQuiet(true);
    assert.equal(h.service.isPlayerQuiet(), true);
    assert.deepEqual(h.urls, []);
    h.document.documentElement.dataset.introToken = "b".repeat(32); h.emit("adse-intro-ready");
    assert.equal(h.urls.at(-1), `adse://player-quiet?enabled=1&token=${"b".repeat(32)}`);
    const count = h.urls.length; lease.setQuiet(true);
    assert.equal(h.urls.length, count, "unchanged local state does not repeat bridge commands");
    h.document.documentElement.dataset.introToken = "c".repeat(32); h.emit("adse-intro-ready");
    assert.equal(h.urls.at(-1), `adse://player-quiet?enabled=1&token=${"c".repeat(32)}`);
    lease.dispose();
    assert.equal(h.urls.at(-1), `adse://player-quiet?enabled=0&token=${"c".repeat(32)}`);
    for (const value of h.urls) assert.deepEqual([...new URL(value).searchParams.keys()], ["enabled", "token"]);
    assert.equal(h.storageCalls(), 0);
  });

  it("accepts only the current visible native boolean toggle and keeps it local", () => {
    const h = setup(); const lease = h.service.acquirePlayerQuiet("world:source");
    for (const detail of [{ quiet: "true" }, { quiet: true, room: "other" }, [], null, { enabled: true }]) h.emit("adse-player-quiet", detail);
    assert.equal(h.service.isPlayerQuiet(), false);
    h.emit("adse-player-quiet", { quiet: true });
    assert.equal(h.service.isPlayerQuiet(), true);
    h.visibility("hidden"); h.emit("adse-player-quiet", { quiet: false }); h.visibility("visible");
    assert.equal(h.service.isPlayerQuiet(), true, "hidden stale native toggles are ignored");
    h.emit("adse-player-quiet", { quiet: false });
    assert.equal(h.service.isPlayerQuiet(), false);
    lease.dispose(); h.emit("adse-player-quiet", { quiet: true });
    assert.equal(h.service.isPlayerQuiet(), false);
    assert.equal(h.storageCalls(), 0);
  });

  it("keeps browser quiet useful while old runtimes and malformed nonces emit no native command", () => {
    const h = setup(); h.window.navigator.userAgent = "Chrome/140";
    const lease = h.service.acquirePlayerQuiet("world:source"); lease.setQuiet(true);
    assert.equal(h.service.usePlayerQuiet(), true);
    for (const userAgent of ["ADSEAndroid/2.9", "ADSEAndroid/2.10-beta"]) {
      h.window.navigator.userAgent = userAgent; h.emit("adse-intro-ready");
    }
    h.window.navigator.userAgent = "ADSEAndroid/2.10";
    for (const token of ["A".repeat(32), "a".repeat(31), `${"a".repeat(32)}&enabled=0`]) {
      h.document.documentElement.dataset.introToken = token; h.emit("adse-intro-ready");
    }
    assert.deepEqual(h.urls, []);
    lease.dispose();
    const server = setup(false);
    const serverLease = server.service.acquirePlayerQuiet("world:source"); serverLease.setQuiet(true);
    assert.equal(server.service.isPlayerQuiet(), false); serverLease.dispose();
  });
});
