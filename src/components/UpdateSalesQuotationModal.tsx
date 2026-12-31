"use client";

import React, { useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { sortItemsBySide } from "@/utils/itemOrder";
import SearchableSelect from "@/components/SearchableSelect";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import { useAuth } from "@/components/AuthContext";
import { formatRealtimeNotice, useLiveRefresh } from "@/components/RealtimeProvider";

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
  uom?: string | { _id?: number; name?: string; shortName?: string };
  salesPrice?: number;
  salePrice?: number;
  wholesalePrice?: number;
}

interface EditableQuotationLine {
  _id?: string;
  item?: number;
  itemName: string;
  cuttingSize: string;
  description: string;
  height: number;
  width: number;
  area: number;
  quantity: number;
  uom: string;
  unitPrice: number;
  wholesalePrice: number;
  netPrice: number;
}

interface UpdateSalesQuotationModalProps {
  quotationId: string | null;
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string) => void;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toInputDate(val?: string | Date | null): string {
  if (!val) return "";
  if (typeof val === "string") {
    const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(val.trim());
    if (isoMatch) return isoMatch[1];
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function calcLine(
  line: EditableQuotationLine,
  recalcArea: boolean,
  itemType?: string
): EditableQuotationLine {
  const height = Number(line.height) || 0;
  const width = Number(line.width) || 0;
  const isService = String(itemType || "").toUpperCase() === "SERVICE";
  const area =
    recalcArea && height > 0 && width > 0
      ? isService
        ? round2((height * width) / 12)
        : round2((height * width) / 144)
      : Number(line.area) || 0;
  const quantity = Number(line.quantity) || 0;
  const unitPrice = Number(line.unitPrice) || 0;
  const netPrice = round2((area > 0 ? area : 1) * quantity * unitPrice);
  return { ...line, height, width, area, quantity, unitPrice, netPrice };
}

function emptyLine(): EditableQuotationLine {
  return {
    itemName: "",
    cuttingSize: "",
    description: "",
    height: 0,
    width: 0,
    area: 0,
    quantity: 1,
    uom: "",
    unitPrice: 0,
    wholesalePrice: 0,
    netPrice: 0,
  };
}

function getUomLabel(uom: CatalogItem["uom"]): string {
  if (!uom) return "";
  if (typeof uom === "string") return uom;
  return uom.shortName || uom.name || "";
}

export default function UpdateSalesQuotationModal({
  quotationId,
  onClose,
  onSaved,
  onToast,
}: UpdateSalesQuotationModalProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState<string | null>(null);
  const [externalUpdateAlert, setExternalUpdateAlert] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [referrers, setReferrers] = useState<ReferredByOption[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);

  const [quotationNo, setQuotationNo] = useState("");
  const [isConverted, setIsConverted] = useState(false);
  const [referredById, setReferredById] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerNameFallback, setCustomerNameFallback] = useState("");
  const [contact, setContact] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [address, setAddress] = useState("");
  const [quotationDate, setQuotationDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [quotationBody, setQuotationBody] = useState("");
  const [quotationTerms, setQuotationTerms] = useState("");

  const [lines, setLines] = useState<EditableQuotationLine[]>([emptyLine()]);
  const [discount, setDiscount] = useState(0);
  const [shippingCharge, setShippingCharge] = useState(0);
  const [extraCharge, setExtraCharge] = useState(0);

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!quotationId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [quotationId, onClose]);

  // Fetch quotation + dropdown masters
  useEffect(() => {
    if (!quotationId) return;
    let active = true;

    async function loadData() {
      setLoading(true);
      setError(null);
      setExternalUpdateAlert(null);
      try {
        const headers = getClientAuthHeaders();
        const [qRes, custRes, refRes, itemsRes] = await Promise.all([
          fetch(`/api/sales-quotations/${quotationId}`, { headers }),
          fetch(
            "/api/customers?limit=all&fields=name,mobile,address,gstNo",
            { headers }
          ),
          fetch("/api/referred-by?limit=all&fields=name,mobile", { headers }),
          fetch(
            "/api/items?limit=all&populate=1&fields=name,uom,salesPrice,wholesalePrice",
            { headers }
          ),
        ]);

        const qJson = await qRes.json();
        if (!qRes.ok) {
          throw new Error(qJson.error || "Failed to load quotation");
        }

        const [custJson, refJson, itemsJson] = await Promise.all([
          custRes.ok ? custRes.json() : Promise.resolve({ data: [] }),
          refRes.ok ? refRes.json() : Promise.resolve({ data: [] }),
          itemsRes.ok ? itemsRes.json() : Promise.resolve({ data: [] }),
        ]);
        if (!active) return;

        setCustomers(Array.isArray(custJson.data) ? custJson.data : []);
        setReferrers(Array.isArray(refJson.data) ? refJson.data : []);
        setCatalogItems(sortItemsBySide(Array.isArray(itemsJson.data) ? itemsJson.data : []));

        setQuotationNo(
          String(qJson.quotationNo || `QUOT-${qJson._id ?? quotationId}`)
        );
        setIsConverted(Boolean(qJson.salesInvoice));

        const refVal =
          typeof qJson.referredBy === "object" && qJson.referredBy
            ? qJson.referredBy._id
            : qJson.referredBy;
        setReferredById(refVal ? String(refVal) : "");

        const custObj =
          typeof qJson.customer === "object" && qJson.customer
            ? qJson.customer
            : null;
        const custIdVal = custObj?._id ?? qJson.customer;
        setCustomerId(custIdVal ? String(custIdVal) : "");
        setCustomerNameFallback(
          String(qJson.customerName || custObj?.name || "")
        );
        setContact(String(qJson.customerMobile || custObj?.mobile || ""));
        setGstNo(String(qJson.gstNo || ""));
        setAddress(String(qJson.address || ""));
        setQuotationDate(toInputDate(qJson.quotationDate));
        setDueDate(toInputDate(qJson.dueDate));
        setQuotationBody(String(qJson.body || ""));
        setQuotationTerms(String(qJson.terms || ""));

        setDiscount(Number(qJson.discount) || 0);
        setShippingCharge(Number(qJson.shippingCharge) || 0);
        setExtraCharge(Number(qJson.extraCharge) || 0);
        setLoadedUpdatedAt(qJson.updatedAt ? String(qJson.updatedAt) : null);

        const mappedLines: EditableQuotationLine[] = (qJson.items || []).map(
          (l: Record<string, unknown>) =>
            calcLine(
              {
                _id: l._id ? String(l._id) : undefined,
                item: l.item ? Number(l.item) : undefined,
                itemName: String(l.itemName || ""),
                cuttingSize: String(l.cuttingSize || ""),
                description: String(l.description || ""),
                height: Number(l.height) || 0,
                width: Number(l.width) || 0,
                area: Number(l.area) || 0,
                quantity: Number(l.quantity) || 1,
                uom: String(l.uom || ""),
                unitPrice: Number(l.unitPrice) || 0,
                wholesalePrice: Number(l.wholesalePrice) || 0,
                netPrice: Number(l.netPrice) || 0,
              },
              false
            )
        );
        setLines(mappedLines.length > 0 ? mappedLines : [emptyLine()]);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load quotation"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [quotationId, reloadToken]);

  useLiveRefresh(
    "sales_quotations",
    () => {},
    {
      paused: true,
      refreshOnFocus: false,
      onPausedEvent: (ev) => {
        if (!quotationId || String(ev.id) !== String(quotationId)) return;
        if (ev.actorId && user?._id && ev.actorId === user._id) return;
        setExternalUpdateAlert(formatRealtimeNotice(ev));
      },
    }
  );

  if (!quotationId) return null;

  const grandTotal = round2(
    lines.reduce((s, l) => s + (Number(l.netPrice) || 0), 0)
  );
  const payableAmount = round2(
    grandTotal - discount + shippingCharge + extraCharge
  );

  function handleCustomerChange(val: string) {
    setCustomerId(val);
    const found = customers.find((c) => String(c._id) === val);
    if (found) {
      setCustomerNameFallback(found.name);
      setContact(found.mobile || "");
      setAddress(found.address || "");
      setGstNo(found.gstNo || "");
    }
  }

  function updateLine(
    index: number,
    patch: Partial<EditableQuotationLine>,
    recalcArea = false
  ) {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== index) return l;
        const merged = { ...l, ...patch };
        const matchedItem = catalogItems.find(
          (c) => (merged.item ? c._id === merged.item : false) || c.name === merged.itemName,
        );
        return calcLine(merged, recalcArea, matchedItem?.type);
      })
    );
  }

  function handleItemSelect(index: number, selectedName: string) {
    const found = catalogItems.find((c) => c.name === selectedName);
    const hasDimensions = Boolean(lines[index]?.height || lines[index]?.width);
    if (found) {
      updateLine(
        index,
        {
          item: found._id,
          itemName: found.name,
          uom: getUomLabel(found.uom) || lines[index]?.uom || "",
          unitPrice: Number(found.salesPrice ?? found.salePrice) || 0,
          wholesalePrice: Number(found.wholesalePrice) || 0,
        },
        hasDimensions
      );
    } else {
      updateLine(index, { item: undefined, itemName: selectedName }, hasDimensions);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quotationId || isConverted) return;

    setError(null);

    if (!customerId && !customerNameFallback.trim()) {
      setError("Please select a Customer.");
      return;
    }

    const validLines = lines.filter((l) => l.itemName.trim() || l.item);
    if (validLines.length === 0) {
      setError("Please select at least one Item.");
      return;
    }

    const badQtyIdx = validLines.findIndex((l) => (Number(l.quantity) || 0) <= 0);
    if (badQtyIdx !== -1) {
      setError(`Line ${badQtyIdx + 1}: Quantity must be greater than 0.`);
      return;
    }

    if (payableAmount < 0) {
      setError("Payable amount cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      const refObj = referrers.find((r) => String(r._id) === referredById);
      const custObj = customers.find((c) => String(c._id) === customerId);

      const payload: Record<string, unknown> = {
        ...(loadedUpdatedAt ? { _expectedUpdatedAt: loadedUpdatedAt } : {}),
        referredBy: referredById ? Number(referredById) : null,
        referredByName: referredById ? refObj?.name || "" : "",
        ...(customerId ? { customer: Number(customerId) } : {}),
        customerName: custObj?.name || customerNameFallback.trim(),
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
        items: validLines.map((l) => ({
          ...(l._id ? { _id: l._id } : {}),
          ...(l.item ? { item: l.item } : {}),
          itemName: l.itemName,
          cuttingSize: l.cuttingSize,
          description: l.description,
          height: Number(l.height) || 0,
          width: Number(l.width) || 0,
          area: Number(l.area) || 0,
          quantity: Number(l.quantity) || 1,
          uom: l.uom,
          unitPrice: Number(l.unitPrice) || 0,
          wholesalePrice: Number(l.wholesalePrice) || 0,
        })),
      };

      const res = await fetch(`/api/sales-quotations/${quotationId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        if (res.status === 409) {
          setExternalUpdateAlert(
            json.error ||
              json.message ||
              "Another user updated this quotation while you were editing."
          );
        }
        throw new Error(
          json.error || json.message || "Failed to update sales quotation"
        );
      }

      onToast(`Quotation ${quotationNo} updated`);
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update sales quotation"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/55 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-quotation-title"
        className="flex max-h-[92vh] w-full max-w-[1220px] flex-col overflow-hidden rounded-2xl border border-amber-200/70 bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between bg-gradient-to-r from-neutral-900 via-neutral-900 to-neutral-800 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <h2
              id="update-quotation-title"
              className="text-lg font-extrabold tracking-tight text-white"
            >
              Update Sales Quotation
            </h2>
            {quotationNo && (
              <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-300">
                {quotationNo}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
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

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5">
          {externalUpdateAlert && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              <span>
                {externalUpdateAlert} — reload latest changes before saving so you don&apos;t overwrite them.
              </span>
              <button
                type="button"
                onClick={() => setReloadToken((t) => t + 1)}
                className="cursor-pointer rounded-md border border-amber-400 bg-white px-3 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
              >
                Reload Latest
              </button>
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {isConverted && (
            <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              This quotation has already been converted to a Sales Invoice and cannot be edited.
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm font-medium text-slate-500">
              Loading quotation details...
            </div>
          ) : (
            <>
              {/* Top Form Grid */}
              <div className="mb-5 grid grid-cols-1 gap-x-8 gap-y-3.5 lg:grid-cols-12">
                {/* Referred By */}
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Referred By
                  </label>
                  <div className="col-span-8">
                    <SearchableSelect
                      value={referredById}
                      onChange={setReferredById}
                      disabled={isConverted}
                      options={[
                        { value: "", label: "SELECT REFERRED BY" },
                        ...referrers.map((r) => ({
                          value: String(r._id),
                          label: r.name,
                          keywords: r.mobile || "",
                        })),
                      ]}
                      placeholder="SELECT REFERRED BY"
                      searchPlaceholder="Search referred by..."
                    />
                  </div>
                </div>
                <div className="hidden lg:col-span-6 lg:block" />

                {/* Customer */}
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Customer <span className="text-red-500">*</span>
                  </label>
                  <div className="col-span-8">
                    <SearchableSelect
                      value={customerId}
                      onChange={handleCustomerChange}
                      disabled={isConverted}
                      options={customers.map((c) => ({
                        value: String(c._id),
                        label: `${c.name}${c.mobile ? ` (${c.mobile})` : ""}`,
                        keywords: `${c.name} ${c.mobile || ""}`,
                      }))}
                      placeholder={
                        customerNameFallback || "SELECT CUSTOMER"
                      }
                      searchPlaceholder="Search customer..."
                    />
                  </div>
                </div>

                {/* Contact & GST NO */}
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Contact
                  </label>
                  <input
                    type="text"
                    disabled={isConverted}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="CUSTOMER CONTACT"
                    className="input-premium col-span-8 w-full"
                  />
                </div>
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    GST NO.
                  </label>
                  <input
                    type="text"
                    disabled={isConverted}
                    value={gstNo}
                    onChange={(e) => setGstNo(e.target.value)}
                    placeholder="GST NO."
                    className="input-premium col-span-8 w-full"
                  />
                </div>

                {/* Address, Quotation Date, Due Date */}
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-6">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Address
                  </label>
                  <input
                    type="text"
                    disabled={isConverted}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="ADDRESS"
                    className="input-premium col-span-8 w-full"
                  />
                </div>
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Quotation Date <span className="text-red-500">*</span>
                  </label>
                  <div className="col-span-8">
                    <PremiumDatePicker
                      value={quotationDate}
                      onChange={setQuotationDate}
                      disabled={isConverted}
                      placeholder="QUOTATION DATE"
                      ariaLabel="Quotation Date"
                      headerLabel="Quotation Date"
                      className="w-full"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-3 lg:col-span-3">
                  <label className="col-span-4 text-[12px] font-semibold text-slate-700">
                    Due Date <span className="text-red-500">*</span>
                  </label>
                  <div className="col-span-8">
                    <PremiumDatePicker
                      value={dueDate}
                      onChange={setDueDate}
                      disabled={isConverted}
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
                  <label className="col-span-4 pt-2 text-[12px] font-semibold text-slate-700">
                    Quotation Body
                  </label>
                  <textarea
                    rows={3}
                    disabled={isConverted}
                    value={quotationBody}
                    onChange={(e) => setQuotationBody(e.target.value)}
                    className="col-span-8 rounded-lg border border-slate-200/90 bg-slate-50/60 p-2.5 text-[11.5px] font-medium text-slate-800 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-12 items-start gap-3 lg:col-span-6">
                  <label className="col-span-3 pt-2 text-[12px] font-semibold text-slate-700">
                    Quotation Terms
                  </label>
                  <textarea
                    rows={3}
                    disabled={isConverted}
                    value={quotationTerms}
                    onChange={(e) => setQuotationTerms(e.target.value)}
                    className="col-span-9 rounded-lg border border-slate-200/90 bg-slate-50/60 p-2.5 text-[11.5px] font-medium text-slate-800 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[1124px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-800">
                      <th className="w-52 border-r border-slate-200 px-2.5 py-2.5 text-center">
                        ITEM NAME <span className="text-red-500">*</span>
                      </th>
                      <th className="w-36 border-r border-slate-200 px-2.5 py-2.5 text-center">
                        CUTTING SIZE /IMEI NO
                      </th>
                      <th className="w-32 border-r border-slate-200 px-2.5 py-2.5 text-center">
                        DESCRIPTION
                      </th>
                      <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">
                        HEIGHT
                      </th>
                      <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">
                        WIDTH
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        AREA
                      </th>
                      <th className="w-16 border-r border-slate-200 px-2 py-2.5 text-center">
                        QTY
                      </th>
                      <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">
                        UOM
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        UNIT PRICE
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        WHOLESALE PRICE
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        NET PRICE
                      </th>
                      <th className="w-20 px-2 py-2.5 text-center">ACTION</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
                    {lines.map((line, idx) => (
                      <tr key={line._id || idx}>
                        <td className="border-r border-slate-200 p-1.5">
                          <SearchableSelect
                            value={line.itemName}
                            disabled={isConverted}
                            onChange={(val) => handleItemSelect(idx, val)}
                            options={catalogItems.map((c) => ({
                              value: c.name,
                              label: c.name,
                            }))}
                            placeholder="SELECT ITEMS"
                            searchPlaceholder="Search item..."
                            className="h-8 border-transparent"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="text"
                            disabled={isConverted}
                            value={line.cuttingSize}
                            onChange={(e) =>
                              updateLine(idx, { cuttingSize: e.target.value })
                            }
                            className="h-8 w-full px-2 text-[12px] focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="text"
                            disabled={isConverted}
                            value={line.description}
                            onChange={(e) =>
                              updateLine(idx, { description: e.target.value })
                            }
                            className="h-8 w-full px-2 text-[12px] focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="number"
                            step="any"
                            disabled={isConverted}
                            value={line.height}
                            onChange={(e) =>
                              updateLine(
                                idx,
                                { height: Number(e.target.value) },
                                true
                              )
                            }
                            className="h-8 w-full px-1.5 text-[12px] tabular-nums focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="number"
                            step="any"
                            disabled={isConverted}
                            value={line.width}
                            onChange={(e) =>
                              updateLine(
                                idx,
                                { width: Number(e.target.value) },
                                true
                              )
                            }
                            className="h-8 w-full px-1.5 text-[12px] tabular-nums focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="number"
                            step="any"
                            disabled={isConverted}
                            value={line.area}
                            onChange={(e) =>
                              updateLine(
                                idx,
                                { area: Number(e.target.value) },
                                false
                              )
                            }
                            className="h-8 w-full px-1.5 text-[12px] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="number"
                            min={1}
                            step="any"
                            disabled={isConverted}
                            value={line.quantity}
                            onChange={(e) =>
                              updateLine(idx, {
                                quantity: Number(e.target.value),
                              })
                            }
                            className="h-8 w-full px-1.5 text-[12px] tabular-nums focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="text"
                            disabled={isConverted}
                            value={line.uom}
                            onChange={(e) =>
                              updateLine(idx, { uom: e.target.value })
                            }
                            className="h-8 w-full px-1.5 text-[12px] focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 p-1.5">
                          <input
                            type="number"
                            step="any"
                            disabled={isConverted}
                            value={line.unitPrice}
                            onChange={(e) =>
                              updateLine(idx, {
                                unitPrice: Number(e.target.value),
                              })
                            }
                            className="h-8 w-full px-1.5 text-[12px] tabular-nums focus:outline-none"
                          />
                        </td>
                        <td className="border-r border-slate-200 bg-slate-100/80 px-2.5 py-2 tabular-nums">
                          {line.wholesalePrice}
                        </td>
                        <td className="border-r border-slate-200 bg-slate-100/80 px-2.5 py-2 font-bold tabular-nums">
                          {line.netPrice}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={isConverted || lines.length <= 1}
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              title="Remove row"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded bg-[#dc2626] text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              −
                            </button>
                            <button
                              type="button"
                              disabled={isConverted}
                              onClick={() =>
                                setLines((prev) => [
                                  ...prev.slice(0, idx + 1),
                                  emptyLine(),
                                  ...prev.slice(idx + 1),
                                ])
                              }
                              title="Add row below"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded bg-[#2563eb] text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {/* Totals Footer Rows */}
                    <tr>
                      <td
                        colSpan={10}
                        className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-bold uppercase text-slate-700"
                      >
                        TOTAL
                      </td>
                      <td
                        colSpan={2}
                        className="bg-slate-100/70 px-3 py-2 font-bold tabular-nums"
                      >
                        {grandTotal}
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={10}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-bold uppercase text-slate-700"
                      >
                        DISCOUNT
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <input
                          type="number"
                          step="any"
                          disabled={isConverted}
                          value={discount}
                          onChange={(e) => setDiscount(Number(e.target.value))}
                          className="h-7 w-full px-1 text-[12px] font-semibold tabular-nums focus:outline-none"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={10}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-bold uppercase text-slate-700"
                      >
                        SHIPPING CHARGE
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <input
                          type="number"
                          step="any"
                          disabled={isConverted}
                          value={shippingCharge}
                          onChange={(e) =>
                            setShippingCharge(Number(e.target.value))
                          }
                          className="h-7 w-full px-1 text-[12px] font-semibold tabular-nums focus:outline-none"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={10}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-bold uppercase text-slate-700"
                      >
                        EXTRA CHARGE
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <input
                          type="number"
                          step="any"
                          disabled={isConverted}
                          value={extraCharge}
                          onChange={(e) =>
                            setExtraCharge(Number(e.target.value))
                          }
                          className="h-7 w-full px-1 text-[12px] font-semibold tabular-nums focus:outline-none"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={10}
                        className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-extrabold uppercase text-slate-900"
                      >
                        PAYABLE AMOUNT
                      </td>
                      <td
                        colSpan={2}
                        className="bg-amber-50/70 px-3 py-2 font-extrabold tabular-nums text-amber-950"
                      >
                        {payableAmount}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Footer Actions */}
              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="page-btn h-9 px-5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || isConverted}
                  className="btn-add h-9 px-6"
                >
                  {saving ? "Updating..." : "Update Quotation"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
