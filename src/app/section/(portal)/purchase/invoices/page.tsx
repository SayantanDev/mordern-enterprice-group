"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface SupplierOption {
  _id: number;
  name: string;
  mobile?: string;
}

interface CatalogItem {
  _id: number;
  name: string;
  purchasePrice?: number;
}

interface PurchaseLine {
  item?: number;
  itemName: string;
  quantity: number;
  purchaseCost: number;
  totalAmount: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function emptyLine(): PurchaseLine {
  return {
    itemName: "",
    quantity: 1,
    purchaseCost: 0,
    totalAmount: 0,
  };
}

export default function AddPurchaseInvoicePage() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([emptyLine()]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setPurchaseDate(todayStr);
    setReceivedDate(todayStr);

    const headers = getClientAuthHeaders();
    Promise.all([
      fetch("/api/suppliers?limit=all&fields=name,mobile", { headers }).then((r) =>
        r.ok ? r.json() : { data: [] }
      ),
      fetch("/api/items?limit=all&fields=name,purchasePrice", { headers }).then((r) =>
        r.ok ? r.json() : { data: [] }
      ),
    ])
      .then(([supJson, itemJson]) => {
        setSuppliers(Array.isArray(supJson.data) ? supJson.data : []);
        setCatalogItems(Array.isArray(itemJson.data) ? itemJson.data : []);
      })
      .catch(() => {});
  }, []);

  function updateLine(idx: number, patch: Partial<PurchaseLine>) {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        const qty = Number(next.quantity) || 0;
        const cost = Number(next.purchaseCost) || 0;
        next.totalAmount = round2(qty * cost);
        return next;
      })
    );
  }

  function handleItemSelect(idx: number, itemName: string) {
    const found = catalogItems.find((c) => c.name === itemName);
    if (found) {
      updateLine(idx, {
        item: found._id,
        itemName: found.name,
        purchaseCost: Number(found.purchasePrice) || 0,
      });
    } else {
      updateLine(idx, { item: undefined, itemName });
    }
  }

  const grandTotal = round2(
    lines.reduce((s, l) => s + (Number(l.totalAmount) || 0), 0)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supplierId) {
      setError("Supplier is required.");
      return;
    }
    if (lines.every((l) => !l.itemName && !l.item)) {
      setError("Please select at least one Item.");
      return;
    }

    setSubmitting(true);
    try {
      const supObj = suppliers.find((s) => String(s._id) === supplierId);
      const res = await fetch("/api/purchase-invoices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          supplier: Number(supplierId),
          supplierName: supObj?.name,
          supplierMobile: supObj?.mobile,
          invoiceRef: invoiceRef.trim(),
          purchaseDate: purchaseDate || undefined,
          receivedDate: receivedDate || undefined,
          items: lines
            .filter((l) => l.itemName || l.item)
            .map((l) => ({
              ...(l.item ? { item: l.item } : {}),
              itemName: l.itemName,
              quantity: Number(l.quantity) || 1,
              purchaseCost: Number(l.purchaseCost) || 0,
            })),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add purchase invoice");

      router.push("/section/purchase/list-invoices");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add purchase invoice"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Add Purchase Invoice
      </h1>

      {error && (
        <div className="mb-5 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-2">
          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Supplier <span className="text-red-500">*</span>
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none"
            >
              <option value="">SELECT SUPPLIER</option>
              {suppliers.map((s) => (
                <option key={s._id} value={String(s._id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Invoice Ref No
            </label>
            <input
              type="text"
              value={invoiceRef}
              onChange={(e) => setInvoiceRef(e.target.value)}
              placeholder="INVOICE REF NO"
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Purchase Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Received Date
            </label>
            <input
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>
        </div>

        {/* Items Table */}
        <div className="overflow-x-auto border border-slate-200">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-[10px] font-bold uppercase tracking-wide text-slate-800">
                <th className="border-r border-slate-200 px-3 py-2.5 text-center">
                  ITEM NAME <span className="text-red-500">*</span>
                </th>
                <th className="w-36 border-r border-slate-200 px-3 py-2.5 text-center">
                  QTY <span className="text-red-500">*</span>
                </th>
                <th className="w-40 border-r border-slate-200 px-3 py-2.5 text-center">
                  PURCHASE COST
                </th>
                <th className="w-40 border-r border-slate-200 px-3 py-2.5 text-center">
                  TOTAL
                </th>
                <th className="w-24 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td className="border-r border-slate-200 p-1.5">
                    <select
                      value={line.itemName}
                      onChange={(e) => handleItemSelect(idx, e.target.value)}
                      className="h-9 w-full rounded bg-white px-2 text-[12px] focus:outline-none"
                    >
                      <option value="">SELECT ITEMS</option>
                      {catalogItems.map((c) => (
                        <option key={c._id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="border-r border-slate-200 p-1.5">
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={line.quantity}
                      onChange={(e) =>
                        updateLine(idx, { quantity: Number(e.target.value) })
                      }
                      className="h-9 w-full px-2 text-[12px] focus:outline-none"
                    />
                  </td>
                  <td className="border-r border-slate-200 p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={line.purchaseCost}
                      onChange={(e) =>
                        updateLine(idx, { purchaseCost: Number(e.target.value) })
                      }
                      className="h-9 w-full px-2 text-[12px] focus:outline-none"
                    />
                  </td>
                  <td className="border-r border-slate-200 bg-slate-200/60 px-3 py-2 font-medium">
                    {line.totalAmount}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={lines.length <= 1}
                        onClick={() =>
                          setLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#dc2626] text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) => [
                            ...prev.slice(0, idx + 1),
                            emptyLine(),
                            ...prev.slice(idx + 1),
                          ])
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#2563eb] text-sm font-bold text-white hover:bg-blue-700"
                      >
                        +
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              <tr>
                <td
                  colSpan={3}
                  className="border-r border-slate-200 px-3 py-2.5 text-right text-[11px] font-bold uppercase text-slate-800"
                >
                  GRAND TOTAL
                </td>
                <td colSpan={2} className="bg-slate-200/50 px-3 py-2.5 font-bold">
                  {grandTotal}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="w-full max-w-[260px] rounded bg-[#6d3bd6] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#5c2ec2] disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}
