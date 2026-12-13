import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  daysBetween,
  daysUntilNextOccurrence,
  formatCurrencyTRY,
  formatMonthLabel,
  parseSavingAmount,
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

  it("telefon klavyesindeki virgül, nokta ve Türkçe binlik ayraçlarını okur", () => {
    assert.equal(parseSavingAmount("0,01"), 0.01);
    assert.equal(parseSavingAmount(" 75.50 "), 75.5);
    assert.equal(parseSavingAmount("1.000"), 1000);
    assert.equal(parseSavingAmount("2.123.456,78"), 2123456.78);
    assert.equal(parseSavingAmount("100"), 100);
  });

  it("geçersiz, negatif veya kuruş hassasiyetini kaybeden tutarları reddeder", () => {
    for (const value of ["", "-5", "0,00", "1,234", "0.001", "1.23,45", "1e20", "90071992547409,92"]) {
      assert.equal(parseSavingAmount(value), null, value);
    }
  });

  it("gun sayaci ve yillik tekrar geri sayimini dogru hesaplar", () => {
    const today = new Date(2026, 11, 12);
    assert.equal(daysBetween("2026-12-02", today), 10);
    assert.equal(daysUntilNextOccurrence("2024-12-20", true, today), 8);
    assert.equal(daysUntilNextOccurrence("2024-12-01", true, today) > 350, true);
  });
});
