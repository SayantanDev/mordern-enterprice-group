"use client";

import React, { useCallback, useEffect, useState } from "react";
import PayNowModal, { type PayNowModalTarget } from "@/components/PayNowModal";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiSalesPayment {
  _id: number | string;
  id?: number | string;
  paymentDate?: string;
  invoice?:
    | number
    | {
        _id?: number;
        invoiceNo?: string;
        payableAmount?: number;
        dueAmount?: number;
      };
  invoiceNo?: string;
  customerName?: string;
  amount?: number;
  totalAmount?: number;
  mode?: string;
  txnNo?: string;
  hasDiscount?: boolean;
  discountApplied?: number;
  remarks?: string;
  receivedByName?: string;
}

interface PaymentRow {
  id: string;
  invoiceId?: string;
  receiptDate: string;
  rawDate: string;
  invoiceNo: string;
  customerName: string;
  amount: number;
  invoiceTotal: number;
  invoiceDue: number;
  mode: string;
  txnNo: string;
  hasDiscount: boolean;
  discountApplied: number;
  remarks: string;
  receivedBy: string;
}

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

function mapPayment(doc: ApiSalesPayment): PaymentRow {
  const invObj =
    typeof doc.invoice === "object" && doc.invoice ? doc.invoice : undefined;
  const invId = invObj?._id
    ? String(invObj._id)
    : typeof doc.invoice === "number"
      ? String(doc.invoice)
      : undefined;

  return {
    id: String(doc._id ?? doc.id ?? ""),
    invoiceId: invId,
    receiptDate: formatDateDMY(doc.paymentDate),
    rawDate: formatDateInput(doc.paymentDate),
    invoiceNo: doc.invoiceNo || invObj?.invoiceNo || "-",
    customerName: doc.customerName || "-",
    amount: Number(doc.amount ?? 0),
    invoiceTotal: Number(
      invObj?.payableAmount ?? doc.totalAmount ?? doc.amount ?? 0,
    ),
    invoiceDue: Number(invObj?.dueAmount ?? 0),
    mode: doc.mode || "CASH",
    txnNo: doc.txnNo || "",
    hasDiscount: Boolean(doc.hasDiscount),
    discountApplied: Number(doc.discountApplied ?? 0),
    remarks: doc.remarks || "",
    receivedBy: (doc.receivedByName || "-").toUpperCase(),
  };
}

export default function SalesPaymentsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [modalTarget, setModalTarget] = useState<PayNowModalTarget | null>(
    null,
  );

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchPayments = useCallback(
    async (opts?: { page?: number; limit?: number; search?: string }) => {
      setLoading(true);
      setError(null);
      try {
        const targetPage = opts?.page ?? page;
        const targetLimit = opts?.limit ?? limit;
        const params = new URLSearchParams({
          populate: "1",
          page: String(targetPage),
          limit: String(targetLimit),
        });
        if (opts?.search) params.set("search", opts.search);

        const res = await fetch(`/api/sales-payments?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiSalesPayment[];
          total?: number;
          pages?: number;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          throw new Error(
            json.error || json.message || "Failed to load sales payments",
          );
        }

        const mapped = (json.data || []).map(mapPayment);
        setRows(mapped);
        setTotal(Number(json.total ?? mapped.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load sales payments",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
  );

  useEffect(() => {
    fetchPayments({
      page,
      limit,
      search: searchQuery.trim() || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchPayments({
          page: 1,
          limit,
          search: q || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl shadow-slate-900/20 ring-1 ring-white/10">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {toast}
        </div>
      )}

      <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-slate-900">
              List Sales Payment
            </h1>
            <p className="mt-0.5 text-[12px] text-slate-500">
              {total} {total === 1 ? "payment" : "payments"} received
            </p>
          </div>

          {/* Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (page !== 1) setPage(1);
              else
                fetchPayments({
                  page: 1,
                  limit,
                  search: searchQuery.trim() || undefined,
                });
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoice, customer…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-[12px] text-slate-800 placeholder:text-slate-400 transition focus:border-[#2563eb] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-64"
              />
            </div>

            {/* <button type="submit" className="btn-search">
              Search
            </button> */}

            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                if (page !== 1) setPage(1);
                else fetchPayments({ page: 1, limit });
              }}
              className="btn-search"
            >
              Clear
            </button>
          </form>
        </div>

        {error && (
          <div className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 sm:mx-7">
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
              />
            </svg>
            {error}
          </div>
        )}
        {/* Pagination — placed ABOVE the table */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3  border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[12px] text-slate-600">
          {/* Left: showing count + rows per page */}
          <div className="flex items-center gap-4">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {total === 0 ? 0 : (page - 1) * limit + 1}
              </strong>
              –
              <strong className="font-semibold text-slate-800">
                {Math.min(page * limit, total)}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-800">{total}</strong>{" "}
              entries
            </span>

            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">Rows:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-[12px] text-slate-700 transition focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>

          {/* Right: page controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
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
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
              )
              .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push("ellipsis");
                acc.push(p);
                return acc;
              }, [])
              .map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`e-${idx}`} className="px-2 text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    disabled={loading}
                    className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2.5 font-medium transition-colors ${
                      item === page
                        ? "border-[#2563eb] bg-[#2563eb] text-white shadow-sm shadow-blue-500/30"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {item}
                  </button>
                ),
              )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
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
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Sales Payment Table */}
        <div className="overflow-x-auto px-5 py-4 sm:px-7">
          <table className="w-full min-w-[880px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="w-11 rounded-l-lg border-y border-l border-slate-200 bg-slate-50 px-3 py-3 text-center" />
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Receipt Date
                </th>
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Invoice No
                </th>
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Customer
                </th>
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Amount
                </th>
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Mode
                </th>
                <th className="border-y border-slate-200 bg-slate-50 px-3 py-3">
                  Remarks
                </th>
                <th className="rounded-r-lg border-y border-r border-slate-200 bg-slate-50 px-3 py-3">
                  Received By
                </th>
              </tr>
            </thead>

            <tbody className="text-[12px] text-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#2563eb]" />
                      Loading sales payments…
                    </span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    No sales payments found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="group transition-colors hover:bg-blue-50/40"
                  >
                    <td className="border-b border-slate-100 px-3 py-3 text-center">
                      <button
                        type="button"
                        title={`Edit payment for ${row.invoiceNo}`}
                        onClick={() =>
                          setModalTarget({
                            paymentId: row.id,
                            invoiceId: row.invoiceId,
                            invoiceNo: row.invoiceNo,
                            totalAmount: row.invoiceTotal,
                            dueAmount: row.invoiceDue,
                            payAmount: row.amount,
                            mode: row.mode,
                            txnNo: row.txnNo,
                            customerName: row.customerName,
                            paymentDate: row.rawDate,
                            hasDiscount: row.hasDiscount,
                            discountApplied: row.discountApplied,
                            remarks: row.remarks,
                          })
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#54b800] transition hover:bg-[#54b800]/10"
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
                    <td className="border-b border-slate-100 px-3 py-3 text-slate-500">
                      {row.receiptDate}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 font-semibold text-[#2563eb]">
                      {row.invoiceNo}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 font-medium uppercase">
                      {row.customerName}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 font-bold text-emerald-600">
                      {row.amount}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-600">
                        {row.mode}
                      </span>
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 text-slate-500">
                      {row.remarks}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 uppercase text-slate-500">
                      {row.receivedBy}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-[12px] text-slate-600 sm:px-7">
          <div className="flex items-center gap-3">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {total === 0 ? 0 : (page - 1) * limit + 1}
              </strong>
              –
              <strong className="font-semibold text-slate-800">
                {Math.min(page * limit, total)}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-800">{total}</strong>{" "}
              entries
            </span>

            <label className="flex items-center gap-1.5">
              <span>Rows:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[12px] text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="page-btn"
            >
              Previous
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
              )
              .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push("ellipsis");
                acc.push(p);
                return acc;
              }, [])
              .map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`e-${idx}`} className="px-2 text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    disabled={loading}
                    className={
                      item === page
                        ? "page-btn-active"
                        : "page-btn min-w-[32px] px-2.5"
                    }
                  >
                    {item}
                  </button>
                ),
              )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="page-btn"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Edit Payment Modal */}
      <PayNowModal
        target={modalTarget}
        onClose={() => setModalTarget(null)}
        onSaved={() =>
          fetchPayments({
            page,
            limit,
            search: searchQuery.trim() || undefined,
          })
        }
        onToast={showToast}
      />
    </div>
  );
}
