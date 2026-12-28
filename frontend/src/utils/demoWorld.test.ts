import assert from "node:assert/strict";
import test from "node:test";
import { sendRoomWatch, subscribeRoomWatch } from "@/services/cloudService";
import { createDemoRoom, createDemoState, DEMO_ROOM_ID, DEMO_USER } from "./demoWorld";
import { parseAppStateBackup } from "./validateBackup";

test("the example world is a valid, two-person record set for any day", () => {
  for (const now of [Date.UTC(2026, 11, 28, 12), Date.UTC(2027, 0, 1, 0, 5), Date.UTC(2028, 1, 29, 23, 50)]) {
    const state = createDemoState(now);
    const parsed = parseAppStateBackup(JSON.stringify(state));
    assert.equal(parsed.loveNotes.length, 1);
    assert.equal(parsed.savingEntries.length, 3);
    assert.equal(parsed.movies.length, 3);
    assert.equal(parsed.challenges[0].stepRace?.entries.sevgi?.manual, 13150);
    assert.ok(state.savingEntries.every(entry => entry.createdAt.startsWith(entry.monthKey)));
  }
  const room = createDemoRoom();
  assert.equal(room.members.length, 2);
  assert.equal(room.members.find(member => member.partner === room.partner)?.userId, DEMO_USER.id);
});

test("its watch room works alone, without a server or an account", async () => {
  const seen: string[] = [];
  const stop = subscribeRoomWatch(DEMO_ROOM_ID, () => assert.fail("no partner can speak here"), status => seen.push(status));
  await sendRoomWatch(DEMO_ROOM_ID, { type: "watch-hello" });
  stop();
  assert.deepEqual(seen, ["connected"]);
});
