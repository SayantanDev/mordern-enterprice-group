import { NextResponse } from 'next/server';
import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, conflict, round2 } from '@/utils/http';
import { publishRealtime } from '@/utils/realtime';
import * as B from '@/services/billing';
import type { ApiContext } from '@/utils/route';

const sync = async (inv: M.IPurchaseInvoice | null) => {
  if (!inv) return;
  await B.recalcPurchaseInvoiceDue(inv._id);
  await B.recalcSupplierBalance(inv.supplier);
};

const baseInvoices = crud(M.PurchaseInvoice, {
  search: ['invoiceNo', 'invoiceRef', 'supplierName', 'supplierMobile'],
  filters: ['supplier', 'isReturn'],
  dateField: 'purchaseDate',
  sort: { purchaseDate: -1, _id: -1 },
  populate: [
    { path: 'supplier', select: 'name mobile balance' },
    { path: 'items.item', select: 'name' },
    { path: 'addedBy', select: 'fullName username' },
  ],
  prepare: async (body, ctx, existing) => {
    const supplierId = Number(body.supplier || existing?.supplier);
    let supplier = supplierId ? await M.Supplier.findById(supplierId) : null;
    if (!supplier && body.supplierName) {
      supplier = await new M.Supplier({
        name: body.supplierName,
        mobile: body.supplierMobile,
        addedBy: ctx.user?._id,
      }).save();
    }
    if (!supplier) throw bad('supplier is required');
    Object.assign(body, {
      supplier: supplier._id,
      supplierName: supplier.name,
      supplierMobile: body.supplierMobile ?? supplier.mobile,
    });
    if (body.items || !existing) {
      const hydrated = await B.hydrateItems((body.items as Record<string, unknown>[]) || []);
      const computed = B.computePurchaseLines(hydrated);
      body.items = computed;
      body.grandTotal = round2(computed.reduce((s, l) => s + l.totalAmount, 0));
    }
    if (!existing && !body.invoiceNo) body.invoiceNo = await B.nextPurchaseInvoiceNo();
    delete body.dueAmount;
    return body;
  },
  afterSave: async (doc, _ctx, before) => {
    await sync(doc);
    if (before && before.supplier !== doc.supplier) {
      await B.recalcSupplierBalance(before.supplier as number | undefined);
    }
  },
});

export const invoices = {
  ...baseInvoices,
  payments: async (ctx: ApiContext) =>
    M.PurchasePayment.find({ invoice: Number(ctx.params.id), isDeleted: { $ne: true } }).lean(),
};

const basePayments = crud(M.PurchasePayment, {
  search: ['invoiceNo', 'supplierName', 'txnNo'],
  filters: ['invoice', 'supplier', 'mode'],
  dateField: 'paymentDate',
  sort: { paymentDate: -1 },
  prepare: async (body, _ctx, existing) => {
    const reserved = Number(body._reservedDue) || 0;
    delete body._reservedDue;
    const inv = await M.PurchaseInvoice.findById(Number(body.invoice || existing?.invoice));
    if (!inv) throw bad('invoice is required and must exist');
    const amount = Number(body.amount ?? existing?.amount);
    if (!(amount > 0)) throw bad('amount must be > 0');
    const allowed = round2(inv.dueAmount + reserved + (existing?.amount || 0));
    if (amount > allowed + 0.001) throw bad(`Amount exceeds due (${allowed})`);
    return {
      ...body,
      invoice: inv._id,
      invoiceNo: inv.invoiceNo,
      supplier: inv.supplier,
      supplierName: inv.supplierName,
    };
  },
  afterSave: async (doc, ctx) => {
    await sync(await M.PurchaseInvoice.findById(doc.invoice));
    if (doc.invoice) {
      publishRealtime({
        collection: 'purchase_invoices',
        id: doc.invoice,
        action: 'update',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
    }
  },
});

export const payments = {
  ...basePayments,
  create: async (ctx: ApiContext) => {
    const invId = Number(ctx.body?.invoice);
    const amount = Number(ctx.body?.amount);
    if (!invId) throw bad('invoice is required and must exist');
    if (!(amount > 0)) throw bad('amount must be > 0');

    const claimed = await M.PurchaseInvoice.findOneAndUpdate(
      {
        _id: invId,
        isDeleted: { $ne: true },
        dueAmount: { $gte: round2(amount - 0.001) },
      },
      { $inc: { dueAmount: -round2(amount) } },
      { new: true }
    );
    if (!claimed) {
      const check = await M.PurchaseInvoice.findById(invId).lean();
      if (!check) throw bad('invoice is required and must exist');
      throw conflict(
        `Purchase due (${check.dueAmount}) changed or was already paid by another user. Refresh and try again.`
      );
    }

    try {
      return await basePayments.create({
        ...ctx,
        body: { ...ctx.body, _reservedDue: round2(amount) },
      });
    } catch (err) {
      await M.PurchaseInvoice.updateOne({ _id: invId }, { $inc: { dueAmount: round2(amount) } });
      throw err;
    }
  },
};

// POST { invoice, items: [{ line, returnQuantity }], remarks }
const baseReturns = crud(M.PurchaseReturn, {
  search: ['invoiceNo', 'supplierName'],
  filters: ['invoice', 'supplier'],
  dateField: 'returnDate',
  sort: { returnDate: -1 },
});

export const returns = {
  ...baseReturns,
  create: async (ctx: ApiContext) => {
    const { invoice: invId, items = [], remarks } = ctx.body || {};
    const numInvId = Number(invId);
    if (!numInvId) throw bad('invoice is required');
    if (!Array.isArray(items) || !items.length) throw bad('items are required');

    const existing = await M.PurchaseInvoice.findById(numInvId).lean();
    if (!existing) throw bad('invoice is required');

    const inv = await M.PurchaseInvoice.findOneAndUpdate(
      {
        _id: numInvId,
        isDeleted: { $ne: true },
        isReturning: { $ne: true },
      },
      { $set: { isReturning: true } },
      { new: true }
    );
    if (!inv) {
      throw conflict('A return for this purchase invoice is currently being processed by another user.');
    }

    try {
      const out = (items as { line: string; returnQuantity: number }[]).map((r) => {
        const line = inv.items.id(r.line);
        if (!line) throw bad(`Line ${r.line} not on invoice`);
        const q = Number(r.returnQuantity) || 0;
        if (q <= 0 || q > line.quantity - (line.returnedQuantity || 0)) {
          throw bad(`Invalid return quantity for ${line.itemName}`);
        }
        line.returnedQuantity = (line.returnedQuantity || 0) + q;
        const unitNet = line.quantity ? line.totalAmount / line.quantity : line.purchaseCost;
        return {
          line: line._id,
          item: line.item,
          itemName: line.itemName,
          purchaseCost: line.purchaseCost,
          returnQuantity: q,
          amount: round2(unitNet * q),
        };
      });
      const totalAmount = round2(out.reduce((s, r) => s + r.amount, 0));
      const ret = await new M.PurchaseReturn({
        invoice: inv._id,
        invoiceNo: inv.invoiceNo,
        supplier: inv.supplier,
        supplierName: inv.supplierName,
        items: out,
        totalAmount,
        remarks,
        addedBy: ctx.user!._id,
      }).save();
      inv.grandTotal = round2(inv.grandTotal - totalAmount);
      inv.isReturn = true;
      inv.purchaseReturn = ret._id;
      inv.isReturning = false;
      await inv.save();
      await sync(inv);
      publishRealtime({
        collection: 'purchase_returns',
        id: ret._id,
        action: 'create',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
      publishRealtime({
        collection: 'purchase_invoices',
        id: inv._id,
        action: 'update',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
      return NextResponse.json(ret, { status: 201 });
    } finally {
      await M.PurchaseInvoice.updateOne({ _id: numInvId }, { $unset: { isReturning: 1 } });
    }
  },
};
