import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createManualUpdateFlow, nativePackageUpdateReady, parseNativePackageUpdate, requestNativePackageUpdate,
  type NativePackageUpdate,
} from "../services/nativeUpdateService";
import type { UpdateCheckResult } from "../services/updateService";

const result = (hasUpdate = true): UpdateCheckResult => ({
  status: "success", error: null, hasUpdate, currentVersion: "2.6.0", currentBuildId: "old",
  remote: { version: "2.6.1", buildId: "new", builtAt: "2026-12-12T12:00:00Z" },
});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
};
function harness(native = true) {
  const calls: string[] = [];
  const states: NativePackageUpdate[] = [];
  const web = deferred<UpdateCheckResult>();
  let now = 0;
  let nextTimer = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const flow = createManualUpdateFlow({
    native, requestNative: (action) => { calls.push(`native:${action}`); return true; },
    checkWeb: () => { calls.push("web:check"); return web.promise; },
    applyWeb: async () => { calls.push("web:apply"); return true; },
    onWebResult: () => calls.push("web:result"), onChecking: () => {}, onNative: (state) => states.push(state),
    setTimer: ((callback: () => void, delay: number) => { const id = ++nextTimer; timers.set(id, { at: now + delay, callback }); return id; }) as typeof setTimeout,
    clearTimer: ((id: number) => timers.delete(id)) as unknown as typeof clearTimeout,
  });
  return { flow, calls, states, web, advance(milliseconds: number) {
    now += milliseconds;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.callback(); }
  } };
}

describe("manual app update flow", () => {
  it("emits the native check synchronously before web work and waits for its fresh current result", async () => {
    const h = harness();
    const pending = h.flow.manualCheck();
    assert.deepEqual(h.calls, ["native:check", "web:check"]);
    h.web.resolve(result());
    await pending;
    h.flow.receive({ status: "current" });
    assert.ok(!h.calls.includes("web:apply"), "an old status-only response is not the new check result");
    h.flow.receive({ status: "checking" });
    h.flow.receive({ status: "current", latestVersion: "2.6.0", versionCode: 7 });
    h.flow.receive({ status: "current" });
    assert.equal(h.calls.filter((call) => call === "web:apply").length, 1);
    h.flow.dispose();
  });

  it("joins a native-current result that arrives before the web check without applying early", async () => {
    const h = harness();
    const pending = h.flow.manualCheck();
    h.flow.receive({ status: "checking" });
    h.flow.receive({ status: "current" });
    assert.ok(!h.calls.includes("web:apply"));
    h.web.resolve(result());
    await pending;
    assert.ok(h.calls.includes("web:apply"));
  });

  it("never reloads the web app during APK download, permission or installer confirmation", async () => {
    for (const status of ["downloading", "permission-required", "ready", "installing", "error"] as const) {
      const h = harness();
      const pending = h.flow.manualCheck();
      h.flow.receive({ status: "checking" });
      h.flow.receive({ status, ...(status === "downloading" ? { progress: 40 } : {}) });
      h.web.resolve(result());
      await pending;
      assert.ok(!h.calls.includes("web:apply"), status);
      h.flow.dispose();
    }
  });

  it("keeps passive checks/opening status read-only, but applies an explicitly checked PWA update", async () => {
    const passive = harness();
    passive.flow.status();
    const read = passive.flow.passiveCheck();
    passive.web.resolve(result());
    await read;
    assert.deepEqual(passive.calls, ["native:status", "web:check", "web:result"]);
    const webOnly = harness(false);
    const checked = webOnly.flow.manualCheck();
    webOnly.web.resolve(result());
    await checked;
    assert.deepEqual(webOnly.calls, ["web:check", "web:result", "web:apply"]);
  });

  it("cancels pending automatic web application after backgrounding or disposal", async () => {
    for (const cancel of ["cancel", "dispose"] as const) {
      const h = harness();
      const pending = h.flow.manualCheck();
      h.flow.receive({ status: "checking" });
      h.flow.receive({ status: "current" });
      h.flow[cancel]();
      h.web.resolve(result());
      await pending;
      assert.ok(!h.calls.includes("web:apply"));
    }
  });

  it("opens a prepared installer only from the explicit install action", () => {
    const h = harness();
    h.flow.receive({ status: "permission-required" });
    h.flow.status();
    assert.deepEqual(h.calls, ["native:status"]);
    assert.equal(h.flow.install(), true);
    assert.deepEqual(h.calls, ["native:status", "native:install"]);
    assert.equal(h.states.at(-1)!.status, "installing");
    h.flow.dispose();
  });

  it("bounds an ignored native request and does not apply from its late result", async () => {
    const h = harness();
    const pending = h.flow.manualCheck();
    h.advance(15000);
    assert.equal(h.states.at(-1)!.status, "error");
    h.flow.receive({ status: "current" });
    h.web.resolve(result());
    await pending;
    assert.ok(!h.calls.includes("web:apply"));
  });

  it("ignores malformed status data and bounds progress/version metadata", () => {
    assert.deepEqual(parseNativePackageUpdate({ status: "downloading", progress: 41, latestVersion: "2.6.1", versionCode: 8 }),
      { status: "downloading", progress: 41, latestVersion: "2.6.1", versionCode: 8 });
    for (const value of [null, [], { status: "unknown" }, { status: "downloading", progress: 101 },
      { status: "downloading", progress: NaN }, { status: "error", message: {} }, { status: "current", versionCode: -1 }]) {
      assert.equal(parseNativePackageUpdate(value), null);
    }
  });
});

it("uses only the finite current-page native update URI on a visible capable host", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const urls: string[] = [];
  const window = { navigator: { userAgent: "Android ADSEAndroid/2.6" }, location: { set href(value: string) { urls.push(value); } } };
  const document = { visibilityState: "visible", documentElement: { dataset: { introToken: "a".repeat(32) } } };
  Object.defineProperty(globalThis, "window", { configurable: true, value: window });
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  try {
    assert.equal(nativePackageUpdateReady(), true);
    assert.equal(requestNativePackageUpdate("check"), true);
    assert.equal(urls[0], `adse://update?action=check&token=${"a".repeat(32)}`);
    document.visibilityState = "hidden";
    assert.equal(requestNativePackageUpdate("install"), false);
    document.visibilityState = "visible";
    document.documentElement.dataset.introToken = "A".repeat(32);
    assert.equal(requestNativePackageUpdate("check"), false);
    document.documentElement.dataset.introToken = "a".repeat(32);
    window.navigator.userAgent = "ADSEAndroid/2.5 ADSEDistribution/Play";
    assert.equal(requestNativePackageUpdate("check"), false);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow); else Reflect.deleteProperty(globalThis, "window");
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument); else Reflect.deleteProperty(globalThis, "document");
  }
});

const dialogSource = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/UpdateDialog/UpdateDialog.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-dom"],
  loader: { ".css": "empty" },
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
  plugins: [{ name: "dialog-ui-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\/hooks\/useAppStore$/ }, () => ({ path: "store", namespace: "fixture" }));
    builder.onResolve({ filter: /^@\/components\/molecules\/BottomSheet$/ }, () => ({ path: "sheet", namespace: "fixture" }));
    builder.onResolve({ filter: /^@\/components\/atoms\/Button$/ }, () => ({ path: "button", namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path === "store"
      ? "export function useAppStore(){return globalThis.storeFixture}"
      : args.path === "sheet" ? "import React from 'react'; export function BottomSheet(p){return p.open?React.createElement('div',{role:'dialog'},p.children):null}"
        : "import React from 'react'; export function Button(p){globalThis.buttons.push(p);return React.createElement('button',{disabled:p.disabled},p.children)}" }));
  } }],
})).outputFiles![0].text;

function dialogHarness(userAgent: string, nativePackage: NativePackageUpdate | null = null) {
  const h = harness(userAgent.includes("/2.6"));
  const buttons: { children: string; onClick?: () => void; disabled?: boolean }[] = [];
  const module = { exports: {} as { UpdateDialog: () => React.ReactNode } };
  const scope = vm.createContext({ module, exports: module.exports, require: createRequire(import.meta.url), navigator: { userAgent }, buttons,
    storeFixture: { state: { partnerProfiles: {} }, notify() {}, updates: {
      currentVersion: "2.6.0", checking: false, applying: false, hasUpdate: false,
      remoteInfo: { android: { runtimeVersion: "2.99", version: "2.99.0", versionCode: 99 } },
      checkedAt: null, checkError: null, applyError: null, dialogOpen: true, setDialogOpen() {},
      checkNow: (manual: boolean) => manual ? h.flow.manualCheck() : h.flow.passiveCheck(),
      canInstallPrompt: false, triggerPwaInstall: async () => false, isStandalone: true, isIos: false,
      nativeSupported: userAgent.includes("/2.6"), nativeReady: true, nativePackage,
      nativeBusy: !!nativePackage && ["checking", "downloading", "installing"].includes(nativePackage.status),
      installNativeUpdate: () => h.flow.install(),
    } },
  });
  vm.runInContext(dialogSource, scope);
  const html = renderToStaticMarkup(React.createElement(module.exports.UpdateDialog));
  return { ...h, html, buttons };
}

describe("update dialog UI harness", () => {
  it("wires its native check button directly to the check-before-await flow without an external APK link", async () => {
    const h = dialogHarness("Android ADSEAndroid/2.6");
    h.buttons.find((button) => button.children === "Güncellemeyi Kontrol Et")!.onClick!();
    assert.deepEqual(h.calls, ["native:check", "web:check"]);
    assert.ok(!h.html.includes("releases/latest/download/ADSE.apk"));
    h.web.resolve(result(false));
    h.flow.dispose();
  });

  it("shows actual progress and an explicit permission-resume button", () => {
    const download = dialogHarness("Android ADSEAndroid/2.6", { status: "downloading", progress: 41 });
    assert.ok(download.html.includes('role="progressbar"'));
    assert.ok(download.html.includes('aria-valuenow="41"'));
    assert.ok(download.html.includes("%41"));
    const permission = dialogHarness("Android ADSEAndroid/2.6", { status: "permission-required" });
    permission.buttons.find((button) => button.children === "Kuruluma izin ver ve devam et")!.onClick!();
    assert.deepEqual(permission.calls, ["native:install"]);
  });

  it("keeps one honest manual-upgrade path for old direct hosts and none for Play hosts", () => {
    const legacy = dialogHarness("Android ADSEAndroid/2.5");
    assert.ok(legacy.html.includes("son bir kez"));
    assert.ok(legacy.html.includes("releases/latest/download/ADSE.apk"));
    const play = dialogHarness("Android ADSEAndroid/2.5 ADSEDistribution/Play");
    assert.ok(play.html.includes("Play Store"));
    assert.ok(play.html.includes("https://play.google.com/store/apps/details?id=app.adse.couple"));
    assert.ok(!play.html.includes("releases/latest/download/ADSE.apk"));
  });
});
