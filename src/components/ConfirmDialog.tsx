"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  highlightText?: string;
  subMessage?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  message,
  highlightText,
  subMessage,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [loading, onCancel, open]);

  if (!open || typeof document === "undefined") return null;

  const isDanger = variant === "danger";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-neutral-950/55 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-200/70 bg-white shadow-2xl shadow-neutral-950/30 ring-1 ring-neutral-900/5"
      >
        {/* Obsidian Brand Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-neutral-900 via-neutral-900 to-neutral-800 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                isDanger
                  ? "border-rose-400/40 bg-rose-500/20 text-rose-300"
                  : "border-amber-400/40 bg-amber-500/20 text-amber-300"
              }`}
            >
              {isDanger ? (
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              )}
            </span>
            <h3
              id="confirm-dialog-title"
              className="text-[14px] font-bold tracking-tight text-white"
            >
              {title}
            </h3>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close popup"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-40"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3 px-5 py-5">
          <p className="text-[13px] leading-relaxed text-slate-700">
            {message}
          </p>

          {highlightText && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-bold ${
                isDanger
                  ? "border-rose-200/80 bg-rose-50/70 text-rose-900"
                  : "border-amber-200/80 bg-amber-50/70 text-amber-950"
              }`}
            >
              {highlightText}
            </div>
          )}

          {subMessage && (
            <p className="text-[11px] font-medium text-slate-500">
              {subMessage}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/75 px-5 py-3.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-[12px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={
              isDanger
                ? "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#dc2626] to-[#b91c1c] px-5 text-[12px] font-semibold text-white shadow-sm shadow-red-600/25 ring-1 ring-inset ring-white/15 transition-all duration-150 hover:brightness-105 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60"
                : "btn-add px-5"
            }
          >
            {loading && (
              <svg
                className="h-3.5 w-3.5 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
