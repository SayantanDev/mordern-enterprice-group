// Every list on the source site, mapped to a MongoDB collection.
// kind "table"  -> DataTables server-side JSON endpoint (POST, paginated), upserted by source id
// kind "report" -> HTML report (GET ...&get_report=true), parsed table, collection replaced each sync
// kind "form"   -> single settings page, form values stored as one document

export interface ScraperSource {
  kind: 'table' | 'report' | 'form' | 'options';
  key: string;
  path: string;
  collection: string;
  select?: string;
}

const datatables: ScraperSource[] = [
  // Sales
  { key: 'customers', path: 'customer-list', collection: 'raw_customers' },
  { key: 'sales-invoices', path: 'sales-invoice-list', collection: 'raw_sales_invoices' },
  { key: 'sales-payments', path: 'sales-payment-entry', collection: 'raw_sales_payments' },
  { key: 'sales-quotations', path: 'sale-quotation-list', collection: 'raw_sales_quotations' },
  // Purchase
  { key: 'purchase-invoices', path: 'purchase-invoice-list', collection: 'raw_purchase_invoices' },
  { key: 'purchase-payments', path: 'supplier-payment-list', collection: 'raw_purchase_payments' },
  { key: 'suppliers', path: 'supplier-list', collection: 'raw_suppliers' },
  // Expenses
  { key: 'expenses', path: 'expense-list', collection: 'raw_expenses' },
  // Items & master records
  { key: 'items', path: 'list-items', collection: 'raw_items' },
  { key: 'item-categories', path: 'item-category', collection: 'raw_item_categories' },
  { key: 'item-brands', path: 'item-brand', collection: 'raw_item_brands' },
  { key: 'expense-categories', path: 'expense-category', collection: 'raw_expense_categories' },
  { key: 'uoms', path: 'uom', collection: 'raw_uoms' },
  { key: 'staff', path: 'staff-cutter', collection: 'raw_staff' },
  { key: 'users', path: 'user', collection: 'raw_users' },
].map((s) => ({ kind: 'table' as const, ...s }));

const reports: ScraperSource[] = [
  { key: 'report-collection-by-employee', path: 'collection-by-employee', collection: 'raw_report_collection_by_employee' },
  { key: 'report-profit-loss', path: 'amount-in-hand-report', collection: 'raw_report_profit_loss' },
  { key: 'report-expense', path: 'expense-report', collection: 'raw_report_expense' },
  { key: 'report-item-status', path: 'item-status-report', collection: 'raw_report_item_status' },
  { key: 'report-itemwise-sales', path: 'itemwise-report', collection: 'raw_report_itemwise_sales' },
  { key: 'report-referred-by', path: 'referred-by-report', collection: 'raw_report_referred_by' },
].map((s) => ({ kind: 'report' as const, ...s }));

const forms: ScraperSource[] = [
  { kind: 'form', key: 'company-details', path: 'company-details', collection: 'raw_company_details' },
];

// kind "options" -> <select> dropdown on a page, stored as { sourceId, name } (lists with no own list page)
const options: ScraperSource[] = [
  { kind: 'options', key: 'referred-by', path: 'referred-by-report', select: '#ref_by_id', collection: 'raw_referred_by' },
];

export const sources: ScraperSource[] = [...datatables, ...reports, ...forms, ...options];
export default sources;
