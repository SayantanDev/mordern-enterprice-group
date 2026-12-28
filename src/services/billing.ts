// Invoice numbering, line/total maths, and keeping due amounts & party balances consistent.
import * as M from '@/models';
import { round2, bad } from '@/utils/http';
import { isCashName, mobileKey, mobileRegex, sameMobile } from '@/utils/mobile';

// ---------- numbering ----------
// Same as the portal: Company Details holds a prefix (e.g. "ME26/") and the NEXT sequence number (e.g. 4727).
// Each new bill takes prefix + 4-digit sequence and the sequence is incremented atomically.
// peek=true returns the next number without consuming it.
async function takeNumber(
  prefixField: 'salesPrefix' | 'purchasePrefix',
  seqField: 'salesSequence' | 'purchaseSequence',
  peek = false
): Promise<string> {
  const c = peek
    ? await M.Company.findById(1).lean()
    : await M.Company.findOneAndUpdate({ _id: 1 }, { $inc: { [seqField]: 1 } }, { new: false, upsert: true }).lean();
  const seq = Number(c?.[seqField]) || 1;
  return `${c?.[prefixField] || ''}${String(seq).padStart(4, '0')}`;
}

export const nextSalesInvoiceNo = (peek?: boolean) => takeNumber('salesPrefix', 'salesSequence', peek === true);
export const nextPurchaseInvoiceNo = (peek?: boolean) => takeNumber('purchasePrefix', 'purchaseSequence', peek === true);

// ---------- maths ----------
// netPrice = (area > 0 ? area : 1) * quantity * unitPrice   (glass is priced per sq.ft)
export function computeSalesLines(lines: Record<string, unknown>[] = []) {
  if (!Array.isArray(lines) || !lines.length) throw bad('At least one item line is required');
  return lines.map((l, i) => {
    if (!l.item && !l.itemName) throw bad(`Line ${i + 1}: item is required`);
    const quantity = Number(l.quantity) || 0;
    if (quantity <= 0) throw bad(`Line ${i + 1}: quantity must be > 0`);
    const height = Number(l.height) || 0;
    const width = Number(l.width) || 0;
    const isService = String(l.itemType || '').toUpperCase() === 'SERVICE';
    let area = Number(l.area) || 0;
    if (!area && (isService ? height || width : height && width)) {
      area = isService
        ? round2(((height + width) * 2) / 12)
        : round2((height * width) / 144); // inches -> sq.ft (Product) or r.ft (Service)
    }
    const unitPrice = Number(l.unitPrice) || 0;
        const fromShop = Math.max(0, Number(l.fromShop) || 0);
    let fromGodown = Math.max(0, Number(l.fromGodown) || 0);
    // Old flow / no split sent → pull everything from Godown (safe default)
    if (!fromGodown && !fromShop) fromGodown = quantity;
    return {
      ...l,
      quantity,
      height,
      width,
      area,
      unitPrice,
      fromGodown,
      fromShop,
      netPrice: round2((area > 0 ? area : 1) * quantity * unitPrice),
    };
  });
}

export function computeTotals(lines: { netPrice: number }[], body: Record<string, unknown>) {
  const grandTotal = round2(lines.reduce((s, l) => s + l.netPrice, 0));
  const discount = Number(body.discount) || 0;
  const shippingCharge = Number(body.shippingCharge) || 0;
  const extraCharge = Number(body.extraCharge) || 0;
  const creditNote = Number(body.creditNote) || 0;
  const payableAmount = round2(grandTotal - discount + shippingCharge + extraCharge - creditNote);
  if (payableAmount < 0) throw bad('Payable amount cannot be negative');
  return { grandTotal, discount, shippingCharge, extraCharge, creditNote, payableAmount };
}

export function computePurchaseLines(lines: Record<string, unknown>[] = []) {
  if (!Array.isArray(lines) || !lines.length) throw bad('At least one item line is required');
  return lines.map((l, i) => {
    if (!l.item) throw bad(`Line ${i + 1}: item is required`);
    const quantity = Number(l.quantity) || 0;
    const purchaseCost = Number(l.purchaseCost) || 0;
    const gross = quantity * purchaseCost;
    const discount = Number(l.discount) || 0;
    const discountType = l.discountType === 'PERCENT' ? 'PERCENT' : 'FLAT';
    const discountAmount = round2(discountType === 'PERCENT' ? (gross * discount) / 100 : discount);
    return {
      ...l,
      quantity,
      purchaseCost,
      discount,
      discountType,
      discountAmount,
      totalAmount: round2(gross - discountAmount),
    };
  });
}

// Fill itemName / prices from the item master when only the id is given.
export async function hydrateItems(lines: Record<string, unknown>[]) {
  const ids = [...new Set(lines.map((l) => Number(l.item)).filter(Boolean))];
  const items = new Map((await M.Item.find({ _id: { $in: ids } }).lean()).map((i) => [i._id, i]));
  return lines.map((l) => {
    const it = items.get(Number(l.item));
    if (l.item && !it) throw bad(`Item ${l.item} not found`);
    return {
      ...l,
      item: it?._id,
      itemName: l.itemName || it?.name,
      itemType: l.itemType || it?.type,
      unitPrice: l.unitPrice ?? it?.salesPrice,
      wholesalePrice: l.wholesalePrice ?? it?.wholesalePrice,
    };
  });
}

// ---------- balances ----------
export async function recalcSalesInvoiceDue(invoiceId: number) {
  const inv = await M.SalesInvoice.findById(invoiceId);
  if (!inv) return null;
  const [agg] = await M.SalesPayment.aggregate([
    { $match: { invoice: inv._id, isDeleted: { $ne: true } } },
    { $group: { _id: null, paid: { $sum: '$amount' }, disc: { $sum: { $ifNull: ['$discountApplied', 0] } } } },
  ]);
  inv.dueAmount = inv.isCancel ? 0 : round2(inv.payableAmount - (agg?.paid || 0) - (agg?.disc || 0));
  await inv.save();
  return inv;
}

export async function recalcCustomerBalance(customerId?: number | { _id?: number } | null) {
  const id = typeof customerId === 'object' && customerId !== null ? customerId._id : customerId;
  if (!id) return;
  const [inv] = await M.SalesInvoice.aggregate([
    { $match: { customer: Number(id), isDeleted: { $ne: true }, isCancel: { $ne: true } } },
    { $group: { _id: null, due: { $sum: '$dueAmount' } } },
  ]);
  await M.Customer.updateOne({ _id: Number(id) }, { balance: round2(inv?.due || 0) });
}

export async function recalcPurchaseInvoiceDue(invoiceId: number) {
  const inv = await M.PurchaseInvoice.findById(invoiceId);
  if (!inv) return null;
  const [agg] = await M.PurchasePayment.aggregate([
    { $match: { invoice: inv._id, isDeleted: { $ne: true } } },
    { $group: { _id: null, paid: { $sum: '$amount' } } },
  ]);
  inv.dueAmount = round2(inv.grandTotal - (agg?.paid || 0));
  await inv.save();
  return inv;
}

export async function recalcSupplierBalance(supplierId?: number | { _id?: number } | null) {
  const id = typeof supplierId === 'object' && supplierId !== null ? supplierId._id : supplierId;
  if (!id) return;
  const [agg] = await M.PurchaseInvoice.aggregate([
    { $match: { supplier: Number(id), isDeleted: { $ne: true } } },
    { $group: { _id: null, due: { $sum: '$dueAmount' } } },
  ]);
  await M.Supplier.updateOne({ _id: Number(id) }, { balance: round2(agg?.due || 0) });
}

// Finds a customer by id or mobile, or creates one — the portal does this when billing a new walk-in.
export async function resolveCustomer(body: Record<string, unknown>, userId?: number) {
  if (body.customer) {
    const c = await M.Customer.findById(Number(body.customer));
    if (!c) throw bad(`Customer ${body.customer} not found`);
    return c;
  }
  if (!body.customerName) throw bad('customer or customerName is required');
  if (body.customerMobile) {
    const c = await M.Customer.findOne({ mobile: body.customerMobile, isDeleted: { $ne: true } });
    if (c) return c;
  }
  const c = new M.Customer({
    name: body.customerName,
    mobile: body.customerMobile,
    address: body.address,
    type: body.customerType || 'CASH',
    addedBy: userId,
  });
  await c.save();
  return c;
}

// Finds the ledger a CASH invoice should move to: the customer already holding this mobile number
// (whatever format it was saved in), or a new customer when the number is not in the database.
export async function resolveCashConversion(
  input: { name: string; mobile: string; address?: string; customerId?: number },
  userId?: number
) {
  const name = input.name.trim();
  const mobile = input.mobile.trim();
  if (!mobile) throw bad('Mobile number is required to move a CASH invoice to a customer ledger');

  const key = mobileKey(mobile);
  const matches = await M.Customer.find({
    mobile: key ? { $in: [mobile, mobileRegex(key)] } : mobile,
    isDeleted: { $ne: true },
  }).sort({ _id: 1 });
  // Some numbers belong to several customers: the one picked in the form wins, then same name, then a named one.
  const found =
    matches.find((c) => c._id === input.customerId && sameMobile(c.mobile, mobile)) ||
    matches.find((c) => c.name.trim().toUpperCase() === name.toUpperCase() && !isCashName(c.name)) ||
    matches.find((c) => !isCashName(c.name)) ||
    matches[0];

  if (found && !isCashName(found.name)) return { customer: found, name: found.name };
  if (!name || isCashName(name)) throw bad('Enter the customer name in place of CASH');
  // Ledger exists but is itself called CASH: nameCashLedger renames it once the invoice is saved.
  if (found) return { customer: found, name };
  if (!key) throw bad('Enter a valid 10-digit mobile number');

  const customer = await new M.Customer({
    name,
    mobile: key,
    address: input.address,
    type: 'CASH',
    addedBy: userId,
  }).save();
  return { customer, name };
}

// Gives a mobile-specific ledger still called "CASH" its real name, on the customer and all its records.
// The shared walk-in CASH account has no mobile, so it is never renamed.
export async function nameCashLedger(customerId: number, name: string) {
  const cash = /^\s*cash\s*$/i;
  const res = await M.Customer.updateOne(
    { _id: customerId, name: cash, mobile: { $nin: [null, ''] } },
    { $set: { name } }
  );
  if (!res.modifiedCount) return;
  const filter = { customer: customerId, customerName: cash };
  const change = { $set: { customerName: name } };
  await Promise.all([
    M.SalesInvoice.updateMany(filter, change),
    M.SalesPayment.updateMany(filter, change),
    M.SalesReturn.updateMany(filter, change),
    M.SalesQuotation.updateMany(filter, change),
  ]);
}
