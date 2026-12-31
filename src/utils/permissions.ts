export const ACCESS_AREAS = [
  'DASHBOARD',
  'ITEM',
  'SALES',
  'PAYMENT IN',
  'SALES RETURN',
  'CREDIT NOTES',
  'MONEY RECEIPT',
  'QUOTATION',
  'CUSTOMER',
  'REFERRED BY',
  'PURCHASE',
  'PURCHASE PAYMENT',
  'PURCHASE RETURN',
  'SUPPLIER',
  'EXPENSE',
  'REPORT',
  'STAFF CUTTER',
] as const;

export type AccessArea = (typeof ACCESS_AREAS)[number];

// Shown to users under the same name as the menu; the saved value stays the same.
export function accessLabel(area: string): string {
  return area === 'PURCHASE PAYMENT' ? 'PAYMENT OUT' : area;
}

export interface AuthUser {
  _id: number;
  id?: number;
  empId?: string;
  fullName: string;
  username: string;
  contactNo?: string;
  role: string;
  employeeType?: 'SHOP' | 'GODOWN' | string;
  permissionType: 'ALL' | 'CUSTOM';
  access: string[];
  isActive?: boolean;
}

export interface RoutePermissionRule {
  areas?: string[];
  adminOnly?: boolean;
}

export function isAdminUser(user?: AuthUser | null): boolean {
  return Boolean(user && String(user.role).toUpperCase() === 'ADMIN');
}

// The one admin login allowed to change the customer on a saved sales invoice.
export const INVOICE_CUSTOMER_EDITOR = 'SAMRAT';

export function canEditInvoiceCustomer(
  user?: { role?: string; username?: string } | null
): boolean {
  return (
    String(user?.role || '').toUpperCase() === 'ADMIN' &&
    String(user?.username || '').trim().toUpperCase() === INVOICE_CUSTOMER_EDITOR
  );
}

export function canAccessArea(user?: AuthUser | null, ...areas: string[]): boolean {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  if (user.permissionType === 'ALL') return true;
  const userAccess = Array.isArray(user.access) ? user.access : [];
  return areas.some((a) => userAccess.includes(a));
}

const PATH_RULES: Array<{ prefix: string; rule: RoutePermissionRule }> = [
  { prefix: '/section/dashboard', rule: { areas: ['DASHBOARD', 'REPORT'] } },
  // Sales
  { prefix: '/section/sales/invoices', rule: { areas: ['SALES'] } },
  { prefix: '/section/sales/payments', rule: { areas: ['PAYMENT IN', 'SALES'] } },
  { prefix: '/section/sales/credit-notes', rule: { areas: ['CREDIT NOTES', 'SALES'] } },
  { prefix: '/section/sales/money-receipt', rule: { areas: ['MONEY RECEIPT', 'SALES'] } },
  { prefix: '/section/sales/returns', rule: { areas: ['SALES RETURN'] } },
  { prefix: '/section/sales/quotations', rule: { areas: ['QUOTATION'] } },
  { prefix: '/section/sales/customers', rule: { areas: ['CUSTOMER', 'SALES'] } },
  { prefix: '/section/sales/referred-by', rule: { areas: ['REFERRED BY', 'QUOTATION'] } },
  { prefix: '/section/sales', rule: { areas: ['SALES'] } },
  // Purchase
  { prefix: '/section/purchase/invoices', rule: { areas: ['PURCHASE'] } },
  { prefix: '/section/purchase/list-invoices', rule: { areas: ['PURCHASE'] } },
  { prefix: '/section/purchase/payments', rule: { areas: ['PURCHASE PAYMENT', 'PURCHASE'] } },
  { prefix: '/section/purchase/returns', rule: { areas: ['PURCHASE RETURN'] } },
  { prefix: '/section/purchase/supplier-entry', rule: { areas: ['SUPPLIER', 'PURCHASE'] } },
  { prefix: '/section/purchase/supplier-list', rule: { areas: ['SUPPLIER', 'PURCHASE'] } },
  { prefix: '/section/purchase', rule: { areas: ['PURCHASE'] } },
  // Expenses
  { prefix: '/section/expenses', rule: { areas: ['EXPENSE'] } },
  // Reports
  { prefix: '/section/reports', rule: { areas: ['REPORT'] } },
  // Items
  { prefix: '/section/items', rule: { areas: ['ITEM'] } },
  // Master Entry
  { prefix: '/section/master/item-catagory', rule: { areas: ['ITEM'] } },
  { prefix: '/section/master/item-brand', rule: { areas: ['ITEM'] } },
  { prefix: '/section/master/uom', rule: { areas: ['ITEM'] } },
  { prefix: '/section/master/expense-category', rule: { areas: ['EXPENSE'] } },
  { prefix: '/section/master/staff-cutter', rule: { areas: ['STAFF CUTTER'] } },
  { prefix: '/section/master/user', rule: { adminOnly: true } },
  { prefix: '/section/master/company-details', rule: { adminOnly: true } },
  { prefix: '/section/master', rule: { adminOnly: true } },
];

export function getPathPermissionRule(pathname: string): RoutePermissionRule {
  const clean = pathname.split('?')[0];
  const match = PATH_RULES.find((r) => clean === r.prefix || clean.startsWith(`${r.prefix}/`));
  return match?.rule || {};
}

export function canAccessPath(user: AuthUser | null | undefined, pathname: string): boolean {
  if (!user) return false;
  const rule = getPathPermissionRule(pathname);
  if (rule.adminOnly) return isAdminUser(user);
  if (rule.areas?.length) return canAccessArea(user, ...rule.areas);
  return true;
}

// Every access area needs a page here, or users with only that area have nowhere to land.
const LANDING_CANDIDATES = [
  '/section/dashboard',
  '/section/sales/invoices',
  '/section/sales/payments',
  '/section/sales/quotations',
  '/section/sales/customers',
  '/section/sales/returns',
  '/section/sales/credit-notes',
  '/section/sales/money-receipt',
  '/section/sales/referred-by',
  '/section/purchase/list-invoices',
  '/section/purchase/payments',
  '/section/purchase/returns',
  '/section/purchase/supplier-list',
  '/section/expenses/list-expense',
  '/section/items/list-items',
  '/section/reports/profit-loss',
  '/section/master/staff-cutter',
];

export function getDefaultLandingPath(user?: AuthUser | null): string {
  if (!user) return '/section/login';
  for (const path of LANDING_CANDIDATES) {
    if (canAccessPath(user, path)) return path;
  }
  return '/section/master/staff-cutter';
}
