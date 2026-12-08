"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiSupplier {
  _id: number | string;
  id?: number | string;
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
}

export default function ListSuppliersPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [editRow, setEditRow] = useState<ApiSupplier | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchSuppliers = useCallback(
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

        const res = await fetch(`/api/suppliers?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiSupplier[];
          total?: number;
          pages?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load suppliers");

        const list = json.data || [];
        setRows(list);
        setTotal(Number(json.total ?? list.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load suppliers");
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchSuppliers({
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
      fetchSuppliers({
        page: 1,
        limit,
        search: searchQuery.trim() || undefined,
      });
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    const id = String(editRow._id ?? editRow.id);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          name: editRow.name,
          mobile: editRow.mobile,
          email: editRow.email,
          address: editRow.address,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to update supplier");
      showToast("Supplier updated");
      setEditRow(null);
      fetchSuppliers({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string, name?: string) {
    if (!window.confirm(`Delete supplier ${name || ""}?`)) return;
    try {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to delete supplier");
      showToast("Supplier deleted");
      fetchSuppliers({ page, limit, search: searchQuery.trim() || undefined });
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
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
          List Suppliers
        </h1>
        <Link
          href="/section/purchase/supplier-entry"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span>+</span>
          <span>Add Suppliers</span>
        </Link>
      </div>

      {/* Centered Search */}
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
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">SUPPLIER NAME</th>
              <th className="border-r border-slate-200 px-3 py-3">MOBILE NUMBER</th>
              <th className="border-r border-slate-200 px-3 py-3">EMAIL ID</th>
              <th className="border-r border-slate-200 px-3 py-3">ADDRESS</th>
              <th className="w-20 px-3 py-3 text-center">DELETE</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                  Loading suppliers...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                  No suppliers found.
                </td>
              </tr>
            ) : (
              rows.map((sup) => {
                const rowId = String(sup._id ?? sup.id ?? "");
                return (
                  <tr key={rowId} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setEditRow({ ...sup })}
                        title={`Edit ${sup.name}`}
                        className="inline-flex items-center justify-center text-[#54b800] hover:opacity-80"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 uppercase">
                      {sup.name || "-"}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {sup.mobile || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {sup.email || ""}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3">
                      {sup.address || ""}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDelete(rowId, sup.name)}
                        title={`Delete ${sup.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded bg-[#dc2626] text-white hover:bg-red-700"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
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
          of <strong className="font-semibold text-slate-800">{total}</strong> entries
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
            className="w-full max-w-md rounded-none bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Supplier</h2>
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
                <label className="mb-1 block font-semibold">Supplier Name *</label>
                <input
                  type="text"
                  value={editRow.name || ""}
                  onChange={(e) =>
                    setEditRow((p) => (p ? { ...p, name: e.target.value } : null))
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Mobile Number</label>
                <input
                  type="text"
                  value={editRow.mobile || ""}
                  onChange={(e) =>
                    setEditRow((p) => (p ? { ...p, mobile: e.target.value } : null))
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Email</label>
                <input
                  type="email"
                  value={editRow.email || ""}
                  onChange={(e) =>
                    setEditRow((p) => (p ? { ...p, email: e.target.value } : null))
                  }
                  className="h-9 w-full rounded border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Address</label>
                <input
                  type="text"
                  value={editRow.address || ""}
                  onChange={(e) =>
                    setEditRow((p) => (p ? { ...p, address: e.target.value } : null))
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
