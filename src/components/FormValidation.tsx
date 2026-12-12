"use client";

import React from "react";

export interface ValidationIssue {
  field: string;
  label?: string;
  message: string;
  targetField?: string;
}

/**
 * Smoothly scrolls to and focuses the control annotated with `data-validation-field`.
 */
export function focusValidationField(fieldKey: string): void {
  if (typeof document === "undefined" || !fieldKey) return;
  const safe =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(fieldKey)
      : fieldKey;
  const container = document.querySelector<HTMLElement>(
    `[data-validation-field="${safe}"]`
  );
  if (!container) return;
  container.scrollIntoView({ behavior: "smooth", block: "center" });
  const focusable = container.matches("button, input, select, textarea")
    ? container
    : container.querySelector<HTMLElement>("button, input, select, textarea");
  focusable?.focus();
}

interface ValidationAlertProps {
  title?: string;
  message?: string | null;
  issues?: ValidationIssue[];
  onDismiss?: () => void;
  className?: string;
}

function ErrorIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2.2}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
      />
    </svg>
  );
}

export function ValidationAlert({
  title,
  message,
  issues = [],
  onDismiss,
  className = "",
}: ValidationAlertProps) {
  const hasIssues = issues.length > 0;
  if (!message && !hasIssues) return null;

  const resolvedTitle =
    title ||
    (hasIssues
      ? issues.length === 1
        ? "1 field needs attention"
        : `${issues.length} fields need attention`
      : "Unable to complete request");

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`relative overflow-hidden rounded-xl border border-rose-200/90 border-l-4 border-l-rose-600 bg-gradient-to-r from-rose-50/95 via-white to-amber-50/40 px-4 py-3 shadow-sm shadow-rose-900/5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-sm shadow-rose-600/25">
          <ErrorIcon className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12.5px] font-bold tracking-tight text-slate-900">
              {resolvedTitle}
            </p>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss validation alert"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-700"
              >
                <svg
                  className="h-3.5 w-3.5"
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

          {message && (
            <p className="mt-0.5 text-[12px] font-medium text-rose-700">
              {message}
            </p>
          )}

          {hasIssues && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {issues.map((issue) => (
                <li key={`${issue.field}:${issue.message}`}>
                  <button
                    type="button"
                    onClick={() =>
                      focusValidationField(issue.targetField || issue.field)
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 shadow-2xs transition-all hover:border-rose-400 hover:bg-rose-50 hover:text-rose-800"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    {issue.label ? (
                      <>
                        <span className="text-slate-700">{issue.label}:</span>
                        <span>{issue.message}</span>
                      </>
                    ) : (
                      <span>{issue.message}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

interface FieldErrorProps {
  message?: string | null;
  className?: string;
}

export function FieldError({ message, className = "" }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={`mt-1 flex items-center gap-1 text-[11px] font-semibold text-rose-600 ${className}`}
    >
      <ErrorIcon className="h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

interface SuccessAlertProps {
  message?: string | null;
  onDismiss?: () => void;
  className?: string;
}

export function SuccessAlert({
  message,
  onDismiss,
  className = "",
}: SuccessAlertProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={`relative overflow-hidden rounded-xl border border-emerald-200/90 border-l-4 border-l-emerald-600 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/40 px-4 py-3 shadow-sm shadow-emerald-900/5 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm shadow-emerald-600/20">
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <p className="text-[12.5px] font-semibold text-emerald-900">{message}</p>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-emerald-600/70 transition-colors hover:bg-emerald-100 hover:text-emerald-800"
          >
            <svg
              className="h-3.5 w-3.5"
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
    </div>
  );
}

/**
 * Shared Tailwind border/focus classes for standard text, select, and number inputs.
 */
export function fieldControlClass(invalid: boolean): string {
  return invalid
    ? "border-rose-400 bg-rose-50/40 text-rose-950 ring-2 ring-rose-500/15 placeholder:text-rose-300 focus:border-rose-500 focus:ring-rose-500/25 focus:outline-none"
    : "border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 focus:outline-none";
}
