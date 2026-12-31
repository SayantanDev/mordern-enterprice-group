"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import SearchableSelect from "@/components/SearchableSelect";
import PremiumDatePicker from "@/components/PremiumDatePicker";

interface CustomerOption {
  _id: number;
  name: string;
  mobile?: string;
}

interface LedgerRow {
  date: string;
  debit: number;
  credit: number;
  closingBalance: number;
  refType: string;
  ref?: string;
  refId: number;
  mode?: string;
  remarks?: string;
}

interface LedgerResponse {
  customer: {
    _id: number;
    name: string;
    mobile?: string;
    ledgerRemarks?: string;
  };
  openingBalance: number;
  closingBalance: number;
  rows: LedgerRow[];
}

function formatDateTimeDMY(val: string | undefined): string {
  if (!val) return "-";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${dd}-${mm}-${yyyy} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
}

function CustomerLedgerContent() {
  const searchParams = useSearchParams();
  const initialCustomerId = searchParams.get("customerId") || "";
  const initialCustomerName = searchParams.get("customerName") || "";

  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [page, setPage] = useState<number>(1);
  const limit = 20;
  const [loadingCustomers, setLoadingCustomers] = useState<boolean>(true);
  const [loadingLedger, setLoadingLedger] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLedger = useCallback(
    async (custId: string, from: string, to: string) => {
      if (!custId) {
        setLedger(null);
        return;
      }
      setLoadingLedger(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        const qs = params.toString();
        const url = `/api/customers/${custId}/ledger${qs ? `?${qs}` : ""}`;
        const res = await fetch(url, { headers: getClientAuthHeaders() });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || `Failed to load ledger (${res.status})`);
        }
        setLedger(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load customer ledger");
        setLedger(null);
      } finally {
        setLoadingLedger(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function loadCustomers() {
      setLoadingCustomers(true);
      try {
        const res = await fetch("/api/customers?limit=all&fields=name,mobile", {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Failed to load customers");
        }
        const list: CustomerOption[] = Array.isArray(json.data) ? json.data : [];
        if (!active) return;
        setCustomers(list);

        let resolvedId = initialCustomerId;
        if (!resolvedId && initialCustomerName) {
          const matched = list.find(
            (c) => c.name.trim().toLowerCase() === initialCustomerName.trim().toLowerCase()
          );
          if (matched) resolvedId = String(matched._id);
        }

        if (resolvedId) {
          setSelectedCustomerId(resolvedId);
          fetchLedger(resolvedId, "", "");
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load customers");
        }
      } finally {
        if (active) setLoadingCustomers(false);
      }
    }
    loadCustomers();
    return () => {
      active = false;
    };
  }, [initialCustomerId, initialCustomerName, fetchLedger]);

  useEffect(() => {
    if (!selectedCustomerId) return;
    setPage(1);
    fetchLedger(selectedCustomerId, fromDate, toDate);
  }, [selectedCustomerId, fromDate, toDate, fetchLedger]);

  const handlePrint = () => {
    window.print();
  };

  const rows = ledger?.rows || [];
  const totalPages = Math.max(1, Math.ceil(rows.length / limit));
  const pagedRows = rows.slice((page - 1) * limit, page * limit);
  const totalDebit = rows.reduce((sum, r) => sum + (Number(r.debit) || 0), 0);
  const totalCredit = rows.reduce((sum, r) => sum + (Number(r.credit) || 0), 0);
  const closingBalance = ledger ? Number(ledger.closingBalance ?? 0) : 0;

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      <h1 className="mb-5 text-[26px] font-semibold tracking-tight text-slate-900 print:hidden">
        Customer Ledger
      </h1>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedCustomerId) {
            setError("Please select a customer.");
            return;
          }
          setPage(1);
          fetchLedger(selectedCustomerId, fromDate, toDate);
        }}
        className="mb-5 flex flex-wrap items-center gap-4 print:hidden"
      >
        <div className="w-full sm:w-[270px]">
          <SearchableSelect
            value={selectedCustomerId}
            onChange={setSelectedCustomerId}
            disabled={loadingCustomers}
            options={customers.map((c) => ({
              value: String(c._id),
              label: c.name,
              keywords: c.mobile || "",
            }))}
            placeholder={loadingCustomers ? "Loading customers..." : "SELECT CUSTOMER"}
            searchPlaceholder="Search customer..."
            className="border-slate-300"
          />
        </div>

        <div className="w-full sm:w-[210px]">
          <PremiumDatePicker
            value={fromDate}
            onChange={setFromDate}
            placeholder="DATE FROM"
            ariaLabel="Date From"
            headerLabel="Date From"
            rangeStart={fromDate}
            rangeEnd={toDate}
            className="w-full"
          />
        </div>

        <div className="w-full sm:w-[210px]">
          <PremiumDatePicker
            value={toDate}
            onChange={setToDate}
            placeholder="DATE TO"
            ariaLabel="Date To"
            headerLabel="Date To"
            rangeStart={fromDate}
            rangeEnd={toDate}
            className="w-full"
          />
        </div>

        <button
          type="submit"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#1a56db] px-4 text-[12px] font-medium text-white transition-colors hover:bg-blue-700"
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

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#1098ad] px-4 text-[12px] font-medium text-white transition-colors hover:bg-cyan-700"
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
              d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-12 0h12v4H6v-4z"
            />
          </svg>
          Print
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 print:hidden">
          {error}
        </div>
      )}

      {/* Printable Ledger Table */}
      <div id="invoice-print-area">
        <div className="mb-4 hidden print:block">
          <h2 className="text-xl font-bold text-slate-900">Customer Ledger</h2>
          {ledger?.customer && (
            <p className="text-sm font-medium text-slate-700">
              Customer: {ledger.customer.name}
              {fromDate || toDate
                ? ` (${fromDate ? formatDateTimeDMY(fromDate).split(" ")[0] : "..."} to ${
                    toDate ? formatDateTimeDMY(toDate).split(" ")[0] : "..."
                  })`
                : ""}
            </p>
          )}
        </div>

        {ledger?.customer?.ledgerRemarks && (
          <div className="mb-4 rounded border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-950">
            <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide">Remarks</p>
            {ledger.customer.ledgerRemarks.split(" | ").map((r, i) => (
              <p key={i}>{r}</p>
            ))}
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
                <th className="border-r border-slate-200 px-3 py-3">TRANSACTION DATE</th>
                <th className="border-r border-slate-200 px-3 py-3">DEBIT</th>
                <th className="border-r border-slate-200 px-3 py-3">CREDIT</th>
                <th className="border-r border-slate-200 px-3 py-3">CLOSING BALANCE</th>
                <th className="border-r border-slate-200 px-3 py-3">REF TYPE</th>
                <th className="border-r border-slate-200 px-3 py-3">TRANSACTION REF</th>
                <th className="px-3 py-3">REMARKS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[12px] text-slate-700">
              {loadingLedger ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Loading customer ledger...
                  </td>
                </tr>
              ) : !ledger ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Select a customer and click Search to view ledger.
                  </td>
                </tr>
              ) : (
                <>
                  {pagedRows.map((row, idx) => (
                    <tr key={`${row.refType}-${row.refId}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatDateTimeDMY(row.date)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {row.debit ?? 0}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {row.credit ?? 0}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {row.closingBalance ?? 0}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {row.refType || "-"}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">{row.ref || "-"}</td>
                      <td className="max-w-[320px] px-3 py-2.5 text-[11px] text-slate-600">
                        {row.remarks
                          ? row.remarks.split(" | ").map((r, i) => <div key={i}>{r}</div>)
                          : "-"}
                      </td>
                    </tr>
                  ))}

                  <tr className="bg-white font-bold text-slate-800">
                    <td className="border-r border-slate-200 px-3 py-2.5">TOTAL</td>
                    <td className="border-r border-slate-200 px-3 py-2.5">{totalDebit}</td>
                    <td className="border-r border-slate-200 px-3 py-2.5">{totalCredit}</td>
                    <td className="border-r border-slate-200 px-3 py-2.5" />
                    <td className="border-r border-slate-200 px-3 py-2.5" />
                    <td className="border-r border-slate-200 px-3 py-2.5" />
                    <td className="px-3 py-2.5" />
                  </tr>

                  <tr className="bg-white">
                    <td
                      colSpan={7}
                      className="py-3.5 text-center text-[18px] font-medium tracking-wide text-slate-800"
                    >
                      BALANCE : {closingBalance}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>

        {rows.length > limit && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-600 print:hidden">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {(page - 1) * limit + 1}
              </strong>{" "}
              to{" "}
              <strong className="font-semibold text-slate-800">
                {Math.min(page * limit, rows.length)}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-800">
                {rows.length}
              </strong>{" "}
              entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span className="inline-flex h-8 min-w-[32px] items-center justify-center rounded bg-[#2563eb] px-2.5 font-semibold text-white">
                {page}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CustomerLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-140px)] bg-white p-6 text-sm text-slate-500">
          Loading Customer Ledger...
        </div>
      }
    >
      <CustomerLedgerContent />
    </Suspense>
  );
}
