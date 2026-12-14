"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import SearchableSelect from "@/components/SearchableSelect";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

interface MasterOption {
  _id: number;
  name: string;
  shortName?: string;
}

function AddItemContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit") || "";

  const [type, setType] = useState<"Product" | "Accessories" | "Service">("Product");
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [uom, setUom] = useState("");
  const [wholesalePrice, setWholesalePrice] = useState("");
  const [description, setDescription] = useState("");
  const [salesPrice, setSalesPrice] = useState("");

  const [categories, setCategories] = useState<MasterOption[]>([]);
  const [brands, setBrands] = useState<MasterOption[]>([]);
  const [uoms, setUoms] = useState<MasterOption[]>([]);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    async function loadMasters() {
      const headers = getClientAuthHeaders();
      try {
        const [catRes, brandRes, uomRes] = await Promise.all([
          fetch("/api/item-categories?limit=all", { headers }),
          fetch("/api/item-brands?limit=all", { headers }),
          fetch("/api/uoms?limit=all", { headers }),
        ]);
        const [catJson, brandJson, uomJson] = await Promise.all([
          catRes.json(),
          brandRes.json(),
          uomRes.json(),
        ]);
        if (!active) return;
        setCategories(Array.isArray(catJson.data) ? catJson.data : []);
        setBrands(Array.isArray(brandJson.data) ? brandJson.data : []);
        setUoms(Array.isArray(uomJson.data) ? uomJson.data : []);
      } catch {
        // Non-blocking
      }
    }
    loadMasters();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    async function loadItem() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/items/${editId}`, {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load item");
        if (!active) return;
        setType(json.type || "Product");
        setName(json.name || "");
        setSize(json.size || "");
        setCategory(
          json.category && typeof json.category === "object"
            ? String(json.category._id)
            : json.category
              ? String(json.category)
              : ""
        );
        setBrand(
          json.brand && typeof json.brand === "object"
            ? String(json.brand._id)
            : json.brand
              ? String(json.brand)
              : ""
        );
        setUom(
          json.uom && typeof json.uom === "object"
            ? String(json.uom._id)
            : json.uom
              ? String(json.uom)
              : ""
        );
        setWholesalePrice(
          json.wholesalePrice !== undefined ? String(json.wholesalePrice) : ""
        );
        setDescription(json.description || "");
        setSalesPrice(
          json.salesPrice !== undefined ? String(json.salesPrice) : ""
        );
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load item");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadItem();
    return () => {
      active = false;
    };
  }, [editId]);

  function validateForm() {
    const errors: Record<string, string> = {};
    let firstField: string | null = null;

    if (!name.trim()) {
      errors.name = "Item Name is required";
      firstField ||= "name";
    }
    if (!uom) {
      errors.uom = "Please select a Unit of Measure (UOM)";
      firstField ||= "uom";
    }
    if (wholesalePrice && Number(wholesalePrice) < 0) {
      errors.wholesalePrice = "Whole Sale Price cannot be negative";
      firstField ||= "wholesalePrice";
    }
    if (salesPrice && Number(salesPrice) < 0) {
      errors.salesPrice = "Sales Price cannot be negative";
      firstField ||= "salesPrice";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.name) {
    validationIssues.push({
      field: "name",
      label: "Item Name",
      message: fieldErrors.name,
    });
  }
  if (fieldErrors.uom) {
    validationIssues.push({
      field: "uom",
      label: "UOM",
      message: fieldErrors.uom,
    });
  }
  if (fieldErrors.wholesalePrice) {
    validationIssues.push({
      field: "wholesalePrice",
      label: "Whole Sale Price",
      message: fieldErrors.wholesalePrice,
    });
  }
  if (fieldErrors.salesPrice) {
    validationIssues.push({
      field: "salesPrice",
      label: "Sales Price",
      message: fieldErrors.salesPrice,
    });
  }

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
      const payload: Record<string, unknown> = {
        type,
        name: name.trim(),
        size: size.trim() || undefined,
        category: category ? Number(category) : undefined,
        brand: brand ? Number(brand) : undefined,
        uom: uom ? Number(uom) : undefined,
        wholesalePrice: wholesalePrice ? Number(wholesalePrice) : 0,
        description: description.trim() || undefined,
        salesPrice: salesPrice ? Number(salesPrice) : 0,
      };

      const url = editId ? `/api/items/${editId}` : "/api/items";
      const method = editId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed to save item (${res.status})`);
      }
      router.push("/section/items/list-items");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      <h1 className="mb-6 text-[26px] font-semibold tracking-tight text-slate-900">
        {editId ? "Edit Item" : "Add Items"}
      </h1>

      <ValidationAlert
        className="mb-4"
        message={error}
        issues={validationIssues}
        onDismiss={() => {
          setError(null);
          setFieldErrors({});
        }}
      />

      {loading ? (
        <div className="py-10 text-sm text-slate-500">Loading item details...</div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Item Type */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Item Type
            </label>
            <div className="col-span-12 flex flex-wrap items-center gap-6 md:col-span-10">
              {(["Product", "Accessories", "Service"] as const).map((t) => (
                <label
                  key={t}
                  className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-800"
                >
                  <input
                    type="radio"
                    name="itemType"
                    value={t}
                    checked={type === t}
                    onChange={() => setType(t)}
                    className="h-4 w-4 accent-[#2563eb]"
                  />
                  <span>{t}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Item Name + Item Size */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Item Name <span className="text-red-500">*</span>
            </label>
            <div className="col-span-12 md:col-span-4">
              <input
                data-validation-field="name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError("name");
                }}
                placeholder="ITEM NAME"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.name)
                )}`}
              />
              <FieldError message={fieldErrors.name} />
            </div>

            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Item Size
            </label>
            <div className="col-span-12 md:col-span-4">
              <input
                type="text"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder="ITEM SIZE"
                className="h-9 w-full rounded border border-slate-200 bg-[#edf59e] px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#5b4ce6] focus:outline-none"
              />
              <p className="mt-1 text-[10.5px] text-slate-500">
                (Height X Width) / Item Size
              </p>
            </div>
          </div>

          {/* Category */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Category
            </label>
            <div className="col-span-12 md:col-span-4">
              <SearchableSelect
                value={category}
                onChange={setCategory}
                options={[
                  { value: "", label: "SELECT CATEGORY" },
                  ...categories.map((c) => ({
                    value: String(c._id),
                    label: c.name,
                  })),
                ]}
                placeholder="SELECT CATEGORY"
                searchPlaceholder="Search category..."
              />
            </div>
          </div>

          {/* Brand */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Brand
            </label>
            <div className="col-span-12 md:col-span-4">
              <SearchableSelect
                value={brand}
                onChange={setBrand}
                options={[
                  { value: "", label: "SELECT BRAND" },
                  ...brands.map((b) => ({
                    value: String(b._id),
                    label: b.name,
                  })),
                ]}
                placeholder="SELECT BRAND"
                searchPlaceholder="Search brand..."
              />
            </div>
          </div>

          {/* UOM + Whole Sale Price */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              UOM <span className="text-red-500">*</span>
            </label>
            <div data-validation-field="uom" className="col-span-12 md:col-span-4">
              <SearchableSelect
                value={uom}
                onChange={(val) => {
                  setUom(val);
                  clearFieldError("uom");
                }}
                options={[
                  { value: "", label: "SELECT UOM" },
                  ...uoms.map((u) => ({
                    value: String(u._id),
                    label: u.shortName ? `${u.name} (${u.shortName})` : u.name,
                  })),
                ]}
                placeholder="SELECT UOM"
                searchPlaceholder="Search UOM..."
                invalid={Boolean(fieldErrors.uom)}
              />
              <FieldError message={fieldErrors.uom} />
            </div>

            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Whole Sale Price
            </label>
            <div className="col-span-12 md:col-span-4">
              <input
                data-validation-field="wholesalePrice"
                type="number"
                step="any"
                value={wholesalePrice}
                onChange={(e) => {
                  setWholesalePrice(e.target.value);
                  clearFieldError("wholesalePrice");
                }}
                placeholder="WHOLE SALE PRICE"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.wholesalePrice)
                )}`}
              />
              <FieldError message={fieldErrors.wholesalePrice} />
            </div>
          </div>

          {/* Description + Sales Price */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Description
            </label>
            <div className="col-span-12 md:col-span-4">
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="DESCRIPTION"
                className={`w-full rounded border px-3 py-2 text-[12px] ${fieldControlClass(false)}`}
              />
            </div>

            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Sales Price
            </label>
            <div className="col-span-12 md:col-span-4">
              <input
                data-validation-field="salesPrice"
                type="number"
                step="any"
                value={salesPrice}
                onChange={(e) => {
                  setSalesPrice(e.target.value);
                  clearFieldError("salesPrice");
                }}
                placeholder="SALES PRICE"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.salesPrice)
                )}`}
              />
              <FieldError message={fieldErrors.salesPrice} />
            </div>
          </div>

          {/* Submit */}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="btn-add h-10 min-w-[260px] px-6"
            >
              {submitting ? "Saving..." : editId ? "Update" : "Submit"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AddItemPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-140px)] bg-white p-6 text-sm text-slate-500">
          Loading Add Items...
        </div>
      }
    >
      <AddItemContent />
    </Suspense>
  );
}
