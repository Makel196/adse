import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { THEME_MODE_STORAGE_KEY, normalizeThemeMode, resolveTheme } from "./themeMode";
import { getThemeSettings, initializeTheme, setThemeMode, subscribeThemeSettings } from "../services/themeService";

describe("device appearance", () => {
  it("invalid or absent preferences follow the system", () => {
    for (const value of [null, undefined, "", "bad", {}, '{"mode":"dark"}']) {
      assert.equal(normalizeThemeMode(value), "system");
    }
    assert.equal(normalizeThemeMode("light"), "light");
    assert.equal(normalizeThemeMode("dark"), "dark");
    assert.equal(normalizeThemeMode("system"), "system");
  });

  it("an explicit choice wins over the device setting", () => {
    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("system", false), "light");
  });

  it("applies the stored choice before the app starts, including restricted storage", () => {
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
    assert(script);
    for (const sample of [
      { saved: "light", osDark: true, expected: "light", mode: "light" },
      { saved: "dark", osDark: false, expected: "dark", mode: "dark" },
      { saved: null, osDark: true, expected: "dark", mode: "system" },
      { saved: "invalid", osDark: false, expected: "light", mode: "system" },
      { saved: null, osDark: true, expected: "dark", mode: "system", blocked: true },
      { saved: null, osDark: false, expected: "dark", mode: "system", nativeDark: "true", host: "2.0" },
      { saved: "light", osDark: true, expected: "light", mode: "light", nativeDark: "true", host: "2.0" },
      { saved: null, osDark: false, expected: "light", mode: "system", nativeDark: "true", host: "1.0" },
    ]) {
      const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
      if (sample.nativeDark) root.dataset.systemDark = sample.nativeDark;
      const meta: Record<string, string> = {};
      let nativeChanged: ((event: { detail: { dark: unknown } }) => void) | undefined;
      vm.runInNewContext(script, {
        localStorage: { getItem: (key: string) => {
          assert.equal(key, THEME_MODE_STORAGE_KEY);
          if (sample.blocked) throw new Error("blocked storage");
          return sample.saved;
        } },
        window: {
          navigator: { userAgent: sample.host ? `Android ADSEAndroid/${sample.host}` : "Browser" },
          matchMedia: () => ({ matches: sample.osDark }),
          addEventListener: (_event: string, listener: typeof nativeChanged) => { nativeChanged = listener; },
        },
        document: { documentElement: root, querySelector: () => ({ setAttribute: (key: string, value: string) => { meta[key] = value; } }) },
      });
      assert.equal(root.dataset.theme, sample.expected);
      assert.equal(root.dataset.themeMode, sample.mode);
      assert.equal(root.style.colorScheme, sample.expected);
      assert.equal(meta.content, sample.expected === "dark" ? "#1B151E" : "#FFF8F5");
      if (sample.host === "2.0") {
        nativeChanged?.({ detail: { dark: "false" } });
        assert.equal(root.dataset.theme, sample.expected);
        nativeChanged?.({ detail: { dark: false } });
        assert.equal(root.dataset.theme, sample.mode === "system" ? "light" : sample.expected);
      }
    }
  });

  it("keeps the device theme live, isolated from account storage and safe for old Android hosts", () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    let dark = true;
    let systemChanged: (() => void) | undefined;
    let storageChanged: ((event: { key: string | null; newValue: string | null }) => void) | undefined;
    let nativeSystemChanged: ((event: { detail: { dark: unknown } }) => void) | undefined;
    let blocksStorage = false;
    const stored = new Map<string, string>([[THEME_MODE_STORAGE_KEY, "bad"]]);
    const writtenKeys: string[] = [];
    const nativeMessages: string[] = [];
    const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
    const attributes: Record<string, string> = {};
    const mockWindow = {
      navigator: { userAgent: "Android ADSEAndroid/2.0" },
      matchMedia: () => ({
        get matches() { return dark; },
        addEventListener: (_event: string, listener: () => void) => { systemChanged = listener; },
      }),
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (blocksStorage) throw new Error("private mode");
          writtenKeys.push(key);
          stored.set(key, value);
        },
      },
      addEventListener: (event: string, listener: unknown) => {
        if (event === "storage") storageChanged = listener as typeof storageChanged;
        if (event === "adse-system-theme") nativeSystemChanged = listener as typeof nativeSystemChanged;
      },
      location: { assign: (uri: string) => nativeMessages.push(uri) },
    };
    Object.defineProperty(globalThis, "window", { value: mockWindow, configurable: true });
    Object.defineProperty(globalThis, "document", { value: {
      documentElement: root,
      querySelector: () => ({ setAttribute: (name: string, value: string) => { attributes[name] = value; } }),
    }, configurable: true });
    try {
      const first = initializeTheme();
      assert.deepEqual(first, { mode: "system", resolved: "dark" });
      assert.equal(getThemeSettings(), first);
      assert.equal(root.dataset.theme, "dark");
      assert.equal(attributes.content, "#1B151E");
      assert.equal(root.style.colorScheme, "dark");
      assert.equal(nativeMessages[0], "adse://theme?mode=system&resolved=dark");
      let updates = 0;
      const unsubscribe = subscribeThemeSettings(() => { updates += 1; });
      // Native OS light must beat a WebView reporting its own dark app theme.
      nativeSystemChanged?.({ detail: { dark: false } });
      assert.deepEqual(getThemeSettings(), { mode: "system", resolved: "light" });
      systemChanged?.();
      assert.equal(getThemeSettings().resolved, "light");
      nativeSystemChanged?.({ detail: { dark: "true" } });
      assert.equal(root.dataset.systemDark, "false");
      setThemeMode("light");
      assert.deepEqual(getThemeSettings(), { mode: "light", resolved: "light" });
      assert.equal(attributes.content, "#FFF8F5");
      nativeSystemChanged?.({ detail: { dark: true } });
      assert.deepEqual(getThemeSettings(), { mode: "light", resolved: "light" });
      dark = false;
      systemChanged?.();
      assert.equal(getThemeSettings().mode, "light");
      setThemeMode("system");
      assert.equal(getThemeSettings().resolved, "dark");
      // App-level media light no longer overrides the native OS dark signal.
      systemChanged?.();
      assert.equal(getThemeSettings().resolved, "dark");
      dark = true;
      systemChanged?.();
      assert.deepEqual(getThemeSettings(), { mode: "system", resolved: "dark" });
      nativeSystemChanged?.({ detail: { dark: false } });
      assert.equal(getThemeSettings().resolved, "light");
      mockWindow.navigator.userAgent = "Android ADSEAndroid/1.0";
      nativeSystemChanged?.({ detail: { dark: true } });
      assert.equal(root.dataset.systemDark, "false");
      systemChanged?.();
      assert.equal(getThemeSettings().resolved, "dark");
      mockWindow.navigator.userAgent = "Android ADSEAndroid/2.0";
      nativeSystemChanged?.({ detail: { dark: false } });
      storageChanged?.({ key: "supabase-auth-session", newValue: "light" });
      assert.equal(getThemeSettings().resolved, "light");
      storageChanged?.({ key: THEME_MODE_STORAGE_KEY, newValue: "light" });
      assert.equal(getThemeSettings().resolved, "light");
      storageChanged?.({ key: null, newValue: null });
      assert.equal(getThemeSettings().mode, "system");
      assert.equal(getThemeSettings().resolved, "light");
      blocksStorage = true;
      setThemeMode("dark");
      assert.equal(getThemeSettings().mode, "dark");
      const nativeCount = nativeMessages.length;
      mockWindow.navigator.userAgent = "Android ADSEAndroid/1.0";
      setThemeMode("light");
      assert.equal(nativeMessages.length, nativeCount);
      assert(writtenKeys.every((key) => key === THEME_MODE_STORAGE_KEY));
      assert(updates >= 6);
      unsubscribe();
    } finally {
      if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
