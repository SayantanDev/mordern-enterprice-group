"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { SalesInvoiceRow } from "@/data/salesDemo";
type SalesInvoiceTableRow = SalesInvoiceRow & {
  lineStatuses?: string[];
  isCreditCustomer?: boolean;
  cuttingSizes?: string[];
};
import UpdateSalesInvoiceModal from "@/components/UpdateSalesInvoiceModal";
import SalesInvoiceBillModal from "@/components/SalesInvoiceBillModal";
import PayNowModal, { type PayNowModalTarget } from "@/components/PayNowModal";
import AssignStaffModal from "@/components/AssignStaffModal";
import PremiumDatePicker from "@/components/PremiumDatePicker";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface ApiSalesLine {
  _id: string;
  itemName?: string;
  description?: string;
  cuttingSize?: string;
  quantity?: number;
  status?: string;
  deliveryAddress?: string;
  statusUpdatedAt?: string;
}

interface ApiSalesInvoice {
  _id: number | string;
  id?: number | string;
  invoiceNo?: string;
  invoiceDate?: string;
  customerName?: string;
  customerMobile?: string;
  customerType?: "CASH" | "CREDIT";
  customer?:
    | { _id?: number; name?: string; mobile?: string; type?: "CASH" | "CREDIT" }
    | number;
  deliveryDate?: string;
  grandTotal?: number;
  payableAmount?: number;
  dueAmount?: number;
  isDelivered?: boolean;
  staff?: { name?: string } | number;
  addedBy?: { fullName?: string; username?: string } | number;
  quotationAddedBy?: { fullName?: string; username?: string } | number;
  items?: ApiSalesLine[];
}

const LINE_STATUS_OPTIONS = [
  { value: "P", label: "PENDING" },
  { value: "F", label: "IN FACTORY" },
  { value: "RD", label: "READY TO DELIVER" },
  { value: "D", label: "DELIVERED" },
  { value: "N", label: "NOT IN STOCK" },
  { value: "DS", label: "DELIVERY FROM SHOP" },
  { value: "DI", label: "DELIVERY FROM INDUSTRIAL" },
];

const DELIVERED_STATUSES = ["D", "DS", "DI"];

const STATUS_WHITE =
  "border border-slate-300 bg-white text-slate-600 hover:bg-slate-50";
const STATUS_BLACK = "border border-black bg-black text-white hover:bg-neutral-800";

const STATUS_BUTTON_CLASSES: Record<string, string> = {
  RD: "border border-orange-500 bg-orange-500 text-white hover:bg-orange-600",
  F: "border border-sky-400 bg-sky-400 text-white hover:bg-sky-500",
  N: "border border-red-600 bg-red-600 text-white hover:bg-red-700",
};

// One status on every line gives that status's colour. The three delivered
// statuses count as one, so any mix of them is black. Other mixes are white.
function getStatusButtonClass(
  lineStatuses: string[] = [],
  isDelivered = false,
): string {
  if (lineStatuses.length === 0) return isDelivered ? STATUS_BLACK : STATUS_WHITE;
  if (lineStatuses.every((s) => DELIVERED_STATUSES.includes(s))) return STATUS_BLACK;
  const [first] = lineStatuses;
  if (lineStatuses.some((s) => s !== first)) return STATUS_WHITE;
  return STATUS_BUTTON_CLASSES[first] || STATUS_WHITE;
}

interface StatusModalLine {
  lineId: string;
  checked: boolean;
  itemName: string;
  description: string;
  cuttingSize: string;
  quantity: number;
  status: string;
  deliveryAddress: string;
  modifiedBy: string;
  modifiedAt: string;
}

interface StatusModalState {
  invoiceId: string;
  invoiceNo: string;
  customerName: string;
  salesDate: string;
  lines: StatusModalLine[];
}

function formatTxnDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${dd}-${mm}-${yyyy} ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
}

function mapApiInvoiceToRow(doc: ApiSalesInvoice): SalesInvoiceTableRow {
  const total = Number(doc.payableAmount ?? doc.grandTotal ?? 0);
  const due = Number(doc.dueAmount ?? 0);

  let invoiceStatus: SalesInvoiceRow["invoiceStatus"] = "UNPAID";
  if (due <= 0) {
    invoiceStatus = "PAID";
  } else if (due < total) {
    invoiceStatus = "PARTIAL PAID";
  }

  const custObj =
    typeof doc.customer === "object" && doc.customer ? doc.customer : undefined;
  const customerId =
    custObj?._id !== undefined
      ? String(custObj._id)
      : typeof doc.customer === "number"
        ? String(doc.customer)
        : undefined;
  const staffObj =
    typeof doc.staff === "object" && doc.staff ? doc.staff : undefined;
  const addedByObj =
    typeof doc.addedBy === "object" && doc.addedBy ? doc.addedBy : undefined;
  const quotationAddedByObj =
    typeof doc.quotationAddedBy === "object" && doc.quotationAddedBy
      ? doc.quotationAddedBy
      : undefined;

  const quotationCreator =
    quotationAddedByObj?.fullName || quotationAddedByObj?.username;
  const invoiceCreator =
    addedByObj?.fullName || addedByObj?.username;

  const staffPrimary =
    quotationCreator || invoiceCreator || staffObj?.name || "ADMIN";
  const staffSecondary = quotationCreator
    ? invoiceCreator && invoiceCreator !== staffPrimary
      ? invoiceCreator
      : staffObj?.name && staffObj.name !== staffPrimary
        ? staffObj.name
        : undefined
    : staffObj?.name && staffObj.name !== staffPrimary
      ? staffObj.name
      : undefined;

  const lineStatuses = Array.isArray(doc.items)
    ? doc.items.map((it) => String(it.status || "P").toUpperCase())
    : [];
  const statusDelivered =
    lineStatuses.length > 0
      ? lineStatuses.every((s) => s === "D")
      : Boolean(doc.isDelivered);

  const hasCutter = Boolean(
    staffObj?.name || (typeof doc.staff === "number" && doc.staff > 0),
  );

  return {
    id: String(doc._id ?? doc.id ?? ""),
    invoiceNo: doc.invoiceNo || "",
    invoiceBadgeColor: hasCutter ? "green" : "blue",
    isCreditCustomer: (doc.customerType || custObj?.type) === "CREDIT",
    customerId,
    customerName: doc.customerName || custObj?.name || "CASH",
    customerPhone: doc.customerMobile || custObj?.mobile || undefined,
    deliveryDate: doc.deliveryDate || "",
    total,
    due,
    invoiceStatus,
    statusDelivered,
    lineStatuses,
    cuttingSizes: Array.isArray(doc.items)
      ? doc.items.map((it) => it.cuttingSize || "").filter(Boolean)
      : [],
    txnDate: formatTxnDate(doc.invoiceDate),
    staffPrimary: staffPrimary.toUpperCase(),
    staffSecondary: staffSecondary ? staffSecondary.toUpperCase() : undefined,
  };
}

export default function SalesInvoicesPage() {
  const [searchField, setSearchField] = useState<
    | "invoiceNo"
    | "customerName"
    | "customerMobile"
    | "total"
    | "due"
    | "generatedBy"
    | "cuttingSize"
  >("invoiceNo");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<
    "" | "PAID" | "UNPAID" | "PARTIAL PAID"
  >("");
  const [deliveryFilter, setDeliveryFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [invoices, setInvoices] = useState<SalesInvoiceTableRow[]>([]);
  // console.log("invoice is ",invoices);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openPrintId, setOpenPrintId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [statusModal, setStatusModal] = useState<StatusModalState | null>(null);
  const [statusModalLoading, setStatusModalLoading] = useState(false);
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [bulkStatus, setBulkStatus] = useState("");
  const [editInvoiceId, setEditInvoiceId] = useState<string | null>(null);
  const [billInvoiceId, setBillInvoiceId] = useState<string | null>(null);
  const [billStaffMode, setBillStaffMode] = useState(false);
  const [billAutoDownload, setBillAutoDownload] = useState(false);
  const [editStaffInvoiceId, setEditStaffInvoiceId] = useState<string | null>(
    null,
  );
  const [assignStaffInvoiceId, setAssignStaffInvoiceId] = useState<
    string | null
  >(null);
  const [payModalTarget, setPayModalTarget] =
    useState<PayNowModalTarget | null>(null);
  console.log("status model is ", statusModal);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billId = params.get("billInvoiceId");
    if (billId) {
      setBillStaffMode(false);
      setBillInvoiceId(billId);
    }
  }, []);

  useEffect(() => {
    if (!statusModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setStatusModal(null);
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [statusModal]);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchInvoices = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      from?: string;
      to?: string;
      paymentStatus?: string;
      deliveryStatus?: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const targetPage = opts?.page ?? page;
        const targetLimit = opts?.limit ?? limit;
        const params = new URLSearchParams({
          populate: "1",
          page: String(targetPage),
          limit: String(targetLimit),
        });
        if (opts?.search) params.set("search", opts.search);
        if (opts?.from) params.set("from", opts.from);
        if (opts?.to) params.set("to", opts.to);
        if (opts?.paymentStatus) params.set("paymentStatus", opts.paymentStatus);
        if (opts?.deliveryStatus) params.set("deliveryStatus", opts.deliveryStatus);

        const res = await fetch(`/api/sales-invoices?${params.toString()}`, {
          headers: getClientAuthHeaders(),
        });
        const json = (await res.json()) as {
          data?: ApiSalesInvoice[];
          total?: number;
          page?: number;
          pages?: number;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          throw new Error(
            json.error || json.message || "Failed to load sales invoices",
          );
        }

        const rows = (json.data || []).map(mapApiInvoiceToRow);
        setInvoices(rows);
        setTotal(Number(json.total ?? rows.length));
        setTotalPages(Math.max(1, Number(json.pages ?? 1)));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load sales invoices",
        );
      } finally {
        setLoading(false);
      }
    },
    [page, limit],
  );

  useEffect(() => {
    fetchInvoices({
      page,
      limit,
      search: searchQuery.trim() || undefined,
      from: dateFrom || undefined,
      to: dateTo || undefined,
      paymentStatus: paymentFilter || undefined,
      deliveryStatus: deliveryFilter || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit]);

  useLiveRefresh(
    ["sales_invoices", "sales_payments", "sales_returns"],
    () =>
      fetchInvoices({
        page,
        limit,
        search: searchQuery.trim() || undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
        paymentStatus: paymentFilter || undefined,
        deliveryStatus: deliveryFilter || undefined,
      }),
    {
      paused: Boolean(
        editInvoiceId ||
        statusModal ||
        assignStaffInvoiceId ||
        editStaffInvoiceId ||
        payModalTarget ||
        billInvoiceId,
      ),
    },
  );

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        fetchInvoices({
          page: 1,
          limit,
          search: q || undefined,
          from: dateFrom || undefined,
          to: dateTo || undefined,
          paymentStatus: paymentFilter || undefined,
          deliveryStatus: deliveryFilter || undefined,
        });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchField, dateFrom, dateTo, paymentFilter, deliveryFilter]);

  async function openChangeStatusModal(inv: SalesInvoiceRow) {
    setStatusModalLoading(true);
    setBulkStatus("");
    setStatusModal({
      invoiceId: inv.id,
      invoiceNo: inv.invoiceNo,
      customerName: inv.customerName,
      salesDate: inv.txnDate.split(" ")[0] || "",
      lines: [],
    });

    try {
      const res = await fetch(`/api/sales-invoices/${inv.id}`, {
        headers: getClientAuthHeaders(),
      });
      const json = (await res.json()) as ApiSalesInvoice & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load invoice items");
      }

      const d = json.invoiceDate ? new Date(json.invoiceDate) : null;
      const salesDate =
        d && !Number.isNaN(d.getTime())
          ? `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`
          : inv.txnDate.split(" ")[0] || "";

      const staffObj =
        typeof json.staff === "object" && json.staff ? json.staff : undefined;
      const addedByObj =
        typeof json.addedBy === "object" && json.addedBy
          ? json.addedBy
          : undefined;
      const fallbackModBy = (
        staffObj?.name ||
        addedByObj?.fullName ||
        inv.staffPrimary ||
        "ADMIN"
      ).toUpperCase();

      const lines: StatusModalLine[] = (json.items || []).map((item) => {
        const modDate = item.statusUpdatedAt
          ? new Date(item.statusUpdatedAt)
          : d;
        const modStr =
          modDate && !Number.isNaN(modDate.getTime())
            ? `${String(modDate.getDate()).padStart(2, "0")}-${String(modDate.getMonth() + 1).padStart(2, "0")}-${modDate.getFullYear()}`
            : salesDate;
        return {
          lineId: String(item._id),
          checked: true,
          itemName: item.itemName || "-",
          description: item.description || "",
          cuttingSize: item.cuttingSize || "",
          quantity: Number(item.quantity ?? 1),
          status: item.status || "P",
          deliveryAddress: item.deliveryAddress || "",
          modifiedBy: fallbackModBy,
          modifiedAt: modStr,
        };
      });

      setStatusModal({
        invoiceId: inv.id,
        invoiceNo: json.invoiceNo || inv.invoiceNo,
        customerName: json.customerName || inv.customerName,
        salesDate,
        lines,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to load invoice items",
      );
      setStatusModal(null);
    } finally {
      setStatusModalLoading(false);
    }
  }

  function handleBulkStatusChange(newStatus: string) {
    setBulkStatus(newStatus);
    if (!newStatus || !statusModal) return;
    const anyChecked = statusModal.lines.some((l) => l.checked);
    setStatusModal((prev) =>
      prev
        ? {
            ...prev,
            lines: prev.lines.map((l) =>
              !anyChecked || l.checked ? { ...l, status: newStatus } : l,
            ),
          }
        : null,
    );
  }

  async function handleSubmitStatusModal() {
    if (!statusModal) return;
    const targetLines = statusModal.lines.filter((l) => l.checked);
    const linesToUpdate =
      targetLines.length > 0 ? targetLines : statusModal.lines;
    if (linesToUpdate.length === 0) {
      setStatusModal(null);
      return;
    }

    setStatusSubmitting(true);
    try {
      let latestDelivered = statusModal.lines.every((l) => l.status === "D");

      for (const line of linesToUpdate) {
        const res = await fetch(
          `/api/sales-invoices/${statusModal.invoiceId}/items/${line.lineId}/status`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              ...getClientAuthHeaders(),
            },
            body: JSON.stringify({
              status: line.status,
              deliveryAddress: line.deliveryAddress,
            }),
          },
        );
        const json = (await res.json().catch(() => ({}))) as {
          isDelivered?: boolean;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Failed to update line status");
        }
        if (typeof json.isDelivered === "boolean") {
          latestDelivered = json.isDelivered;
        }
      }

      const updatedStatuses = statusModal.lines.map((l) =>
        String(l.status || "P").toUpperCase(),
      );

      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === statusModal.invoiceId
            ? {
                ...inv,
                statusDelivered: latestDelivered,
                lineStatuses: updatedStatuses,
              }
            : inv,
        ),
      );
      showToast(`Status updated for ${statusModal.invoiceNo}`);
      setStatusModal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function handlePayNow(inv: SalesInvoiceRow) {
    try {
      const res = await fetch("/api/sales-payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          invoice: Number(inv.id),
          amount: inv.due,
          mode: "CASH",
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to record payment");
      }
      setInvoices((prev) =>
        prev.map((row) =>
          row.id === inv.id ? { ...row, due: 0, invoiceStatus: "PAID" } : row,
        ),
      );
      showToast(`Payment recorded for ${inv.invoiceNo}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Payment failed");
    }
  }

  const displayedInvoices = invoices.filter((inv) => {
    // ── Payment status filter ──
    if (paymentFilter && inv.invoiceStatus !== paymentFilter) return false;

    // ── Line / Delivery status filter ──
    if (deliveryFilter) {
      if (deliveryFilter === "D") {
        if (!inv.statusDelivered) return false;
      } else if (inv.lineStatuses && inv.lineStatuses.length > 0) {
        if (!inv.lineStatuses.includes(deliveryFilter)) return false;
      } else if (deliveryFilter !== "P" || inv.statusDelivered) {
        return false;
      }
    }

    // ── Text search by selected field ──
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    switch (searchField) {
      case "invoiceNo":
        return inv.invoiceNo.toLowerCase().includes(q);
      case "customerName":
        return inv.customerName.toLowerCase().includes(q);
      case "customerMobile":
        return (inv.customerPhone || "").toLowerCase().includes(q);
      case "total":
        return String(inv.total).toLowerCase().includes(q);
      case "due":
        return String(inv.due).toLowerCase().includes(q);
      case "generatedBy":
        return ( 
          inv.staffPrimary.toLowerCase().includes(q) ||
          (inv.staffSecondary || "").toLowerCase().includes(q)
        );
      case "cuttingSize":
        return (inv.cuttingSizes || []).some((cs) =>
          cs.toLowerCase().includes(q),
        );
      default:
        return true;
    }
  });
  console.log("display Invoices ,", displayedInvoices);

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <h1 className="mb-5 text-[22px] font-bold tracking-tight text-slate-900">
        List Sales Invoice
      </h1>

      {/* Search & Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else
            fetchInvoices({
              page: 1,
              limit,
              search: searchQuery.trim() || undefined,
              from: dateFrom || undefined,
              to: dateTo || undefined,
              paymentStatus: paymentFilter || undefined,
              deliveryStatus: deliveryFilter || undefined,
            });
        }}
        className="mb-5 flex flex-wrap items-center gap-3"
      >
        <select
          value={searchField}
          onChange={(e) =>
            setSearchField(
              e.target.value as
                | "invoiceNo"
                | "customerName"
                | "customerMobile"
                | "total"
                | "generatedBy"
                | "cuttingSize",
            )
          }
          className="input-premium min-w-[155px] font-medium text-slate-700"
        >
          <option value="invoiceNo">INVOICE NO</option>
          <option value="customerName">CUSTOMER NAME</option>
          <option value="customerMobile">CUSTOMER MOBILE</option>
          <option value="total">TOTAL</option>
          <option value="generatedBy">GENERATED BY</option>
          <option value="cuttingSize">CUTTING SIZE / IMEI NO</option>
        </select> 

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH"
          className="input-premium min-w-[220px] flex-1"
        />

        <PremiumDatePicker
          value={dateFrom}
          onChange={setDateFrom}
          placeholder="DATE FROM"
          ariaLabel="Date From"
          headerLabel="Date From"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-40"
        />

        <PremiumDatePicker
          value={dateTo}
          onChange={setDateTo}
          placeholder="DATE TO"
          ariaLabel="Date To"
          headerLabel="Date To"
          rangeStart={dateFrom}
          rangeEnd={dateTo}
          className="w-40"
        />

        {/* <button type="submit" className="btn-search">
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          Search
        </button> */}
        {/* Payment Status filter */}
        <select
          value={paymentFilter}
          onChange={(e) =>
            setPaymentFilter(
              e.target.value as "" | "PAID" | "UNPAID" | "PARTIAL PAID",
            )
          }
          className="input-premium min-w-[160px] font-medium text-slate-700"
        >
          <option value="">ALL PAYMENTS</option>
          <option value="UNPAID">UNPAID</option>
          <option value="PARTIAL PAID">PARTIAL PAID</option>
          <option value="PAID">PAID</option>
        </select>

        {/* Delivery Status filter */}
        <select
          value={deliveryFilter}
          onChange={(e) => setDeliveryFilter(e.target.value)}
          className="input-premium min-w-[160px] font-medium text-slate-700"
        >
          <option value="">ALL STATUS</option>
          {LINE_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setSearchField("invoiceNo");
            setSearchQuery("");
            setDateFrom("");
            setDateTo("");
            setPaymentFilter(""); // 👈 add
            setDeliveryFilter(""); // 👈 add
            if (page !== 1) setPage(1);
            else fetchInvoices({ page: 1, limit });
          }}
          className="btn-search"
        >
          {/* <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg> */}
          Clear
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {/* Pagination — placed ABOVE the table */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[12px] text-slate-600">
        {/* Left: showing count + rows per page */}
        <div className="flex items-center gap-4">
          <span>
            Showing{" "}
            <strong className="font-semibold text-slate-800">
              {total === 0 ? 0 : (page - 1) * limit + 1}
            </strong>
            –
            <strong className="font-semibold text-slate-800">
              {Math.min(page * limit, total)}
            </strong>{" "}
            of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
            entries
          </span>

          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">Rows:</span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-[12px] text-slate-700 transition focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        {/* Right: page controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Prev
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
            )
            .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - arr[idx - 1] > 1) acc.push("ellipsis");
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === "ellipsis" ? (
                <span key={`e-${idx}`} className="px-2 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  disabled={loading}
                  className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2.5 font-medium transition-colors ${
                    item === page
                      ? "border-[#2563eb] bg-[#2563eb] text-white shadow-sm shadow-blue-500/30"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {item}
                </button>
              ),
            )}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Sales Invoice Table (extra room so the last rows' Print menu is not cut off) */}
      <div
        className={`overflow-x-auto border border-slate-200 ${
          displayedInvoices.slice(-3).some((inv) => inv.id === openPrintId)
            ? "pb-36"
            : ""
        }`}
      >
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="w-11 border-r border-slate-200 px-3 py-3 text-center" />
              <th className="border-r border-slate-200 px-3 py-3">
                INVOICE NO
              </th>
              <th className="border-r border-slate-200 px-3 py-3">CUSTOMER</th>
              <th className="border-r border-slate-200 px-3 py-3">
                DELIVERY DATE
              </th>
              <th className="border-r border-slate-200 px-3 py-3">TOTAL</th>
              <th className="border-r border-slate-200 px-3 py-3">DUE</th>
              <th className="border-r border-slate-200 px-3 py-3">
                INVOICE STATUS
              </th>
              <th className="border-r border-slate-200 px-3 py-3">STATUS</th>
              <th className="border-r border-slate-200 px-3 py-3">PAYMENT</th>
              <th className="border-r border-slate-200 px-3 py-3">TXN. DATE</th>
              <th className="px-3 py-3">PRINT</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-[12px]">
            {loading ? (
              <tr>
                <td
                  colSpan={11}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  Loading sales invoices from /api/sales-invoices...
                </td>
              </tr>
            ) : displayedInvoices.length === 0 ? (
              <tr>
                <td
                  colSpan={11}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  No sales invoices found.
                </td>
              </tr>
            ) : (
              displayedInvoices.map((inv) => {
                const statusBadgeClass =
                  inv.invoiceStatus === "PAID"
                    ? "bg-[#54b800] text-white"
                    : inv.invoiceStatus === "UNPAID"
                      ? "bg-[#d9303e] text-white"
                      : "bg-[#f5b700] text-white";

                const invoicePillClass =
                  inv.invoiceBadgeColor === "green"
                    ? "border-[#54b800]/60 text-[#3f8f00]"
                    : "border-blue-500/60 text-blue-600";

                const isCreditCustomer = Boolean(inv.isCreditCustomer);

                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => setEditInvoiceId(inv.id)}
                        title={`Edit ${inv.invoiceNo}`}
                        className="inline-flex items-center justify-center text-[#54b800] hover:opacity-80"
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
                            d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                          />
                        </svg>
                      </button>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setBillStaffMode(false);
                          setBillInvoiceId(inv.id);
                        }}
                        className={`inline-block cursor-pointer rounded-sm border px-3 py-1 text-[11px] font-medium transition-colors hover:bg-slate-50 ${invoicePillClass}`}
                      >
                        {inv.invoiceNo}
                      </button>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <Link
                        href={`/section/sales/customers/ledger?${new URLSearchParams(
                          {
                            ...(inv.customerId
                              ? { customerId: inv.customerId }
                              : {}),
                            customerName: inv.customerName,
                          },
                        ).toString()}`}
                        className={
                          isCreditCustomer
                            ? "inline-block rounded-sm bg-[#dc2626] px-2 py-0.5 font-medium text-white hover:bg-red-700"
                            : "font-medium text-slate-800 underline-offset-2 hover:text-blue-600 hover:underline"
                        }
                      >
                        {inv.customerName}
                      </Link>
                      {inv.customerPhone && (
                        <div className="mt-0.5 text-[10.5px] text-slate-500">
                          {inv.customerPhone}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 text-slate-600">
                      {inv.deliveryDate || ""}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 font-medium text-slate-800">
                      {inv.total}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5 font-medium text-blue-600">
                      {inv.due}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <span
                        className={`inline-block w-28 rounded-sm py-1.5 text-center text-[10.5px] font-semibold uppercase tracking-wide ${statusBadgeClass}`}
                      >
                        {inv.invoiceStatus}
                      </span>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <button
                        type="button"
                        onClick={() => openChangeStatusModal(inv)}
                        className={`w-24 rounded-sm py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide transition-colors ${
                          getStatusButtonClass(inv.lineStatuses, inv.statusDelivered)
                        }`}
                      >
                        CLICK HERE
                      </button>
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      {inv.due > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                            setPayModalTarget({
                              invoiceId: inv.id,
                              invoiceNo: inv.invoiceNo,
                              totalAmount: inv.total,
                              dueAmount: inv.due,
                              payAmount: inv.due,
                              mode: "",
                              txnNo: "",
                              customerName: inv.customerName,
                              paymentDate: todayStr,
                              hasDiscount: false,
                              discountApplied: 0,
                              remarks: "",
                            });
                          }}
                          className="w-24 rounded-sm bg-[#48b800] py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#3fa100]"
                        >
                          PAY NOW
                        </button>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-3.5">
                      <div className="text-[11.5px] text-slate-800">
                        {inv.txnDate}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold uppercase text-slate-800">
                        {inv.staffPrimary}
                        {inv.staffSecondary && (
                          <>
                            {" / "}
                            <span className="text-red-600">
                              {inv.staffSecondary}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="relative px-3 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPrintId((prev) =>
                            prev === inv.id ? null : inv.id,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-[#0ea5b7] px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-cyan-700"
                      >
                        <span>Print</span>
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </button>

                      {openPrintId === inv.id && (
                        <div className="absolute right-3 z-20 mt-1 w-40 rounded border border-slate-200 bg-white py-1 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              setBillAutoDownload(false);
                              setBillStaffMode(false);
                              setBillInvoiceId(inv.id);
                            }}
                            className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-700 hover:bg-slate-50"
                          >
                            PRINT CUSTOMER
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              if (inv.invoiceBadgeColor === "green") {
                                setBillAutoDownload(false);
                                setBillStaffMode(true);
                                setBillInvoiceId(inv.id);
                              } else {
                                setAssignStaffInvoiceId(inv.id);
                              }
                            }}
                            className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-700 hover:bg-slate-50"
                          >
                            PRINT STAFF
                          </button>
                          {/* Green badge = staff already assigned */}
                          {inv.invoiceBadgeColor === "green" && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPrintId(null);
                                setEditStaffInvoiceId(inv.id);
                              }}
                              className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-700 hover:bg-slate-50"
                            >
                              EDIT STAFF
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPrintId(null);
                              setBillAutoDownload(true);
                              setBillStaffMode(false);
                              setBillInvoiceId(inv.id);
                            }}
                            className="block w-full px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-700 hover:bg-slate-50"
                          >
                            DOWNLOAD
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-600">
        <div className="flex items-center gap-3">
          <span>
            Showing{" "}
            <strong className="font-semibold text-slate-800">
              {total === 0 ? 0 : (page - 1) * limit + 1}
            </strong>
            –
            <strong className="font-semibold text-slate-800">
              {Math.min(page * limit, total)}
            </strong>{" "}
            of <strong className="font-semibold text-slate-800">{total}</strong>{" "}
            entries
          </span>

          <label className="flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[12px] text-slate-700 focus:border-amber-500 focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="page-btn"
          >
            Previous
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
            )
            .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - arr[idx - 1] > 1) acc.push("ellipsis");
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === "ellipsis" ? (
                <span key={`e-${idx}`} className="px-2 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  disabled={loading}
                  className={
                    item === page
                      ? "page-btn-active"
                      : "page-btn min-w-[32px] px-2.5"
                  }
                >
                  {item}
                </button>
              ),
            )}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="page-btn"
          >
            Next
          </button>
        </div>
      </div>

      {/* Change Status Modal */}
      {statusModal && (
        <div
          onClick={() => setStatusModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-status-modal-title"
            className="flex max-h-[90vh] w-full max-w-[1060px] flex-col rounded-none bg-white shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between px-6 py-4">
              <h2
                id="change-status-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Change Status
              </h2>
              <button
                type="button"
                onClick={() => setStatusModal(null)}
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

            <div className="overflow-y-auto px-6 pb-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-b-0 border-slate-200 bg-white px-4 py-3 text-[12px] font-bold uppercase text-slate-800">
                <div>
                  INVOICE NO :{" "}
                  <span className="font-semibold">{statusModal.invoiceNo}</span>
                </div>
                <div>
                  CUSTOMER NAME :{" "}
                  <span className="font-semibold">
                    {statusModal.customerName}
                  </span>
                </div>
                <div>
                  SALES DATE :{" "}
                  <span className="font-semibold">{statusModal.salesDate}</span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
                      <th className="w-10 border-r border-slate-200 px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={
                            statusModal.lines.length > 0 &&
                            statusModal.lines.every((l) => l.checked)
                          }
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setStatusModal((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    lines: prev.lines.map((l) => ({
                                      ...l,
                                      checked,
                                    })),
                                  }
                                : null,
                            );
                          }}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#2563eb]"
                        />
                      </th>
                      <th className="w-10 border-r border-slate-200 px-3 py-2.5">
                        #
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2.5">
                        ITEM NAME
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2.5">
                        ITEM DESCRIPTION
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2.5">
                        CUTTING SIZE / IMEI NO.
                      </th>
                      <th className="w-14 border-r border-slate-200 px-3 py-2.5">
                        QTY
                      </th>
                      <th className="w-56 border-r border-slate-200 px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span>STATUS</span>
                          <select
                            value={bulkStatus}
                            onChange={(e) =>
                              handleBulkStatusChange(e.target.value)
                            }
                            className="h-7 rounded border border-slate-300 bg-white px-2 text-[10.5px] font-medium text-slate-700 focus:border-[#2563eb] focus:outline-none"
                          >
                            <option value="">SELECT STATUS</option>
                            {LINE_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </th>
                      <th className="w-48 border-r border-slate-200 px-3 py-2.5">
                        ADDRESS
                      </th>
                      <th className="w-28 px-3 py-2.5">MODIFIED</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
                    {statusModalLoading ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-8 text-center text-xs text-slate-500"
                        >
                          Loading invoice items...
                        </td>
                      </tr>
                    ) : statusModal.lines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-8 text-center text-xs text-slate-500"
                        >
                          No line items found on this invoice.
                        </td>
                      </tr>
                    ) : (
                      statusModal.lines.map((line, idx) => (
                        <tr key={line.lineId} className="hover:bg-slate-50/50">
                          <td className="border-r border-slate-200 px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={line.checked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setStatusModal((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        lines: prev.lines.map((l) =>
                                          l.lineId === line.lineId
                                            ? { ...l, checked }
                                            : l,
                                        ),
                                      }
                                    : null,
                                );
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#2563eb]"
                            />
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            {idx + 1}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3 font-medium">
                            {line.itemName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            {line.description}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            {line.cuttingSize}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            {line.quantity}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            <select
                              value={line.status}
                              onChange={(e) => {
                                const val = e.target.value;
                                setStatusModal((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        lines: prev.lines.map((l) =>
                                          l.lineId === line.lineId
                                            ? { ...l, status: val }
                                            : l,
                                        ),
                                      }
                                    : null,
                                );
                              }}
                              className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-[#2563eb] focus:outline-none"
                            >
                              {LINE_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="border-r border-slate-200 px-3 py-3">
                            <input
                              type="text"
                              value={line.deliveryAddress}
                              onChange={(e) => {
                                const addr = e.target.value;
                                setStatusModal((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        lines: prev.lines.map((l) =>
                                          l.lineId === line.lineId
                                            ? { ...l, deliveryAddress: addr }
                                            : l,
                                        ),
                                      }
                                    : null,
                                );
                              }}
                              className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-[#2563eb] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-3 text-[11px]">
                            <div className="font-semibold uppercase text-slate-800">
                              {line.modifiedBy}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-600">
                              {line.modifiedAt}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={handleSubmitStatusModal}
                  disabled={statusSubmitting || statusModalLoading}
                  className="btn-add px-6"
                >
                  {statusSubmitting ? "Submitting..." : "Submit"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Update Sales Invoice Modal */}
      <UpdateSalesInvoiceModal
        invoiceId={editInvoiceId}
        onClose={() => setEditInvoiceId(null)}
        onSaved={() =>
          fetchInvoices({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
          })
        }
        onToast={showToast}
      />

      {/* Sales Invoice Bill & Print Modal */}
      <SalesInvoiceBillModal
        invoiceId={billInvoiceId}
        initialStaffMode={billStaffMode}
        autoDownload={billAutoDownload}
        onClose={() => {
          setBillInvoiceId(null);
          setBillStaffMode(false);
          setBillAutoDownload(false);
        }}
        onCancelled={() =>
          fetchInvoices({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
          })
        }
        onToast={showToast}
      />

      {/* Assign Staff Modal (for Print Staff) */}
      <AssignStaffModal
        invoiceId={assignStaffInvoiceId}
        onClose={() => setAssignStaffInvoiceId(null)}
        onAssigned={(invId) => {
          fetchInvoices({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
          });
          setBillAutoDownload(false);
          setBillStaffMode(true);
          setBillInvoiceId(invId);
        }}
        onToast={showToast}
      />

      {/* Edit Staff Modal */}
      <AssignStaffModal
        mode="edit"
        invoiceId={editStaffInvoiceId}
        onClose={() => setEditStaffInvoiceId(null)}
        onAssigned={() =>
          fetchInvoices({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
            paymentStatus: paymentFilter || undefined,
            deliveryStatus: deliveryFilter || undefined,
          })
        }
        onToast={showToast}
      />

      {/* Pay Now Modal */}
      <PayNowModal
        target={payModalTarget}
        onClose={() => setPayModalTarget(null)}
        onSaved={() =>
          fetchInvoices({
            page,
            limit,
            search: searchQuery.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
          })
        }
        onToast={showToast}
      />
    </div>
  );
}
