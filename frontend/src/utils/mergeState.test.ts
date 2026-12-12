import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { mergeAppState } from "./mergeState";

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
