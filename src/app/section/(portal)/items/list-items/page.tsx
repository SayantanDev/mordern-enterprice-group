"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ItemRow {
  _id: number;
  name: string;
  type: "Product" | "Accessories" | "Service";
  size?: string;
  openingStock?: number;
  availableQuantity?: number;
  godownStock?: number; // 👈 add
  shopStock?: number;
  purchasedQty?: number;
  purchaseReturnQty?: number;
  soldQty?: number;
  salesReturnQty?: number;
  isInInventory?: boolean;
  wholesalePrice?: number;
  salesPrice?: number;
  category?: { _id?: number; name?: string } | number | null;
}

export default function ListItemsPage() {
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ItemRow | null>(null);
  const [stockModal, setStockModal] = useState<ItemRow | null>(null);
  const [draftGodown, setDraftGodown] = useState(0);
  const [draftShop, setDraftShop] = useState(0);
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSaved, setTransferSaved] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        populate: "1",
        withStock: "1",
        page: String(page),
        limit: String(limit),
      });
      if (appliedSearch.trim()) {
        params.set("search", appliedSearch.trim());
      }
      const res = await fetch(`/api/items?${params.toString()}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed to load items (${res.status})`);
      }
      setRows(Array.isArray(json.data) ? json.data : []);
      setTotal(Number(json.total ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load items");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, appliedSearch]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useLiveRefresh(
    [
      "items",
      "item_categories",
      "sales_invoices",
      "purchase_invoices",
      "sales_returns",
      "purchase_returns",
    ],
    fetchItems,
    { paused: Boolean(deleteTarget) },
  );

  useEffect(() => {
    const q = search.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      setPage(1);
      setAppliedSearch(search);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  function handleDelete(item: ItemRow) {
    setDeleteTarget(item);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget._id);
    try {
      const res = await fetch(`/api/items/${deleteTarget._id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json?.error || "Failed to delete item");
      }
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete item");
    } finally {
      setDeletingId(null);
    }
  }
  function roundStock(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function openStockSplitModal(row: ItemRow) {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const totalAvail = Math.max(
      0,
      row.availableQuantity ?? (row.godownStock ?? 0) + (row.shopStock ?? 0),
    );
    const s = Math.min(Math.max(0, row.shopStock ?? 0), totalAvail);
    const g = roundStock(Math.max(0, totalAvail - s));
    setDraftGodown(g);
    setDraftShop(s);
    setTransferError(null);
    setTransferSaved(false);
    setStockModal(row);
  }

  function scheduleAutoSave(itemId: number, nextShop: number, nextGodown: number) {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    setTransferSaved(false);
    setRows((prev) =>
      prev.map((r) =>
        r._id === itemId ? { ...r, shopStock: nextShop, godownStock: nextGodown } : r,
      ),
    );
    saveTimerRef.current = window.setTimeout(async () => {
      setTransferring(true);
      setTransferError(null);
      try {
        const res = await fetch(`/api/items/${itemId}/transfer`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getClientAuthHeaders(),
          },
          body: JSON.stringify({ shopStock: nextShop }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(json?.error || "Stock update failed");
        setTransferSaved(true);
      } catch (err) {
        setTransferError(err instanceof Error ? err.message : "Stock update failed");
        fetchItems();
      } finally {
        setTransferring(false);
      }
    }, 200);
  }

  function updateGodownSplit(nextG: number) {
    if (!stockModal) return;
    const totalAvail = Math.max(
      0,
      stockModal.availableQuantity ??
        (stockModal.godownStock ?? 0) + (stockModal.shopStock ?? 0),
    );
    const clampedG = Math.min(Math.max(0, roundStock(nextG)), totalAvail);
    const nextS = roundStock(totalAvail - clampedG);
    setDraftGodown(clampedG);
    setDraftShop(nextS);
    setTransferError(null);
    scheduleAutoSave(stockModal._id, nextS, clampedG);
  }

  function updateShopSplit(nextS: number) {
    if (!stockModal) return;
    const totalAvail = Math.max(
      0,
      stockModal.availableQuantity ??
        (stockModal.godownStock ?? 0) + (stockModal.shopStock ?? 0),
    );
    const clampedS = Math.min(Math.max(0, roundStock(nextS)), totalAvail);
    const nextG = roundStock(totalAvail - clampedS);
    setDraftShop(clampedS);
    setDraftGodown(nextG);
    setTransferError(null);
    scheduleAutoSave(stockModal._id, clampedS, nextG);
  }

  async function handleDownload() {
    try {
      const params = new URLSearchParams({
        populate: "1",
        withStock: "1",
        limit: "all",
      });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const res = await fetch(`/api/items?${params.toString()}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      const allRows: ItemRow[] = Array.isArray(json.data) ? json.data : rows;
      const headers = [
        "MODEL NAME",
        "ITEM TYPE",
        "ITEM SIZE",
        "IN STOCK",
        "WHOLE SALE PRICE",
        "SALES PRICE",
        "CATEGORY",
      ];
      const lines = [
        headers.join(","),
        ...allRows.map((r) => {
          const catName =
            r.category && typeof r.category === "object"
              ? r.category.name || ""
              : "";
          return [
            r.name || "",
            (r.type || "").toUpperCase(),
            r.size || "",
            String(r.availableQuantity ?? r.openingStock ?? 0),
            String(r.wholesalePrice ?? 0),
            String(r.salesPrice ?? 0),
            catName,
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(",");
        }),
      ];
      const blob = new Blob([lines.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "items-list.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Failed to download items list");
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">
          List Items List
        </h1>
        <Link
          href="/section/items/add-item"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span>+</span> Add Items List
        </Link>
      </div>

      {/* Search & Download */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else fetchItems();
        }}
        className="mb-5 flex flex-wrap items-center justify-center gap-3"
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="SEARCH"
          className="h-9 w-full max-w-[320px] rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#2563eb] focus:outline-none"
        />

        {/* <button
    type="submit"
    className="inline-flex h-9 items-center gap-1.5 rounded bg-[#2563eb] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-blue-700"
  >
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
    Search
  </button> */}

        {/* 👇 Clear */}
        <button
          type="button"
          onClick={() => {
            setSearch("");
            if (page !== 1) setPage(1);
            else fetchItems();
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
          onClick={handleDownload}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#0d9488] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-teal-700"
        >
          Download
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {/* Pagination — placed ABOVE the table */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[12px] text-slate-600">
        {/* Left: showing count + rows per page */}
        <div className="flex items-center gap-4">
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

          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">Rows:</span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-[12px] text-slate-700 transition focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        {/* Right: page controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Prev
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
                  disabled={loading}
                  className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2.5 font-medium transition-colors ${
                    item === page
                      ? "border-[#2563eb] bg-[#2563eb] text-white shadow-sm shadow-blue-500/30"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {item}
                </button>
              ),
            )}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Items Table */}
      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[840px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-12 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">
                MODEL NAME
              </th>
              <th className="border-r border-slate-200 px-3 py-3">ITEM TYPE</th>
              <th className="border-r border-slate-200 px-3 py-3">ITEM SIZE</th>
              <th className="border-r border-slate-200 px-3 py-3">IN STOCK</th>
              <th className="border-r border-slate-200 px-3 py-3">
                WHOLE SALE PRICE
              </th>
              <th className="border-r border-slate-200 px-3 py-3">
                SALES PRICE
              </th>
              <th className="border-r border-slate-200 px-3 py-3">CATEGORY</th>
              <th className="w-20 px-3 py-3 text-center">DELETE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-700">
            {loading ? (
              <tr>
                <td
                  colSpan={9}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading items...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No items found.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const categoryName =
                  row.category && typeof row.category === "object"
                    ? row.category.name || "-"
                    : "-";
                return (
                  <tr key={row._id} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-2.5 text-center">
                      <Link
                        href={`/section/items/add-item?edit=${row._id}`}
                        title="Edit Item"
                        className="inline-flex items-center justify-center text-emerald-600 hover:text-emerald-800"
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
                      </Link>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 uppercase">
                      {row.name}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 uppercase">
                      {row.type}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5">
                      {row.size || ""}
                    </td>
                    <td
                      className="border-r border-slate-200 px-3 py-2.5 tabular-nums"
                      title={`Opening: ${row.openingStock ?? 0} | Purchased: ${row.purchasedQty ?? 0} | Pur. Return: ${row.purchaseReturnQty ?? 0} | Sold: ${row.soldQty ?? 0} | Sale Return: ${row.salesReturnQty ?? 0}`}
                    >
                      {(() => {
                        const isAccessories =
                          String(row.type || "").toUpperCase() === "ACCESSORIES";
                        const g = row.godownStock ?? 0;
                        const s = row.shopStock ?? 0;
                        const qty = row.availableQuantity ?? g + s;
                        const badgeClass =
                          qty > 0
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : qty < 0
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-slate-200 bg-slate-100 text-slate-600";
                        if (!isAccessories) {
                          return (
                            <span
                              className={`inline-flex min-w-[36px] items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}
                            >
                              {qty}
                            </span>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => openStockSplitModal(row)}
                            title="Click to manage Godown / Shop stock"
                            className={`inline-flex min-w-[36px] cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors hover:brightness-95 ${badgeClass}`}
                          >
                            {qty}
                            <span className="font-normal text-[9px] text-slate-500">
                              (G{g}/S{s})
                            </span>
                          </button>
                        );
                      })()}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5">
                      {row.wholesalePrice ?? 0}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5">
                      {row.salesPrice ?? 0}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 uppercase">
                      {categoryName}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        disabled={deletingId === row._id}
                        onClick={() => handleDelete(row)}
                        title="Delete Item"
                        className="inline-flex h-7 w-9 items-center justify-center rounded bg-[#dc2626] text-white transition-colors hover:bg-red-700 disabled:opacity-50"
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
            className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <span className="px-2 font-medium text-slate-700">
            Page {page} of {totalPages}
          </span>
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
      {stockModal && (
        <div
          onClick={() => setStockModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-lg bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-[15px] font-bold text-slate-900">
                Manage Stock
              </h2>
              <button
                type="button"
                onClick={() => setStockModal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="px-5 py-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold uppercase text-slate-700">
                  {stockModal.name}
                </p>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  Total Stock:{" "}
                  {Math.max(
                    0,
                    stockModal.availableQuantity ??
                      (stockModal.godownStock ?? 0) + (stockModal.shopStock ?? 0),
                  )}
                </span>
              </div>

              {/* Two interactive sections: G and S */}
              {(() => {
                const totalAvail = Math.max(
                  0,
                  stockModal.availableQuantity ??
                    (stockModal.godownStock ?? 0) + (stockModal.shopStock ?? 0),
                );
                return (
                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-center">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-blue-600">
                        G — Godown
                      </div>
                      <div className="mt-2 flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={draftGodown <= 0}
                          onClick={() => updateGodownSplit(draftGodown - 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-blue-300 bg-white text-base font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={totalAvail}
                          step="any"
                          value={draftGodown}
                          onChange={(e) =>
                            updateGodownSplit(Number(e.target.value) || 0)
                          }
                          className="h-8 w-16 rounded border border-blue-300 bg-white px-1.5 text-center text-base font-bold text-blue-700 focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={draftGodown >= totalAvail}
                          onClick={() => updateGodownSplit(draftGodown + 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-blue-300 bg-white text-base font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">
                        S — Shop
                      </div>
                      <div className="mt-2 flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={draftShop <= 0}
                          onClick={() => updateShopSplit(draftShop - 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-emerald-300 bg-white text-base font-bold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={totalAvail}
                          step="any"
                          value={draftShop}
                          onChange={(e) =>
                            updateShopSplit(Number(e.target.value) || 0)
                          }
                          className="h-8 w-16 rounded border border-emerald-300 bg-white px-1.5 text-center text-base font-bold text-emerald-700 focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={draftShop >= totalAvail}
                          onClick={() => updateShopSplit(draftShop + 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-emerald-300 bg-white text-base font-bold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {transferError ? (
                <p className="text-[11px] font-medium text-red-600">
                  {transferError}
                </p>
              ) : transferring ? (
                <p className="text-right text-[11px] font-medium text-slate-500">
                  Saving...
                </p>
              ) : transferSaved ? (
                <p className="text-right text-[11px] font-medium text-emerald-600">
                  Saved
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Item"
        message="Are you sure you want to delete this item?"
        highlightText={deleteTarget?.name || undefined}
        subMessage="This action cannot be undone."
        confirmLabel={deletingId ? "Deleting..." : "Delete"}
        cancelLabel="Cancel"
        variant="danger"
        loading={Boolean(deletingId)}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
