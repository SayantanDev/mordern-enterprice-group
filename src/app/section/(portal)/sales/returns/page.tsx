"use client";

import React, { useCallback, useEffect, useState } from "react";
import SearchInput from "@/components/SearchInput";
import {
  createIdempotencyKey,
  getClientAuthHeaders,
} from "@/utils/clientAuth";

interface ApiSalesInvoice {
  _id: number | string;
  id?: number | string;
  invoiceNo?: string;
  customerName?: string;
  customerType?: "CASH" | "CREDIT";
  customer?: { name?: string; type?: "CASH" | "CREDIT" } | number;
  deliveryDate?: string;
  deliveryTime?: string;
  grandTotal?: number;
  payableAmount?: number;
  dueAmount?: number;
  isDelivered?: boolean;
  isReturn?: boolean;
  isCancel?: boolean;
}

interface InvoiceLineForReturn {
  _id: string;
  itemName: string;
  cuttingSize: string;
  area: number;
  unitPrice: number;
  quantity: number;
  returnedQuantity: number;
  returnQuantity: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export default function SalesReturnsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [invoices, setInvoices] = useState<ApiSalesInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Return modal state
  const [returnTarget, setReturnTarget] = useState<{
    id: string;
    invoiceNo: string;
    customerName: string;
  } | null>(null);
  const [returnLines, setReturnLines] = useState<InvoiceLineForReturn[]>([]);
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
        const params = new URLSearchParams({
          populate: "1",
          page: String(targetPage),
          limit: String(targetLimit),
        });
        if (opts?.search) params.set("search", opts.search);

        const res = await fetch(`/api/sales-invoices?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiSalesInvoice[];
          total?: number;
          pages?: number;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          throw new Error(
            json.error || json.message || "Failed to load invoices",
          );
        }

        const list = json.data || [];
        setInvoices(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load invoices",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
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
    if (!returnTarget) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setReturnTarget(null);
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [returnTarget]);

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

  async function openReturnModal(inv: ApiSalesInvoice) {
    const id = String(inv._id ?? inv.id ?? "");
    const custObj =
      typeof inv.customer === "object" && inv.customer
        ? inv.customer
        : undefined;
    const custName = inv.customerName || custObj?.name || "CASH";

    setReturnTarget({
      id,
      invoiceNo: inv.invoiceNo || "-",
      customerName: custName,
    });
    setReturnLines([]);
    setReturnRemarks("");
    setModalError(null);
    setModalLoading(true);

    try {
      const res = await fetch(`/api/sales-invoices/${id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json()) as {
        items?: {
          _id: string;
          itemName?: string;
          cuttingSize?: string;
          area?: number;
          unitPrice?: number;
          quantity?: number;
          returnedQuantity?: number;
        }[];
        error?: string;
      };
      if (!res.ok)
        throw new Error(json.error || "Failed to load invoice items");

      setReturnLines(
        (json.items || []).map((l) => ({
          _id: String(l._id),
          itemName: l.itemName || "-",
          cuttingSize: l.cuttingSize || "",
          area: Number(l.area) || 0,
          unitPrice: Number(l.unitPrice) || 0,
          quantity: Number(l.quantity) || 0,
          returnedQuantity: Number(l.returnedQuantity) || 0,
          returnQuantity: 0,
        })),
      );
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to load invoice",
      );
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
      const res = await fetch("/api/sales-returns", {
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
      if (!res.ok)
        throw new Error(json.error || "Failed to submit sales return");

      showToast(`Sales return recorded for ${returnTarget.invoiceNo}`);
      setReturnTarget(null);
      fetchInvoices({
        page,
        limit,
        search: searchQuery.trim() || undefined,
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to submit sales return",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const returnTotalPreview = round2(
    returnLines.reduce(
      (sum, l) =>
        sum +
        (l.area > 0 ? l.area : 1) *
          (Number(l.returnQuantity) || 0) *
          l.unitPrice,
      0,
    ),
  );

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        List Sales Return
      </h1>

      {/* Centered Search Bar */}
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

        {/* <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium w-full max-w-sm"
        /> */}

        {/* <button type="submit" className="btn-search">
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
              d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          Search
        </button> */}

        {/* 👇 Clear button */}
        {/* <button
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
        </button> */}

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
            of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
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

      {/* Sales Return Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-32 border-r border-slate-200 px-3 py-3 text-center">
                INVOICE NO
              </th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="border-r border-slate-200 px-3 py-3">
                DELIVERY DATE &amp; TIME
              </th>
              <th className="w-32 border-r border-slate-200 px-3 py-3">
                TOTAL
              </th>
              <th className="w-32 border-r border-slate-200 px-3 py-3">DUE</th>
              <th className="w-28 px-3 py-3 text-center">RETURN</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading invoices...
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No invoices found.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const rowId = String(inv._id ?? inv.id ?? "");
                const custObj =
                  typeof inv.customer === "object" && inv.customer
                    ? inv.customer
                    : undefined;
                const custName = inv.customerName || custObj?.name || "CASH";
                const totalAmt = Number(
                  inv.payableAmount ?? inv.grandTotal ?? 0,
                );
                const dueAmt = Number(inv.dueAmount ?? 0);
                const deliveryStr = [inv.deliveryDate, inv.deliveryTime]
                  .filter(Boolean)
                  .join(" ");
                const canReturn =
                  !inv.isCancel && (Boolean(inv.isDelivered) || dueAmt <= 0);

                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center font-medium text-slate-800">
                      {inv.invoiceNo || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {custName}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 text-slate-600">
                      {deliveryStr}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {totalAmt.toFixed(2)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {dueAmt.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {canReturn && (
                        <button
                          type="button"
                          onClick={() => openReturnModal(inv)}
                          className="w-24 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#3fa100]"
                        >
                          RETURN
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-600">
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
            of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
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
              className="h-8 rounded border border-slate-200 bg-white px-2 text-[12px] text-slate-700 focus:border-[#6d3bd6] focus:outline-none"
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

      {/* Sales Return Modal */}
      {returnTarget && (
        <div
          onClick={() => setReturnTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                Sales Return — {returnTarget.invoiceNo}
              </h2>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                aria-label="Close modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleSubmitReturn}
              className="overflow-y-auto px-6 py-5"
            >
              <div className="mb-4 flex flex-wrap justify-between gap-3 border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs font-semibold text-slate-700">
                <span>INVOICE NO : {returnTarget.invoiceNo}</span>
                <span>CUSTOMER : {returnTarget.customerName}</span>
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
                        <th className="border-r border-slate-200 px-3 py-2">
                          ITEM
                        </th>
                        <th className="border-r border-slate-200 px-3 py-2">
                          CUTTING SIZE
                        </th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">
                          QTY
                        </th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">
                          RETURNED
                        </th>
                        <th className="border-r border-slate-200 px-3 py-2 text-right">
                          RATE
                        </th>
                        <th className="w-32 px-3 py-2 text-right">
                          RETURN QTY
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {returnLines.map((line, idx) => {
                        const maxReturnable = Math.max(
                          0,
                          line.quantity - line.returnedQuantity,
                        );
                        return (
                          <tr key={line._id}>
                            <td className="border-r border-slate-200 px-3 py-2 font-medium">
                              {line.itemName}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2">
                              {line.cuttingSize || "-"}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.quantity}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.returnedQuantity}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-right">
                              {line.unitPrice}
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
                                    Math.max(0, Number(e.target.value) || 0),
                                  );
                                  setReturnLines((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, returnQuantity: val }
                                        : row,
                                    ),
                                  );
                                }}
                                className="h-8 w-24 rounded-lg border border-slate-300 px-2 text-right text-xs focus:border-amber-500 focus:outline-none disabled:bg-slate-100"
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
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Remarks
                  </label>
                  <input
                    type="text"
                    value={returnRemarks}
                    onChange={(e) => setReturnRemarks(e.target.value)}
                    placeholder="Optional remarks"
                    className="input-premium w-full"
                  />
                </div>
                <div className="flex items-end justify-end">
                  <div className="rounded border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800">
                    Return Total: ₹ {returnTotalPreview}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
