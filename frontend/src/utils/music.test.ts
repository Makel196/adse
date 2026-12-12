import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { mergeAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";
import {
  MUSIC_MARKER,
  MAX_MUSIC_ARTIST_LENGTH,
  MAX_MUSIC_NOTE_LENGTH,
  MAX_MUSIC_TITLE_LENGTH,
  MAX_MUSIC_URL_LENGTH,
  isMusicText,
  parseMusic,
  serializeMusic,
  type MusicContent,
} from "./music";

const draft: MusicContent = { title: "İki yabancı", artist: "", url: "", note: "" };

describe("music notes", () => {
  it("round-trips Unicode, quotes, blank lines and header labels inside the note", () => {
    const music = {
      title: '  "İyi ki" 🎵  ',
      artist: "  Şebnem Ferah  ",
      url: "www.youtube.com/watch?v=our-song&list=biz",
      note: '  İlk dansımız.\r\n\r\nŞarkı: başka bir dize\nSanatçı: biz\nBağlantı: kalbimiz\nNotumuz:\n"Hep birlikte."  ',
    };
    const stored = serializeMusic(music);
    assert.ok(stored.startsWith(MUSIC_MARKER));
    assert.ok(stored.includes('Şarkı: "İyi ki" 🎵\nSanatçı: Şebnem Ferah'));
    assert.deepEqual(parseMusic(stored), {
      title: '"İyi ki" 🎵', artist: "Şebnem Ferah",
      url: "https://www.youtube.com/watch?v=our-song&list=biz",
      note: 'İlk dansımız.\n\nŞarkı: başka bir dize\nSanatçı: biz\nBağlantı: kalbimiz\nNotumuz:\n"Hep birlikte."',
    });
    assert.equal(isMusicText(stored), true);
    assert.deepEqual(parseMusic(stored.replace(/\n/g, "\r\n")), parseMusic(stored));
  });

  it("accepts an optional artist, link and note, including the existing store's trim", () => {
    const stored = serializeMusic(draft);
    assert.deepEqual(parseMusic(stored), draft);
    assert.deepEqual(parseMusic(stored.trim()), draft);
  });

  it("keeps plain notes and malformed or unknown-version records out of the music list", () => {
    const stored = serializeMusic(draft);
    for (const value of [
      null, 42, "Bugün seni düşündüm.", "Bir notta " + stored,
      "[müzik:v2]\n" + stored.slice(MUSIC_MARKER.length),
      MUSIC_MARKER + "bozuk", stored.replace("Notumuz:", "Not:"),
      stored.replace("Şarkı: İki yabancı", "Şarkı: "),
      stored.replace("Bağlantı: ", "Bağlantı: javascript:alert(1)"),
    ]) {
      assert.equal(parseMusic(value), null);
      assert.equal(isMusicText(value), false);
    }
  });

  it("enforces nonempty single-line names and the exact field limits", () => {
    assert.doesNotThrow(() => serializeMusic({
      title: "a".repeat(MAX_MUSIC_TITLE_LENGTH),
      artist: "b".repeat(MAX_MUSIC_ARTIST_LENGTH),
      url: "https://example.com/" + "x".repeat(MAX_MUSIC_URL_LENGTH - "https://example.com/".length),
      note: "n".repeat(MAX_MUSIC_NOTE_LENGTH),
    }));
    for (const input of [
      { ...draft, title: "  " },
      { ...draft, title: "a".repeat(MAX_MUSIC_TITLE_LENGTH + 1) },
      { ...draft, artist: "b".repeat(MAX_MUSIC_ARTIST_LENGTH + 1) },
      { ...draft, url: "https://example.com/" + "x".repeat(MAX_MUSIC_URL_LENGTH) },
      { ...draft, note: "n".repeat(MAX_MUSIC_NOTE_LENGTH + 1) },
      { ...draft, title: "Şarkı\nİkinci satır" },
      { ...draft, artist: "Sanatçı\r\nİkinci satır" },
    ]) assert.throws(() => serializeMusic(input), /şarkı|Şarkı|Sanatçı|Müzik|Notunuz/);
  });

  it("normalizes secure web URLs and rejects credentials, whitespace and unsafe schemes", () => {
    for (const url of ["https://open.spotify.com/track/abc", "www.youtube.com/watch?v=abc", "HTTPS://EXAMPLE.COM/song"]) {
      const music = parseMusic(serializeMusic({ ...draft, url }));
      assert.equal(new URL(music!.url).protocol, "https:");
    }
    for (const url of [
      "http://example.com", "javascript:alert(1)", "data:text/plain,hello",
      "file:///music.mp3", "//example.com", "https:example.com", "not a link",
      "https://user:pass@example.com", "https://@example.com", "https://user@example.com",
      " https://example.com", "https://example.com ", "https://exam ple.com",
      "https://example.com/\ntrack", "https://example.com/\u0000track", "https://example.com/\u007ftrack",
    ]) assert.throws(() => serializeMusic({ ...draft, url }));
  });

  it("passes the existing strict backup schema without adding shared state fields", () => {
    const state = createInitialAppState();
    state.loveNotes = [{
      id: "music-note", text: serializeMusic(draft), author: "adil",
      createdAt: "2026-12-12", updatedAt: 10,
    }];
    const restored = parseAppStateBackup(JSON.stringify(state));
    assert.deepEqual(restored, state);
    assert.deepEqual(parseMusic(restored.loveNotes[0].text), draft);
  });

  it("merges music, ordinary notes and music deletion tombstones from two phones", () => {
    const base = createInitialAppState();
    const music = { id: "music", text: serializeMusic(draft), author: "adil" as const, createdAt: "2026-12-12", updatedAt: 10 };
    const note = { id: "note", text: "İyi ki biz.", author: "sevgi" as const, createdAt: "2026-12-12", updatedAt: 20 };
    const first = { ...base, loveNotes: [music], lastModifiedAt: 10 };
    const second = { ...base, loveNotes: [note], lastModifiedAt: 20 };
    const merged = mergeAppState(first, second);
    assert.deepEqual(new Set(merged.loveNotes.map((item) => item.id)), new Set(["music", "note"]));
    assert.equal(isMusicText(merged.loveNotes.find((item) => item.id === "music")!.text), true);
    const deleted = { ...second, loveNotes: [note, { ...music, deleted: true, updatedAt: 30 }], lastModifiedAt: 30 };
    for (const result of [mergeAppState(merged, deleted), mergeAppState(deleted, merged)]) {
      assert.equal(result.loveNotes.find((item) => item.id === "music")!.deleted, true);
      assert.equal(result.loveNotes.find((item) => item.id === "note")!.text, note.text);
    }
  });
});
