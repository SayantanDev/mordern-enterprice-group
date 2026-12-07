"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiPurchaseInvoice {
  _id: number | string;
  id?: number | string;
  invoiceNo?: string;
  purchaseDate?: string;
  supplier?: number | { _id?: number; name?: string };
  supplierName?: string;
  grandTotal?: number;
  dueAmount?: number;
  addedBy?: { fullName?: string; username?: string } | number;
}

const PAYMENT_MODES = ["CASH", "UPI", "CHEQUE", "NET BANKING", "CARD", "OTHER"];

function formatDateYMD(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ListPurchaseInvoicesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiPurchaseInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [openPrintId, setOpenPrintId] = useState<string | null>(null);

  // Pay Now Modal
  const [payTarget, setPayTarget] = useState<{
    id: string;
    invoiceNo: string;
    supplierName: string;
    total: number;
    due: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState("CASH");
  const [payTxnNo, setPayTxnNo] = useState("");
  const [payRemarks, setPayRemarks] = useState("");
  const [payDate, setPayDate] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchInvoices = useCallback(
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

        const res = await fetch(`/api/purchase-invoices?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiPurchaseInvoice[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load purchase invoices");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load purchase invoices"
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchInvoices({
      page,
      limit,
      search: searchQuery.trim() || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      fetchInvoices({
        page: 1,
        limit,
        search: searchQuery.trim() || undefined,
      });
    }
  }

  function openPayModal(inv: ApiPurchaseInvoice) {
    const id = String(inv._id ?? inv.id ?? "");
    const supObj =
      typeof inv.supplier === "object" && inv.supplier ? inv.supplier : undefined;
    const totalAmt = Number(inv.grandTotal ?? 0);
    const dueAmt = Number(inv.dueAmount ?? 0);
    const now = new Date();
    setPayDate(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    );
    setPayAmount(dueAmt);
    setPayMode("CASH");
    setPayTxnNo("");
    setPayRemarks("");
    setPayTarget({
      id,
      invoiceNo: inv.invoiceNo || "-",
      supplierName: inv.supplierName || supObj?.name || "-",
      total: totalAmt,
      due: dueAmt,
    });
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    if (!(Number(payAmount) > 0)) {
      showToast("Amount must be > 0");
      return;
    }

    setPaySaving(true);
    try {
      const res = await fetch("/api/purchase-payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          invoice: Number(payTarget.id),
          amount: Number(payAmount),
          mode: payMode,
          txnNo: payTxnNo.trim(),
          remarks: payRemarks.trim(),
          paymentDate: payDate || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to record payment");

      showToast(`Payment recorded for ${payTarget.invoiceNo}`);
      setPayTarget(null);
      fetchInvoices({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setPaySaving(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
          List Purchase Invoice
        </h1>
        <Link
          href="/section/purchase/invoices"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span>+</span>
          <span>Add Purchase Invoice</span>
        </Link>
      </div>

      {/* Centered Search */}
      <form
        onSubmit={handleSearch}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="h-9 w-full max-w-sm rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-5 text-[12px] font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[920px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">INVOICE NO</th>
              <th className="border-r border-slate-200 px-3 py-3">INVOICE DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">SUPPLIER</th>
              <th className="border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="border-r border-slate-200 px-3 py-3">DUE</th>
              <th className="border-r border-slate-200 px-3 py-3">INVOICE STATUS</th>
              <th className="border-r border-slate-200 px-3 py-3">PAYMENT</th>
              <th className="border-r border-slate-200 px-3 py-3">PRINT</th>
              <th className="px-3 py-3">ADDED BY</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                  Loading purchase invoices...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-sm text-slate-500">
                  No purchase invoices found.
                </td>
              </tr>
            ) : (
              rows.map((inv) => {
                const rowId = String(inv._id ?? inv.id ?? "");
                const supObj =
                  typeof inv.supplier === "object" && inv.supplier
                    ? inv.supplier
                    : undefined;
                const addedByObj =
                  typeof inv.addedBy === "object" && inv.addedBy
                    ? inv.addedBy
                    : undefined;
                const totalAmt = Number(inv.grandTotal ?? 0);
                const dueAmt = Number(inv.dueAmount ?? 0);

                const statusLabel =
                  dueAmt <= 0
                    ? "PAID"
                    : dueAmt >= totalAmt
                      ? "UNPAID"
                      : "PARTIAL PAID";
                const statusClass =
                  statusLabel === "PAID"
                    ? "bg-[#54b800] text-white"
                    : statusLabel === "UNPAID"
                      ? "bg-[#d9303e] text-white"
                      : "bg-[#f5b700] text-white";

                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => showToast(`Invoice ${inv.invoiceNo}`)}
                        className="inline-flex items-center justify-center text-[#54b800] hover:opacity-80"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      <span className="inline-block w-24 rounded-sm border border-blue-500/60 py-1 text-center text-[11px] font-medium text-blue-600">
                        {inv.invoiceNo || "-"}
                      </span>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateYMD(inv.purchaseDate)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {inv.supplierName || supObj?.name || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">{totalAmt}</td>
                    <td className="border-r border-slate-200 px-3 py-3">{dueAmt}</td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      <span
                        className={`inline-block w-28 rounded-sm py-1.5 text-center text-[10.5px] font-semibold uppercase ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {dueAmt > 0 && (
                        <button
                          type="button"
                          onClick={() => openPayModal(inv)}
                          className="w-24 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase text-white hover:bg-[#3fa100]"
                        >
                          PAY NOW
                        </button>
                      )}
                    </td>
                    <td className="relative border-r border-slate-200 px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPrintId((p) => (p === rowId ? null : rowId))
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-[#0ea5b7] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-cyan-700"
                      >
                        <span>Print</span>
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {openPrintId === rowId && (
                        <div className="absolute left-3 z-20 mt-1 w-32 rounded border border-slate-200 bg-white py-1 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              window.print();
                            }}
                            className="block w-full px-3 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            Print Invoice
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 uppercase">
                      {(addedByObj?.fullName || addedByObj?.username || "ADMIN").toUpperCase()}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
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
          of <strong className="font-semibold text-slate-800">{total}</strong> entries
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            className="h-8 min-w-[32px] rounded border border-[#2563eb] bg-[#2563eb] px-2.5 font-medium text-white"
          >
            {page}
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Payment Out Modal */}
      {payTarget && (
        <div
          onClick={() => setPayTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-none bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Pay Supplier</h2>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>
            <div className="mb-4 flex justify-between border border-slate-200 px-3 py-2 text-xs font-bold">
              <span>TOTAL: ₹ {payTarget.total}</span>
              <span>DUE: ₹ {payTarget.due}</span>
            </div>
            <form onSubmit={handlePaySubmit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Amount</label>
                  <input
                    type="number"
                    step="any"
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="h-9 w-full rounded border border-slate-300 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Mode</label>
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="h-9 w-full rounded border border-slate-300 px-3"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Txn No</label>
                <input
                  type="text"
                  value={payTxnNo}
                  onChange={(e) => setPayTxnNo(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Remarks</label>
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div className="flex justify-center pt-2">
                <button
                  type="submit"
                  disabled={paySaving}
                  className="rounded bg-[#2563eb] px-6 py-2 font-semibold text-white hover:bg-blue-700"
                >
                  {paySaving ? "Submitting..." : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
