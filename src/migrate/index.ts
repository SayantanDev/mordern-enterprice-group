// Maps the scraped raw_* collections into the application's models.
// Re-runnable: every record is upserted by its portal id (_id).
import type { Model } from 'mongoose';
import { mongoose } from '@/config/db';
import { ensureAdmin } from '@/config/ensureAdmin';
import * as M from '@/models';
import { Counter } from '@/models/plugins';

const db = () => mongoose.connection.db!;
const raw = (name: string) => db().collection<Record<string, unknown>>(`raw_${name}`).find({}).toArray();

// ---------- helpers ----------
const n = (v: unknown): number => {
  if (v === null || v === undefined || v === '') return 0;
  const x = Number(String(v).replace(/[,\s]/g, '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(x) ? x : 0;
};
const id = (v: unknown): number | undefined => (Number(v) > 0 ? Number(v) : undefined);
const s = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim());
const firstLine = (v: unknown): string => s(v).split('\n')[0].trim();
const yes = (v: unknown): boolean => ['1', 'Y', 'YES', 'TRUE'].includes(s(v).toUpperCase());

// Portal times are IST. Accepts "2026-11-26 11:16:42", "2026-11-26", "26-11-2026", "26-11-2026 11:16 AM".
export function istDate(v: unknown): Date | undefined {
  const t = s(v);
  if (!t) return undefined;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}+05:30`);
  m = t.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i);
  if (m) {
    let h = Number(m[4] || 0);
    if (m[6]) h = (h % 12) + (m[6].toUpperCase() === 'PM' ? 12 : 0);
    return new Date(`${m[3]}-${m[2]}-${m[1]}T${String(h).padStart(2, '0')}:${m[5] || '00'}:00+05:30`);
  }
  if (/^0000/.test(t)) return undefined;
  const d = new Date(t);
  return isNaN(d.getTime()) ? undefined : d;
}

async function upsertAll<T, TQueryHelpers = object, TMethods = object>(
  TargetModel: Model<T, TQueryHelpers, TMethods>,
  docs: Record<string, unknown>[],
  log: (msg: string) => void
) {
  const now = new Date();
  for (let i = 0; i < docs.length; i += 1000) {
    const ops = docs.slice(i, i + 1000).map((d) => {
      const doc = new TargetModel(d).toObject({ depopulate: true }) as Record<string, unknown>;
      doc.createdAt = d.createdAt || now;
      doc.updatedAt = now;
      return { replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } };
    });
    if (ops.length) await TargetModel.collection.bulkWrite(ops as never, { ordered: false });
  }
  const last = docs.reduce((mx, d) => Math.max(mx, Number(d._id) || 0), 0);
  await Counter.updateOne({ _id: TargetModel.collection.name }, { $max: { seq: last } }, { upsert: true });
  log(`  ${TargetModel.modelName.padEnd(18)} ${docs.length}`);
}

const common = (r: Record<string, unknown>) => ({
  _id: Number(r.sourceId ?? r.id),
  addedBy: id(r.added_by),
  isDeleted: yes(r.is_deleted),
  createdAt: istDate(r.time_stamp),
});

// ---------- migration ----------
export async function migrate({ log = console.log }: { log?: (msg: string) => void } = {}) {
  log('Migrating raw_* -> models');

  // Users first so names ("LUCKY") can be mapped to ids.
  const rawUsers = await raw('users');
  const users: Record<string, unknown>[] = rawUsers.map((r) => {
    const access = s(r.user_access)
      .split(/[,\n]+/)
      .map((x) => x.trim())
      .filter((x) => M.User.ACCESS.includes(x));
    return {
      ...common(r),
      empId: s(r.emp_id),
      fullName: s(r.full_name),
      username: firstLine(r.username),
      contactNo: s(r.contact_no),
      role: s(r.user_role).toUpperCase() || 'STAFF',
      roleId: id(r.user_role_id),
      permissionType: s(r.permission_type).toUpperCase() === 'ALL' ? 'ALL' : 'CUSTOM',
      access,
      // the portal shows a "Deactive" button for active users and "Active" for inactive ones
      isActive: !/^active/i.test(s(r.user_status)),
      mustResetPassword: true,
    };
  });
  // usernames must be unique here; the portal allows duplicates (e.g. a deleted + an active "RAJ")
  const seen = new Set<string>();
  users
    .slice()
    .sort((a, b) => Number(a.isDeleted) - Number(b.isDeleted) || Number(b._id) - Number(a._id))
    .forEach((u) => {
      const uname = String(u.username || '');
      if (seen.has(uname.toUpperCase())) u.username = `${uname}_${u._id}`;
      seen.add(String(u.username || '').toUpperCase());
    });
  // keep existing password hashes for users already in the app
  const hashes = new Map<number, string>(
    (await M.User.collection.find({}, { projection: { passwordHash: 1 } }).toArray()).map((u) => [
      Number(u._id),
      String((u as { passwordHash?: string }).passwordHash || ''),
    ])
  );
  users.forEach((u) => {
    const h = hashes.get(Number(u._id));
    if (h) {
      u.passwordHash = h;
      u.mustResetPassword = false;
    }
  });
  await upsertAll(M.User, users, log);
  const userByName = new Map<string, number>();
  users.forEach((u) => {
    userByName.set(String(u.fullName || '').toUpperCase(), Number(u._id));
    userByName.set(String(u.username || '').toUpperCase(), Number(u._id));
  });
  const userId = (v: unknown) => (/^\d+$/.test(s(v)) ? Number(v) : userByName.get(s(v).toUpperCase()));

  // Masters
  await upsertAll(
    M.ItemCategory,
    (await raw('item_categories')).map((r) => ({ ...common(r), name: s(r.category_name), description: s(r.description) })),
    log
  );
  await upsertAll(
    M.ItemBrand,
    (await raw('item_brands')).map((r) => ({
      ...common(r),
      name: s(r.brand_name),
      description: s(r.description),
      isAvailable: yes(r.is_available),
    })),
    log
  );
  await upsertAll(
    M.ExpenseCategory,
    (await raw('expense_categories')).map((r) => ({
      ...common(r),
      name: s(r.category_name),
      description: s(r.description),
      isActive: yes(r.is_active),
    })),
    log
  );
  await upsertAll(
    M.Uom,
    (await raw('uoms')).map((r) => ({
      ...common(r),
      name: s(r.uom_name),
      shortName: s(r.short_name),
      description: s(r.description),
    })),
    log
  );
  await upsertAll(M.Staff, (await raw('staff')).map((r) => ({ ...common(r), name: s(r.staff_name) })), log);

  // Items
  const rawItems = await raw('items');
  await upsertAll(
    M.Item,
    rawItems.map((r) => ({
      ...common(r),
      type: ['Product', 'Accessories', 'Service'].includes(s(r.item_type)) ? s(r.item_type) : 'Product',
      name: s(r.item_name),
      code: s(r.item_code),
      size: s(r.item_size),
      category: id(r.item_category_id),
      brand: id(r.item_brand_id),
      uom: id(r.uom_id),
      taxesId: id(r.taxes_id),
      taxType: s(r.tax_type),
      hsnSac: s(r.hsn_sac_no),
      description: s(r.description),
      openingStock: n(r.opening_stock),
      reorderQuantity: n(r.reorder_quantity),
      isInInventory: yes(r.is_in_inventory),
      isAvailable: yes(r.item_available),
      costPrice: n(r.cost_price),
      costPriceType: s(r.cost_price_type),
      mrp: n(r.mrp),
      salesPrice: n(r.sales_price),
      salesPriceType: s(r.sales_price_type),
      wholesalePrice: n(r.wholesale_price),
      wholesaleType: s(r.wholesale_type),
    })),
    log
  );
  const itemByName = new Map<string, number>();
  rawItems
    .slice()
    .sort((a, b) => Number(yes(a.is_deleted)) - Number(yes(b.is_deleted))) // prefer non-deleted on duplicate names
    .forEach((r) => {
      const k = s(r.item_name).toUpperCase();
      if (!itemByName.has(k)) itemByName.set(k, Number(r.sourceId));
    });

  // Parties
  await upsertAll(
    M.Customer,
    (await raw('customers')).map((r) => ({
      ...common(r),
      name: s(r.customer_name),
      mobile: s(r.customer_mobile),
      email: s(r.customer_email),
      address: s(r.customer_address),
      type: s(r.customer_type).toUpperCase() === 'CREDIT' ? 'CREDIT' : 'CASH',
      creditLimit: n(r.cr_limit),
      creditNote: n(r.credit_note),
      balance: n(r.customer_balance),
    })),
    log
  );
  await upsertAll(
    M.Supplier,
    (await raw('suppliers')).map((r) => ({
      ...common(r),
      name: s(r.supplier_name),
      mobile: s(r.supplier_mobile),
      email: s(r.supplier_email),
      address: s(r.supplier_address),
      gstin: s(r.supplier_gstin),
      balance: n(r.supplier_balance),
    })),
    log
  );

  // Referred-by (no list page on the portal; built from quotations)
  const rawQuots = await raw('sales_quotations');
  const refs = new Map<number, { _id: number; name: string; mobile?: string; address?: string }>();
  (await raw('referred_by')).forEach((r) => refs.set(Number(r.sourceId), { _id: Number(r.sourceId), name: s(r.name) }));
  rawQuots.forEach((r) => {
    const rid = id(r.ref_by_id);
    const known = rid ? refs.get(rid) : undefined;
    if (known && !known.mobile) Object.assign(known, { mobile: s(r.ref_by_mobile), address: s(r.ref_by_address) });
  });
  rawQuots.forEach((r) => {
    const rid = id(r.ref_by_id);
    if (rid && !refs.has(rid)) refs.set(rid, { _id: rid, name: s(r.ref_by_name), mobile: s(r.ref_by_mobile), address: s(r.ref_by_address) });
  });
  await upsertAll(M.ReferredBy, [...refs.values()].filter((r) => r.name), log);

  // Line-item status from the item status report: key invoiceNo|item|cutting -> [statuses]
  const STATUS: Record<string, string> = {
    PENDING: 'P',
    'IN FACTORY': 'F',
    'READY TO DELIVER': 'RD',
    DELIVERED: 'D',
    'NOT IN STOCK': 'N',
  };
  const statusPool = new Map<string, string[]>();
  for (const r of await raw('report_item_status')) {
    const k = [s(r.invoice_no), s(r.item_name), s(r.cutting_size_imei_no)].join('|').toUpperCase();
    if (!statusPool.has(k)) statusPool.set(k, []);
    statusPool.get(k)!.push(STATUS[s(r.status).toUpperCase()] || 'P');
  }

  const salesLine = (l: Record<string, unknown>, invoiceNo: string | null) => {
    const k = [invoiceNo, l.itemName, l.cuttingSize].join('|').toUpperCase();
    const pool = statusPool.get(k);
    return {
      item: itemByName.get(s(l.itemName).toUpperCase()),
      itemName: l.itemName,
      cuttingSize: l.cuttingSize,
      description: l.description,
      area: l.area,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      wholesalePrice: l.wholesalePrice,
      netPrice: l.netPrice,
      status: (invoiceNo && pool && pool.shift()) || 'P',
    };
  };

  // Sales invoices
  const invLines = new Map<number, Record<string, unknown>[]>(
    (await db().collection<{ _id: number; lines: Record<string, unknown>[] }>('raw_sales_invoice_lines').find().toArray()).map((d) => [d._id, d.lines])
  );
  const rawInv = await raw('sales_invoices');
  const invoices = rawInv.map((r) => {
    const invoiceNo = s(r.invoice_no);
    return {
      ...common(r),
      invoiceNo,
      invoiceDate: istDate(r.time_stamp) || istDate(r.gen_date),
      customer: id(r.customer_id),
      customerName: firstLine(r.customer_name),
      customerMobile: s(r.customer_mobile),
      customerType: s(r.customer_type).toUpperCase() === 'CREDIT' ? 'CREDIT' : 'CASH',
      address: s(r.address),
      gstNo: s(r.gst_no),
      deliveryDate: s(r.delivery_date),
      deliveryTime: s(r.delivery_time),
      items: (invLines.get(Number(r.sourceId)) || []).map((l) => salesLine(l, invoiceNo)),
      grandTotal: n(r.grand_total),
      discount: n(r.discount),
      shippingCharge: n(r.shipping_charge),
      extraCharge: n(r.extra_charge),
      creditNote: n(r.credit_note),
      payableAmount: n(r.payable_amount),
      dueAmount: n(r.due_amount),
      isPrint: yes(r.is_print),
      isDelivered: yes(r.is_delivered_status),
      isReturn: yes(r.is_return),
      salesReturn: id(r.sales_return_id),
      isCancel: yes(r.is_cancel),
      staff: id(r.staff_id),
      quotation: id(r.quot_id),
      quotationAddedBy: id(r.quot_added_by),
    };
  });
  await upsertAll(M.SalesInvoice, invoices, log);

  // Sales returns (portal keeps only the link + reduced payable on the invoice)
  const returns = rawInv
    .filter((r) => yes(r.is_return) && id(r.sales_return_id))
    .map((r) => ({
      _id: Number(r.sales_return_id),
      invoice: Number(r.sourceId),
      invoiceNo: s(r.invoice_no),
      customer: id(r.customer_id),
      customerName: firstLine(r.customer_name),
      returnDate: istDate(r.time_stamp),
      totalAmount: Math.max(n(r.old_payable_amount) - n(r.payable_amount), 0),
      remarks: 'Migrated from portal (line-level return detail not available)',
      createdAt: istDate(r.time_stamp),
    }));
  await upsertAll(M.SalesReturn, returns, log);

  // Payments in
  await upsertAll(
    M.SalesPayment,
    (await raw('sales_payments')).map((r) => ({
      ...common(r),
      invoice: id(r.sales_invoice_id),
      invoiceNo: s(r.invoice_no),
      customer: id(r.customer_id),
      customerName: s(r.customer_name),
      amount: n(r.pay_amount),
      totalAmount: n(r.total_amount),
      mode: (M.PAYMENT_MODES as readonly string[]).includes(s(r.payment_mode)) ? s(r.payment_mode) : 'OTHER',
      txnNo: s(r.txn_no),
      hasDiscount: yes(r.has_discount),
      discountApplied: n(r.discount_applied),
      remarks: s(r.payment_remarks),
      paymentDate: istDate(r.payment_date),
      isManual: yes(r.is_manual),
      receivedBy: id(r.added_by),
      receivedByName: s(r.received_by),
    })),
    log
  );

  // Quotations
  const quotLines = new Map<number, Record<string, unknown>[]>(
    (await db().collection<{ _id: number; lines: Record<string, unknown>[] }>('raw_sales_quotation_lines').find().toArray()).map((d) => [d._id, d.lines])
  );
  await upsertAll(
    M.SalesQuotation,
    rawQuots.map((r) => ({
      ...common(r),
      quotationNo: s(r.quotation_no) || `QUOT-${r.sourceId}`,
      quotationDate: istDate(r.quotation_date) || istDate(r.time_stamp),
      dueDate: istDate(r.due_date),
      customer: id(r.customer_id),
      customerName: firstLine(r.customer_name),
      customerMobile: s(r.customer_mobile),
      customerType: s(r.customer_type).toUpperCase() === 'CREDIT' ? 'CREDIT' : 'CASH',
      address: s(r.address),
      gstNo: s(r.gst_no),
      referredBy: id(r.ref_by_id),
      referredByName: s(r.ref_by_name) || (id(r.ref_by_id) ? refs.get(id(r.ref_by_id)!)?.name : '') || '',
      body: s(r.quotation_body),
      terms: s(r.quotation_terms),
      items: (quotLines.get(Number(r.sourceId)) || []).map((l) => ({ ...salesLine(l, null), status: 'P' })),
      grandTotal: n(r.grand_total),
      discount: n(r.discount),
      shippingCharge: n(r.shipping_charge),
      extraCharge: n(r.extra_charge),
      creditNote: n(r.credit_note),
      payableAmount: n(r.payable_amount),
      dueAmount: n(r.due_amount),
      isPrint: yes(r.is_print),
      salesInvoice: id(r.sales_ivoice_id),
      staff: id(r.staff_id),
    })),
    log
  );

  // Purchase invoices
  const purLines = new Map<number, Record<string, unknown>[]>(
    (await db().collection<{ _id: number; lines: Record<string, unknown>[] }>('raw_purchase_invoice_lines').find().toArray()).map((d) => [d._id, d.lines])
  );
  const DISC: Record<string, string> = { '%': 'PERCENT', PERCENT: 'PERCENT', P: 'PERCENT' };
  await upsertAll(
    M.PurchaseInvoice,
    (await raw('purchase_invoices')).map((r) => ({
      ...common(r),
      addedBy: userId(r.added_by),
      invoiceNo: s(r.invoice_no),
      invoiceRef: s(r.invoice_ref),
      supplier: id(r.supplier_id),
      supplierName: s(r.supplier_name),
      supplierMobile: s(r.supplier_mobile),
      purchaseDate: istDate(r.purchase_date),
      receivedDate: istDate(r.received_date),
      godownShowroom: s(r.godown_showroom),
      items: (purLines.get(Number(r.sourceId)) || []).map((l) => ({
        ...l,
        discountType: DISC[s(l.discountType).toUpperCase()] || 'FLAT',
      })),
      grandTotal: n(r.grand_total),
      dueAmount: n(r.due_amount),
      isPrint: yes(r.is_print),
      isReturn: yes(r.is_return),
      purchaseReturn: id(r.purchase_return_id),
    })),
    log
  );

  // Payments out
  await upsertAll(
    M.PurchasePayment,
    (await raw('purchase_payments')).map((r) => ({
      ...common(r),
      invoice: id(r.purchase_invoice_id),
      invoiceNo: s(r.invoice_no),
      supplier: id(r.supplier_id),
      supplierName: s(r.supplier_name),
      amount: n(r.pay_amount ?? r.amount),
      mode: (M.PAYMENT_MODES as readonly string[]).includes(s(r.payment_mode)) ? s(r.payment_mode) : 'CASH',
      txnNo: s(r.txn_no),
      remarks: s(r.payment_remarks),
      paymentDate: istDate(r.payment_date),
    })),
    log
  );

  // Expenses
  await upsertAll(
    M.Expense,
    (await raw('expenses')).map((r) => ({
      ...common(r),
      addedBy: userId(r.added_by),
      addedByName: s(r.added_by),
      category: id(r.expense_cat_id),
      categoryName: s(r.expense_cat_name),
      amount: n(r.expense_amount),
      expenseDate: istDate(r.expense_date),
      remarks: s(r.expense_remarks),
    })),
    log
  );

  // Company settings
  const [c] = await raw('company_details');
  if (c) {
    await upsertAll(
      M.Company,
      [
        {
          _id: 1,
          name: s(c.company_name),
          state: s(c.company_state),
          phone: s(c.company_phoneno),
          phone2: s(c.company_phoneno2),
          email: s(c.company_emailid),
          gstin: s(c.company_gstin),
          isdCode: s(c.isd_code),
          purchasePrefix: s(c.purchase_prefix),
          purchaseSequence: n(c.purchase_sequence),
          salesPrefix: s(c.sales_prefix) || 'ME',
          salesSequence: n(c.sales_sequence),
          bank: {
            name: s(c.bank_name),
            accountDetails: s(c.account_details),
            branch: s(c.branch_name),
            ifsc: s(c.ifsc_code),
          },
        },
      ],
      log
    );
  }

  await ensureAdmin(log);
  log('Migration complete');
}

export { ensureAdmin };
