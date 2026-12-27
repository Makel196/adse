import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { createStepRace, getGameScores, MAX_MANUAL_STEPS, RACE_DAY, setManualSteps, shareSteps, stepCount } from "./gameScores";
import { mergeAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";

const start = Date.UTC(2026, 11, 27, 9);
const base = createInitialAppState();
const race = createStepRace(base, "adil", 1, start)!;
const world = (item: typeof race) => ({ ...base, challenges: [item] });

describe("typed-in steps", () => {
  it("stay apart from readings, which replace only the measured part", () => {
    let item = setManualSteps(race, "adil", 2500, start + 10);
    assert.equal(stepCount(item.stepRace!.entries.adil), 2500);
    item = shareSteps(item, "adil", 7500, start + 20, start + 20);
    item = shareSteps(item, "adil", 7600, start + 30, start + 30);
    assert.deepEqual(item.stepRace!.entries.adil, { total: 7600, manual: 2500, measuredAt: start + 30 });
    assert.equal(getGameScores(world(item)).adil, 10);
    const removed = setManualSteps(item, "adil", 0, start + 40);
    assert.deepEqual(removed.stepRace!.entries.adil, { total: 7600, measuredAt: start + 40 });
    assert.equal(stepCount(shareSteps(item, "adil", undefined, start + 50, start + 50).stepRace!.entries.adil), undefined);
  });

  it("reject invalid amounts and finished races", () => {
    for (const steps of [-1, 0.5, NaN, MAX_MANUAL_STEPS + 1, 0]) assert.equal(setManualSteps(race, "adil", steps, start + 10), race);
    assert.equal(setManualSteps(race, "adil", 100, start + 2 * RACE_DAY + 1), race);
    const closed = { ...race, stepRace: { ...race.stepRace!, closedAt: start + 5 } };
    assert.equal(setManualSteps(closed, "adil", 100, start + 10), closed);
  });

  it("sync beside the partner's steps and survive a backup", () => {
    const mine = world(setManualSteps(race, "adil", 2500, start + 10));
    const theirs = world(shareSteps(race, "sevgi", 4000, start + 12, start + 12));
    const merged = mergeAppState(mine, theirs);
    assert.deepEqual(getGameScores(merged), { adil: 2, sevgi: 4 });
    assert.deepEqual(mergeAppState(merged, theirs).challenges, merged.challenges);
    assert.deepEqual(parseAppStateBackup(JSON.stringify(merged)).challenges[0].stepRace, JSON.parse(JSON.stringify(merged.challenges[0].stepRace)));
  });
});
