"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiQuotation {
  _id: number | string;
  id?: number | string;
  quotationNo?: string;
  customer?: number | { _id?: number; name?: string; mobile?: string };
  customerName?: string;
  customerMobile?: string;
  referredBy?: number | { _id?: number; name?: string };
  referredByName?: string;
  quotationDate?: string;
  dueDate?: string;
  payableAmount?: number;
  grandTotal?: number;
  salesInvoice?: number | { _id?: number; invoiceNo?: string };
  addedBy?: { fullName?: string; username?: string } | number;
}

interface ReferredByOption {
  _id: number;
  name: string;
}

function formatDateDMY(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

function formatTxnDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${dd}-${mm}-${yyyy} ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
}

export default function ListSalesQuotationPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [referredByFilter, setReferredByFilter] = useState("");
  const [referrers, setReferrers] = useState<ReferredByOption[]>([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiQuotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [openPrintId, setOpenPrintId] = useState<string | null>(null);
  const [viewQuotation, setViewQuotation] = useState<Record<string, unknown> | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  useEffect(() => {
    fetch("/api/referred-by?limit=1000", { headers: getClientAuthHeaders() })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => setReferrers(Array.isArray(json.data) ? json.data : []))
      .catch(() => {});
  }, []);

  const fetchQuotations = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      referredBy?: string;
    }) => {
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
        if (opts?.referredBy) params.set("referredBy", opts.referredBy);

        const res = await fetch(`/api/sales-quotations?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiQuotation[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load quotations");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load quotations");
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchQuotations({
      page,
      limit,
      search: searchQuery.trim() || undefined,
      referredBy: referredByFilter || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const quotationId = params.get("quotationId");
    if (quotationId) {
      openQuotationModal(quotationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      fetchQuotations({
        page: 1,
        limit,
        search: searchQuery.trim() || undefined,
        referredBy: referredByFilter || undefined,
      });
    }
  }

  async function openQuotationModal(id: string) {
    try {
      const res = await fetch(`/api/sales-quotations/${id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load quotation");
      setViewQuotation(json);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load quotation");
    }
  }

  async function handleConvert(id: string, quotNo?: string) {
    if (!window.confirm(`Convert quotation ${quotNo || ""} to Sales Invoice?`)) return;
    try {
      const res = await fetch(`/api/sales-quotations/${id}/convert`, {
        method: "POST",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Conversion failed");

      showToast(`Converted ${quotNo} to Sales Invoice`);
      fetchQuotations({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        referredBy: referredByFilter || undefined,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Conversion failed");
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
          List Sales Quotation
        </h1>
        <Link
          href="/section/sales/quotations/new"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span>+</span>
          <span>Add Sales Quotation</span>
        </Link>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleSearch}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="h-9 min-w-[220px] max-w-xs flex-1 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
        />

        <select
          value={referredByFilter}
          onChange={(e) => setReferredByFilter(e.target.value)}
          className="h-9 min-w-[200px] rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 focus:border-[#2563eb] focus:outline-none"
        >
          <option value="">SELECT REFERRED BY</option>
          {referrers.map((r) => (
            <option key={r._id} value={String(r._id)}>
              {r.name}
            </option>
          ))}
        </select>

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
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-10 border-r border-slate-200 px-3 py-3" />
              <th className="border-r border-slate-200 px-3 py-3">QUOTATION NO</th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="border-r border-slate-200 px-3 py-3">REFERRED BY</th>
              <th className="border-r border-slate-200 px-3 py-3">QUOTATION DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">DUE DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="border-r border-slate-200 px-3 py-3">TXN. DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">STATUS</th>
              <th className="px-3 py-3">PRINT</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                  Loading quotations...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-sm text-slate-500">
                  No quotations found.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowId = String(row._id ?? row.id ?? "");
                const custObj =
                  typeof row.customer === "object" && row.customer
                    ? row.customer
                    : undefined;
                const refObj =
                  typeof row.referredBy === "object" && row.referredBy
                    ? row.referredBy
                    : undefined;
                const addedByObj =
                  typeof row.addedBy === "object" && row.addedBy
                    ? row.addedBy
                    : undefined;
                const isInvoiced = Boolean(row.salesInvoice);
                const quotNo = row.quotationNo || `QUOT-${rowId}`;
                const custName = row.customerName || custObj?.name || "CASH";
                const custMob = row.customerMobile || custObj?.mobile;

                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3" />
                    <td className="border-r border-slate-200 px-3 py-3">
                      <button
                        type="button"
                        onClick={() => openQuotationModal(rowId)}
                        className="inline-block cursor-pointer rounded-sm border border-blue-500/60 px-3 py-1 text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-50"
                      >
                        {quotNo}
                      </button>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      <div className="font-medium uppercase">{custName}</div>
                      {custMob && (
                        <div className="mt-0.5 text-[10.5px] text-slate-500">
                          {custMob}
                        </div>
                      )}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {row.referredByName || refObj?.name || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateDMY(row.quotationDate)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateDMY(row.dueDate)}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 font-medium">
                      {row.payableAmount ?? row.grandTotal ?? 0}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      <div className="text-[11.5px]">
                        {formatTxnDate(row.quotationDate)}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold uppercase text-slate-800">
                        {(addedByObj?.fullName || addedByObj?.username || "ADMIN").toUpperCase()}
                      </div>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {isInvoiced ? (
                        <span className="inline-block w-24 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase text-white">
                          INVOICED
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConvert(rowId, row.quotationNo)}
                          className="w-24 rounded-sm bg-[#2563eb] py-1.5 text-center text-[10px] font-semibold uppercase text-white hover:bg-blue-700"
                        >
                          CONVERT
                        </button>
                      )}
                    </td>
                    <td className="relative px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPrintId((prev) => (prev === rowId ? null : rowId))
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-[#0ea5b7] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-cyan-700"
                      >
                        <span>Print</span>
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {openPrintId === rowId && (
                        <div className="absolute right-3 z-20 mt-1 w-40 rounded border border-slate-200 bg-white py-1 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              openQuotationModal(rowId);
                            }}
                            className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase text-slate-700 hover:bg-slate-50"
                          >
                            PRINT QUOTATION
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              openQuotationModal(rowId);
                            }}
                            className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase text-slate-700 hover:bg-slate-50"
                          >
                            DOWNLOAD
                          </button>
                        </div>
                      )}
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
            of <strong className="font-semibold text-slate-800">{total}</strong> entries
          </span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            className="h-8 rounded border border-slate-200 bg-white px-2 text-[12px] text-slate-700"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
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
                <span key={`e-${idx}`} className="px-2 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  className={`h-8 min-w-[32px] rounded border px-2.5 font-medium ${
                    item === page
                      ? "border-[#2563eb] bg-[#2563eb] text-white"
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
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Quotation Print Modal */}
      {viewQuotation && (
        <div
          onClick={() => setViewQuotation(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <h2 className="text-lg font-bold text-slate-900">
                Quotation — {String(viewQuotation.quotationNo || "")}
              </h2>
              <button
                type="button"
                onClick={() => setViewQuotation(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Print Quotation
                </button>
              </div>
              <div id="invoice-print-area" className="border border-black bg-white p-4 text-xs text-black">
                <div className="mb-3 text-center">
                  <h3 className="text-base font-bold uppercase">MODERN ENTERPRISE</h3>
                  <p className="text-[11px] font-bold uppercase">SALES QUOTATION</p>
                </div>
                <div className="mb-3 flex justify-between border-y border-black py-2 text-[11px]">
                  <div>
                    <strong>Customer:</strong> {String(viewQuotation.customerName || "CASH")}
                    {viewQuotation.customerMobile ? ` (${String(viewQuotation.customerMobile)})` : ""}
                  </div>
                  <div>
                    <strong>Quotation No:</strong> {String(viewQuotation.quotationNo || "")} |{" "}
                    <strong>Date:</strong> {formatDateDMY(String(viewQuotation.quotationDate || ""))}
                  </div>
                </div>
                <table className="w-full border-collapse border border-black text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-black">
                      <th className="border-r border-black px-2 py-1">Sl</th>
                      <th className="border-r border-black px-2 py-1">Item</th>
                      <th className="border-r border-black px-2 py-1">Area</th>
                      <th className="border-r border-black px-2 py-1">Qty</th>
                      <th className="border-r border-black px-2 py-1">Rate</th>
                      <th className="px-2 py-1 text-right">Net Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {((viewQuotation.items as Record<string, unknown>[]) || []).map((it, i) => (
                      <tr key={i} className="border-b border-black">
                        <td className="border-r border-black px-2 py-1">{i + 1}</td>
                        <td className="border-r border-black px-2 py-1">{String(it.itemName || "-")}</td>
                        <td className="border-r border-black px-2 py-1">{String(it.area ?? 0)}</td>
                        <td className="border-r border-black px-2 py-1">{String(it.quantity ?? 1)}</td>
                        <td className="border-r border-black px-2 py-1">{String(it.unitPrice ?? 0)}</td>
                        <td className="px-2 py-1 text-right">{String(it.netPrice ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 text-right font-bold">
                  Payable Amount: ₹ {String(viewQuotation.payableAmount ?? viewQuotation.grandTotal ?? 0)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
