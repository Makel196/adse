const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

const MONTHS_SHORT_TR = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
];

export function formatCurrencyTRY(amount: number): string {
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(amount)} ₺`;
}

/** Turkish grouping and either decimal key used by mobile keyboards. */
export function parseSavingAmount(input: string): number | null {
  const text = input.trim();
  const grouped = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/.test(text);
  if (!grouped && !/^\d+(?:[.,]\d{1,2})?$/.test(text)) return null;
  const normalized = grouped ? text.replaceAll(".", "") : text;
  const [lira, fraction = ""] = normalized.split(/[.,]/);
  const cents = Number(lira + fraction.padEnd(2, "0"));
  const amount = cents / 100;
  return Number.isSafeInteger(cents) && cents > 0 && Math.round(amount * 100) === cents
    ? amount : null;
}

export function getCurrentMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const shifted = new Date(year, monthIndex + delta, 1);
  return getCurrentMonthKey(shifted);
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yStr, mStr] = monthKey.split("-");
  const monthIndex = Number(mStr) - 1;
  const monthName = short
    ? (MONTHS_SHORT_TR[monthIndex] ?? mStr)
    : (MONTHS_TR[monthIndex] ?? mStr);
  return short ? monthName : `${monthName} ${yStr}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const monthName = MONTHS_SHORT_TR[Number(m) - 1] ?? m;
  return `${Number(d)} ${monthName} ${y}`;
}

export function daysBetween(startIso: string, endDate = new Date()): number {
  const [y, m, d] = startIso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return 0;
  const startUtc = Date.UTC(y, m - 1, d);
  const endUtc = Date.UTC(
    endDate.getFullYear(),
    endDate.getMonth(),
    endDate.getDate(),
  );
  return Math.max(0, Math.floor((endUtc - startUtc) / 86400000));
}

export function daysUntilNextOccurrence(
  targetIso: string,
  repeatYearly: boolean,
  today = new Date(),
): number {
  const [y, m, d] = targetIso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return 0;

  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (!repeatYearly) {
    const targetUtc = Date.UTC(y, m - 1, d);
    return Math.ceil((targetUtc - todayUtc) / 86400000);
  }

  let nextYear = today.getFullYear();
  let candidateUtc = Date.UTC(nextYear, m - 1, d);
  if (candidateUtc < todayUtc) {
    nextYear += 1;
    candidateUtc = Date.UTC(nextYear, m - 1, d);
  }
  return Math.ceil((candidateUtc - todayUtc) / 86400000);
}
