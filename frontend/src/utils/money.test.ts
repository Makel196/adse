import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SavingCurrency, SavingEntry } from "@shared/types";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { formatTotals, sumSavings, targetAmount, withTargetAmount } from "./money";
import { parseAppStateBackup } from "./validateBackup";

const entry = (amount: number, currency?: SavingCurrency): SavingEntry => ({
  id: `${amount}-${currency}`, amount, ...(currency ? { currency } : {}), monthKey: "2026-12", addedBy: "adil",
  note: "x", createdAt: "2026-12-27", updatedAt: 1,
});

describe("savings in several currencies", () => {
  const entries = [entry(1000), entry(50, "USD"), entry(0.1, "EUR"), entry(0.2, "EUR"), entry(1.5, "XAU")];
  it("treats old records as lira and never mixes currencies", () => {
    assert.equal(sumSavings(entries, "TRY"), 1000);
    assert.equal(sumSavings(entries, "USD"), 50);
    assert.equal(sumSavings(entries, "EUR"), 0.3);
    assert.equal(formatTotals(entries), "1.000 ₺ · 50 $ · 0,3 € · 1,5 gr altın");
    assert.equal(formatTotals([]), "0 ₺");
  });
  it("keeps a separate monthly target for each currency", () => {
    const gold = withTargetAmount({ monthKey: "2026-12", amount: 5000, updatedAt: 9 }, "2026-12", "XAU", 2, 5);
    assert.equal(targetAmount(gold, "TRY"), 5000);
    assert.equal(targetAmount(gold, "XAU"), 2);
    assert.equal(targetAmount(gold, "USD"), 0);
    assert.equal(gold.updatedAt, 10);
    const lira = withTargetAmount(gold, "2026-12", "TRY", 6000, 20);
    assert.deepEqual([lira.amount, lira.others?.XAU], [6000, 2]);
  });
  it("accepts currencies in backups and rejects unknown ones", () => {
    const state = { ...createInitialAppState(), savingEntries: entries,
      monthlyTargets: { "2026-12": withTargetAmount(undefined, "2026-12", "USD", 100, 1) } };
    assert.deepEqual(parseAppStateBackup(JSON.stringify(state)).savingEntries, entries);
    const bad = { ...state, savingEntries: [{ ...entries[0], currency: "BTC" }] };
    assert.throws(() => parseAppStateBackup(JSON.stringify(bad)));
  });
});
