"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  createIdempotencyKey,
  getClientAuthHeaders,
} from "@/utils/clientAuth";
import SearchableSelect from "@/components/SearchableSelect";
import BrandLogo from "@/components/BrandLogo";
import ConfirmDialog from "@/components/ConfirmDialog";
import UpdateSalesQuotationModal from "@/components/UpdateSalesQuotationModal";
import PremiumDatePicker from "@/components/PremiumDatePicker";

import { downloadBillPdf } from "@/utils/downloadBillPdf";
import { useLiveRefresh } from "@/components/RealtimeProvider";

function PrinterIcon() {
  return (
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
        d="M6 9V2h12v7m0 5h2a2 2 0 002-2v-3a2 2 0 00-2-2H4a2 2 0 00-2 2v3a2 2 0 002 2h2m0 0v5h12v-5M6 14h12"
      />
    </svg>
  );
}

function numberToWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return "Zero";
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  function convertChunk(val: number): string {
    if (val === 0) return "";
    if (val < 20) return ones[val];
    if (val < 100) {
      return (
        tens[Math.floor(val / 10)] + (val % 10 ? ` ${ones[val % 10]}` : "")
      );
    }
    return `${ones[Math.floor(val / 100)]} Hundred${val % 100 ? ` ${convertChunk(val % 100)}` : ""}`;
  }
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${convertChunk(crore)} Crore`);
  if (lakh) parts.push(`${convertChunk(lakh)} Lakh`);
  if (thousand) parts.push(`${convertChunk(thousand)} Thousand`);
  if (rest) parts.push(convertChunk(rest));
  return parts.join(" ");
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
  isDuplicate?: boolean;
  duplicateUsed?: boolean;
  items?: { cuttingSize?: string }[];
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
  const [searchField, setSearchField] = useState<
    | "quotationNo"
    | "customerName"
    | "customerMobile"
    | "referredBy"
    | "total"
    | "generatedBy"
    | "cuttingSize"
  >("quotationNo");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [referredByFilter, setReferredByFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "CONVERT" | "DUPLICATE" | "INVOICED">("");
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
  const [autoDownloadQuotation, setAutoDownloadQuotation] = useState(false);
  const [companyInfo, setCompanyInfo] = useState<{
    name?: string;
    address?: string;
    state?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  }>({
    name: "MODERN ENTERPRISE",
    address: "OPP HOTEL DOLLY INN BIDHAN ROAD, SILIGURI-01",
    phone: "8436692777",
    email: "MODERNENTERPRISESLG@GMAIL.COM",
  });
  const [editQuotationId, setEditQuotationId] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState<{
    id: string;
    quotNo?: string;
  } | null>(null);
  const [converting, setConverting] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  useEffect(() => {
    fetch("/api/referred-by?limit=1000", { headers: getClientAuthHeaders() })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => setReferrers(Array.isArray(json.data) ? json.data : []))
      .catch(() => {});
    fetch("/api/company", { headers: getClientAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!c) return;
        setCompanyInfo((prev) => ({
          name: c.name || prev.name,
          address: c.address || prev.address,
          state: c.state || prev.state,
          phone: c.phone || c.mobile || prev.phone,
          email: c.email || prev.email,
          gstin: c.gstin || prev.gstin,
        }));
      })
      .catch(() => {});
  }, []);

  const fetchQuotations = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      referredBy?: string;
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
        if (opts?.referredBy) params.set("referredBy", opts.referredBy);
        if (opts?.from) params.set("from", opts.from);
        if (opts?.to) params.set("to", opts.to);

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
      from: dateFrom || undefined,
      to: dateTo || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useLiveRefresh(
    ["sales_quotations", "sales_invoices"],
    () =>
      fetchQuotations({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        referredBy: referredByFilter || undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
      }),
    {
      paused: Boolean(editQuotationId || viewQuotation || convertTarget),
    },
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const quotationId = params.get("quotationId");
    if (quotationId) {
      openQuotationModal(quotationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchQuotations({
          page: 1,
          limit,
          search: q || undefined,
          referredBy: referredByFilter || undefined,
          from: dateFrom || undefined,
          to: dateTo || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchField, referredByFilter, dateFrom, dateTo]);

  async function openQuotationModal(id: string) {
    setViewQuotation(null);
    try {
      const res = await fetch(`/api/sales-quotations/${id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load quotation");
      setViewQuotation(json);
    } catch (err) {
      setAutoDownloadQuotation(false);
      showToast(
        err instanceof Error ? err.message : "Failed to load quotation",
      );
    }
  }

  useEffect(() => {
    if (!autoDownloadQuotation || !viewQuotation) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      await downloadBillPdf(
        "invoice-print-area",
        String(viewQuotation.quotationNo || "quotation"),
      );
      if (!cancelled) {
        setViewQuotation(null);
        setAutoDownloadQuotation(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [autoDownloadQuotation, viewQuotation]);

  function handleConvert(id: string, quotNo?: string) {
    setConvertTarget({ id, quotNo });
  }

  async function confirmConvert() {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await fetch(
        `/api/sales-quotations/${convertTarget.id}/convert`,
        {
          method: "POST",

          headers: {
            "x-idempotency-key": createIdempotencyKey(),
            ...getClientAuthHeaders(),
          },
        }

      );
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Conversion failed");

      showToast(`Converted ${convertTarget.quotNo || ""} to Sales Invoice`);
      setConvertTarget(null);
      fetchQuotations({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        referredBy: referredByFilter || undefined,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Conversion failed");
    } finally {
      setConverting(false);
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
        <Link href="/section/sales/quotations/new" className="btn-add">
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.4}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4v16m8-8H4"
            />
          </svg>
          <span>Add Sales Quotation</span>
        </Link>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchQuotations({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
              referredBy: referredByFilter || undefined,
              from: dateFrom || undefined,
              to: dateTo || undefined,
            });
        }}
        className="mb-5 flex flex-wrap items-center gap-3"
      >
        <select
          value={searchField}
          onChange={(e) =>
            setSearchField(
              e.target.value as
                | "quotationNo"
                | "customerName"
                | "customerMobile"
                | "referredBy"
                | "total"
                | "generatedBy"
                | "cuttingSize",
            )
          }
          className="input-premium min-w-[155px] font-medium text-slate-700"
        >
          <option value="quotationNo">QUOTATION NO</option>
          <option value="customerName">CUSTOMER NAME</option>
          <option value="customerMobile">CUSTOMER MOBILE</option>
          <option value="referredBy">REFERRED BY</option>
          <option value="total">TOTAL</option>
          <option value="generatedBy">GENERATED BY</option>
          <option value="cuttingSize">CUTTING SIZE / IMEI NO</option>
        </select>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium min-w-[200px] flex-1"
        />

        <PremiumDatePicker
          value={dateFrom}
          onChange={setDateFrom}
          placeholder="DATE FROM"
          ariaLabel="Date From"
          headerLabel="Date From"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-40"
        />

        <PremiumDatePicker
          value={dateTo}
          onChange={setDateTo}
          placeholder="DATE TO"
          ariaLabel="Date To"
          headerLabel="Date To"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-40"
        />

        <div className="min-w-[180px]">
          <SearchableSelect
            value={referredByFilter}
            onChange={setReferredByFilter}
            options={[
              { value: "", label: "SELECT REFERRED BY" },
              ...referrers.map((r) => ({
                value: String(r._id),
                label: r.name,
              })),
            ]}
            placeholder="SELECT REFERRED BY"
            searchPlaceholder="Search referred by..."
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "" | "CONVERT" | "DUPLICATE" | "INVOICED")
          }
          className="input-premium min-w-[140px] font-medium text-slate-700"
        >
          <option value="">ALL STATUS</option>
          <option value="CONVERT">CONVERT</option>
          <option value="DUPLICATE">DUPLICATE</option>
          <option value="INVOICED">INVOICED</option>
        </select>

        <button
          type="button"
          onClick={() => {
            setSearchField("quotationNo");
            setSearchQuery("");
            setDateFrom("");
            setDateTo("");
            setReferredByFilter("");
            setStatusFilter("");
            if (page !== 1) setPage(1);
            else fetchQuotations({ page: 1, limit });
          }}
          className="btn-search"
        >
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
            ) : (() => {
              const displayedRows = rows.filter((row) => {
                if (statusFilter === "INVOICED" && !row.salesInvoice) return false;
                if (
                  statusFilter === "DUPLICATE" &&
                  !(row.isDuplicate && !row.salesInvoice && !row.duplicateUsed)
                ) {
                  return false;
                }
                if (statusFilter === "CONVERT" && (row.salesInvoice || row.isDuplicate)) {
                  return false;
                }

                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;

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

                switch (searchField) {
                  case "quotationNo":
                    return (row.quotationNo || "").toLowerCase().includes(q);
                  case "customerName":
                    return (row.customerName || custObj?.name || "")
                      .toLowerCase()
                      .includes(q);
                  case "customerMobile":
                    return (row.customerMobile || custObj?.mobile || "")
                      .toLowerCase()
                      .includes(q);
                  case "referredBy":
                    return (row.referredByName || refObj?.name || "")
                      .toLowerCase()
                      .includes(q);
                  case "total":
                    return String(row.payableAmount ?? row.grandTotal ?? 0)
                      .toLowerCase()
                      .includes(q);
                  case "generatedBy":
                    return (
                      addedByObj?.fullName ||
                      addedByObj?.username ||
                      ""
                    )
                      .toLowerCase()
                      .includes(q);
                  case "cuttingSize":
                    return (row.items || []).some((it) =>
                      (it.cuttingSize || "").toLowerCase().includes(q),
                    );
                  default:
                    return true;
                }
              });

              if (displayedRows.length === 0) {
                return (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-8 text-center text-sm text-slate-500"
                    >
                      No quotations found.
                    </td>
                  </tr>
                );
              }

              return displayedRows.map((row) => {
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
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      {!isInvoiced ? (
                        <Link
                          href={`/section/sales/quotations/new?edit=${encodeURIComponent(rowId)}`}
                          title={`Edit ${quotNo}`}
                          aria-label={`Edit ${quotNo}`}
                          className="inline-flex cursor-pointer items-center justify-center text-[#54b800] hover:opacity-80"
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
                        </Link>
                      ) : (
                        <span
                          title="Converted to Sales Invoice (locked)"
                          className="inline-flex items-center justify-center text-slate-300"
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
                              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                            />
                          </svg>
                        </span>
                      )}
                    </td>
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
                      ) : row.isDuplicate && !row.duplicateUsed ? (
                        <button
                          type="button"
                          onClick={() => handleConvert(rowId, row.quotationNo)}
                          className="inline-block h-7 w-24 rounded-sm bg-amber-600 px-2 text-[10px] font-semibold uppercase text-white hover:bg-amber-700"
                        >
                          DUPLICATE
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConvert(rowId, row.quotationNo)}
                          className="btn-search h-7 w-24 px-2 text-[10px] uppercase"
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
                              setAutoDownloadQuotation(false);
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
                              setAutoDownloadQuotation(true);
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
              });
            })()}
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

      {/* Quotation Print Modal */}
      {viewQuotation && (
        <div
          onClick={() => {
            setViewQuotation(null);
            setAutoDownloadQuotation(false);
          }}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px] ${
            autoDownloadQuotation ? "pointer-events-none opacity-0" : ""
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[94vh] w-full max-w-5xl flex-col rounded-none bg-white shadow-2xl"
          >
            {/* Title bar */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5 print:hidden">
              <h2 className="text-lg font-bold text-slate-900">
                Sales Quotation :{String(viewQuotation.quotationNo || "")}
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
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded bg-[#ea580c] px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <PrinterIcon /> Print Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded bg-[#1e293b] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    <PrinterIcon /> Print Staff
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBillPdf(
                        "invoice-print-area",
                        String(viewQuotation.quotationNo || "quotation"),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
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
                        d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
                      />
                    </svg>
                    Download
                  </button>
                </div>
              </div>

              {/* ===== Printable Quotation Sheet ===== */}
              <div
                id="invoice-print-area"
                className="bg-white text-[11px] text-black"
              >
                <div className="border border-black">
                  {/* Company header */}
                  <div className="flex items-center gap-4 border-b border-black px-4 py-3">
                    <BrandLogo size="md" />
                    <div className="flex-1 text-center">
                      <h3 className="text-lg font-bold uppercase tracking-wide">
                        {companyInfo.name}
                      </h3>
                      {companyInfo.address && (
                        <p className="text-[11px] uppercase">
                          {companyInfo.address}
                        </p>
                      )}
                      {companyInfo.state && (
                        <p className="text-[11px] uppercase">
                          State : {companyInfo.state}
                        </p>
                      )}
                      <p className="text-[11px]">
                        {companyInfo.phone
                          ? `Phone No : ${companyInfo.phone}`
                          : ""}{" "}
                        {companyInfo.email
                          ? `Email : ${companyInfo.email}`
                          : ""}
                      </p>
                      {companyInfo.gstin && (
                        <p className="text-[11px] font-semibold uppercase">
                          GSTIN : {companyInfo.gstin}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Buyer + Quotation meta */}
                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="border-r border-black px-4 py-2.5">
                      <p className="mb-1 font-bold">
                        Buyer&apos;s Name and Address
                      </p>
                      <p className="uppercase">
                        {String(viewQuotation.customerName || "CASH")}
                      </p>
                      {Boolean(viewQuotation.customerMobile) && (
                        <p>
                          Phone No :- {String(viewQuotation.customerMobile)}
                        </p>
                      )}
                      {Boolean(viewQuotation.address) && (
                        <p className="uppercase">
                          {String(viewQuotation.address)}
                        </p>
                      )}
                    </div>
                    <div className="px-4 py-2.5">
                      <p>
                        <strong>Quotation No :</strong>{" "}
                        {String(viewQuotation.quotationNo || "")}
                        <span className="ml-4">
                          <strong>Quotation Date :</strong>{" "}
                          {formatDateDMY(
                            String(viewQuotation.quotationDate || ""),
                          )}
                        </span>
                      </p>
                      {Boolean(viewQuotation.dueDate) && (
                        <p className="mt-1">
                          <strong>Expiry Date :</strong>{" "}
                          {formatDateDMY(String(viewQuotation.dueDate || ""))}
                        </p>
                      )}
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
                          <td className="border-r border-black px-2 py-1.5 font-bold uppercase">
                            {String(it.itemName || "-")}
                          </td>
                          <td className="border-r border-black px-2 py-1.5">
                            {String(it.description || "")}
                          </td>
                          <td className="border-r border-black px-2 py-1.5 text-right">
                            {String(
                              it.wholesalePrice ?? it.wholeSalePrice ?? 0,
                            )}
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
                    <div className="border-r border-black px-3 py-2">
                      <p className="mb-1 font-bold">Terms &amp; Conditions:</p>
                      <ol className="list-decimal space-y-0.5 pl-4 text-[10.5px]">
                        <li>
                          Receive your goods between 10days from the delivery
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
                    {numberToWords(
                      Number(
                        viewQuotation.payableAmount ??
                          viewQuotation.grandTotal ??
                          0,
                      ),
                    )}{" "}
                    Only
                  </div>
                </div>

                {/* Separate Signatures Box */}
                <div className="mt-3 grid grid-cols-2 border border-black">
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
      <ConfirmDialog
        open={Boolean(convertTarget)}
        title="Convert to Sales Invoice"
        message="Are you sure you want to convert this quotation into a Sales Invoice?"
        highlightText={convertTarget?.quotNo || undefined}
        confirmLabel={converting ? "Converting..." : "Convert Now"}
        cancelLabel="Cancel"
        variant="primary"
        loading={converting}
        onConfirm={confirmConvert}
        onCancel={() => setConvertTarget(null)}
      />

      <UpdateSalesQuotationModal
        quotationId={editQuotationId}
        onClose={() => setEditQuotationId(null)}
        onSaved={() =>
          fetchQuotations({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            referredBy: referredByFilter || undefined,
          })
        }
        onToast={showToast}
      />
    </div>
  );
}
