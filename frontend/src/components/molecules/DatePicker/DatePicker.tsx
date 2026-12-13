import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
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
} from "@/utils/calendar";

export interface DatePickerProps {
  id: string;
  label?: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string;
  helperText?: string;
  placeholder?: string;
  autoFocus?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  scopeKey?: string;
}

type CalendarMode = "days" | "months" | "years";
const yearPage = (year: number) => Math.floor((year - 1) / 12) * 12 + 1;

/** An inline, nonmodal calendar that shares the surrounding form's scroll and focus. */
export function DatePicker({
  id, label, value, onChange, error, helperText, placeholder = "Tarih seç", autoFocus, prefix, suffix, scopeKey,
}: DatePickerProps) {
  const initial = parseCalendarDate(value) ?? parseCalendarDate(getTodayCalendarDate())!;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CalendarMode>("days");
  const [view, setView] = useState({ year: initial.year, month: initial.month });
  const [focusedDay, setFocusedDay] = useState(formatCalendarDate(initial));
  const [yearStart, setYearStart] = useState(yearPage(initial.year));
  const [fieldFocused, setFieldFocused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const focusRequest = useRef<CalendarMode | null>(null);
  const panelId = `${id}-calendar`;
  const headingId = `${id}-calendar-heading`;
  const messageId = `${id}-message`;
  const today = getTodayCalendarDate();
  const chosen = formatCalendarLabel(value);
  const days = getCalendarDays(view.year, view.month);

  function field() { return root.current?.querySelector<HTMLButtonElement>("[data-date-field]"); }

  function close(restoreFocus = false) {
    focusRequest.current = null;
    setOpen(false);
    if (restoreFocus) field()?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const next = parseCalendarDate(value) ?? parseCalendarDate(getTodayCalendarDate())!;
    if (open) field()?.focus({ preventScroll: true });
    focusRequest.current = null;
    setOpen(false);
    setMode("days");
    setView({ year: next.year, month: next.month });
    setFocusedDay(formatCalendarDate(next));
    setYearStart(yearPage(next.year));
    // A new controlled value/world discards navigation state without changing data.
  }, [value, scopeKey]);

  useEffect(() => { if (autoFocus) field()?.focus(); }, [autoFocus]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      // The Android Back action dispatches Escape directly on window; the parent
      // sheet must not receive that same event after this calendar has closed.
      event.stopImmediatePropagation();
      close(true);
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !focusRequest.current) return;
    const requested = focusRequest.current;
    focusRequest.current = null;
    const selector = requested === "days" ? `[data-calendar-date='${focusedDay}']`
      : requested === "months" ? `[data-calendar-month='${view.month}']`
      : `[data-calendar-year='${view.year}']`;
    root.current?.querySelector<HTMLButtonElement>(selector)?.focus();
  }, [open, mode, focusedDay, view.year, view.month, yearStart]);

  function toggle() {
    if (open) { close(); return; }
    const next = parseCalendarDate(value) ?? parseCalendarDate(getTodayCalendarDate())!;
    setView({ year: next.year, month: next.month });
    setFocusedDay(formatCalendarDate(next));
    setYearStart(yearPage(next.year));
    setMode("days");
    focusRequest.current = "days";
    setOpen(true);
  }

  function select(iso: string) {
    onChange(iso);
    close(true);
  }

  function navigate(delta: number) {
    if (mode === "years") { setYearStart((start) => Math.max(1, Math.min(9997, start + delta * 12))); return; }
    const next = shiftCalendarMonth(view.year, view.month, delta * (mode === "months" ? 12 : 1));
    setView(next);
    const day = parseCalendarDate(focusedDay)?.day ?? 1;
    setFocusedDay(formatCalendarDate({ ...next, day: Math.min(day, daysInMonth(next.year, next.month)) }));
  }

  function showMode(next: CalendarMode) {
    const selected = mode === next ? "days" : next;
    if (selected === "years") setYearStart(yearPage(view.year));
    setMode(selected);
    focusRequest.current = selected;
  }

  function moveDay(event: ReactKeyboardEvent<HTMLElement>, iso: string) {
    const date = parseCalendarDate(iso);
    if (!date) return;
    let next = "";
    if (event.key === "ArrowLeft") next = shiftCalendarDay(iso, -1);
    else if (event.key === "ArrowRight") next = shiftCalendarDay(iso, 1);
    else if (event.key === "ArrowUp") next = shiftCalendarDay(iso, -7);
    else if (event.key === "ArrowDown") next = shiftCalendarDay(iso, 7);
    else if (event.key === "Home") next = shiftCalendarDay(iso, -getCalendarWeekday(iso));
    else if (event.key === "End") next = shiftCalendarDay(iso, 6 - getCalendarWeekday(iso));
    else if (event.key === "PageUp" || event.key === "PageDown") {
      const month = shiftCalendarMonth(date.year, date.month, (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1));
      next = formatCalendarDate({ ...month, day: Math.min(date.day, daysInMonth(month.year, month.month)) });
    }
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    const target = parseCalendarDate(next)!;
    focusRequest.current = "days";
    setView({ year: target.year, month: target.month });
    setFocusedDay(next);
  }

  const previousDisabled = mode === "years" ? yearStart === 1 : view.year === 1 && (mode === "months" || view.month === 1);
  const nextDisabled = mode === "years" ? yearStart + 11 >= 9999 : view.year === 9999 && (mode === "months" || view.month === 12);
  const navigationUnit = mode === "days" ? "ay" : mode === "months" ? "yıl" : "yıllar";
  const heading = `${CALENDAR_MONTH_LABELS[view.month - 1]} ${view.year}`;

  return <div ref={root} style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%", minWidth: 0 }}
    onBlurCapture={(event) => {
      if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
    {label && <label id={`${id}-label`} htmlFor={id} style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>{label}</label>}
    <Squircle as="button" id={id} data-date-field="" onClick={toggle}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId} aria-invalid={!!error}
      aria-labelledby={label ? `${id}-label ${id}-value` : `${id}-value`}
      aria-describedby={error || helperText ? messageId : undefined}
      onFocus={() => setFieldFocused(true)} onBlur={() => setFieldFocused(false)}
      radius={radii.control} background={colors.surfaceAlt}
      borderColor={error ? colors.danger : open || fieldFocused ? colors.primary : colors.border} borderWidth={1}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 14px", minHeight: 52, width: "100%", minWidth: 0, color: colors.ink, textAlign: "left" }}>
      {prefix ?? <Icon name="calendar" size={23} />}
      <span id={`${id}-value`} style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 500, overflowWrap: "anywhere", color: chosen ? colors.ink : colors.textSecondary }}>{chosen || placeholder}</span>
      {suffix ?? <Icon name={open ? "chevron-left" : "chevron-right"} size={17} style={{ transform: "rotate(90deg)" }} />}
    </Squircle>

    {open && <Squircle radius={radii.card} background={colors.surface} borderColor={colors.border} borderWidth={1}
      id={panelId} role="dialog" aria-modal={false} aria-label={label ? `${label} için tarih seç` : "Tarih seç"}
      style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, padding: 10, marginTop: 3 }}>
      <div style={{ display: "grid", gridTemplateColumns: "40px minmax(0, 1fr) 40px", alignItems: "center", gap: 4 }}>
        <Squircle as="button" radius={radii.sm} background={colors.surfaceAlt} disabled={previousDisabled}
          aria-label={`Önceki ${navigationUnit}`} onClick={() => navigate(-1)}
          style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", opacity: previousDisabled ? 0.35 : 1 }}>
          <Icon name="chevron-left" size={18} />
        </Squircle>
        <div id={headingId} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 2, minWidth: 0 }}>
          <Squircle as="button" radius={radii.sm} background={mode === "months" ? colors.roseSoft : "transparent"}
            aria-label="Ay seç" aria-pressed={mode === "months"} onClick={() => showMode("months")}
            style={{ minHeight: 44, padding: "4px 6px", minWidth: 0, fontSize: 13, fontWeight: 800, color: colors.ink }}>
            {CALENDAR_MONTH_LABELS[view.month - 1]}
          </Squircle>
          <Squircle as="button" radius={radii.sm} background={mode === "years" ? colors.roseSoft : "transparent"}
            aria-label="Yıl seç" aria-pressed={mode === "years"} onClick={() => showMode("years")}
            style={{ minHeight: 44, padding: "4px 6px", minWidth: 0, fontSize: 13, fontWeight: 800, color: colors.ink }}>
            {mode === "years" ? `${yearStart}–${Math.min(9999, yearStart + 11)}` : view.year}
          </Squircle>
        </div>
        <Squircle as="button" radius={radii.sm} background={colors.surfaceAlt} disabled={nextDisabled}
          aria-label={`Sonraki ${navigationUnit}`} onClick={() => navigate(1)}
          style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", opacity: nextDisabled ? 0.35 : 1 }}>
          <Icon name="chevron-right" size={18} />
        </Squircle>
      </div>

      {mode === "days" ? <div role="grid" aria-label={heading} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <div role="row" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
          {CALENDAR_WEEKDAY_LABELS.map((day) => <span key={day} role="columnheader" style={{ minWidth: 0, textAlign: "center", color: colors.muted, fontSize: 10, fontWeight: 700, padding: "5px 0" }}>{day}</span>)}
        </div>
        {Array.from({ length: 6 }, (_, row) => <div key={row} role="row" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
          {days.slice(row * 7, row * 7 + 7).map((day, column) => day.iso ? <Squircle as="button" key={day.iso}
            role="gridcell" data-calendar-date={day.iso} tabIndex={day.iso === focusedDay ? 0 : -1}
            aria-label={formatCalendarLabel(day.iso)} aria-selected={day.iso === value} aria-current={day.iso === today ? "date" : undefined}
            onFocus={() => setFocusedDay(day.iso)} onKeyDown={(event) => moveDay(event, day.iso)} onClick={() => select(day.iso)}
            radius={radii.xs} background={day.iso === value ? colors.primary : day.iso === today ? colors.roseSoft : "transparent"}
            style={{ minWidth: 0, minHeight: 40, padding: "5px 0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
              fontSize: 13, fontWeight: day.iso === value || day.iso === today ? 800 : 600, color: day.iso === value ? colors.onPrimary : day.inMonth ? colors.ink : colors.muted }}>
            <span>{day.day}</span>
            {day.iso === today ? (
              <Squircle as="span" aria-hidden="true" radius={1}
                background={day.iso === value ? colors.onPrimary : colors.primary} style={{ width: 4, height: 3 }} />
            ) : <span aria-hidden="true" style={{ height: 3 }} />}
          </Squircle> : <span key={`blank-${column}`} role="gridcell" aria-disabled="true" style={{ minHeight: 40 }} />)}
        </div>)}
      </div> : <div aria-label={mode === "months" ? "Aylar" : "Yıllar"} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
        {Array.from({ length: 12 }, (_, index) => {
          const number = mode === "months" ? index + 1 : yearStart + index;
          if (number > 9999) return <span key={index} style={{ minHeight: 44 }} />;
          const selected = mode === "months" ? number === view.month : number === view.year;
          return <Squircle as="button" key={number} radius={radii.sm} background={selected ? colors.primarySoft : colors.surfaceAlt}
            data-calendar-month={mode === "months" ? number : undefined} data-calendar-year={mode === "years" ? number : undefined}
            aria-pressed={selected} onClick={() => {
              const next = { year: mode === "years" ? number : view.year, month: mode === "months" ? number : view.month };
              const day = parseCalendarDate(focusedDay)?.day ?? 1;
              setView(next);
              setFocusedDay(formatCalendarDate({ ...next, day: Math.min(day, daysInMonth(next.year, next.month)) }));
              const nextMode = mode === "years" ? "months" : "days";
              setMode(nextMode);
              focusRequest.current = nextMode;
            }} style={{ minHeight: 44, minWidth: 0, padding: "8px 4px", fontSize: 12, fontWeight: selected ? 800 : 600, color: selected ? colors.primary : colors.ink }}>
            {mode === "months" ? CALENDAR_MONTH_LABELS[index] : number}
          </Squircle>;
        })}
      </div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, paddingTop: 8, borderTop: `1px solid ${colors.border}` }}>
        <Squircle as="button" radius={radii.sm} background={colors.primarySoft} onClick={() => select(getTodayCalendarDate())}
          style={{ minHeight: 44, fontSize: 12, fontWeight: 800, color: colors.primary }}>Bugün</Squircle>
        <Squircle as="button" radius={radii.sm} background={colors.surfaceAlt} disabled={!value} onClick={() => select("")}
          style={{ minHeight: 44, fontSize: 12, fontWeight: 700, color: colors.textSecondary, opacity: value ? 1 : 0.45 }}>Temizle</Squircle>
      </div>
    </Squircle>}
    {(error || helperText) && <span id={messageId} role={error ? "alert" : undefined} style={{ fontSize: 12, fontWeight: error ? 600 : 500, color: error ? colors.danger : colors.textSecondary }}>{error || helperText}</span>}
  </div>;
}
