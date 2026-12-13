import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { activityIdeas, hasActivity, planActivity } from "./activityIdeas";
import { mergeAppState } from "./mergeState";
import { parseAppStateBackup } from "./validateBackup";

describe("shared activity suggestions", () => {
  it("only adds chosen cards to a clean world and keeps every card compatible with backups", () => {
    const state = createInitialAppState();
    assert.equal(state.activities.length, 0);
    const deck = Object.values(activityIdeas).flat();
    for (const idea of deck) {
      state.activities = planActivity(state.activities, idea, "sevgi", 1000);
    }
    assert.equal(state.activities.length, deck.length);
    assert.deepEqual(parseAppStateBackup(JSON.stringify(state)).activities, state.activities);
  });

  it("coalesces independent saves of the same card from both phones and leaves completed plans intact", () => {
    const idea = activityIdeas.remote[0];
    const first = createInitialAppState();
    const second = createInitialAppState();
    first.activities = planActivity([], idea, "adil", 101);
    second.activities = planActivity([], idea, "sevgi", 102);
    const merged = mergeAppState(first, second).activities;
    assert.equal(merged.length, 1);
    assert.deepEqual(mergeAppState(second, first).activities, merged);
    merged[0].completed = true;
    assert.equal(planActivity(merged, { ...idea, title: "Yenilenen başlık" }, "adil", 104), merged);
    assert.equal(merged[0].completed, true);
  });

  it("re-adds deleted ideas once, even if the deleted record has a newer timestamp", () => {
    const idea = activityIdeas.together[0];
    const before = createInitialAppState();
    before.activities = planActivity([], idea, "adil", 100);
    before.activities[0].deleted = true;
    const after = { ...before, activities: planActivity(before.activities, idea, "sevgi", 90) };
    const merged = mergeAppState(before, after);
    assert.equal(merged.activities.length, 1);
    assert.equal(merged.activities[0].addedBy, "sevgi");
    assert.ok(!merged.activities[0].deleted);
    assert.ok(before.activities[0].deleted);
  });

  it("recognizes matching custom titles in Turkish while allowing distinct plans with different details", () => {
    const idea = activityIdeas.together[0];
    const custom = { title: `  ${idea.title.toLocaleUpperCase("tr-TR")}  `, category: idea.category, description: "Pazar" };
    const plans = planActivity([], custom, "adil", 10);
    assert.equal(hasActivity(plans, idea), true);
    assert.equal(planActivity(plans, idea, "sevgi", 11), plans);
    assert.equal(planActivity(plans, { ...custom, title: "   " }, "adil", 12), plans);
    assert.equal(planActivity(plans, { ...custom, description: "Salı" }, "adil", 13).length, 2);
  });
});
