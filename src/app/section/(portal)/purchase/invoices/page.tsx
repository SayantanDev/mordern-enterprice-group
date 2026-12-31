"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { sortItemsBySide } from "@/utils/itemOrder";
import SearchableSelect from "@/components/SearchableSelect";
import NumberInput from "@/components/NumberInput";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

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

function AddOrEditPurchaseInvoiceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit") || "";

  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([emptyLine()]);

  const [loadingEdit, setLoadingEdit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (!editId) {
      setPurchaseDate(todayStr);
      setReceivedDate(todayStr);
    }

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
        setCatalogItems(sortItemsBySide(Array.isArray(itemJson.data) ? itemJson.data : []));
      })
      .catch(() => {});
  }, [editId]);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    async function loadExisting() {
      setLoadingEdit(true);
      setError(null);
      try {
        const res = await fetch(`/api/purchase-invoices/${editId}`, {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Failed to load purchase invoice");
        }
        if (!active) return;
        const supVal =
          json.supplier && typeof json.supplier === "object"
            ? String(json.supplier._id ?? "")
            : json.supplier
              ? String(json.supplier)
              : "";
        setSupplierId(supVal);
        setInvoiceRef(json.invoiceRef || "");
        setPurchaseDate(
          json.purchaseDate ? String(json.purchaseDate).slice(0, 10) : ""
        );
        setReceivedDate(
          json.receivedDate ? String(json.receivedDate).slice(0, 10) : ""
        );
        const loadedLines: PurchaseLine[] = Array.isArray(json.items)
          ? json.items.map((it: Record<string, unknown>) => {
              const qty = Number(it.quantity) || 1;
              const cost = Number(it.purchaseCost) || 0;
              return {
                item:
                  it.item && typeof it.item === "object"
                    ? Number((it.item as { _id?: number })._id)
                    : it.item
                      ? Number(it.item)
                      : undefined,
                itemName: String(it.itemName || ""),
                quantity: qty,
                purchaseCost: cost,
                totalAmount: round2(
                  it.totalAmount !== undefined ? Number(it.totalAmount) : qty * cost
                ),
              };
            })
          : [];
        setLines(loadedLines.length > 0 ? loadedLines : [emptyLine()]);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load purchase invoice"
          );
        }
      } finally {
        if (active) setLoadingEdit(false);
      }
    }
    loadExisting();
    return () => {
      active = false;
    };
  }, [editId]);

  function clearFieldErrors(...keys: string[]) {
    setFieldErrors((prev) => {
      if (!keys.some((k) => k in prev)) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  }

  function clearLineErrors() {
    setFieldErrors((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k !== "items" && !k.startsWith("line_")) next[k] = v;
      }
      return next;
    });
  }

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
    clearFieldErrors(
      "items",
      `line_${idx}_item`,
      `line_${idx}_qty`,
      `line_${idx}_cost`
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

  function validateForm(): {
    errors: Record<string, string>;
    firstField: string | null;
  } {
    const errors: Record<string, string> = {};
    let firstField: string | null = null;

    if (!supplierId) {
      errors.supplier = "Please select a supplier";
      firstField ||= "supplier";
    }
    if (!purchaseDate) {
      errors.purchaseDate = "Purchase Date is required";
      firstField ||= "purchaseDate";
    }

    const activeRows = lines
      .map((l, idx) => ({ l, idx }))
      .filter(({ l }) => Boolean(l.itemName || l.item));

    if (activeRows.length === 0) {
      errors.items = "Select at least one item before submitting";
      errors.line_0_item = "Select an item";
      firstField ||= "items";
    } else {
      for (const { l, idx } of activeRows) {
        if (!(Number(l.quantity) > 0)) {
          errors[`line_${idx}_qty`] = "Qty must be greater than 0";
          firstField ||= "items";
        }
        if (Number(l.purchaseCost) < 0) {
          errors[`line_${idx}_cost`] = "Cost cannot be negative";
          firstField ||= "items";
        }
      }
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.supplier) {
    validationIssues.push({
      field: "supplier",
      label: "Supplier",
      message: fieldErrors.supplier,
    });
  }
  if (fieldErrors.purchaseDate) {
    validationIssues.push({
      field: "purchaseDate",
      label: "Purchase Date",
      message: fieldErrors.purchaseDate,
    });
  }
  if (fieldErrors.items) {
    validationIssues.push({
      field: "items",
      label: "Items",
      message: fieldErrors.items,
    });
  }
  Object.entries(fieldErrors).forEach(([key, msg]) => {
    const match = /^line_(\d+)_(qty|cost)$/.exec(key);
    if (match) {
      validationIssues.push({
        field: key,
        label: `Row ${Number(match[1]) + 1}`,
        message: msg,
        targetField: "items",
      });
    }
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const { errors, firstField } = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const supObj = suppliers.find((s) => String(s._id) === supplierId);
      const url = editId
        ? `/api/purchase-invoices/${editId}`
        : "/api/purchase-invoices";
      const method = editId ? "PUT" : "POST";
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": idempotencyKey,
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
        {editId ? "Edit Purchase Invoice" : "Add Purchase Invoice"}
      </h1>

      {loadingEdit && (
        <div className="mb-4 text-xs text-slate-500">Loading purchase invoice...</div>
      )}

      <ValidationAlert
        className="mb-5"
        message={error}
        issues={validationIssues}
        onDismiss={() => {
          setError(null);
          setFieldErrors({});
        }}
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-2">
          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Supplier <span className="text-red-500">*</span>
            </label>
            <div data-validation-field="supplier" className="col-span-8">
              <SearchableSelect
                value={supplierId}
                onChange={(val) => {
                  setSupplierId(val);
                  clearFieldErrors("supplier");
                }}
                options={suppliers.map((s) => ({
                  value: String(s._id),
                  label: s.name,
                  keywords: s.mobile || "",
                }))}
                placeholder="SELECT SUPPLIER"
                searchPlaceholder="Search supplier..."
                invalid={Boolean(fieldErrors.supplier)}
              />
              <FieldError message={fieldErrors.supplier} />
            </div>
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
              className={`col-span-8 h-9 rounded border px-3 text-[12px] ${fieldControlClass(false)}`}
            />
          </div>

          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Purchase Date <span className="text-red-500">*</span>
            </label>
            <div data-validation-field="purchaseDate" className="col-span-8">
              <PremiumDatePicker
                value={purchaseDate}
                onChange={(val) => {
                  setPurchaseDate(val);
                  clearFieldErrors("purchaseDate");
                }}
                placeholder="PURCHASE DATE"
                ariaLabel="Purchase Date"
                headerLabel="Purchase Date"
                rangeStart={purchaseDate}
                rangeEnd={receivedDate}
                invalid={Boolean(fieldErrors.purchaseDate)}
                className="w-full"
              />
              <FieldError message={fieldErrors.purchaseDate} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Received Date
            </label>
            <div className="col-span-8">
              <PremiumDatePicker
                value={receivedDate}
                onChange={setReceivedDate}
                placeholder="RECEIVED DATE"
                ariaLabel="Received Date"
                headerLabel="Received Date"
                rangeStart={purchaseDate}
                rangeEnd={receivedDate}
                className="w-full"
              />
            </div>
          </div>
        </div>

        {/* Items Table */}
        <div
          data-validation-field="items"
          className={`overflow-x-auto rounded-lg border transition-colors ${
            fieldErrors.items
              ? "border-rose-300 ring-2 ring-rose-500/10"
              : "border-slate-200"
          }`}
        >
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
                    <SearchableSelect
                      value={line.itemName}
                      onChange={(val) => handleItemSelect(idx, val)}
                      options={catalogItems.map((c) => ({
                        value: c.name,
                        label: c.name,
                      }))}
                      placeholder="SELECT ITEMS"
                      searchPlaceholder="Search item..."
                      invalid={Boolean(fieldErrors[`line_${idx}_item`])}
                      className={
                        fieldErrors[`line_${idx}_item`] ? "" : "border-transparent"
                      }
                    />
                    <FieldError message={fieldErrors[`line_${idx}_item`]} />
                  </td>
                  <td className="border-r border-slate-200 p-1.5">
                    <NumberInput
                      min={1}
                      blankZero={false}
                      value={line.quantity}
                      onValueChange={(val) => updateLine(idx, { quantity: val })}
                      className={`h-9 w-full rounded border px-2 text-[12px] ${
                        fieldErrors[`line_${idx}_qty`]
                          ? fieldControlClass(true)
                          : "border-transparent focus:border-amber-500 focus:outline-none"
                      }`}
                    />
                    <FieldError message={fieldErrors[`line_${idx}_qty`]} />
                  </td>
                  <td className="border-r border-slate-200 p-1.5">
                    <NumberInput
                      value={line.purchaseCost}
                      onValueChange={(val) => updateLine(idx, { purchaseCost: val })}
                      className={`h-9 w-full rounded border px-2 text-[12px] ${
                        fieldErrors[`line_${idx}_cost`]
                          ? fieldControlClass(true)
                          : "border-transparent focus:border-amber-500 focus:outline-none"
                      }`}
                    />
                    <FieldError message={fieldErrors[`line_${idx}_cost`]} />
                  </td>
                  <td className="border-r border-slate-200 bg-slate-200/60 px-3 py-2 font-medium">
                    {line.totalAmount}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={lines.length <= 1}
                        onClick={() => {
                          setLines((prev) => prev.filter((_, i) => i !== idx));
                          clearLineErrors();
                        }}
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
            className="btn-add h-10 w-full max-w-[260px]"
          >
            {submitting
              ? editId
                ? "Updating..."
                : "Submitting..."
              : editId
                ? "Update Purchase"
                : "Submit Purchase"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AddPurchaseInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white px-5 py-6 text-sm text-slate-500 sm:px-8">
          Loading Purchase Invoice...
        </div>
      }
    >
      <AddOrEditPurchaseInvoiceContent />
    </Suspense>
  );
}
