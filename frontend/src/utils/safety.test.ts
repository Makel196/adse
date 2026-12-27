import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import type { CoupleAppState } from "@shared/types";
import { mergeAppState } from "./mergeState";
import { serializePoem } from "./poetry";
import { reportableNotes } from "./safety";
import { parseAppStateBackup } from "./validateBackup";

const startedAt = 1_766_000_000_000, at = startedAt + 5_000;
const base = (): CoupleAppState => ({ ...createInitialAppState(),
  partnerProfiles: { adil: { name: "Bir", updatedAt: 1 }, sevgi: { name: "İki", updatedAt: 1 } } });

describe("account safety", () => {
  it("keeps a removed person's words and steps away when the partner's old copy is merged", () => {
    const old: CoupleAppState = { ...base(), lastModifiedAt: 10,
      partnerStatuses: { ...base().partnerStatuses, adil: { mood: "mutlu", message: "gizli-durum", updatedAt: 5 } },
      loveNotes: [
        { id: "a", author: "adil", text: "gizli-not", createdAt: "2026-12-01", updatedAt: 9, writtenAt: 5, reactions: { sevgi: { id: "love", at: 9 } } },
        { id: "b", author: "sevgi", text: "kalan-not", createdAt: "2026-12-01", updatedAt: 9, writtenAt: 5, reactions: { adil: { id: "hug", at: 9 } } }],
      challenges: [{ id: "w", title: "Yarış", description: "", icon: "steps", scores: { adil: 0, sevgi: 0 }, targetScore: 1, createdBy: "sevgi", updatedAt: 9,
        stepRace: { startedAt, endsAt: startedAt + 86_400_000, entries: { adil: { total: 9000, measuredAt: startedAt + 1 }, sevgi: { total: 8000, measuredAt: startedAt + 1 } } } }] };
    // The shape public.adse_forget_seat writes.
    const erased: CoupleAppState = { ...old, lastModifiedAt: at,
      partnerProfiles: { ...old.partnerProfiles!, adil: { name: "Eski partner", updatedAt: at } },
      partnerStatuses: { ...old.partnerStatuses, adil: { mood: "sakin", message: "", updatedAt: at } },
      loveNotes: [{ id: "a", author: "adil", text: "-", createdAt: "2026-12-01", deleted: true, writtenAt: at, updatedAt: at },
        { ...old.loveNotes[1], updatedAt: at, reactions: { adil: { at } } }],
      challenges: [{ ...old.challenges[0], stepRace: { ...old.challenges[0].stepRace!, entries: { ...old.challenges[0].stepRace!.entries, adil: { measuredAt: at } } } }] };
    parseAppStateBackup(JSON.stringify(erased));
    for (const merged of [mergeAppState(old, erased), mergeAppState(erased, old)]) {
      const text = JSON.stringify(merged);
      assert.doesNotMatch(text, /gizli|9000|"Bir"|"hug"/);
      assert.match(text, /kalan-not/); assert.match(text, /8000/); assert.match(text, /"İki"/);
      assert.equal(merged.loveNotes.find(note => note.id === "a")?.deleted, true);
      parseAppStateBackup(text);
    }
  });

  it("offers only the other person's current notes for a report", () => {
    const note = (id: string, author: "adil" | "sevgi", text: string, updatedAt: number, deleted?: boolean) =>
      ({ id, author, text, createdAt: "2026-12-01", updatedAt, ...(deleted ? { deleted } : {}) });
    const list = reportableNotes([note("mine", "adil", "x", 9), note("old", "sevgi", "ş".repeat(80), 1), note("gone", "sevgi", "x", 8, true),
      note("poem", "sevgi", serializePoem({ title: "Deniz", body: "dize", poet: "" }), 3)], "adil");
    assert.deepEqual(list, [{ id: "poem", label: "Şiir: Deniz" }, { id: "old", label: "ş".repeat(60) + "…" }]);
  });
});
