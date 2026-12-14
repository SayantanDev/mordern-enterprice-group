"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface PremiumDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** Optional paired start/end ("YYYY-MM-DD") to highlight active range */
  rangeStart?: string;
  rangeEnd?: string;
  /** Optional subtitle inside the calendar header */
  headerLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
}

type ViewMode = "days" | "months" | "years";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTHS_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toISODate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayISO(): string {
  const now = new Date();
  return toISODate(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDaysISO(iso: string, delta: number): string {
  const parsed = parseISO(iso);
  const d = parsed
    ? new Date(parsed.year, parsed.month, parsed.day)
    : new Date();
  d.setDate(d.getDate() + delta);
  return toISODate(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseISO(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(year, month, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month ||
    check.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseISO(iso);
  if (!parsed) return "";
  return `${pad2(parsed.day)}-${pad2(parsed.month + 1)}-${parsed.year}`;
}

function formatPrettyDate(iso?: string): string {
  const parsed = parseISO(iso);
  if (!parsed) return "";
  return `${pad2(parsed.day)} ${MONTHS_SHORT[parsed.month]} ${parsed.year}`;
}

function getCalendarCells(year: number, monthIndex: number) {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();

  const cells: Array<{
    iso: string;
    day: number;
    inCurrentMonth: boolean;
  }> = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const prevDate = new Date(year, monthIndex - 1, day);
    cells.push({
      iso: toISODate(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      iso: toISODate(year, monthIndex, d),
      day: d,
      inCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    const nextDate = new Date(year, monthIndex + 1, nextDay);
    cells.push({
      iso: toISODate(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
}

export default function PremiumDatePicker({
  value,
  onChange,
  placeholder = "SELECT DATE",
  ariaLabel,
  className = "w-40",
  rangeStart,
  rangeEnd,
  headerLabel,
  disabled = false,
  invalid = false,
}: PremiumDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("days");

  const initialAnchor = parseISO(value) || parseISO(rangeStart) || parseISO(rangeEnd);
  const fallbackNow = new Date();
  const [viewYear, setViewYear] = useState(
    initialAnchor?.year ?? fallbackNow.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    initialAnchor?.month ?? fallbackNow.getMonth()
  );
  const [cursorISO, setCursorISO] = useState<string>(value || getTodayISO());
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    placement: "bottom" | "top";
  }>({ top: 0, left: 0, placement: "bottom" });

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const skipNextFocusOpenRef = useRef(false);

  const todayISO = getTodayISO();

  const computeCoords = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return { top: 0, left: 0, placement: "bottom" as const };
    const rect = el.getBoundingClientRect();
    const popoverWidth = 312;
    const popoverHeight = 368;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    const placement: "bottom" | "top" =
      spaceBelow < popoverHeight && spaceAbove > spaceBelow ? "top" : "bottom";

    const rawTop =
      placement === "bottom"
        ? rect.bottom + 6
        : Math.max(8, rect.top - popoverHeight - 6);
    const maxLeft = Math.max(8, viewportW - popoverWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    return { top: rawTop, left, placement };
  }, []);

  const openCalendar = () => {
    if (disabled) return;
    const anchor =
      parseISO(value) || parseISO(rangeStart) || parseISO(rangeEnd);
    const now = new Date();
    setViewYear(anchor?.year ?? now.getFullYear());
    setViewMonth(anchor?.month ?? now.getMonth());
    setCursorISO(value || rangeStart || rangeEnd || getTodayISO());
    setViewMode("days");
    setCoords(computeCoords());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleReposition = () => {
      setCoords(computeCoords());
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        wrapperRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        wrapperRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("focusin", handleFocusIn);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [computeCoords, open]);

  const selectDate = (iso: string) => {
    onChange(iso);
    setCursorISO(iso);
    setOpen(false);
  };

  const clearDate = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange("");
    setOpen(false);
    skipNextFocusOpenRef.current = true;
    inputRef.current?.focus();
  };

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleInputFocus = () => {
    if (skipNextFocusOpenRef.current) {
      skipNextFocusOpenRef.current = false;
      return;
    }
    openCalendar();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
      return;
    }

    if (e.key === "Backspace" || e.key === "Delete") {
      if (value) {
        e.preventDefault();
        onChange("");
      }
      return;
    }

    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown"
    ) {
      e.preventDefault();
      if (!open) {
        openCalendar();
        return;
      }
      const deltaMap: Record<string, number> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -7,
        ArrowDown: 7,
      };
      const nextISO = addDaysISO(cursorISO, deltaMap[e.key]);
      setCursorISO(nextISO);
      const parsed = parseISO(nextISO);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      return;
    }

    if (e.key === "Enter" && open) {
      e.preventDefault();
      selectDate(cursorISO);
    }
  };

  const cells = useMemo(
    () => getCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const normalizedRange = useMemo(() => {
    const start = rangeStart || (value && rangeEnd ? value : "");
    const end = rangeEnd || (value && rangeStart ? value : "");
    if (!start || !end) return null;
    return start <= end ? { start, end } : { start: end, end: start };
  }, [rangeEnd, rangeStart, value]);

  const yearBlockStart = Math.floor(viewYear / 12) * 12;
  const yearGrid = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearBlockStart + idx),
    [yearBlockStart]
  );

  const displayText = formatDisplayDate(value);

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <div
        onMouseDown={(e) => {
          if (disabled) return;
          if (e.target !== inputRef.current) {
            e.preventDefault();
            inputRef.current?.focus();
          }
        }}
        onClick={() => {
          if (!disabled && !open) {
            inputRef.current?.focus();
            openCalendar();
          }
        }}
        className={`group flex h-9 w-full items-center gap-1.5 rounded-lg border px-2.5 transition-all duration-150 ${
          open
            ? invalid
              ? "border-rose-500 bg-white ring-2 ring-rose-500/20 shadow-sm"
              : "border-amber-500 bg-white ring-2 ring-amber-500/20 shadow-sm"
            : invalid
              ? "border-rose-400 bg-rose-50/40 ring-2 ring-rose-500/15 hover:border-rose-500"
              : "border-slate-200/90 bg-slate-50/60 hover:border-amber-400/70 hover:bg-white"
        } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
      >
        <svg
          className={`h-3.5 w-3.5 shrink-0 transition-colors ${
            invalid
              ? "text-rose-500"
              : open || value
                ? "text-amber-600"
                : "text-slate-400 group-hover:text-amber-500"
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>

        <input
          ref={inputRef}
          type="text"
          readOnly
          disabled={disabled}
          value={displayText}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          aria-haspopup="dialog"
          onFocus={handleInputFocus}
          onClick={() => {
            if (!open) openCalendar();
          }}
          onKeyDown={handleInputKeyDown}
          className="h-full w-full min-w-0 cursor-pointer bg-transparent text-[12px] font-semibold tabular-nums text-slate-800 placeholder:font-medium placeholder:tracking-wide placeholder:text-slate-400 focus:outline-none"
        />

        {value && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            title="Clear date"
            aria-label={`Clear ${ariaLabel || placeholder}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={clearDate}
            className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.4}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel || placeholder}
            onMouseDown={(e) => e.preventDefault()}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              zIndex: 9999,
            }}
            className={`w-[312px] overflow-hidden rounded-2xl border border-amber-200/80 bg-white shadow-2xl shadow-neutral-900/20 ring-1 ring-neutral-900/5 ${
              coords.placement === "top" ? "origin-bottom" : "origin-top"
            }`}
          >
            {/* Dark Obsidian + Amber Header */}
            <div className="bg-gradient-to-r from-neutral-900 via-neutral-900 to-neutral-800 px-3.5 py-3 text-white">
              <div className="mb-2 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase text-amber-300/90">
                <span>{headerLabel || placeholder}</span>
                <span className="tabular-nums text-neutral-300">
                  {value ? formatPrettyDate(value) : "Tap a date"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === "days") stepMonth(-1);
                    else if (viewMode === "months") setViewYear((y) => y - 1);
                    else setViewYear((y) => y - 12);
                  }}
                  aria-label="Previous"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-amber-200 transition-colors hover:border-amber-400/50 hover:bg-white/15"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setViewMode((m) => (m === "months" ? "days" : "months"))
                    }
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[13px] font-bold tracking-tight transition-colors ${
                      viewMode === "months"
                        ? "bg-amber-500 text-neutral-950"
                        : "text-white hover:bg-white/10"
                    }`}
                  >
                    {MONTHS_FULL[viewMonth]}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewMode((m) => (m === "years" ? "days" : "years"))
                    }
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums transition-colors ${
                      viewMode === "years"
                        ? "bg-amber-500 text-neutral-950"
                        : "text-amber-300 hover:bg-white/10"
                    }`}
                  >
                    {viewYear}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === "days") stepMonth(1);
                    else if (viewMode === "months") setViewYear((y) => y + 1);
                    else setViewYear((y) => y + 12);
                  }}
                  aria-label="Next"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-amber-200 transition-colors hover:border-amber-400/50 hover:bg-white/15"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-3">
              {viewMode === "days" && (
                <>
                  <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
                    {WEEKDAYS.map((dayName, idx) => (
                      <div
                        key={dayName}
                        className={`py-1 text-[10px] font-bold uppercase tracking-wider ${
                          idx === 0 ? "text-rose-500" : "text-slate-400"
                        }`}
                      >
                        {dayName}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((cell) => {
                      const isSelected = cell.iso === value;
                      const isToday = cell.iso === todayISO;
                      const isCursor = cell.iso === cursorISO && !isSelected;
                      const isRangeBoundary =
                        normalizedRange &&
                        (cell.iso === normalizedRange.start ||
                          cell.iso === normalizedRange.end);
                      const isInRange =
                        normalizedRange &&
                        cell.iso > normalizedRange.start &&
                        cell.iso < normalizedRange.end;

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => selectDate(cell.iso)}
                          onMouseEnter={() => setCursorISO(cell.iso)}
                          className={`relative flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-[12px] tabular-nums transition-all duration-100 ${
                            isSelected
                              ? "bg-gradient-to-r from-[#d97706] to-[#dc2626] font-bold text-white shadow-sm shadow-amber-600/30"
                              : isRangeBoundary
                                ? "border border-amber-400 bg-amber-100/90 font-bold text-amber-950"
                                : isInRange
                                  ? "bg-amber-50 font-medium text-amber-900 hover:bg-amber-100"
                                  : !cell.inCurrentMonth
                                    ? "text-slate-300 hover:bg-slate-100 hover:text-slate-500"
                                    : isCursor
                                      ? "bg-amber-50 font-semibold text-amber-900 ring-1 ring-amber-400/70"
                                      : "font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-900"
                          }`}
                        >
                          {cell.day}
                          {isToday && (
                            <span
                              className={`absolute bottom-1 h-1 w-1 rounded-full ${
                                isSelected ? "bg-white" : "bg-amber-500"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {viewMode === "months" && (
                <div className="grid grid-cols-3 gap-2 py-2">
                  {MONTHS_SHORT.map((mName, idx) => {
                    const active = idx === viewMonth;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setViewMonth(idx);
                          setViewMode("days");
                        }}
                        className={`cursor-pointer rounded-xl py-2.5 text-[12px] font-semibold transition-all ${
                          active
                            ? "bg-gradient-to-r from-[#d97706] to-[#dc2626] text-white shadow-sm"
                            : "border border-slate-100 bg-slate-50 text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              )}

              {viewMode === "years" && (
                <div className="grid grid-cols-3 gap-2 py-2">
                  {yearGrid.map((yr) => {
                    const active = yr === viewYear;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          setViewYear(yr);
                          setViewMode("months");
                        }}
                        className={`cursor-pointer rounded-xl py-2.5 text-[12px] font-semibold tabular-nums transition-all ${
                          active
                            ? "bg-gradient-to-r from-[#d97706] to-[#dc2626] text-white shadow-sm"
                            : "border border-slate-100 bg-slate-50 text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Presets Footer */}
            <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-slate-50/80 px-3 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectDate(todayISO)}
                  className="cursor-pointer rounded-md border border-amber-300/70 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => selectDate(addDaysISO(todayISO, -1))}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-amber-300 hover:text-amber-800"
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    selectDate(toISODate(now.getFullYear(), now.getMonth(), 1));
                  }}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-amber-300 hover:text-amber-800"
                >
                  Month 1st
                </button>
              </div>

              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/60"
                >
                  Close
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
