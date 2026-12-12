"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import PremiumDatePicker from "@/components/PremiumDatePicker";

interface ApiExpense {
  _id: number | string;
  id?: number | string;
  date?: string;
  expenseDate?: string;
  categoryId?: string;
  category?: string;
  categoryName?: string;
  remarks?: string;
  amount?: number | string;
  payee?: string;
  payeeName?: string;
}

interface Category {
  id: string;
  name: string;
}

export default function ListExpensesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiExpense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [editRow, setEditRow] = useState<ApiExpense | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  // category options (for edit dropdown)
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/expense-categories", {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json)
          ? json
          : (json.categories ?? json.data ?? []);
        setCategories(
          list.map((c: any) => ({
            id: String(c.id ?? c._id),
            name: c.name ?? c.category_name ?? "",
          })),
        );
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const fetchExpenses = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(opts?.page ?? page),
          limit: String(opts?.limit ?? limit),
          sort: "-date",
        });
        if (opts?.search) params.set("search", opts.search);
        if (opts?.dateFrom) params.set("from", opts.dateFrom);
        if (opts?.dateTo) params.set("to", opts.dateTo);

        const res = await fetch(`/api/expenses?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiExpense[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load expenses");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load expenses",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
  );

  useEffect(() => {
    fetchExpenses({
      page,
      limit,
      search: searchQuery.trim() || undefined,
      dateFrom,
      dateTo,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) setPage(1);
      else
        fetchExpenses({
          page: 1,
          limit,
          search: q || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        });
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, dateFrom, dateTo]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    const id = String(editRow._id ?? editRow.id);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          category: editRow.categoryId,
          amount: Number(editRow.amount),
          remarks: editRow.remarks,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to update expense");
      showToast("Expense updated");
      setEditRow(null);
      fetchExpenses({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        dateFrom,
        dateTo,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string, label?: string) {
    if (!window.confirm(`Delete expense ${label || ""}?`)) return;
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to delete expense");
      showToast("Expense deleted");
      fetchExpenses({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        dateFrom,
        dateTo,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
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
        <h1 className="text-[26px] font-bold tracking-tight text-slate-900">
          List Expense List
        </h1>
        <a
          href="/section/expenses/add-expense"
          className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span className="text-base leading-none">+</span>
          <span>Add Expense List</span>
        </a>
      </div>

      {/* Filter row: SEARCH + DATE FROM + DATE TO + Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchExpenses({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
              dateFrom: dateFrom || undefined,
              dateTo: dateTo || undefined,
            });
        }}
        className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="h-11 flex-1 rounded border border-slate-200 bg-white px-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
        />
        <PremiumDatePicker
          value={dateFrom}
          onChange={setDateFrom}
          placeholder="DATE FROM"
          ariaLabel="Date From"
          headerLabel="Date From"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="flex-1"
        />
        <PremiumDatePicker
          value={dateTo}
          onChange={setDateTo}
          placeholder="DATE TO"
          ariaLabel="Date To"
          headerLabel="Date To"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="flex-1"
        />
        {/* <button
          type="submit"
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded bg-[#2563eb] px-6 text-[13px] font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <svg
            className="h-4 w-4"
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
        <button
          type="button"
          onClick={() => {
            setSearchQuery("");
            if (page !== 1) setPage(1);
            else fetchExpenses({ page: 1, limit });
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
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Table (fully bordered) */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left">
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-14 border border-slate-200 px-3 py-3" />
              <th className="border border-slate-200 px-4 py-3">DATE</th>
              <th className="border border-slate-200 px-4 py-3">CATEGORY</th>
              <th className="border border-slate-200 px-4 py-3">REMARKS</th>
              <th className="border border-slate-200 px-4 py-3">AMOUNT</th>
              <th className="border border-slate-200 px-4 py-3">PAYEE NAME</th>
              <th className="w-20 border border-slate-200 px-4 py-3 text-center">
                DELETE
              </th>
            </tr>
          </thead>

          <tbody className="text-[13px] text-slate-800">
            {loading ? (
              <tr>
                <td
                  colSpan={7}
                  className="border border-slate-200 py-10 text-center text-sm text-slate-500"
                >
                  Loading expenses...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="border border-slate-200 py-8 text-center text-sm text-slate-500"
                >
                  No expenses found.
                </td>
              </tr>
            ) : (
              rows.map((exp) => {
                const rowId = String(exp._id ?? exp.id ?? "");
                const category = exp.categoryName || exp.category || "-";
                // console.log("category name is ",exp);
                const payee = exp.addedByName || "";
                return (
                  <tr key={rowId} className="hover:bg-slate-50/60">
                    {/* Edit pencil */}
                    <td className="border border-slate-200 px-3 py-4 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setEditRow({
                            ...exp,
                            categoryId: exp.categoryId ?? "",
                          })
                        }
                        title="Edit expense"
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#54b800]/40 text-[#54b800] transition hover:bg-[#54b800]/10"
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
                    <td className="border border-slate-200 px-4 py-4">
                      {exp.date ||
                        (exp.expenseDate
                          ? String(exp.expenseDate).slice(0, 10)
                          : "")}
                    </td>
                    <td className="border border-slate-200 px-4 py-4 uppercase">
                      {category}
                    </td>
                    <td className="border border-slate-200 px-4 py-4">
                      {exp.remarks || ""}
                    </td>
                    <td className="border border-slate-200 px-4 py-4 font-medium">
                      {exp.amount ?? ""}
                    </td>
                    <td className="border border-slate-200 px-4 py-4 uppercase">
                      {payee}
                    </td>
                    <td className="border border-slate-200 px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleDelete(rowId, category)}
                        title="Delete expense"
                        className="inline-flex h-9 w-9 items-center justify-center rounded bg-[#dc2626] text-white hover:bg-red-700"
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
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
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
          of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
          entries
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            className="h-8 min-w-[32px] rounded border border-[#2563eb] bg-[#2563eb] px-2.5 font-medium text-white"
          >
            {page}
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Edit Modal */}
      {editRow && (
        <div
          onClick={() => setEditRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Expense</h2>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Category *</label>
                <select
                  value={editRow.categoryId || ""}
                  onChange={(e) =>
                    setEditRow((p) =>
                      p ? { ...p, categoryId: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                >
                  <option value="">SELECT CATEGORY</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Amount *</label>
                <input
                  type="number"
                  step="any"
                  value={editRow.amount ?? ""}
                  onChange={(e) =>
                    setEditRow((p) =>
                      p ? { ...p, amount: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Remarks</label>
                <input
                  type="text"
                  value={editRow.remarks || ""}
                  onChange={(e) =>
                    setEditRow((p) =>
                      p ? { ...p, remarks: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRow(null)}
                  className="rounded border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded bg-[#2563eb] px-5 py-2 font-semibold text-white hover:bg-blue-700"
                >
                  {editSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
