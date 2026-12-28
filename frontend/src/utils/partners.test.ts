import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createInitialAppState } from "../../../shared/constants/defaults";

// Invented dates: only the record ids of the old personal builds matter.
const OLD_PERSONAL_DATES = ["milestone-first-seen", "milestone-first-talk", "milestone-relationship", "birthday-sevgi", "birthday-adil"]
  .map((id, index) => ({ id, title: `Eski kayıt ${index + 1}`, date: `2024-03-0${index + 1}`, repeatYearly: true, icon: "heart", updatedAt: 100 }));
import type { CoupleAppState } from "../../../shared/types/domain";
import { mergeAppState, restoreAppState } from "./mergeState";
import { getCoupleName, getPartners, normalizePartnerName } from "./partners";
import { parseAppStateBackup } from "./validateBackup";

function namedState(first = "İpek", second = "Deniz"): CoupleAppState {
  return {
    ...createInitialAppState(),
    partnerProfiles: {
      adil: { name: first, updatedAt: 100 },
      sevgi: { name: second, updatedAt: 100 },
    },
  };
}

describe("private world profiles", () => {
  it("fresh worlds have no personal names or dates from another couple", () => {
    const state = createInitialAppState();
    assert.equal(getCoupleName(state), "İkimizin dünyası");
    assert.equal(getPartners(state).adil.name, "Birinci kişi");
    assert.equal(getPartners(state).sevgi.initial, "2");
    assert.equal(state.relationshipStartDate, "");
    assert.deepEqual(state.specialDates, []);
    assert.deepEqual(state.movies, []);
    assert.deepEqual(state.bonusPoints, { adil: 0, sevgi: 0 });
  });

  it("names retain Unicode, emoji and Turkish initials", () => {
    assert.equal(normalizePartnerName("  ipek  "), "ipek");
    assert.equal(normalizePartnerName("Gu\u0308neş 🌻"), "Güneş 🌻");
    const state = namedState("ipek", "ışık");
    assert.equal(getPartners(state).adil.initial, "İ");
    assert.equal(getPartners(state).sevgi.initial, "I");
    assert.equal(getCoupleName(state), "ipek & ışık");
    assert.equal(normalizePartnerName("💗".repeat(40)), "💗".repeat(40));
  });

  it("empty, multiline, control and excessively long names are rejected", () => {
    for (const name of ["", "   ", "Deniz\nİpek", "Deniz\t", "a\u0000b", "x".repeat(41), "a\u2028b"]) {
      assert.throws(() => normalizePartnerName(name), /İsim/);
    }
  });

  it("recognizable old personal worlds retain names without changing saved dates or records", () => {
    const state = createInitialAppState();
    delete state.partnerProfiles;
    state.personalDatesVersion = 1;
    state.relationshipStartDate = "2024-03-11";
    state.specialDates = OLD_PERSONAL_DATES.map((item) => ({ ...item }));
    state.specialDates[0] = { ...state.specialDates[0], title: "Kendi başlığımız", date: "2024-03-12", deleted: true, updatedAt: 200 };
    state.loveNotes = [{ id: "private-note", author: "sevgi", text: "Kendi notumuz", createdAt: "2026-12-12", updatedAt: 300 }];
    const restored = restoreAppState(createInitialAppState(), parseAppStateBackup(JSON.stringify(state)));
    assert.equal(getCoupleName(restored), "Adil & Sevgi");
    assert.equal(restored.relationshipStartDate, state.relationshipStartDate);
    assert.deepEqual(restored.specialDates, state.specialDates);
    assert.deepEqual(restored.loveNotes, state.loveNotes);
    assert.deepEqual(restoreAppState(createInitialAppState(), restored), restored);
  });

  it("legacy marker alone cannot label an arbitrary partial world Adil and Sevgi", () => {
    const partial = parseAppStateBackup('{"personalDatesVersion":1,"relationshipStartDate":"2026-04-01"}');
    assert.equal(partial.partnerProfiles, undefined);
    const restored = restoreAppState(createInitialAppState(), partial);
    assert.equal(getCoupleName(restored), "İkimizin dünyası");
    assert.equal(restored.relationshipStartDate, "2026-04-01");
    assert.deepEqual(restored.specialDates, []);
  });

  it("explicit blank profiles identify a new generic world even with familiar dates", () => {
    const state = createInitialAppState();
    state.personalDatesVersion = 1;
    state.specialDates = OLD_PERSONAL_DATES.map((item) => ({ ...item }));
    assert.equal(getCoupleName(restoreAppState(createInitialAppState(), state)), "İkimizin dünyası");
  });

  it("independent name edits merge per person in both directions", () => {
    const base = namedState();
    const local = { ...base, partnerProfiles: { ...base.partnerProfiles!, adil: { name: "Eylül", updatedAt: 200 } } };
    const remote = { ...base, partnerProfiles: { ...base.partnerProfiles!, sevgi: { name: "Özgür", updatedAt: 300 } } };
    for (const result of [mergeAppState(local, remote), mergeAppState(remote, local)]) {
      assert.equal(getCoupleName(result), "Eylül & Özgür");
    }
  });

  it("equal name timestamps resolve consistently", () => {
    const local = namedState("Ayça");
    const remote = namedState("Özge");
    assert.deepEqual(mergeAppState(local, remote).partnerProfiles, mergeAppState(remote, local).partnerProfiles);
  });

  it("missing or blank compatibility metadata never erases current names or relationship date", () => {
    const current = { ...namedState(), relationshipStartDate: "2026-04-01", lastModifiedAt: 500 };
    const oldPartial = parseAppStateBackup('{"movies":[],"lastModifiedAt":9000}');
    const blankNew = { ...createInitialAppState(), lastModifiedAt: 9001 };
    for (const other of [oldPartial, blankNew]) {
      for (const result of [mergeAppState(current, other), mergeAppState(other, current)]) {
        assert.equal(getCoupleName(result), "İpek & Deniz");
        assert.equal(result.relationshipStartDate, "2026-04-01");
      }
    }
  });

  it("profile backup round trips and validates bounded names, seats and timestamps", () => {
    const current = namedState("Güneş 🌻", "Deniz");
    assert.deepEqual(parseAppStateBackup(JSON.stringify(current)), current);
    for (const profiles of [
      { adil: { name: "İpek", updatedAt: 1 } },
      { ...current.partnerProfiles, someone: { name: "Yanlış", updatedAt: 1 } },
      { ...current.partnerProfiles, adil: { name: "İpek", updatedAt: -1 } },
      { ...current.partnerProfiles, adil: { name: " İpek ", updatedAt: 1 } },
      { ...current.partnerProfiles, adil: { name: "x".repeat(41), updatedAt: 1 } },
      { ...current.partnerProfiles, adil: { name: "İpek\n", updatedAt: 1 } },
      { ...current.partnerProfiles, adil: { name: "İpek", updatedAt: 1, role: "owner" } },
    ]) {
      assert.throws(() => parseAppStateBackup(JSON.stringify({ partnerProfiles: profiles })), /partnerProfiles/);
    }
  });
});
