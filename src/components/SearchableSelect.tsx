"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface SearchableOption {
  value: string;
  label: string;
  keywords?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  emptyText?: string;
  footerAction?: { label: string; onClick: () => void };
}

export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "SELECT",
  searchPlaceholder = "Search...",
  disabled = false,
  invalid = false,
  className = "",
  emptyText = "No matching results",
  footerAction,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label} ${opt.keywords || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [options, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 2,
      left: rect.left,
      width: Math.max(rect.width, 220),
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setQuery("");
    setHighlightIndex(0);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    const handleScrollOrResize = () => updatePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    document.addEventListener("mousedown", handleOutside);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(filtered.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[highlightIndex];
      if (target) handleSelect(target.value);
    }
  };

  const displayLabel = selectedOption
    ? selectedOption.label
    : value
      ? value
      : placeholder;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        data-invalid={invalid || undefined}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded border px-3 text-left text-[12px] transition-colors focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
          invalid
            ? "border-rose-400 bg-rose-50/40 ring-2 ring-rose-500/15 focus:border-rose-500"
            : "border-slate-200 bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15"
        } ${
          selectedOption || value ? "text-slate-800" : invalid ? "text-rose-400" : "text-slate-400"
        } ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <svg
          className={`h-3 w-3 shrink-0 text-slate-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="border border-slate-300 bg-white shadow-lg"
          >
            <div className="border-b border-slate-200 p-1.5">
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="h-8 w-full border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="max-h-60 overflow-y-auto py-0.5 text-[12px]">
              {filtered.length === 0 ? (
                <div className="px-3 py-2 text-slate-400">{emptyText}</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isHighlighted = idx === highlightIndex;
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`block w-full px-3 py-1.5 text-left transition-colors ${
                        isHighlighted
                          ? "bg-[#3b82f6] text-white"
                          : isSelected
                            ? "bg-blue-50 font-medium text-blue-700"
                            : "text-slate-800 hover:bg-[#3b82f6] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })
              )}
            </div>
            {footerAction && (
              <div className="border-t border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setQuery("");
                    footerAction.onClick();
                  }}
                  className="block w-full px-3 py-2 text-left text-[12px] font-medium text-blue-600 transition-colors hover:bg-blue-50"
                >
                  {footerAction.label}
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
