// Simple master records: item categories, brands, expense categories, UOM, staff, referred-by, employees, items, suppliers, expenses, users, company.
import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, notFound, round2 } from '@/utils/http';
import { publishRealtime } from '@/utils/realtime';
import * as billing from '@/services/billing';
import type { ApiContext } from '@/utils/route';

const requireName =
  (field = 'name') =>
  async (body: Record<string, unknown>, _ctx: ApiContext, existing?: unknown) => {
    if (!existing && !body[field]) throw bad(`${field} is required`);
    return body;
  };

export const itemCategories = crud(M.ItemCategory, { search: ['name'], sort: { name: 1 }, prepare: requireName() });
export const itemBrands = crud(M.ItemBrand, {
  search: ['name'],
  filters: ['isAvailable'],
  sort: { name: 1 },
  prepare: requireName(),
});
export const expenseCategories = crud(M.ExpenseCategory, {
  search: ['name'],
  filters: ['isActive'],
  sort: { name: 1 },
  prepare: requireName(),
});
export const uoms = crud(M.Uom, { search: ['name', 'shortName'], sort: { name: 1 }, prepare: requireName() });
export const staff = crud(M.Staff, { search: ['name'], sort: { name: 1 }, prepare: requireName() });
export const referredBy = crud(M.ReferredBy, { search: ['name', 'mobile'], sort: { name: 1 }, prepare: requireName() });
export const employees = crud(M.Employee, {
  search: ['firstName', 'lastName', 'mobile', 'email'],
  prepare: requireName('firstName'),
});

// Items — the portal lets you create a category/brand inline ("newCategory" / "newBrand")
const baseItems = crud(M.Item, {
  search: ['name', 'code', 'size', 'description', 'hsnSac'],
  filters: ['type', 'category', 'brand', 'uom', 'isAvailable'],
  populate: [
    { path: 'category', select: 'name' },
    { path: 'brand', select: 'name' },
    { path: 'uom', select: 'name shortName' },
  ],
  prepare: async (body, ctx, existing) => {
    if (!existing && !body.name) throw bad('name is required');
    if (body.newCategory) {
      body.category = (await new M.ItemCategory({ name: body.newCategory, addedBy: ctx.user?._id }).save())._id;
    }
    if (body.newBrand) {
      body.brand = (await new M.ItemBrand({ name: body.newBrand, addedBy: ctx.user?._id }).save())._id;
    }
    if (body.name) {
      const dup = await M.Item.findOne({ name: body.name, isDeleted: { $ne: true }, _id: { $ne: existing?._id } });
      if (dup) throw bad(`Item "${body.name}" already exists (#${dup._id})`);
    }
    return body;
  },
});

export const items = {
  ...baseItems,
  list: async (ctx: ApiContext) => {
    const result = await baseItems.list(ctx);
    if (ctx.query.withStock !== '1') return result;

    const rows = (result.data as Record<string, unknown>[]) || [];
    const itemIds = rows.map((r) => Number(r._id)).filter((id) => Number.isFinite(id) && id > 0);
    if (itemIds.length === 0) return result;

    const liveFilter = { isDeleted: { $ne: true } };
    const [sold, bought] = await Promise.all([
      M.SalesInvoice.aggregate<{ _id: number; q: number; r: number }>([
        { $match: { ...liveFilter, isCancel: { $ne: true }, 'items.item': { $in: itemIds } } },
        { $unwind: '$items' },
        { $match: { 'items.item': { $in: itemIds } } },
        { $group: { _id: '$items.item', q: { $sum: '$items.quantity' }, r: { $sum: { $ifNull: ['$items.returnedQuantity', 0] } } } },
      ]),
      M.PurchaseInvoice.aggregate<{ _id: number; q: number; r: number }>([
        { $match: { ...liveFilter, 'items.item': { $in: itemIds } } },
        { $unwind: '$items' },
        { $match: { 'items.item': { $in: itemIds } } },
        { $group: { _id: '$items.item', q: { $sum: '$items.quantity' }, r: { $sum: { $ifNull: ['$items.returnedQuantity', 0] } } } },
      ]),
    ]);

    const soldMap = new Map(sold.map((x) => [Number(x._id), x]));
    const boughtMap = new Map(bought.map((x) => [Number(x._id), x]));

        rows.forEach((row) => {
      const id = Number(row._id);
      const sq = soldMap.get(id) || { q: 0, r: 0 };
      const bq = boughtMap.get(id) || { q: 0, r: 0 };
      const opening = Number(row.openingStock) || 0;
      row.purchasedQty = round2(bq.q || 0);
      row.purchaseReturnQty = round2(bq.r || 0);
      row.soldQty = round2(sq.q || 0);
      row.salesReturnQty = round2(sq.r || 0);
      const available = round2(opening + (bq.q || 0) - (bq.r || 0) - (sq.q || 0) + (sq.r || 0));
      row.availableQuantity = available;
      // ── G / S split ──  shopStock is stored; godown is derived
      const shop = Math.min(Math.max(0, Number(row.shopStock) || 0), Math.max(0, available));
      row.shopStock = shop;
      row.godownStock = round2(Math.max(0, available) - shop);   // 👈 THIS line was missing
    });

    return result;
  },
};

// Available qty for a single item (same formula as items.list)
async function itemAvailableQty(itemId: number): Promise<number> {
  const item = await M.Item.findById(itemId).lean();
  if (!item) throw notFound('Item');
  const liveFilter = { isDeleted: { $ne: true } };
  const [sold, bought] = await Promise.all([
    M.SalesInvoice.aggregate<{ q: number; r: number }>([
      { $match: { ...liveFilter, isCancel: { $ne: true }, 'items.item': itemId } },
      { $unwind: '$items' },
      { $match: { 'items.item': itemId } },
      { $group: { _id: null, q: { $sum: '$items.quantity' }, r: { $sum: { $ifNull: ['$items.returnedQuantity', 0] } } } },
    ]),
    M.PurchaseInvoice.aggregate<{ q: number; r: number }>([
      { $match: { ...liveFilter, 'items.item': itemId } },
      { $unwind: '$items' },
      { $match: { 'items.item': itemId } },
      { $group: { _id: null, q: { $sum: '$items.quantity' }, r: { $sum: { $ifNull: ['$items.returnedQuantity', 0] } } } },
    ]),
  ]);
  const sq = sold[0] || { q: 0, r: 0 };
  const bq = bought[0] || { q: 0, r: 0 };
  return round2((Number(item.openingStock) || 0) + sq.r + bq.q - bq.r - sq.q);
}

// POST /api/items/:id/transfer   { shopStock } or { qty }   updates Godown <-> Shop split
export async function transferItemStock(ctx: ApiContext) {
  const id = Number(ctx.params.id);
  const item = await M.Item.findById(id);
  if (!item) throw notFound('Item');

  const available = await itemAvailableQty(id);
  const totalAvail = Math.max(0, available);
  const currentShop = Math.min(
    Math.max(0, Number((item as unknown as { shopStock?: number }).shopStock) || 0),
    totalAvail
  );

  let nextShop: number;
  if (ctx.body?.shopStock !== undefined) {
    const requestedShop = round2(Number(ctx.body.shopStock) || 0);
    if (requestedShop < 0 || requestedShop > totalAvail) {
      throw bad(`Shop stock must be between 0 and ${totalAvail}`);
    }
    nextShop = requestedShop;
  } else {
    const qty = round2(Number(ctx.body?.qty) || 0);
    if (qty === 0) throw bad('qty must be non-zero');
    const godown = round2(totalAvail - currentShop);
    if (qty > godown) throw bad(`Only ${godown} available in Godown`);
    if (qty < -currentShop) throw bad(`Only ${currentShop} available in Shop`);
    nextShop = round2(currentShop + qty);
  }

  (item as unknown as { shopStock: number }).shopStock = nextShop;
  await item.save();

  publishRealtime({
    collection: 'items',
    id,
    action: 'update',
    actorId: ctx.user?._id,
    actorName: ctx.user?.fullName || ctx.user?.username,
  });
  return item;
}

export const suppliers = crud(M.Supplier, {
  search: ['name', 'mobile', 'email', 'gstin'],
  sort: { _id: -1 },
  prepare: async (body, _ctx, existing) => {
    if (!existing && !body.name) throw bad('name is required');
    delete body.balance;
    return body;
  },
});

export const expenses = crud(M.Expense, {
  search: ['categoryName', 'remarks', 'addedByName'],
  filters: ['category', 'addedBy'],
  dateField: 'expenseDate',
  sort: { expenseDate: -1, _id: -1 },
  populate: { path: 'category', select: 'name' },
  prepare: async (body, ctx, existing) => {
    if (!existing && (!body.category || !body.amount)) throw bad('category and amount are required');
    if (body.category) {
      const cat = await M.ExpenseCategory.findById(Number(body.category));
      if (!cat) throw bad(`Expense category ${body.category} not found`);
      body.categoryName = cat.name;
    }
    if (!existing) body.addedByName = ctx.user?.fullName;
    return body;
  },
});

// Users (admin only) — passwords are never returned
export const users = crud(M.User, {
  search: ['fullName', 'username', 'contactNo', 'empId', 'employeeType'],
  filters: ['role', 'employeeType', 'isActive'],
  prepare: async (body, _ctx, existing) => {
    if (!existing && (!body.username || !body.fullName || !body.password)) {
      throw bad('fullName, username and password are required');
    }
    const dup = body.username && (await M.User.findOne({ username: body.username, _id: { $ne: existing?._id } }));
    if (dup) throw bad('Username already taken');
    if (body.password) {
      const tmp = new M.User();
      await tmp.setPassword(String(body.password));
      body.passwordHash = tmp.passwordHash;
      body.mustResetPassword = false;
      delete body.password;
    }
    if (body.role) body.role = String(body.role).toUpperCase();
    if (body.employeeType !== undefined) {
      const et = String(body.employeeType || '').trim().toUpperCase();
      body.employeeType = et === 'SHOP' || et === 'GODOWN' ? et : undefined;
    }
    return body;
  },
});

export async function setUserActive(ctx: ApiContext) {
  const u = await M.User.findByIdAndUpdate(Number(ctx.params.id), { isActive: !!ctx.body.isActive }, { new: true });
  if (!u) throw notFound('User');
  publishRealtime({
    collection: 'users',
    id: u._id,
    action: 'update',
    actorId: ctx.user?._id,
    actorName: ctx.user?.fullName || ctx.user?.username,
  });
  return u;
}

// Company details (single document)
export async function getCompany() {
  return (await M.Company.findById(1)) || {};
}

export async function updateCompany(ctx: ApiContext) {
  const body = { ...ctx.body };
  delete body._id;
  return M.Company.findByIdAndUpdate(1, { $set: body }, { new: true, upsert: true, runValidators: true });
}

// Supplier ledger: purchases (credit) vs payments out (debit)
export async function supplierLedger(ctx: ApiContext) {
  const supplier = await M.Supplier.findById(Number(ctx.params.id)).lean();
  if (!supplier) throw notFound('Supplier');
  const [invoices, payments] = await Promise.all([
    M.PurchaseInvoice.find({ supplier: supplier._id, isDeleted: { $ne: true } }).lean(),
    M.PurchasePayment.find({ supplier: supplier._id, isDeleted: { $ne: true } }).lean(),
  ]);
  const rows: { date: Date; credit: number; debit: number; refType: string; ref?: string; refId: number; closingBalance?: number }[] = [
    ...invoices.map((i) => ({
      date: i.purchaseDate,
      credit: i.grandTotal,
      debit: 0,
      refType: 'Purchase Invoice',
      ref: i.invoiceNo,
      refId: i._id,
    })),
    ...payments.map((p) => ({
      date: p.paymentDate,
      credit: 0,
      debit: p.amount,
      refType: 'Purchase Payment',
      ref: p.invoiceNo,
      refId: p._id,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let bal = 0;
  rows.forEach((r) => (r.closingBalance = bal = Math.round((bal + r.credit - r.debit) * 100) / 100));
  return { supplier, closingBalance: bal, rows };
}

export async function recalcSupplier(ctx: ApiContext) {
  await billing.recalcSupplierBalance(Number(ctx.params.id));
  return M.Supplier.findById(Number(ctx.params.id));
}