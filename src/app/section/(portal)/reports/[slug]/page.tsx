"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ColumnDef {
  key: string;
  label: string;
  align?: "left" | "right";
  format?: (val: unknown, row: Record<string, unknown>) => React.ReactNode;
}

interface ReportConfig {
  title: string;
  endpoint: string;
  supportsDateRange: boolean;
  columns: ColumnDef[];
  summaryCards?: (data: Record<string, unknown>) => { label: string; value: string }[];
}

function formatDate(val: unknown): string {
  if (!val) return "-";
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const REPORT_CONFIGS: Record<string, ReportConfig> = {
  "profit-loss": {
    title: "Profit & Loss Report",
    endpoint: "/api/reports/profit-loss",
    supportsDateRange: true,
    columns: [
      { key: "particular", label: "PARTICULAR" },
      { key: "profit", label: "PROFIT", align: "right" },
      { key: "loss", label: "LOSS", align: "right" },
    ],
    summaryCards: (data) => [
      { label: "Net Total Profit", value: String(data.totalProfit ?? 0) },
    ],
  },
  "item-stock": {
    title: "Item Stock Report",
    endpoint: "/api/reports/item-stock",
    supportsDateRange: false,
    columns: [
      { key: "itemName", label: "ITEM NAME" },
      { key: "type", label: "TYPE" },
      { key: "opening", label: "OPENING", align: "right" },
      { key: "purchased", label: "PURCHASED", align: "right" },
      { key: "sold", label: "SOLD", align: "right" },
      { key: "stock", label: "CURRENT STOCK", align: "right" },
      {
        key: "reorder",
        label: "REORDER",
        format: (val) =>
          val ? (
            <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
              LOW
            </span>
          ) : (
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              OK
            </span>
          ),
      },
    ],
  },
  "item-status": {
    title: "Item Status Report",
    endpoint: "/api/reports/item-status",
    supportsDateRange: true,
    columns: [
      { key: "invoiceNo", label: "INVOICE NO" },
      { key: "invoiceDate", label: "DATE", format: formatDate },
      { key: "customer", label: "CUSTOMER" },
      { key: "itemName", label: "ITEM" },
      { key: "cuttingSize", label: "CUTTING SIZE" },
      { key: "quantity", label: "QTY", align: "right" },
      { key: "statusLabel", label: "STATUS" },
    ],
    summaryCards: (data) => [
      { label: "Total Line Items", value: String(data.total ?? 0) },
    ],
  },
  "itemwise-sales": {
    title: "Item-wise Sales Report",
    endpoint: "/api/reports/itemwise-sales",
    supportsDateRange: true,
    columns: [
      { key: "itemName", label: "ITEM NAME" },
      { key: "count", label: "QTY SOLD", align: "right" },
      { key: "totalArea", label: "TOTAL AREA", align: "right" },
      { key: "invoices", label: "INVOICES", align: "right" },
      { key: "amount", label: "AMOUNT", align: "right" },
    ],
  },
  expense: {
    title: "Expense Report",
    endpoint: "/api/reports/expense",
    supportsDateRange: true,
    columns: [
      { key: "date", label: "DATE", format: formatDate },
      { key: "category", label: "CATEGORY" },
      { key: "payeeName", label: "ADDED BY" },
      { key: "remarks", label: "REMARKS" },
      { key: "amount", label: "AMOUNT", align: "right" },
    ],
    summaryCards: (data) => [
      { label: "Total Expenses", value: String(data.total ?? 0) },
    ],
  },
  "collection-by-employee": {
    title: "Collection by Employee Report",
    endpoint: "/api/reports/collection-by-employee",
    supportsDateRange: true,
    columns: [
      { key: "receivedDate", label: "DATE", format: formatDate },
      { key: "invoiceNo", label: "INVOICE NO" },
      { key: "customerName", label: "CUSTOMER" },
      { key: "paymentMode", label: "MODE" },
      { key: "receivedBy", label: "RECEIVED BY" },
      { key: "cashAmount", label: "CASH", align: "right" },
      { key: "othersAmount", label: "OTHERS", align: "right" },
    ],
    summaryCards: (data) => {
      const totals = (data.totals || {}) as { cash?: number; others?: number };
      return [
        { label: "Cash Collection", value: String(totals.cash ?? 0) },
        { label: "Other Modes", value: String(totals.others ?? 0) },
        { label: "Transactions", value: String(data.count ?? 0) },
      ];
    },
  },
  "referred-by": {
    title: "Referred By Report",
    endpoint: "/api/reports/referred-by",
    supportsDateRange: true,
    columns: [
      { key: "name", label: "REFERRED BY" },
      { key: "quotations", label: "QUOTATIONS", align: "right" },
      { key: "converted", label: "CONVERTED", align: "right" },
      { key: "value", label: "TOTAL VALUE", align: "right" },
    ],
  },
};

export default function DynamicReportPage() {
  const { slug } = useParams<{ slug: string }>();
  const normalizedSlug =
    slug === "item-status-report"
      ? "item-status"
      : slug === "referred-by-report"
        ? "referred-by"
        : slug;
  const config = REPORT_CONFIGS[normalizedSlug];

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  const [rawData, setRawData] = useState<Record<string, unknown>>({});
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    if (!config) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (config.supportsDateRange) {
        if (dateFrom) params.set("from", dateFrom);
        if (dateTo) params.set("to", dateTo);
      }
      if (normalizedSlug === "item-stock" && lowOnly) {
        params.set("lowOnly", "true");
      }

      const qs = params.toString();
      const url = qs ? `${config.endpoint}?${qs}` : config.endpoint;

      const res = await fetch(url, { headers: getClientAuthHeaders() });
      const json = (await res.json()) as Record<string, unknown> & {
        rows?: Record<string, unknown>[];
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        throw new Error(json.error || json.message || "Failed to load report");
      }

      setRawData(json);
      setRows(Array.isArray(json.rows) ? json.rows : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [config, dateFrom, dateTo, lowOnly, normalizedSlug]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  if (!config) {
    return (
      <div className="bg-white px-5 py-6 sm:px-8">
        <h1 className="text-xl font-bold text-slate-900">Report Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">
          Unknown report: <code>{slug}</code>
        </p>
      </div>
    );
  }

  const summaries = config.summaryCards ? config.summaryCards(rawData) : [];

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
            {config.title}
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Connected to{" "}
            <code className="font-semibold text-[#6d3bd6]">
              GET {config.endpoint}
            </code>
          </p>
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchReport();
        }}
        className="mb-5 flex flex-wrap items-center gap-3"
      >
        {config.supportsDateRange && (
          <>
            <input
              type={dateFrom ? "date" : "text"}
              value={dateFrom}
              onFocus={(e) => (e.target.type = "date")}
              onBlur={(e) => {
                if (!e.target.value) e.target.type = "text";
              }}
              onChange={(e) => setDateFrom(e.target.value)}
              placeholder="DATE FROM"
              className="h-9 w-40 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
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
              className="h-9 w-40 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
            />
          </>
        )}

        {normalizedSlug === "item-stock" && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(e) => setLowOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#6d3bd6] focus:ring-[#6d3bd6]"
            />
            Low Stock Only
          </label>
        )}

        <button
          type="submit"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-5 text-[12px] font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Apply / Refresh
        </button>
      </form>

      {/* Summary Cards */}
      {summaries.length > 0 && (
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {summaries.map((card) => (
            <div
              key={card.label}
              className="rounded border border-slate-200 bg-slate-50/70 px-4 py-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {card.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Report Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              {config.columns.map((col) => (
                <th
                  key={col.key}
                  className={`border-r border-slate-200 px-3 py-3 last:border-r-0 ${
                    col.align === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-700">
            {loading ? (
              <tr>
                <td
                  colSpan={config.columns.length}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading report from {config.endpoint}...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={config.columns.length}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No records found.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  {config.columns.map((col) => {
                    const val = row[col.key];
                    return (
                      <td
                        key={col.key}
                        className={`border-r border-slate-200 px-3 py-3 last:border-r-0 ${
                          col.align === "right" ? "text-right font-medium" : ""
                        }`}
                      >
                        {col.format
                          ? col.format(val, row)
                          : val === undefined || val === null || val === ""
                            ? "-"
                            : String(val)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
