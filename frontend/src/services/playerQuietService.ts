import { useSyncExternalStore } from "react";
import { nativeAtLeast } from "./nativePlayerRuntime";

interface QuietLease { scope: string; quiet: boolean }
const MAX_LEASES = 8;
const leases = new Map<symbol, QuietLease>();
const listeners = new Set<() => void>();
let scope: string | null = null;
let snapshot = false;
let nativeHidden = false;
let attached = false;
let lastNative: string | null = null;

function visible(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "visible" && !nativeHidden;
}

function syncNative(): void {
  if (!visible() || typeof window === "undefined" || !nativeAtLeast(window.navigator.userAgent, 10)) { lastNative = null; return; }
  const token = document.documentElement.dataset.introToken;
  if (!token || !/^[a-f0-9]{32}$/.test(token)) { lastNative = null; return; }
  const request = `${token}:${snapshot ? 1 : 0}`;
  if (lastNative === request) return;
  try {
    window.location.href = `adse://player-quiet?enabled=${snapshot ? 1 : 0}&token=${token}`;
    lastNative = request;
  } catch { lastNative = null; }
}

function update(): void {
  const next = visible() && [...leases.values()].some(lease => lease.quiet);
  if (next !== snapshot) {
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }
  syncNative();
}

function hide(): void { nativeHidden = true; update(); }
function restore(): void {
  if (typeof document !== "undefined" && document.visibilityState === "visible") nativeHidden = false;
  lastNative = null;
  update();
}
function visibilityChanged(): void { nativeHidden = document.visibilityState !== "visible"; update(); }
function nativeQuiet(event: Event): void {
  const detail: unknown = (event as CustomEvent<unknown>).detail;
  if (!visible() || !leases.size || !detail || typeof detail !== "object" || Array.isArray(detail) ||
    Object.keys(detail).length !== 1 || !Object.hasOwn(detail, "quiet") || typeof (detail as { quiet?: unknown }).quiet !== "boolean") return;
  for (const lease of leases.values()) lease.quiet = (detail as { quiet: boolean }).quiet;
  update();
}

function attach(): void {
  if (attached || typeof window === "undefined" || typeof document === "undefined") return;
  attached = true;
  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("adse-app-hidden", hide);
  window.addEventListener("pagehide", hide);
  window.addEventListener("adse-intro-ready", restore);
  window.addEventListener("pageshow", restore);
  window.addEventListener("focus", restore);
  window.addEventListener("adse-player-quiet", nativeQuiet);
}
function detachUnused(): void {
  if (!attached || leases.size || listeners.size) return;
  document.removeEventListener("visibilitychange", visibilityChanged);
  window.removeEventListener("adse-app-hidden", hide);
  window.removeEventListener("pagehide", hide);
  window.removeEventListener("adse-intro-ready", restore);
  window.removeEventListener("pageshow", restore);
  window.removeEventListener("focus", restore);
  window.removeEventListener("adse-player-quiet", nativeQuiet);
  attached = false; nativeHidden = false; lastNative = null;
}

export function isPlayerQuiet(): boolean { return snapshot && visible(); }
export function subscribePlayerQuiet(listener: () => void): () => void {
  listeners.add(listener); attach();
  return () => { listeners.delete(listener); detachUnused(); };
}
export function usePlayerQuiet(): boolean {
  return useSyncExternalStore(subscribePlayerQuiet, isPlayerQuiet, () => false);
}

/** A lease belongs to the current visible player only; no preference is persisted. */
export function acquirePlayerQuiet(scopeKey: string): { setQuiet(quiet: boolean): void; dispose(): void } {
  if (typeof scopeKey !== "string" || !scopeKey || scopeKey.length > 2048)
    return { setQuiet() {}, dispose() {} };
  if (scope !== scopeKey) { leases.clear(); scope = scopeKey; }
  if (leases.size >= MAX_LEASES) leases.delete(leases.keys().next().value!);
  const id = Symbol();
  const lease: QuietLease = { scope: scopeKey, quiet: false };
  leases.set(id, lease); attach(); update();
  return {
    setQuiet(quiet: boolean) {
      if (typeof quiet !== "boolean" || leases.get(id) !== lease || scope !== lease.scope) return;
      lease.quiet = quiet; update();
    },
    dispose() {
      if (leases.get(id) !== lease) return;
      leases.delete(id);
      if (!leases.size) scope = null;
      update(); detachUnused();
    },
  };
}
