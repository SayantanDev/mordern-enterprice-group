"use client";

import React, { useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface Category {
  id: string;
  name: string;
}

export default function AddExpensePage() {
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  console.log("Selected Category ID:", categoryId);
  console.log("Entered Amount:", amount);
  console.log("Categories:", categories);

  // load category dropdown options
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/expense-categories", {
          headers: { ...getClientAuthHeaders() },
        });

        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json)
          ? json
          : (json.categories ?? json.data ?? []);
        console.log("api categories ", list);

        setCategories(
          list.map((c: any) => ({
            id: String(c.id ?? c._id),
            name: c.name ?? c.category_name ?? "",
          })),
        );
      } catch {
        /* ignore — dropdown just stays empty */
      }
    })();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!categoryId) {
      setError("Expense Category is required.");
      return;
    }
    if (!amount.trim() || Number(amount) <= 0) {
      setError("Please enter a valid amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          expense_cat_id: categoryId,
          expense_amount: Number(amount),
          expense_remarks: remarks.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add expense");

      setCategoryId("");
      setAmount("");
      setRemarks("");
      setSuccess("Expense added successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add expense");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Add Expense
      </h1>

      {error && (
        <div className="mb-5 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-5 rounded border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Row 1: Category + Amount */}
        <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-2">
          {/* Expense Category */}
          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[13px] font-medium text-slate-700">
              Expense Category <span className="text-red-500">*</span>
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="col-span-8 h-10 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none focus:ring-2 focus:ring-[#6d3bd6]/20"
            >
              <option value="">SELECT CATEGORY</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Amount */}
          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[13px] font-medium text-slate-700">
              Amount <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="EXPENSE AMOUNT"
              className="col-span-8 h-10 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none focus:ring-2 focus:ring-[#6d3bd6]/20"
            />
          </div>
        </div>

        {/* Row 2: Remarks (full width) */}
        <div className="grid grid-cols-12 items-center gap-3">
          <label className="col-span-4 text-[13px] font-medium text-slate-700 lg:col-span-2">
            Remarks
          </label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="EXPENSE REMARKS"
            className="col-span-8 h-10 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none focus:ring-2 focus:ring-[#6d3bd6]/20 lg:col-span-10"
          />
        </div>

        {/* Submit (right-aligned) */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full max-w-[300px] rounded bg-[#6d3bd6] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5c2ec2] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}
