export interface SidebarItem {
  label: string;
  href: string;
  apiEndpoint?: string;
}

export interface SidebarGroup {
  heading: string;
  items: SidebarItem[];
}

export const MODULE_SIDEBARS: Record<string, SidebarGroup[]> = {
  sales: [
    {
      heading: "SALES INVOICE",
      items: [
        {
          label: "List Invoices",
          href: "/section/sales/invoices",
          apiEndpoint: "/api/sales-invoices",
        },
        {
          label: "Payment In",
          href: "/section/sales/payments",
          apiEndpoint: "/api/sales-payments",
        },
        {
          label: "Sales Return",
          href: "/section/sales/returns",
          apiEndpoint: "/api/sales-returns",
        },
        { label: "Credit Notes", href: "/section/sales/credit-notes" },
        { label: "Money receipt", href: "/section/sales/money-receipt" },
      ],
    },
    {
      heading: "QUOTATION/ESTIMATE",
      items: [
        {
          label: "Add Quotation",
          href: "/section/sales/quotations/new",
          apiEndpoint: "/api/sales-quotations",
        },
        {
          label: "List Quotation",
          href: "/section/sales/quotations",
          apiEndpoint: "/api/sales-quotations",
        },
      ],
    },
    {
      heading: "CUSTOMER",
      items: [
        {
          label: "Add Customer",
          href: "/section/sales/customers/new",
          apiEndpoint: "/api/customers",
        },
        {
          label: "List Customer",
          href: "/section/sales/customers",
          apiEndpoint: "/api/customers",
        },
      ],
    },
    {
      heading: "REFERRED BY",
      items: [
        {
          label: "Add Referred By",
          href: "/section/sales/referred-by/new",
          apiEndpoint: "/api/referred-by",
        },
        {
          label: "List Referred By",
          href: "/section/sales/referred-by",
          apiEndpoint: "/api/referred-by",
        },
      ],
    },
  ],
  purchase: [
    {
      heading: "PURCHASE",
      items: [
        {
          label: "Add Invoice",
          href: "/section/purchase/invoices",
          apiEndpoint: "/api/purchase-invoices",
        },
        {
          label: "List Invoices",
          href: "/section/purchase/list-invoices",
          apiEndpoint: "/api/purchase-invoices",
        },
        {
          label: "Payment Out",
          href: "/section/purchase/payments",
          apiEndpoint: "/api/purchase-payments",
        },
        {
          label: "Purchase Return",
          href: "/section/purchase/returns",
          apiEndpoint: "/api/purchase-returns",
        },
        
      ],
    },
    {
      heading: "SUPPLIER",
      items: [
        {
          label: "Add Supplier",
          href: "/section/purchase/supplier-entry",
          apiEndpoint: "/api/suppliers",
        },
        {
          label: "List Supplier",
          href: "/section/purchase/supplier-list",
          apiEndpoint: "/api/suppliers",
        },
      ],
    },
  ],
  expenses: [
    {
      heading: "EXPENSES",
      items: [
        {
          label: "Add Expense",
          href: "/section/expenses/add-expense",
          apiEndpoint: "/api/expenses",
        },
        {
          label: "List Expense",
          href: "/section/expenses/categories",
          apiEndpoint: "/section/expenses/list-expenses",
        },
      ],
    },
  ],
  reports: [
    {
      heading: "REPORTS",
      items: [
        {
          label: "Collection by Employee",
          href: "/section/reports/collection-by-employee",
          apiEndpoint: "/api/reports/collection-by-employee",
        },
        {
          label: "Profit & Loss",
          href: "/section/reports/profit-loss",
          apiEndpoint: "/api/reports/profit-loss",
        },
        {
          label: "Expense Report",
          href: "/section/reports/expense",
          apiEndpoint: "/api/reports/expense",
        },
        {
          label: "Item Stock",
          href: "/section/reports/item-stock",
          apiEndpoint: "/api/reports/item-stock",
        },
        {
          label: "Item Status Report",
          href: "/section/reports/item-status-report",
          apiEndpoint: "/api/reports/item-status",
        },
        {
          label: "Item-wise Sales",
          href: "/section/reports/itemwise-sales",
          apiEndpoint: "/api/reports/itemwise-sales",
        },
        {
          label: "Referred By Report",
          href: "/section/reports/referred-by-report",
          apiEndpoint: "/api/reports/referred-by",
        },
      ],
    },
  ],
  items: [
    {
      heading: "ITEMS",
      items: [
        {
          label: "Add Items",
          href: "/section/items/add-item",
          apiEndpoint: "/api/items",
        },
        {
          label: "List Items",
          href: "/section/items/list-items",
          apiEndpoint: "/api/item-categories",
        },
      ],
    },
  ],
  master: [
    {
      heading: "Master Records",
      items: [
        {
          label: "Item Category",
          href: "/section/master/item-catagory",
          // apiEndpoint: "/api/sales-invoices",
        },
        {
          label: "Item Brand",
          href: "/section/master/item-brand",
          // apiEndpoint: "/api/sales-payments",
        },
        {
          label: "Expense Category",
          href: "/section/master/expense-category",
          // apiEndpoint: "/api/sales-returns",
        },
        {
          label: "UOM (Units of Measurement)",
          href: "/section/master/uom",
        },
      ],
    },
    {
      heading: "User",
      items: [
        {
          label: "User",
          href: "/section/master/user",
          //apiEndpoint: "/api/sales-quotations",
        },
      ],
    },
    {
      heading: "Cutter",
      items: [
        {
          label: "Staff Cutter",
          href: "/section/master/staff-cutter",
          //apiEndpoint: "/api/cutter/staff-cutter",
        },
      ],
    },
    {
      heading: "Manage Company",
      items: [
        {
          label: "Company Details",
          href: "/section/master/company-details",
          //apiEndpoint: "/api/referred-by",
        },
      ],
    },
  ],
};

export function findSidebarItemByPath(
  pathname: string,
): SidebarItem | undefined {
  for (const groups of Object.values(MODULE_SIDEBARS)) {
    for (const group of groups) {
      const found = group.items.find((item) => item.href === pathname);
      if (found) return found;
    }
  }
  return undefined;
}
