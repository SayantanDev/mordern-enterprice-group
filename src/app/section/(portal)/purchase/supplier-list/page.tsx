"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ConfirmDialog from "@/components/ConfirmDialog";
import SearchInput from "@/components/SearchInput";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiSupplier {
  _id: number | string;
  id?: number | string;
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
  updatedAt?: string;
}

export default function ListSuppliersPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [rows, setRows] = useState<ApiSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [editRow, setEditRow] = useState<ApiSupplier | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name?: string;
  } | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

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

  useLiveRefresh(
    ["suppliers", "purchase_invoices", "purchase_payments", "purchase_returns"],
    () =>
      fetchSuppliers({
        page,
        limit,
        search: searchQuery.trim() || undefined,
      }),
    { paused: Boolean(editRow || deleteTarget) }
  );

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchSuppliers({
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
      const res = await fetch(`/api/suppliers/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          ...(editRow.updatedAt ? { _expectedUpdatedAt: editRow.updatedAt } : {}),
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

  function handleDelete(id: string, name?: string) {
    setDeleteTarget({ id, name });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteSaving(true);
    try {
      const res = await fetch(`/api/suppliers/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to delete supplier");
      showToast("Supplier deleted");
      setDeleteTarget(null);
      fetchSuppliers({ page, limit, search: searchQuery.trim() || undefined });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleteSaving(false);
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
          className="btn-add"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Add Suppliers</span>
        </Link>
      </div>

      {/* Centered Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchSuppliers({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
            });
        }}
        className="mb-5 flex justify-start"
      >

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium w-full max-w-sm"
        />
        {/* <button type="submit" className="btn-search">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button> */}
        <button
          type="button"
          onClick={() => {
            setSearchQuery("");
            if (page !== 1) setPage(1);
            else fetchSuppliers({ page: 1, limit });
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

        <SearchInput value={searchQuery} onChange={setSearchQuery} />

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
            className="page-btn"
          >
            Previous
          </button>
          <button
            type="button"
            className="page-btn-active"
          >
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
                  className="btn-add px-5"
                >
                  {editSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Supplier"
        message="Are you sure you want to delete this supplier?"
        highlightText={deleteTarget?.name || undefined}
        subMessage="This action cannot be undone."
        confirmLabel={deleteSaving ? "Deleting..." : "Delete"}
        cancelLabel="Cancel"
        variant="danger"
        loading={deleteSaving}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
