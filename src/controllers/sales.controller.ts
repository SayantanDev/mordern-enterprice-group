import { NextResponse } from 'next/server';
import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, notFound, round2 } from '@/utils/http';
import * as B from '@/services/billing';
import type { ApiContext } from '@/utils/route';

const sync = async (inv: M.ISalesInvoice | null) => {
  if (!inv) return;
  await B.recalcSalesInvoiceDue(inv._id);
  await B.recalcCustomerBalance(inv.customer);
};

// ================= Sales invoices =================
const baseInvoices = crud(M.SalesInvoice, {
  search: ['invoiceNo', 'customerName', 'customerMobile'],
  filters: ['customer', 'customerType', 'staff', 'isCancel', 'isReturn', 'isDelivered', 'addedBy', 'quotation'],
  dateField: 'invoiceDate',
  sort: { invoiceDate: -1, _id: -1 },
  populate: [
    { path: 'customer', select: 'name mobile type balance' },
    { path: 'staff', select: 'name' },
    { path: 'addedBy', select: 'fullName username' },
  ],
  prepare: async (body, ctx, existing) => {
    if (existing?.isCancel) throw bad('Cancelled invoices cannot be edited');
    if (!existing || body.customer || body.customerName) {
      const cust = await B.resolveCustomer({ ...(existing ? existing.toObject() : {}), ...body }, ctx.user?._id);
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
  afterSave: async (doc, _ctx, before) => {
    await sync(doc);
    if (before && before.customer !== doc.customer) {
      await B.recalcCustomerBalance(before.customer as number | undefined);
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
    inv.isCancel = ctx.body.cancel !== false;
    await inv.save();
    await sync(inv);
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
    return inv;
  },
  payments: async (ctx: ApiContext) =>
    M.SalesPayment.find({ invoice: Number(ctx.params.id), isDeleted: { $ne: true } })
      .sort({ paymentDate: 1 })
      .lean(),
  nextNumber: async () => ({ invoiceNo: await B.nextSalesInvoiceNo(true) }),
};

// ================= Payments in =================
export const payments = crud(M.SalesPayment, {
  search: ['invoiceNo', 'customerName', 'txnNo', 'receivedByName'],
  filters: ['invoice', 'customer', 'mode', 'receivedBy', 'isManual'],
  dateField: 'paymentDate',
  sort: { paymentDate: -1, _id: -1 },
  populate: { path: 'invoice', select: 'invoiceNo payableAmount dueAmount' },
  prepare: async (body, ctx, existing) => {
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
    const allowed = round2(inv.dueAmount + (existing ? existing.amount + (existing.discountApplied || 0) : 0));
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
  afterSave: async (doc, _ctx, before) => {
    if (doc.invoice) await sync(await M.SalesInvoice.findById(doc.invoice));
    if (before && before.invoice && before.invoice !== doc.invoice) {
      await sync(await M.SalesInvoice.findById(before.invoice));
    }
  },
});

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
    const inv = await M.SalesInvoice.findById(Number(invId));
    if (!inv) throw bad('invoice is required');
    if (inv.isCancel) throw bad('Invoice is cancelled');
    if (!Array.isArray(items) || !items.length) throw bad('items are required');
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
    await inv.save();
    await sync(inv);
    return NextResponse.json(ret, { status: 201 });
  },
};

// ================= Quotations =================
const baseQuotations = crud(M.SalesQuotation, {
  search: ['quotationNo', 'customerName', 'customerMobile', 'referredByName'],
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
    const q = await M.SalesQuotation.findById(Number(ctx.params.id)).lean();
    if (!q) throw notFound('Quotation');
    if (q.salesInvoice) throw bad(`Already converted to invoice #${q.salesInvoice}`);

    const invoiceBody = {
      customer: q.customer,
      customerName: q.customerName,
      customerMobile: q.customerMobile,
      customerType: q.customerType,
      address: q.address,
      gstNo: q.gstNo,
      discount: q.discount,
      shippingCharge: q.shippingCharge,
      extraCharge: q.extraCharge,
      creditNote: q.creditNote,
      quotation: q._id,
      quotationAddedBy: q.addedBy,
      staff: ctx.body?.staff ?? q.staff,
      items: q.items.map((line) => {
        const { _id, status, ...l } = line as unknown as Record<string, unknown>;
        void _id;
        void status;
        return l;
      }),
      payment: ctx.body?.payment,
    };

    const inv = await createInvoiceWithPayment({ ...ctx, body: invoiceBody });
    if (inv?._id) {
      await M.SalesQuotation.updateOne({ _id: q._id }, { salesInvoice: inv._id });
    }
    return NextResponse.json(inv, { status: 201 });
  },
};
