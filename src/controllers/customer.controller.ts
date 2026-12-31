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

interface LedgerRow {
  date: Date;
  createdAt?: Date;
  debit: number;
  credit: number;
  refType: string;
  ref?: string;
  refId: number;
  mode?: string;
  remarks?: string;
  movedOut?: boolean; // now belongs to another customer; kept here as history
  closingBalance?: number;
}

const invoiceRow = (i: M.ISalesInvoice): LedgerRow => ({
  date: withTime(i.invoiceDate, i.createdAt),
  createdAt: i.createdAt,
  debit: i.payableAmount,
  credit: 0,
  refType: 'Sales Invoice',
  ref: i.invoiceNo,
  refId: i._id,
  remarks: i.ledgerRemarks,
});

const paymentRow = (p: M.ISalesPayment): LedgerRow => ({
  date: withTime(p.paymentDate, p.createdAt),
  createdAt: p.createdAt,
  debit: 0,
  credit: p.amount + (p.discountApplied || 0),
  refType: 'Sales Payment',
  ref: p.invoiceNo,
  refId: p._id,
  mode: p.mode,
  remarks: p.ledgerRemarks,
});

/**
 * Entries that billing.moveLedger moved from this customer to another one, still shown here as history.
 * Each move is closed by a "Ledger Transfer" entry for the same net amount, so together they add up to 0.
 */
async function movedOutRows(customer: M.ICustomer): Promise<LedgerRow[]> {
  // Matches one line written by moveLedger, e.g. "... MOVED FROM JITA (95..) #10 TO SITA (95..) #9 VIA ..."
  const moved = new RegExp(`MOVED FROM [^|]*#${customer._id} TO (.*?#\\d+)(?= |$)`);
  if (!moved.test(customer.ledgerRemarks || '')) return [];
  const filter = { ledgerRemarks: moved, isDeleted: { $ne: true } };
  const [invoices, payments] = await Promise.all([
    M.SalesInvoice.find({ ...filter, isCancel: { $ne: true } }).lean(),
    M.SalesPayment.find(filter).lean(),
  ]);

  const moves = new Map<string, LedgerRow[]>();
  for (const row of [...invoices.map(invoiceRow), ...payments.map(paymentRow)]) {
    const lines = (row.remarks || '').split(' | ');
    for (const line of new Set(lines.filter((l) => moved.test(l)))) {
      const earlier = lines.slice(0, lines.indexOf(line)).join(' | ');
      const list = moves.get(line) || [];
      list.push({ ...row, remarks: earlier || undefined, movedOut: true });
      moves.set(line, list);
    }
  }

  return [...moves].flatMap(([line, rows]) => {
    const net = round2(rows.reduce((s, r) => s + r.debit - r.credit, 0));
    const [, d, m, y] = /^(\d\d)-(\d\d)-(\d{4})/.exec(line) || [];
    const movedOn = d ? new Date(`${y}-${m}-${d}T00:00:00+05:30`).getTime() : 0;
    const latest = (key: 'date' | 'createdAt') => Math.max(...rows.map((r) => new Date(r[key] || r.date).getTime()));
    const transfer: LedgerRow = {
      date: new Date(Math.max(movedOn, latest('date'))),
      createdAt: new Date(latest('createdAt') + 1),
      debit: net < 0 ? -net : 0,
      credit: net > 0 ? net : 0,
      refType: 'Ledger Transfer',
      ref: `TO ${moved.exec(line)?.[1] || ''}`,
      refId: 0,
      remarks: line,
      movedOut: true,
    };
    return [...rows, transfer];
  });
}

// Customer ledger: invoice = debit, payment / return = credit, running closing balance.
async function ledger(ctx: ApiContext) {
  const customer = await M.Customer.findById(Number(ctx.params.id)).lean();
  if (!customer) throw notFound('Customer');
  const range = dateRange(ctx.query.from, ctx.query.to);
  const [invoices, payments, movedOut] = await Promise.all([
    M.SalesInvoice.find({ customer: customer._id, isDeleted: { $ne: true }, isCancel: { $ne: true } }).lean(),
    M.SalesPayment.find({ customer: customer._id, isDeleted: { $ne: true } }).lean(),
    movedOutRows(customer),
  ]);
  let rows: LedgerRow[] = [
    ...invoices.map(invoiceRow),
    ...payments.map(paymentRow),
    ...movedOut,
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
