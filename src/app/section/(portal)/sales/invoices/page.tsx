"use client";

import React, { useState } from "react";
import {
  DEMO_SALES_INVOICES,
  type SalesInvoiceRow,
} from "@/data/salesDemo";

export default function SalesInvoicesPage() {
  const [searchField, setSearchField] = useState<"invoiceNo" | "customer" | "staff">("invoiceNo");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");

  const [invoices, setInvoices] = useState<SalesInvoiceRow[]>(DEMO_SALES_INVOICES);
  const [openPrintId, setOpenPrintId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setAppliedQuery(searchQuery.trim().toLowerCase());
  }

  function handleToggleStatus(id: string) {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id ? { ...inv, statusDelivered: !inv.statusDelivered } : inv
      )
    );
    showToast("Invoice delivery status updated (demo)");
  }

  function handlePayNow(id: string) {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id ? { ...inv, due: 0, invoiceStatus: "PAID" } : inv
      )
    );
    showToast("Payment recorded — invoice marked PAID (demo)");
  }

  const filteredInvoices = invoices.filter((inv) => {
    if (!appliedQuery) return true;
    if (searchField === "invoiceNo") {
      return inv.invoiceNo.toLowerCase().includes(appliedQuery);
    }
    if (searchField === "customer") {
      return (
        inv.customerName.toLowerCase().includes(appliedQuery) ||
        (inv.customerPhone || "").toLowerCase().includes(appliedQuery)
      );
    }
    return (
      inv.staffPrimary.toLowerCase().includes(appliedQuery) ||
      (inv.staffSecondary || "").toLowerCase().includes(appliedQuery)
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
            {filteredInvoices.map((inv) => {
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
                      onClick={() => showToast(`Edit ${inv.invoiceNo} (demo)`)}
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
                        onClick={() => handlePayNow(inv.id)}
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
                            showToast(`Printing ${inv.invoiceNo} (demo)`);
                          }}
                          className="block w-full px-3 py-1.5 text-left text-[11.5px] text-slate-700 hover:bg-slate-50"
                        >
                          Print Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenPrintId(null);
                            showToast(`Printing Chalan for ${inv.invoiceNo} (demo)`);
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
            })}

            {filteredInvoices.length === 0 && (
              <tr>
                <td
                  colSpan={11}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No sales invoices match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
