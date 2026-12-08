"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getClientAuthHeaders } from "@/utils/clientAuth";

function PrinterIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M6 9V2h12v7m0 5h2a2 2 0 002-2v-3a2 2 0 00-2-2H4a2 2 0 00-2 2v3a2 2 0 002 2h2m0 0v5h12v-5M6 14h12" />
    </svg>
  );
}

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
  const [viewQuotation, setViewQuotation] = useState<Record<
    string,
    unknown
  > | null>(null);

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
        setError(
          err instanceof Error ? err.message : "Failed to load quotations",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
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
      showToast(
        err instanceof Error ? err.message : "Failed to load quotation",
      );
    }
  }

  async function handleConvert(id: string, quotNo?: string) {
    if (!window.confirm(`Convert quotation ${quotNo || ""} to Sales Invoice?`))
      return;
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
              <th className="border-r border-slate-200 px-3 py-3">
                QUOTATION NO
              </th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="border-r border-slate-200 px-3 py-3">
                REFERRED BY
              </th>
              <th className="border-r border-slate-200 px-3 py-3">
                QUOTATION DATE
              </th>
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
                <td
                  colSpan={10}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading quotations...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="py-8 text-center text-sm text-slate-500"
                >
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
                        {(
                          addedByObj?.fullName ||
                          addedByObj?.username ||
                          "ADMIN"
                        ).toUpperCase()}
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
                          setOpenPrintId((prev) =>
                            prev === rowId ? null : rowId,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-[#0ea5b7] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-cyan-700"
                      >
                        <span>Print</span>
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 9l-7 7-7-7"
                          />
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
            of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
            entries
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
                  className={`h-8 min-w-[32px] rounded border px-2.5 font-medium ${
                    item === page
                      ? "border-[#2563eb] bg-[#2563eb] text-white"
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
            className="flex max-h-[94vh] w-full max-w-5xl flex-col rounded-md bg-white shadow-2xl"
          >
            {/* Title bar */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <h2 className="text-lg font-bold text-slate-900">
                Sales Invoice
              </h2>
              <button
                type="button"
                onClick={() => setViewQuotation(null)}
                className="text-xl leading-none text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              {/* Action buttons */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <PrinterIcon /> Print Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded bg-[#14b8a6] px-4 py-2 text-xs font-semibold text-white hover:bg-teal-600"
                  >
                    <PrinterIcon /> Print Staff
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setViewQuotation(null)
                  } /* wire to your cancel handler if needed */
                  className="inline-flex items-center gap-1.5 rounded bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  × Cancel Invoice
                </button>
              </div>

              {/* ===== Printable Invoice Sheet ===== */}
              <div
                id="invoice-print-area"
                className="border border-black bg-white text-[11px] text-black"
              >
                {/* Company header */}
                <div className="flex items-center gap-4 border-b border-black px-4 py-3">
                  <img
                    src="/logo.png"
                    alt="logo"
                    className="h-14 w-14 object-contain"
                    onError={(e) =>
                      ((e.target as HTMLImageElement).style.display = "none")
                    }
                  />
                  <div className="flex-1 text-center">
                    <h3 className="text-lg font-bold uppercase tracking-wide">
                      MODERN ENTERPRISE
                    </h3>
                    <p className="text-[11px]">
                      OPP HOTEL DOLLY INN BIDHAN ROAD, SILIGURI-01
                    </p>
                    <p className="text-[11px]">
                      Phone No : 8436692777 &nbsp; Email :
                      MODERNENTERPRISESLG@GMAIL.COM
                    </p>
                  </div>
                </div>

                {/* Buyer + Invoice meta */}
                <div className="grid grid-cols-2 border-b border-black">
                  <div className="border-r border-black px-4 py-2.5">
                    <p className="mb-1 font-bold">
                      Buyer&apos;s Name and Address
                    </p>
                    <p className="uppercase">
                      {String(viewQuotation.customerName || "CASH")}
                    </p>
                    {Boolean(viewQuotation.customerMobile) && (
  <p>Phone No :- {String(viewQuotation.customerMobile)}</p>
)}
{Boolean(viewQuotation.address) && (
  <p className="uppercase">
    {String(viewQuotation.address)}
  </p>
)}
                  </div>
                  <div className="px-4 py-2.5">
                    <p>
                      <strong>Invoice No :</strong>{" "}
                      {String(viewQuotation.quotationNo || "")}
                    </p>
                    <p className="mt-1">
                      <strong>Invoice Date :</strong>{" "}
                      {formatDateDMY(String(viewQuotation.quotationDate || ""))}
                    </p>
                  </div>
                </div>

                {/* Items table */}
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-black font-bold">
                      <th className="border-r border-black px-2 py-1.5">
                        SI No
                      </th>
                      <th className="border-r border-black px-2 py-1.5">
                        Item Name
                      </th>
                      <th className="border-r border-black px-2 py-1.5">
                        Item Description
                      </th>
                      <th className="border-r border-black px-2 py-1.5 text-right">
                        Whole Sale Price
                      </th>
                      <th className="border-r border-black px-2 py-1.5 text-right">
                        Unit Price
                      </th>
                      <th className="border-r border-black px-2 py-1.5 text-right">
                        Total Area
                      </th>
                      <th className="border-r border-black px-2 py-1.5 text-right">
                        Qty
                      </th>
                      <th className="px-2 py-1.5 text-right">Net Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      (viewQuotation.items as Record<string, unknown>[]) || []
                    ).map((it, i) => (
                      <tr key={i} className="align-top">
                        <td className="border-r border-black px-2 py-1.5">
                          {i + 1}
                        </td>
                        <td className="border-r border-black px-2 py-1.5 uppercase">
                          {String(it.itemName || "-")}
                        </td>
                        <td className="border-r border-black px-2 py-1.5">
                          {String(it.description || "")}
                        </td>
                        <td className="border-r border-black px-2 py-1.5 text-right">
                          {String(it.wholeSalePrice ?? 0)}
                        </td>
                        <td className="border-r border-black px-2 py-1.5 text-right">
                          {String(it.unitPrice ?? 0)}
                        </td>
                        <td className="border-r border-black px-2 py-1.5 text-right">
                          {String(it.area ?? 0)}
                        </td>
                        <td className="border-r border-black px-2 py-1.5 text-right">
                          {String(it.quantity ?? 1)}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          {String(it.netPrice ?? 0)}
                        </td>
                      </tr>
                    ))}
                    {/* filler space like the printed sheet */}
                    <tr>
                      <td className="border-r border-black px-2 py-8" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td />
                    </tr>
                  </tbody>
                </table>

                {/* Terms + Totals */}
                <div className="grid grid-cols-2 border-t border-black">
                  {/* Terms */}
                  <div className="border-r border-black px-3 py-2">
                    <p className="mb-1 font-bold">Terms &amp; Conditions:</p>
                    <ol className="list-decimal space-y-0.5 pl-4 text-[10.5px]">
                      <li>
                        Receive your goods between 10 days from the delivery
                        date.
                      </li>
                      <li>
                        Check your goods before delivery, after deliver goods
                        can not be changed.
                      </li>
                      <li>Order can not cancelled after placing.</li>
                      <li>
                        Advance and payment is not refundable, only can be
                        adjusted.
                      </li>
                      <li>Delivery date is not fixed, it can be changed.</li>
                    </ol>
                  </div>

                  {/* Totals */}
                  <div className="text-[11px]">
                    {[
                      ["Total Amount", viewQuotation.grandTotal ?? 0],
                      ["Discount (-)", viewQuotation.discount ?? 0],
                      [
                        "Shipping Charges(+)",
                        viewQuotation.shippingCharge ?? 0,
                      ],
                      ["Extra Charges(+)", viewQuotation.extraCharge ?? 0],
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="flex justify-between border-b border-black px-3 py-1.5"
                      >
                        <span>{String(label)}</span>
                        <span>{String(val)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-b border-black px-3 py-1.5 font-bold">
                      <span>Grand Total</span>
                      <span>
                        {String(
                          viewQuotation.payableAmount ??
                            viewQuotation.grandTotal ??
                            0,
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-black px-3 py-1.5">
                      <span>Received Amount:</span>
                      <span>{String(viewQuotation.receivedAmount ?? 0)}</span>
                    </div>
                    <div className="flex justify-between px-3 py-1.5">
                      <span>Due Amount</span>
                      <span>
                        {String(
                          viewQuotation.dueAmount ??
                            viewQuotation.payableAmount ??
                            viewQuotation.grandTotal ??
                            0,
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Amount in words */}
                <div className="border-t border-black px-3 py-2">
                  <strong>Amount in Words :</strong>{" "}
                  {String(viewQuotation.amountInWords || "")}
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-2 border-t border-black">
                  <div className="flex flex-col items-center justify-end border-r border-black px-3 pb-3 pt-16">
                    <span className="text-[11px]">
                      Customer&apos;s Signature
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-between px-3 pb-3 pt-2">
                    <span className="text-[11px] font-bold">
                      For MODERN ENTERPRISE
                    </span>
                    <span className="mt-12 text-[11px]">
                      Authorized Signatory
                    </span>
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
