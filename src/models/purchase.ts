import mongoose, { Model, Schema, Types } from 'mongoose';
import { base, BaseFields } from './plugins';
import { PAYMENT_MODES } from './sales';

export interface IPurchaseLine {
  _id?: Types.ObjectId;
  item?: number;
  itemName?: string;
  cuttingSize?: string;
  quantity: number;
  mrp: number;
  purchaseCost: number;
  discountType: 'FLAT' | 'PERCENT';
  discount: number;
  discountAmount: number;
  totalAmount: number;
  returnedQuantity: number;
}

const purchaseLine = new Schema<IPurchaseLine>({
  item: { type: Number, ref: 'Item' },
  itemName: String,
  cuttingSize: String,
  quantity: { type: Number, default: 0 },
  mrp: { type: Number, default: 0 },
  purchaseCost: { type: Number, default: 0 },
  discountType: { type: String, enum: ['FLAT', 'PERCENT'], default: 'FLAT' },
  discount: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 }, // quantity * purchaseCost - discountAmount
  returnedQuantity: { type: Number, default: 0 },
});

// ---------- Purchase invoice ----------
export interface IPurchaseInvoice extends BaseFields {
  invoiceNo: string;
  invoiceRef?: string;
  supplier?: number;
  supplierName?: string;
  supplierMobile?: string;
  purchaseDate: Date;
  receivedDate?: Date;
  godownShowroom?: string;
  items: Types.DocumentArray<IPurchaseLine>;
  grandTotal: number;
  dueAmount: number;
  isPrint: boolean;
  isReturn: boolean;
  isReturning?: boolean;
  purchaseReturn?: number;
}

const purchaseInvoiceSchema = new Schema<IPurchaseInvoice>({
  invoiceNo: { type: String, required: true },
  invoiceRef: String,
  supplier: { type: Number, ref: 'Supplier', index: true },
  supplierName: String,
  supplierMobile: String,
  purchaseDate: { type: Date, default: Date.now, index: true },
  receivedDate: Date,
  godownShowroom: String,
  items: [purchaseLine],
  grandTotal: { type: Number, default: 0 },
  dueAmount: { type: Number, default: 0 },
  isPrint: { type: Boolean, default: false },
  isReturn: { type: Boolean, default: false },
  isReturning: { type: Boolean, default: false },
  purchaseReturn: { type: Number, ref: 'PurchaseReturn' },
});
base(purchaseInvoiceSchema);

export const PurchaseInvoice: Model<IPurchaseInvoice> =
  (mongoose.models.PurchaseInvoice as Model<IPurchaseInvoice>) ||
  mongoose.model<IPurchaseInvoice>('PurchaseInvoice', purchaseInvoiceSchema, 'purchase_invoices');

// ---------- Payment out ----------
export interface IPurchasePayment extends BaseFields {
  invoice?: number;
  invoiceNo?: string;
  supplier?: number;
  supplierName?: string;
  amount: number;
  mode: string;
  txnNo?: string;
  remarks?: string;
  paymentDate: Date;
}

const purchasePaymentSchema = new Schema<IPurchasePayment>({
  invoice: { type: Number, ref: 'PurchaseInvoice', index: true },
  invoiceNo: String,
  supplier: { type: Number, ref: 'Supplier', index: true },
  supplierName: String,
  amount: { type: Number, required: true },
  mode: { type: String, enum: [...PAYMENT_MODES], default: 'CASH' },
  txnNo: String,
  remarks: String,
  paymentDate: { type: Date, default: Date.now },
});
base(purchasePaymentSchema);

export const PurchasePayment: Model<IPurchasePayment> =
  (mongoose.models.PurchasePayment as Model<IPurchasePayment>) ||
  mongoose.model<IPurchasePayment>('PurchasePayment', purchasePaymentSchema, 'purchase_payments');

// ---------- Purchase return ----------
export interface IPurchaseReturnItem {
  line?: Types.ObjectId;
  item?: number;
  itemName?: string;
  purchaseCost?: number;
  returnQuantity?: number;
  amount?: number;
}

export interface IPurchaseReturn extends BaseFields {
  invoice: number;
  invoiceNo?: string;
  supplier?: number;
  supplierName?: string;
  returnDate: Date;
  items: IPurchaseReturnItem[];
  totalAmount: number;
  remarks?: string;
}

const purchaseReturnSchema = new Schema<IPurchaseReturn>({
  invoice: { type: Number, ref: 'PurchaseInvoice', required: true },
  invoiceNo: String,
  supplier: { type: Number, ref: 'Supplier' },
  supplierName: String,
  returnDate: { type: Date, default: Date.now },
  items: [
    {
      line: Schema.Types.ObjectId,
      item: { type: Number, ref: 'Item' },
      itemName: String,
      purchaseCost: Number,
      returnQuantity: Number,
      amount: Number,
    },
  ],
  totalAmount: { type: Number, default: 0 },
  remarks: String,
});
base(purchaseReturnSchema);

export const PurchaseReturn: Model<IPurchaseReturn> =
  (mongoose.models.PurchaseReturn as Model<IPurchaseReturn>) ||
  mongoose.model<IPurchaseReturn>('PurchaseReturn', purchaseReturnSchema, 'purchase_returns');
