// Simple master records: item categories, brands, expense categories, UOM, staff, referred-by, employees, items, suppliers, expenses, users, company.
import * as M from '@/models';
import { crud } from '@/utils/crud';
import { bad, notFound } from '@/utils/http';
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
export const items = crud(M.Item, {
  search: ['name', 'code', 'description', 'hsnSac'],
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
  search: ['fullName', 'username', 'contactNo', 'empId'],
  filters: ['role', 'isActive'],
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
    return body;
  },
});

export async function setUserActive(ctx: ApiContext) {
  const u = await M.User.findByIdAndUpdate(Number(ctx.params.id), { isActive: !!ctx.body.isActive }, { new: true });
  if (!u) throw notFound('User');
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
