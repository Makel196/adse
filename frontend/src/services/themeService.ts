import {
  THEME_BACKGROUND,
  THEME_MODE_STORAGE_KEY,
  normalizeThemeMode,
  resolveTheme,
  type ResolvedTheme,
  type ThemeMode,
} from "../utils/themeMode";

export type { ThemeMode, ResolvedTheme } from "../utils/themeMode";

export interface ThemeSettings {
  mode: ThemeMode;
  resolved: ResolvedTheme;
}

let settings: Readonly<ThemeSettings> | null = null;
let browserListenersAttached = false;
let systemQuery: MediaQueryList | null = null;
let lastNativeTheme: string | null = null;
const listeners = new Set<() => void>();

function nativeThemeHost(): boolean {
  return typeof window !== "undefined" && /ADSEAndroid\/2\./i.test(window.navigator.userAgent);
}

function prefersDark(): boolean {
  if (nativeThemeHost() && typeof document !== "undefined") {
    const nativeDark = document.documentElement.dataset.systemDark;
    if (nativeDark === "true" || nativeDark === "false") return nativeDark === "true";
  }
  try {
    return systemQuery?.matches ?? window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function applyTheme(next: ThemeSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = next.resolved;
  root.dataset.themeMode = next.mode;
  root.style.colorScheme = next.resolved;
  root.style.backgroundColor = THEME_BACKGROUND[next.resolved];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_BACKGROUND[next.resolved]);

  // Version 2 hosts consume this finite theme message without navigating the page.
  if (nativeThemeHost()) {
    const nativeTheme = `${next.mode}:${next.resolved}`;
    if (lastNativeTheme !== nativeTheme) {
      lastNativeTheme = nativeTheme;
      try {
        window.location.assign(`adse://theme?mode=${next.mode}&resolved=${next.resolved}`);
      } catch {
        // The web theme remains available if an interrupted host cannot receive it.
      }
    }
  }
}

function updateSnapshot(mode: ThemeMode): Readonly<ThemeSettings> {
  const resolved = resolveTheme(mode, prefersDark());
  if (settings?.mode === mode && settings.resolved === resolved) return settings;
  settings = Object.freeze({ mode, resolved });
  applyTheme(settings);
  for (const listener of listeners) listener();
  return settings;
}

function attachBrowserListeners(): void {
  if (browserListenersAttached || typeof window === "undefined") return;
  browserListenersAttached = true;
  try {
    systemQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (settings?.mode === "system") updateSnapshot("system");
    };
    if (typeof systemQuery.addEventListener === "function") systemQuery.addEventListener("change", onSystemChange);
    else systemQuery.addListener(onSystemChange);
  } catch {
    // An explicit light/dark preference still works without system-theme support.
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_MODE_STORAGE_KEY && event.key !== null) return;
    updateSnapshot(normalizeThemeMode(event.newValue));
  });
  if (nativeThemeHost()) {
    window.addEventListener("adse-system-theme", (event) => {
      if (!nativeThemeHost()) return;
      const dark = (event as CustomEvent<{ dark?: unknown }>).detail?.dark;
      if (typeof dark !== "boolean") return;
      document.documentElement.dataset.systemDark = String(dark);
      if (settings?.mode === "system") updateSnapshot("system");
    });
  }
}

/** Call before React renders so all surfaces start in the same device theme. */
export function initializeTheme(): Readonly<ThemeSettings> {
  attachBrowserListeners();
  if (!settings) {
    let stored: unknown;
    try {
      stored = window.localStorage.getItem(THEME_MODE_STORAGE_KEY);
    } catch {
      stored = null;
    }
    updateSnapshot(normalizeThemeMode(stored));
  }
  return settings!;
}

export function getThemeSettings(): Readonly<ThemeSettings> {
  return initializeTheme();
}

export function setThemeMode(mode: ThemeMode): void {
  initializeTheme();
  const next = updateSnapshot(normalizeThemeMode(mode));
  try {
    window.localStorage.setItem(THEME_MODE_STORAGE_KEY, next.mode);
  } catch {
    // Private-storage restrictions do not prevent changing this session's theme.
  }
}

export function subscribeThemeSettings(listener: () => void): () => void {
  initializeTheme();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
