"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { sortItemsBySide } from "@/utils/itemOrder";
import SearchableSelect from "@/components/SearchableSelect";
import NumberInput from "@/components/NumberInput";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import ManageStockModal from "@/components/ManageStockModal";
import { useAuth } from "@/components/AuthContext";

interface CustomerOption {
  _id: number;
  name: string;
  mobile?: string;
  address?: string;
  gstNo?: string;
}

interface ReferredByOption {
  _id: number;
  name: string;
  mobile?: string;
}

interface CatalogItem {
  _id: number;
  name: string;
  type?: string;
  uom?: { _id?: number; name?: string; shortName?: string } | string;
  salesPrice?: number;
  salePrice?: number;
  wholesalePrice?: number;
  openingStock?: number;
  availableQuantity?: number;
  godownStock?: number;
  shopStock?: number;
}

interface QuotationLine {
  item?: number;
  itemName: string;
  cuttingSize: string;
  description: string;
  height: number;
  width: number;
  area: number;
  fromGodown: number;
  fromShop: number;
  quantity: number;
  uom: string;
  unitPrice: number;
  wholesalePrice: number;
  netPrice: number;
}

// Small inline field-error label
function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mt-0.5 text-[9.5px] font-bold uppercase text-[#dc2626]">
      {message}
    </div>
  );
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function calcLine(line: QuotationLine, recalcArea: boolean, itemType?: string): QuotationLine {
  const height = Number(line.height) || 0;
  const width = Number(line.width) || 0;
  const isService = String(itemType || "").toUpperCase() === "SERVICE";
  const area =
    recalcArea && height > 0 && width > 0
      ? isService
        ? round2((height * width) / 12)
        : round2((height * width) / 144)
      : Number(line.area) || 0;
  const fromGodown = Number(line.fromGodown) || 0;
  const fromShop = Number(line.fromShop) || 0;
  const quantity = Number(line.quantity) || 0;
  const unitPrice = Number(line.unitPrice) || 0;
  const netPrice = round2((area > 0 ? area : 1) * quantity * unitPrice);
  return { ...line, height, width, area, fromGodown, fromShop, quantity, unitPrice, netPrice };
}

function emptyLine(): QuotationLine {
  return {
    itemName: "",
    cuttingSize: "",
    description: "",
    height: 0,
    width: 0,
    area: 0,
    fromGodown: 0,
    fromShop: 0,
    quantity: 0,
    uom: "",
    unitPrice: 0,
    wholesalePrice: 0,
    netPrice: 0,
  };
}

const DEFAULT_BODY =
  "GOOD DAY. WITH REFERENCE TO THE ENQUIRY, WE DO HEREBY SUBMIT OUR PROPOSAL AS FOLLOWING AND PLEASE DO REVERT BACK AT THE EARLIEST.";
const DEFAULT_TERMS =
  "1. MINIMUM 50% AMOUNT ACCEPTABLE FOR ORDER CONFIRMATION AND THE REST BALANCE PAY BEFORE DELIVERY.\n2. GST WILL BE EXTRA AS APPLICABLE AT THE TIME OF INVOICE.\n3. TRANSPORTATION CHARGES ARE NOT INCLUDED IN THE ABOVE PRICE.\n4. DELIVERY AT CUSTOMER OWN RISK.";

function AddOrEditSalesQuotationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit") || "";
  const { user } = useAuth();
  const isGodownEmployee =
    String(user?.employeeType || "").toUpperCase() === "GODOWN";
  const [stockModalItem, setStockModalItem] = useState<CatalogItem | null>(null);

  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [referrers, setReferrers] = useState<ReferredByOption[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);

  const [referredById, setReferredById] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [creatingNewCustomer, setCreatingNewCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerType, setNewCustomerType] = useState<"" | "CASH" | "CREDIT">("");
  const [contact, setContact] = useState("");
  const [contactDropdownOpen, setContactDropdownOpen] = useState(false);
  const contactWrapperRef = useRef<HTMLDivElement>(null);
  const [gstNo, setGstNo] = useState("");
  const [address, setAddress] = useState("");
  const [quotationDate, setQuotationDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [quotationBody, setQuotationBody] = useState(DEFAULT_BODY);
  const [quotationTerms, setQuotationTerms] = useState(DEFAULT_TERMS);

  const [lines, setLines] = useState<QuotationLine[]>([emptyLine()]);
  const [discount, setDiscount] = useState(0);
  const [shippingCharge, setShippingCharge] = useState(0);
  const [extraCharge, setExtraCharge] = useState(0);

  const [loadingEdit, setLoadingEdit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearLineErrors() {
    setFieldErrors((prev) => {
      const next: Record<string, string> = {};
      for (const k in prev) if (!k.startsWith("line_")) next[k] = prev[k];
      return next;
    });
  }

  useEffect(() => {
    const now = new Date();
    const plus7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!editId) {
      setQuotationDate(fmt(now));
      setDueDate(fmt(plus7));
    }

    const headers = getClientAuthHeaders();
    Promise.all([
      fetch("/api/customers?limit=all&fields=name,mobile,address,gstNo", { headers }).then((r) =>
        r.ok ? r.json() : { data: [] },
      ),
      fetch("/api/referred-by?limit=all&fields=name,mobile", { headers }).then((r) =>
        r.ok ? r.json() : { data: [] },
      ),
      fetch(
        "/api/items?limit=all&populate=1&withStock=1&fields=name,type,uom,salesPrice,wholesalePrice,openingStock,shopStock",
        { headers },
      ).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([custJson, refJson, itemJson]) => {
        setCustomers(Array.isArray(custJson.data) ? custJson.data : []);
        setReferrers(Array.isArray(refJson.data) ? refJson.data : []);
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
        const res = await fetch(`/api/sales-quotations/${editId}`, {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load quotation");
        if (!active) return;

        setReferredById(
          json.referredBy && typeof json.referredBy === "object"
            ? String(json.referredBy._id ?? "")
            : json.referredBy
              ? String(json.referredBy)
              : "",
        );
        setCustomerId(
          json.customer && typeof json.customer === "object"
            ? String(json.customer._id ?? "")
            : json.customer
              ? String(json.customer)
              : "",
        );
        setContact(json.customerMobile || "");
        setGstNo(json.gstNo || "");
        setAddress(json.address || "");
        setQuotationDate(json.quotationDate ? String(json.quotationDate).slice(0, 10) : "");
        setDueDate(json.dueDate ? String(json.dueDate).slice(0, 10) : "");
        setQuotationBody(json.body || DEFAULT_BODY);
        setQuotationTerms(json.terms || DEFAULT_TERMS);
        setDiscount(Number(json.discount) || 0);
        setShippingCharge(Number(json.shippingCharge) || 0);
        setExtraCharge(Number(json.extraCharge) || 0);

        const mappedLines: QuotationLine[] = Array.isArray(json.items)
          ? json.items.map((it: Record<string, unknown>) => {
              const rawQty = Number(it.quantity) || 0;
              let fg = Number(it.fromGodown) || 0;
              let fs = Number(it.fromShop) || 0;
              if (!fg && !fs && rawQty > 0) fg = rawQty;
              return calcLine(
                {
                  item:
                    it.item && typeof it.item === "object"
                      ? Number((it.item as { _id?: number })._id)
                      : it.item
                        ? Number(it.item)
                        : undefined,
                  itemName: String(it.itemName || ""),
                  cuttingSize: String(it.cuttingSize || ""),
                  description: String(it.description || ""),
                  height: Number(it.height) || 0,
                  width: Number(it.width) || 0,
                  area: Number(it.area) || 0,
                  fromGodown: fg,
                  fromShop: fs,
                  quantity: fg + fs,
                  uom: String(it.uom || ""),
                  unitPrice: Number(it.unitPrice) || 0,
                  wholesalePrice: Number(it.wholesalePrice) || 0,
                  netPrice: Number(it.netPrice) || 0,
                },
                false,
              );
            })
          : [];
        setLines(mappedLines.length > 0 ? mappedLines : [emptyLine()]);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load quotation");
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

  function handleCustomerChange(val: string) {
    setCreatingNewCustomer(false);
    setNewCustomerName("");
    setNewCustomerType("");
    setCustomerId(val);
    const found = customers.find((c) => String(c._id) === val);
    if (found) {
      setContact(found.mobile || "");
      setAddress(found.address || "");
      setGstNo(found.gstNo || "");
    }
  }

  const contactQuery = contact.trim().toLowerCase();
  const contactSuggestions =
    contactQuery.length >= 1
      ? customers
          .filter((c) => (c.mobile || "").toLowerCase().includes(contactQuery))
          .slice(0, 15)
      : [];

  function handleSelectContactCustomer(found: CustomerOption) {
    setCreatingNewCustomer(false);
    setNewCustomerName("");
    setNewCustomerType("");
    setCustomerId(String(found._id));
    setContact(found.mobile || "");
    setAddress(found.address || "");
    setGstNo(found.gstNo || "");
    setContactDropdownOpen(false);
    setFieldErrors((prev) => {
      const n = { ...prev };
      delete n.customer;
      delete n.newCustomerName;
      delete n.newCustomerType;
      return n;
    });
  }

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        contactWrapperRef.current &&
        !contactWrapperRef.current.contains(e.target as Node)
      ) {
        setContactDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function updateLine(idx: number, patch: Partial<QuotationLine>, recalcArea = false) {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const merged = { ...l, ...patch };
        const matchedItem = catalogItems.find(
          (c) => (merged.item ? c._id === merged.item : false) || c.name === merged.itemName,
        );
        return calcLine(merged, recalcArea, matchedItem?.type);
      }),
    );
  }

  function handleItemSelect(idx: number, itemName: string) {
    const found = catalogItems.find((c) => c.name === itemName);
    const hasDimensions = Boolean(lines[idx]?.height || lines[idx]?.width);
    if (found) {
      const uomLabel =
        found.uom && typeof found.uom === "object"
          ? found.uom.shortName || found.uom.name || ""
          : String(found.uom || "");
      updateLine(
        idx,
        {
          item: found._id,
          itemName: found.name,
          uom: uomLabel,
          unitPrice: Number(found.salesPrice ?? found.salePrice) || 0,
          wholesalePrice: Number(found.wholesalePrice) || 0,
        },
        hasDimensions,
      );
    } else {
      updateLine(idx, { item: undefined, itemName }, hasDimensions);
    }
    // clear this line's item error on select
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[`line_${idx}_item`];
      return next;
    });
  }

  const grandTotal = round2(lines.reduce((s, l) => s + (Number(l.netPrice) || 0), 0));
  const payableAmount = round2(grandTotal - discount + shippingCharge + extraCharge);
  const hasOutOfStock = lines.some((line) => {
    const matchedItem = catalogItems.find(
      (c) => (line.item ? c._id === line.item : false) || c.name === line.itemName,
    );
    const isAccessories =
      String(matchedItem?.type || "").toUpperCase() === "ACCESSORIES";
    const gAvail = matchedItem?.godownStock ?? 0;
    const sAvail = matchedItem?.shopStock ?? 0;
    const activeBucketAvail = isGodownEmployee ? gAvail : sAvail;
    return isAccessories && line.quantity > 0 && line.quantity > activeBucketAvail;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (hasOutOfStock) return;
    setError(null);

    // ── validation ──
    const errs: Record<string, string> = {};
    if (creatingNewCustomer) {
      if (!newCustomerName.trim()) errs.newCustomerName = "Customer Name is required";
      if (!newCustomerType) errs.newCustomerType = "Type is required";
    } else if (!customerId) {
      errs.customer = "Customer is required";
    }
    lines.forEach((l, i) => {
      if (!l.itemName && !l.item) errs[`line_${i}_item`] = "Item required";
    });
    if (lines.every((l) => !l.itemName && !l.item)) {
      errs.customer = errs.customer || "";
      setError("Please select at least one Item.");
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (!error) setError("Please fix the highlighted fields.");
      return;
    }
    if (lines.some((l) => (l.itemName || l.item) && Number(l.quantity) <= 0)) {
      setError("Please enter Qty greater than 0 for all selected items.");
      return;
    }

    setSubmitting(true);
    try {
      const refObj = referrers.find((r) => String(r._id) === referredById);
      const custObj = customers.find((c) => String(c._id) === customerId);

      const payload = {
        ...(referredById
          ? { referredBy: Number(referredById), referredByName: refObj?.name }
          : {}),
        ...(creatingNewCustomer
          ? {
              customerName: newCustomerName.trim().toUpperCase(),
              customerType: newCustomerType || "CASH",
            }
          : {
              customer: Number(customerId),
              customerName: custObj?.name,
            }),
        customerMobile: contact.trim(),
        gstNo: gstNo.trim(),
        address: address.trim(),
        quotationDate: quotationDate || undefined,
        dueDate: dueDate || undefined,
        body: quotationBody,
        terms: quotationTerms,
        discount: Number(discount) || 0,
        shippingCharge: Number(shippingCharge) || 0,
        extraCharge: Number(extraCharge) || 0,
        items: lines
          .filter((l) => l.itemName || l.item)
          .map((l) => {
            const qty = Number(l.quantity) || 0;
            return {
              ...(l.item ? { item: l.item } : {}),
              itemName: l.itemName,
              cuttingSize: l.cuttingSize,
              description: l.description,
              height: Number(l.height) || 0,
              width: Number(l.width) || 0,
              area: Number(l.area) || 0,
              fromGodown: isGodownEmployee ? qty : 0,
              fromShop: isGodownEmployee ? 0 : qty,
              quantity: qty,
              uom: l.uom,
              unitPrice: Number(l.unitPrice) || 0,
              wholesalePrice: Number(l.wholesalePrice) || 0,
            };
          }),
      };

      const url = editId ? `/api/sales-quotations/${editId}` : "/api/sales-quotations";
      const method = editId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...getClientAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to create quotation");

      router.push("/section/sales/quotations");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create quotation");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        {editId ? "Edit Sales Quotation" : "Add Sales Quotation"}
      </h1>

      {loadingEdit && <div className="mb-4 text-xs text-slate-500">Loading quotation...</div>}

      {error && (
        <div className="mb-5 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Top Form Grid */}
        <div className="grid grid-cols-1 gap-x-8 gap-y-3.5 lg:grid-cols-12">
          {/* Referred By */}
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">Referred By</label>
            <div className="col-span-8">
              <SearchableSelect
                value={referredById}
                onChange={setReferredById}
                options={[
                  { value: "", label: "SELECT REFERRED BY" },
                  ...referrers.map((r) => ({ value: String(r._id), label: r.name })),
                ]}
                placeholder="SELECT REFERRED BY"
                searchPlaceholder="Search referred by..."
              />
            </div>
          </div>
          <div className="hidden lg:col-span-6 lg:block" />

          {/* Customer */}
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Customer <span className="text-red-500">*</span>
            </label>
            <div className="col-span-8">
              <SearchableSelect
                value={customerId}
                onChange={(val) => {
                  handleCustomerChange(val);
                  setFieldErrors((prev) => {
                    const n = { ...prev };
                    delete n.customer;
                    return n;
                  });
                }}
                options={customers.map((c) => ({
                  value: String(c._id),
                  label: `${c.name}${c.mobile ? ` (${c.mobile})` : ""}`,
                }))}
                placeholder="SELECT CUSTOMER"
                searchPlaceholder="Search customer..."
                className={fieldErrors.customer ? "border-red-400" : ""}
                footerAction={{
                  label: "Create new Customer",
                  onClick: () => {
                    setCreatingNewCustomer(true);
                    setCustomerId("");
                    setContact("");
                    setAddress("");
                    setGstNo("");
                    setFieldErrors((prev) => {
                      const n = { ...prev };
                      delete n.customer;
                      return n;
                    });
                  },
                }}
              />
              <FieldError message={fieldErrors.customer} />
            </div>
          </div>

          {/* Contact & GST NO */}
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">Contact</label>
            <div ref={contactWrapperRef} className="relative col-span-8">
              <input
                type="text"
                value={contact}
                onFocus={() => setContactDropdownOpen(true)}
                onChange={(e) => {
                  setContact(e.target.value);
                  setContactDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setContactDropdownOpen(false);
                }}
                placeholder="CUSTOMER CONTACT"
                autoComplete="off"
                className="h-9 w-full rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
              />
              {contactDropdownOpen && contactSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded border border-slate-200 bg-white shadow-lg">
                  {contactSuggestions.map((c) => (
                    <button
                      key={c._id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectContactCustomer(c);
                      }}
                      className="flex w-full flex-col border-b border-slate-100 px-3 py-1.5 text-left transition-colors last:border-b-0 hover:bg-[#f3efff]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-slate-900">
                          {c.mobile}
                        </span>
                        <span className="truncate text-[11px] font-semibold uppercase text-[#6d3bd6]">
                          {c.name}
                        </span>
                      </div>
                      {(c.address || c.gstNo) && (
                        <span className="truncate text-[10px] text-slate-500">
                          {[c.address, c.gstNo ? `GST: ${c.gstNo}` : ""]
                            .filter(Boolean)
                            .join(" • ")}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">GST NO.</label>
            <input
              type="text"
              value={gstNo}
              onChange={(e) => setGstNo(e.target.value)}
              placeholder="GST NO."
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>

          {creatingNewCustomer && (
            <>
              <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
                <label className="col-span-4 text-[12px] font-medium text-slate-700">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <div className="col-span-8">
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => {
                      setNewCustomerName(e.target.value);
                      setFieldErrors((prev) => {
                        const n = { ...prev };
                        delete n.newCustomerName;
                        return n;
                      });
                    }}
                    placeholder="CUSTOMER NAME"
                    className={`h-9 w-full rounded border bg-white px-3 text-[12px] uppercase text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none ${
                      fieldErrors.newCustomerName ? "border-red-400" : "border-slate-200"
                    }`}
                  />
                  <FieldError message={fieldErrors.newCustomerName} />
                </div>
              </div>
              <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
                <label className="col-span-3 text-[12px] font-medium text-slate-700">
                  Type <span className="text-red-500">*</span>
                </label>
                <div className="col-span-9">
                  <select
                    value={newCustomerType}
                    onChange={(e) => {
                      setNewCustomerType(e.target.value as "" | "CASH" | "CREDIT");
                      setFieldErrors((prev) => {
                        const n = { ...prev };
                        delete n.newCustomerType;
                        return n;
                      });
                    }}
                    className={`h-9 w-full rounded border bg-white px-3 text-[12px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none ${
                      fieldErrors.newCustomerType ? "border-red-400" : "border-slate-200"
                    }`}
                  >
                    <option value="">SELECT TYPE</option>
                    <option value="CASH">CASH</option>
                    <option value="CREDIT">CREDIT</option>
                  </select>
                  <FieldError message={fieldErrors.newCustomerType} />
                </div>
              </div>
            </>
          )}

          {/* Address, Quotation Date, Due Date */}
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="ADDRESS"
              className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Quotation Date <span className="text-red-500">*</span>
            </label>
            <div className="col-span-8">
              <PremiumDatePicker
                value={quotationDate}
                onChange={setQuotationDate}
                placeholder="QUOTATION DATE"
                ariaLabel="Quotation Date"
                headerLabel="Quotation Date"
                rangeStart={quotationDate}
                rangeEnd={dueDate}
                className="w-full"
              />
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Due Date <span className="text-red-500">*</span>
            </label>
            <div className="col-span-8">
              <PremiumDatePicker
                value={dueDate}
                onChange={setDueDate}
                placeholder="DUE DATE"
                ariaLabel="Due Date"
                headerLabel="Due Date"
                rangeStart={quotationDate}
                rangeEnd={dueDate}
                className="w-full"
              />
            </div>
          </div>

          {/* Quotation Body & Terms */}
          <div className="grid grid-cols-12 items-start gap-3 lg:col-span-6">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">Quotation Body</label>
            <textarea
              rows={4}
              value={quotationBody}
              onChange={(e) => setQuotationBody(e.target.value)}
              className="col-span-8 rounded border border-slate-200 bg-white p-2.5 text-[11.5px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-12 items-start gap-3 lg:col-span-6">
            <label className="col-span-3 pt-2 text-[12px] font-medium text-slate-700">Quotation Terms</label>
            <textarea
              rows={4}
              value={quotationTerms}
              onChange={(e) => setQuotationTerms(e.target.value)}
              className="col-span-9 rounded border border-slate-200 bg-white p-2.5 text-[11.5px] text-slate-800 focus:border-[#6d3bd6] focus:outline-none"
            />
          </div>
        </div>

        {/* Items Table */}
        <div className="overflow-x-auto border border-slate-200">
          <table className="w-full min-w-[1124px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-[10px] font-bold uppercase tracking-wide text-slate-800">
                <th className="w-52 border-r border-slate-200 px-2.5 py-2.5 text-center">ITEM NAME <span className="text-red-500">*</span></th>
                <th className="w-36 border-r border-slate-200 px-2.5 py-2.5 text-center">CUTTING SIZE /IMEI NO</th>
                <th className="w-32 border-r border-slate-200 px-2.5 py-2.5 text-center">DESCRIPTION</th>
                <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">HEIGHT</th>
                <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">WIDTH</th>
                <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">AREA</th>
                <th className="w-28 border-r border-slate-200 px-2 py-2.5 text-center">QTY</th>
                <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">UOM</th>
                <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">UNIT PRICE</th>
                <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">WHOLESALE PRICE</th>
                <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">NET PRICE</th>
                <th className="w-20 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
              {lines.map((line, idx) => {
                const matchedItem = catalogItems.find(
                  (c) => (line.item ? c._id === line.item : false) || c.name === line.itemName,
                );
                const isAccessories =
                  String(matchedItem?.type || "").toUpperCase() === "ACCESSORIES";
                const gAvail = matchedItem?.godownStock ?? 0;
                const sAvail = matchedItem?.shopStock ?? 0;
                const totalAvail =
                  matchedItem?.availableQuantity ??
                  matchedItem?.openingStock ??
                  gAvail + sAvail;
                const activeBucketAvail = isGodownEmployee ? gAvail : sAvail;
                const isOutOfStock =
                  isAccessories && line.quantity > 0 && line.quantity > activeBucketAvail;
                return (
                  <tr key={idx}>
                    {/* ITEM */}
                    <td className="border-r border-slate-200 p-1.5">
                      <SearchableSelect
                        value={line.itemName}
                        onChange={(val) => handleItemSelect(idx, val)}
                        options={catalogItems.map((c) => ({ value: c.name, label: c.name }))}
                        placeholder="SELECT ITEMS"
                        searchPlaceholder="Search item..."
                        className={fieldErrors[`line_${idx}_item`] ? "h-8 border-red-400" : "h-8 border-transparent"}
                      />
                      <FieldError message={fieldErrors[`line_${idx}_item`]} />
                    </td>
                    {/* CUTTING SIZE */}
                    <td className="border-r border-slate-200 p-1.5">
                      <input type="text" value={line.cuttingSize}
                        onChange={(e) => updateLine(idx, { cuttingSize: e.target.value })}
                        className="h-8 w-full px-2 text-[12px] focus:outline-none" />
                    </td>
                    {/* DESCRIPTION */}
                    <td className="border-r border-slate-200 p-1.5">
                      <input type="text" value={line.description}
                        onChange={(e) => updateLine(idx, { description: e.target.value })}
                        className="h-8 w-full px-2 text-[12px] focus:outline-none" />
                    </td>
                    {/* HEIGHT */}
                    <td className="border-r border-slate-200 p-1.5">
                      <NumberInput value={line.height}
                        onValueChange={(val) => updateLine(idx, { height: val }, true)}
                        className="h-8 w-full px-1.5 text-[12px] focus:outline-none" />
                    </td>
                    {/* WIDTH */}
                    <td className="border-r border-slate-200 p-1.5">
                      <NumberInput value={line.width}
                        onValueChange={(val) => updateLine(idx, { width: val }, true)}
                        className="h-8 w-full px-1.5 text-[12px] focus:outline-none" />
                    </td>
                    {/* AREA */}
                    <td className="border-r border-slate-200 p-1.5">
                      <NumberInput blankZero={false} value={line.area}
                        onValueChange={(val) => updateLine(idx, { area: val }, false)}
                        className="h-8 w-full px-1.5 text-[12px] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                    </td>
                    {/* QTY */}
                    <td className="border-r border-slate-200 p-1.5">
                      <div className="flex flex-col gap-1">
                        <NumberInput
                          min={1}
                          value={line.quantity}
                          placeholder="0"
                          onValueChange={(val) =>
                            updateLine(idx, {
                              quantity: val,
                              fromGodown: isGodownEmployee ? val : 0,
                              fromShop: isGodownEmployee ? 0 : val,
                            })
                          }
                          className={`h-8 w-full px-1.5 text-[12px] focus:outline-none ${
                            line.quantity <= 0 || isOutOfStock ? "bg-[#f8d7da]" : "bg-white"
                          }`}
                        />
                        {matchedItem && (
                          <div className="text-center text-[9.5px] leading-tight text-slate-600">
                            {isAccessories ? (
                              <>
                                <div className="font-semibold">
                                  <span className={isGodownEmployee ? "text-blue-700" : "text-slate-500"}>
                                    G:{gAvail}
                                  </span>
                                  {" | "}
                                  <span className={!isGodownEmployee ? "text-emerald-700" : "text-slate-500"}>
                                    S:{sAvail}
                                  </span>
                                </div>
                                <div className="text-[9px] text-slate-500">
                                  Total: {totalAvail}
                                </div>
                              </>
                            ) : (
                              <div className="text-[9px] text-slate-500">
                                Total: {totalAvail}
                              </div>
                            )}
                          </div>
                        )}
                        {line.quantity <= 0 ? (
                          <div className="text-center text-[9px] font-bold uppercase text-[#dc2626]">
                            REQUIRED
                          </div>
                        ) : isOutOfStock ? (
                          <div className="text-center text-[9px] font-bold uppercase text-[#dc2626]">
                            OUT OF STOCK ({isGodownEmployee ? `G:${gAvail}` : `S:${sAvail}`})
                          </div>
                        ) : null}
                        {matchedItem && isAccessories && (
                          <button
                            type="button"
                            onClick={() => setStockModalItem(matchedItem)}
                            className="mx-auto rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-blue-700 hover:bg-blue-100"
                          >
                            Transfer G⇄S
                          </button>
                        )}
                      </div>
                    </td>
                    {/* UOM */}
                    <td className="border-r border-slate-200 p-1.5">
                      <input type="text" value={line.uom}
                        onChange={(e) => updateLine(idx, { uom: e.target.value })}
                        className="h-8 w-full px-1.5 text-[12px] focus:outline-none" />
                    </td>
                    {/* UNIT PRICE */}
                    <td className="border-r border-slate-200 p-1.5">
                      <NumberInput value={line.unitPrice}
                        onValueChange={(val) => updateLine(idx, { unitPrice: val })}
                        className="h-8 w-full px-1.5 text-[12px] focus:outline-none" />
                    </td>
                    {/* WHOLESALE */}
                    <td className="border-r border-slate-200 bg-slate-200/60 px-2.5 py-2">{line.wholesalePrice}</td>
                    {/* NET */}
                    <td className="border-r border-slate-200 bg-[#d1e7dd] px-2.5 py-2 font-medium text-slate-900">{line.netPrice}</td>
                    {/* ACTIONS */}
                    <td className="px-2 py-1.5">
                      <div className="flex items-center justify-center gap-1.5">
                        <button type="button" disabled={lines.length <= 1}
                          onClick={() => {
                            setLines((prev) => prev.filter((_, i) => i !== idx));
                            clearLineErrors();
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#dc2626] text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40">−</button>
                        <button type="button"
                          onClick={() =>
                            setLines((prev) => [
                              ...prev.slice(0, idx + 1),
                              calcLine({ ...line, description: "", height: 0, width: 0, area: 0, fromGodown: 0, fromShop: 0 }, false),
                              ...prev.slice(idx + 1),
                            ])
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#2563eb] text-sm font-bold text-white hover:bg-blue-700">+</button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Totals */}
              <tr>
                <td colSpan={10} className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-semibold uppercase text-slate-700">TOTAL</td>
                <td colSpan={2} className="bg-slate-200/50 px-3 py-2 font-medium">{grandTotal}</td>
              </tr>
              <tr>
                <td colSpan={10} className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700">DISCOUNT</td>
                <td colSpan={2} className="px-2 py-1">
                  <NumberInput value={discount} onValueChange={setDiscount} placeholder="DISCOUNT" className="h-7 w-full px-1 text-[12px] focus:outline-none" />
                </td>
              </tr>
              <tr>
                <td colSpan={10} className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700">SHIPPING CHARGE</td>
                <td colSpan={2} className="px-2 py-1">
                  <NumberInput value={shippingCharge} onValueChange={setShippingCharge} placeholder="SHIPPING CHARGE" className="h-7 w-full px-1 text-[12px] focus:outline-none" />
                </td>
              </tr>
              <tr>
                <td colSpan={10} className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700">EXTRA CHARGE</td>
                <td colSpan={2} className="px-2 py-1">
                  <NumberInput value={extraCharge} onValueChange={setExtraCharge} placeholder="EXTRA CHARGE" className="h-7 w-full px-1 text-[12px] focus:outline-none" />
                </td>
              </tr>
              <tr>
                <td colSpan={10} className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-bold uppercase text-slate-900">PAYABLE AMOUNT</td>
                <td colSpan={2} className="bg-slate-200/50 px-3 py-2 font-bold">{payableAmount}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={submitting || hasOutOfStock}
            className="w-full max-w-[260px] rounded bg-[#6d3bd6] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#5c2ec2] disabled:cursor-not-allowed disabled:opacity-60">
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>

      <ManageStockModal
        item={stockModalItem}
        onClose={() => setStockModalItem(null)}
        onUpdated={(itemId, nextShop, nextGodown) =>
          setCatalogItems((prev) =>
            prev.map((c) =>
              c._id === itemId
                ? { ...c, shopStock: nextShop, godownStock: nextGodown }
                : c,
            ),
          )
        }
      />
    </div>
  );
}

export default function AddSalesQuotationPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white px-5 py-6 text-sm text-slate-500 sm:px-8">Loading Sales Quotation...</div>
      }
    >
      <AddOrEditSalesQuotationContent />
    </Suspense>
  );
}