import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SOUND_SETTINGS,
  SOUND_CUES,
  getSoundDuration,
  getSoundNotes,
  getSoundPriority,
  normalizeSoundSettings,
} from "./soundTheme";
import {
  getSoundSettings,
  playSound,
  stopSounds,
  subscribeSoundSettings,
  unlockSounds,
  updateSoundSettings,
} from "../services/soundService";

describe("sound theme", () => {
  it("bozuk veya eski ses ayarlarini sessiz varsayilanlarla tamamlar", () => {
    assert.deepEqual(normalizeSoundSettings(null), DEFAULT_SOUND_SETTINGS);
    assert.deepEqual(
      normalizeSoundSettings({ enabled: "yes", volume: NaN, theme: "bad" }),
      DEFAULT_SOUND_SETTINGS,
    );
    assert.equal(normalizeSoundSettings({ volume: -1 }).volume, 0);
    assert.equal(normalizeSoundSettings({ volume: 5 }).volume, 1);
    assert.equal(normalizeSoundSettings({ volume: Infinity }).volume, 0.35);
    assert.equal(normalizeSoundSettings({ volume: 0 }).volume, 0);
    assert.equal(normalizeSoundSettings({ enabled: false }).enabled, false);
  });

  it("her olay kisa, sonlu ve yumusak seviyeli bir nota dizisi kullanir", () => {
    for (const cue of SOUND_CUES) {
      for (const theme of ["petal", "moonlight"] as const) {
        const notes = getSoundNotes(cue, theme);
        assert(notes.length > 0 && notes.length <= 4);
        assert(
          getSoundDuration(cue, theme) > 0 &&
            getSoundDuration(cue, theme) < 0.8,
        );
        for (const note of notes) {
          assert(
            Number.isFinite(note.frequency) &&
              note.frequency > 100 &&
              note.frequency < 1200,
          );
          assert(note.offset >= 0 && note.duration >= 0.08);
          assert(note.velocity > 0 && note.velocity <= 0.55);
        }
      }
    }
  });

  it("gece temasi ayni melodiyi bir oktav daha asagida ve daha sakin calar", () => {
    for (const cue of SOUND_CUES) {
      const day = getSoundNotes(cue, "petal");
      const night = getSoundNotes(cue, "moonlight");
      day.forEach((note, index) => {
        assert(
          Math.abs(note.frequency / 2 - night[index].frequency) < 0.000001,
        );
        assert(night[index].velocity < note.velocity);
        assert.equal(night[index].offset, note.offset);
      });
    }
  });

  it("nota dizilerini paylasarak yanlislikla sonraki sesi degistirmez", () => {
    const changed = getSoundNotes("heart", "petal");
    changed[0].frequency = 0;
    assert(getSoundNotes("heart", "petal")[0].frequency > 0);
    assert.notDeepEqual(
      getSoundNotes("heart", "petal"),
      getSoundNotes("saving", "petal"),
    );
    assert(getSoundPriority("heart") > getSoundPriority("tap"));
    assert(getSoundPriority("celebrate") > getSoundPriority("success"));
  });

  it("tarayici veya ses aygiti yokken eylemleri bozmaz ve tercihler calisir", () => {
    let notifications = 0;
    const unsubscribe = subscribeSoundSettings(() => notifications++);
    assert.doesNotThrow(unlockSounds);
    assert.equal(playSound("heart"), false);
    const muted = updateSoundSettings({
      enabled: false,
      volume: 0,
      theme: "moonlight",
    });
    assert.equal(muted.enabled, false);
    assert.equal(muted.volume, 0);
    assert.equal(getSoundSettings().theme, "moonlight");
    assert.equal(playSound("success"), false);
    assert.equal(notifications, 1);
    assert.doesNotThrow(stopSounds);
    unsubscribe();
    updateSoundSettings(DEFAULT_SOUND_SETTINGS);
    assert.equal(notifications, 1);
  });
});
