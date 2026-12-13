import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { describe, it, type TestContext } from "node:test";
import { scheduleStepRefresh } from "../services/stepRefresh";
import { RACE_DAY } from "./gameScores";

const start = Date.UTC(2026, 11, 13, 9);
const race = { startedAt: start - 60_000, endsAt: start - 60_000 + RACE_DAY };

function fixture(t: TestContext, options: { checked?: number; endsAt?: number; closedAt?: number } = {}) {
  let now = start;
  let nextId = 0;
  const timers = new Map<number, { due: number; callback(): void }>();
  const document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    documentElement: { dataset: { introToken: "a".repeat(32) } },
  });
  const window = Object.assign(new EventTarget(), {
    setTimeout(callback: () => void, delay: number) {
      assert.equal(timers.size, 0, "only one retry or poll should be scheduled");
      timers.set(++nextId, { due: now + delay, callback });
      return nextId;
    },
    clearTimeout(id: number) { timers.delete(id); },
  });
  const restore: Array<() => void> = [];
  t.after(() => { for (const reset of restore.reverse()) reset(); });
  for (const [name, value] of Object.entries({ window, document })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    restore.push(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  t.mock.method(Date, "now", () => now);
  const calls: number[] = [];
  const state = { checked: options.checked ?? 0, busy: false, attempts: 0 };
  const endsAt = options.endsAt ?? race.endsAt;
  const dispose = scheduleStepRefresh({
    race: { startedAt: endsAt - RACE_DAY, endsAt, closedAt: options.closedAt },
    lastChecked: () => state.checked,
    read: () => {
      state.attempts++;
      if (state.busy) return false;
      calls.push(now - start);
      state.checked = now;
      return true;
    },
  });
  restore.push(() => {
    dispose();
    assert.equal(timers.size, 0);
    assert.equal(getEventListeners(document, "visibilitychange").length, 0);
    for (const event of ["adse-app-hidden", "adse-app-resumed", "adse-intro-ready", "focus",
      "pageshow", "pagehide", "adse-steps-refresh"]) assert.equal(getEventListeners(window, event).length, 0);
  });
  function advance(ms: number) {
    const end = now + ms;
    for (let i = 0; i < 100; i++) {
      const [entry] = timers;
      if (!entry || entry[1].due > end) { now = end; return; }
      timers.delete(entry[0]);
      now = entry[1].due;
      entry[1].callback();
    }
    assert.fail("the timer did not settle");
  }
  return {
    advance, window, document, state, calls, timers, dispose,
    emit(type: string) { window.dispatchEvent(new Event(type)); },
    visible(visible: boolean) {
      document.visibilityState = visible ? "visible" : "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

describe("foreground step refresh", () => {
  it("checks again after successful but potentially incomplete totals, then every two minutes", t => {
    const b = fixture(t);
    b.advance(240_000);
    assert.deepEqual(b.calls, [0, 15_000, 45_000, 120_000, 240_000]);
  });

  it("does not repeat a just-connected or manually requested read", t => {
    const b = fixture(t, { checked: start });
    b.advance(14_000);
    b.emit("adse-steps-refresh");
    b.emit("focus");
    b.advance(60_000);
    assert.deepEqual(b.calls, [29_000, 59_000]);
  });

  it("coalesces Android resume and focus, including after a short trip to Samsung Health", t => {
    const b = fixture(t);
    b.advance(2_000);
    b.emit("adse-app-hidden");
    b.emit("focus");
    b.advance(5_000);
    b.emit("adse-intro-ready");
    b.emit("adse-app-resumed");
    b.visible(true);
    b.emit("focus");
    b.advance(999);
    assert.deepEqual(b.calls, [0]);
    b.advance(44_001);
    assert.deepEqual(b.calls, [0, 8_000, 22_000, 52_000]);
  });

  it("stops when hidden or cached and only catches up once when all visibility gates reopen", t => {
    const b = fixture(t);
    b.visible(false);
    b.emit("adse-app-resumed");
    b.advance(150_000);
    b.emit("pagehide");
    b.visible(true);
    b.emit("focus");
    b.advance(150_000);
    assert.deepEqual(b.calls, []);
    b.emit("pageshow");
    b.advance(1_000);
    assert.deepEqual(b.calls, [301_000]);
    b.emit("adse-app-hidden");
    b.advance(150_000);
    b.emit("adse-app-resumed");
    b.advance(1_000);
    assert.deepEqual(b.calls, [301_000, 452_000]);
  });

  it("bounds retries while the token or the bridge is unavailable", t => {
    const b = fixture(t);
    b.document.documentElement.dataset.introToken = "";
    b.advance(6_000);
    assert.equal(b.state.attempts, 0);
    b.document.documentElement.dataset.introToken = "b".repeat(32);
    b.state.busy = true;
    b.emit("adse-intro-ready");
    b.advance(14_000);
    assert.equal(b.state.attempts, 3);
    b.state.busy = false;
    b.advance(1_000);
    assert.deepEqual(b.calls, [21_000]);
  });

  it("refreshes after a successful post-race read until the 24-hour grace expires", t => {
    const b = fixture(t, { endsAt: start - RACE_DAY + 45_000, checked: start - 10_000 });
    b.advance(120_000);
    assert.deepEqual(b.calls, [0, 15_000]);
    assert.equal(b.timers.size, 0);
    assert.equal(getEventListeners(b.window, "focus").length, 0);
  });

  it("never reads a closed race", t => {
    const b = fixture(t, { closedAt: start });
    b.emit("focus");
    b.advance(60_000);
    assert.equal(b.state.attempts, 0);
  });

  it("waits for the start even if a partner's clock is ahead and cancels on disposal", t => {
    const b = fixture(t, { endsAt: start + RACE_DAY + 5_000 });
    b.advance(5_000);
    assert.deepEqual(b.calls, []);
    b.advance(1);
    assert.deepEqual(b.calls, [5_001]);
    b.dispose();
    b.emit("adse-steps-refresh");
    b.advance(240_000);
    assert.deepEqual(b.calls, [5_001]);
  });
});
