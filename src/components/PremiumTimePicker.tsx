"use client";

import React, { useEffect, useRef, useState } from "react";

interface PremiumTimePickerProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

function parseTimeValue(val: string): {
  hour12: number;
  minute: number;
  period: "AM" | "PM";
  hasValue: boolean;
} {
  const trimmed = (val || "").trim();
  if (!trimmed) {
    return { hour12: 12, minute: 0, period: "AM", hasValue: false };
  }
  const ampmMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (ampmMatch) {
    let h = Math.min(12, Math.max(1, Number(ampmMatch[1]) || 12));
    const m = Math.min(59, Math.max(0, Number(ampmMatch[2]) || 0));
    const period = ampmMatch[3].toUpperCase() === "PM" ? "PM" : "AM";
    if (h === 0) h = 12;
    return { hour12: h, minute: m, period, hasValue: true };
  }
  const h24Match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (h24Match) {
    const h24 = Math.min(23, Math.max(0, Number(h24Match[1]) || 0));
    const m = Math.min(59, Math.max(0, Number(h24Match[2]) || 0));
    const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
    const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { hour12, minute: m, period, hasValue: true };
  }
  return { hour12: 12, minute: 0, period: "AM", hasValue: false };
}

function to24HourString(hour12: number, minute: number, period: "AM" | "PM"): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function formatDisplayTime(hour12: number, minute: number, period: "AM" | "PM"): string {
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

export default function PremiumTimePicker({
  value,
  onChange,
  placeholder = "12:00 AM",
  ariaLabel = "Select time",
  className = "",
}: PremiumTimePickerProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const parsed = parseTimeValue(value);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function commit(nextHour12: number, nextMinute: number, nextPeriod: "AM" | "PM") {
    onChange(to24HourString(nextHour12, nextMinute, nextPeriod));
  }

  function stepHour(delta: number) {
    const next = ((parsed.hour12 - 1 + delta + 12) % 12) + 1;
    commit(next, parsed.minute, parsed.period);
  }

  function stepMinute(delta: number) {
    const next = (parsed.minute + delta + 60) % 60;
    commit(parsed.hour12, next, parsed.period);
  }

  function togglePeriod() {
    commit(parsed.hour12, parsed.minute, parsed.period === "AM" ? "PM" : "AM");
  }

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => {
          if (!parsed.hasValue) {
            commit(12, 0, "AM");
          }
          setOpen((v) => !v);
        }}
        className="flex h-9 w-full items-center justify-between rounded border border-slate-200 bg-white px-3 text-left text-[12px] text-slate-800 transition-colors hover:border-slate-300 focus:border-[#2563eb] focus:outline-none"
      >
        <span className={parsed.hasValue ? "text-slate-800" : "text-slate-400"}>
          {parsed.hasValue
            ? formatDisplayTime(parsed.hour12, parsed.minute, parsed.period)
            : placeholder}
        </span>
        <svg
          className="h-4 w-4 shrink-0 text-slate-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-48 rounded border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
          <div className="grid grid-cols-[1fr_auto_1fr_1fr] items-center gap-1 text-center">
            {/* Hour */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => stepHour(1)}
                aria-label="Increase hour"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <span className="py-1 text-sm font-semibold text-slate-800">
                {String(parsed.hour12).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => stepHour(-1)}
                aria-label="Decrease hour"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>

            <span className="text-sm font-bold text-slate-500">:</span>

            {/* Minute */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => stepMinute(1)}
                aria-label="Increase minute"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <span className="py-1 text-sm font-semibold text-slate-800">
                {String(parsed.minute).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => stepMinute(-1)}
                aria-label="Decrease minute"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>

            {/* AM / PM */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={togglePeriod}
                aria-label="Toggle AM/PM"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <span className="py-1 text-xs font-bold text-slate-800">
                {parsed.period}
              </span>
              <button
                type="button"
                onClick={togglePeriod}
                aria-label="Toggle AM/PM"
                className="flex h-7 w-8 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
