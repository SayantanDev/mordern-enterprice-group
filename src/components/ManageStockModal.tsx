"use client";

import React, { useEffect, useRef, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";

export interface ManageStockItem {
  _id: number;
  name: string;
  availableQuantity?: number;
  openingStock?: number;
  godownStock?: number;
  shopStock?: number;
}

interface ManageStockModalProps {
  item: ManageStockItem | null;
  onClose: () => void;
  onUpdated?: (itemId: number, shopStock: number, godownStock: number) => void;
}

function roundStock(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export default function ManageStockModal({
  item,
  onClose,
  onUpdated,
}: ManageStockModalProps) {
  const [draftGodown, setDraftGodown] = useState(0);
  const [draftShop, setDraftShop] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!item) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const totalAvail = Math.max(
      0,
      item.availableQuantity ?? (item.godownStock ?? 0) + (item.shopStock ?? 0),
    );
    const s = Math.min(Math.max(0, item.shopStock ?? 0), totalAvail);
    const g = roundStock(Math.max(0, totalAvail - s));
    setDraftGodown(g);
    setDraftShop(s);
    setError(null);
    setSaved(false);
  }, [item]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  if (!item) return null;

  const totalAvail = Math.max(
    0,
    item.availableQuantity ?? (item.godownStock ?? 0) + (item.shopStock ?? 0),
  );

  function scheduleSave(itemId: number, nextShop: number, nextGodown: number) {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    setSaved(false);
    onUpdated?.(itemId, nextShop, nextGodown);
    saveTimerRef.current = window.setTimeout(async () => {
      setSaving(true);
      setError(null);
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
        setSaved(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Stock update failed");
      } finally {
        setSaving(false);
      }
    }, 200);
  }

  function updateGodown(nextG: number) {
    if (!item) return;
    const clampedG = Math.min(Math.max(0, roundStock(nextG)), totalAvail);
    const nextS = roundStock(totalAvail - clampedG);
    setDraftGodown(clampedG);
    setDraftShop(nextS);
    setError(null);
    scheduleSave(item._id, nextS, clampedG);
  }

  function updateShop(nextS: number) {
    if (!item) return;
    const clampedS = Math.min(Math.max(0, roundStock(nextS)), totalAvail);
    const nextG = roundStock(totalAvail - clampedS);
    setDraftShop(clampedS);
    setDraftGodown(nextG);
    setError(null);
    scheduleSave(item._id, clampedS, nextG);
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-none bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-900">Manage Stock</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="px-5 py-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold uppercase text-slate-700">
              {item.name}
            </p>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              Total Stock: {totalAvail}
            </span>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wide text-blue-600">
                G — Godown
              </div>
              <div className="mt-2 flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  disabled={draftGodown <= 0}
                  onClick={() => updateGodown(draftGodown - 1)}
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
                  onChange={(e) => updateGodown(Number(e.target.value) || 0)}
                  className="h-8 w-16 rounded border border-blue-300 bg-white px-1.5 text-center text-base font-bold text-blue-700 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={draftGodown >= totalAvail}
                  onClick={() => updateGodown(draftGodown + 1)}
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
                  onClick={() => updateShop(draftShop - 1)}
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
                  onChange={(e) => updateShop(Number(e.target.value) || 0)}
                  className="h-8 w-16 rounded border border-emerald-300 bg-white px-1.5 text-center text-base font-bold text-emerald-700 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={draftShop >= totalAvail}
                  onClick={() => updateShop(draftShop + 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-emerald-300 bg-white text-base font-bold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {error ? (
            <p className="text-[11px] font-medium text-red-600">{error}</p>
          ) : saving ? (
            <p className="text-right text-[11px] font-medium text-slate-500">
              Saving...
            </p>
          ) : saved ? (
            <p className="text-right text-[11px] font-medium text-emerald-600">
              Saved
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
