"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { SalesInvoiceRow } from "@/data/salesDemo";

interface ApiSalesInvoice {
  _id: number | string;
  id?: number | string;
  invoiceNo?: string;
  invoiceDate?: string;
  customerName?: string;
  customerMobile?: string;
  customerType?: "CASH" | "CREDIT";
  customer?: { name?: string; mobile?: string; type?: "CASH" | "CREDIT" } | number;
  deliveryDate?: string;
  grandTotal?: number;
  payableAmount?: number;
  dueAmount?: number;
  isDelivered?: boolean;
  staff?: { name?: string } | number;
  addedBy?: { fullName?: string; username?: string } | number;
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

function mapApiInvoiceToRow(doc: ApiSalesInvoice): SalesInvoiceRow {
  const total = Number(doc.payableAmount ?? doc.grandTotal ?? 0);
  const due = Number(doc.dueAmount ?? 0);

  let invoiceStatus: SalesInvoiceRow["invoiceStatus"] = "UNPAID";
  if (due <= 0) {
    invoiceStatus = "PAID";
  } else if (due < total) {
    invoiceStatus = "PARTIAL PAID";
  }

  const custObj = typeof doc.customer === "object" && doc.customer ? doc.customer : undefined;
  const staffObj = typeof doc.staff === "object" && doc.staff ? doc.staff : undefined;
  const addedByObj = typeof doc.addedBy === "object" && doc.addedBy ? doc.addedBy : undefined;

  const staffPrimary =
    addedByObj?.fullName || addedByObj?.username || staffObj?.name || "ADMIN";
  const staffSecondary =
    staffObj?.name && staffObj.name !== staffPrimary ? staffObj.name : undefined;

  return {
    id: String(doc._id ?? doc.id ?? ""),
    invoiceNo: doc.invoiceNo || "",
    invoiceBadgeColor:
      (doc.customerType || custObj?.type) === "CREDIT" ? "blue" : "green",
    customerName: doc.customerName || custObj?.name || "CASH",
    customerPhone: doc.customerMobile || custObj?.mobile || undefined,
    deliveryDate: doc.deliveryDate || "",
    total,
    due,
    invoiceStatus,
    statusDelivered: Boolean(doc.isDelivered),
    txnDate: formatTxnDate(doc.invoiceDate),
    staffPrimary: staffPrimary.toUpperCase(),
    staffSecondary: staffSecondary ? staffSecondary.toUpperCase() : undefined,
  };
}

function getAuthHeaders(): HeadersInit {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("meg_demo_token") : null;
  if (token && token !== "demo-jwt-token") {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

export default function SalesInvoicesPage() {
  const [searchField, setSearchField] = useState<"invoiceNo" | "customer" | "staff">("invoiceNo");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [invoices, setInvoices] = useState<SalesInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openPrintId, setOpenPrintId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchInvoices = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      from?: string;
      to?: string;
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
        if (opts?.from) params.set("from", opts.from);
        if (opts?.to) params.set("to", opts.to);

        const res = await fetch(`/api/sales-invoices?${params.toString()}`, {
          headers: getAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiSalesInvoice[];
          total?: number;
          page?: number;
          pages?: number;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          throw new Error(json.error || json.message || "Failed to load sales invoices");
        }

        const rows = (json.data || []).map(mapApiInvoiceToRow);
        setInvoices(rows);
        setTotal(Number(json.total ?? rows.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load sales invoices");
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
      from: dateFrom || undefined,
      to: dateTo || undefined,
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
        from: dateFrom || undefined,
        to: dateTo || undefined,
      });
    }
  }

  async function handleToggleStatus(id: string) {
    try {
      const res = await fetch(`/api/sales-invoices/${id}/deliver`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to update delivery status");
      }
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id ? { ...inv, statusDelivered: !inv.statusDelivered } : inv
        )
      );
      showToast("Invoice delivery status updated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handlePayNow(inv: SalesInvoiceRow) {
    try {
      const res = await fetch("/api/sales-payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          invoice: Number(inv.id),
          amount: inv.due,
          mode: "CASH",
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to record payment");
      }
      setInvoices((prev) =>
        prev.map((row) =>
          row.id === inv.id ? { ...row, due: 0, invoiceStatus: "PAID" } : row
        )
      );
      showToast(`Payment recorded for ${inv.invoiceNo}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Payment failed");
    }
  }

  const displayedInvoices = invoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (searchField === "invoiceNo") return inv.invoiceNo.toLowerCase().includes(q);
    if (searchField === "customer") {
      return (
        inv.customerName.toLowerCase().includes(q) ||
        (inv.customerPhone || "").toLowerCase().includes(q)
      );
    }
    return (
      inv.staffPrimary.toLowerCase().includes(q) ||
      (inv.staffSecondary || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        List Sales Invoice
      </h1>

      {/* Search & Filter Bar */}
      <form
        onSubmit={handleSearch}
        className="mb-5 flex flex-wrap items-center gap-3"
      >
        <select
          value={searchField}
          onChange={(e) =>
            setSearchField(e.target.value as "invoiceNo" | "customer" | "staff")
          }
          className="h-9 min-w-[155px] rounded border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 focus:border-[#6d3bd6] focus:outline-none"
        >
          <option value="invoiceNo">INVOICE NO</option>
          <option value="customer">CUSTOMER</option>
          <option value="staff">STAFF</option>
        </select>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="h-9 min-w-[220px] flex-1 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
        />

        <input
          type={dateFrom ? "date" : "text"}
          value={dateFrom}
          onFocus={(e) => (e.target.type = "date")}
          onBlur={(e) => {
            if (!e.target.value) e.target.type = "text";
          }}
          onChange={(e) => setDateFrom(e.target.value)}
          placeholder="DATE FROM"
          className="h-9 w-36 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
        />

        <input
          type={dateTo ? "date" : "text"}
          value={dateTo}
          onFocus={(e) => (e.target.type = "date")}
          onBlur={(e) => {
            if (!e.target.value) e.target.type = "text";
          }}
          onChange={(e) => setDateTo(e.target.value)}
          placeholder="DATE TO"
          className="h-9 w-36 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
        />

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

      {/* Sales Invoice Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">INVOICE NO</th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="border-r border-slate-200 px-3 py-3">DELIVERY DATE</th>
              <th className="border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="border-r border-slate-200 px-3 py-3">DUE</th>
              <th className="border-r border-slate-200 px-3 py-3">INVOICE STATUS</th>
              <th className="border-r border-slate-200 px-3 py-3">STATUS</th>
              <th className="border-r border-slate-200 px-3 py-3">PAYMENT</th>
              <th className="border-r border-slate-200 px-3 py-3">TXN. DATE</th>
              <th className="px-3 py-3">PRINT</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px]">
            {loading ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-sm text-slate-500">
                  Loading sales invoices from /api/sales-invoices...
                </td>
              </tr>
            ) : displayedInvoices.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-8 text-center text-sm text-slate-500">
                  No sales invoices found.
                </td>
              </tr>
            ) : (
              displayedInvoices.map((inv) => {
                const statusBadgeClass =
                  inv.invoiceStatus === "PAID"
                    ? "bg-[#54b800] text-white"
                    : inv.invoiceStatus === "UNPAID"
                      ? "bg-[#d9303e] text-white"
                      : "bg-[#f5b700] text-white";

                const invoicePillClass =
                  inv.invoiceBadgeColor === "green"
                    ? "border-[#54b800]/60 text-[#3f8f00]"
                    : "border-blue-500/60 text-blue-600";

                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => showToast(`Edit ${inv.invoiceNo}`)}
                        title={`Edit ${inv.invoiceNo}`}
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

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <span
                        className={`inline-block rounded-sm border px-3 py-1 text-[11px] font-medium ${invoicePillClass}`}
                      >
                        {inv.invoiceNo}
                      </span>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <div className="font-medium text-slate-800">
                        {inv.customerName}
                      </div>
                      {inv.customerPhone && (
                        <div className="mt-0.5 text-[10.5px] text-slate-500">
                          {inv.customerPhone}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 text-slate-600">
                      {inv.deliveryDate || ""}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 font-medium text-slate-800">
                      {inv.total}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 font-medium text-blue-600">
                      {inv.due}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <span
                        className={`inline-block w-28 rounded-sm py-1.5 text-center text-[10.5px] font-semibold uppercase tracking-wide ${statusBadgeClass}`}
                      >
                        {inv.invoiceStatus}
                      </span>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(inv.id)}
                        className={`w-24 rounded-sm py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide transition-colors ${
                          inv.statusDelivered
                            ? "bg-[#374151] text-white hover:bg-slate-800"
                            : "border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        CLICK HERE
                      </button>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      {inv.due > 0 && (
                        <button
                          type="button"
                          onClick={() => handlePayNow(inv)}
                          className="w-24 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#3fa100]"
                        >
                          PAY NOW
                        </button>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <div className="text-[11.5px] text-slate-800">
                        {inv.txnDate}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold uppercase text-slate-800">
                        {inv.staffPrimary}
                        {inv.staffSecondary && (
                          <>
                            {" / "}
                            <span className="text-red-600">
                              {inv.staffSecondary}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="relative px-3 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPrintId((prev) =>
                            prev === inv.id ? null : inv.id
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-[#0ea5b7] px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-cyan-700"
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

                      {openPrintId === inv.id && (
                        <div className="absolute right-3 z-20 mt-1 w-36 rounded border border-slate-200 bg-white py-1 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              showToast(`Printing ${inv.invoiceNo}`);
                            }}
                            className="block w-full px-3 py-1.5 text-left text-[11.5px] text-slate-700 hover:bg-slate-50"
                          >
                            Print Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              showToast(`Printing Chalan for ${inv.invoiceNo}`);
                            }}
                            className="block w-full px-3 py-1.5 text-left text-[11.5px] text-slate-700 hover:bg-slate-50"
                          >
                            Print Chalan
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
            of <strong className="font-semibold text-slate-800">{total}</strong> entries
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
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (p) =>
                p === 1 ||
                p === totalPages ||
                Math.abs(p - page) <= 1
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
                  className={`h-8 min-w-[32px] rounded border px-2.5 font-medium transition-colors ${
                    item === page
                      ? "border-[#6d3bd6] bg-[#6d3bd6] text-white"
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
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
