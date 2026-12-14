"use client";

import React, { useEffect, useRef, useState } from "react";
import SearchableSelect from "@/components/SearchableSelect";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import { useAuth } from "@/components/AuthContext";
import { formatRealtimeNotice, useLiveRefresh } from "@/components/RealtimeProvider";
import { createIdempotencyKey, getClientAuthHeaders } from "@/utils/clientAuth";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

export interface ExpenseCategoryOption {
  id: string;
  name: string;
}

export interface ExpenseModalTarget {
  id: string;
  categoryId: string;
  amount: string;
  expenseDate: string;
  remarks: string;
  updatedAt?: string;
}

interface ExpenseModalProps {
  open: boolean;
  expense: ExpenseModalTarget | null;
  categories: ExpenseCategoryOption[];
  onClose: () => void;
  onSaved: (mode: "create" | "update") => void;
  onToast: (msg: string) => void;
}

function getTodayYMD(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function toYMD(val?: string): string {
  if (!val) return getTodayYMD();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(val.trim());
  if (match) return match[1];
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return getTodayYMD();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ExpenseModal({
  open,
  expense,
  categories,
  onClose,
  onSaved,
  onToast,
}: ExpenseModalProps) {
  const { user } = useAuth();
  const isEdit = Boolean(expense?.id);

  const [categoryId, setCategoryId] = useState(expense?.categoryId || "");
  const [amount, setAmount] = useState(expense?.amount ?? "");
  const [expenseDate, setExpenseDate] = useState(
    expense ? toYMD(expense.expenseDate) : getTodayYMD()
  );
  const [remarks, setRemarks] = useState(expense?.remarks || "");
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState<string | undefined>(
    expense?.updatedAt
  );
  const [externalUpdateAlert, setExternalUpdateAlert] = useState<string | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const idemKeyRef = useRef("");

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  useEffect(() => {
    if (!open) return;
    idemKeyRef.current = createIdempotencyKey();
  }, [open, expense]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open, saving]);

  useLiveRefresh(
    "expenses",
    () => {},
    {
      paused: true,
      refreshOnFocus: false,
      onPausedEvent: (ev) => {
        if (!open || !expense?.id) return;
        if (String(ev.id) !== String(expense.id)) return;
        if (ev.actorId && user?._id && ev.actorId === user._id) return;
        setExternalUpdateAlert(formatRealtimeNotice(ev));
      },
    }
  );

  if (!open) return null;

  async function reloadLatestExpense() {
    if (!expense?.id) return;
    setReloading(true);
    setError(null);
    try {
      const res = await fetch(`/api/expenses/${expense.id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || json.message || "Failed to reload expense");

      const catVal =
        typeof json.category === "object" && json.category
          ? json.category._id
          : json.category;
      setCategoryId(catVal ? String(catVal) : "");
      setAmount(json.amount !== undefined ? String(json.amount) : "");
      setExpenseDate(toYMD(json.expenseDate));
      setRemarks(String(json.remarks || ""));
      setLoadedUpdatedAt(json.updatedAt ? String(json.updatedAt) : undefined);
      setExternalUpdateAlert(null);
      setFieldErrors({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reload expense");
    } finally {
      setReloading(false);
    }
  }

  function validateForm() {
    const errors: Record<string, string> = {};
    let firstField: string | null = null;

    if (!categoryId) {
      errors.categoryId = "Please select an Expense Category";
      firstField ||= "categoryId";
    }
    if (!expenseDate) {
      errors.expenseDate = "Expense Date is required";
      firstField ||= "expenseDate";
    }
    const parsedAmt = Number(amount);
    if (!amount.trim() || Number.isNaN(parsedAmt) || parsedAmt <= 0) {
      errors.amount = "Amount must be greater than 0";
      firstField ||= "amount";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.categoryId) {
    validationIssues.push({
      field: "categoryId",
      label: "Expense Category",
      message: fieldErrors.categoryId,
    });
  }
  if (fieldErrors.expenseDate) {
    validationIssues.push({
      field: "expenseDate",
      label: "Expense Date",
      message: fieldErrors.expenseDate,
    });
  }
  if (fieldErrors.amount) {
    validationIssues.push({
      field: "amount",
      label: "Amount",
      message: fieldErrors.amount,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const { errors, firstField } = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      const url = isEdit ? `/api/expenses/${expense!.id}` : "/api/expenses";
      const method = isEdit ? "PUT" : "POST";
      const payload: Record<string, unknown> = {
        category: Number(categoryId),
        amount: Number(amount),
        expenseDate: expenseDate || undefined,
        remarks: remarks.trim(),
        ...(isEdit && loadedUpdatedAt
          ? { _expectedUpdatedAt: loadedUpdatedAt }
          : {}),
      };

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": idemKeyRef.current || createIdempotencyKey(),
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        if (res.status === 409) {
          setExternalUpdateAlert(
            json.error ||
              json.message ||
              "Another user updated this expense while you were editing."
          );
        }
        throw new Error(
          json.error ||
            json.message ||
            (isEdit ? "Failed to update expense" : "Failed to add expense")
        );
      }

      idemKeyRef.current = createIdempotencyKey();
      onToast(isEdit ? "Expense updated" : "Expense added");
      onSaved(isEdit ? "update" : "create");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEdit
            ? "Failed to update expense"
            : "Failed to add expense"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/55 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-amber-200/70 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-neutral-900 via-neutral-900 to-neutral-800 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <h2
              id="expense-modal-title"
              className="text-base font-extrabold tracking-tight text-white"
            >
              {isEdit ? "Edit Expense" : "Add Expense"}
            </h2>
            {isEdit && expense?.id && (
              <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                #{expense.id}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close popup"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5">
          {externalUpdateAlert && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              <span>{externalUpdateAlert} — reload latest before saving.</span>
              <button
                type="button"
                disabled={reloading}
                onClick={reloadLatestExpense}
                className="cursor-pointer rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                {reloading ? "Loading..." : "Reload Latest"}
              </button>
            </div>
          )}

          <ValidationAlert
            message={error}
            issues={validationIssues}
            onDismiss={() => {
              setError(null);
              setFieldErrors({});
            }}
          />

          <div data-validation-field="categoryId">
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700">
              Expense Category <span className="text-red-500">*</span>
            </label>
            <SearchableSelect
              value={categoryId}
              onChange={(val) => {
                setCategoryId(val);
                clearFieldError("categoryId");
              }}
              options={categories.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              placeholder="SELECT CATEGORY"
              searchPlaceholder="Search expense category..."
              invalid={Boolean(fieldErrors.categoryId)}
            />
            <FieldError message={fieldErrors.categoryId} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div data-validation-field="expenseDate">
              <label className="mb-1.5 block text-[12px] font-bold text-slate-700">
                Expense Date <span className="text-red-500">*</span>
              </label>
              <PremiumDatePicker
                value={expenseDate}
                onChange={(val) => {
                  setExpenseDate(val);
                  clearFieldError("expenseDate");
                }}
                placeholder="EXPENSE DATE"
                ariaLabel="Expense Date"
                headerLabel="Expense Date"
                invalid={Boolean(fieldErrors.expenseDate)}
                className="w-full"
              />
              <FieldError message={fieldErrors.expenseDate} />
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-bold text-slate-700">
                Amount <span className="text-red-500">*</span>
              </label>
              <input
                data-validation-field="amount"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  clearFieldError("amount");
                }}
                placeholder="EXPENSE AMOUNT"
                className={`h-9 w-full rounded-lg border px-3 text-[12px] font-medium tabular-nums transition-all duration-150 ${fieldControlClass(
                  Boolean(fieldErrors.amount)
                )}`}
              />
              <FieldError message={fieldErrors.amount} />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700">
              Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="EXPENSE REMARKS"
              className="w-full rounded-lg border border-slate-200/90 bg-slate-50/60 p-2.5 text-[12px] font-medium text-slate-800 placeholder:font-medium placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="page-btn h-9 px-4"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-add h-9 px-5"
            >
              {saving
                ? isEdit
                  ? "Updating..."
                  : "Saving..."
                : isEdit
                  ? "Update Expense"
                  : "Save Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
