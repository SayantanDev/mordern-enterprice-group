"use client";

import React, { useEffect, useRef, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { sortItemsBySide } from "@/utils/itemOrder";
import SearchableSelect from "@/components/SearchableSelect";
import { isCashName, mobileKey, sameMobile } from "@/utils/mobile";
import { useAuth } from "@/components/AuthContext";
import {
  formatRealtimeNotice,
  useLiveRefresh,
} from "@/components/RealtimeProvider";
import NumberInput from "@/components/NumberInput";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import PremiumTimePicker from "@/components/PremiumTimePicker";
import ManageStockModal from "@/components/ManageStockModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import { canEditInvoiceCustomer } from "@/utils/permissions";

interface CustomerOption {
  _id: number;
  name: string;
  mobile?: string;
  address?: string;
}

interface CatalogItem {
  _id: number;
  name: string;
  type?: string;
  salesPrice?: number;
  salePrice?: number;
  wholesalePrice?: number;
  openingStock?: number;
  availableQuantity?: number;
  godownStock?: number;
  shopStock?: number;
}

interface EditableLine {
  _id?: string;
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
  unitPrice: number;
  wholesalePrice: number;
  netPrice: number;
  status?: string;
}

interface UpdateSalesInvoiceModalProps {
  invoiceId: string | null;
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string) => void;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function calcLine(line: EditableLine, recalcArea: boolean, itemType?: string): EditableLine {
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

function emptyLine(): EditableLine {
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
    unitPrice: 0,
    wholesalePrice: 0,
    netPrice: 0,
  };
}

export default function UpdateSalesInvoiceModal({
  invoiceId,
  onClose,
  onSaved,
  onToast,
}: UpdateSalesInvoiceModalProps) {
  const { user } = useAuth();
  const canEditCustomer = canEditInvoiceCustomer(user);
  const isGodownEmployee =
    String(user?.employeeType || "").toUpperCase() === "GODOWN";
  const [stockModalItem, setStockModalItem] = useState<CatalogItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [origStockByItem, setOrigStockByItem] = useState<
    Record<number, { g: number; s: number }>
  >({});
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState<string | null>(null);
  const [externalUpdateAlert, setExternalUpdateAlert] = useState<string | null>(
    null,
  );
  const [reloadToken, setReloadToken] = useState(0);

  const [customerLabel, setCustomerLabel] = useState("");
  const [currentCustomer, setCurrentCustomer] = useState<CustomerOption | null>(null);
  const [ledgerRemarks, setLedgerRemarks] = useState("");
  const [ledgerNote, setLedgerNote] = useState("");
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const [mobileNo, setMobileNo] = useState("");
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [ledgerCustomer, setLedgerCustomer] = useState<CustomerOption | null>(null);
  // What was in the form before an existing customer's details were filled in
  const typedDetails = useRef({ name: "", address: "" });
  const [loadedCustomer, setLoadedCustomer] = useState({ name: "", mobile: "" });
  const [mobileDropdownOpen, setMobileDropdownOpen] = useState(false);
  const mobileWrapperRef = useRef<HTMLDivElement>(null);
  const [gstNo, setGstNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState("");
  const [address, setAddress] = useState("");

  const [lines, setLines] = useState<EditableLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [shippingCharge, setShippingCharge] = useState(0);
  const [extraCharge, setExtraCharge] = useState(0);
  const [creditNote, setCreditNote] = useState(0);

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!invoiceId) return;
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
  }, [invoiceId, onClose]);

  // Fetch invoice details + item catalog
  useEffect(() => {
    if (!invoiceId) return;
    let active = true;

    async function loadData() {
      setLoading(true);
      setError(null);
      setExternalUpdateAlert(null);
      try {
        const headers = getClientAuthHeaders();
        const [invRes, itemsRes, custRes] = await Promise.all([
          fetch(`/api/sales-invoices/${invoiceId}`, { headers }),
          fetch(
            "/api/items?limit=all&withStock=1&fields=name,type,salesPrice,wholesalePrice,openingStock,shopStock",
            { headers },
          ),
          canEditCustomer
            ? fetch("/api/customers?limit=all&fields=name,mobile,address", { headers })
            : Promise.resolve(null),
        ]);

        const invJson = await invRes.json();
        if (!invRes.ok) {
          throw new Error(invJson.error || "Failed to load invoice");
        }

        const itemsJson = itemsRes.ok ? await itemsRes.json() : { data: [] };
        const custJson = custRes && custRes.ok ? await custRes.json() : { data: [] };
        if (!active) return;

        setCatalogItems(sortItemsBySide(Array.isArray(itemsJson.data) ? itemsJson.data : []));
        setCustomers(Array.isArray(custJson.data) ? custJson.data : []);

        const custName =
          invJson.customerName || invJson.customer?.name || "CASH";
        const custMob =
          invJson.customerMobile || invJson.customer?.mobile || "";
        setCurrentCustomer(
          invJson.customer && typeof invJson.customer === "object"
            ? (invJson.customer as CustomerOption)
            : null,
        );
        setLedgerRemarks(String(invJson.ledgerRemarks || ""));
        setLedgerNote("");
        setConfirmMessage(null);
        setCustomerLabel(
          canEditCustomer
            ? custName
            : custMob
              ? `${custName} (${custMob})`
              : custName,
        );
        setMobileNo(custMob);
        setLedgerCustomer(null);
        setLoadedCustomer({ name: custName, mobile: custMob });
        setGstNo(invJson.gstNo || "");
        setDeliveryDate(invJson.deliveryDate || "");
        setDeliveryTime(invJson.deliveryTime || "");
        setAddress(invJson.address || "");

        setDiscount(Number(invJson.discount) || 0);
        setShippingCharge(Number(invJson.shippingCharge) || 0);
        setExtraCharge(Number(invJson.extraCharge) || 0);
        setCreditNote(Number(invJson.creditNote) || 0);
        setLoadedUpdatedAt(
          invJson.updatedAt ? String(invJson.updatedAt) : null,
        );

        const origMap: Record<number, { g: number; s: number }> = {};
        const mappedLines: EditableLine[] = (invJson.items || []).map(
          (l: Record<string, unknown>) => {
            const rawQty = Number(l.quantity) || 0;
            let fg = Number(l.fromGodown) || 0;
            let fs = Number(l.fromShop) || 0;
            if (!fg && !fs && rawQty > 0) fg = rawQty;
            const itemId =
              l.item && typeof l.item === "object"
                ? Number((l.item as { _id?: number })._id)
                : l.item
                  ? Number(l.item)
                  : undefined;
            if (itemId) {
              origMap[itemId] = {
                g: (origMap[itemId]?.g || 0) + fg,
                s: (origMap[itemId]?.s || 0) + fs,
              };
            }
            return calcLine(
              {
                _id: l._id ? String(l._id) : undefined,
                item: itemId,
                itemName: String(l.itemName || ""),
                cuttingSize: String(l.cuttingSize || ""),
                description: String(l.description || ""),
                height: Number(l.height) || 0,
                width: Number(l.width) || 0,
                area: Number(l.area) || 0,
                fromGodown: fg,
                fromShop: fs,
                quantity: fg + fs,
                unitPrice: Number(l.unitPrice) || 0,
                wholesalePrice: Number(l.wholesalePrice) || 0,
                netPrice: Number(l.netPrice) || 0,
                status: l.status ? String(l.status) : "P",
              },
              false,
            );
          },
        );
        setOrigStockByItem(origMap);
        setLines(mappedLines.length > 0 ? mappedLines : [emptyLine()]);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load invoice",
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
  }, [invoiceId, reloadToken, canEditCustomer]);

  useLiveRefresh("sales_invoices", () => {}, {
    paused: true,
    refreshOnFocus: false,
    onPausedEvent: (ev) => {
      if (!invoiceId || String(ev.id) !== String(invoiceId)) return;
      if (ev.actorId && user?._id && ev.actorId === user._id) return;
      setExternalUpdateAlert(formatRealtimeNotice(ev));
    },
  });

  useEffect(() => {
    if (!mobileDropdownOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        mobileWrapperRef.current &&
        !mobileWrapperRef.current.contains(e.target as Node)
      ) {
        setMobileDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [mobileDropdownOpen]);

  if (!invoiceId) return null;

  const grandTotal = round2(
    lines.reduce((s, l) => s + (Number(l.netPrice) || 0), 0),
  );
  const payableAmount = round2(
    grandTotal - discount + shippingCharge + extraCharge - creditNote,
  );

  function updateLine(
    index: number,
    patch: Partial<EditableLine>,
    recalcArea = false,
  ) {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== index) return l;
        const merged = { ...l, ...patch };
        const matchedItem = catalogItems.find(
          (c) => (merged.item ? c._id === merged.item : false) || c.name === merged.itemName,
        );
        return calcLine(merged, recalcArea, matchedItem?.type);
      }),
    );
  }

  function handleItemSelect(index: number, selectedName: string) {
    const found = catalogItems.find((c) => c.name === selectedName);
    const changed = lines[index]?.itemName !== selectedName;
    const hasDimensions = Boolean(lines[index]?.height || lines[index]?.width);
    if (found) {
      updateLine(
        index,
        {
          item: found._id,
          itemName: found.name,
          unitPrice: Number(found.salesPrice ?? found.salePrice) || 0,
          wholesalePrice: Number(found.wholesalePrice) || 0,
          ...(changed ? { status: "P" } : {}),
        },
        hasDimensions,
      );
    } else {
      updateLine(
        index,
        {
          item: undefined,
          itemName: selectedName,
          ...(changed ? { status: "P" } : {}),
        },
        hasDimensions,
      );
    }
  }

  const hasOutOfStock = lines.some((line) => {
    const matchedItem = catalogItems.find(
      (c) => (line.item ? c._id === line.item : false) || c.name === line.itemName,
    );
    const isAccessories =
      String(matchedItem?.type || "").toUpperCase() === "ACCESSORIES";
    const orig = matchedItem
      ? origStockByItem[matchedItem._id] || { g: 0, s: 0 }
      : { g: 0, s: 0 };
    const gAvail = (matchedItem?.godownStock ?? 0) + orig.g;
    const sAvail = (matchedItem?.shopStock ?? 0) + orig.s;
    const activeBucketAvail = isGodownEmployee ? gAvail : sAvail;
    return isAccessories && line.quantity > 0 && line.quantity > activeBucketAvail;
  });

  const mobileQuery = mobileNo.replace(/\D/g, "");
  const mobileSuggestions =
    canEditCustomer && mobileQuery.length >= 1
      ? customers
          .filter((c) => (c.mobile || "").replace(/\D/g, "").includes(mobileQuery))
          .slice(0, 12)
      : [];

  const customerChanged =
    canEditCustomer &&
    (customerLabel.trim() !== loadedCustomer.name.trim() ||
      mobileNo.trim() !== loadedCustomer.mobile.trim());

  // The shared CASH ledger holds many walk-in customers, so only this invoice leaves it.
  const fromCashLedger =
    !currentCustomer ||
    isCashName(currentCustomer.name) ||
    isCashName(loadedCustomer.name);
  const sameCustomer =
    !fromCashLedger &&
    (!ledgerCustomer || ledgerCustomer._id === currentCustomer?._id) &&
    (mobileNo.trim() === loadedCustomer.mobile.trim() ||
      sameMobile(loadedCustomer.mobile, mobileNo) ||
      sameMobile(currentCustomer?.mobile, mobileNo));
  const targetText = ledgerCustomer
    ? `existing customer ${ledgerCustomer.name} (${ledgerCustomer.mobile || "-"}) #${ledgerCustomer._id}`
    : `NEW customer ${customerLabel.trim()} (${mobileNo.trim()})`;

  function linkLedger(c: CustomerOption) {
    if (!ledgerCustomer) typedDetails.current = { name: customerLabel, address };
    setLedgerCustomer(c);
    // A ledger that is itself called CASH still needs the real name typed in
    if (!isCashName(c.name)) setCustomerLabel(c.name || "");
    if (c.address) setAddress(c.address);
  }

  function handleMobileChange(val: string) {
    setMobileNo(val);
    setMobileDropdownOpen(true);
    const matches = mobileKey(val)
      ? customers.filter((c) => sameMobile(c.mobile, val))
      : [];
    // The same number again means the same customer, whose name can still be corrected
    const isCurrent =
      !fromCashLedger && matches.some((c) => c._id === currentCustomer?._id);
    const match = isCurrent
      ? undefined
      : matches.find((c) => !isCashName(c.name)) || matches[0];
    if (match) {
      linkLedger(match);
    } else if (ledgerCustomer) {
      // Number no longer belongs to that customer: drop their details
      setLedgerCustomer(null);
      setCustomerLabel(typedDetails.current.name);
      setAddress(typedDetails.current.address);
    }
  }

  function handleSelectMobileCustomer(c: CustomerOption) {
    setMobileNo(c.mobile || "");
    linkLedger(c);
    setMobileDropdownOpen(false);
  }

  // Says exactly what will move, with the size of the ledger when it can be read
  async function describeMove(): Promise<string> {
    if (sameCustomer) {
      return `Change this customer's details to ${customerLabel.trim()} (${mobileNo.trim() || "-"}) on the customer and all their records?`;
    }
    if (fromCashLedger) {
      return `Move only this invoice and its payments from CASH to ${targetText}?`;
    }
    let size = "";
    try {
      const res = await fetch(`/api/customers/${currentCustomer?._id}/ledger`, {
        headers: getClientAuthHeaders(),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          closingBalance?: number;
          rows?: { refType: string; movedOut?: boolean }[];
        };
        const count = (json.rows || []).filter(
          (r) => r.refType === "Sales Invoice" && !r.movedOut,
        ).length;
        size = ` (${count} invoices, balance ${json.closingBalance ?? 0})`;
      }
    } catch {
      // the size is only extra information
    }
    return `Move the FULL ledger of ${currentCustomer?.name}${size} to ${targetText}? The ledger of ${currentCustomer?.name} will become 0.`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoiceId || hasOutOfStock) return;

    if (customerChanged) {
      if (!customerLabel.trim() || isCashName(customerLabel)) {
        setError("Enter the customer name.");
        return;
      }
      if (!sameCustomer && !ledgerCustomer && !mobileKey(mobileNo)) {
        setError("Enter a valid 10-digit mobile number for this customer.");
        return;
      }
    }

    if (lines.some((l) => (l.itemName || l.item) && Number(l.quantity) <= 0)) {
      setError("Please enter Qty greater than 0 (Godown or Shop) for all items.");
      return;
    }

    setError(null);
    if (customerChanged) {
      setSaving(true);
      const message = await describeMove();
      setSaving(false);
      setConfirmMessage(message);
      return;
    }
    await saveInvoice();
  }

  async function saveInvoice() {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...(loadedUpdatedAt ? { _expectedUpdatedAt: loadedUpdatedAt } : {}),
        ...(customerChanged
          ? {
              ...(ledgerCustomer ? { customer: ledgerCustomer._id } : {}),
              customerName: customerLabel.trim(),
              customerMobile: mobileNo.trim(),
              ledgerNote: ledgerNote.trim(),
            }
          : {}),
        gstNo,
        deliveryDate,
        deliveryTime,
        address,
        discount: Number(discount) || 0,
        shippingCharge: Number(shippingCharge) || 0,
        extraCharge: Number(extraCharge) || 0,
        items: lines.map((l) => {
          const qty = Number(l.quantity) || 0;
          return {
            ...(l._id ? { _id: l._id } : {}),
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
            unitPrice: Number(l.unitPrice) || 0,
            wholesalePrice: Number(l.wholesalePrice) || 0,
            status: l.status || "P",
          };
        }),
      };

      const res = await fetch(`/api/sales-invoices/${invoiceId}`, {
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
              "Another user updated this invoice while you were editing.",
          );
        }
        throw new Error(
          json.error || json.message || "Failed to update sales invoice",
        );
      }

      onToast("Sales invoice updated");
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update sales invoice",
      );
    } finally {
      setSaving(false);
      setConfirmMessage(null);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-invoice-title"
        className="flex max-h-[92vh] w-full max-w-[1200px] flex-col rounded-none bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2
            id="update-invoice-title"
            className="text-xl font-bold text-slate-900"
          >
            Update Sales Invoice
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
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
                {externalUpdateAlert} — reload latest changes before saving so
                you don&apos;t overwrite them.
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
            <div className="mb-4 rounded border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading invoice details...
            </div>
          ) : (
            <>
              {/* Top 2-Column Customer & Delivery Form */}
              <div className="mb-6 grid grid-cols-1 gap-x-8 gap-y-3.5 lg:grid-cols-2">
                {/* Left Column */}
                <div className="space-y-3.5">
                  <div className="grid grid-cols-12 items-center gap-3">
                    <label className="col-span-4 text-[12px] font-medium text-slate-700">
                      Customer <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      readOnly={
                        !canEditCustomer ||
                        Boolean(ledgerCustomer && !isCashName(ledgerCustomer.name))
                      }
                      value={customerLabel}
                      onChange={(e) => setCustomerLabel(e.target.value)}
                      placeholder="CUSTOMER NAME"
                      className={`col-span-8 h-9 rounded border border-slate-200 px-3 text-[12px] text-slate-800 focus:outline-none ${
                        canEditCustomer
                          ? "bg-white focus:border-[#2563eb]"
                          : "bg-slate-200/70"
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-3">
                    <label className="col-span-4 text-[12px] font-medium text-slate-700">
                      Mobile No
                    </label>
                    <div ref={mobileWrapperRef} className="relative col-span-8">
                      <input
                        type="text"
                        readOnly={!canEditCustomer}
                        value={mobileNo}
                        onFocus={() => {
                          if (canEditCustomer) setMobileDropdownOpen(true);
                        }}
                        onChange={(e) => handleMobileChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setMobileDropdownOpen(false);
                        }}
                        placeholder="CUSTOMER CONTACT"
                        autoComplete="off"
                        className={`h-9 w-full rounded border border-slate-200 px-3 text-[12px] text-slate-800 focus:outline-none ${
                          canEditCustomer
                            ? "bg-white focus:border-[#2563eb]"
                            : "bg-slate-200/70"
                        }`}
                      />
                      {mobileDropdownOpen && mobileSuggestions.length > 0 && (
                        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-52 overflow-y-auto rounded border border-slate-200 bg-white shadow-lg">
                          {mobileSuggestions.map((c) => (
                            <button
                              key={c._id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectMobileCustomer(c);
                              }}
                              className="flex w-full flex-col border-b border-slate-100 px-3 py-1.5 text-left transition-colors last:border-b-0 hover:bg-blue-50"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-900">
                                  {c.mobile}
                                </span>
                                <span className="truncate text-[11px] font-semibold uppercase text-[#2563eb]">
                                  {c.name}
                                </span>
                              </div>
                              {c.address && (
                                <span className="truncate text-[10px] text-slate-500">
                                  {c.address}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {customerChanged &&
                      (sameCustomer || ledgerCustomer || mobileKey(mobileNo)) && (
                        <p className="col-span-8 col-start-5 text-[11px] font-medium text-[#2563eb]">
                          {sameCustomer
                            ? "Same customer: the name will be corrected on all their records."
                            : `${fromCashLedger ? "This invoice and its payments" : `The full ledger of ${currentCustomer?.name}`} will move to ${targetText}.`}
                        </p>
                      )}
                  </div>

                  {(ledgerRemarks || (customerChanged && !sameCustomer)) && (
                    <div className="grid grid-cols-12 items-start gap-3">
                      <label
                        htmlFor="ledger-note"
                        className="col-span-4 pt-2 text-[12px] font-medium text-slate-700"
                      >
                        Remarks
                      </label>
                      <div className="col-span-8 space-y-1.5">
                        {customerChanged && !sameCustomer && (
                          <input
                            id="ledger-note"
                            type="text"
                            maxLength={200}
                            value={ledgerNote}
                            onChange={(e) => setLedgerNote(e.target.value)}
                            placeholder="REASON FOR LEDGER CHANGE (OPTIONAL)"
                            className="h-9 w-full rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
                          />
                        )}
                        {ledgerRemarks && (
                          <div className="space-y-1 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                            {ledgerRemarks.split(" | ").map((r, i) => (
                              <p key={i}>{r}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-12 items-center gap-3">
                    <label className="col-span-4 text-[12px] font-medium text-slate-700">
                      GST NO.
                    </label>
                    <input
                      type="text"
                      value={gstNo}
                      onChange={(e) => setGstNo(e.target.value)}
                      placeholder="GST NO."
                      className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Right Column */}
                <div className="space-y-3.5">
                  <div className="grid grid-cols-12 items-center gap-3">
                    <label className="col-span-4 text-[12px] font-medium text-slate-700">
                      Delivery Date &amp; Time
                    </label>
                    <div className="col-span-8 grid grid-cols-2 gap-3">
                      <PremiumDatePicker
                        value={deliveryDate}
                        onChange={setDeliveryDate}
                        placeholder="DELIVERY DATE"
                        ariaLabel="Delivery Date"
                        headerLabel="Delivery Date"
                        className="w-full"
                      />
                      <PremiumTimePicker
                        value={deliveryTime}
                        onChange={setDeliveryTime}
                        placeholder="12:00 AM"
                        ariaLabel="Delivery Time"
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-3">
                    <label className="col-span-4 text-[12px] font-medium text-slate-700">
                      Address
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="ADDRESS"
                      className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2563eb] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Line Items & Totals Table */}
              <div className="overflow-x-auto border border-slate-200">
                <table className="w-full min-w-[1104px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-[10px] font-bold uppercase tracking-wide text-slate-800">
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
                      <th className="w-28 border-r border-slate-200 px-2 py-2.5 text-center">
                        QTY
                      </th>
                      <th className="w-20 border-r border-slate-200 px-2 py-2.5 text-center">
                        UNIT PRICE
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        WHOLESALE PRICE
                      </th>
                      <th className="w-24 border-r border-slate-200 px-2 py-2.5 text-center">
                        NET PRICE
                      </th>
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
                      const orig = matchedItem ? (origStockByItem[matchedItem._id] || { g: 0, s: 0 }) : { g: 0, s: 0 };
                      const gAvail = (matchedItem?.godownStock ?? 0) + orig.g;
                      const sAvail = (matchedItem?.shopStock ?? 0) + orig.s;
                      const totalAvail =
                        (matchedItem?.availableQuantity ??
                          matchedItem?.openingStock ??
                          (matchedItem?.godownStock ?? 0) + (matchedItem?.shopStock ?? 0)) +
                        orig.g +
                        orig.s;
                      const activeBucketAvail = isGodownEmployee ? gAvail : sAvail;
                      const isOutOfStock =
                        isAccessories && line.quantity > 0 && line.quantity > activeBucketAvail;
                      return (
                        <tr key={idx}>
                          {/* ITEM NAME */}
                          <td className="border-r border-slate-200 p-1.5">
                            <SearchableSelect
                              value={line.itemName}
                              onChange={(val) => handleItemSelect(idx, val)}
                              options={[
                                ...(line.itemName &&
                                !catalogItems.some(
                                  (c) => c.name === line.itemName,
                                )
                                  ? [
                                      {
                                        value: line.itemName,
                                        label: line.itemName,
                                      },
                                    ]
                                  : []),
                                ...catalogItems.map((c) => ({
                                  value: c.name,
                                  label: c.name,
                                })),
                              ]}
                              placeholder="Select Item"
                              searchPlaceholder="Search item..."
                              className="h-8 border-transparent"
                            />
                          </td>

                          {/* CUTTING SIZE */}
                          <td className="border-r border-slate-200 p-1.5">
                            <input
                              type="text"
                              value={line.cuttingSize}
                              onChange={(e) =>
                                updateLine(idx, { cuttingSize: e.target.value })
                              }
                              className="h-8 w-full px-2 text-[12px] focus:outline-none"
                            />
                          </td>

                          {/* DESCRIPTION */}
                          <td className="border-r border-slate-200 p-1.5">
                            <input
                              type="text"
                              value={line.description}
                              onChange={(e) =>
                                updateLine(idx, { description: e.target.value })
                              }
                              className="h-8 w-full px-2 text-[12px] focus:outline-none"
                            />
                          </td>

                          {/* HEIGHT */}
                          <td className="border-r border-slate-200 p-1.5">
                            <NumberInput
                              value={line.height}
                              onValueChange={(val) =>
                                updateLine(idx, { height: val }, true)
                              }
                              className="h-8 w-full px-1.5 text-[12px] focus:outline-none"
                            />
                          </td>

                          {/* WIDTH */}
                          <td className="border-r border-slate-200 p-1.5">
                            <NumberInput
                              value={line.width}
                              onValueChange={(val) =>
                                updateLine(idx, { width: val }, true)
                              }
                              className="h-8 w-full px-1.5 text-[12px] focus:outline-none"
                            />
                          </td>

                          {/* AREA */}
                          <td className="border-r border-slate-200 p-1.5">
                            <NumberInput
                              value={line.area}
                              onValueChange={(val) =>
                                updateLine(idx, { area: val }, false)
                              }
                              className="h-8 w-full px-1.5 text-[12px] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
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

                          {/* UNIT PRICE */}
                          <td className="border-r border-slate-200 p-1.5">
                            <NumberInput
                              value={line.unitPrice}
                              onValueChange={(val) =>
                                updateLine(idx, { unitPrice: val })
                              }
                              className="h-8 w-full px-1.5 text-[12px] focus:outline-none"
                            />
                          </td>

                          {/* WHOLESALE PRICE (read-only gray) */}
                          <td className="border-r border-slate-200 bg-slate-200/60 px-2.5 py-2 text-[12px] text-slate-700">
                            {line.wholesalePrice}
                          </td>

                          {/* NET PRICE (read-only gray) */}
                          <td className="border-r border-slate-200 bg-slate-200/60 px-2.5 py-2 font-medium text-slate-800">
                            {line.netPrice}
                          </td>

                          {/* - / + ACTION BUTTONS */}
                          <td className="px-2 py-1.5">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                disabled={lines.length <= 1}
                                onClick={() =>
                                  setLines((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                title="Remove row"
                                className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#dc2626] text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                −
                              </button>
                              <button
                                type="button"
                                onClick={() =>
  setLines((prev) => [
    ...prev.slice(0, idx + 1),
    calcLine(
      {
        ...line,
        _id: undefined,      // new row, not the same DB line
        status: "P",         // new row always starts as PENDING
        description: "",     // cleared
        height: 0,           // cleared
        width: 0,            // cleared
        area: 0,             // cleared
      },
      false,
    ),
    ...prev.slice(idx + 1),
  ])
}
                                title="Add row"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-r from-[#d97706] to-[#dc2626] text-sm font-bold text-white shadow-xs hover:brightness-110"
                              >
                                +
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {/* Totals Summary Rows */}
                    <tr>
                      <td
                        colSpan={9}
                        className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-semibold uppercase text-slate-700"
                      >
                        TOTAL
                      </td>
                      <td
                        colSpan={2}
                        className="px-3 py-2 text-[12px] font-medium text-slate-800"
                      >
                        {grandTotal}
                      </td>
                    </tr>

                    <tr>
                      <td
                        colSpan={9}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700"
                      >
                        DISCOUNT
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <NumberInput
                          value={discount}
                          onValueChange={setDiscount}
                          className="h-7 w-full px-1 text-[12px] text-slate-800 focus:outline-none"
                        />
                      </td>
                    </tr>

                    <tr>
                      <td
                        colSpan={9}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700"
                      >
                        SHIPPING CHARGE
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <NumberInput
                          value={shippingCharge}
                          onValueChange={setShippingCharge}
                          className="h-7 w-full px-1 text-[12px] text-slate-800 focus:outline-none"
                        />
                      </td>
                    </tr>

                    <tr>
                      <td
                        colSpan={9}
                        className="border-r border-slate-200 px-3 py-1.5 text-right text-[11px] font-semibold uppercase text-slate-700"
                      >
                        EXTRA CHARGE
                      </td>
                      <td colSpan={2} className="px-2 py-1">
                        <NumberInput
                          value={extraCharge}
                          onValueChange={setExtraCharge}
                          className="h-7 w-full px-1 text-[12px] text-slate-800 focus:outline-none"
                        />
                      </td>
                    </tr>

                    <tr>
                      <td
                        colSpan={9}
                        className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-bold uppercase text-slate-900"
                      >
                        PAYABLE AMOUNT
                      </td>
                      <td
                        colSpan={2}
                        className="px-3 py-2 text-[12px] font-bold text-slate-900"
                      >
                        {payableAmount}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Submit / Cancel Footer */}
              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || hasOutOfStock}
                  className="btn-add px-6 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Updating..." : "Update Invoice"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <ConfirmDialog
          open={confirmMessage !== null}
          title="Change Customer"
          message={confirmMessage || ""}
          confirmLabel={saving ? "Saving..." : "Yes, Change"}
          loading={saving}
          onConfirm={saveInvoice}
          onCancel={() => setConfirmMessage(null)}
        />
      </div>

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
