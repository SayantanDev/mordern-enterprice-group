"use client";

import React, { useCallback, useEffect, useState } from "react";
import DonutChart from "@/components/DonutChart";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ProfitLossApiRow {
  particular: string;
  profit: number;
  loss: number;
}

interface DashboardApiResponse {
  sales?: { amount: number; count: number };
  collection?: { amount: number; count: number };
  expenses?: { amount: number; count: number };
  purchases?: { amount: number; count: number };
  outstanding?: { amount: number; invoices: number };
  topItems?: { itemName: string; count: number }[];
  lowStock?: { item: number; itemName: string; stock: number }[];
}

interface ProfitLossApiResponse {
  rows?: ProfitLossApiRow[];
  totalProfit?: number;
}

function getMonthRange(offsetFromCurrent: number) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + offsetFromCurrent, 1);
  const year = target.getFullYear();
  const month = target.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();

  const mm = String(month + 1).padStart(2, "0");
  const from = `${year}-${mm}-01`;
  const to = `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;
  const label = target.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return { from, to, label };
}

const PL_COLORS: Record<string, string> = {
  Sale: "#6d3bd6",
  "Sales Return": "#ef4444",
  Purchase: "#0088fe",
  "Purchase Return": "#10b981",
  Expense: "#f59e0b",
};

export default function DashboardPage() {
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthLabel, setMonthLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [plRows, setPlRows] = useState<
    { key: string; label: string; amount: number; percentage: number; color: string }[]
  >([
    { key: "Sale", label: "Sale", amount: 0, percentage: 0, color: PL_COLORS.Sale },
    { key: "Sales Return", label: "Sales Return", amount: 0, percentage: 0, color: PL_COLORS["Sales Return"] },
    { key: "Purchase", label: "Purchase", amount: 0, percentage: 0, color: PL_COLORS.Purchase },
    { key: "Purchase Return", label: "Purchase Return", amount: 0, percentage: 0, color: PL_COLORS["Purchase Return"] },
    { key: "Expense", label: "Expense", amount: 0, percentage: 0, color: PL_COLORS.Expense },
  ]);
  const [topProducts, setTopProducts] = useState<{ id: string; name: string; sale: number }[]>([]);
  const [lowStockItems, setLowStockItems] = useState<{ id: string; name: string; stock: number }[]>([]);
  const [saleVolume, setSaleVolume] = useState({
    sale: 0,
    salePercent: 0,
    due: 0,
    duePercent: 0,
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const thisMonth = getMonthRange(0);
      const selectedMonth = getMonthRange(monthOffset);
      setMonthLabel(selectedMonth.label);
      const headers = getClientAuthHeaders();

      const [dashRes, plRes, volRes] = await Promise.all([
        fetch(`/api/reports/dashboard?from=${thisMonth.from}&to=${thisMonth.to}`, { headers }),
        fetch(`/api/reports/profit-loss?from=${thisMonth.from}&to=${thisMonth.to}`, { headers }),
        monthOffset === 0
          ? Promise.resolve(null)
          : fetch(`/api/reports/dashboard?from=${selectedMonth.from}&to=${selectedMonth.to}`, { headers }),
      ]);

      const dashJson = (await dashRes.json()) as DashboardApiResponse & { error?: string };
      if (!dashRes.ok) throw new Error(dashJson.error || "Failed to load dashboard");

      const plJson = (await plRes.json()) as ProfitLossApiResponse & { error?: string };
      if (!plRes.ok) throw new Error(plJson.error || "Failed to load profit & loss");

      const volJson = volRes
        ? ((await volRes.json()) as DashboardApiResponse)
        : dashJson;

      // Map Profit & Loss rows with percentages
      const rawPl = plJson.rows || [];
      const plAmounts = rawPl.map((r) => ({
        label: r.particular,
        amount: Number(r.profit || r.loss || 0),
      }));
      const plTotal = plAmounts.reduce((sum, r) => sum + r.amount, 0);
      setPlRows(
        plAmounts.map((r) => ({
          key: r.label,
          label: r.label,
          amount: r.amount,
          percentage: plTotal > 0 ? Math.round((r.amount / plTotal) * 100) : 0,
          color: PL_COLORS[r.label] || "#6d3bd6",
        }))
      );

      // Map Top Sale Products
      setTopProducts(
        (dashJson.topItems || []).map((item, idx) => ({
          id: `${idx}-${item.itemName}`,
          name: item.itemName || "-",
          sale: Number(item.count || 0),
        }))
      );

      // Map Low Stock Items
      setLowStockItems(
        (dashJson.lowStock || []).map((item) => ({
          id: String(item.item),
          name: item.itemName || "-",
          stock: Number(item.stock || 0),
        }))
      );

      // Map Sale Volume for selected month
      const saleAmt = Number(volJson.sales?.amount || 0);
      const dueAmt = Number(volJson.outstanding?.amount || 0);
      const volTotal = saleAmt + dueAmt;
      const salePct = volTotal > 0 ? Math.round((saleAmt / volTotal) * 100) : 0;
      const duePct = volTotal > 0 ? 100 - salePct : 0;
      setSaleVolume({
        sale: saleAmt,
        salePercent: salePct,
        due: dueAmt,
        duePercent: duePct,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [monthOffset]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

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
      "customers",
    ],
    loadDashboard
  );

  const profitLossSegments = plRows
    .filter((row) => row.amount > 0)
    .map((row) => ({
      label: row.label,
      value: row.amount,
      color: row.color,
    }));

  const saleVolumeSegments = [
    { label: "Sale", value: saleVolume.salePercent, color: "#6d3bd6" },
    { label: "Due", value: saleVolume.duePercent, color: "#0088fe" },
  ];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Top Row: Profit & Loss (6 cols) + Top Sale Products (3 cols) + Low Stock Items (3 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Profit & Loss - This Month */}
        <section className="rounded-md border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-slate-900">
              Profit &amp; Loss - This Month
            </h2>
            {loading && (
              <span className="text-[11px] text-slate-400">Loading...</span>
            )}
          </div>

          <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex shrink-0 items-center justify-center sm:pl-4">
              <DonutChart segments={profitLossSegments} size={184} strokeWidth={46} />
            </div>

            <div className="w-full max-w-[270px] flex-1 space-y-4">
              {plRows.map((row) => (
                <div key={row.key}>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-slate-500">{row.label}</span>
                    <span className="font-semibold text-slate-800">
                      {row.amount}{" "}
                      <span className="font-normal text-slate-500">
                        ({row.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200/80">
                    <div
                      className="h-full rounded-sm transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, row.percentage))}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Top Sale Products */}
        <section className="rounded-md border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-3">
          <h2 className="mb-5 text-[14px] font-bold text-slate-900">
            Top Sale Products
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-2.5 pl-2 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    ITEMS
                  </th>
                  <th className="pr-2 pb-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    SALE
                  </th>
                </tr>
              </thead>
              <tbody className="text-[12px] text-slate-700">
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-xs text-slate-400">
                      {loading ? "Loading..." : "No sales data"}
                    </td>
                  </tr>
                ) : (
                  topProducts.map((item) => (
                    <tr
                      key={item.id}
                      className="odd:bg-slate-50/90 even:bg-white"
                    >
                      <td className="py-2.5 pr-3 pl-2 font-medium text-slate-700">
                        {item.name}
                      </td>
                      <td className="py-2.5 pr-2 text-right font-medium text-slate-800">
                        {item.sale}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Low Stock Items */}
        <section className="rounded-md border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-3">
          <h2 className="mb-5 text-[14px] font-bold text-slate-900">
            Low Stock Items
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-2.5 pl-2 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    ITEMS
                  </th>
                  <th className="pr-2 pb-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    STOCK
                  </th>
                </tr>
              </thead>
              <tbody className="text-[12px] text-slate-700">
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-xs text-slate-400">
                      {loading ? "Loading..." : "No low stock items"}
                    </td>
                  </tr>
                ) : (
                  lowStockItems.map((item) => (
                    <tr
                      key={item.id}
                      className="odd:bg-slate-50/90 even:bg-white"
                    >
                      <td className="py-2.5 pr-3 pl-2 font-medium text-slate-700">
                        {item.name}
                      </td>
                      <td className="py-2.5 pr-2 text-right font-medium text-slate-800">
                        {item.stock}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Bottom Row: Sale Volume (6 cols) */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-md border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-slate-900">
              Sale Volume{monthLabel ? ` - ${monthLabel}` : ""}
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonthOffset((prev) => prev - 1)}
                aria-label="Previous month"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setMonthOffset((prev) => Math.min(0, prev + 1))}
                disabled={monthOffset >= 0}
                aria-label="Next month"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex shrink-0 items-center justify-center sm:pl-4">
              <DonutChart segments={saleVolumeSegments} size={184} strokeWidth={46} />
            </div>

            <div className="w-full max-w-[270px] flex-1 space-y-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-slate-500">Sale</span>
                  <span className="font-semibold text-slate-800">
                    {saleVolume.sale.toFixed(2)}{" "}
                    <span className="font-normal text-slate-500">
                      ({saleVolume.salePercent}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200/80">
                  <div
                    className="h-full rounded-sm bg-[#6d3bd6] transition-all duration-500"
                    style={{ width: `${saleVolume.salePercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-slate-500">Due</span>
                  <span className="font-semibold text-slate-800">
                    {saleVolume.due.toFixed(2)}{" "}
                    <span className="font-normal text-slate-500">
                      ({saleVolume.duePercent}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200/80">
                  <div
                    className="h-full rounded-sm bg-[#0088fe] transition-all duration-500"
                    style={{ width: `${saleVolume.duePercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
