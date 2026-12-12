"use client";

import React from "react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export default function SearchInput({
  value,
  onChange,
  placeholder = "SEARCH",
  ariaLabel,
  className = "w-full max-w-md",
}: SearchInputProps) {
  return (
    <div
      className={`group relative flex h-9 items-center rounded-lg border border-slate-200/90 bg-slate-50/70 transition-all duration-150 focus-within:border-amber-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-amber-500/20 ${className}`}
    >
      <button
        type="submit"
        title="Search"
        aria-label="Search"
        className="ml-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-gradient-to-r from-neutral-900 to-neutral-800 text-amber-300 shadow-2xs transition-all hover:text-amber-200 hover:brightness-110 active:scale-95"
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.3}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
      </button>

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="h-full w-full min-w-0 bg-transparent px-2.5 text-[12px] font-medium text-slate-800 placeholder:font-medium placeholder:text-slate-400 focus:outline-none"
      />

      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          title="Clear search"
          aria-label="Clear search"
          className="mr-1.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600"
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
  );
}
