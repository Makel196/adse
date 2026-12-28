import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CALENDAR_MONTH_LABELS,
  CALENDAR_WEEKDAY_LABELS,
  daysInMonth,
  formatCalendarDate,
  formatCalendarLabel,
  getCalendarDays,
  getCalendarWeekday,
  getTodayCalendarDate,
  parseCalendarDate,
  shiftCalendarDay,
  shiftCalendarMonth,
} from "./calendar";

describe("date-only calendar", () => {
  it("validates strict ISO dates without rolling invalid days into the next month", () => {
    for (const iso of ["0001-01-01", "0099-12-31", "2000-02-29", "2024-02-29", "2025-08-25", "9999-12-31"]) {
      const parts = parseCalendarDate(iso);
      assert.ok(parts);
      assert.equal(formatCalendarDate(parts), iso);
    }
    for (const iso of ["", "2025-2-01", "25-08-2025", "2025-08-25T00:00:00Z", " 2025-08-25", "0000-01-01", "10000-01-01", "2025-00-01", "2025-13-01", "2025-01-00", "2025-04-31", "2025-02-29", "1900-02-29"]) {
      assert.equal(parseCalendarDate(iso), null);
      assert.equal(formatCalendarLabel(iso), "");
      assert.equal(getCalendarWeekday(iso), -1);
    }
    assert.equal(formatCalendarDate({ year: 2025, month: 2, day: 30 }), "");
    assert.equal(formatCalendarDate({ year: 0, month: 1, day: 1 }), "");
  });

  it("uses the Gregorian century leap-year rules", () => {
    assert.equal(daysInMonth(1900, 2), 28);
    assert.equal(daysInMonth(2000, 2), 29);
    assert.equal(daysInMonth(2024, 2), 29);
    assert.equal(daysInMonth(2025, 2), 28);
    assert.equal(daysInMonth(2100, 2), 28);
    assert.equal(daysInMonth(2025, 4), 30);
    assert.equal(daysInMonth(2025, 12), 31);
    for (const [year, month] of [[0, 1], [10000, 1], [2025, 0], [2025, 13], [2025.5, 1]]) {
      assert.equal(daysInMonth(year, month), 0);
      assert.deepEqual(getCalendarDays(year, month), []);
    }
  });

  it("builds a fixed six-week Monday-first grid with adjacent-month days", () => {
    const september = getCalendarDays(2025, 9);
    assert.equal(september.length, 42);
    assert.deepEqual(september[0], { iso: "2025-09-01", day: 1, inMonth: true });
    assert.deepEqual(september[6], { iso: "2025-09-07", day: 7, inMonth: true });
    assert.deepEqual(september[30], { iso: "2025-10-01", day: 1, inMonth: false });
    const october = getCalendarDays(2025, 10);
    assert.deepEqual(october[0], { iso: "2025-09-29", day: 29, inMonth: false });
    assert.deepEqual(october[2], { iso: "2025-10-01", day: 1, inMonth: true });
    assert.equal(october[41].iso, "2025-11-09");
    assert.equal(october.filter((day) => day.inMonth).length, 31);
    for (const [index, day] of october.entries()) assert.equal(getCalendarWeekday(day.iso), index % 7);
    assert.equal(getCalendarDays(2021, 2)[41].iso, "2021-03-14");
  });

  it("keeps year 1 and year 9999 grids valid and leaves out-of-range cells blank", () => {
    const first = getCalendarDays(1, 1);
    assert.equal(first.length, 42);
    assert.equal(first[0].iso, "0001-01-01");
    assert.equal(first[41].iso, "0001-02-11");
    const last = getCalendarDays(9999, 12);
    assert.equal(last.length, 42);
    assert.equal(last[0].iso, "9999-11-29");
    assert.equal(last[32].iso, "9999-12-31");
    assert.ok(last.slice(33).every((day) => day.iso === "" && day.day === 0 && !day.inMonth));
    assert.ok([...first, ...last].filter((day) => day.iso).every((day) => parseCalendarDate(day.iso)));
    assert.equal(getCalendarWeekday("0001-01-01"), 0);
    assert.equal(getCalendarWeekday("9999-12-31"), 4);
  });

  it("shifts months and days over month/year/leap boundaries and clamps to the supported range", () => {
    assert.deepEqual(shiftCalendarMonth(2025, 1, -1), { year: 2024, month: 12 });
    assert.deepEqual(shiftCalendarMonth(2025, 12, 1), { year: 2026, month: 1 });
    assert.deepEqual(shiftCalendarMonth(2025, 1, 14), { year: 2026, month: 3 });
    assert.deepEqual(shiftCalendarMonth(1, 1, -100), { year: 1, month: 1 });
    assert.deepEqual(shiftCalendarMonth(9999, 12, 100), { year: 9999, month: 12 });
    assert.throws(() => shiftCalendarMonth(2025, 13, 1), RangeError);
    assert.throws(() => shiftCalendarMonth(2025, 1, 0.5), RangeError);
    assert.equal(shiftCalendarDay("2024-02-28", 1), "2024-02-29");
    assert.equal(shiftCalendarDay("2024-02-28", 2), "2024-03-01");
    assert.equal(shiftCalendarDay("2023-02-28", 1), "2023-03-01");
    assert.equal(shiftCalendarDay("2025-01-01", -1), "2024-12-31");
    assert.equal(shiftCalendarDay("2025-12-31", 1), "2026-01-01");
    assert.equal(shiftCalendarDay("0001-01-01", -7), "0001-01-01");
    assert.equal(shiftCalendarDay("9999-12-31", 7), "9999-12-31");
    assert.equal(shiftCalendarDay("2025-02-30", 1), "");
    assert.equal(shiftCalendarDay("2025-01-01", NaN), "");
  });

  it("formats Turkish labels with Monday-first short weekday headings", () => {
    assert.equal(formatCalendarLabel("2025-08-25"), "25 Ağustos 2025");
    assert.equal(formatCalendarLabel("2024-02-29"), "29 Şubat 2024");
    assert.equal(CALENDAR_MONTH_LABELS[7], "Ağustos");
    assert.deepEqual(CALENDAR_WEEKDAY_LABELS, ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]);
  });

  it("uses local today while date-only parsing, labels and grids stay consistent across timezones", () => {
    const previous = process.env.TZ;
    try {
      const instant = new Date("2025-08-24T22:30:00Z");
      for (const [zone, expected] of [
        ["UTC", "2025-08-24"],
        ["Europe/Istanbul", "2025-08-25"],
        ["Pacific/Kiritimati", "2025-08-25"],
        ["America/Los_Angeles", "2025-08-24"],
      ]) {
        process.env.TZ = zone;
        assert.equal(getTodayCalendarDate(instant), expected, zone);
        assert.equal(getTodayCalendarDate(new Date(2025, 7, 25, 0, 5)), "2025-08-25", zone);
        assert.equal(getTodayCalendarDate(new Date(2025, 7, 25, 23, 55)), "2025-08-25", zone);
        assert.equal(formatCalendarDate(parseCalendarDate("2025-08-25")!), "2025-08-25", zone);
        assert.equal(formatCalendarLabel("2025-08-25"), "25 Ağustos 2025", zone);
        assert.equal(getCalendarDays(2025, 8)[0].iso, "2025-07-28", zone);
      }
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
    assert.equal(getTodayCalendarDate(new Date(NaN)), "");
  });
});
