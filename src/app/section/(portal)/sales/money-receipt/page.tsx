"use client";

import React, { useCallback, useEffect, useState } from "react";
import MoneyReceiptPrintModal, {
  type MoneyReceiptPrintData,
} from "@/components/MoneyReceiptPrintModal";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import SearchableSelect from "@/components/SearchableSelect";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

interface CustomerOption {
  _id: number;
  name: string;
  mobile?: string;
}

interface ApiMoneyReceipt {
  _id: number | string;
  id?: number | string;
  paymentDate?: string;
  customer?: number | { _id?: number; name?: string; mobile?: string };
  customerName?: string;
  amount?: number;
  mode?: string;
  remarks?: string;
  receivedByName?: string;
}

const PAYMENT_MODES = [
  "CASH",
  "UPI",
  "CHEQUE",
  "NET BANKING",
  "CARD",
  "OTHER",
];

function formatDateDMY(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

function formatDateInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function MoneyReceiptPage() {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [receipts, setReceipts] = useState<ApiMoneyReceipt[]>([]);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [printReceipt, setPrintReceipt] = useState<MoneyReceiptPrintData | null>(null);

  // Form state (Add / Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [receiptDate, setReceiptDate] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [mode, setMode] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  useEffect(() => {
    const now = new Date();
    setReceiptDate(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    );
  }, []);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch("/api/customers?limit=all&fields=name,mobile", {
        headers: getClientAuthHeaders(),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: CustomerOption[] };
      setCustomers(Array.isArray(json.data) ? json.data : []);
    } catch {
      // ignore
    }
  }, []);

  const fetchReceipts = useCallback(async (search?: string, targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        isManual: "true",
        page: String(targetPage),
        limit: String(limit),
      });
      if (search) params.set("search", search);

      const res = await fetch(`/api/sales-payments?${params.toString()}`, {
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json()) as {
        data?: ApiMoneyReceipt[];
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load money receipts");
      }
      const list = json.data || [];
      setReceipts(list);
      setTotal(Number(json.total ?? list.length));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load money receipts");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    fetchReceipts(searchQuery.trim() || undefined, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  function resetForm() {
    setEditingId(null);
    setCustomerId("");
    setPayAmount("");
    setMode("");
    setRemarks("");
    setFormError(null);
    setFieldErrors({});
    const now = new Date();
    setReceiptDate(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    );
  }

  function handleEditRow(row: ApiMoneyReceipt) {
    const id = String(row._id ?? row.id ?? "");
    const custId =
      typeof row.customer === "object" && row.customer
        ? String(row.customer._id || "")
        : row.customer
          ? String(row.customer)
          : "";
    setEditingId(id);
    setCustomerId(custId);
    setReceiptDate(formatDateInput(row.paymentDate));
    setPayAmount(String(row.amount ?? ""));
    setMode(row.mode || "CASH");
    setRemarks(row.remarks || "");
    setFormError(null);
    setFieldErrors({});
  }

  function validateForm() {
    const errors: Record<string, string> = {};
    let firstField: string | null = null;

    if (!customerId) {
      errors.customer = "Please select a Customer";
      firstField ||= "customer";
    }
    if (!(Number(payAmount) > 0)) {
      errors.payAmount = "Enter an amount greater than 0";
      firstField ||= "payAmount";
    }
    if (!mode) {
      errors.mode = "Please select a Payment Mode";
      firstField ||= "mode";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.customer) {
    validationIssues.push({
      field: "customer",
      label: "Customer",
      message: fieldErrors.customer,
    });
  }
  if (fieldErrors.payAmount) {
    validationIssues.push({
      field: "payAmount",
      label: "Pay Amount",
      message: fieldErrors.payAmount,
    });
  }
  if (fieldErrors.mode) {
    validationIssues.push({
      field: "mode",
      label: "Payment Mode",
      message: fieldErrors.mode,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const { errors, firstField } = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const payload = {
        isManual: true,
        customer: Number(customerId),
        paymentDate: receiptDate || undefined,
        amount: Number(payAmount),
        mode,
        remarks: remarks.trim(),
      };

      const url = editingId
        ? `/api/sales-payments/${editingId}`
        : "/api/sales-payments";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to save money receipt");
      }

      showToast(editingId ? "Money receipt updated" : "Money receipt added");
      resetForm();
      fetchReceipts(searchQuery.trim() || undefined);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save money receipt");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredReceipts = receipts.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (r.customerName || "").toLowerCase().includes(q) ||
      (r.remarks || "").toLowerCase().includes(q) ||
      (r.mode || "").toLowerCase().includes(q) ||
      (r.receivedByName || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Money Receipt
      </h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: ADD / EDIT MONEY RECEIPT */}
        <section className="lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[12px] font-bold uppercase tracking-wide text-slate-800">
              {editingId ? "EDIT MONEY RECEIPT" : "ADD MONEY RECEIPT"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#6d3bd6] hover:underline"
              >
                + New Receipt
              </button>
            )}
          </div>

          <ValidationAlert
            className="mb-4"
            message={formError}
            issues={validationIssues}
            onDismiss={() => {
              setFormError(null);
              setFieldErrors({});
            }}
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-12 items-start gap-3">
              <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
                Customer <span className="text-red-500">*</span>
              </label>
              <div data-validation-field="customer" className="col-span-8">
                <SearchableSelect
                  value={customerId}
                  onChange={(val) => {
                    setCustomerId(val);
                    clearFieldError("customer");
                  }}
                  options={customers.map((c) => ({
                    value: String(c._id),
                    label: `${c.name}${c.mobile ? ` (${c.mobile})` : ""}`,
                  }))}
                  placeholder="SELECT CUSTOMER"
                  searchPlaceholder="Search customer..."
                  invalid={Boolean(fieldErrors.customer)}
                />
                <FieldError message={fieldErrors.customer} />
              </div>
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Date
              </label>
              <div className="col-span-8">
                <PremiumDatePicker
                  value={receiptDate}
                  onChange={setReceiptDate}
                  placeholder="RECEIPT DATE"
                  ariaLabel="Receipt Date"
                  headerLabel="Receipt Date"
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-12 items-start gap-3">
              <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
                Pay Amount <span className="text-red-500">*</span>
              </label>
              <div className="col-span-8">
                <input
                  data-validation-field="payAmount"
                  type="number"
                  step="any"
                  value={payAmount}
                  onChange={(e) => {
                    setPayAmount(e.target.value);
                    clearFieldError("payAmount");
                  }}
                  placeholder="PAY AMOUNT"
                  className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                    Boolean(fieldErrors.payAmount)
                  )}`}
                />
                <FieldError message={fieldErrors.payAmount} />
              </div>
            </div>

            <div className="grid grid-cols-12 items-start gap-3">
              <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
                Payment Mode <span className="text-red-500">*</span>
              </label>
              <div className="col-span-8">
                <select
                  data-validation-field="mode"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    clearFieldError("mode");
                  }}
                  className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                    Boolean(fieldErrors.mode)
                  )}`}
                >
                  <option value="">SELECT PAYMENT MODE</option>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <FieldError message={fieldErrors.mode} />
              </div>
            </div>

            <div className="grid grid-cols-12 items-start gap-3">
              <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
                Remarks
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="REMARKS"
                className={`col-span-8 rounded border p-3 text-[12px] ${fieldControlClass(false)}`}
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="btn-add h-9 px-6"
              >
                {submitting ? "Submitting..." : editingId ? "Update" : "Submit"}
              </button>
            </div>
          </form>
        </section>

        {/* Right: LIST MONEY RECEIPT */}
        <section className="lg:col-span-7">
          <h2 className="mb-4 text-[12px] font-bold uppercase tracking-wide text-slate-800">
            LIST MONEY RECEIPT
          </h2>

          <div className="mb-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="SEARCH FOR..."
              className="h-9 w-full rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>

          {error && (
            <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
                  <th className="w-10 border-r border-slate-200 px-3 py-3" />
                  <th className="border-r border-slate-200 px-3 py-3">RECEIPT DATE</th>
                  <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
                  <th className="border-r border-slate-200 px-3 py-3">AMOUNT</th>
                  <th className="border-r border-slate-200 px-3 py-3">REMARKS</th>
                  <th className="px-3 py-3">PRINT</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Loading money receipts...
                    </td>
                  </tr>
                ) : filteredReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      No money receipts found.
                    </td>
                  </tr>
                ) : (
                  filteredReceipts.map((row) => {
                    const rowId = String(row._id ?? row.id ?? "");
                    return (
                      <tr key={rowId} className="hover:bg-slate-50/70">
                        <td className="border-r border-slate-200 px-3 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleEditRow(row)}
                            title="Edit receipt"
                            className="inline-flex items-center justify-center text-[#54b800] hover:opacity-80"
                          >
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
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-3">
                          {formatDateDMY(row.paymentDate)}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-3 uppercase">
                          {row.customerName || "-"}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-3">
                          <div className="font-medium">{row.amount ?? 0}</div>
                          <div className="text-[10px] font-bold uppercase text-slate-700">
                            {row.mode || "CASH"}
                          </div>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-3 uppercase">
                          {row.remarks || ""}
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              const custId =
                                typeof row.customer === "object" && row.customer
                                  ? row.customer._id
                                  : row.customer;
                              const custMatch = customers.find(
                                (c) => c._id === Number(custId)
                              );
                              setPrintReceipt({
                                id: rowId,
                                receiptDate: formatDateDMY(row.paymentDate),
                                customerName: row.customerName || "CASH",
                                customerMobile: custMatch?.mobile,
                                amount: Number(row.amount ?? 0),
                                mode: row.mode || "CASH",
                                remarks: row.remarks || "",
                                receivedBy: (row.receivedByName || "ADMIN").toUpperCase(),
                              });
                            }}
                            title="Print receipt"
                            className="inline-flex h-7 w-12 items-center justify-center rounded-sm bg-[#0ea5b7] text-white hover:bg-cyan-700"
                          >
                            <svg
                              className="h-3.5 w-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                              />
                            </svg>
                          </button>
                          <div className="mt-1 text-[10px] font-bold uppercase text-slate-800">
                            {row.receivedByName || "-"}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-600">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {total === 0 ? 0 : (page - 1) * limit + 1}
              </strong>{" "}
              to{" "}
              <strong className="font-semibold text-slate-800">
                {Math.min(page * limit, total)}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-800">{total}</strong>{" "}
              entries
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span className="inline-flex h-8 min-w-[32px] items-center justify-center rounded bg-[#2563eb] px-2.5 font-semibold text-white">
                {page}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPage((p) => Math.min(Math.max(1, Math.ceil(total / limit)), p + 1))
                }
                disabled={page >= Math.max(1, Math.ceil(total / limit)) || loading}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Print Money Receipt Modal */}
      <MoneyReceiptPrintModal
        receipt={printReceipt}
        onClose={() => setPrintReceipt(null)}
      />
    </div>
  );
}
