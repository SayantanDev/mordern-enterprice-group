"use client";

import React, { useCallback, useEffect, useState } from "react";
import SearchInput from "@/components/SearchInput";
import {
  createIdempotencyKey,
  getClientAuthHeaders,
} from "@/utils/clientAuth";

interface ApiPurchaseInvoice {
  _id: number | string;
  id?: number | string;
  invoiceNo?: string;
  supplier?: number | { _id?: number; name?: string };
  supplierName?: string;
  purchaseDate?: string;
  receivedDate?: string;
  grandTotal?: number;
  dueAmount?: number;
}

interface PurchaseLineForReturn {
  _id: string;
  itemName: string;
  purchaseCost: number;
  quantity: number;
  returnedQuantity: number;
  returnQuantity: number;
}

function formatDateDMY(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export default function ListPurchaseReturnPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiPurchaseInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [returnTarget, setReturnTarget] = useState<{
    id: string;
    invoiceNo: string;
    supplierName: string;
  } | null>(null);
  const [returnLines, setReturnLines] = useState<PurchaseLineForReturn[]>([]);
  const [returnRemarks, setReturnRemarks] = useState("");
  const [modalLoading, setModalLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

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
        // console.log("target limit is ",targetLimit);
        
        const params = new URLSearchParams({
          populate: "1",
          page: String(targetPage),
          limit: String(targetLimit),
          fields: "invoiceNo,supplier,supplierName,purchaseDate,receivedDate,grandTotal,dueAmount",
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

  async function openReturnModal(inv: ApiPurchaseInvoice) {
    const id = String(inv._id ?? inv.id ?? "");
    const supObj =
      typeof inv.supplier === "object" && inv.supplier ? inv.supplier : undefined;
    setReturnTarget({
      id,
      invoiceNo: inv.invoiceNo || "-",
      supplierName: inv.supplierName || supObj?.name || "-",
    });
    setReturnLines([]);
    setReturnRemarks("");
    setModalError(null);
    setModalLoading(true);

    try {
      const res = await fetch(`/api/purchase-invoices/${id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json()) as {
        items?: {
          _id: string;
          itemName?: string;
          purchaseCost?: number;
          quantity?: number;
          returnedQuantity?: number;
        }[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load invoice items");

      setReturnLines(
        (json.items || []).map((l) => ({
          _id: String(l._id),
          itemName: l.itemName || "-",
          purchaseCost: Number(l.purchaseCost) || 0,
          quantity: Number(l.quantity) || 0,
          returnedQuantity: Number(l.returnedQuantity) || 0,
          returnQuantity: 0,
        }))
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to load invoice");
    } finally {
      setModalLoading(false);
    }
  }

  async function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;

    const items = returnLines
      .filter((l) => l.returnQuantity > 0)
      .map((l) => ({
        line: l._id,
        returnQuantity: l.returnQuantity,
      }));

    if (items.length === 0) {
      setModalError("Enter a return quantity (> 0) for at least one item.");
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      const res = await fetch("/api/purchase-returns", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": createIdempotencyKey(),
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          invoice: Number(returnTarget.id),
          items,
          remarks: returnRemarks.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to submit purchase return");

      showToast(`Purchase return recorded for ${returnTarget.invoiceNo}`);
      setReturnTarget(null);
      fetchInvoices({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to submit purchase return"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const returnTotalPreview = round2(
    returnLines.reduce(
      (sum, l) => sum + (Number(l.returnQuantity) || 0) * l.purchaseCost,
      0
    )
  );

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        List Purchase Return
      </h1>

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
        className="mb-5 flex justify-start"
      >

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium w-full max-w-sm"
        />
        {/* <button type="submit" className="btn-search">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button> */}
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

        <SearchInput value={searchQuery} onChange={setSearchQuery} />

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
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-32 border-r border-slate-200 px-3 py-3 text-center">
                INVOICE NO
              </th>
              <th className="border-r border-slate-200 px-3 py-3">SUPPLIER</th>
              <th className="border-r border-slate-200 px-3 py-3">PURCHASE DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">RECEIVED DATE</th>
              <th className="w-28 border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="w-28 border-r border-slate-200 px-3 py-3">DUE</th>
              <th className="w-28 px-3 py-3 text-center">RETURN</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  Loading purchase invoices...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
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
                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center font-medium">
                      {inv.invoiceNo || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {inv.supplierName || supObj?.name || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateDMY(inv.purchaseDate)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateDMY(inv.receivedDate || inv.purchaseDate)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {inv.grandTotal ?? 0}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {inv.dueAmount ?? 0}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => openReturnModal(inv)}
                        className="w-20 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#3fa100]"
                      >
                        RETURN
                      </button>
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

      {/* Purchase Return Modal */}
      {returnTarget && (
        <div
          onClick={() => setReturnTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                Purchase Return — {returnTarget.invoiceNo}
              </h2>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="overflow-y-auto px-6 py-5">
              <div className="mb-4 flex justify-between border border-slate-200 bg-slate-50/60 px-4 py-2 text-xs font-semibold">
                <span>INVOICE NO : {returnTarget.invoiceNo}</span>
                <span>SUPPLIER : {returnTarget.supplierName}</span>
              </div>

              {modalError && (
                <div className="mb-4 rounded border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {modalError}
                </div>
              )}

              {modalLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Loading invoice items...
                </div>
              ) : (
                <div className="mb-4 overflow-x-auto border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                        <th className="border-r border-slate-200 px-3 py-2">ITEM</th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">QTY</th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">RETURNED</th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">COST</th>
                        <th className="w-32 px-3 py-2 text-right">RETURN QTY</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {returnLines.map((line, idx) => {
                        const maxReturnable = Math.max(
                          0,
                          line.quantity - line.returnedQuantity
                        );
                        return (
                          <tr key={line._id}>
                            <td className="border-r border-slate-200 px-3 py-2 font-medium">
                              {line.itemName}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.quantity}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.returnedQuantity}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.purchaseCost}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                max={maxReturnable}
                                step="any"
                                disabled={maxReturnable <= 0}
                                value={line.returnQuantity}
                                onChange={(e) => {
                                  const val = Math.min(
                                    maxReturnable,
                                    Math.max(0, Number(e.target.value) || 0)
                                  );
                                  setReturnLines((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, returnQuantity: val } : row
                                    )
                                  );
                                }}
                                className="h-8 w-24 rounded border border-slate-300 px-2 text-right text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Remarks</label>
                  <input
                    type="text"
                    value={returnRemarks}
                    onChange={(e) => setReturnRemarks(e.target.value)}
                    placeholder="Optional remarks"
                    className="h-9 w-full rounded border border-slate-300 px-3 text-xs"
                  />
                </div>
                <div className="flex items-end justify-end">
                  <div className="rounded border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold">
                    Return Total: ₹ {returnTotalPreview}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || modalLoading}
                  className="btn-add px-5"
                >
                  {submitting ? "Submitting..." : "Submit Return"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
