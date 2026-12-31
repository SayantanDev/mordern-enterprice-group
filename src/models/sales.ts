import mongoose, { Model, Schema, Types } from 'mongoose';
import { base, BaseFields } from './plugins';

// Line status used by the "Item Status Report"
export const LINE_STATUS: Record<string, string> = {
  P: 'PENDING',
  F: 'IN FACTORY',
  RD: 'READY TO DELIVER',
  D: 'DELIVERED',
  N: 'NOT IN STOCK',
  DS: 'DELIVERY FROM SHOP',
  DI: 'DELIVERY FROM INDUSTRIAL',
};

export interface ISalesLine {
  _id?: Types.ObjectId;
  item?: number;
  itemName?: string;
  cuttingSize?: string;
  description?: string;
  height?: number;
  width?: number;
  size?: number;
  area?: number;
  quantity: number;
  uom?: string;
  unitPrice: number;
  wholesalePrice: number;
  netPrice: number;
  status: string;
  deliveryAddress?: string;
  returnedQuantity: number;
   
  fromGodown?: number;   // 👈 units taken from Godown
  fromShop?: number;     // 👈 units taken from Shop
  statusUpdatedBy?: number;
  statusUpdatedAt?: Date;
}

const lineSchema = new Schema<ISalesLine>(
  {
    item: { type: Number, ref: 'Item' },
    itemName: String,
    cuttingSize: String, // cutting size / IMEI no
    description: String,
    height: Number,
    width: Number,
    size: Number,
    area: Number, // sq.ft — netPrice = (area || 1) * quantity * unitPrice
    quantity: { type: Number, default: 1 },
    uom: String,
    unitPrice: { type: Number, default: 0 },
    wholesalePrice: { type: Number, default: 0 },
    netPrice: { type: Number, default: 0 },
    status: { type: String, enum: Object.keys(LINE_STATUS), default: 'P' },
    deliveryAddress: String,
    returnedQuantity: { type: Number, default: 0 },
    fromGodown: { type: Number, default: 0 },
    fromShop: { type: Number, default: 0 },
    statusUpdatedBy: { type: Number, ref: 'User' },
    statusUpdatedAt: Date,
  },
  { _id: true }
);

const totals = {
  grandTotal: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  shippingCharge: { type: Number, default: 0 },
  extraCharge: { type: Number, default: 0 },
  creditNote: { type: Number, default: 0 },
  payableAmount: { type: Number, default: 0 },
  dueAmount: { type: Number, default: 0 },
};

const customerSnapshot = {
  customer: { type: Number, ref: 'Customer', index: true },
  customerName: String,
  customerMobile: String,
  customerType: { type: String, enum: ['CASH', 'CREDIT'] as const, default: 'CASH' as const },
  address: String,
  gstNo: String,
};

// ---------- Sales invoice ----------
export interface ISalesInvoice extends BaseFields {
  invoiceNo: string;
  invoiceDate: Date;
  customer?: number;
  customerName?: string;
  customerMobile?: string;
  customerType: 'CASH' | 'CREDIT';
  address?: string;
  gstNo?: string;
  deliveryDate?: string;
  deliveryTime?: string;
  items: Types.DocumentArray<ISalesLine>;
  grandTotal: number;
  discount: number;
  shippingCharge: number;
  extraCharge: number;
  creditNote: number;
  payableAmount: number;
  dueAmount: number;
  isPrint: boolean;
  isDelivered: boolean;
  isReturn: boolean;
  salesReturn?: number;
  isCancel: boolean;
  isReturning?: boolean;
  staff?: number;
  quotation?: number;
  quotationAddedBy?: number;
  duplicateCreated?: boolean;
  ledgerRemarks?: string;
}

const invoiceSchema = new Schema<ISalesInvoice>({
  invoiceNo: { type: String, required: true, index: true },
  invoiceDate: { type: Date, default: Date.now, index: true },
  ...customerSnapshot,
  deliveryDate: String,
  deliveryTime: String,
  items: [lineSchema],
  ...totals,
  isPrint: { type: Boolean, default: false },
  isDelivered: { type: Boolean, default: false },
  isReturn: { type: Boolean, default: false },
  salesReturn: { type: Number, ref: 'SalesReturn' },
  isCancel: { type: Boolean, default: false },
  isReturning: { type: Boolean, default: false },
  staff: { type: Number, ref: 'Staff' },
  quotation: { type: Number, ref: 'SalesQuotation' },
  quotationAddedBy: { type: Number, ref: 'User' },
  duplicateCreated: { type: Boolean, default: false },
  ledgerRemarks: String, // which customer's ledger this came from
});
base(invoiceSchema);
invoiceSchema.index({ invoiceNo: 'text', customerName: 'text', customerMobile: 'text' });
invoiceSchema.index({ invoiceDate: -1, _id: -1 });
invoiceSchema.index({ customer: 1, invoiceDate: -1 });
invoiceSchema.index({ 'items.status': 1 });

const existingInvoiceModel = mongoose.models.SalesInvoice;
const existingInvItemsSchema = (
  existingInvoiceModel?.schema.path('items') as unknown as {
    schema?: { path: (p: string) => { options?: { enum?: string[] } } | undefined };
  }
)?.schema;
if (
  existingInvoiceModel &&
  (!existingInvItemsSchema?.path('fromShop') ||
    !existingInvItemsSchema?.path('status')?.options?.enum?.includes('DS') ||
    !existingInvoiceModel.schema.path('duplicateCreated') ||
    !existingInvoiceModel.schema.path('ledgerRemarks'))
) {
  delete mongoose.models.SalesInvoice;
}

export const SalesInvoice: Model<ISalesInvoice> =
  (mongoose.models.SalesInvoice as Model<ISalesInvoice>) ||
  mongoose.model<ISalesInvoice>('SalesInvoice', invoiceSchema, 'sales_invoices');

// ---------- Payment in ----------
export const PAYMENT_MODES = ['CASH', 'CHEQUE', 'UPI', 'NET BANKING', 'Credit Note', 'CARD', 'OTHER'] as const;

export interface ISalesPayment extends BaseFields {
  invoice?: number;
  invoiceNo?: string;
  customer?: number;
  customerName?: string;
  amount: number;
  totalAmount?: number;
  mode: string;
  txnNo?: string;
  hasDiscount: boolean;
  discountApplied?: number;
  remarks?: string;
  paymentDate: Date;
  isManual: boolean;
  receivedBy?: number;
  receivedByName?: string;
  ledgerRemarks?: string;
}

const paymentSchema = new Schema<ISalesPayment>({
  invoice: { type: Number, ref: 'SalesInvoice', index: true },
  invoiceNo: String,
  customer: { type: Number, ref: 'Customer', index: true },
  customerName: String,
  amount: { type: Number, required: true },
  totalAmount: Number,
  mode: { type: String, enum: [...PAYMENT_MODES], default: 'CASH' },
  txnNo: String,
  hasDiscount: { type: Boolean, default: false },
  discountApplied: Number,
  remarks: String,
  paymentDate: { type: Date, default: Date.now, index: true },
  isManual: { type: Boolean, default: false },
  receivedBy: { type: Number, ref: 'User' },
  receivedByName: String,
  ledgerRemarks: String,
});
base(paymentSchema);

export const SalesPayment: Model<ISalesPayment> =
  (mongoose.models.SalesPayment as Model<ISalesPayment>) ||
  mongoose.model<ISalesPayment>('SalesPayment', paymentSchema, 'sales_payments');

// ---------- Sales return ----------
export interface ISalesReturnItem {
  line?: Types.ObjectId;
  item?: number;
  itemName?: string;
  cuttingSize?: string;
  area?: number;
  unitPrice?: number;
  returnQuantity?: number;
  amount?: number;
}

export interface ISalesReturn extends BaseFields {
  invoice: number;
  invoiceNo?: string;
  customer?: number;
  customerName?: string;
  returnDate: Date;
  items: ISalesReturnItem[];
  totalAmount: number;
  remarks?: string;
  ledgerRemarks?: string;
}

const salesReturnSchema = new Schema<ISalesReturn>({
  invoice: { type: Number, ref: 'SalesInvoice', required: true, index: true },
  invoiceNo: String,
  customer: { type: Number, ref: 'Customer' },
  customerName: String,
  returnDate: { type: Date, default: Date.now },
  items: [
    {
      line: Schema.Types.ObjectId, // SalesInvoice.items._id
      item: { type: Number, ref: 'Item' },
      itemName: String,
      cuttingSize: String,
      area: Number,
      unitPrice: Number,
      returnQuantity: Number,
      amount: Number,
    },
  ],
  totalAmount: { type: Number, default: 0 },
  remarks: String,
  ledgerRemarks: String,
});
base(salesReturnSchema);

export const SalesReturn: Model<ISalesReturn> =
  (mongoose.models.SalesReturn as Model<ISalesReturn>) ||
  mongoose.model<ISalesReturn>('SalesReturn', salesReturnSchema, 'sales_returns');

// ---------- Quotation / Estimate ----------
export interface ISalesQuotation extends BaseFields {
  quotationNo?: string;
  quotationDate: Date;
  dueDate?: Date;
  customer?: number;
  customerName?: string;
  customerMobile?: string;
  customerType: 'CASH' | 'CREDIT';
  address?: string;
  gstNo?: string;
  referredBy?: number;
  referredByName?: string;
  body?: string;
  terms?: string;
  items: Types.DocumentArray<ISalesLine>;
  grandTotal: number;
  discount: number;
  shippingCharge: number;
  extraCharge: number;
  creditNote: number;
  payableAmount: number;
  dueAmount: number;
  isPrint: boolean;
  salesInvoice?: number;
  isConverting?: boolean;
  isDuplicate?: boolean;
  duplicateUsed?: boolean;
  sourceInvoice?: number;
  staff?: number;
}

const quotationSchema = new Schema<ISalesQuotation>({
  quotationNo: { type: String, index: true },
  quotationDate: { type: Date, default: Date.now, index: true },
  dueDate: Date,
  ...customerSnapshot,
  referredBy: { type: Number, ref: 'ReferredBy' },
  referredByName: String,
  body: String,
  terms: String,
  items: [lineSchema],
  ...totals,
  isPrint: { type: Boolean, default: false },
  salesInvoice: { type: Number, ref: 'SalesInvoice' }, // set once converted
  isConverting: { type: Boolean, default: false },
  isDuplicate: { type: Boolean, default: false },
  duplicateUsed: { type: Boolean, default: false },
  sourceInvoice: { type: Number, ref: 'SalesInvoice' },
  staff: { type: Number, ref: 'Staff' },
});
base(quotationSchema);

const existingQuotationModel = mongoose.models.SalesQuotation;
const existingQuotItemsSchema = (
  existingQuotationModel?.schema.path('items') as unknown as {
    schema?: { path: (p: string) => { options?: { enum?: string[] } } | undefined };
  }
)?.schema;
if (
  existingQuotationModel &&
  (!existingQuotItemsSchema?.path('fromShop') ||
    !existingQuotItemsSchema?.path('status')?.options?.enum?.includes('DS') ||
    !existingQuotationModel.schema.path('isDuplicate'))
) {
  delete mongoose.models.SalesQuotation;
}

export const SalesQuotation: Model<ISalesQuotation> =
  (mongoose.models.SalesQuotation as Model<ISalesQuotation>) ||
  mongoose.model<ISalesQuotation>('SalesQuotation', quotationSchema, 'sales_quotations');
