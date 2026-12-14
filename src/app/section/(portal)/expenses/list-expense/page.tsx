"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import ExpenseModal, {
  type ExpenseCategoryOption,
  type ExpenseModalTarget,
} from "@/components/ExpenseModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useLiveRefresh } from "@/components/RealtimeProvider";

interface ApiExpense {
  _id: number | string;
  id?: number | string;
  date?: string;
  expenseDate?: string;
  categoryId?: string;
  category?: number | string | { _id?: number; name?: string };
  categoryName?: string;
  remarks?: string;
  amount?: number | string;
  payee?: string;
  payeeName?: string;
  addedByName?: string;
  updatedAt?: string;
}

export default function ListExpensesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiExpense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Unified Add / Edit popup state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState<ExpenseModalTarget | null>(null);

  // Confirm delete popup state
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  // Load expense categories
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/expense-categories?limit=all", {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json)
          ? json
          : json.categories ?? json.data ?? [];
        setCategories(
          list.map((c: Record<string, unknown>) => ({
            id: String(c.id ?? c._id ?? ""),
            name: String(c.name ?? c.category_name ?? ""),
          })),
        );
      } catch {
        /* ignore */
      }
    })();
  }, []);

  // Support ?add=1 query param from "Add Expense" menu link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("add") !== "1") return;
    window.history.replaceState({}, "", "/section/expenses/list-expense");
    const t = window.setTimeout(() => {
      setModalTarget(null);
      setModalOpen(true);
    }, 0);
    return () => window.clearTimeout(t);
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
          message?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || json.message || "Failed to load expenses");
        }

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load expenses");
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchExpenses({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
    }, 0);
    return () => window.clearTimeout(t);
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

  useLiveRefresh(
    ["expenses", "expense_categories"],
    () =>
      fetchExpenses({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    { paused: modalOpen || Boolean(deleteTarget) },
  );

  function openAddModal() {
    setModalTarget(null);
    setModalOpen(true);
  }

  function openEditModal(exp: ApiExpense) {
    const rowId = String(exp._id ?? exp.id ?? "");
    const rawCat =
      typeof exp.category === "object" && exp.category
        ? exp.category._id
        : exp.category ?? exp.categoryId;
    setModalTarget({
      id: rowId,
      categoryId: rawCat !== undefined && rawCat !== null ? String(rawCat) : "",
      amount: exp.amount !== undefined && exp.amount !== null ? String(exp.amount) : "",
      expenseDate: String(exp.expenseDate || exp.date || ""),
      remarks: String(exp.remarks || ""),
      updatedAt: exp.updatedAt ? String(exp.updatedAt) : undefined,
    });
    setModalOpen(true);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/expenses/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || json.message || "Failed to delete expense");
      }
      showToast("Expense deleted");
      setDeleteTarget(null);
      fetchExpenses({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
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
          List Expense List
        </h1>
        <button type="button" onClick={openAddModal} className="btn-add">
          <span className="text-base leading-none">+</span>
          <span>Add Expense List</span>
        </button>
      </div>

      {/* Filter row: SEARCH + DATE FROM + DATE TO + Clear */}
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
          className="input-premium flex-1"
        />
        <PremiumDatePicker
          value={dateFrom}
          onChange={setDateFrom}
          placeholder="DATE FROM"
          ariaLabel="Date From"
          headerLabel="Date From"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-full sm:w-44"
        />
        <PremiumDatePicker
          value={dateTo}
          onChange={setDateTo}
          placeholder="DATE TO"
          ariaLabel="Date To"
          headerLabel="Date To"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-full sm:w-44"
        />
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

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[920px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-12 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-4 py-3">DATE</th>
              <th className="border-r border-slate-200 px-4 py-3">CATEGORY</th>
              <th className="border-r border-slate-200 px-4 py-3">REMARKS</th>
              <th className="border-r border-slate-200 px-4 py-3">AMOUNT</th>
              <th className="border-r border-slate-200 px-4 py-3">PAYEE NAME</th>
              <th className="w-20 px-4 py-3 text-center">DELETE</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  Loading expenses...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No expenses found.
                </td>
              </tr>
            ) : (
              rows.map((exp) => {
                const rowId = String(exp._id ?? exp.id ?? "");
                const catObj =
                  typeof exp.category === "object" && exp.category
                    ? exp.category
                    : undefined;
                const category =
                  exp.categoryName || catObj?.name || String(exp.category || "-");
                const payee = exp.addedByName || exp.payeeName || "";
                const dateStr =
                  exp.date ||
                  (exp.expenseDate ? String(exp.expenseDate).slice(0, 10) : "");

                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(exp)}
                        title="Edit expense"
                        aria-label={`Edit expense ${category}`}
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
                      </button>
                    </td>
                    <td className="border-r border-slate-200 px-4 py-3 tabular-nums">
                      {dateStr}
                    </td>
                    <td className="border-r border-slate-200 px-4 py-3 uppercase">
                      {category}
                    </td>
                    <td className="border-r border-slate-200 px-4 py-3">
                      {exp.remarks || ""}
                    </td>
                    <td className="border-r border-slate-200 px-4 py-3 font-semibold tabular-nums">
                      {exp.amount ?? ""}
                    </td>
                    <td className="border-r border-slate-200 px-4 py-3 uppercase">
                      {payee}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: rowId, label: category })}
                        title="Delete expense"
                        aria-label={`Delete expense ${category}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-[#dc2626] text-white hover:bg-red-700"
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
            className="page-btn"
          >
            Previous
          </button>
          <button type="button" className="page-btn-active">
            {page}
          </button>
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

      {/* Shared Add / Edit Expense Modal */}
      {modalOpen && (
        <ExpenseModal
          key={modalTarget?.id || "new-expense"}
          open={modalOpen}
          expense={modalTarget}
          categories={categories}
          onClose={() => {
            setModalOpen(false);
            setModalTarget(null);
          }}
          onSaved={() =>
            fetchExpenses({
              page,
              limit,
              search: searchQuery.trim() || undefined,
              dateFrom: dateFrom || undefined,
              dateTo: dateTo || undefined,
            })
          }
          onToast={showToast}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Expense"
        message="Are you sure you want to delete this expense?"
        highlightText={deleteTarget?.label || undefined}
        subMessage="This action cannot be undone."
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}