import { getSoundSettings, scheduleSoundCue, subscribeSoundSettings } from "./soundService";

const MASTER_LEVEL = 0.18;
const TOKEN = /^[a-f0-9]{32}$/;

function nativeIntroHost(userAgent: string): boolean {
  const runtime = /\bADSEAndroid\/(\d+(?:\.\d+)*)(?=[\s;()]|$)/i.exec(userAgent)?.[1];
  if (!runtime) return false;
  const parts = runtime.split(".").map(Number);
  return parts.every(Number.isSafeInteger) && (parts[0] > 2 || parts[0] === 2 && (parts[1] ?? 0) >= 3);
}

/** A finite entrance cue, independent from the audio context used by buttons. */
export function startSplashSound({ durationMs }: { durationMs: number }): () => void {
  if (typeof window === "undefined" || typeof document === "undefined" ||
    !Number.isFinite(durationMs) || durationMs <= 0 || document.visibilityState !== "visible") return () => {};
  const initial = getSoundSettings();
  if (!initial.enabled || initial.volume <= 0) return () => {};

  const native = nativeIntroHost(window.navigator.userAgent);
  const deadline = performance.now() + durationMs;
  let active = true;
  let ready = false;
  let played = false;
  let playedToken: string | null = null;
  let audio: AudioContext | null = null;
  let master: GainNode | null = null;
  let playback: ReturnType<typeof scheduleSoundCue> | null = null;
  let firstTimer: ReturnType<typeof setTimeout> | null = null;
  let endTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe = () => {};

  const token = () => document.documentElement.dataset.introToken;
  const eligible = () => {
    if (!active) return false;
    const settings = getSoundSettings();
    if (document.visibilityState !== "visible" || performance.now() + 100 >= deadline ||
      !settings.enabled || settings.volume <= 0) {
      stop();
      return false;
    }
    return ready;
  };

  function stop() {
    if (!active) return;
    active = false;
    if (firstTimer !== null) clearTimeout(firstTimer);
    if (endTimer !== null) clearTimeout(endTimer);
    unsubscribe();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", stop);
    window.removeEventListener("adse-app-hidden", stop);
    window.removeEventListener("adse-intro-ready", playNative);
    window.removeEventListener("click", onGesture, true);
    window.removeEventListener("touchend", onGesture, true);
    if (playedToken && token() === playedToken) {
      try { window.location.href = `adse://intro?action=stop&token=${playedToken}`; } catch { /* Host may already be gone. */ }
    }
    try { playback?.stop(); } catch { /* A closed context is already silent. */ }
    playback = null;
    try { master?.disconnect(); } catch { /* Already disconnected. */ }
    master = null;
    const owned = audio;
    audio = null;
    if (owned && owned.state !== "closed") {
      try { void owned.close().catch(() => undefined); } catch { /* Unsupported/closed context. */ }
    }
  }

  function playNative() {
    if (!eligible()) return;
    const nonce = token();
    if (!nonce || !TOKEN.test(nonce) || nonce === playedToken) return;
    const settings = getSoundSettings();
    const volume = Math.round(settings.volume * 100);
    if (volume < 1) return;
    try {
      window.location.href = `adse://intro?action=play&theme=${settings.theme}&volume=${volume}&token=${nonce}`;
      playedToken = nonce;
      played = true;
    } catch { /* Native hosts must not fall back to a duplicate WebAudio cue. */ }
  }

  function playBrowser() {
    if (played || !eligible()) return;
    try {
      if (!audio) {
        const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return;
        audio = new Audio({ latencyHint: "interactive" });
        master = audio.createGain();
        master.connect(audio.destination);
      }
      const current = audio;
      const playIfRunning = () => {
        if (played || !eligible() || audio !== current || current.state !== "running" || !master) return;
        const settings = getSoundSettings();
        master.gain.value = MASTER_LEVEL * settings.volume;
        playback = scheduleSoundCue(current, master, "intro", settings.theme, current.currentTime + 0.008);
        played = true;
      };
      if (current.state === "running") playIfRunning();
      else if (current.state !== "closed") void current.resume().then(playIfRunning).catch(() => undefined);
    } catch { /* A later real gesture may recover an interrupted mobile context. */ }
  }

  function onGesture(event: Event) {
    if (!event.isTrusted || (event.type === "click" && "button" in event && event.button !== 0)) return;
    playBrowser();
  }
  function onVisibility() {
    if (document.visibilityState !== "visible") stop();
  }

  unsubscribe = subscribeSoundSettings(() => {
    const settings = getSoundSettings();
    if (!settings.enabled || settings.volume <= 0) stop();
    else if (master) master.gain.value = MASTER_LEVEL * settings.volume;
  });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", stop);
  window.addEventListener("adse-app-hidden", stop);
  if (native) window.addEventListener("adse-intro-ready", playNative);
  else {
    window.addEventListener("click", onGesture, true);
    window.addEventListener("touchend", onGesture, true);
  }
  endTimer = setTimeout(stop, durationMs);
  // StrictMode can immediately clean up its first effect setup. It must not
  // consume the native host's one-play allowance or start a discarded context.
  firstTimer = setTimeout(() => {
    ready = true;
    if (native) playNative();
    else playBrowser();
  }, 0);
  return stop;
}
