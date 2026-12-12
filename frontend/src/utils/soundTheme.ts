export type SoundCue =
  | "tap"
  | "success"
  | "heart"
  | "saving"
  | "note"
  | "celebrate"
  | "error"
  | "turn"
  | "ready"
  | "welcome"
  | "intro"
  | "partnerOnline";

export type SoundTheme = "petal" | "moonlight";

export interface SoundSettings {
  enabled: boolean;
  volume: number;
  theme: SoundTheme;
}

export const DEFAULT_SOUND_SETTINGS: Readonly<SoundSettings> = Object.freeze({
  enabled: true,
  volume: 0.35,
  theme: "petal",
});

export interface SoundNote {
  frequency: number;
  offset: number;
  duration: number;
  velocity: number;
}

type NoteDefinition = readonly [
  midi: number,
  offset: number,
  duration: number,
  velocity: number,
];

/** One original D-major pentatonic family; the quieter controls have shorter tails. */
const CUES: Record<SoundCue, readonly NoteDefinition[]> = {
  tap: [[69, 0, 0.12, 0.4]],
  success: [
    [74, 0, 0.24, 0.52],
    [81, 0.105, 0.32, 0.42],
  ],
  heart: [
    [66, 0, 0.3, 0.46],
    [69, 0.105, 0.34, 0.44],
    [74, 0.23, 0.42, 0.43],
  ],
  saving: [
    [74, 0, 0.22, 0.45],
    [78, 0.075, 0.24, 0.39],
    [81, 0.16, 0.34, 0.42],
  ],
  note: [
    [69, 0, 0.33, 0.43],
    [78, 0.155, 0.43, 0.4],
  ],
  celebrate: [
    [74, 0, 0.26, 0.45],
    [78, 0.09, 0.28, 0.42],
    [81, 0.185, 0.31, 0.41],
    [86, 0.3, 0.4, 0.36],
  ],
  error: [
    [66, 0, 0.24, 0.34],
    [64, 0.13, 0.32, 0.3],
  ],
  turn: [[71, 0, 0.085, 0.16]],
  ready: [[81, 0, 0.24, 0.45]],
  welcome: [
    [62, 0, 0.32, 0.43],
    [69, 0.12, 0.32, 0.38],
    [78, 0.24, 0.34, 0.35],
    [81, 0.36, 0.38, 0.33],
  ],
  intro: [
    [62, 0, 0.22, 0.43],
    [69, 0.12, 0.24, 0.38],
    [78, 0.24, 0.28, 0.35],
    [81, 0.36, 0.34, 0.33],
  ],
  partnerOnline: [
    [74, 0, 0.34, 0.4],
    [78, 0.145, 0.43, 0.36],
  ],
};

export const SOUND_CUES = Object.freeze(Object.keys(CUES) as SoundCue[]);

export function normalizeSoundSettings(
  input: unknown,
  fallback: Readonly<SoundSettings> = DEFAULT_SOUND_SETTINGS,
): SoundSettings {
  const record =
    input !== null && typeof input === "object"
      ? (input as Partial<SoundSettings>)
      : {};
  return {
    enabled:
      typeof record.enabled === "boolean" ? record.enabled : fallback.enabled,
    volume:
      typeof record.volume === "number" && Number.isFinite(record.volume)
        ? Math.max(0, Math.min(1, record.volume))
        : fallback.volume,
    theme:
      record.theme === "petal" || record.theme === "moonlight"
        ? record.theme
        : fallback.theme,
  };
}

/** A fresh immutable-by-convention score, also usable by OfflineAudioContext. */
export function getSoundNotes(cue: SoundCue, theme: SoundTheme): SoundNote[] {
  const transpose = theme === "moonlight" ? -12 : 0;
  return (CUES[cue] ?? []).map(([midi, offset, duration, velocity]) => ({
    frequency: 440 * 2 ** ((midi + transpose - 69) / 12),
    offset,
    duration,
    velocity: velocity * (theme === "moonlight" ? 0.88 : 1),
  }));
}

export function getSoundDuration(cue: SoundCue, theme: SoundTheme): number {
  return Math.max(
    0,
    ...getSoundNotes(cue, theme).map((n) => n.offset + n.duration),
  );
}

export function getSoundPriority(cue: SoundCue): number {
  if (cue === "tap") return 0;
  if (cue === "turn") return 1;
  if (cue === "success") return 2;
  return 3;
}
