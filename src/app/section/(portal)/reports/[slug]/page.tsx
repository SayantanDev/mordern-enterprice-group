"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ColumnDef {
  key: string;
  label: string;
  align?: "left" | "right";
  format?: (
    val: unknown,
    row: Record<string, unknown>,
    ctx?: { fromDate: string; toDate: string }
  ) => React.ReactNode;
}

interface UserOption {
  _id: number;
  fullName: string;
}

const PAYMENT_MODE_OPTIONS = [
  "CASH",
  "UPI",
  "CHEQUE",
  "NET BANKING",
  "Credit Note",
  "CARD",
  "OTHER",
];

function formatDateDMY(val: unknown): string {
  if (!val) return "-";
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

interface ReportConfig {
  title: string;
  endpoint: string;
  supportsDateRange: boolean;
  supportsUserFilter?: boolean;
  supportsModeFilter?: boolean;
  supportsStatusFilter?: boolean;
  supportsItemFilter?: boolean;
  supportsRefByFilter?: boolean;
  columns: ColumnDef[];
}

const ITEM_STATUS_FILTER_OPTIONS = [
  { value: "P", label: "PENDING" },
  { value: "F", label: "IN FACTORY" },
  { value: "RD", label: "READY TO DELIVER" },
  { value: "D", label: "DELIVERED" },
  { value: "N", label: "NOT IN STOCK" },
  { value: "DS", label: "DELIVERY FROM SHOP" },
  { value: "DI", label: "DELIVERY FROM INDUSTRIAL" },
];

function getItemStatusRowClass(status: unknown): string {
  switch (String(status || "")) {
    case "P":
      return "bg-[#ffff00] text-slate-900";
    case "F":
      return "bg-[#f43ff4] text-slate-900";
    case "RD":
      return "bg-[#4f46e5] text-white";
    case "D":
      return "bg-emerald-100 text-emerald-900";
    case "N":
      return "bg-red-100 text-red-900";
    case "DS":
      return "bg-cyan-100 text-cyan-900";
    case "DI":
      return "bg-amber-100 text-amber-900";
    default:
      return "hover:bg-slate-50/70";
  }
}

const REPORT_CONFIGS: Record<string, ReportConfig> = {
  "profit-loss": {
    title: "Profit & Loss Report",
    endpoint: "/api/reports/profit-loss",
    supportsDateRange: true,
    columns: [
      {
        key: "particular",
        label: "PARTICULAR",
        format: (v) => String(v || "").toUpperCase(),
      },
      {
        key: "profit",
        label: "PROFIT",
        format: (v, row) => {
          const p = String(row.particular || "");
          if (p === "Sales Return" || p === "Purchase" || p === "Expense") return "";
          return String(v ?? 0);
        },
      },
      {
        key: "loss",
        label: "LOSS",
        format: (v, row) => {
          const p = String(row.particular || "");
          if (p === "Sale" || p === "Purchase Return") return "";
          return String(v ?? 0);
        },
      },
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
            <span className="bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
              LOW
            </span>
          ) : (
            <span className="bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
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
    supportsStatusFilter: true,
    columns: [
      { key: "invoiceNo", label: "INVOICE NO" },
      { key: "itemName", label: "ITEM NAME" },
      { key: "description", label: "DESCRIPTION" },
      { key: "cuttingSize", label: "CUTTING SIZE / IMEI NO" },
      { key: "quantity", label: "QUANTITY" },
      {
        key: "customer",
        label: "CUSTOMER",
        format: (v, row) => {
          const name = String(v || "-");
          const customerId = row.customerId;
          if (!customerId && !v) return "-";
          const params = new URLSearchParams();
          if (customerId) params.set("customerId", String(customerId));
          if (v) params.set("customerName", String(v));
          return (
            <Link
              href={`/section/sales/customers/ledger?${params.toString()}`}
              className="font-medium underline-offset-2 hover:underline"
            >
              {name}
            </Link>
          );
        },
      },
      { key: "statusLabel", label: "STATUS" },
    ],
  },
  "itemwise-sales": {
    title: "Item wise Sales Report",
    endpoint: "/api/reports/itemwise-sales",
    supportsDateRange: true,
    supportsItemFilter: true,
    columns: [
      {
        key: "itemName",
        label: "ITEM NAME",
        format: (v, row, ctx) => {
          const name = String(v || "-");
          const params = new URLSearchParams();
          if (row.item) params.set("item", String(row.item));
          if (v) params.set("itemName", String(v));
          if (ctx?.fromDate) params.set("from", ctx.fromDate);
          if (ctx?.toDate) params.set("to", ctx.toDate);
          return (
            <Link
              href={`/section/reports/itemwise-sales/invoices?${params.toString()}`}
              className="font-medium text-blue-600 underline-offset-2 hover:underline"
            >
              {name}
            </Link>
          );
        },
      },
      { key: "count", label: "COUNT" },
    ],
  },
  expense: {
    title: "Expense Report",
    endpoint: "/api/reports/expense",
    supportsDateRange: true,
    supportsUserFilter: true,
    columns: [
      { key: "date", label: "DATE", format: formatDateDMY },
      { key: "category", label: "CATEGORY" },
      { key: "amount", label: "EXPENSE AMOUNT" },
      { key: "payeeName", label: "PAYEE NAME" },
    ],
  },
  "collection-by-employee": {
    title: "Collection By Employee",
    endpoint: "/api/reports/collection-by-employee",
    supportsDateRange: true,
    supportsUserFilter: true,
    supportsModeFilter: true,
    columns: [
      { key: "invoiceNo", label: "INVOICE NO" },
      { key: "receivedDate", label: "RECEIVED DATE", format: formatDateDMY },
      { key: "paymentMode", label: "PAYMENT MODE" },
      { key: "txnNo", label: "TXN NO." },
      { key: "customerName", label: "CUSTOMER NAME" },
      { key: "cashAmount", label: "CASH AMOUNT" },
      { key: "othersAmount", label: "OTHERS AMOUNT" },
      { key: "receivedBy", label: "RECEIVED BY" },
    ],
  },
  "referred-by": {
    title: "Referred By Quotation Report",
    endpoint: "/api/reports/referred-by",
    supportsDateRange: true,
    supportsRefByFilter: true,
    columns: [
      {
        key: "name",
        label: "REFERRED BY",
        format: (v, row, ctx) => {
          const name = String(v || "-");
          const params = new URLSearchParams();
          if (row.referredBy) params.set("refBy", String(row.referredBy));
          if (v) params.set("refByName", String(v));
          if (ctx?.fromDate) params.set("from", ctx.fromDate);
          if (ctx?.toDate) params.set("to", ctx.toDate);
          return (
            <Link
              href={`/section/reports/referred-by/quotations?${params.toString()}`}
              className="font-medium text-blue-600 underline-offset-2 hover:underline"
            >
              {name}
            </Link>
          );
        },
      },
      { key: "quotations", label: "NO. OF QUOTATIONS" },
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
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;
  const [total, setTotal] = useState(0);

  // User & Mode multi-select filters
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<UserOption[]>([]);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userPickerRef = useRef<HTMLDivElement>(null);

  const [selectedModes, setSelectedModes] = useState<string[]>([]);
  const [modeDropdownOpen, setModeDropdownOpen] = useState(false);
  const modePickerRef = useRef<HTMLDivElement>(null);

  const [itemOptions, setItemOptions] = useState<{ _id: number; name: string }[]>([]);
  const [selectedItems, setSelectedItems] = useState<{ _id: number; name: string }[]>([]);
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const itemPickerRef = useRef<HTMLDivElement>(null);

  const [refByOptions, setRefByOptions] = useState<{ _id: number; name: string }[]>([]);
  const [selectedRefBys, setSelectedRefBys] = useState<{ _id: number; name: string }[]>([]);
  const [refByDropdownOpen, setRefByDropdownOpen] = useState(false);
  const refByPickerRef = useRef<HTMLDivElement>(null);

  const [rawData, setRawData] = useState<Record<string, unknown>>({});
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setDateFrom(todayStr);
    setDateTo(todayStr);
  }, []);

  useEffect(() => {
    if (!config?.supportsUserFilter) return;
    fetch("/api/users?limit=all&fields=fullName,username", {
      headers: getClientAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        const list = Array.isArray(json.data)
          ? json.data.map((u: { _id: number; fullName?: string; username?: string }) => ({
              _id: Number(u._id),
              fullName: String(u.fullName || u.username || "USER").toUpperCase(),
            }))
          : [];
        setUserOptions(list);
      })
      .catch(() => {});
  }, [config?.supportsUserFilter]);

  useEffect(() => {
    if (!config?.supportsItemFilter) return;
    fetch("/api/items?limit=all&fields=name", { headers: getClientAuthHeaders() })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        const list = Array.isArray(json.data)
          ? json.data.map((i: { _id: number; name?: string }) => ({
              _id: Number(i._id),
              name: String(i.name || "-").toUpperCase(),
            }))
          : [];
        setItemOptions(list);
      })
      .catch(() => {});
  }, [config?.supportsItemFilter]);

  useEffect(() => {
    if (!config?.supportsRefByFilter) return;
    fetch("/api/referred-by?limit=all&fields=name", { headers: getClientAuthHeaders() })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        const list = Array.isArray(json.data)
          ? json.data.map((r: { _id: number; name?: string }) => ({
              _id: Number(r._id),
              name: String(r.name || "-").toUpperCase(),
            }))
          : [];
        setRefByOptions(list);
      })
      .catch(() => {});
  }, [config?.supportsRefByFilter]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (userPickerRef.current && !userPickerRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (modePickerRef.current && !modePickerRef.current.contains(e.target as Node)) {
        setModeDropdownOpen(false);
      }
      if (itemPickerRef.current && !itemPickerRef.current.contains(e.target as Node)) {
        setItemDropdownOpen(false);
      }
      if (refByPickerRef.current && !refByPickerRef.current.contains(e.target as Node)) {
        setRefByDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const fetchReport = useCallback(async () => {
    if (!config) return;
    if (config.supportsDateRange && (!dateFrom || !dateTo)) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (config.supportsDateRange) {
        if (dateFrom) params.set("from", dateFrom);
        if (dateTo) params.set("to", dateTo);
      }
      if (config.supportsUserFilter && selectedUsers.length > 0) {
        params.set("users", selectedUsers.map((u) => u._id).join(","));
      }
      if (config.supportsModeFilter && selectedModes.length > 0) {
        params.set("modes", selectedModes.join(","));
      }
      if (config.supportsStatusFilter && statusFilter) {
        params.set("status", statusFilter);
      }
      if (config.supportsItemFilter && selectedItems.length > 0) {
        params.set("items", selectedItems.map((i) => i._id).join(","));
      }
      if (config.supportsRefByFilter && selectedRefBys.length > 0) {
        params.set("refBy", selectedRefBys.map((r) => r._id).join(","));
      }
      if (
        normalizedSlug === "item-status" ||
        normalizedSlug === "itemwise-sales" ||
        normalizedSlug === "collection-by-employee"
      ) {
        params.set("page", String(page));
        params.set("limit", String(limit));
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
      const nextRows = Array.isArray(json.rows) ? json.rows : [];
      setRows(nextRows);
      setTotal(Number(json.total ?? nextRows.length));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [config, dateFrom, dateTo, limit, lowOnly, normalizedSlug, page, selectedItems, selectedModes, selectedRefBys, selectedUsers, statusFilter]);

  function handleExportCsv() {
    if (!config || rows.length === 0) return;
    const headers = config.columns.map((c) => c.label);
    const csvLines = [
      headers.join(","),
      ...rows.map((r) =>
        config.columns
          .map((c) => `"${String(r[c.key] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${normalizedSlug}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  useLiveRefresh(
    [
      "sales_invoices",
      "sales_payments",
      "sales_returns",
      "sales_quotations",
      "purchase_invoices",
      "purchase_payments",
      "purchase_returns",
      "expenses",
      "items",
    ],
    fetchReport
  );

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

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        {config.title}
      </h1>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            (normalizedSlug === "item-status" ||
              normalizedSlug === "itemwise-sales" ||
              normalizedSlug === "collection-by-employee") &&
            page !== 1
          ) {
            setPage(1);
          } else {
            fetchReport();
          }
        }}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        {/* Multi-select Users Filter */}
        {config.supportsUserFilter && (
          <div ref={userPickerRef} className="relative min-w-[230px]">
            <div
              onClick={() => setUserDropdownOpen((p) => !p)}
              className="flex min-h-[36px] cursor-pointer flex-wrap items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1"
            >
              {selectedUsers.length === 0 ? (
                <span className="text-[11.5px] text-slate-400">SELECT EMPLOYEE</span>
              ) : (
                selectedUsers.map((u) => (
                  <span
                    key={u._id}
                    className="inline-flex items-center gap-1 bg-[#3b82f6] px-2 py-0.5 text-[11px] font-medium text-white"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUsers((prev) =>
                          prev.filter((item) => item._id !== u._id)
                        );
                      }}
                      className="leading-none hover:opacity-80"
                    >
                      ×
                    </button>
                    <span>{u.fullName}</span>
                  </span>
                ))
              )}
            </div>
            {userDropdownOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto border border-slate-200 bg-white py-1 shadow-lg">
                {userOptions.map((u) => {
                  const active = selectedUsers.some((s) => s._id === u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() =>
                        setSelectedUsers((prev) =>
                          active
                            ? prev.filter((item) => item._id !== u._id)
                            : [...prev, u]
                        )
                      }
                      className={`block w-full px-3 py-1.5 text-left text-xs ${
                        active
                          ? "bg-[#3b82f6] font-medium text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {u.fullName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Multi-select Modes Filter */}
        {config.supportsModeFilter && (
          <div ref={modePickerRef} className="relative min-w-[200px]">
            <div
              onClick={() => setModeDropdownOpen((p) => !p)}
              className="flex min-h-[36px] cursor-pointer flex-wrap items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1"
            >
              {selectedModes.length === 0 ? (
                <span className="text-[11.5px] text-slate-400">SELECT MODE</span>
              ) : (
                selectedModes.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 bg-[#3b82f6] px-2 py-0.5 text-[11px] font-medium text-white"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedModes((prev) => prev.filter((x) => x !== m));
                      }}
                      className="leading-none hover:opacity-80"
                    >
                      ×
                    </button>
                    <span>{m}</span>
                  </span>
                ))
              )}
            </div>
            {modeDropdownOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto border border-slate-200 bg-white py-1 shadow-lg">
                {PAYMENT_MODE_OPTIONS.map((m) => {
                  const active = selectedModes.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setSelectedModes((prev) =>
                          active ? prev.filter((x) => x !== m) : [...prev, m]
                        )
                      }
                      className={`block w-full px-3 py-1.5 text-left text-xs ${
                        active
                          ? "bg-[#3b82f6] font-medium text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Multi-select Items Filter */}
        {config.supportsItemFilter && (
          <div ref={itemPickerRef} className="relative min-w-[260px]">
            <div
              onClick={() => setItemDropdownOpen((p) => !p)}
              className="flex min-h-[36px] cursor-pointer flex-wrap items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1"
            >
              {selectedItems.length === 0 ? (
                <span className="text-[11.5px] text-slate-400">Select Item</span>
              ) : (
                selectedItems.map((item) => (
                  <span
                    key={item._id}
                    className="inline-flex items-center gap-1 bg-[#3b82f6] px-2 py-0.5 text-[11px] font-medium text-white"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItems((prev) =>
                          prev.filter((x) => x._id !== item._id)
                        );
                      }}
                      className="leading-none hover:opacity-80"
                    >
                      ×
                    </button>
                    <span>{item.name}</span>
                  </span>
                ))
              )}
            </div>
            {itemDropdownOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto border border-slate-200 bg-white py-1 shadow-lg">
                {itemOptions.map((item) => {
                  const active = selectedItems.some((s) => s._id === item._id);
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() =>
                        setSelectedItems((prev) =>
                          active
                            ? prev.filter((x) => x._id !== item._id)
                            : [...prev, item]
                        )
                      }
                      className={`block w-full px-3 py-1.5 text-left text-xs ${
                        active
                          ? "bg-[#3b82f6] font-medium text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Multi-select Referred By Filter */}
        {config.supportsRefByFilter && (
          <div ref={refByPickerRef} className="relative min-w-[260px]">
            <div
              onClick={() => setRefByDropdownOpen((p) => !p)}
              className="flex min-h-[36px] cursor-pointer flex-wrap items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1"
            >
              {selectedRefBys.length === 0 ? (
                <span className="text-[11.5px] text-slate-400">SELECT REFERRED BY</span>
              ) : (
                selectedRefBys.map((refItem) => (
                  <span
                    key={refItem._id}
                    className="inline-flex items-center gap-1 bg-[#3b82f6] px-2 py-0.5 text-[11px] font-medium text-white"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRefBys((prev) =>
                          prev.filter((x) => x._id !== refItem._id)
                        );
                      }}
                      className="leading-none hover:opacity-80"
                    >
                      ×
                    </button>
                    <span>{refItem.name}</span>
                  </span>
                ))
              )}
            </div>
            {refByDropdownOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto border border-slate-200 bg-white py-1 shadow-lg">
                {refByOptions.map((refItem) => {
                  const active = selectedRefBys.some((s) => s._id === refItem._id);
                  return (
                    <button
                      key={refItem._id}
                      type="button"
                      onClick={() =>
                        setSelectedRefBys((prev) =>
                          active
                            ? prev.filter((x) => x._id !== refItem._id)
                            : [...prev, refItem]
                        )
                      }
                      className={`block w-full px-3 py-1.5 text-left text-xs ${
                        active
                          ? "bg-[#3b82f6] font-medium text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {refItem.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Status Filter (for Item Status Report) */}
        {config.supportsStatusFilter && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 min-w-[210px] rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-700 focus:border-[#2563eb] focus:outline-none"
          >
            <option value="">SELECT STATUS</option>
            {ITEM_STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {config.supportsDateRange && (
          <>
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
          </>
        )}

        {normalizedSlug === "item-stock" && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(e) => setLowOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#2563eb]"
            />
            Low Stock Only
          </label>
        )}

                {/* Search — keep it so the report can be generated */}
        {/* <button type="submit" className="btn-search">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button> */}

        {/* Clear — resets EVERY filter on this report */}
        <button
          type="button"
          onClick={() => {
            setSelectedUsers([]);
            setSelectedModes([]);
            setSelectedItems([]);
            setSelectedRefBys([]);
            setStatusFilter("");
            setDateFrom("");
            setDateTo("");
            setLowOnly(false);
            if (page !== 1) setPage(1);
            else fetchReport();
          }}
          className="btn-search"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
          Clear
        </button>

        {(config.supportsStatusFilter || normalizedSlug === "itemwise-sales") && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-[#eab308] px-4 text-[12px] font-semibold text-slate-900 transition-colors hover:bg-yellow-500"
          >
            Excel
          </button>
        )}
      </form>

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
            ) : rows.length === 0 && normalizedSlug !== "expense" ? (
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
                <tr
                  key={idx}
                  className={
                    normalizedSlug === "item-status"
                      ? getItemStatusRowClass(row.status)
                      : "hover:bg-slate-50/70"
                  }
                >
                  {config.columns.map((col) => {
                    const val = row[col.key];
                    const isCreditCustomerCell =
                      normalizedSlug === "item-status" &&
                      col.key === "customer" &&
                      row.customerType === "CREDIT";
                    return (
                      <td
                        key={col.key}
                        className={`border-r border-slate-200 px-3 py-3 last:border-r-0 ${
                          col.align === "right" ? "text-right font-medium" : ""
                        } ${isCreditCustomerCell ? "bg-[#dc2626] font-medium text-white" : ""}`}
                      >
                        {col.format
                          ? col.format(val, row, { fromDate: dateFrom, toDate: dateTo })
                          : val === undefined || val === null || val === ""
                            ? ""
                            : String(val)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}

            {/* Profit & Loss TOTAL PROFIT row */}
            {normalizedSlug === "profit-loss" && !loading && (
              <tr className="font-bold text-slate-900">
                <td className="border-r border-slate-200 px-3 py-3 uppercase">
                  TOTAL PROFIT
                </td>
                <td className="border-r border-slate-200 px-3 py-3">
                  {String(rawData.totalProfit ?? 0)}
                </td>
                <td className="px-3 py-3" />
              </tr>
            )}

            {/* Expense Report TOTAL row */}
            {normalizedSlug === "expense" && !loading && (
              <tr>
                <td
                  colSpan={config.columns.length}
                  className="py-3 text-center text-base font-medium text-slate-800"
                >
                  TOTAL : {String(rawData.total ?? 0)}
                </td>
              </tr>
            )}

            {/* Collection By Employee COLLECTION & TOTAL rows */}
            {normalizedSlug === "collection-by-employee" && !loading && (() => {
              const totals = (rawData.totals as { cash?: number; others?: number } | undefined) || {};
              const cashTotal = Number(totals.cash ?? 0);
              const othersTotal = Number(totals.others ?? 0);
              const grandTotal = Math.round((cashTotal + othersTotal) * 100) / 100;
              return (
                <>
                  <tr className="bg-white text-[12px] text-slate-800">
                    <td
                      colSpan={5}
                      className="border-r border-slate-200 px-3 py-2.5 text-right uppercase text-slate-700"
                    >
                      COLLECTION
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 font-bold">
                      {cashTotal}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 font-bold">
                      {othersTotal}
                    </td>
                    <td className="px-3 py-2.5" />
                  </tr>
                  <tr className="bg-white">
                    <td
                      colSpan={config.columns.length}
                      className="py-3.5 text-center text-[18px] font-medium tracking-wide text-slate-800"
                    >
                      TOTAL : {grandTotal}
                    </td>
                  </tr>
                </>
              );
            })()}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar (20 per page from DB) */}
      {(normalizedSlug === "item-status" ||
        normalizedSlug === "itemwise-sales" ||
        normalizedSlug === "collection-by-employee") && (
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
              className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            {Array.from({ length: Math.max(1, Math.ceil(total / limit)) }, (_, i) => i + 1)
              .filter(
                (p, _i, arr) =>
                  p === 1 || p === arr.length || Math.abs(p - page) <= 1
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
              onClick={() =>
                setPage((p) => Math.min(Math.max(1, Math.ceil(total / limit)), p + 1))
              }
              disabled={page >= Math.max(1, Math.ceil(total / limit)) || loading}
              className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
