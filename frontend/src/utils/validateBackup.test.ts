import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createInitialAppState } from "../../../shared/constants/defaults";
import type { MovieItem } from "../../../shared/types/domain";
import { mergeAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";

const movie = {
  id: "our-film",
  title: "Birlikte izleyelim",
  mediaType: "film",
  genre: "Romantik",
  status: "watchlist",
  addedBy: "adil",
  note: "",
  ratings: { adil: 5 },
  updatedAt: 123,
} satisfies MovieItem;

describe("parseAppStateBackup", () => {
  it("kaldirilan aylik hedefin sifir degerini kabul eder fakat negatif hedefi reddeder", () => {
    const current = createInitialAppState();
    current.monthlyTargets["2026-12"] = { monthKey: "2026-12", amount: 0, updatedAt: 123 };
    assert.equal(parseAppStateBackup(JSON.stringify(current)).monthlyTargets["2026-12"].amount, 0);
    current.monthlyTargets["2026-12"].amount = -1;
    assert.throws(() => parseAppStateBackup(JSON.stringify(current)), /monthlyTargets/);
    current.monthlyTargets["2026-12"] = { monthKey: "2026-11", amount: 0, updatedAt: 123 };
    assert.throws(() => parseAppStateBackup(JSON.stringify(current)), /monthKey/);
  });

  it("guncel uygulamanin tam yedegini oldugu gibi kabul eder", () => {
    const current = createInitialAppState();
    assert.deepEqual(parseAppStateBackup(JSON.stringify(current)), current);
  });

  it("her bolumde kullanici kaydi bulunan gercek bir tam yedegi kabul eder", () => {
    const current = createInitialAppState();
    current.movies = [
      { ...movie, status: "watched", watchedAt: "2026-12-12", deleted: false },
    ];
    current.savingEntries = [
      {
        id: "entry",
        amount: 250.5,
        monthKey: "2026-12",
        addedBy: "adil",
        note: "Tatil",
        goalId: "goal",
        createdAt: "2026-12-12",
        updatedAt: 123,
      },
    ];
    current.savingGoals = [
      {
        id: "goal",
        title: "Tatil",
        targetAmount: 5000,
        icon: "plane",
        accent: "#FF765C",
        updatedAt: 123,
      },
    ];
    current.monthlyTargets = {
      "2026-12": { monthKey: "2026-12", amount: 1000, updatedAt: 123 },
    };
    current.reflexRecords = {
      sevgi: { partner: "sevgi", bestMs: 234, updatedAt: 123 },
    };
    current.quizRounds = [
      {
        id: "quiz",
        question: "En sevdiğim renk?",
        author: "adil",
        options: ["Mavi", "Pembe"],
        secretAnswer: "Mavi",
        guessedAnswer: "Pembe",
        guessedBy: "sevgi",
        isCorrect: false,
        updatedAt: 123,
      },
    ];
    current.places = [
      {
        id: "place",
        name: "Sahil",
        city: "İzmir",
        category: "manzara",
        visited: true,
        addedBy: "sevgi",
        note: "",
        updatedAt: 123,
      },
    ];
    current.foods = [
      {
        id: "food",
        name: "Sufle",
        placeName: "Evde",
        category: "tatli",
        tried: true,
        addedBy: "adil",
        ratings: { adil: 4, sevgi: 5 },
        note: "",
        updatedAt: 123,
      },
    ];
    current.loveNotes = [
      {
        id: "note",
        author: "sevgi",
        text: "İyi ki biz.",
        createdAt: "2026-12-12",
        updatedAt: 123,
      },
    ];
    assert.deepEqual(parseAppStateBackup(JSON.stringify(current)), current);
  });

  it("tam kayitlardan olusan eski kismi yedegi mevcut veriyi kaybetmeden birlestirir", () => {
    const current = createInitialAppState();
    current.relationshipStartDate = "2026-02-14";
    current.bonusPoints.sevgi = 20;
    current.loveNotes = [
      {
        id: "our-note",
        author: "sevgi",
        text: "İyi ki biz.",
        createdAt: "2026-12-12",
        updatedAt: 456,
      },
    ];
    const legacy = parseAppStateBackup(
      JSON.stringify({ movies: [movie], bonusPoints: { adil: 7 } }),
    );
    const merged = mergeAppState(current, legacy);
    assert.deepEqual(merged.movies, [movie]);
    assert.equal(merged.relationshipStartDate, current.relationshipStartDate);
    assert.deepEqual(merged.loveNotes, current.loveNotes);
    assert.deepEqual(merged.activities, current.activities);
    assert.deepEqual(merged.bonusPoints, { adil: 7, sevgi: 20 });
    assert.deepEqual(merged.partnerStatuses, current.partnerStatuses);
  });

  it("film ekranini cokerten eksik ratings alanini reddeder", () => {
    const { ratings: _ratings, ...withoutRatings } = movie;
    assert.throws(
      () => parseAppStateBackup(JSON.stringify({ movies: [withoutRatings] })),
      /movies\[0\]\.ratings/,
    );
  });

  it("liste yerine nesne ve null kayitlari reddeder", () => {
    assert.throws(() => parseAppStateBackup('{"movies":{}}'), /movies/);
    assert.throws(
      () => parseAppStateBackup('{"movies":[null]}'),
      /movies\[0\]/,
    );
    assert.throws(
      () => parseAppStateBackup('{"savingEntries":null}'),
      /savingEntries/,
    );
  });

  it("gecersiz sayilari, secenekleri, kayit sahiplerini ve tarihleri reddeder", () => {
    for (const changed of [
      { ...movie, updatedAt: -1 },
      { ...movie, updatedAt: "123" },
      { ...movie, ratings: { sevgi: 6 } },
      { ...movie, ratings: { unknown: 4 } },
      { ...movie, mediaType: "unknown" },
      { ...movie, addedBy: "unknown" },
      { ...movie, watchedAt: "2026-02-30" },
    ])
      assert.throws(
        () => parseAppStateBackup(JSON.stringify({ movies: [changed] })),
        /Geçersiz yedek/,
      );
    assert.throws(
      () => parseAppStateBackup('{"bonusPoints":{"adil":1e999}}'),
      /sonlu/,
    );
    assert.throws(
      () => parseAppStateBackup('{"relationshipStartDate":"2026-13-01"}'),
      /tarih/,
    );
    assert.throws(
      () =>
        parseAppStateBackup(
          '{"monthlyTargets":{"2026-12":{"monthKey":"2026-11","amount":100,"updatedAt":123}}}',
        ),
      /aynı ay/,
    );
  });

  it("tekrarlanan kimlikleri ve eksik yarisma skorlarini reddeder", () => {
    assert.throws(
      () => parseAppStateBackup(JSON.stringify({ movies: [movie, movie] })),
      /tekrar/,
    );
    const challenge = {
      id: "our-challenge", title: "Kendi yarışmamız", description: "",
      icon: "trophy", targetScore: 10, createdBy: "adil", updatedAt: 123,
      scores: { adil: 1 },
    };
    assert.throws(
      () => parseAppStateBackup(JSON.stringify({ challenges: [challenge] })),
      /scores\.sevgi/,
    );
  });

  it("bos, baska uygulamaya ait ve gecersiz JSON yedeklerini reddeder", () => {
    for (const json of [
      "",
      "null",
      "[]",
      "{}",
      '{"hello":"world"}',
      '{"movies":[],"unexpected":true}',
    ]) {
      assert.throws(() => parseAppStateBackup(json), /yedek|Yedek/);
    }
  });

  it("2 MiB UTF-8 sinirini ve asiri derin verileri reddeder", () => {
    const tooLarge = JSON.stringify({
      movies: [],
      extra: "ş".repeat(1024 * 1024),
    });
    assert.throws(() => parseAppStateBackup(tooLarge), /2 MiB/);
    const deep = {
      movies: [],
      extra: Array.from({ length: 18 }).reduce<unknown>(
        (value) => [value],
        "leaf",
      ),
    };
    assert.throws(() => parseAppStateBackup(JSON.stringify(deep)), /iç içe/);
    assert.throws(
      () => parseAppStateBackup('{"movies":[],"__proto__":{}}'),
      /desteklenmeyen/,
    );
  });
});
