import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LoveNoteItem } from "@shared/types";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { mergeAppState } from "./mergeState";
import { mergeLoveNote, noteWrittenAt, reactToNote, stampWords } from "./reactions";
import { parseAppStateBackup } from "./validateBackup";

const note: LoveNoteItem = { id: "n1", author: "adil", text: "Merhaba", createdAt: "2026-12-27", updatedAt: 1000 };
const edit = (item: LoveNoteItem, text: string, at: number): LoveNoteItem => ({ ...item, text, ...stampWords(at, item) });
/** Both orders must agree, and merging again must not produce another cloud write. */
function merge(a: LoveNoteItem, b: LoveNoteItem) {
  const merged = mergeLoveNote(a, b);
  assert.deepEqual(mergeLoveNote(b, a), merged);
  for (const side of [a, b, merged]) assert.deepEqual(mergeLoveNote(merged, side), merged);
  return merged;
}

describe("note and poem reactions", () => {
  it("replaces or takes back one reaction per person without reordering the note", () => {
    const loved = reactToNote(note, "sevgi", "love", 2000);
    assert.equal(loved.reactions?.sevgi?.id, "love");
    assert.equal(noteWrittenAt(loved), 1000);
    const changed = reactToNote(loved, "sevgi", "laugh", 3000);
    assert.equal(changed.reactions?.sevgi?.id, "laugh");
    assert.equal(reactToNote(changed, "sevgi", "laugh", 4000).reactions?.sevgi?.id, undefined);
    const deleted = { ...note, deleted: true };
    assert.equal(reactToNote(deleted, "sevgi", "love", 5000), deleted);
  });

  it("keeps both phones' simultaneous reactions", () => {
    const merged = merge(reactToNote(note, "adil", "hug", 2000), reactToNote(note, "sevgi", "love", 2500));
    assert.equal(merged.reactions?.adil?.id, "hug");
    assert.equal(merged.reactions?.sevgi?.id, "love");
  });

  it("keeps an edit made alongside a reaction, whichever came first", () => {
    for (const [editAt, reactAt] of [[2000, 3000], [3000, 2000]]) {
      const merged = merge(edit(note, "Yeni dize", editAt), reactToNote(note, "sevgi", "love", reactAt));
      assert.equal(merged.text, "Yeni dize");
      assert.equal(merged.reactions?.sevgi?.id, "love");
      assert.equal(noteWrittenAt(merged), editAt);
    }
  });

  it("never restores a deleted note or a taken-back reaction", () => {
    const removed = { ...note, deleted: true, updatedAt: 2000 };
    assert.equal(merge(removed, reactToNote(note, "sevgi", "love", 3000)).deleted, true);
    const loved = reactToNote(note, "sevgi", "love", 2000);
    assert.equal(merge(loved, reactToNote(loved, "sevgi", "love", 3000)).reactions?.sevgi?.id, undefined);
  });

  it("syncs through the shared document and survives a backup", () => {
    const base = createInitialAppState();
    const a = { ...base, loveNotes: [reactToNote(note, "adil", "hug", 2000)] };
    const b = { ...base, loveNotes: [reactToNote(note, "sevgi", "love", 2500)] };
    const merged = mergeAppState(a, b);
    assert.deepEqual(Object.keys(merged.loveNotes[0].reactions!).sort(), ["adil", "sevgi"]);
    assert.deepEqual(parseAppStateBackup(JSON.stringify(merged)).loveNotes, merged.loveNotes);
    const bad = { ...merged, loveNotes: [{ ...note, reactions: { sevgi: { id: "script", at: 1 } } }] };
    assert.throws(() => parseAppStateBackup(JSON.stringify(bad)));
  });
});
