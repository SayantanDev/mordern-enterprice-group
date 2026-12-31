"use client";
import { downloadBillPdf } from "@/utils/downloadBillPdf";

import React, { useEffect, useState } from "react";
import BrandLogo from "./BrandLogo";
import { getClientAuthHeaders } from "@/utils/clientAuth";

export interface MoneyReceiptPrintData {
  id: string;
  receiptDate: string;
  customerName: string;
  customerMobile?: string;
  amount: number;
  mode: string;
  remarks: string;
  receivedBy: string;
}

interface CompanyInfo {
  name?: string;
  address?: string;
  state?: string;
  phone?: string;
  email?: string;
  gstin?: string;
}

interface MoneyReceiptPrintModalProps {
  receipt: MoneyReceiptPrintData | null;
  onClose: () => void;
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

export default function MoneyReceiptPrintModal({
  receipt,
  onClose,
}: MoneyReceiptPrintModalProps) {
  const [company, setCompany] = useState<CompanyInfo>({
    name: "MODERN ENTERPRISE",
    address: "OPP HOTEL DOLLY INN BIDHAN ROAD, SILIGURI-01",
    phone: "8436692777,7908013780",
    email: "MODERNENTERPRISESLG@GMAIL.COM",
  });

  useEffect(() => {
    if (!receipt) return;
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
  }, [receipt, onClose]);

  useEffect(() => {
    if (!receipt) return;
    let active = true;
    fetch("/api/company", { headers: getClientAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((compJson) => {
        if (!active || !compJson) return;
        setCompany((prev) => ({
          name: compJson.name || prev.name,
          address: compJson.address || prev.address,
          state: compJson.state || prev.state,
          phone: compJson.mobile || compJson.phone || prev.phone,
          email: compJson.email || prev.email,
          gstin: compJson.gstin || prev.gstin,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [receipt]);

  if (!receipt) return null;

  const paddedMrNo = `MR-${String(receipt.id).padStart(4, "0")}`;
  const descriptionText = receipt.remarks
    ? `PAYMENT (${receipt.mode}) - ${receipt.remarks}`
    : "PAYMENT";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-none bg-white shadow-2xl"
      >
        {/* Top Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-3.5">
          <h2 className="text-lg font-bold text-slate-900">Money Receipt</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-add"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                Print Money Receipt
              </button>
              <button
                type="button"
                onClick={() => downloadBillPdf("invoice-print-area", paddedMrNo)}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                </svg>
                Download
              </button>
            </div>
          </div>

          {/* Printable Receipt Matching Screenshot */}
          <div id="invoice-print-area" className="bg-white text-black">
            <h3 className="mb-1 text-center text-base font-bold text-black">
              Money Receipt
            </h3>

            {/* Top Header & Buyer Box */}
            <div className="border border-black">
              {/* Company Header */}
              <div className="relative flex items-center justify-center border-b border-black px-4 py-2.5">
                <div className="absolute left-4 hidden sm:block">
                  <BrandLogo size="lg" />
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold uppercase tracking-wide">
                    {company.name}
                  </div>
                  {company.address && (
                    <div className="text-[10px] uppercase">{company.address}</div>
                  )}
                  
                  {company.phone && (
                    <div className="text-[10px]">Phone No : {company.phone}</div>
                  )}
                  {company.email && (
                    <div className="text-[10px]">Email :{company.email}</div>
                  )}
                  {company.gstin && (
                    <div className="text-[10px] font-semibold uppercase">
                      GSTIN : {company.gstin}
                    </div>
                  )}

                  {company.state && (
                    <div className="text-[10px] uppercase">State : {company.state}</div>
                  )}
                </div>
              </div>

              {/* Buyer & MR No Row */}
              <div className="grid grid-cols-12 text-[11px]">
                <div className="col-span-6 border-r border-black px-2.5 py-2">
                  <div className="font-bold">Buyer&apos;s Name and Address</div>
                  <div className="mt-0.5 uppercase">{receipt.customerName}</div>
                  {receipt.customerMobile && (
                    <div className="mt-0.5">Phone No. {receipt.customerMobile}</div>
                  )}
                </div>
                <div className="col-span-6 px-2.5 py-2">
                  <div>
                    <span className="font-bold">Mr No : </span>
                    <span>{paddedMrNo}</span>
                  </div>
                  <div className="mt-0.5 border-b border-black pb-1">
                    <span className="font-bold">Date : </span>
                    <span>{receipt.receiptDate}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Description & Amount Table */}
            <div className="mt-3 border border-black">
              <table className="w-full border-collapse text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-black">
                    <th className="w-16 border-r border-black px-2.5 py-1.5 font-bold">
                      Sl No
                    </th>
                    <th className="border-r border-black px-2.5 py-1.5 font-bold">
                      Description
                    </th>
                    <th className="w-36 px-2.5 py-1.5 text-center font-bold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-black">
                    <td className="border-r border-black px-2.5 py-1.5">1</td>
                    <td className="border-r border-black px-2.5 py-1.5 uppercase">
                      {descriptionText}
                    </td>
                    <td className="px-2.5 py-1.5 text-center">
                      {receipt.amount}
                    </td>
                  </tr>
                  {/* Tall spacer matching screenshot */}
                  <tr className="h-64 print:h-80">
                    <td className="border-r border-black" />
                    <td className="border-r border-black" />
                    <td />
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="border-t border-black">
                    <td colSpan={2} className="border-r border-black px-2.5 py-1.5">
                      <span className="font-bold">Amount in Words : </span>
                      <span className="ml-1">
                        {numberToWords(receipt.amount)} Only
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-center font-bold">
                      Total : {receipt.amount}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Signature Box */}
            <div className="mt-5 grid grid-cols-2 border border-black text-[11px]">
              <div className="flex h-20 items-end justify-center border-r border-black pb-1.5">
                <span>Customer&apos;s Signature</span>
              </div>
              <div className="flex h-20 flex-col items-center justify-between py-1.5">
                <span className="font-bold">
                  For {company.name || "Modern Enterprise"}
                </span>
                <span>Authorized Signatory</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
