// Portal reports, computed live from MongoDB. All accept ?from=YYYY-MM-DD&to=YYYY-MM-DD (or DD-MM-YYYY).
import type { PipelineStage } from 'mongoose';
import * as M from '@/models';
import { dateRange, round2 } from '@/utils/http';
import type { ApiContext } from '@/utils/route';

const list = (v?: string) =>
  v === undefined || v === ''
    ? []
    : String(v)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
const nums = (v?: string) => list(v).map(Number).filter(Boolean);
const live = { isDeleted: { $ne: true } };

// Collection By Employee — ?users=4,5&modes=CASH,UPI&page=1&limit=20
export async function collectionByEmployee(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.paymentDate = r;
  if (nums(ctx.query.users).length) match.receivedBy = { $in: nums(ctx.query.users) };
  if (list(ctx.query.modes).length) match.mode = { $in: list(ctx.query.modes) };
  const limit = Math.min(Number(ctx.query.limit) || 20, 5000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);
  const rows = await M.SalesPayment.find(match).sort({ paymentDate: 1, _id: 1 }).lean();
  const out = rows.map((p) => ({
    invoiceNo: p.invoiceNo,
    receivedDate: p.paymentDate,
    paymentMode: p.mode,
    txnNo: p.txnNo,
    customerName: p.customerName,
    cashAmount: p.mode === 'CASH' ? p.amount : 0,
    othersAmount: p.mode === 'CASH' ? 0 : p.amount,
    receivedBy: p.receivedByName,
    paymentId: p._id,
  }));
  const byUser: Record<string, number> = {};
  const byMode: Record<string, number> = {};
  out.forEach((x) => {
    const userKey = x.receivedBy || '-';
    byUser[userKey] = round2((byUser[userKey] || 0) + x.cashAmount + x.othersAmount);
    byMode[x.paymentMode] = round2((byMode[x.paymentMode] || 0) + x.cashAmount + x.othersAmount);
  });
  const total = out.length;
  const pagedRows = out.slice((page - 1) * limit, page * limit);
  return {
    totals: {
      cash: round2(out.reduce((s, x) => s + x.cashAmount, 0)),
      others: round2(out.reduce((s, x) => s + x.othersAmount, 0)),
      byUser,
      byMode,
    },
    count: total,
    total,
    page,
    limit,
    rows: pagedRows,
  };
}

// Profit & Loss ("Amount in hand") — ?user=4
export async function profitLoss(ctx: ApiContext) {
  const r = dateRange(ctx.query.from, ctx.query.to);
  const user = Number(ctx.query.user) || undefined;
  const sum = async (
    TargetModel: { aggregate: (p: PipelineStage[]) => Promise<{ t?: number }[]> },
    field: string,
    dateField: string,
    extra: Record<string, unknown> = {}
  ) => {
    const match: Record<string, unknown> = { ...live, ...extra };
    if (r) match[dateField] = r;
    if (user) match.addedBy = user;
    const [a] = await TargetModel.aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: `$${field}` } } }]);
    return round2(a?.t || 0);
  };
  const [sale, salesReturn, purchase, purchaseReturn, expense] = await Promise.all([
    sum(M.SalesInvoice, 'payableAmount', 'invoiceDate', { isCancel: { $ne: true } }),
    sum(M.SalesReturn, 'totalAmount', 'returnDate'),
    sum(M.PurchaseInvoice, 'grandTotal', 'purchaseDate'),
    sum(M.PurchaseReturn, 'totalAmount', 'returnDate'),
    sum(M.Expense, 'amount', 'expenseDate'),
  ]);
  const totalProfit = round2(sale + purchaseReturn - purchase - expense);
  return {
    rows: [
      { particular: 'Sale', profit: sale, loss: 0 },
      { particular: 'Sales Return', profit: 0, loss: salesReturn },
      { particular: 'Purchase', profit: 0, loss: purchase },
      { particular: 'Purchase Return', profit: purchaseReturn, loss: 0 },
      { particular: 'Expense', profit: 0, loss: expense },
    ],
    totalProfit,
  };
}

// Expense Report — ?users=4,6&categories=15
export async function expenseReport(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.expenseDate = r;
  if (nums(ctx.query.users).length) match.addedBy = { $in: nums(ctx.query.users) };
  if (nums(ctx.query.categories).length) match.category = { $in: nums(ctx.query.categories) };
  const rows = await M.Expense.find(match).sort({ expenseDate: 1 }).lean();
  const byCategory: Record<string, number> = {};
  rows.forEach((e) => {
    const catKey = e.categoryName || '-';
    byCategory[catKey] = round2((byCategory[catKey] || 0) + e.amount);
  });
  return {
    total: round2(rows.reduce((s, e) => s + e.amount, 0)),
    byCategory,
    rows: rows.map((e) => ({
      date: e.expenseDate,
      category: e.categoryName,
      amount: e.amount,
      payeeName: e.addedByName,
      remarks: e.remarks,
      id: e._id,
    })),
  };
}

// Item Status Report — one row per invoice line. ?status=P&user=4&page=1&limit=500
export async function itemStatus(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live, isCancel: { $ne: true } };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.invoiceDate = r;
  if (Number(ctx.query.user)) match.addedBy = Number(ctx.query.user);
  const lineMatch = ctx.query.status ? { 'items.status': ctx.query.status } : {};
  const limit = Math.min(Number(ctx.query.limit) || 500, 5000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);
  const head = [{ $match: { ...match, ...(ctx.query.status ? { 'items.status': ctx.query.status } : {}) } }];
  const lines = [{ $unwind: '$items' }, { $match: lineMatch }];
  const [rows, [cnt]] = await Promise.all([
    M.SalesInvoice.aggregate([
      ...head,
      { $sort: { invoiceDate: -1, _id: -1 } },
      ...lines,
      { $skip: (page - 1) * limit },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          invoiceId: '$_id',
          lineId: '$items._id',
          invoiceNo: 1,
          invoiceDate: 1,
          itemName: '$items.itemName',
          description: '$items.description',
          cuttingSize: '$items.cuttingSize',
          quantity: '$items.quantity',
          customerId: '$customer',
          customer: '$customerName',
          customerType: '$customerType',
          status: '$items.status',
        },
      },
    ]).allowDiskUse(true),
    M.SalesInvoice.aggregate([...head, ...lines, { $count: 'n' }]),
  ]);
  rows.forEach((x) => (x.statusLabel = M.LINE_STATUS[x.status]));
  return { total: cnt?.n || 0, page, limit, rows };
}

// Item wise Sales Report — ?items=556,12&page=1&limit=20
export async function itemwise(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live, isCancel: { $ne: true } };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.invoiceDate = r;
  const ids = nums(ctx.query.items);
  const limit = Math.min(Number(ctx.query.limit) || 20, 5000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);

  const [result] = await M.SalesInvoice.aggregate([
    { $match: match },
    { $unwind: '$items' },
    ...(ids.length ? [{ $match: { 'items.item': { $in: ids } } }] : []),
    {
      $group: {
        _id: { item: '$items.item', name: '$items.itemName' },
        count: { $sum: '$items.quantity' },
        area: { $sum: { $multiply: ['$items.area', '$items.quantity'] } },
        amount: { $sum: '$items.netPrice' },
        invoices: { $addToSet: '$_id' },
      },
    },
    {
      $project: {
        _id: 0,
        item: '$_id.item',
        itemName: '$_id.name',
        count: 1,
        totalArea: { $round: ['$area', 2] },
        amount: { $round: ['$amount', 2] },
        invoices: { $size: '$invoices' },
      },
    },
    { $sort: { count: -1 } },
    {
      $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        meta: [{ $count: 'n' }],
      },
    },
  ]);

  return {
    total: result?.meta?.[0]?.n || 0,
    page,
    limit,
    rows: result?.rows || [],
  };
}

// Item wise Sales Invoice List — ?item=556&itemName=...&from=...&to=...&page=1&limit=20
export async function itemwiseInvoices(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live, isCancel: { $ne: true } };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.invoiceDate = r;

  const itemId = Number(ctx.query.item);
  const itemName = typeof ctx.query.itemName === 'string' ? ctx.query.itemName.trim() : '';
  const lineMatch: Record<string, unknown> = {};
  if (Number.isFinite(itemId) && itemId > 0) {
    lineMatch['items.item'] = itemId;
  } else if (itemName) {
    lineMatch['items.itemName'] = itemName;
  }

  const limit = Math.min(Number(ctx.query.limit) || 20, 5000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);

  const [result] = await M.SalesInvoice.aggregate([
    { $match: match },
    { $unwind: '$items' },
    ...(Object.keys(lineMatch).length ? [{ $match: lineMatch }] : []),
    {
      $group: {
        _id: '$_id',
        invoiceNo: { $first: '$invoiceNo' },
        customerId: { $first: '$customer' },
        customer: { $first: '$customerName' },
        invoiceDate: { $first: '$invoiceDate' },
        addedBy: { $first: '$addedBy' },
        itemName: { $first: '$items.itemName' },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: 'addedBy',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $project: {
        _id: 0,
        invoiceId: '$_id',
        invoiceNo: 1,
        customerId: 1,
        customer: 1,
        invoiceDate: 1,
        itemName: 1,
        generatedBy: { $ifNull: [{ $arrayElemAt: ['$user.fullName', 0] }, '-'] },
      },
    },
    { $sort: { invoiceDate: -1, invoiceId: -1 } },
    {
      $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        meta: [{ $count: 'n' }],
      },
    },
  ]);

  const rows = result?.rows || [];
  return {
    itemName: itemName || rows[0]?.itemName || '',
    total: result?.meta?.[0]?.n || 0,
    page,
    limit,
    rows,
  };
}

// Referred By Report — number of quotations per referrer. ?refBy=1,2
export async function referredBy(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live, referredBy: { $gt: 0 } };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.quotationDate = r;
  if (nums(ctx.query.refBy).length) match.referredBy = { $in: nums(ctx.query.refBy) };
  const rows = await M.SalesQuotation.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$referredBy',
        name: { $first: '$referredByName' },
        quotations: { $sum: 1 },
        converted: { $sum: { $cond: [{ $gt: ['$salesInvoice', 0] }, 1, 0] } },
        value: { $sum: '$payableAmount' },
      },
    },
    {
      $project: {
        _id: 0,
        referredBy: '$_id',
        name: 1,
        quotations: 1,
        converted: 1,
        value: { $round: ['$value', 2] },
      },
    },
    { $sort: { quotations: -1 } },
  ]);
  return { rows };
}

// Referred By Quotation List — ?refBy=1&from=...&to=...&page=1&limit=20
export async function referredByQuotations(ctx: ApiContext) {
  const match: Record<string, unknown> = { ...live, referredBy: { $gt: 0 } };
  const r = dateRange(ctx.query.from, ctx.query.to);
  if (r) match.quotationDate = r;
  const refById = Number(ctx.query.refBy);
  if (Number.isFinite(refById) && refById > 0) {
    match.referredBy = refById;
  }

  const limit = Math.min(Number(ctx.query.limit) || 20, 5000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);

  const [result] = await M.SalesQuotation.aggregate([
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'addedBy',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $project: {
        _id: 0,
        quotationId: '$_id',
        quotationNo: 1,
        customer: '$customerName',
        referredBy: '$referredByName',
        quotationDate: 1,
        salesInvoice: 1,
        generatedBy: { $ifNull: [{ $arrayElemAt: ['$user.fullName', 0] }, '-'] },
      },
    },
    { $sort: { quotationDate: -1, quotationId: -1 } },
    {
      $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        meta: [{ $count: 'n' }],
      },
    },
  ]);

  const rows = result?.rows || [];
  return {
    refByName: rows[0]?.referredBy || '',
    total: result?.meta?.[0]?.n || 0,
    page,
    limit,
    rows,
  };
}

// Item stock = opening + purchased − purchase returns − sold + sales returns
async function computeStock(lowOnly: boolean) {
  const [items, sold, bought] = await Promise.all([
    M.Item.find(live).select('name openingStock reorderQuantity type').lean(),
    M.SalesInvoice.aggregate([
      { $match: { ...live, isCancel: { $ne: true } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.item', q: { $sum: '$items.quantity' }, r: { $sum: '$items.returnedQuantity' } } },
    ]),
    M.PurchaseInvoice.aggregate([
      { $match: live },
      { $unwind: '$items' },
      { $group: { _id: '$items.item', q: { $sum: '$items.quantity' }, r: { $sum: '$items.returnedQuantity' } } },
    ]),
  ]);
  const s = new Map(sold.map((x) => [x._id, x]));
  const b = new Map(bought.map((x) => [x._id, x]));
  let rows = items.map((i) => {
    const sq = s.get(i._id) || { q: 0, r: 0 };
    const bq = b.get(i._id) || { q: 0, r: 0 };
    const stock = round2((i.openingStock || 0) + bq.q - (bq.r || 0) - sq.q + (sq.r || 0));
    return {
      item: i._id,
      itemName: i.name,
      type: i.type,
      opening: i.openingStock || 0,
      purchased: bq.q,
      sold: sq.q,
      stock,
      reorder: stock <= (i.reorderQuantity || 0),
    };
  });
  if (lowOnly) rows = rows.filter((r) => r.reorder);
  return rows.sort((a, b) => a.stock - b.stock);
}

export async function itemStock(ctx: ApiContext) {
  return { rows: await computeStock(ctx.query.lowOnly === 'true') };
}

// Dashboard — today's figures, top-selling items, lowest stock
export async function dashboard(ctx: ApiContext) {
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const r = dateRange(ctx.query.from || ymd, ctx.query.to || ymd)!;
  const sumOf = async (
    TargetModel: { aggregate: (p: PipelineStage[]) => Promise<{ t?: number; n?: number }[]> },
    field: string,
    dateField: string,
    extra: Record<string, unknown> = {}
  ) => {
    const [a] = await TargetModel.aggregate([
      { $match: { ...live, ...extra, [dateField]: r } },
      { $group: { _id: null, t: { $sum: `$${field}` }, n: { $sum: 1 } } },
    ]);
    return { amount: round2(a?.t || 0), count: a?.n || 0 };
  };
  const [sales, collection, expenses, quotations, purchases, due, topItems, stock, customers] = await Promise.all([
    sumOf(M.SalesInvoice, 'payableAmount', 'invoiceDate', { isCancel: { $ne: true } }),
    sumOf(M.SalesPayment, 'amount', 'paymentDate'),
    sumOf(M.Expense, 'amount', 'expenseDate'),
    sumOf(M.SalesQuotation, 'payableAmount', 'quotationDate'),
    sumOf(M.PurchaseInvoice, 'grandTotal', 'purchaseDate'),
    M.SalesInvoice.aggregate([
      { $match: { ...live, isCancel: { $ne: true }, dueAmount: { $gt: 0 } } },
      { $group: { _id: null, t: { $sum: '$dueAmount' }, n: { $sum: 1 } } },
    ]),
    M.SalesInvoice.aggregate([
      { $match: { ...live, isCancel: { $ne: true } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.itemName', count: { $sum: '$items.quantity' } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $project: { _id: 0, itemName: '$_id', count: 1 } },
    ]),
    computeStock(false).then((rows) => rows.filter((x) => x.type !== 'Service').slice(0, 5)),
    M.Customer.countDocuments(live),
  ]);
  return {
    range: { from: r.$gte, to: r.$lte },
    sales,
    collection,
    expenses,
    quotations,
    purchases,
    outstanding: { amount: round2(due[0]?.t || 0), invoices: due[0]?.n || 0 },
    customers,
    topItems,
    lowStock: stock,
  };
}
