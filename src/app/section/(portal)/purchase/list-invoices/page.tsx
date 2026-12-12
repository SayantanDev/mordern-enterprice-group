"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { downloadBillPdf } from "@/utils/downloadBillPdf";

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
  const [billInvoice, setBillInvoice] = useState<Record<string, unknown> | null>(
    null
  );
  const [billLoading, setBillLoading] = useState(false);
  const [autoDownloadBill, setAutoDownloadBill] = useState(false);
  const [companyInfo, setCompanyInfo] = useState<{
    name?: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  }>({
    name: "MODERN ENTERPRISE",
    address: "OPP HOTEL DOLLY INN BIDHAN ROAD, SILIGURI-01",
    phone: "8436692777",
    email: "MODERNENTERPRISESLG@GMAIL.COM",
  });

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

  async function openBillModal(id: string) {
    setBillInvoice(null);
    setBillLoading(true);
    try {
      const headers = getClientAuthHeaders();
      const [res, compRes] = await Promise.all([
        fetch(`/api/purchase-invoices/${id}?populate=1`, { headers }),
        fetch("/api/company", { headers }),
      ]);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load bill");
      setBillInvoice(json);
      if (compRes.ok) {
        const c = await compRes.json();
        if (c) {
          setCompanyInfo((prev) => ({
            name: c.name || prev.name,
            address: c.address || prev.address,
            phone: c.phone || c.mobile || prev.phone,
            email: c.email || prev.email,
            gstin: c.gstin || prev.gstin,
          }));
        }
      }
    } catch (err) {
      setAutoDownloadBill(false);
      showToast(err instanceof Error ? err.message : "Failed to load bill");
    } finally {
      setBillLoading(false);
    }
  }

  useEffect(() => {
    if (!autoDownloadBill || !billInvoice) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      await downloadBillPdf(
        "invoice-print-area",
        String(billInvoice.invoiceNo || "purchase-invoice")
      );
      if (!cancelled) {
        setBillInvoice(null);
        setAutoDownloadBill(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [autoDownloadBill, billInvoice]);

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

  useLiveRefresh(
    ["purchase_invoices", "purchase_payments", "purchase_returns"],
    () =>
      fetchInvoices({
        page,
        limit,
        search: searchQuery.trim() || undefined,
      }),
    { paused: Boolean(payTarget || billInvoice) }
  );

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchInvoices({
          page: 1,
          limit,
          search: q || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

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
          className="btn-add"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Add Purchase Invoice</span>
        </Link>
      </div>

      {/* Centered Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchInvoices({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
            });
        }}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium w-full max-w-sm"
        />
        <button type="submit" className="btn-search">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button>
         <button
          type="button"
          onClick={() => {
            setSearchQuery("");
            if (page !== 1) setPage(1);
            else fetchInvoices({ page: 1, limit });
          }}
          className="btn-search"
        >
          <svg
            className="h-3.5 w-3.5"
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
          Clear
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {/* Pagination — placed ABOVE the table */}
<div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[12px] text-slate-600">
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
      of <strong className="font-semibold text-slate-800">{total}</strong> entries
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
      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
      Prev
    </button>

    {Array.from({ length: totalPages }, (_, i) => i + 1)
      .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
      .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
        if (idx > 0 && p - arr[idx - 1] > 1) acc.push("ellipsis");
        acc.push(p);
        return acc;
      }, [])
      .map((item, idx) =>
        item === "ellipsis" ? (
          <span key={`e-${idx}`} className="px-2 text-slate-400">…</span>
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
        )
      )}

    <button
      type="button"
      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
      disabled={page >= totalPages || loading}
      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      Next
      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  </div>
</div>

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
                      <Link
                        href={`/section/purchase/invoices?edit=${encodeURIComponent(rowId)}`}
                        title="Edit Purchase Invoice"
                        className="inline-flex items-center justify-center text-[#54b800] hover:opacity-80"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </Link>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      <button
                        type="button"
                        onClick={() => openBillModal(rowId)}
                        disabled={billLoading}
                        className="inline-block w-24 rounded-sm border border-blue-500/60 py-1 text-center text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-50"
                      >
                        {inv.invoiceNo || "-"}
                      </button>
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
                              setAutoDownloadBill(false);
                              openBillModal(rowId);
                            }}
                            className="block w-full px-3 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            Print Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              setAutoDownloadBill(true);
                              openBillModal(rowId);
                            }}
                            className="block w-full px-3 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            Download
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
            className="page-btn"
          >
            Previous
          </button>
          <button
            type="button"
            className="page-btn-active"
          >
            {page}
          </button>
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
                  className="btn-add px-6"
                >
                  {paySaving ? "Submitting..." : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase Invoice Bill Modal */}
      {billInvoice && (
        <div
          onClick={() => {
            setBillInvoice(null);
            setAutoDownloadBill(false);
          }}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px] ${
            autoDownloadBill ? "pointer-events-none opacity-0" : ""
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5 print:hidden">
              <h2 className="text-lg font-bold text-slate-900">Purchase Invoice</h2>
              <button
                type="button"
                onClick={() => setBillInvoice(null)}
                className="text-xl leading-none text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between print:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded bg-[#ea580c] px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Print Bill
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBillPdf("invoice-print-area", String(billInvoice.invoiceNo || "purchase-invoice"))}
                    className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    Download
                  </button>
                </div>
              </div>

              <div id="invoice-print-area" className="border border-black bg-white text-[11px] text-black">
                <div className="flex items-center gap-4 border-b border-black px-4 py-3">
                  <BrandLogo size="md" />
                  <div className="flex-1 text-center">
                    <h3 className="text-lg font-bold uppercase tracking-wide">
                      {companyInfo.name}
                    </h3>
                    {companyInfo.address && (
                      <p className="text-[11px] uppercase">{companyInfo.address}</p>
                    )}
                    <p className="text-[11px]">
                      {companyInfo.phone ? `Phone No : ${companyInfo.phone}` : ""}{" "}
                      {companyInfo.email ? `Email : ${companyInfo.email}` : ""}
                    </p>
                    {companyInfo.gstin && (
                      <p className="text-[11px] font-semibold uppercase">
                        GSTIN : {companyInfo.gstin}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 border-b border-black">
                  <div className="border-r border-black px-4 py-2.5">
                    <p className="mb-1 font-bold">Supplier&apos;s Name and Address</p>
                    <p className="uppercase">
                      {String(
                        (billInvoice.supplier as { name?: string } | undefined)?.name ||
                          billInvoice.supplierName ||
                          "-"
                      )}
                    </p>
                    {Boolean(billInvoice.supplierMobile) && (
                      <p>Phone No :- {String(billInvoice.supplierMobile)}</p>
                    )}
                  </div>
                  <div className="px-4 py-2.5">
                    <p>
                      <strong>Invoice No :</strong> {String(billInvoice.invoiceNo || "-")}
                    </p>
                    <p className="mt-1">
                      <strong>Purchase Date :</strong>{" "}
                      {formatDateYMD(String(billInvoice.purchaseDate || ""))}
                    </p>
                    {Boolean(billInvoice.invoiceRef) && (
                      <p className="mt-1">
                        <strong>Invoice Ref No :</strong> {String(billInvoice.invoiceRef)}
                      </p>
                    )}
                  </div>
                </div>

                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-black font-bold">
                      <th className="border-r border-black px-2 py-1.5">SI No</th>
                      <th className="border-r border-black px-2 py-1.5">Item Name</th>
                      <th className="border-r border-black px-2 py-1.5 text-right">Qty</th>
                      <th className="border-r border-black px-2 py-1.5 text-right">
                        Purchase Cost
                      </th>
                      <th className="px-2 py-1.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {((billInvoice.items as Record<string, unknown>[]) || []).map(
                      (it, idx) => (
                        <tr key={idx} className="border-b border-black/20">
                          <td className="border-r border-black px-2 py-1.5">{idx + 1}</td>
                          <td className="border-r border-black px-2 py-1.5 uppercase">
                            {String(it.itemName || "-")}
                          </td>
                          <td className="border-r border-black px-2 py-1.5 text-right">
                            {String(it.quantity ?? 0)}
                          </td>
                          <td className="border-r border-black px-2 py-1.5 text-right">
                            {String(it.purchaseCost ?? 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            {String(
                              it.totalAmount ??
                                Number(it.quantity || 0) * Number(it.purchaseCost || 0)
                            )}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>

                <div className="grid grid-cols-2 border-t border-black">
                  <div className="border-r border-black px-3 py-2" />
                  <div className="text-[11px]">
                    <div className="flex justify-between border-b border-black px-3 py-1.5 font-bold">
                      <span>Grand Total</span>
                      <span>{String(billInvoice.grandTotal ?? 0)}</span>
                    </div>
                    <div className="flex justify-between border-b border-black px-3 py-1.5">
                      <span>Paid Amount</span>
                      <span>
                        {String(
                          Math.max(
                            0,
                            Number(billInvoice.grandTotal ?? 0) -
                              Number(billInvoice.dueAmount ?? 0)
                          )
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between px-3 py-1.5 font-bold">
                      <span>Due Amount</span>
                      <span>{String(billInvoice.dueAmount ?? 0)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
