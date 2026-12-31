import { NextResponse } from 'next/server';
import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, conflict, HttpError, notFound, round2 } from '@/utils/http';
import { isCashName, sameMobile } from '@/utils/mobile';
import { canEditInvoiceCustomer, INVOICE_CUSTOMER_EDITOR } from '@/utils/permissions';
import { publishRealtime } from '@/utils/realtime';
import * as B from '@/services/billing';
import type { ApiContext } from '@/utils/route';

const sync = async (inv: M.ISalesInvoice | null) => {
  if (!inv) return;
  await B.recalcSalesInvoiceDue(inv._id);
  await B.recalcCustomerBalance(inv.customer);
};

// ================= Sales invoices =================
// Keep Item.shopStock in step with how much each sale pulls from Shop.
// Selling fromShop units removes them from the shop; cancel/delete/edit puts them back.
function shopPulls(
  doc: { items?: { item?: number; fromShop?: number }[]; isCancel?: boolean; isDeleted?: boolean } | null | undefined
) {
  const map = new Map<number, number>();
  if (!doc || doc.isCancel || doc.isDeleted) return map;
  for (const l of doc.items || []) {
    const id = Number(l.item);
    if (!id) continue;
    map.set(id, (map.get(id) || 0) + (Number(l.fromShop) || 0));
  }
  return map;
}

async function syncShopStock(
  before: Record<string, unknown> | undefined,
  after: { items?: { item?: number; fromShop?: number }[]; isCancel?: boolean; isDeleted?: boolean }
) {
  const beforeMap = shopPulls(before as never);
  const afterMap = shopPulls(after);
  const ids = new Set<number>([...beforeMap.keys(), ...afterMap.keys()]);
  for (const id of ids) {
    const delta = (afterMap.get(id) || 0) - (beforeMap.get(id) || 0); // extra units now pulled from shop
    if (delta !== 0) {
      await M.Item.updateOne({ _id: id }, { $inc: { shopStock: -delta } });
      publishRealtime({ collection: 'items', id, action: 'update' });
    }
  }
}
const baseInvoices = crud(M.SalesInvoice, {
  search: ['invoiceNo', 'customerName', 'customerMobile', 'items.cuttingSize'],
  filters: ['customer', 'customerType', 'staff', 'isCancel', 'isReturn', 'isDelivered', 'addedBy', 'quotation'],
  dateField: 'invoiceDate',
  sort: { invoiceDate: -1, _id: -1 },
  populate: [
    { path: 'customer', select: 'name mobile type balance' },
    { path: 'staff', select: 'name' },
    { path: 'addedBy', select: 'fullName username' },
    { path: 'quotationAddedBy', select: 'fullName username' },
    { path: 'items.item', select: 'type' },
  ],
  extraQuery: (q) => {
    const clauses: Record<string, unknown>[] = [];
    const ps = String(q.paymentStatus || '').toUpperCase();
    if (ps === 'DUE') {
      clauses.push({ isCancel: { $ne: true }, dueAmount: { $gt: 0 } });
    } else if (ps === 'PAID') {
      clauses.push({ $or: [{ isCancel: true }, { dueAmount: { $lte: 0 } }] });
    } else if (ps === 'UNPAID') {
      clauses.push({
        isCancel: { $ne: true },
        dueAmount: { $gt: 0 },
        $expr: { $gte: ['$dueAmount', '$payableAmount'] },
      });
    } else if (ps === 'PARTIAL PAID') {
      clauses.push({
        isCancel: { $ne: true },
        dueAmount: { $gt: 0 },
        $expr: { $lt: ['$dueAmount', '$payableAmount'] },
      });
    }
    const ds = String(q.deliveryStatus || '').toUpperCase();
    if (ds) {
      if (ds === 'D') {
        clauses.push({
          $or: [
            { isDelivered: true, 'items.0': { $exists: false } },
            {
              'items.0': { $exists: true },
              items: { $not: { $elemMatch: { status: { $ne: 'D' } } } },
            },
          ],
        });
      } else {
        clauses.push({ 'items.status': ds });
      }
    }
    return clauses.length ? { $and: clauses } : {};
  },
  prepare: async (body, ctx, existing) => {
    delete body.ledgerRemarks; // written only by B.moveLedger
    delete body.ledgerNote; // read from the request in afterSave
    if (existing?.isCancel) throw bad('Cancelled invoices cannot be edited');
    if (existing) {
      // Only one named Admin may change the customer. A new mobile number moves the ledger (see afterSave);
      // the same number with another name corrects that customer's details.
      const picked = Number(body.customer) || undefined;
      const prevName = String(existing.customerName || '').trim();
      const prevMobile = String(existing.customerMobile || '').trim();
      const nextName = String(body.customerName ?? prevName).trim();
      const nextMobile = String(body.customerMobile ?? prevMobile).trim();
      for (const k of ['customer', 'customerName', 'customerMobile', 'customerType']) delete body[k];

      if (nextName !== prevName || nextMobile !== prevMobile) {
        if (!canEditInvoiceCustomer(ctx.user)) {
          throw new HttpError(403, `Only Admin ${INVOICE_CUSTOMER_EDITOR} can change the customer name or phone number`);
        }
        const current = await M.Customer.findById(existing.customer).lean();
        const sameNumber =
          nextMobile === prevMobile || sameMobile(prevMobile, nextMobile) || sameMobile(current?.mobile, nextMobile);
        if (
          current &&
          !isCashName(current.name) &&
          !isCashName(prevName) &&
          sameNumber &&
          (!picked || picked === current._id)
        ) {
          if (!nextName || isCashName(nextName)) throw bad('Enter the customer name');
          Object.assign(body, { customerName: nextName, customerMobile: nextMobile });
        } else {
          const address = String(body.address ?? existing.address ?? '').trim();
          const { customer, name } = await B.resolveLedgerTarget(
            { name: nextName, mobile: nextMobile, address, customerId: picked, type: current?.type },
            ctx.user?._id
          );
          Object.assign(body, {
            customer: customer._id,
            customerName: name,
            customerMobile: customer.mobile,
            customerType: customer.type,
            address: address || customer.address,
          });
        }
      }
    } else {
      const cust = await B.resolveCustomer(body, ctx.user?._id);
      Object.assign(body, {
        customer: cust._id,
        customerName: body.customerName || cust.name,
        customerMobile: body.customerMobile || cust.mobile,
        customerType: body.customerType || cust.type,
      });
    }
    if (body.items || !existing) {
      const prevStatus = new Map((existing?.items || []).map((l) => [String(l._id), l]));
      const lines = B.computeSalesLines(await B.hydrateItems((body.items as Record<string, unknown>[]) || []));
      body.items = lines.map((l) => {
        const lineObj = l as Record<string, unknown>;
        const prev = lineObj._id ? prevStatus.get(String(lineObj._id)) : undefined;
        return { ...l, status: (lineObj.status as string | undefined) || prev?.status || 'P' };
      });
      body.isDelivered =
        Array.isArray(body.items) &&
        body.items.length > 0 &&
        body.items.every((l) => (l as { status?: string }).status === 'D');
    }
    const merged = { ...(existing ? existing.toObject() : {}), ...body };
    Object.assign(body, B.computeTotals((merged.items as { netPrice: number }[]) || [], merged));
    if (!existing) {
      body.invoiceNo = await B.nextSalesInvoiceNo();
      body.dueAmount = body.payableAmount;
    }
    delete body.dueAmount;
    return body;
  },
  afterSave: async (doc, ctx, before) => {
    await syncShopStock(before, doc as never);
    const moved = before && Number(before.customer) !== Number(doc.customer);
    const converted = before && (moved || before.customerName !== doc.customerName || before.customerMobile !== doc.customerMobile);
    if (converted) {
      const by = ctx.user?.fullName || ctx.user?.username;
      try {
        const [old, target] = await Promise.all([
          M.Customer.findById(before.customer).lean(),
          M.Customer.findById(doc.customer).lean(),
        ]);
        const from = {
          _id: old?._id,
          name: old?.name || String(before.customerName || ''),
          mobile: old ? old.mobile : (before.customerMobile as string | undefined),
        };
        if (moved && target) {
          await B.recalcSalesInvoiceDue(doc._id);
          await B.moveLedger({
            invoice: doc,
            from,
            to: { ...target, name: String(doc.customerName) },
            // The shared CASH ledger belongs to many walk-in customers, so it is never moved as a whole.
            wholeLedger: Boolean(old && !isCashName(old.name) && !isCashName(before.customerName)),
            note: String(ctx.body?.ledgerNote ?? '').trim().slice(0, 200),
            by,
          });
        } else if (old && !isCashName(old.name)) {
          // An invoice can hold an older number than the customer: only a number typed now replaces it.
          const typedMobile = before.customerMobile !== doc.customerMobile;
          await B.renameLedger(
            from,
            String(doc.customerName),
            String((typedMobile ? doc.customerMobile : old.mobile) || ''),
            by
          );
        }
        await B.nameCashLedger(Number(doc.customer), String(doc.customerName));
      } catch (err) {
        // Nothing else moved, so the invoice must not stay on the new ledger alone.
        const { customer, customerName, customerMobile, customerType, address } = before as Partial<M.ISalesInvoice>;
        await M.SalesInvoice.updateOne(
          { _id: doc._id },
          { $set: { customer, customerName, customerMobile, customerType, address } }
        );
        await sync(await M.SalesInvoice.findById(doc._id));
        throw err;
      }
      if (moved) await B.recalcCustomerBalance(before.customer as number | undefined);
    }
    await sync(doc);
    if (converted) {
      for (const collection of ['customers', 'sales_payments', 'sales_returns', 'sales_quotations']) {
        publishRealtime({
          collection,
          action: 'update',
          actorId: ctx.user?._id,
          actorName: ctx.user?.fullName || ctx.user?.username,
        });
      }
    }
  },
});

// Optional payment taken at billing time: { ..., payment: { amount, mode, txnNo } }
async function createInvoiceWithPayment(ctx: ApiContext) {
  const payment = ctx.body?.payment as { amount?: number; mode?: string; txnNo?: string } | undefined;
  const cleanBody = { ...ctx.body };
  delete cleanBody.payment;

  const res = await baseInvoices.create({ ...ctx, body: cleanBody });
  let inv = (await res.json()) as { _id?: number } | null;

  if (payment && Number(payment.amount) > 0 && inv?._id) {
    const plain = await M.SalesInvoice.findById(inv._id); // unpopulated
    if (plain) {
      const amount = Math.min(Number(payment.amount), plain.payableAmount);
      await new M.SalesPayment({
        invoice: plain._id,
        invoiceNo: plain.invoiceNo,
        customer: plain.customer,
        customerName: plain.customerName,
        amount,
        totalAmount: amount,
        mode: payment.mode || 'CASH',
        txnNo: payment.txnNo,
        paymentDate: new Date(),
        addedBy: ctx.user!._id,
        receivedBy: ctx.user!._id,
        receivedByName: ctx.user!.fullName,
      }).save();
      await sync(plain);
      inv = await baseInvoices.load(plain._id);
    }
  }
  return inv;
}

export const invoices = {
  ...baseInvoices,
  create: async (ctx: ApiContext) => {
    const inv = await createInvoiceWithPayment(ctx);
    return NextResponse.json(inv, { status: 201 });
  },
    cancel: async (ctx: ApiContext) => {
    const inv = await M.SalesInvoice.findById(Number(ctx.params.id));
    if (!inv) throw notFound('Invoice');
    const wasCancel = inv.isCancel;
    inv.isCancel = ctx.body.cancel !== false;
    const shouldCreateDuplicate =
      wasCancel !== inv.isCancel && inv.isCancel === true && !inv.duplicateCreated;
    if (shouldCreateDuplicate) {
      inv.duplicateCreated = true;
    }
    await inv.save();
    await sync(inv);
    if (wasCancel !== inv.isCancel) {
      // cancelled → give shop units back (+); reactivated → pull them again (−)
      const sign = inv.isCancel ? 1 : -1;
      for (const l of inv.items) {
        const id = Number(l.item);
        const fs = Number((l as unknown as { fromShop?: number }).fromShop) || 0;
        if (id && fs) await M.Item.updateOne({ _id: id }, { $inc: { shopStock: sign * fs } });
      }
    }
    if (shouldCreateDuplicate) {
      const dupQuot = new M.SalesQuotation({
        quotationDate: new Date(),
        dueDate: new Date(Date.now() + 7 * 86400000),
        customer: inv.customer,
        customerName: inv.customerName,
        customerMobile: inv.customerMobile,
        customerType: inv.customerType,
        address: inv.address,
        gstNo: inv.gstNo,
        items: inv.items.map((line) => {
          const raw = (line as unknown as { toObject?: () => Record<string, unknown> }).toObject
            ? (line as unknown as { toObject: () => Record<string, unknown> }).toObject()
            : (line as unknown as Record<string, unknown>);
          const { _id, status, ...rest } = raw;
          void _id;
          void status;
          return rest;
        }),
        grandTotal: inv.grandTotal,
        discount: inv.discount,
        shippingCharge: inv.shippingCharge,
        extraCharge: inv.extraCharge,
        creditNote: inv.creditNote,
        payableAmount: inv.payableAmount,
        dueAmount: inv.payableAmount,
        staff: inv.staff,
        addedBy: ctx.user?._id,
        isDuplicate: true,
        duplicateUsed: false,
        sourceInvoice: inv._id,
      });
      await dupQuot.save();
      await M.SalesQuotation.updateOne(
        { _id: dupQuot._id },
        { quotationNo: `QUOT-${dupQuot._id}` }
      );
      publishRealtime({
        collection: 'sales_quotations',
        id: dupQuot._id,
        action: 'create',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
    }
    publishRealtime({
      collection: 'sales_invoices',
      id: inv._id,
      action: 'update',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return M.SalesInvoice.findById(inv._id);
  },
  setPrinted: async (ctx: ApiContext) => {
    const inv = await M.SalesInvoice.findByIdAndUpdate(Number(ctx.params.id), { isPrint: true }, { new: true });
    if (!inv) throw notFound('Invoice');
    return inv;
  },
  setDelivered: async (ctx: ApiContext) => {
    const inv = await M.SalesInvoice.findById(Number(ctx.params.id));
    if (!inv) throw notFound('Invoice');
    inv.isDelivered = ctx.body.delivered !== false;
    if (inv.isDelivered) inv.items.forEach((l) => (l.status = 'D'));
    await inv.save();
    publishRealtime({
      collection: 'sales_invoices',
      id: inv._id,
      action: 'update',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return inv;
  },
  // PATCH /sales-invoices/:id/items/:lineId/status  { status: "P"|"F"|"RD"|"D"|"N", deliveryAddress? }
  updateLineStatus: async (ctx: ApiContext) => {
    const { status, deliveryAddress } = (ctx.body || {}) as { status?: string; deliveryAddress?: string };
    if (!status || !M.LINE_STATUS[status]) throw bad(`status must be one of ${Object.keys(M.LINE_STATUS).join(', ')}`);
    const inv = await M.SalesInvoice.findById(Number(ctx.params.id));
    if (!inv) throw notFound('Invoice');
    const line = inv.items.id(ctx.params.lineId);
    if (!line) throw notFound('Invoice line');
    line.status = status;
    if (deliveryAddress !== undefined) line.deliveryAddress = deliveryAddress;
    line.statusUpdatedBy = ctx.user!._id;
    line.statusUpdatedAt = new Date();
    inv.isDelivered = inv.items.every((l) => l.status === 'D');
    await inv.save();
    publishRealtime({
      collection: 'sales_invoices',
      id: inv._id,
      action: 'update',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return inv;
  },
  payments: async (ctx: ApiContext) =>
    M.SalesPayment.find({ invoice: Number(ctx.params.id), isDeleted: { $ne: true } })
      .sort({ paymentDate: 1 })
      .lean(),
  nextNumber: async () => ({ invoiceNo: await B.nextSalesInvoiceNo(true) }),
};

// ================= Payments in =================
const basePayments = crud(M.SalesPayment, {
  search: ['invoiceNo', 'customerName', 'txnNo', 'receivedByName'],
  filters: ['invoice', 'customer', 'mode', 'receivedBy', 'isManual'],
  dateField: 'paymentDate',
  sort: { paymentDate: -1, _id: -1 },
  populate: { path: 'invoice', select: 'invoiceNo payableAmount dueAmount' },
  prepare: async (body, ctx, existing) => {
    const reserved = Number(body._reservedDue) || 0;
    delete body._reservedDue;
    delete body.ledgerRemarks; // written only by B.moveLedger

    const isManual = Boolean(body.isManual ?? existing?.isManual);
    const amount = Number(body.amount ?? existing?.amount);
    if (!(amount > 0)) throw bad('amount must be > 0');

    if (isManual) {
      const custId = Number(body.customer || existing?.customer);
      const cust = await M.Customer.findById(custId);
      if (!cust) throw bad('customer is required and must exist');
      Object.assign(body, {
        isManual: true,
        customer: cust._id,
        customerName: body.customerName || cust.name,
        totalAmount: amount,
      });
      if (!existing) {
        Object.assign(body, {
          receivedBy: ctx.user?._id,
          receivedByName: ctx.user?.fullName,
          paymentDate: body.paymentDate || new Date(),
        });
      }
      return body; 
    }

    const invId = Number(body.invoice || existing?.invoice);
    const inv = await M.SalesInvoice.findById(invId);
    if (!inv) throw bad('invoice is required and must exist');
    if (inv.isCancel) throw bad('Invoice is cancelled');
    const disc = Number(body.discountApplied ?? existing?.discountApplied ?? 0);
    const allowed = round2(
      inv.dueAmount + reserved + (existing ? existing.amount + (existing.discountApplied || 0) : 0)
    );
    if (amount + disc > allowed + 0.001) throw bad(`Amount exceeds due (${allowed})`);
    Object.assign(body, {
      invoice: inv._id,
      invoiceNo: inv.invoiceNo,
      customer: inv.customer,
      customerName: inv.customerName,
      totalAmount: amount,
      hasDiscount: disc > 0,
    });
    if (!existing) {
      Object.assign(body, {
        receivedBy: ctx.user?._id,
        receivedByName: ctx.user?.fullName,
        paymentDate: body.paymentDate || new Date(),
      });
    }
    return body;
  },
  afterSave: async (doc, ctx, before) => {
    if (doc.invoice) {
      await sync(await M.SalesInvoice.findById(doc.invoice));
      publishRealtime({
        collection: 'sales_invoices',
        id: doc.invoice,
        action: 'update',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
    }
    if (before && before.invoice && before.invoice !== doc.invoice) {
      await sync(await M.SalesInvoice.findById(before.invoice));
      publishRealtime({
        collection: 'sales_invoices',
        id: before.invoice as number,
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
    const isManual = Boolean(ctx.body?.isManual);
    const invId = Number(ctx.body?.invoice);
    const amount = Number(ctx.body?.amount);
    const disc = Number(ctx.body?.discountApplied ?? 0);
    if (isManual || !invId) {
      return basePayments.create(ctx);
    }
    if (!(amount > 0)) throw bad('amount must be > 0');

    const reserve = round2(amount + disc);
    const claimed = await M.SalesInvoice.findOneAndUpdate(
      {
        _id: invId,
        isCancel: { $ne: true },
        isDeleted: { $ne: true },
        dueAmount: { $gte: round2(reserve - 0.001) },
      },
      { $inc: { dueAmount: -reserve } },
      { new: true }
    );

    if (!claimed) {
      const check = await M.SalesInvoice.findById(invId).lean();
      if (!check) throw bad('invoice is required and must exist');
      if (check.isCancel) throw bad('Invoice is cancelled');
      throw conflict(
        `Invoice due (${check.dueAmount}) changed or was already paid by another user. Refresh and try again.`
      );
    }

    try {
      return await basePayments.create({
        ...ctx,
        body: { ...ctx.body, _reservedDue: reserve },
      });
    } catch (err) {
      await M.SalesInvoice.updateOne({ _id: invId }, { $inc: { dueAmount: reserve } });
      throw err;
    }
  },
};

// ================= Sales returns =================
// POST { invoice, items: [{ line: <invoice line _id>, returnQuantity }], remarks }
const baseReturns = crud(M.SalesReturn, {
  search: ['invoiceNo', 'customerName'],
  filters: ['invoice', 'customer'],
  dateField: 'returnDate',
  sort: { returnDate: -1 },
  populate: { path: 'invoice', select: 'invoiceNo payableAmount dueAmount' },
});

export const returns = {
  list: baseReturns.list,
  get: baseReturns.get,
  remove: baseReturns.remove,
  restore: baseReturns.restore,
  buildQuery: baseReturns.buildQuery,
  load: baseReturns.load,
  create: async (ctx: ApiContext) => {
    const { invoice: invId, items = [], remarks } = ctx.body || {};
    const numInvId = Number(invId);
    if (!numInvId) throw bad('invoice is required');
    if (!Array.isArray(items) || !items.length) throw bad('items are required');

    const existing = await M.SalesInvoice.findById(numInvId).lean();
    if (!existing) throw bad('invoice is required');
    if (existing.isCancel) throw bad('Invoice is cancelled');

    const inv = await M.SalesInvoice.findOneAndUpdate(
      {
        _id: numInvId,
        isCancel: { $ne: true },
        isDeleted: { $ne: true },
        isReturning: { $ne: true },
      },
      { $set: { isReturning: true } },
      { new: true }
    );
    if (!inv) {
      throw conflict('A return for this invoice is currently being processed by another user.');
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
        const amount = round2(((line.area || 0) > 0 ? line.area! : 1) * q * line.unitPrice);
        return {
          line: line._id,
          item: line.item,
          itemName: line.itemName,
          cuttingSize: line.cuttingSize,
          area: line.area,
          unitPrice: line.unitPrice,
          returnQuantity: q,
          amount,
        };
      });
      const totalAmount = round2(out.reduce((s, r) => s + r.amount, 0));
      const ret = await new M.SalesReturn({
        invoice: inv._id,
        invoiceNo: inv.invoiceNo,
        customer: inv.customer,
        customerName: inv.customerName,
        items: out,
        totalAmount,
        remarks,
        addedBy: ctx.user!._id,
      }).save();
      inv.payableAmount = round2(inv.payableAmount - totalAmount);
      inv.isReturn = true;
      inv.salesReturn = ret._id;
      inv.isReturning = false;
      await inv.save();
      await sync(inv);
      publishRealtime({
        collection: 'sales_returns',
        id: ret._id,
        action: 'create',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
      publishRealtime({
        collection: 'sales_invoices',
        id: inv._id,
        action: 'update',
        actorId: ctx.user?._id,
        actorName: ctx.user?.fullName || ctx.user?.username,
      });
      return NextResponse.json(ret, { status: 201 });
    } finally {
      await M.SalesInvoice.updateOne({ _id: numInvId }, { $unset: { isReturning: 1 } });
    }
  },
};

// ================= Quotations =================
const baseQuotations = crud(M.SalesQuotation, {
  search: ['quotationNo', 'customerName', 'customerMobile', 'referredByName', 'items.cuttingSize'],
  filters: ['customer', 'referredBy', 'staff', 'salesInvoice'],
  dateField: 'quotationDate',
  sort: { quotationDate: -1, _id: -1 },
  populate: [
    { path: 'customer', select: 'name mobile' },
    { path: 'referredBy', select: 'name mobile' },
    { path: 'salesInvoice', select: 'invoiceNo' },
    { path: 'addedBy', select: 'fullName username' },
  ],
  prepare: async (body, ctx, existing) => {
    if (existing?.salesInvoice) throw bad('Quotation already converted to an invoice');
    if (!existing || body.customer || body.customerName) {
      const cust = await B.resolveCustomer({ ...(existing ? existing.toObject() : {}), ...body }, ctx.user?._id);
      Object.assign(body, {
        customer: cust._id,
        customerName: body.customerName || cust.name,
        customerMobile: body.customerMobile || cust.mobile,
      });
    }
    if (body.referredBy) {
      const r = await M.ReferredBy.findById(Number(body.referredBy));
      if (!r) throw bad('referredBy not found');
      body.referredBy = r._id;
      body.referredByName = r.name;
    } else if ('referredBy' in body && !body.referredBy && !body.referredByName) {
      body.referredBy = null;
      body.referredByName = '';
    } else if (body.referredByName && !existing?.referredBy) {
      const r = await new M.ReferredBy({
        name: body.referredByName,
        mobile: body.referredByMobile,
        address: body.referredByAddress,
        addedBy: ctx.user?._id,
      }).save();
      body.referredBy = r._id;
    }
    if (body.items || !existing) body.items = B.computeSalesLines(await B.hydrateItems((body.items as Record<string, unknown>[]) || []));
    const merged = { ...(existing ? existing.toObject() : {}), ...body };
    Object.assign(body, B.computeTotals((merged.items as { netPrice: number }[]) || [], merged));
    body.dueAmount = body.payableAmount;
    if (!body.dueDate && !existing) body.dueDate = new Date(Date.now() + 7 * 86400000);
    return body;
  },
  afterSave: async (doc) => {
    if (!doc.quotationNo) await M.SalesQuotation.updateOne({ _id: doc._id }, { quotationNo: `QUOT-${doc._id}` });
  },
});

export const quotations = {
  ...baseQuotations,
  // POST /sales-quotations/:id/convert  { invoiceDate?, staff?, payment? } -> creates the sales invoice
  convert: async (ctx: ApiContext) => {
    const qId = Number(ctx.params.id);
    const existing = await M.SalesQuotation.findById(qId).lean();
    if (!existing) throw notFound('Quotation');
    if (existing.salesInvoice) {
      throw conflict(`Already converted to invoice #${existing.salesInvoice}`);
    }
    if (existing.isDuplicate && existing.duplicateUsed) {
      throw conflict('Duplicate quotation can only be converted once.');
    }

    const locked = await M.SalesQuotation.findOneAndUpdate(
      {
        _id: qId,
        $or: [{ salesInvoice: null }, { salesInvoice: { $exists: false } }],
        isConverting: { $ne: true },
        ...(existing.isDuplicate ? { duplicateUsed: { $ne: true } } : {}),
      },
      { $set: { isConverting: true } },
      { new: true }
    ).lean();

    if (!locked) {
      throw conflict('Quotation is already converted or currently being converted by another user.');
    }

    const invoiceBody = {
      customer: locked.customer,
      customerName: locked.customerName,
      customerMobile: locked.customerMobile,
      customerType: locked.customerType,
      address: locked.address,
      gstNo: locked.gstNo,
      discount: locked.discount,
      shippingCharge: locked.shippingCharge,
      extraCharge: locked.extraCharge,
      creditNote: locked.creditNote,
      quotation: locked._id,
      quotationAddedBy: locked.addedBy,
      ...(locked.isDuplicate ? { duplicateCreated: true } : {}),
      staff: ctx.body?.staff ?? locked.staff,
      items: locked.items.map((line) => {
        const { _id, status, ...l } = line as unknown as Record<string, unknown>;
        void _id;
        void status;
        return l;
      }),
      payment: ctx.body?.payment,
    };

    try {
      const inv = await createInvoiceWithPayment({ ...ctx, body: invoiceBody });
      if (inv?._id) {
        await M.SalesQuotation.updateOne(
          { _id: locked._id },
          {
            $set: {
              salesInvoice: inv._id,
              ...(locked.isDuplicate ? { duplicateUsed: true } : {}),
            },
            $unset: { isConverting: 1 },
          }
        );
        publishRealtime({
          collection: 'sales_quotations',
          id: locked._id,
          action: 'update',
          actorId: ctx.user?._id,
          actorName: ctx.user?.fullName || ctx.user?.username,
        });
      } else {
        await M.SalesQuotation.updateOne({ _id: locked._id }, { $unset: { isConverting: 1 } });
      }
      return NextResponse.json(inv, { status: 201 });
    } catch (err) {
      await M.SalesQuotation.updateOne({ _id: locked._id }, { $unset: { isConverting: 1 } });
      throw err;
    }
  },
};
