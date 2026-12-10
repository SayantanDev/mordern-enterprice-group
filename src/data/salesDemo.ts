export type InvoicePaymentStatus = "PAID" | "UNPAID" | "PARTIAL PAID";

export interface SalesInvoiceRow {
  id: string;
  invoiceNo: string;
  invoiceBadgeColor: "green" | "blue";
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  deliveryDate: string;
  total: number;
  due: number;
  invoiceStatus: InvoicePaymentStatus;
  statusDelivered: boolean;
  txnDate: string;
  staffPrimary: string;
  staffSecondary?: string;
}

/**
 * Demo Sales Invoice list matching the UI screenshot.
 * Later, replace this with data fetched from GET /api/sales-invoices.
 */
export const DEMO_SALES_INVOICES: SalesInvoiceRow[] = [
  {
    id: "1",
    invoiceNo: "ME26/4829",
    invoiceBadgeColor: "green",
    customerName: "CASH",
    deliveryDate: "",
    total: 140,
    due: 0,
    invoiceStatus: "PAID",
    statusDelivered: true,
    txnDate: "04-12-2026 11:18 AM",
    staffPrimary: "SABANA",
  },
  {
    id: "2",
    invoiceNo: "ME26/4828",
    invoiceBadgeColor: "blue",
    customerName: "UTTAM",
    customerPhone: "8597261250",
    deliveryDate: "",
    total: 7675,
    due: 7675,
    invoiceStatus: "UNPAID",
    statusDelivered: false,
    txnDate: "04-12-2026 10:31 AM",
    staffPrimary: "SABANA",
    staffSecondary: "ROHAN",
  },
  {
    id: "3",
    invoiceNo: "ME26/4827",
    invoiceBadgeColor: "blue",
    customerName: "AVI'S COLLECTION",
    customerPhone: "9832388330",
    deliveryDate: "",
    total: 25020,
    due: 25020,
    invoiceStatus: "UNPAID",
    statusDelivered: false,
    txnDate: "03-12-2026 07:46 PM",
    staffPrimary: "LUCKY",
    staffSecondary: "ROHAN",
  },
  {
    id: "4",
    invoiceNo: "ME26/4826",
    invoiceBadgeColor: "green",
    customerName: "RANJAN ROY",
    customerPhone: "7003789734",
    deliveryDate: "",
    total: 938,
    due: 938,
    invoiceStatus: "UNPAID",
    statusDelivered: false,
    txnDate: "03-12-2026 06:34 PM",
    staffPrimary: "ROHAN",
  },
  {
    id: "5",
    invoiceNo: "ME26/4825",
    invoiceBadgeColor: "green",
    customerName: "J.B AUTO MOBILES",
    customerPhone: "9832063608",
    deliveryDate: "",
    total: 1967,
    due: 967,
    invoiceStatus: "PARTIAL PAID",
    statusDelivered: false,
    txnDate: "03-12-2026 06:20 PM",
    staffPrimary: "SABANA",
  },
  {
    id: "6",
    invoiceNo: "ME26/4824",
    invoiceBadgeColor: "green",
    customerName: "CASH",
    deliveryDate: "",
    total: 2100,
    due: 0,
    invoiceStatus: "PAID",
    statusDelivered: true,
    txnDate: "03-12-2026 06:11 PM",
    staffPrimary: "SABANA",
  },
];
