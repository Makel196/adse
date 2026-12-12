import {
  getSoundDuration,
  getSoundNotes,
  getSoundPriority,
  normalizeSoundSettings,
  type SoundCue,
  type SoundSettings,
  type SoundTheme,
} from "../utils/soundTheme";

export type { SoundCue, SoundSettings, SoundTheme } from "../utils/soundTheme";

const SETTINGS_KEY = "adse_sound_settings_v1";
const MASTER_LEVEL = 0.18;
const MAX_OVERLAPPING_CUES = 2;

let settings: Readonly<SoundSettings> | null = null;
const listeners = new Set<() => void>();
let browserListenersAttached = false;
let context: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;
let resuming: Promise<void> | null = null;
let resumeAttempt = 0;
let generation = 0;
let pendingCue: { cue: SoundCue; time: number; generation: number } | null =
  null;
const lastPlayed = new Map<SoundCue, number>();
let lastAccepted: { cue: SoundCue; time: number } | null = null;

interface Playback {
  duration: number;
  stop: () => void;
}

interface ActivePlayback {
  cue: SoundCue;
  time: number;
  playback: Playback;
  timer: ReturnType<typeof setTimeout>;
}

const active = new Set<ActivePlayback>();

function visible(): boolean {
  return (
    typeof document === "undefined" || document.visibilityState !== "hidden"
  );
}

function now(): number {
  return typeof performance === "undefined" ? Date.now() : performance.now();
}

function announce(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A subscriber must never interrupt a user action or other subscribers.
    }
  }
}

function attachBrowserListeners(): void {
  if (browserListenersAttached || typeof window === "undefined") return;
  browserListenersAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== SETTINGS_KEY && event.key !== null) return;
    try {
      settings = Object.freeze(
        normalizeSoundSettings(
          event.newValue ? JSON.parse(event.newValue) : {},
        ),
      );
      if (!settings.enabled || settings.volume === 0) stopSounds();
      refreshVolume();
      announce();
    } catch {
      // Ignore corrupt settings written by a different tab.
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (visible()) return;
    stopSounds();
    if (context && context.state !== "closed") {
      void context.suspend().catch(() => undefined);
    }
  });
}

export function getSoundSettings(): SoundSettings {
  if (!settings) {
    let stored: unknown;
    try {
      stored = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
    } catch {
      stored = null;
    }
    settings = Object.freeze(normalizeSoundSettings(stored));
  }
  attachBrowserListeners();
  return settings;
}

function refreshVolume(): void {
  if (!master || !context || context.state === "closed") return;
  const current = getSoundSettings();
  try {
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(
      current.enabled ? current.volume * MASTER_LEVEL : 0,
      context.currentTime,
      0.008,
    );
  } catch {
    // Browsers can interrupt an audio graph when the phone changes audio route.
  }
}

export function updateSoundSettings(
  patch: Partial<SoundSettings>,
): SoundSettings {
  const current = getSoundSettings();
  settings = Object.freeze(
    normalizeSoundSettings({ ...current, ...patch }, current),
  );
  if (!settings.enabled || settings.volume === 0) stopSounds();
  refreshVolume();
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Settings still work for this session if storage is unavailable.
  }
  announce();
  return settings;
}

export function subscribeSoundSettings(listener: () => void): () => void {
  listeners.add(listener);
  attachBrowserListeners();
  return () => listeners.delete(listener);
}

function enabled(): boolean {
  const current = getSoundSettings();
  return current.enabled && current.volume > 0 && visible();
}

/** Called only from a trusted pointer/key gesture by the application. */
export function unlockSounds(): void {
  if (!enabled() || typeof window === "undefined") return;
  try {
    if (!context || context.state === "closed") {
      if (context) stopSounds();
      const AudioContextClass =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return;
      context = new AudioContextClass({ latencyHint: "interactive" });
      const createdContext = context;
      context.addEventListener("statechange", () => {
        if (context === createdContext && createdContext.state !== "running") {
          // Phone calls/audio-route interruptions must not replay an old cue later.
          stopSounds();
        }
      });
      master = context.createGain();
      master.gain.value = getSoundSettings().volume * MASTER_LEVEL;
      master.connect(context.destination);
    }
    unlocked = true;
    if (context.state === "running") return;
    const thisContext = context;
    const thisGeneration = generation;
    const thisAttempt = ++resumeAttempt;
    // A touch pointerdown can leave resume pending before activation. Retry from
    // the next trusted gesture instead of letting that promise lock audio forever.
    resuming = null;
    const attempt = thisContext.resume();
    resuming = attempt;
    void attempt
      .then(() => {
        if (
          thisAttempt !== resumeAttempt ||
          thisContext !== context ||
          thisContext.state !== "running" ||
          thisGeneration !== generation
        )
          return;
        const queued = pendingCue;
        pendingCue = null;
        if (
          queued &&
          queued.generation === generation &&
          now() - queued.time < 500 &&
          enabled()
        ) {
          schedule(queued.cue);
        }
      })
      .catch(() => {
        if (thisAttempt === resumeAttempt) pendingCue = null;
      })
      .finally(() => {
        if (thisAttempt === resumeAttempt) resuming = null;
      });
  } catch {
    pendingCue = null;
    resuming = null;
  }
}

/**
 * Shared live/offline renderer: two sine partials, a soft attack and a short felt
 * decay. It has no timer, storage, or user-gesture dependency when rendered offline.
 */
export function scheduleSoundCue(
  audio: BaseAudioContext,
  destination: AudioNode,
  cue: SoundCue,
  theme: SoundTheme,
  when = audio.currentTime,
  level = 1,
): Playback {
  const notes = getSoundNotes(cue, theme);
  const duration = getSoundDuration(cue, theme);
  const output = audio.createGain();
  output.gain.value = Math.max(0, Math.min(1, level));
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = theme === "moonlight" ? 1800 : 3600;
  filter.Q.value = 0.35;
  output.connect(filter);
  filter.connect(destination);
  const oscillators: OscillatorNode[] = [];
  const gains: GainNode[] = [];
  let remaining = notes.length * 2;
  let disposed = false;
  const disconnect = () => {
    if (disposed) return;
    disposed = true;
    for (const node of [...oscillators, ...gains, output, filter]) {
      try {
        node.disconnect();
      } catch {
        // A stopped/interrupted context can already have disconnected its graph.
      }
    }
  };

  for (const note of notes) {
    const start = Math.max(audio.currentTime, when + note.offset);
    const end = start + note.duration;
    for (const [harmonic, amplitude] of [
      [1, 1],
      [2.002, theme === "moonlight" ? 0.08 : 0.16],
    ]) {
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note.frequency * harmonic;
      const peak = Math.max(0.00001, note.velocity * amplitude);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + 0.009);
      envelope.gain.exponentialRampToValueAtTime(
        Math.max(0.00001, peak * 0.22),
        start + note.duration * 0.6,
      );
      envelope.gain.exponentialRampToValueAtTime(0.00001, end - 0.008);
      envelope.gain.linearRampToValueAtTime(0, end);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillators.push(oscillator);
      gains.push(envelope);
      oscillator.onended = () => {
        remaining -= 1;
        if (remaining <= 0) disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end + 0.003);
    }
  }
  if (remaining === 0) disconnect();
  return {
    duration,
    stop() {
      if (disposed) return;
      try {
        const time = audio.currentTime;
        if (audio.state !== "running") {
          for (const oscillator of oscillators) oscillator.stop(time);
          disconnect();
          return;
        }
        output.gain.cancelScheduledValues(time);
        output.gain.setValueAtTime(output.gain.value, time);
        output.gain.linearRampToValueAtTime(0, time + 0.008);
        for (const oscillator of oscillators) {
          oscillator.stop(time + 0.01);
        }
      } catch {
        disconnect();
      }
    },
  };
}

function removePlayback(item: ActivePlayback): void {
  clearTimeout(item.timer);
  item.playback.stop();
  active.delete(item);
}

function schedule(cue: SoundCue): boolean {
  if (!context || !master || context.state !== "running" || !enabled())
    return false;
  const time = now();
  const repeated = lastPlayed.get(cue);
  if (repeated !== undefined && time - repeated < (cue === "turn" ? 65 : 110))
    return false;
  if (lastAccepted && time - lastAccepted.time < 75) {
    if (getSoundPriority(cue) <= getSoundPriority(lastAccepted.cue))
      return false;
    // A meaningful action replaces the quiet generic tap from the same gesture.
    for (const item of active) {
      if (time - item.time < 100) removePlayback(item);
    }
  }
  while (active.size >= MAX_OVERLAPPING_CUES) {
    const oldest = active.values().next().value as ActivePlayback | undefined;
    if (!oldest) break;
    removePlayback(oldest);
  }
  try {
    const playback = scheduleSoundCue(
      context,
      master,
      cue,
      getSoundSettings().theme,
      context.currentTime + 0.008,
    );
    const item: ActivePlayback = {
      cue,
      time,
      playback,
      timer: setTimeout(
        () => active.delete(item),
        (playback.duration + 0.08) * 1000,
      ),
    };
    active.add(item);
    lastPlayed.set(cue, time);
    lastAccepted = { cue, time };
    return true;
  } catch {
    return false;
  }
}

/** Returns false when muted, hidden, unsupported or not unlocked by a gesture. */
export function playSound(cue: SoundCue): boolean {
  if (!enabled() || !unlocked || !context) return false;
  if (context.state === "running") return schedule(cue);
  if (resuming) {
    if (
      !pendingCue ||
      pendingCue.generation !== generation ||
      now() - pendingCue.time >= 500 ||
      getSoundPriority(cue) >= getSoundPriority(pendingCue.cue)
    ) {
      pendingCue = { cue, time: now(), generation };
    }
    return true;
  }
  return false;
}

export function stopSounds(): void {
  generation += 1;
  resumeAttempt += 1;
  resuming = null;
  pendingCue = null;
  lastAccepted = null;
  lastPlayed.clear();
  for (const item of active) removePlayback(item);
}
