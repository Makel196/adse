import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { describe, it, type TestContext } from "node:test";
import type { StepRace } from "@shared/types";
import { hasDailySteps, hasStepComparison, hasStepReader, parseStepResult, requestDailySteps, requestSteps } from "../services/stepReader";
import { calendarWindow, MAX_STEP_TOTAL, RACE_DAY } from "./gameScores";

const eventName = "adse-steps-result";
const token = "0123456789abcdef".repeat(2);
const now = Date.now();
function race(days = 1, startedAt = now - 60_000): StepRace {
  return { startedAt, endsAt: startedAt + days * RACE_DAY, entries: {} };
}

/** Simulated WebView. No location changes, timers, permissions or health providers outside this fixture. */
function bridge(t: TestContext) {
  let nextTimer = 0;
  const timers = new Map<number, { callback: () => void; delay: number }>();
  const calls: URL[] = [];
  const document = { visibilityState: "visible", documentElement: { dataset: { introToken: token as string | undefined } } };
  const navigator = { userAgent: "Android ADSEAndroid/2.14.0" };
  const window = Object.assign(new EventTarget(), {
    location: { assign(url: string) { calls.push(new URL(url)); } },
    setTimeout(callback: () => void, delay: number) {
      timers.set(++nextTimer, { callback, delay });
      return nextTimer;
    },
    clearTimeout(id: number) { timers.delete(id); },
  });
  for (const [name, value] of Object.entries({ window, document, navigator })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const controllers: AbortController[] = [];
  t.after(() => {
    assert.equal(getEventListeners(window, eventName).length, 0, "native result listeners must be released");
    assert.equal(timers.size, 0, "timeouts must be cleared");
    for (const c of controllers) assert.equal(getEventListeners(c.signal, "abort").length, 0);
  });
  return {
    calls, navigator, document, window, timers,
    controller() {
      const controller = new AbortController();
      controllers.push(controller);
      return controller;
    },
    id(index: number) { return calls[index].searchParams.get("request")!; },
    emit(detail: unknown) { window.dispatchEvent(Object.assign(new Event(eventName), { detail })); },
    expire(delay: number) {
      const match = [...timers.values()].find(timer => timer.delay === delay);
      assert.ok(match, "the expected timeout was scheduled");
      match.callback();
    },
  };
}

describe("Samsung Health WebView bridge", () => {
  it("keeps the two local Samsung days independent of each other and of race consent", async t => {
    const b = bridge(t);
    const preview = () => requestDailySteps(b.controller().signal);
    b.navigator.userAgent = "ADSEAndroid/2.17.0";
    assert.equal(hasDailySteps(), false);
    assert.deepEqual(await preview(), { status: "update" });
    assert.equal(b.calls.length, 0);
    b.navigator.userAgent = "ADSEAndroid/2.18.0";
    const today = calendarWindow(now);
    const yesterday = calendarWindow(today.startedAt - 1);
    const result = { status: "days", todayTotal: 5174, yesterdayTotal: 9086, dayStart: today.startedAt, measuredAt: now };
    const pending = preview();
    const query = b.calls[0].searchParams;
    assert.equal(query.get("action"), "days");
    assert.equal(query.get("start"), String(yesterday.startedAt));
    assert.equal(query.get("end"), String(today.endsAt));
    assert.equal(query.has("mode"), false);
    const response = { ...result, request: b.id(0) };
    b.emit({ ...response, records: ["discard"], combinedTotal: 20000 });
    assert.deepEqual(await pending, result);
    assert.deepEqual(parseStepResult(response, b.id(0), race(), now), { status: "error" });
    for (const patch of [{ todayTotal: 0, yesterdayTotal: null }, { todayTotal: null, yesterdayTotal: 0 }]) {
      const request = preview();
      b.emit({ ...result, request: b.id(b.calls.length - 1), ...patch });
      assert.deepEqual(await request, { ...result, ...patch });
    }
    for (const invalid of [{ status: "ok", total: 100 }, { dayStart: yesterday.startedAt },
      { measuredAt: today.startedAt - 1 }, { measuredAt: today.endsAt }, { yesterdayTotal: -1 },
      { todayTotal: 0.1 }, { todayTotal: undefined }, { yesterdayTotal: MAX_STEP_TOTAL + 1 }]) {
      const request = preview();
      b.emit({ ...result, request: b.id(b.calls.length - 1), ...invalid });
      assert.deepEqual(await request, { status: "error" });
    }
    const controller = b.controller();
    const aborted = requestDailySteps(controller.signal);
    controller.abort();
    assert.deepEqual(await aborted, { status: "cancelled" });
  });

  it("requires the new native grant and local midnights for a Samsung calendar competition", async t => {
    const b = bridge(t);
    const daily: StepRace = { ...calendarWindow(now), calendarDay: true, entries: {} };
    b.navigator.userAgent = "ADSEAndroid/2.17.0";
    assert.deepEqual(await requestSteps("connect", daily), { status: "update" });
    b.navigator.userAgent = "ADSEAndroid/2.18.0";
    for (const action of ["compare", "connect-all", "read-all"] as const)
      assert.deepEqual(await requestSteps(action, daily), { status: "error" });
    const hour = 3_600_000;
    assert.deepEqual(await requestSteps("read", { ...daily, startedAt: daily.startedAt + hour,
      endsAt: daily.endsAt + hour }), { status: "error" });
    assert.equal(b.calls.length, 0);
    for (const action of ["connect", "read", "settings", "disconnect"] as const) {
      const request = requestSteps(action, daily);
      const query = b.calls.at(-1)!.searchParams;
      assert.equal(query.get("mode"), "day");
      assert.equal(query.get("start"), String(daily.startedAt));
      assert.equal(query.get("end"), String(daily.endsAt));
      b.emit({ request: query.get("request"), status: "no-data" });
      assert.deepEqual(await request, { status: "no-data" });
    }
  });

  it("previews two totals for the same interval without producing a score or switching sources", async t => {
    const b = bridge(t);
    const interval = race();
    b.navigator.userAgent = "Android ADSEAndroid/2.15.0";
    assert.equal(hasStepComparison(), false);
    for (const action of ["compare", "connect-all", "read-all"] as const)
      assert.deepEqual(await requestSteps(action, interval), { status: "update" });
    assert.equal(b.calls.length, 0);
    b.navigator.userAgent = "Android ADSEAndroid/2.16.0";
    assert.equal(hasStepComparison(), true);
    const preview = requestSteps("compare", interval);
    assert.equal(b.calls[0].searchParams.get("action"), "compare");
    assert.equal(b.calls[0].searchParams.get("start"), String(interval.startedAt));
    assert.equal(b.calls[0].searchParams.get("end"), String(interval.endsAt));
    const result = { status: "comparison", measuredAt: now, samsungTotal: 1321, combinedTotal: 6174 };
    b.emit({ ...result, request: b.id(0), records: ["discard"] });
    assert.deepEqual(await preview, result);
    assert.equal(b.calls.length, 1);
    assert.deepEqual(interval.entries, {});
    for (const action of ["connect-all", "read-all"] as const) {
      const pending = requestSteps(action, interval);
      assert.equal(b.calls.at(-1)!.searchParams.get("action"), action);
      b.emit({ request: b.id(b.calls.length - 1), status: "ok", total: 6174, measuredAt: now });
      assert.deepEqual(await pending, { status: "ok", total: 6174, measuredAt: now });
    }
  });

  it("separates comparison callbacks from scoring and distinguishes missing results from zero", () => {
    const result = { status: "comparison", measuredAt: now, samsungTotal: null, combinedTotal: 0 };
    const preview = { ...result, request: token };
    const parse = (data: object) => parseStepResult({ ...preview, ...data }, token, race(), now, "compare");
    assert.deepEqual(parse({}), result);
    assert.deepEqual(parseStepResult(preview, token, race(), now, "read-all"), { status: "error" });
    for (const invalid of [{ samsungTotal: -1 }, { combinedTotal: 0.5 }, { measuredAt: now + 61_000 },
      { status: "ok", total: 7200 }, { samsungTotal: undefined }, { combinedTotal: MAX_STEP_TOTAL + 1 }])
      assert.deepEqual(parse(invalid), { status: "error" });
  });

  it("detects the required Android app version and avoids navigation from web or legacy installs", async t => {
    const b = bridge(t);
    for (const ua of ["Chrome/142 Android", "ADSEAndroid/2.13.9", "ADSEAndroid/2.14dev", "xADSEAndroid/2.14.0"]) {
      b.navigator.userAgent = ua;
      assert.equal(hasStepReader(), false);
      assert.deepEqual(await requestSteps("connect", race()), { status: "update" });
    }
    for (const ua of ["ADSEAndroid/2.14", "Android ADSEAndroid/2.14.0 ADSEDistribution/Play", "ADSEAndroid/3.0"]) {
      b.navigator.userAgent = ua;
      assert.equal(hasStepReader(), true);
    }
    assert.equal(b.calls.length, 0);
  });

  it("does not issue requests from hidden pages, aborted calls, invalid tokens or invalid intervals", async t => {
    const b = bridge(t);
    for (const bad of [undefined, "", token.toUpperCase(), token.slice(1), token + "&"]) {
      b.document.documentElement.dataset.introToken = bad;
      assert.deepEqual(await requestSteps("read", race()), { status: "error" });
    }
    b.document.documentElement.dataset.introToken = token;
    assert.deepEqual(await requestSteps("connect", race(1, 0)), { status: "error" });
    for (const invalid of [race(0), race(-1), race(2), race(8), race(1, NaN), race(1, now + 0.5)]) {
      assert.deepEqual(await requestSteps("connect", invalid), { status: "error" });
    }
    const controller = b.controller();
    controller.abort();
    assert.deepEqual(await requestSteps("read", race(), controller.signal), { status: "cancelled" });
    b.document.visibilityState = "hidden";
    for (const action of ["connect", "read", "settings", "disconnect"] as const) {
      assert.deepEqual(await requestSteps(action, race()), { status: "cancelled" });
    }
    assert.equal(b.calls.length, 0);
  });

  it("sends the fixed race interval synchronously to preserve the originating tap and forwards no partner data", async t => {
    const b = bridge(t);
    const ids = new Set<string>();
    for (const days of [1, 3, 7]) {
      const interval = race(days);
      interval.entries.sevgi = { total: 8527, measuredAt: now };
      for (const action of ["connect", "read", "settings", "disconnect"] as const) {
        const pending = requestSteps(action, interval, b.controller().signal);
        const url = b.calls.at(-1)!;
        const request = url.searchParams.get("request")!;
        assert.match(request, /^[0-9a-f]{32}$/);
        assert.equal(ids.has(request), false);
        ids.add(request);
        assert.equal(url.href, `adse://steps?action=${action}&request=${request}&start=${interval.startedAt}&end=${interval.endsAt}&token=${token}`);
        const status = action === "disconnect" ? "disconnected" : action === "settings" ? "settings" : "no-data";
        b.emit({ request, status });
        assert.deepEqual(await pending, { status });
      }
    }
  });

  it("routes reversed and duplicate callbacks to their owning race only", async t => {
    const b = bridge(t);
    const old = requestSteps("read", race(), b.controller().signal);
    const next = requestSteps("connect", race(3), b.controller().signal);
    for (const detail of [null, "bad", {}, { request: "other", status: "ok", total: 7, measuredAt: now }]) b.emit(detail);
    assert.equal(b.timers.size, 2);
    b.emit({ request: b.id(1), status: "ok", total: 44, measuredAt: now, records: ["discard"] });
    assert.deepEqual(await next, { status: "ok", total: 44, measuredAt: now });
    b.emit({ request: b.id(1), status: "permission" });
    assert.equal(getEventListeners(b.window, eventName).length, 1);
    b.emit({ request: b.id(0), status: "no-data" });
    assert.deepEqual(await old, { status: "no-data" });
  });

  it("separates zero and no-data and passes through only known non-score statuses", async t => {
    const b = bridge(t);
    for (const status of ["no-data", "permission", "unsupported", "unavailable", "busy", "cancelled", "error"]) {
      const pending = requestSteps("read", race(), b.controller().signal);
      b.emit({ request: b.id(b.calls.length - 1), status, total: 0, measuredAt: now });
      assert.deepEqual(await pending, { status });
    }
    const zero = requestSteps("read", race());
    b.emit({ request: b.id(b.calls.length - 1), status: "ok", total: 0, measuredAt: now });
    assert.deepEqual(await zero, { status: "ok", total: 0, measuredAt: now });
  });

  it("rejects malformed totals, stale measurements, future timestamps and unknown statuses", () => {
    const valid = { request: token, status: "ok", total: MAX_STEP_TOTAL, measuredAt: now };
    const parse = (change: object) => parseStepResult({ ...valid, ...change }, token, race(), now);
    assert.deepEqual(parse({}), { status: "ok", total: MAX_STEP_TOTAL, measuredAt: now });
    for (const total of [-1, 0.5, "500", true, null, undefined, Infinity, NaN, MAX_STEP_TOTAL + 1]) {
      assert.deepEqual(parse({ total }), { status: "error" });
    }
    for (const measuredAt of [race().startedAt - 1, now + 60_001, now + 0.5, NaN, String(now), null, undefined]) {
      assert.deepEqual(parse({ measuredAt }), { status: "error" });
    }
    assert.deepEqual(parse({ status: "connected" }), { status: "error" });
    assert.equal(parse({ request: token.slice(1) }), null);
  });

  it("permits late Samsung sync only through the day after the finish", () => {
    const sample = { request: token, status: "ok", total: 325, measuredAt: now };
    const atBoundary = race(7, now - 8 * RACE_DAY);
    assert.deepEqual(parseStepResult(sample, token, atBoundary, now), { status: "ok", total: 325, measuredAt: now });
    assert.deepEqual(parseStepResult(sample, token, race(7, atBoundary.startedAt - 1), now), { status: "error" });
  });

  it("cleans up aborted, timed-out and failed navigations before late events arrive", async t => {
    const b = bridge(t);
    const controller = b.controller();
    const aborted = requestSteps("read", race(), controller.signal);
    controller.abort();
    assert.deepEqual(await aborted, { status: "cancelled" });
    const permission = requestSteps("connect", race(), b.controller().signal);
    const read = requestSteps("read", race(), b.controller().signal);
    b.expire(20_000);
    assert.deepEqual(await read, { status: "timeout" });
    for (const index of [0, 2]) b.emit({ request: b.id(index), status: "ok", total: 1, measuredAt: now });
    assert.equal(b.timers.size, 1);
    b.expire(120_000);
    assert.deepEqual(await permission, { status: "timeout" });
    b.window.location.assign = () => { throw new Error("navigation unavailable"); };
    assert.deepEqual(await requestSteps("settings", race(), b.controller().signal), { status: "error" });
  });
});
