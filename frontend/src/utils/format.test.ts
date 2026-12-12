import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  daysBetween,
  daysUntilNextOccurrence,
  formatCurrencyTRY,
  formatMonthLabel,
  shiftMonthKey,
} from "./format";

describe("format yardimcilari", () => {
  it("ay anahtarlarini dogru kaydirir ve Turkce bicimlendirir", () => {
    assert.equal(shiftMonthKey("2026-01", -1), "2025-12");
    assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
    assert.equal(formatMonthLabel("2026-12"), "Aralık 2026");
    assert.equal(formatMonthLabel("2026-02", true), "Şub");
  });

  it("para birimini TL olarak bicimlendirir", () => {
    assert.equal(formatCurrencyTRY(2750), "2.750 ₺");
    assert.equal(formatCurrencyTRY(123.45), "123,45 ₺");
    assert.equal(formatCurrencyTRY(0.1 + 0.2), "0,3 ₺");
  });

  it("gun sayaci ve yillik tekrar geri sayimini dogru hesaplar", () => {
    const today = new Date(2026, 11, 12);
    assert.equal(daysBetween("2026-12-02", today), 10);
    assert.equal(daysUntilNextOccurrence("2024-12-20", true, today), 8);
    assert.equal(daysUntilNextOccurrence("2024-12-01", true, today) > 350, true);
  });
});
