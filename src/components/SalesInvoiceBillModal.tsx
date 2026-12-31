"use client";
import { downloadBillPdf } from "@/utils/downloadBillPdf";

import React, { useEffect, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import AssignStaffModal from "./AssignStaffModal";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface BillLine {
  _id?: string;
  item?: { _id?: number; type?: string } | number;
  itemName?: string;
  cuttingSize?: string;
  description?: string;
  area?: number;
  quantity?: number;
  unitPrice?: number;
  wholesalePrice?: number;
  netPrice?: number;
}

interface BillInvoice {
  _id: number | string;
  invoiceNo?: string;
  invoiceDate?: string;
  customerName?: string;
  customerMobile?: string;
  customerType?: "CASH" | "CREDIT";
  customer?: { _id?: number; name?: string; type?: "CASH" | "CREDIT" } | number;
  address?: string;
  items?: BillLine[];
  grandTotal?: number;
  discount?: number;
  shippingCharge?: number;
  extraCharge?: number;
  payableAmount?: number;
  dueAmount?: number;
  isCancel?: boolean;
  staff?: { _id?: number; name?: string } | number;
}

interface CompanyInfo {
  name?: string;
  address?: string;
  state?: string;
  mobile?: string;
  phone?: string;
  email?: string;
  gstin?: string;
}

interface SalesInvoiceBillModalProps {
  invoiceId: string | null;
  initialStaffMode?: boolean;
  autoDownload?: boolean;
  onClose: () => void;
  onCancelled: () => void;
  onToast: (msg: string) => void;
}

// Every line shows its quantity, but only PRODUCT lines count towards the total product qty.
function isProductLine(line: BillLine): boolean {
  const type = typeof line.item === "object" && line.item ? line.item.type : undefined;
  return String(type || "").toUpperCase() === "PRODUCT";
}

// Printable part of the A5 page set in globals.css (148 x 210mm less 6mm margins), in CSS px,
// a little under the real 514 x 748 so rounding never starts a second page.
const PAGE_WIDTH = 510;
const PAGE_HEIGHT = 735;
const BILL_WIDTH = 720;

// Scales the bill down until all of it fits on one page, however many items it has.
function fitBillToOnePage() {
  const bill = document.getElementById("invoice-print-area");
  if (!bill) return;
  const { width, maxWidth } = bill.style;
  bill.style.maxWidth = "none";
  // Lines never print thinner than 1px, so every row grows by up to 1px once scaled down.
  const lineGrowth = bill.querySelectorAll("tr").length + 15;
  let zoom = PAGE_WIDTH / BILL_WIDTH;
  let billWidth = BILL_WIDTH;
  // A smaller scale leaves room for a wider bill, which wraps less, so measure again at that width.
  for (let i = 0; i < 20; i++) {
    billWidth = Math.floor(PAGE_WIDTH / zoom);
    bill.style.width = `${billWidth}px`;
    const printedHeight = bill.offsetHeight * zoom + lineGrowth;
    if (printedHeight <= PAGE_HEIGHT) break;
    zoom *= Math.min(0.97, Math.sqrt(PAGE_HEIGHT / printedHeight));
  }
  bill.style.width = width;
  bill.style.maxWidth = maxWidth;
  bill.style.setProperty("--bill-width", `${billWidth}px`);
  bill.style.setProperty("--bill-zoom", String(zoom));
}

function numberToWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return "Zero";

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  function convertChunk(val: number): string {
    if (val === 0) return "";
    if (val < 20) return ones[val];
    if (val < 100) {
      return tens[Math.floor(val / 10)] + (val % 10 ? ` ${ones[val % 10]}` : "");
    }
    return (
      ones[Math.floor(val / 100)] +
      " Hundred" +
      (val % 100 ? ` ${convertChunk(val % 100)}` : "")
    );
  }

  // Indian numbering system (Crore, Lakh, Thousand, Hundred)
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) parts.push(`${convertChunk(crore)} Crore`);
  if (lakh) parts.push(`${convertChunk(lakh)} Lakh`);
  if (thousand) parts.push(`${convertChunk(thousand)} Thousand`);
  if (rest) parts.push(convertChunk(rest));

  return parts.join(" ").trim();
}

function formatBillDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

export default function SalesInvoiceBillModal({
  invoiceId,
  initialStaffMode = false,
  autoDownload = false,
  onClose,
  onCancelled,
  onToast,
}: SalesInvoiceBillModalProps) {
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<BillInvoice | null>(null);
  const [company, setCompany] = useState<CompanyInfo>({
    name: "MODERN ENTERPRISE",
    address: "OPP HOTEL DOLLY INN BIDHAN ROAD, SILIGURI-01",
    phone: "9832690777, 9932073782",
    email: "MODERNENTERPRISESLG@GMAIL.COM",
  });
  const [staffMode, setStaffMode] = useState(false);
  const [assignStaffOpen, setAssignStaffOpen] = useState(false);
  const [printAfterAssign, setPrintAfterAssign] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  // Covers the print buttons and the browser's own Ctrl+P
  useEffect(() => {
    if (!invoiceId) return;
    window.addEventListener("beforeprint", fitBillToOnePage);
    return () => window.removeEventListener("beforeprint", fitBillToOnePage);
  }, [invoiceId]);

  useEffect(() => {
    if (!autoDownload || !invoiceId || loading || !invoice) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      await downloadBillPdf("invoice-print-area", invoice.invoiceNo || "sales-invoice");
      if (!cancelled) onCloseRef.current();
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [autoDownload, invoiceId, loading, invoice]);

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;

    async function loadBill() {
      setLoading(true);
      setInvoice(null);
      setError(null);
      setStaffMode(initialStaffMode);
      try {
        const headers = getClientAuthHeaders();
        const [invRes, compRes] = await Promise.all([
          fetch(`/api/sales-invoices/${invoiceId}`, { headers }),
          fetch("/api/company", { headers }),
        ]);

        const invJson = await invRes.json();
        if (!invRes.ok) {
          throw new Error(invJson.error || "Failed to load invoice bill");
        }
        const compJson = compRes.ok ? await compRes.json() : null;

        if (!active) return;
        setInvoice(invJson);
        if (compJson && (compJson.name || compJson.address || compJson.gstin || compJson.state)) {
          setCompany((prev) => ({
            name: compJson.name || prev.name,
            address: compJson.address || prev.address,
            state: compJson.state || prev.state,
            phone: compJson.mobile || compJson.phone || prev.phone,
            email: compJson.email || prev.email,
            gstin: compJson.gstin || prev.gstin,
          }));
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load invoice bill");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBill();
    return () => {
      active = false;
    };
  }, [invoiceId, initialStaffMode]);

  if (!invoiceId) return null;

  async function triggerPrint(isStaff: boolean) {
    if (!invoiceId) return;
    setStaffMode(isStaff);
    try {
      await fetch(`/api/sales-invoices/${invoiceId}/print`, {
        method: "POST",
        headers: getClientAuthHeaders(),
      });
    } catch {
      // Non-blocking: still allow browser print
    }
    setTimeout(() => {
      window.print();
    }, 60);
  }

  function handleCancelInvoice() {
    if (!invoiceId || !invoice) return;
    setConfirmCancelOpen(true);
  }

  async function confirmCancelInvoice() {
    if (!invoiceId || !invoice) return;

    setCancelling(true);
    try {
      const res = await fetch(`/api/sales-invoices/${invoiceId}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({ cancel: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to cancel invoice");
      }
      setConfirmCancelOpen(false);
      onToast(`Invoice ${invoice.invoiceNo} cancelled`);
      onCancelled();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setCancelling(false);
    }
  }

  const grandTotal = Number(invoice?.grandTotal ?? 0);
  const discount = Number(invoice?.discount ?? 0);
  const shippingCharge = Number(invoice?.shippingCharge ?? 0);
  const extraCharge = Number(invoice?.extraCharge ?? 0);
  const payableAmount = Number(invoice?.payableAmount ?? grandTotal);
  const dueAmount = Number(invoice?.dueAmount ?? 0);
  const receivedAmount = Math.max(0, payableAmount - dueAmount);
  const lines = invoice?.items || [];
  const totalProductQty =
    Math.round(
      lines.reduce((sum, l) => sum + (isProductLine(l) ? Number(l.quantity ?? 1) || 0 : 0), 0) * 100,
    ) / 100;

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-5 ${
        autoDownload ? "pointer-events-none opacity-0" : ""
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-modal-title"
        className="flex max-h-[95vh] w-full max-w-[95vw] flex-col rounded-none bg-white shadow-2xl xl:max-w-[1280px]"
      >
        {/* Top Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-3.5 print:hidden">
          <h2 id="bill-modal-title" className="text-lg font-bold text-slate-900">
            Sales Invoice : {invoice?.invoiceNo}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-6 py-4">
          {/* Action Buttons Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={loading || !invoice}
                onClick={() => triggerPrint(false)}
                className="btn-add"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                Print Normal
              </button>

              <button
                type="button"
                disabled={loading || !invoice}
                onClick={() => {
                  const hasStaff = Boolean(
                    typeof invoice?.staff === "object"
                      ? invoice.staff?._id || invoice.staff?.name
                      : invoice?.staff
                  );
                  if (hasStaff) {
                    triggerPrint(true);
                  } else {
                    setPrintAfterAssign(true);
                    setAssignStaffOpen(true);
                  }
                }}
                className="btn-search px-4"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                Print Staff
              </button>

              <button
                type="button"
                disabled={loading || !invoice}
                onClick={() => {
                  setPrintAfterAssign(false);
                  setAssignStaffOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Edit Staff
              </button>

              <button
                type="button"
                disabled={loading || !invoice}
                onClick={() => downloadBillPdf("invoice-print-area", invoice?.invoiceNo || "sales-invoice")}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                </svg>
                Download
              </button>
            </div>

            <button
              type="button"
              disabled={loading || cancelling || !invoice || invoice.isCancel}
              onClick={handleCancelInvoice}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>×</span>
              <span>
                {invoice?.isCancel
                  ? "Cancelled"
                  : cancelling
                    ? "Cancelling..."
                    : "Cancel Invoice"}
              </span>
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading invoice bill...
            </div>
          ) : invoice ? (
            /* Printable Bill Container */
            <div
              id="invoice-print-area"
              className="fit-one-page mx-auto max-w-[720px] bg-white text-black"
              style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
            >
              {staffMode && (() => {
                const partyType =
                  invoice.customerType ||
                  (typeof invoice.customer === "object" ? invoice.customer?.type : undefined);
                return (
                  <div className="mb-2 text-center text-[22px] font-bold uppercase leading-tight">
                    {typeof invoice.staff === "object" && invoice.staff?.name
                      ? `CUTTER : ${invoice.staff.name}`
                      : "STAFF COPY"}
                    {partyType ? ` (${partyType})` : ""}
                  </div>
                );
              })()}
              <div className="border border-black">
                {/* Company Header */}
                <div className="flex items-center border-b border-black px-2 py-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand-logo.png"
                    alt="Modern Enterprise"
                    className="h-[84px] w-[84px] shrink-0 object-contain"
                    style={{ background: "linear-gradient(#f8f0c0 50%, #c3a878 50%)" }}
                  />
                  <div className="min-w-0 flex-1 text-center text-[15px] leading-[1.3]">
                    <h3 className="text-[28px] font-bold! uppercase leading-[1.1]">
                      {company.name}
                    </h3>
                    {company.address && <p className="uppercase">{company.address}</p>}
                    {company.phone && <p>Phone No : {company.phone}</p>}
                    {company.email && <p>Email : {company.email.toLowerCase()}</p>}
                    {(company.gstin || company.state) && (
                      <p className="text-[13px] uppercase">
                        {company.gstin && <span className="font-bold">GSTIN : {company.gstin}</span>}
                        {company.gstin && company.state ? " | " : ""}
                        {company.state && <span>State : {company.state}</span>}
                      </p>
                    )}
                  </div>
                  {/* Same width as the logo, so the text is centered on the page */}
                  <div className="w-[84px] shrink-0" aria-hidden="true" />
                </div>

                {/* Buyer & Invoice Meta */}
                <div className="grid min-h-[92px] grid-cols-2 text-[15px] leading-[1.3]">
                  <div className="border-r border-black px-2 py-1">
                    <div className="font-bold">Buyer&apos;s Name and Address</div>
                    <div className="uppercase">{invoice.customerName || "CASH"}</div>
                    {invoice.customerMobile && <div>Phone No.: {invoice.customerMobile}</div>}
                    {invoice.address && <div>{invoice.address}</div>}
                  </div>

                  <div>
                    <div className="border-b border-black px-2 py-1">
                      <div>
                        <span className="font-bold">Invoice No : </span>
                        <span>{invoice.invoiceNo}</span>
                      </div>
                      <div>
                        <span className="font-bold">Invoice Date : </span>
                        <span>{formatBillDate(invoice.invoiceDate)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-2 border border-black">
                {/* Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="[&_th]:font-bold!">
                      <tr className="border-b border-black">
                        <th className="w-14 border-r border-black px-2 py-1.5 font-semibold">
                          Sl No
                        </th>
                        <th className="border-r border-black px-2 py-1.5 text-center font-semibold">
                          Item Name
                        </th>
                        <th className="border-r border-black px-2 py-1.5 font-semibold">
                          Item Description
                        </th>
                        {!staffMode && (
                          <th className="w-28 border-r border-black px-2 py-1.5 font-semibold">
                            Whole Sale Price
                          </th>
                        )}
                        {!staffMode && (
                          <th className="w-24 border-r border-black px-2 py-1.5 font-semibold">
                            Unit Price
                          </th>
                        )}
                        {!staffMode && (
                          <th className="w-24 border-r border-black px-2 py-1.5 font-semibold">
                            Total Area
                          </th>
                        )}
                        <th className={`w-16 px-2 py-1.5 font-semibold ${!staffMode ? "border-r border-black" : ""}`}>
                          Qty
                        </th>
                        {!staffMode && (
                          <th className="w-24 px-2 py-1.5 text-right font-semibold">
                            Net Price
                          </th>
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {lines.map((line, idx) => {
                        return (
                          <tr key={line._id || idx} className="border-b border-black align-top">
                            <td className="border-r border-black px-2 py-2">
                              {idx + 1}
                            </td>
                            <td className="border-r border-black px-2 py-2 text-center">
                              <div className="font-bold uppercase">
                                {line.itemName || "-"}
                              </div>
                              {line.cuttingSize && (
                                <div className="mt-0.5 text-[10px]">
                                  {line.cuttingSize}
                                </div>
                              )}
                            </td>
                            <td className="border-r border-black px-2 py-2">
                              {line.description || ""}
                            </td>
                            {!staffMode && (
                              <td className="border-r border-black px-2 py-2">
                                {line.wholesalePrice ?? 0}
                              </td>
                            )}
                            {!staffMode && (
                              <td className="border-r border-black px-2 py-2">
                                {line.unitPrice ?? 0}
                              </td>
                            )}
                            {!staffMode && (
                              <td className="border-r border-black px-2 py-2">
                                {line.area ?? 0}
                              </td>
                            )}
                            <td className={`px-2 py-2 ${!staffMode ? "border-r border-black" : ""}`}>
                              {line.quantity ?? 1}
                            </td>
                            {!staffMode && (
                              <td className="px-2 py-2 text-right font-medium">
                                {line.netPrice ?? 0}
                              </td>
                            )}
                          </tr>
                        );
                      })}

                      {/* Vertical-lined empty space matching bill layout */}
                      {lines.length < 5 && (
                        <tr
                          className={
                            lines.length <= 2
                              ? "h-28 print:h-24"
                              : lines.length <= 4
                                ? "h-16 print:h-14"
                                : "h-8"
                          }
                        >
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          {!staffMode && <td className="border-r border-black" />}
                          {!staffMode && <td className="border-r border-black" />}
                          {!staffMode && <td className="border-r border-black" />}
                          <td className={!staffMode ? "border-r border-black" : ""} />
                          {!staffMode && <td />}
                        </tr>
                      )}

                      {/* Counts products only, not accessories or services */}
                      <tr className="border-t border-black font-bold">
                        <td
                          colSpan={staffMode ? 3 : 6}
                          className="border-r border-black px-2 py-1.5 text-right"
                        >
                          Total Product Qty :
                        </td>
                        <td className={`px-2 py-1.5 ${!staffMode ? "border-r border-black" : ""}`}>
                          {totalProductQty}
                        </td>
                        {!staffMode && <td />}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Terms & Totals Section */}
                <div className="grid grid-cols-12 border-t border-black">
                  <div className="col-span-6 border-r border-black px-3 py-2 text-[10px]">
                    <div className="font-bold">Terms &amp; Conditions:</div>
                    <ol className="mt-1 space-y-0.5 text-[9.5px] leading-snug">
                      <li>1. Receive your goods between 10days from the delivery date.</li>
                      <li>2. Check your goods before delivery, after deliver goods can not be changed.</li>
                      <li>3. Order can not cancelled after placing.</li>
                      <li>4. Advance and payment is not refundable, only can be adjusted.</li>
                      <li>5. Delivery date is not fixed, it can be changed.</li>
                      <li>6. Delivery at customer own risk.</li>
                    </ol>
                  </div>

                  <div className="col-span-6 text-[10.5px]">
                    <div className="flex items-center justify-between border-b border-black px-3 py-1">
                      <span className="font-bold">Total Amount :</span>
                      <span className="font-bold">{grandTotal}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-black px-3 py-1">
                      <span>Discount (-) :</span>
                      <span>{discount}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-black px-3 py-1">
                      <span>Shipping Charges(+) :</span>
                      <span>{shippingCharge}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-black px-3 py-1">
                      <span>Extra Charges(+) :</span>
                      <span>{extraCharge}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-black px-3 py-1 font-bold">
                      <span>Grand Total :</span>
                      <span>{payableAmount}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-black px-3 py-1">
                      <span>Received Amount :</span>
                      <span>{receivedAmount}</span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-1">
                      <span>Due Amount :</span>
                      <span>{dueAmount}</span>
                    </div>
                  </div>
                </div>

                {/* Amount in Words */}
                <div className="border-t border-black px-3 py-1.5 text-[11px]">
                  <span className="font-bold">Amount in Words : </span>
                  <span>{numberToWords(payableAmount)} Only</span>
                </div>
              </div>

              {/* Signature Box */}
              <div className="mt-3 grid grid-cols-2 border border-black text-[11px] print:mt-2">
                <div className="flex h-20 items-end justify-center border-r border-black pb-2 print:h-16">
                  <span>Customer&apos;s Signature</span>
                </div>
                <div className="flex h-20 flex-col items-center justify-between py-2 print:h-16">
                  <span className="font-bold">
                    For {company.name || "Modern Enterprise"}
                  </span>
                  <span>Authorized Signatory</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Cancel Sales Invoice"
        message="Are you sure you want to cancel this sales invoice?"
        highlightText={invoice?.invoiceNo || undefined}
        subMessage="This will mark the invoice as cancelled."
        confirmLabel={cancelling ? "Cancelling..." : "Cancel Invoice"}
        cancelLabel="Keep Invoice"
        variant="danger"
        loading={cancelling}
        onConfirm={confirmCancelInvoice}
        onCancel={() => setConfirmCancelOpen(false)}
      />

      <AssignStaffModal
        invoiceId={assignStaffOpen ? invoiceId : null}
        onClose={() => setAssignStaffOpen(false)}
        onAssigned={async (invId) => {
          setAssignStaffOpen(false);
          try {
            const res = await fetch(`/api/sales-invoices/${invId}`, {
              headers: getClientAuthHeaders(),
            });
            if (res.ok) {
              const updated = (await res.json()) as BillInvoice;
              setInvoice(updated);
            }
          } catch {
            // non-blocking
          }
          onCancelled();
          if (printAfterAssign) {
            triggerPrint(true);
          } else {
            setStaffMode(true);
          }
        }}
        onToast={onToast}
      />
    </div>
  );
}
