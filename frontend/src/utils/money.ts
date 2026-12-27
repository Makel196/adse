import type { MonthlyTarget, SavingCurrency, SavingEntry } from "@shared/types";

export const CURRENCIES: Record<SavingCurrency, { label: string; name: string; symbol: string; example: string; quick: readonly number[] }> = {
  TRY: { label: "TL", name: "TL", symbol: "₺", example: "750,50", quick: [100, 250, 500, 1000] },
  USD: { label: "Dolar", name: "dolar", symbol: "$", example: "25", quick: [5, 10, 20, 50] },
  EUR: { label: "Euro", name: "euro", symbol: "€", example: "25", quick: [5, 10, 20, 50] },
  XAU: { label: "Altın", name: "gram altın", symbol: "gr altın", example: "1,5", quick: [0.5, 1, 2, 5] },
};
export const CURRENCY_IDS = Object.keys(CURRENCIES) as SavingCurrency[];

/** Records from before currencies were introduced have no field and are lira. */
export const currencyOf = (item: { currency?: SavingCurrency }): SavingCurrency => item.currency ?? "TRY";

export function formatMoney(amount: number, currency: SavingCurrency = "TRY"): string {
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(amount)} ${CURRENCIES[currency].symbol}`;
}

export function sumSavings(entries: SavingEntry[], currency: SavingCurrency): number {
  const cents = entries.reduce((sum, item) => currencyOf(item) === currency ? sum + Math.round(item.amount * 100) : sum, 0);
  return cents / 100;
}

/** Different currencies are listed side by side. They are never converted or added together. */
export function savingTotals(entries: SavingEntry[]): { currency: SavingCurrency; total: number }[] {
  return CURRENCY_IDS.map(currency => ({ currency, total: sumSavings(entries, currency) })).filter(item => item.total > 0);
}

export function formatTotals(entries: SavingEntry[]): string {
  return savingTotals(entries).map(item => formatMoney(item.total, item.currency)).join(" · ") || formatMoney(0);
}

export function targetAmount(target: MonthlyTarget | undefined, currency: SavingCurrency): number {
  return (currency === "TRY" ? target?.amount : target?.others?.[currency]) ?? 0;
}

export function withTargetAmount(target: MonthlyTarget | undefined, monthKey: string, currency: SavingCurrency,
    amount: number, now: number): MonthlyTarget {
  const updatedAt = Math.max(now, (target?.updatedAt ?? 0) + 1);
  if (currency === "TRY") return { ...target, monthKey, amount, updatedAt };
  return { ...target, monthKey, amount: target?.amount ?? 0, others: { ...target?.others, [currency]: amount }, updatedAt };
}
