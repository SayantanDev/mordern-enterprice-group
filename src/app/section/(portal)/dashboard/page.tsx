"use client";

import React, { useEffect, useState } from "react";
import DonutChart from "@/components/DonutChart";
import {
  DEMO_DASHBOARD_DATA,
  type DashboardDemoData,
} from "@/data/dashboardDemo";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardDemoData>(DEMO_DASHBOARD_DATA);
  // Default index 1 => "December, 2026"
  const [monthIndex, setMonthIndex] = useState(1);

  useEffect(() => {
    // TODO: Replace demo data with backend API call when ready:
    // const token = localStorage.getItem("meg_demo_token");
    // fetch("/api/reports/dashboard", {
    //   headers: { Authorization: `Bearer ${token}` },
    // })
    //   .then((res) => res.json())
    //   .then((apiData) => setData(apiData));
    setData(DEMO_DASHBOARD_DATA);
  }, []);

  const currentMonth = data.saleVolumeMonths[monthIndex] ?? data.saleVolumeMonths[0];

  const profitLossSegments = data.profitAndLoss.rows
    .filter((row) => row.amount > 0)
    .map((row) => ({
      label: row.label,
      value: row.amount,
      color: row.color,
    }));

  const saleVolumeSegments = [
    { label: "Sale", value: currentMonth.salePercent, color: "#6d3bd6" },
    { label: "Due", value: currentMonth.duePercent, color: "#0088fe" },
  ];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Row: Profit & Loss (6 cols) + Top Sale Products (3 cols) + Low Stock Items (3 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Profit & Loss - This Month */}
        <section className="rounded-md border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-6">
          <h2 className="mb-6 text-[14px] font-bold text-slate-900">
            {data.profitAndLoss.title}
          </h2>

          <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex shrink-0 items-center justify-center sm:pl-4">
              <DonutChart segments={profitLossSegments} size={184} strokeWidth={46} />
            </div>

            <div className="w-full max-w-[270px] flex-1 space-y-4">
              {data.profitAndLoss.rows.map((row) => (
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
                {data.topSaleProducts.map((item) => (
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
                ))}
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
                {data.lowStockItems.map((item) => (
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
                ))}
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
              Sale Volume - {currentMonth.monthLabel}
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonthIndex((prev) => Math.max(0, prev - 1))}
                disabled={monthIndex === 0}
                aria-label="Previous month"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() =>
                  setMonthIndex((prev) =>
                    Math.min(data.saleVolumeMonths.length - 1, prev + 1)
                  )
                }
                disabled={monthIndex === data.saleVolumeMonths.length - 1}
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
                    {currentMonth.sale.toFixed(2)}{" "}
                    <span className="font-normal text-slate-500">
                      ({currentMonth.salePercent}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200/80">
                  <div
                    className="h-full rounded-sm bg-[#6d3bd6] transition-all duration-500"
                    style={{ width: `${currentMonth.salePercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-slate-500">Due</span>
                  <span className="font-semibold text-slate-800">
                    {currentMonth.due.toFixed(2)}{" "}
                    <span className="font-normal text-slate-500">
                      ({currentMonth.duePercent}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200/80">
                  <div
                    className="h-full rounded-sm bg-[#0088fe] transition-all duration-500"
                    style={{ width: `${currentMonth.duePercent}%` }}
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
