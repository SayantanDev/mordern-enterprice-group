"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiReferredBy {
  _id: number | string;
  id?: number | string;
  name?: string;
  mobile?: string;
  address?: string;
}

export default function ListReferredByPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiReferredBy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [editRow, setEditRow] = useState<ApiReferredBy | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchList = useCallback(
    async (opts?: { page?: number; limit?: number; search?: string }) => {
      setLoading(true);
      setError(null);
      try {
        const targetPage = opts?.page ?? page;
        const targetLimit = opts?.limit ?? limit;
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          sort: "name",
        });
        if (opts?.search) params.set("search", opts.search);

        const res = await fetch(`/api/referred-by?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiReferredBy[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok)
          throw new Error(json.error || "Failed to load referred by list");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load referred by list",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
  );

  useEffect(() => {
    fetchList({
      page,
      limit,
      search: searchQuery.trim() || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchList({
          page: 1,
          limit,
          search: q || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    const id = String(editRow._id ?? editRow.id);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/referred-by/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          name: editRow.name,
          mobile: editRow.mobile,
          address: editRow.address,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to update");
      showToast("Referred By updated");
      setEditRow(null);
      fetchList({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed");
    } finally {
      setEditSaving(false);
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
          List Referred By
        </h1>
        <Link href="/section/sales/referred-by/new" className="btn-add">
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
          <span>Add Referred By</span>
        </Link>
      </div>

      {/* Centered Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchList({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
            });
        }}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH NAME / MOBILE"
          className="input-premium w-full max-w-sm"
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

        {/* 👇 Clear */}
        <button
          type="button"
          onClick={() => {
            setSearchQuery("");
            if (page !== 1) setPage(1);
            else fetchList({ page: 1, limit });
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
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">NAME</th>
              <th className="border-r border-slate-200 px-3 py-3">
                MOBILE NUMBER
              </th>
              <th className="px-3 py-3">ADDRESS</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading referred by list...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No records found.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowId = String(row._id ?? row.id ?? "");
                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setEditRow({ ...row })}
                        title={`Edit ${row.name}`}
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
                      {row.name || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {row.mobile || ""}
                    </td>
                    <td className="px-3 py-3">{row.address || ""}</td>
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

      {/* Edit Modal */}
      {editRow && (
        <div
          onClick={() => setEditRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-none bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Edit Referred By
              </h2>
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
                <label className="mb-1 block font-semibold text-slate-700">
                  Name *
                </label>
                <input
                  type="text"
                  value={editRow.name || ""}
                  onChange={(e) =>
                    setEditRow((p) =>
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
                  value={editRow.mobile || ""}
                  onChange={(e) =>
                    setEditRow((p) =>
                      p ? { ...p, mobile: e.target.value } : null,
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
                  value={editRow.address || ""}
                  onChange={(e) =>
                    setEditRow((p) =>
                      p ? { ...p, address: e.target.value } : null,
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
                  className="btn-add px-5"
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
