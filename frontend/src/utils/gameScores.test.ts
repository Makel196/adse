import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import type { ChallengeItem, CoupleAppState } from "../../../shared/types/domain";
import { syncWithRevision } from "./cloudProtocol";
import {
  adjustChallenge, calendarWindow, canRefreshRace, canStartToday, createStepRace, getGameScores, isRunning,
  MAX_STEP_TOTAL, RACE_DAY, resetChallenge, resetScores, shareSteps, validRaceWindow,
} from "./gameScores";
import { mergeAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";

const t = Date.UTC(2026, 11, 13, 9);
const zero = { adil: 0, sevgi: 0 };
const manual: ChallengeItem = {
  id: "poem", title: "Bir dize daha", description: "", icon: "note",
  scores: zero, targetScore: 3, createdBy: "adil", updatedAt: t,
};
const world = (...challenges: ChallengeItem[]): CoupleAppState => ({ ...createInitialAppState(), challenges });
const start = (state = world(), at = t) => createStepRace(state, "adil", 1, at)!;
const restore = (state: CoupleAppState) => parseAppStateBackup(JSON.stringify(state));

describe("step competitions", () => {
  it("only starts a 24, 72 or 168 hour race and allows one active race per world", () => {
    for (const days of [0, 2, 1.3, 8, NaN]) assert.equal(createStepRace(world(), "adil", days, t), null);
    for (const days of [1, 3, 7]) {
      const item = createStepRace(world(), "sevgi", days, t)!;
      const race = item.stepRace!;
      assert.deepEqual(race, { startedAt: t, endsAt: t + days * RACE_DAY, entries: {} });
      assert.equal(isRunning(race, race.endsAt), false);
      assert.equal(canRefreshRace(race, t - 1), false);
      assert.equal(start(world(item), race.endsAt - 1), null);
      assert.ok(start(world(item), race.endsAt));
      assert.equal(canRefreshRace(race, race.endsAt + RACE_DAY - 1), true);
      assert.equal(canRefreshRace(race, race.endsAt + RACE_DAY), false);
      assert.equal(adjustChallenge(item, "adil", 1, t + 1), item);
      assert.equal(resetChallenge(item, t + 1), item);
    }
  });

  it("replaces Samsung totals, accepts corrections and ignores duplicates, stale and invalid readings", () => {
    const item = start();
    const first = shareSteps(item, "adil", 3_250, t + 10, t + 10);
    assert.deepEqual(getGameScores(world(first)), { adil: 3, sevgi: 0 });
    assert.equal(shareSteps(first, "adil", 3_250, t + 11, t + 11), first);
    assert.equal(shareSteps(first, "adil", 5_000, t + 9, t + 15), first);
    for (const total of [-1, Infinity, 1.5, NaN, MAX_STEP_TOTAL + 1]) {
      assert.equal(shareSteps(first, "adil", total, t + 20, t + 20), first);
    }
    const corrected = shareSteps(first, "adil", 2_999, t + 25, t + 25);
    const merged = mergeAppState(world(first), world(corrected));
    assert.deepEqual(getGameScores(merged), { adil: 2, sevgi: 0 });
    const end = t + RACE_DAY;
    const last = shareSteps(corrected, "adil", 2_999, end + 1, end + 1);
    assert.equal(last.stepRace?.entries.adil?.measuredAt, end + 1);
    assert.equal(shareSteps(last, "adil", 3_100, end + RACE_DAY, end + RACE_DAY), last);
  });

  it("replaces a partial step count with the complete race total even after the first post-finish sync", () => {
    const end = t + RACE_DAY;
    const early = shareSteps(start(), "adil", 1321, t + 90_000, t + 90_000);
    const partial = shareSteps(early, "adil", 1321, end + 1, end + 1);
    const late = shareSteps(partial, "adil", 6174, end + 90_000, end + 90_000);
    const partner = shareSteps(partial, "sevgi", 4100, end + 1, end + 1);
    for (const merged of [mergeAppState(world(late), world(partner)), mergeAppState(world(partner), world(late))]) {
      assert.equal(merged.challenges[0].stepRace?.entries.adil?.total, 6174);
      assert.deepEqual(getGameScores(merged), { adil: 6, sevgi: 4 });
    }
  });

  it("preserves both phones' overlapping edits on revision conflict without a write loop", async () => {
    const race = start();
    const a = world(shareSteps(race, "adil", 2_201, t + 2, t + 2));
    const b = world(shareSteps(race, "sevgi", 3_702, t + 1, t + 1));
    let server = world(race), revision = 1, writes = 0;
    const sync = (phone: CoupleAppState) => syncWithRevision(() => phone,
      async () => ({ payload: restore(server), revision }),
      async (payload, expected) => {
        if (++writes === 1) { server = b; revision++; }
        if (revision !== expected) return { applied: false, revision };
        server = restore(payload);
        return { applied: true, revision: ++revision };
      });
    const first = await sync(a);
    assert.deepEqual(getGameScores(first), { adil: 2, sevgi: 3 });
    assert.deepEqual(getGameScores(await sync(b)), { adil: 2, sevgi: 3 });
    assert.equal(writes, 2);
    await sync(world(shareSteps(first.challenges[0], "adil", 4_001, t + 3, t + 3)));
    assert.deepEqual(getGameScores(await sync(b)), { adil: 4, sevgi: 3 });
    assert.equal(writes, 3);
  });

  it("distinguishes a real zero from withdrawn data, even after an old backup is merged", () => {
    const a = shareSteps(start(), "adil", 0, t + 1, t + 1);
    const b = shareSteps(a, "sevgi", 2_301, t + 2, t + 2);
    const withdrawn = restore(world(shareSteps(b, "sevgi", undefined, t + 3, t + 3)));
    for (const state of [mergeAppState(world(b), withdrawn), mergeAppState(withdrawn, world(b))]) {
      assert.equal(state.challenges[0].stepRace!.entries.adil?.total, 0);
      assert.equal(state.challenges[0].stepRace!.entries.sevgi?.total, undefined);
      assert.deepEqual(getGameScores(state), zero);
    }
  });

  it("converges on one simultaneous start without transferring another race's data", () => {
    const a = { ...start(), id: "walk-a" };
    const b = { ...shareSteps(start(), "sevgi", 2_359, t + 1, t + 1), id: "walk-b" };
    for (const state of [mergeAppState(world(a), world(b)), mergeAppState(world(b), world(a))]) {
      assert.deepEqual(state.challenges.filter(item => !item.deleted).map(c => c.id), ["walk-a"]);
      assert.ok(state.challenges.every(item => !Object.keys(item.stepRace!.entries).length));
      assert.deepEqual(getGameScores(mergeAppState(state, world(b))), zero);
    }
  });
});

describe("Samsung calendar day races", () => {
  const noon = new Date(2026, 11, 10, 12).getTime();
  const day = calendarWindow(noon);
  const today = () => createStepRace(world(), "adil", "today", noon)!;
  const close = (item: ChallengeItem, at: number): ChallengeItem =>
    ({ ...item, stepRace: { ...item.stepRace!, closedAt: at }, updatedAt: at });

  it("uses local midnights, separates neighbouring dates and replaces an overcount without changing the partner", () => {
    const item = today();
    assert.deepEqual(item.stepRace, {
      startedAt: new Date(2026, 11, 10).getTime(), endsAt: new Date(2026, 11, 11).getTime(),
      calendarDay: true, entries: {},
    });
    assert.equal(item.updatedAt, noon);
    assert.equal(canStartToday(world(item), noon), false);
    assert.equal(canStartToday(world(item), day.endsAt), true);
    const high = shareSteps(item, "adil", 14_260, noon, noon);
    const corrected = restore(world(shareSteps(high, "adil", 5_174, noon + 1, noon + 1)));
    const other = world(shareSteps(high, "sevgi", 9_086, noon + 2, noon + 2));
    for (const merged of [mergeAppState(corrected, other), mergeAppState(other, corrected)]) {
      assert.equal(merged.challenges[0].stepRace?.calendarDay, true);
      assert.equal(merged.challenges[0].stepRace?.entries.adil?.total, 5_174);
      assert.deepEqual(getGameScores(merged), { adil: 5, sevgi: 9 });
    }
  });

  it("round-trips 23 and 25 hour days on another time zone without changing the shared instants", () => {
    const originalZone = process.env.TZ;
    const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      for (const [month, date, hours] of [[2, 29, 23], [9, 25, 25]]) {
        process.env.TZ = "Europe/Berlin";
        const localNoon = new Date(2026, month, date, 12).getTime();
        const item = createStepRace(world(), "adil", "today", localNoon)!;
        const { startedAt, endsAt } = item.stepRace!;
        assert.equal(startedAt, new Date(2026, month, date).getTime());
        assert.equal(endsAt, new Date(2026, month, date + 1).getTime());
        assert.equal(endsAt - startedAt, hours * 3_600_000);
        process.env.TZ = "Asia/Tokyo";
        assert.deepEqual(restore(world(item)).challenges[0].stepRace, item.stepRace);
        assert.equal(validRaceWindow({ startedAt, endsAt, entries: {} }), false);
      }
    } finally {
      // Deleting TZ alone leaves V8 in the last explicitly assigned zone on Windows.
      process.env.TZ = originalZone ?? defaultZone;
      if (originalZone === undefined) delete process.env.TZ;
    }
  });

  it("rejects non-calendar flags, arbitrary start times and implausible day lengths", () => {
    const item = today();
    for (const change of [
      { calendarDay: false }, { calendarDay: "true" }, { calendarDay: null },
      { startedAt: day.startedAt + 1, endsAt: day.endsAt + 1 },
      { endsAt: day.endsAt + 60_000 }, { endsAt: day.endsAt + RACE_DAY }, { endsAt: day.startedAt + 22 * 3_600_000 },
    ]) {
      const stepRace = { ...item.stepRace, ...change };
      assert.throws(() => parseAppStateBackup(JSON.stringify({ challenges: [{ ...item, stepRace }] })), /stepRace/);
    }
    assert.equal(createStepRace(world(), "adil", "today", NaN), null);
  });

  it("does not reuse steps from an earlier race, even if it ended or was closed this morning", () => {
    const previous = start(world(), day.startedAt - RACE_DAY);
    assert.equal(canStartToday(world(previous), noon), true);
    const ended = start(world(), day.startedAt - RACE_DAY + 1);
    const closed = close(start(world(), noon - 100), noon - 1);
    for (const state of [world(ended), world(closed), resetScores(world(today()), "adil", noon + 1)])
      assert.equal(createStepRace(state, "sevgi", "today", noon + 2), null);
    assert.equal(canStartToday(world({ ...closed, deleted: true }), noon), true);
    assert.ok(start(world(closed), noon));
  });

  it("preserves existing timed races when a stale phone starts a retroactive daily race", () => {
    const timed = shareSteps(start(world(), noon - 100), "adil", 2_500, noon - 10, noon - 10);
    const daily = shareSteps(today(), "adil", 5_174, noon, noon);
    for (const existing of [timed, close(timed, noon - 1)]) {
      for (const merged of [mergeAppState(world(existing), world(daily)), mergeAppState(world(daily), world(existing))]) {
        assert.deepEqual(merged.challenges.filter(c => !c.deleted), [existing]);
        assert.deepEqual(merged.challenges.find(c => c.id === daily.id)?.stepRace?.entries, {});
        assert.equal(getGameScores(merged).adil, 2);
      }
    }
  });

  it("settles offline duplicate starts deterministically, preserving closed results and withdrawals", () => {
    const a = { ...shareSteps(today(), "adil", 5_174, noon, noon), id: "day-a" };
    const b = { ...shareSteps(today(), "adil", 9_086, noon, noon), id: "day-b" };
    for (const merged of [mergeAppState(world(a), world(b)), mergeAppState(world(b), world(a))]) {
      assert.deepEqual(merged.challenges.filter(c => !c.deleted).map(c => c.id), [a.id]);
      assert.equal(getGameScores(merged).adil, 5);
    }
    const archived = close(a, noon + 5);
    const other = close(b, noon + 10);
    const merged = mergeAppState(world(other), world(archived));
    assert.equal(getGameScores(merged).adil, 5);
    assert.equal(merged.challenges.filter(c => c.stepRace?.closedAt).length, 2);
    const withdrawn = shareSteps(archived, "adil", undefined, noon + 15, noon + 15);
    assert.deepEqual(getGameScores(mergeAppState(merged, world(withdrawn))), zero);
    const next = start(world(archived), noon + 5);
    assert.equal(mergeAppState(world(next), world(archived)).challenges.filter(c => !c.deleted).length, 2);
  });

  it("never imports a mixed-source total from a snapshot missing the day marker, but honors withdrawals", () => {
    const samsung = shareSteps(today(), "adil", 5_174, noon, noon);
    const legacy = { ...samsung, stepRace: { ...samsung.stepRace!, calendarDay: undefined } };
    const mixed = shareSteps(legacy, "adil", 14_260, noon + 1, noon + 1);
    for (const merged of [mergeAppState(world(samsung), world(mixed)), mergeAppState(world(mixed), world(samsung))]) {
      assert.equal(merged.challenges[0].stepRace?.calendarDay, true);
      assert.equal(getGameScores(merged).adil, 5);
      const withdrawn = shareSteps(mixed, "adil", undefined, noon + 2, noon + 2);
      assert.deepEqual(getGameScores(mergeAppState(merged, world(withdrawn))), zero);
    }
  });
});

describe("scores and rounds", () => {
  it("merges each participant's taps, supports undo and never adds after the winning tap", () => {
    const a = adjustChallenge(manual, "adil", 1, t + 1);
    const b = adjustChallenge(manual, "sevgi", 1, t + 2);
    const both = mergeAppState(world(a), world(b)).challenges[0];
    assert.deepEqual(both.scores, { adil: 1, sevgi: 1 });
    const second = adjustChallenge(both, "adil", 1, t + 3);
    const won = adjustChallenge(second, "adil", 1, t + 4);
    assert.equal(adjustChallenge(won, "sevgi", 1, t + 5), won);
    assert.equal(adjustChallenge(manual, "adil", -1, t + 5), manual);
    const undo = adjustChallenge(won, "adil", -1, t + 6);
    assert.deepEqual(mergeAppState(world(won), world(undo)).challenges[0].scores, second.scores);
  });

  it("keeps a rematch independent from other games and older higher scores", () => {
    const previous = adjustChallenge(manual, "sevgi", 1, t + 2);
    const other = { ...previous, id: "other" };
    const reset = resetChallenge(previous, t + 3);
    const stale = adjustChallenge(previous, "sevgi", 1, t + 8);
    const state = mergeAppState(world(stale, other), world(reset, other));
    assert.deepEqual(getGameScores(state), { adil: 0, sevgi: 1 });
    assert.deepEqual(state.challenges[0].scores, zero);
  });

  it("freezes a closed race and permits later removal without reviving the score", () => {
    const before = shareSteps(start(), "adil", 1_200, t + 10, t + 10);
    const closed = { ...before, stepRace: { ...before.stepRace!, closedAt: t + 20 }, updatedAt: t + 20 };
    const newer = shareSteps(before, "adil", 5_200, t + 30, t + 30);
    assert.equal(shareSteps(closed, "adil", 7_000, t + 40, t + 40), closed);
    assert.equal(getGameScores(mergeAppState(world(newer), world(closed))).adil, 1);
    const gone = shareSteps(closed, "adil", undefined, t + 50, t + 50);
    assert.equal(getGameScores(mergeAppState(world(closed), world(gone))).adil, 0);
  });

  it("resets both totals, preserves the previous snapshot and resists stale scores in either direction", () => {
    const first = adjustChallenge(manual, "adil", 1, t + 2);
    const race = shareSteps(start(), "sevgi", 5_920, t + 3, t + 3);
    const before = { ...world(first, race), bonusPoints: { adil: 8, sevgi: 3 } };
    const reset = restore(resetScores(before, "sevgi", t + 4));
    assert.deepEqual(reset.scoreSeasons?.[0].scores, { adil: 9, sevgi: 8 });
    assert.equal(reset.challenges[1].stepRace?.closedAt, t + 4);
    assert.deepEqual(getGameScores(reset), zero);
    const nextRace = shareSteps(start(reset, t + 5), "adil", 1_212, t + 6, t + 6);
    const next = { ...reset, challenges: [nextRace, adjustChallenge(reset.challenges[0], "sevgi", 1, t + 6), reset.challenges[1]] };
    const stale = { ...before, bonusPoints: { adil: 42, sevgi: 90 }, lastModifiedAt: t + 100 };
    for (const synced of [mergeAppState(next, stale), mergeAppState(stale, next)]) {
      assert.deepEqual(getGameScores(synced), { adil: 1, sevgi: 1 });
      assert.deepEqual(synced.scoreSeasons, reset.scoreSeasons);
    }
  });

  it("retains only ten rounds and never adds an older phone's clock-skewed race", () => {
    let current = world();
    for (let index = 1; index <= 12; index++) current = resetScores(current, "adil", t + index);
    const stale = world(shareSteps(start(world(), t + 25), "sevgi", 2_050, t + 27, t + 27));
    const state = mergeAppState(stale, current);
    assert.equal(state.scoreSeasons?.length, 10);
    assert.equal(state.scoreSeasons?.at(-1)?.updatedAt, t + 3);
    assert.deepEqual(getGameScores(state), zero);
    assert.ok(state.challenges[0].stepRace?.closedAt);
  });

  it("reads older backups and rejects invalid race durations, measurements and participants", () => {
    assert.equal(restore(world(manual)).scoreSeasons, undefined);
    const item = start();
    for (const change of [
      { endsAt: t + 2 * RACE_DAY }, { closedAt: t - 1 },
      { entries: { guest: { measuredAt: t } } },
      { entries: { adil: { total: -1, measuredAt: t } } },
      { entries: { sevgi: { total: 100, measuredAt: t + 3 * RACE_DAY } } },
    ]) {
      const race = { ...item.stepRace, ...change };
      assert.throws(() => parseAppStateBackup(JSON.stringify({ challenges: [{ ...item, stepRace: race }] })), /stepRace/);
    }
  });
});
