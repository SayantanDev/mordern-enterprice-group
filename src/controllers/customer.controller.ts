import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, notFound, dateRange, round2 } from '@/utils/http';
import * as billing from '@/services/billing';
import type { ApiContext } from '@/utils/route';

const baseCustomers = crud(M.Customer, {
  search: ['name', 'mobile', 'email', 'address'],
  filters: ['type', 'mobile'],
  prepare: async (body, _ctx, existing) => {
    if (!existing && !body.name) throw bad('name is required');
    if (body.mobile) {
      const dup = await M.Customer.findOne({
        mobile: body.mobile,
        isDeleted: { $ne: true },
        _id: { $ne: existing?._id },
      });
      if (dup) throw bad(`Mobile ${body.mobile} already belongs to ${dup.name} (#${dup._id})`);
    }
    delete body.balance; // derived
    delete body.ledgerRemarks; // written only when a ledger is moved
    return body;
  },
});

function withTime(primary?: Date | null, fallback?: Date | null): Date {
  const d = primary ? new Date(primary) : fallback ? new Date(fallback) : new Date();
  if (
    primary &&
    fallback &&
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0
  ) {
    const f = new Date(fallback);
    if (!Number.isNaN(f.getTime())) {
      d.setUTCHours(f.getUTCHours(), f.getUTCMinutes(), f.getUTCSeconds(), f.getUTCMilliseconds());
    }
  }
  return d;
}

// Customer ledger: invoice = debit, payment / return = credit, running closing balance.
async function ledger(ctx: ApiContext) {
  const customer = await M.Customer.findById(Number(ctx.params.id)).lean();
  if (!customer) throw notFound('Customer');
  const range = dateRange(ctx.query.from, ctx.query.to);
  const [invoices, payments] = await Promise.all([
    M.SalesInvoice.find({ customer: customer._id, isDeleted: { $ne: true }, isCancel: { $ne: true } }).lean(),
    M.SalesPayment.find({ customer: customer._id, isDeleted: { $ne: true } }).lean(),
  ]);
  let rows: { date: Date; createdAt?: Date; debit: number; credit: number; refType: string; ref?: string; refId: number; mode?: string; remarks?: string; closingBalance?: number }[] = [
    ...invoices.map((i) => ({
      date: withTime(i.invoiceDate, i.createdAt),
      createdAt: i.createdAt,
      debit: i.payableAmount,
      credit: 0,
      refType: 'Sales Invoice',
      ref: i.invoiceNo,
      refId: i._id,
      remarks: i.ledgerRemarks,
    })),
    ...payments.map((p) => ({
      date: withTime(p.paymentDate, p.createdAt),
      createdAt: p.createdAt,
      debit: 0,
      credit: p.amount + (p.discountApplied || 0),
      refType: 'Sales Payment',
      ref: p.invoiceNo,
      refId: p._id,
      mode: p.mode,
      remarks: p.ledgerRemarks,
    })),
  ].sort(
    (a, b) =>
      new Date(a.date).getTime() - new Date(b.date).getTime() ||
      new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime() ||
      b.debit - a.debit
  );

  let bal = 0;
  rows.forEach((r) => (r.closingBalance = bal = round2(bal + r.debit - r.credit)));
  let opening = 0;
  if (range) {
    const before = rows.filter((r) => range.$gte && new Date(r.date) < range.$gte);
    opening = before.length ? (before[before.length - 1].closingBalance ?? 0) : 0;
    rows = rows.filter(
      (r) => (!range.$gte || new Date(r.date) >= range.$gte) && (!range.$lte || new Date(r.date) <= range.$lte)
    );
  }
  return { customer, openingBalance: opening, closingBalance: bal, rows };
}

async function invoices(ctx: ApiContext) {
  return M.SalesInvoice.find({ customer: Number(ctx.params.id), isDeleted: { $ne: true } })
    .sort({ invoiceDate: -1 })
    .lean();
}

async function recalc(ctx: ApiContext) {
  await billing.recalcCustomerBalance(Number(ctx.params.id));
  return M.Customer.findById(Number(ctx.params.id));
}

export const customers = { ...baseCustomers, ledger, invoices, recalc };
export default customers;
