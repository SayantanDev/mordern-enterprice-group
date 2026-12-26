"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  createIdempotencyKey,
  getClientAuthHeaders,
} from "@/utils/clientAuth";
import NumberInput from "./NumberInput";
import PremiumDatePicker from "./PremiumDatePicker";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "./FormValidation";

const PAYMENT_MODE_OPTIONS = [
  "CASH",
  "UPI",
  "CHEQUE",
  "NET BANKING",
  "Credit Note",
  "CARD",
  "OTHER",
];

export interface PayNowModalTarget {
  /** Present when editing an existing payment */
  paymentId?: string;
  /** Linked invoice ID (required for creating a new payment) */
  invoiceId?: string;
  invoiceNo?: string;
  totalAmount: number;
  dueAmount: number;
  payAmount: number;
  mode: string;
  txnNo: string;
  customerName: string;
  paymentDate: string; // YYYY-MM-DD
  hasDiscount: boolean;
  discountApplied: number;
  remarks: string;
}

interface PayNowModalProps {
  target: PayNowModalTarget | null;
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string) => void;
}

interface PaymentRowEntry {
  payAmount: number;
  mode: string;
  txnNo: string;
  customerName: string;
}

export default function PayNowModal({
  target,
  onClose,
  onSaved,
  onToast,
}: PayNowModalProps) {
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentRows, setPaymentRows] = useState<PaymentRowEntry[]>([
    { payAmount: 0, mode: "", txnNo: "", customerName: "" },
  ]);
  const [applyDiscount, setApplyDiscount] = useState<"NO" | "YES">("NO");
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [remarks, setRemarks] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const idemKeyRef = useRef<string>("");

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function updatePaymentRow(idx: number, patch: Partial<PaymentRowEntry>) {
    setPaymentRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, ...patch } : r))
    );
  }

  useEffect(() => {
    if (!target) return;
    idemKeyRef.current = createIdempotencyKey();
    setPaymentDate(target.paymentDate || "");
    setPaymentRows([
      {
        payAmount: target.payAmount,
        mode: target.mode || "",
        txnNo: target.txnNo || "",
        customerName: target.customerName || "",
      },
    ]);
    setApplyDiscount(target.hasDiscount ? "YES" : "NO");
    setDiscountAmount(target.discountApplied || 0);
    setRemarks(target.remarks || "");
    setError(null);
    setFieldErrors({});
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [target, onClose]);

  if (!target) return null;

  const isEdit = Boolean(target.paymentId);
  const totalPayAmount = paymentRows.reduce(
    (s, r) => s + (Number(r.payAmount) || 0),
    0
  );

  const validationIssues: ValidationIssue[] = [];
  paymentRows.forEach((_, idx) => {
    if (fieldErrors[`payAmount_${idx}`]) {
      validationIssues.push({
        field: `payAmount_${idx}`,
        label: paymentRows.length > 1 ? `Pay Amount #${idx + 1}` : "Pay Amount",
        message: fieldErrors[`payAmount_${idx}`],
      });
    }
    if (fieldErrors[`mode_${idx}`]) {
      validationIssues.push({
        field: `mode_${idx}`,
        label: paymentRows.length > 1 ? `Payment Mode #${idx + 1}` : "Payment Mode",
        message: fieldErrors[`mode_${idx}`],
      });
    }
  });
  if (fieldErrors.discountAmount) {
    validationIssues.push({
      field: "discountAmount",
      label: "Discount Amount",
      message: fieldErrors.discountAmount,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError(null);

    const errors: Record<string, string> = {};
    let firstField: string | null = null;
    paymentRows.forEach((row, idx) => {
      if (!(Number(row.payAmount) > 0)) {
        errors[`payAmount_${idx}`] = "Pay Amount must be greater than 0";
        firstField ||= `payAmount_${idx}`;
      }
      if (!row.mode) {
        errors[`mode_${idx}`] = "Please select a Payment Mode";
        firstField ||= `mode_${idx}`;
      }
    });
    if (applyDiscount === "YES" && Number(discountAmount) < 0) {
      errors.discountAmount = "Discount Amount cannot be negative";
      firstField ||= "discountAmount";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const baseKey = idemKeyRef.current || createIdempotencyKey();
      const rowsToSubmit = isEdit ? [paymentRows[0]] : paymentRows;

      for (let idx = 0; idx < rowsToSubmit.length; idx++) {
        const row = rowsToSubmit[idx];
        const isCash = row.mode.toUpperCase() === "CASH";
        const payload: Record<string, unknown> = {
          amount: Number(row.payAmount),
          mode: row.mode,
          txnNo: isCash ? "" : row.txnNo.trim(),
          customerName: isCash ? "" : row.customerName.trim(),
          hasDiscount: idx === 0 && applyDiscount === "YES",
          discountApplied:
            idx === 0 && applyDiscount === "YES" ? Number(discountAmount) || 0 : 0,
          remarks: remarks.trim(),
          ...(paymentDate ? { paymentDate } : {}),
          ...(target.invoiceId ? { invoice: Number(target.invoiceId) } : {}),
        };

        const url = isEdit
          ? `/api/sales-payments/${target.paymentId}`
          : "/api/sales-payments";
        const method = isEdit ? "PUT" : "POST";

        const res = await fetch(url, {
          method,
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": isEdit ? baseKey : `${baseKey}-${idx}`,
            ...getClientAuthHeaders(),
          },
          body: JSON.stringify(payload),
        });

        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Failed to save payment");
        }
      }
      idemKeyRef.current = createIdempotencyKey();

      onToast(
        isEdit
          ? `Payment updated${target.invoiceNo ? ` for ${target.invoiceNo}` : ""}`
          : `Payment recorded${target.invoiceNo ? ` for ${target.invoiceNo}` : ""}`
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save payment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
  onClick={onClose}
  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
>
  <div
    onClick={(e) => e.stopPropagation()}
    role="dialog"
    aria-modal="true"
    aria-labelledby="pay-now-title"
    className="flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-none bg-white shadow-2xl ring-1 ring-slate-900/5"
  >
    {/* Header */}
    <div className="relative flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-red-600" />
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/40 bg-neutral-900 text-amber-300">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        </span>
        <h2 id="pay-now-title" className="text-lg font-bold text-slate-900">
          Pay Now
        </h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close modal"
        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    {/* Form Body */}
    <form onSubmit={handleSubmit} noValidate className="overflow-y-auto px-6 py-5">
      {/* Totals Banner — two stat cards */}
      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
            Total Amount
          </div>
          <div className="mt-0.5 text-lg font-bold text-slate-900">
            ₹ {target.totalAmount}
          </div>
        </div>
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3">
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-red-500">
            Due Amount
          </div>
          <div className="mt-0.5 text-lg font-bold text-red-600">
            ₹ {target.dueAmount}
          </div>
        </div>
      </div>

      <ValidationAlert
        className="mb-4"
        message={error}
        issues={validationIssues}
        onDismiss={() => {
          setError(null);
          setFieldErrors({});
        }}
      />

      <div className="space-y-4">
        {/* Date */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Date</label>
          <PremiumDatePicker
            value={paymentDate}
            onChange={setPaymentDate}
            placeholder="PAYMENT DATE"
            ariaLabel="Payment Date"
            headerLabel="Payment Date"
            className="w-full"
          />
        </div>

        {/* Payment Rows (Pay Amount & Payment Mode, with + / - split rows) */}
        {paymentRows.map((row, idx) => {
          const showRowTxn = Boolean(row.mode) && row.mode.toUpperCase() !== "CASH";
          return (
            <div key={idx} className="space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div data-validation-field={`payAmount_${idx}`}>
                  <label className="mb-1.5 block text-[12px] font-medium text-slate-700">
                    Pay Amount <span className="text-red-500">*</span>
                  </label>
                  <NumberInput
                    value={row.payAmount}
                    onValueChange={(val) => {
                      updatePaymentRow(idx, { payAmount: val });
                      clearFieldError(`payAmount_${idx}`);
                    }}
                    placeholder="PAY AMOUNT"
                    className={`h-9 w-full rounded-lg border px-3 text-[12.5px] transition ${fieldControlClass(
                      Boolean(fieldErrors[`payAmount_${idx}`])
                    )}`}
                  />
                  <FieldError message={fieldErrors[`payAmount_${idx}`]} />
                  {idx === paymentRows.length - 1 && (
                    <p className="mt-1 text-[10.5px] text-slate-500">
                      Remaining Due: ₹{" "}
                      {Math.max(
                        0,
                        Math.round(
                          (target.dueAmount -
                            totalPayAmount -
                            (applyDiscount === "YES" ? discountAmount : 0)) *
                            100
                        ) / 100
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-slate-700">
                    Payment Mode <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      data-validation-field={`mode_${idx}`}
                      value={row.mode}
                      onChange={(e) => {
                        updatePaymentRow(idx, { mode: e.target.value });
                        clearFieldError(`mode_${idx}`);
                      }}
                      className={`h-9 flex-1 rounded-lg border px-3 text-[12.5px] transition ${fieldControlClass(
                        Boolean(fieldErrors[`mode_${idx}`])
                      )}`}
                    >
                      <option value="">SELECT PAYMENT MODE</option>
                      {PAYMENT_MODE_OPTIONS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    {!isEdit && (
                      idx === 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentRows((prev) => [
                              ...prev,
                              {
                                payAmount: 0,
                                mode: "",
                                txnNo: "",
                                customerName: target.customerName || "",
                              },
                            ])
                          }
                          title="Add Payment Row"
                          aria-label="Add Payment Row"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0d9488] text-base font-bold text-white transition-colors hover:bg-[#0f766e]"
                        >
                          +
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="Remove Payment Row"
                          aria-label="Remove Payment Row"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#dc2626] text-base font-bold text-white transition-colors hover:bg-red-700"
                        >
                          −
                        </button>
                      )
                    )}
                  </div>
                  <FieldError message={fieldErrors[`mode_${idx}`]} />
                </div>
              </div>

              {showRowTxn && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Txn No</label>
                    <input
                      type="text"
                      value={row.txnNo}
                      onChange={(e) => updatePaymentRow(idx, { txnNo: e.target.value })}
                      placeholder="TXN NO."
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[12.5px] text-slate-800 placeholder:text-slate-400 transition focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Customer Name</label>
                    <input
                      type="text"
                      value={row.customerName}
                      onChange={(e) => updatePaymentRow(idx, { customerName: e.target.value })}
                      placeholder="CUSTOMER NAME"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[12.5px] text-slate-800 placeholder:text-slate-400 transition focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Apply Discount & Discount Amount */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Apply Discount</label>
            <select
              value={applyDiscount}
              onChange={(e) => setApplyDiscount(e.target.value as "NO" | "YES")}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[12.5px] text-slate-800 transition focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="NO">NO</option>
              <option value="YES">YES</option>
            </select>
          </div>
          <div data-validation-field="discountAmount">
            <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Discount Amount</label>
            {applyDiscount === "NO" ? (
              <input
                type="text"
                disabled
                value=""
                placeholder="DISCOUNT AMOUNT"
                className="h-9 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 text-[12.5px] text-slate-400 placeholder:text-slate-400"
              />
            ) : (
              <>
                <NumberInput
                  value={discountAmount}
                  onValueChange={(val) => {
                    setDiscountAmount(val);
                    clearFieldError("discountAmount");
                  }}
                  placeholder="DISCOUNT AMOUNT"
                  className={`h-9 w-full rounded-lg border px-3 text-[12.5px] transition ${fieldControlClass(
                    Boolean(fieldErrors.discountAmount)
                  )}`}
                />
                <FieldError message={fieldErrors.discountAmount} />
              </>
            )}
          </div>
        </div>

        {/* Payment Remarks */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-slate-700">Payment Remarks</label>
          <textarea
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="PAYMENT REMARKS"
            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12.5px] text-slate-800 placeholder:text-slate-400 transition focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>
      </div>

      {/* Submit Button */}
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="h-10 flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="btn-add h-10 flex-1"
        >
          {submitting ? (
            <>
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Submitting…
            </>
          ) : (
            "Submit Payment"
          )}
        </button>
      </div>
    </form>
  </div>
</div>
  );
}
