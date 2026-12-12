export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
}

export const CALENDAR_MONTH_LABELS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
] as const;
export const CALENDAR_WEEKDAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"] as const;

function validMonth(year: number, month: number): boolean {
  return Number.isInteger(year) && year >= 1 && year <= 9999 &&
    Number.isInteger(month) && month >= 1 && month <= 12;
}

export function daysInMonth(year: number, month: number): number {
  if (!validMonth(year, month)) return 0;
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseCalendarDate(iso: string): CalendarDateParts | null {
  if (typeof iso !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function formatCalendarDate(parts: CalendarDateParts): string {
  if (!parts || !Number.isInteger(parts.day) || parts.day < 1 || parts.day > daysInMonth(parts.year, parts.month)) return "";
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function daysBeforeYear(year: number): number {
  const previous = year - 1;
  return previous * 365 + Math.floor(previous / 4) - Math.floor(previous / 100) + Math.floor(previous / 400);
}

/** Gregorian day zero is Monday, 0001-01-01. No timezone or Date rollover is involved. */
function ordinal(parts: CalendarDateParts): number {
  let value = daysBeforeYear(parts.year) + parts.day - 1;
  for (let month = 1; month < parts.month; month += 1) value += daysInMonth(parts.year, month);
  return value;
}

const LAST_ORDINAL = daysBeforeYear(10000) - 1;

function fromOrdinal(value: number): CalendarDateParts {
  let low = 1;
  let high = 9999;
  while (low < high) {
    const middle = Math.floor((low + high + 1) / 2);
    if (daysBeforeYear(middle) <= value) low = middle;
    else high = middle - 1;
  }
  let remaining = value - daysBeforeYear(low);
  let month = 1;
  while (remaining >= daysInMonth(low, month)) {
    remaining -= daysInMonth(low, month);
    month += 1;
  }
  return { year: low, month, day: remaining + 1 };
}

/** Monday is zero and Sunday is six; an invalid date has no weekday. */
export function getCalendarWeekday(iso: string): number {
  const parts = parseCalendarDate(iso);
  return parts ? ordinal(parts) % 7 : -1;
}

export function getCalendarDays(year: number, month: number): CalendarDay[] {
  if (!validMonth(year, month)) return [];
  const first = ordinal({ year, month, day: 1 });
  const start = first - first % 7;
  return Array.from({ length: 42 }, (_, index) => {
    const value = start + index;
    // Boundary placeholders keep the six-week grid aligned without invalid years.
    if (value < 0 || value > LAST_ORDINAL) return { iso: "", day: 0, inMonth: false };
    const parts = fromOrdinal(value);
    return { iso: formatCalendarDate(parts), day: parts.day, inMonth: parts.year === year && parts.month === month };
  });
}

export function shiftCalendarMonth(year: number, month: number, delta: number): { year: number; month: number } {
  if (!validMonth(year, month) || !Number.isInteger(delta)) {
    throw new RangeError("Geçerli bir takvim ayı ve tam sayı adım gerekli.");
  }
  const index = Math.max(0, Math.min(9999 * 12 - 1, (year - 1) * 12 + month - 1 + delta));
  return { year: Math.floor(index / 12) + 1, month: index % 12 + 1 };
}

export function shiftCalendarDay(iso: string, delta: number): string {
  const parts = parseCalendarDate(iso);
  if (!parts || !Number.isInteger(delta)) return "";
  return formatCalendarDate(fromOrdinal(Math.max(0, Math.min(LAST_ORDINAL, ordinal(parts) + delta))));
}

export function getTodayCalendarDate(date = new Date()): string {
  return formatCalendarDate({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });
}

export function formatCalendarLabel(iso: string): string {
  const parts = parseCalendarDate(iso);
  return parts ? `${parts.day} ${CALENDAR_MONTH_LABELS[parts.month - 1]} ${parts.year}` : "";
}
