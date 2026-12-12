import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createInitialAppState, DEFAULT_ACTIVITIES } from "../../../shared/constants/defaults";
import { applyPersonalDatesMigration, mergeAppState, restoreAppState, updateRelationshipDate } from "./mergeState";

describe("createInitialAppState", () => {
  it("yeni kurulumda kullanicinin verdigi tarihler disinda sahte birikim veya kisisel gecmis bulunmaz", () => {
    const state = createInitialAppState();
    assert.equal(state.relationshipStartDate, "2025-10-25");
    assert.equal(state.personalDatesVersion, 1);
    assert.deepEqual(state.specialDates.map(({ id, date }) => ({ id, date })), [
      { id: "milestone-first-seen", date: "2025-10-11" },
      { id: "milestone-first-talk", date: "2025-10-14" },
      { id: "milestone-relationship", date: "2025-10-25" },
      { id: "birthday-sevgi", date: "2026-11-28" },
      { id: "birthday-adil", date: "2026-02-21" },
    ]);
    assert.ok(state.specialDates.every((item) => item.repeatYearly));
    assert.ok(state.specialDates.filter((item) => item.id.startsWith("birthday-")).every((item) => item.omitYear === true));
    for (const records of [state.movies, state.savingEntries, state.savingGoals,
      state.places, state.foods, state.loveNotes]) {
      assert.deepEqual(records, []);
    }
    assert.deepEqual(state.monthlyTargets, {});
    assert.deepEqual(state.bonusPoints, { adil: 0, sevgi: 0 });
    assert.ok(state.challenges.every((item) => item.scores.adil === 0 && item.scores.sevgi === 0));
    assert.ok(Object.values(state.partnerStatuses).every((status) => status.mood === "sakin" && status.message === ""));
    assert.equal(state.activities.length, DEFAULT_ACTIVITIES.length);
    assert.ok(state.activities.every((item) => !item.completed));
  });

  it("yeni baslangic ayarlari mevcut kullanici verilerini degistirmez", () => {
    const defaults = createInitialAppState();
    const stored = {
      ...defaults,
      relationshipStartDate: "2026-02-14",
      savingEntries: [{
        id: "my-saving", amount: 1234, monthKey: "2026-12", addedBy: "adil" as const,
        note: "Kendi birikimim", createdAt: "2026-12-12", updatedAt: 1800000000000,
      }],
    };
    const restored = restoreAppState(defaults, stored);
    assert.equal(restored.relationshipStartDate, "2026-02-14");
    assert.deepEqual(restored.savingEntries, stored.savingEntries);
  });
});

describe("personal dates migration", () => {
  it("eski kurulumu bir defa duzeltir, tum diger kayitlari ve ozel tarihleri korur", () => {
    const base = createInitialAppState();
    const customDate = {
      id: "our-trip", title: "Bizim gezimiz", date: "2026-08-01", repeatYearly: false,
      icon: "compass", updatedAt: base.lastModifiedAt + 10,
    };
    const legacy = {
      ...base,
      personalDatesVersion: undefined,
      relationshipStartDate: "2025-06-14",
      specialDates: [customDate, {
        id: "spd-1", title: "Bizim Yıldönümümüz", date: "2025-06-14", repeatYearly: true,
        icon: "heart", updatedAt: base.lastModifiedAt,
      }, {
        id: "different-id", title: "Bizim Yıldönümümüz", date: "2025-06-14", repeatYearly: true,
        icon: "heart", updatedAt: base.lastModifiedAt,
      }],
      savingEntries: [{
        id: "saved-money", amount: 999, monthKey: "2026-12", addedBy: "adil" as const,
        note: "Kendi kaydim", createdAt: "2026-12-12", updatedAt: base.lastModifiedAt,
      }],
    };
    const restored = restoreAppState(base, legacy);
    assert.equal(restored.relationshipStartDate, "2025-10-25");
    assert.equal(restored.personalDatesVersion, 1);
    assert.ok(restored.lastModifiedAt > legacy.lastModifiedAt);
    assert.deepEqual(restored.savingEntries, legacy.savingEntries);
    assert.equal(restored.specialDates.find((item) => item.id === "spd-1")?.deleted, true);
    assert.deepEqual(restored.specialDates.find((item) => item.id === "our-trip"), customDate);
    assert.equal(restored.specialDates.find((item) => item.id === "different-id")?.deleted, undefined);
    assert.equal(restored.specialDates.filter((item) => item.id === "milestone-first-talk").length, 1);
    assert.equal(restored.specialDates.find((item) => item.id === "milestone-first-talk")?.date, "2025-10-14");
  });

  it("sonraki kullanici tarih duzenlemelerini yeniden yazmaz", () => {
    const migrated = applyPersonalDatesMigration({ ...createInitialAppState(), personalDatesVersion: undefined }, 1800000000000);
    const edited = updateRelationshipDate(migrated, "2025-10-26", 1800000001000);
    const restored = restoreAppState(createInitialAppState(), edited);
    assert.equal(restored.relationshipStartDate, "2025-10-26");
    assert.equal(restored.specialDates.find((item) => item.id === "milestone-relationship")?.date, "2025-10-26");
    assert.equal(applyPersonalDatesMigration(edited, 1800000010000), edited);
  });

  it("esitlemede migration isaretini ve duzeltilmis tarihi eski odadan korur", () => {
    const current = createInitialAppState();
    const old = {
      ...current, personalDatesVersion: undefined, relationshipStartDate: "2025-06-14",
      lastModifiedAt: current.lastModifiedAt + 999999,
    };
    for (const merged of [mergeAppState(current, old), mergeAppState(old, current)]) {
      assert.equal(merged.personalDatesVersion, 1);
      assert.equal(merged.relationshipStartDate, "2025-10-25");
    }
    assert.equal(mergeAppState(current, { ...current, personalDatesVersion: 2 }).personalDatesVersion, 2);
  });

  it("yeni baslangic tarihi gercek ve gelecekte olmayan bir takvim gunu olmali", () => {
    const current = createInitialAppState();
    const now = new Date(2026, 11, 12, 12).getTime();
    for (const invalid of ["", "2025-02-29", "2026-02-30", "2026-13-01", "2027-01-01", "12/12/2026"]) {
      assert.throws(() => updateRelationshipDate(current, invalid, now), /Geçmişten/);
    }
    const edited = updateRelationshipDate(current, "2026-12-12", now);
    assert.equal(edited.relationshipStartDate, "2026-12-12");
    assert.equal(edited.specialDates.find((item) => item.id === "milestone-relationship")?.date, "2026-12-12");
    assert.equal(edited.specialDates.find((item) => item.id === "milestone-first-seen")?.date, "2025-10-11");
  });
});

describe("restoreAppState", () => {
  it("silinen ve bosaltilan kayitlar her acilista orneklerle geri gelmez", () => {
    const defaults = createInitialAppState();
    const stored = {
      ...defaults,
      movies: [],
      savingEntries: [],
      challenges: [],
      monthlyTargets: {},
      loveNotes: [],
    };
    const restored = restoreAppState(defaults, stored);
    assert.deepEqual(restored.movies, []);
    assert.deepEqual(restored.savingEntries, []);
    assert.deepEqual(restored.challenges, []);
    assert.deepEqual(restored.monthlyTargets, {});
    assert.deepEqual(restored.loveNotes, []);
  });

  it("eski yedekte bulunmayan koleksiyonlara sahte gecmis eklemez", () => {
    const defaults = createInitialAppState();
    const legacy = { ...defaults, savingEntries: undefined, quizRounds: undefined };
    const restored = restoreAppState(defaults, legacy as unknown as typeof defaults);
    assert.deepEqual(restored.savingEntries, []);
    assert.deepEqual(restored.quizRounds, []);
    assert.deepEqual(restored.movies, defaults.movies);
  });

  it("ilk kullanimda mevcut baslangic durumunu korur", () => {
    const defaults = createInitialAppState();
    assert.equal(restoreAppState(defaults, null), defaults);
  });
});

describe("mergeAppState", () => {
  it("farkli cihazlardan eklenen ogeleri veri kaybi olmadan birlestirir", () => {
    const base = createInitialAppState();
    const local = {
      ...base,
      movies: [
        ...base.movies,
        {
          id: "mov-adil-1",
          title: "Interstellar",
          mediaType: "film" as const,
          genre: "Bilim Kurgu",
          status: "watchlist" as const,
          addedBy: "adil" as const,
          note: "Adil ekledi",
          ratings: {},
          updatedAt: base.lastModifiedAt + 1000,
        },
      ],
    };

    const remote = {
      ...base,
      movies: [
        ...base.movies,
        {
          id: "mov-sevgi-1",
          title: "La La Land",
          mediaType: "film" as const,
          genre: "Müzikal",
          status: "watchlist" as const,
          addedBy: "sevgi" as const,
          note: "Sevgi ekledi",
          ratings: {},
          updatedAt: base.lastModifiedAt + 2000,
        },
      ],
    };

    const merged = mergeAppState(local, remote);
    const ids = merged.movies.map((m) => m.id);
    assert.ok(ids.includes("mov-adil-1"));
    assert.ok(ids.includes("mov-sevgi-1"));
  });

  it("ayni ogede daha yeni updatedAt degerini ve soft-delete bilgisini korur", () => {
    const base = createInitialAppState();
    base.places = [{
      id: "plc-1", name: "Test Parkı", city: "İstanbul", category: "doga",
      visited: false, addedBy: "adil", note: "", updatedAt: base.lastModifiedAt,
    }];
    const local = {
      ...base,
      places: base.places.map((p) =>
        p.id === "plc-1" ? { ...p, visited: true, updatedAt: base.lastModifiedAt + 5000 } : p,
      ),
    };
    const remote = {
      ...base,
      places: base.places.map((p) =>
        p.id === "plc-1"
          ? { ...p, deleted: true, updatedAt: base.lastModifiedAt + 9000 }
          : p,
      ),
    };

    const merged = mergeAppState(local, remote);
    const plc = merged.places.find((p) => p.id === "plc-1");
    assert.equal(plc?.deleted, true);
  });

  it("partner ruh hali ve bonus puanlari en guncel sekilde birlestirir", () => {
    const base = createInitialAppState();
    const local = {
      ...base,
      bonusPoints: { adil: 12, sevgi: 5 },
      partnerStatuses: {
        ...base.partnerStatuses,
        adil: { mood: "enerjik" as const, message: "Yuruyuse hazir", updatedAt: 9999999999999 },
      },
    };
    const remote = {
      ...base,
      bonusPoints: { adil: 8, sevgi: 14 },
      partnerStatuses: {
        ...base.partnerStatuses,
        sevgi: { mood: "romantik" as const, message: "Seni cok ozledim", updatedAt: 9999999999999 },
      },
    };

    const merged = mergeAppState(local, remote);
    assert.equal(merged.bonusPoints.adil, 12);
    assert.equal(merged.bonusPoints.sevgi, 14);
    assert.equal(merged.partnerStatuses.adil.mood, "enerjik");
    assert.equal(merged.partnerStatuses.sevgi.mood, "romantik");
  });
});
