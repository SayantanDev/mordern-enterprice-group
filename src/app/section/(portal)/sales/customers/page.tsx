"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiCustomer {
  _id: number | string;
  id?: number | string;
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
  type?: "CASH" | "CREDIT";
  balance?: number;
  updatedAt?: string;
}

interface LedgerEntry {
  date?: string;
  type?: string;
  refNo?: string;
  debit?: number;
  credit?: number;
  balance?: number;
}

export default function ListCustomersPage() {
  const [searchField, setSearchField] = useState<"name" | "mobile">("name");
  const [sortBy, setSortBy] = useState<"-_id" | "name">("-_id");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Edit modal
  const [editCustomer, setEditCustomer] = useState<ApiCustomer | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Ledger modal
  const [ledgerCustomer, setLedgerCustomer] = useState<ApiCustomer | null>(
    null,
  );
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchCustomers = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      sort?: "-_id" | "name";
    }) => {
      setLoading(true);
      setError(null);
      try {
        const targetPage = opts?.page ?? page;
        const targetLimit = opts?.limit ?? limit;
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          sort: opts?.sort ?? sortBy,
        });
        if (opts?.search) params.set("search", opts.search);

        const res = await fetch(`/api/customers?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiCustomer[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load customers");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load customers",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit, sortBy],
  );

  useEffect(() => {
    fetchCustomers({
      page,
      limit,
      search: searchQuery.trim() || undefined,
      sort: sortBy,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, sortBy]);

  useLiveRefresh(
    ["customers", "sales_invoices", "sales_payments", "sales_returns"],
    () =>
      fetchCustomers({
        page,
        limit,
        search: searchQuery.trim() || undefined,
      }),
    { paused: Boolean(editCustomer || ledgerCustomer) },
  );

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchCustomers({
          page: 1,
          limit,
          search: q || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchField]);

  function handleDownloadCsv() {
    const headers = [
      "CUSTOMER NAME",
      "MOBILE NUMBER",
      "EMAIL ID",
      "ADDRESS",
      "TYPE",
      "BALANCE",
    ];
    const lines = [
      headers.join(","),
      ...rows.map((r) =>
        [
          `"${(r.name || "").replace(/"/g, '""')}"`,
          `"${r.mobile || ""}"`,
          `"${r.email || ""}"`,
          `"${(r.address || "").replace(/"/g, '""')}"`,
          `"${r.type || "CASH"}"`,
          r.balance ?? 0,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editCustomer) return;
    const id = String(editCustomer._id ?? editCustomer.id);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          ...(editCustomer.updatedAt
            ? { _expectedUpdatedAt: editCustomer.updatedAt }
            : {}),
          name: editCustomer.name,
          mobile: editCustomer.mobile,
          email: editCustomer.email,
          address: editCustomer.address,
          type: editCustomer.type,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to update customer");
      showToast("Customer updated");
      setEditCustomer(null);
      fetchCustomers({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed");
    } finally {
      setEditSaving(false);
    }
  }

  async function openLedger(cust: ApiCustomer) {
    const id = String(cust._id ?? cust.id);
    setLedgerCustomer(cust);
    setLedgerEntries([]);
    setLedgerLoading(true);
    try {
      const res = await fetch(`/api/customers/${id}/ledger`, {
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json()) as {
        entries?: LedgerEntry[];
        rows?: LedgerEntry[];
        ledger?: LedgerEntry[];
      };
      if (res.ok) {
        setLedgerEntries(json.entries || json.rows || json.ledger || []);
      }
    } catch {
      setLedgerEntries([]);
    } finally {
      setLedgerLoading(false);
    }
  }

  const displayedRows = rows.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (searchField === "mobile")
      return (r.mobile || "").toLowerCase().includes(q);
    return (r.name || "").toLowerCase().includes(q);
  });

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
          List Customers
        </h1>
        <Link href="/section/sales/customers/new" className="btn-add">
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
          <span>Add Customers</span>
        </Link>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchCustomers({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
            });
        }}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <select
          value={searchField}
          onChange={(e) => setSearchField(e.target.value as "name" | "mobile")}
          className="input-premium min-w-[180px] font-medium text-slate-700"
        >
          <option value="name">CUSTOMER NAME</option>
          <option value="mobile">MOBILE NUMBER</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value as "-_id" | "name");
            if (page !== 1) setPage(1);
          }}
          aria-label="Sort customers"
          className="input-premium min-w-[160px] font-medium text-slate-700"
        >
          <option value="-_id">NEWEST FIRST</option>
          <option value="name">A - Z (NAME)</option>
        </select>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium min-w-[240px] max-w-sm flex-1"
        />

        {/* <button type="submit" className="btn-search">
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
        </button> */}

        {/* Clear */}
        <button
          type="button"
          onClick={() => {
            setSearchField("name");
            setSearchQuery("");
            setSortBy("-_id");
            if (page !== 1) setPage(1);
            else fetchCustomers({ page: 1, limit });
          }}
          className="btn-search"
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
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
          Clear
        </button>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#0ea5b7] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-cyan-700"
        >
          Download
        </button>
      </form>
      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">
                CUSTOMER NAME
              </th>
              <th className="border-r border-slate-200 px-3 py-3">
                MOBILE NUMBER
              </th>
              <th className="border-r border-slate-200 px-3 py-3">EMAIL ID</th>
              <th className="border-r border-slate-200 px-3 py-3">ADDRESS</th>
              <th className="border-r border-slate-200 px-3 py-3">TYPE</th>
              <th className="border-r border-slate-200 px-3 py-3">BALANCE</th>
              <th className="w-40 px-3 py-3 text-center">LEDGER</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading customers...
                </td>
              </tr>
            ) : displayedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No customers found.
                </td>
              </tr>
            ) : (
              displayedRows.map((cust) => {
                const rowId = String(cust._id ?? cust.id ?? "");
                const isCreditCustomer = cust.type === "CREDIT";
                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setEditCustomer({ ...cust })}
                        title={`Edit ${cust.name}`}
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
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {isCreditCustomer ? (
                        <span className="inline-block rounded-sm bg-[#dc2626] px-2 py-0.5 font-medium text-white">
                          {cust.name || "-"}
                        </span>
                      ) : (
                        cust.name || "-"
                      )}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {cust.mobile || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {cust.email || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {cust.address || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {cust.type || "CASH"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      ₹ {cust.balance ?? 0}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Link
                        href={`/section/sales/customers/ledger?${new URLSearchParams(
                          {
                            customerId: rowId,
                            ...(cust.name ? { customerName: cust.name } : {}),
                          },
                        ).toString()}`}
                        className="inline-flex items-center gap-1.5 rounded-sm bg-[#eab308] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-900 hover:bg-yellow-500"
                      >
                        CUSTOMER LEDGER
                      </Link>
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

      {/* Edit Customer Modal */}
      {editCustomer && (
        <div
          onClick={() => setEditCustomer(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-none bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Edit Customer
              </h2>
              <button
                type="button"
                onClick={() => setEditCustomer(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Customer Name *
                </label>
                <input
                  type="text"
                  value={editCustomer.name || ""}
                  onChange={(e) =>
                    setEditCustomer((p) =>
                      p ? { ...p, name: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Mobile Number *
                </label>
                <input
                  type="text"
                  value={editCustomer.mobile || ""}
                  onChange={(e) =>
                    setEditCustomer((p) =>
                      p ? { ...p, mobile: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  value={editCustomer.email || ""}
                  onChange={(e) =>
                    setEditCustomer((p) =>
                      p ? { ...p, email: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Address
                </label>
                <input
                  type="text"
                  value={editCustomer.address || ""}
                  onChange={(e) =>
                    setEditCustomer((p) =>
                      p ? { ...p, address: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Type
                </label>
                <select
                  value={editCustomer.type || "CASH"}
                  onChange={(e) =>
                    setEditCustomer((p) =>
                      p
                        ? { ...p, type: e.target.value as "CASH" | "CREDIT" }
                        : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                >
                  <option value="CASH">CASH</option>
                  <option value="CREDIT">CREDIT</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditCustomer(null)}
                  className="rounded border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="btn-add px-5"
                >
                  {editSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Ledger Modal */}
      {ledgerCustomer && (
        <div
          onClick={() => setLedgerCustomer(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                Customer Ledger — {ledgerCustomer.name}
              </h2>
              <button
                type="button"
                onClick={() => setLedgerCustomer(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>
            <div className="overflow-y-auto p-6 text-xs">
              {ledgerLoading ? (
                <p className="py-8 text-center text-slate-500">
                  Loading ledger...
                </p>
              ) : ledgerEntries.length === 0 ? (
                <p className="py-8 text-center text-slate-500">
                  No ledger transactions found.
                </p>
              ) : (
                <table className="w-full border-collapse border border-slate-200 text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                      <th className="border-r border-slate-200 px-3 py-2">
                        DATE
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2">
                        TYPE
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2">
                        REF NO
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2 text-right">
                        DEBIT
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2 text-right">
                        CREDIT
                      </th>
                      <th className="px-3 py-2 text-right">BALANCE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ledgerEntries.map((entry, idx) => (
                      <tr key={idx}>
                        <td className="border-r border-slate-200 px-3 py-2">
                          {entry.date
                            ? new Date(entry.date).toLocaleDateString("en-IN")
                            : "-"}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2">
                          {entry.type || "-"}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2">
                          {entry.refNo || "-"}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 text-right">
                          {entry.debit ?? 0}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 text-right">
                          {entry.credit ?? 0}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {entry.balance ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
