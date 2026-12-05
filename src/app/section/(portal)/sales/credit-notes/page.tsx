"use client";

import React, { useCallback, useEffect, useState } from "react";
import SalesInvoiceBillModal from "@/components/SalesInvoiceBillModal";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiCreditNote {
  _id: number | string;
  id?: number | string;
  invoice?: number | { _id?: number; invoiceNo?: string };
  invoiceNo?: string;
  customerName?: string;
  totalAmount?: number;
  returnDate?: string;
}

function formatDateDMY(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

export default function CreditNotesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiCreditNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [billInvoiceId, setBillInvoiceId] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchCreditNotes = useCallback(
    async (opts?: { page?: number; limit?: number; search?: string }) => {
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

        const res = await fetch(`/api/sales-returns?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiCreditNote[];
          total?: number;
          pages?: number;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          throw new Error(json.error || json.message || "Failed to load credit notes");
        }

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load credit notes");
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchCreditNotes({
      page,
      limit,
      search: searchQuery.trim() || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      fetchCreditNotes({
        page: 1,
        limit,
        search: searchQuery.trim() || undefined,
      });
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        List Credit Notes
      </h1>

      {/* Centered Search Bar */}
      <form
        onSubmit={handleSearch}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="h-9 w-full max-w-sm rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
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

      {/* Credit Notes Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-32 border-r border-slate-200 px-3 py-3 text-center">
                INVOICE NO
              </th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="w-36 border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="w-44 border-r border-slate-200 px-3 py-3">
                TRANSACTION DATE
              </th>
              <th className="w-28 px-3 py-3 text-center">PRINT</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                  Loading credit notes...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                  No credit notes found.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowId = String(row._id ?? row.id ?? "");
                const invObj =
                  typeof row.invoice === "object" && row.invoice
                    ? row.invoice
                    : undefined;
                const invId = invObj?._id
                  ? String(invObj._id)
                  : typeof row.invoice === "number"
                    ? String(row.invoice)
                    : "";

                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center font-medium">
                      {row.invoiceNo || invObj?.invoiceNo || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {row.customerName || "CASH"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {row.totalAmount ?? 0}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {formatDateDMY(row.returnDate)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        disabled={!invId}
                        onClick={() => invId && setBillInvoiceId(invId)}
                        className="w-20 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#3fa100] disabled:opacity-40"
                      >
                        PRINT
                      </button>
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
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Print Bill Modal */}
      <SalesInvoiceBillModal
        invoiceId={billInvoiceId}
        onClose={() => setBillInvoiceId(null)}
        onCancelled={() =>
          fetchCreditNotes({
            page,
            limit,
            search: searchQuery.trim() || undefined,
          })
        }
        onToast={showToast}
      />
    </div>
  );
}
