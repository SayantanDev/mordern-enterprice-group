export interface ProfitLossRow {
  key: string;
  label: string;
  amount: number;
  percentage: number;
  color: string;
}

export interface TopSaleProduct {
  id: string;
  name: string;
  sale: number;
}

export interface LowStockItem {
  id: string;
  name: string;
  stock: number;
}

export interface SaleVolumeMonth {
  monthLabel: string;
  sale: number;
  salePercent: number;
  due: number;
  duePercent: number;
}

export interface DashboardDemoData {
  profitAndLoss: {
    title: string;
    rows: ProfitLossRow[];
  };
  topSaleProducts: TopSaleProduct[];
  lowStockItems: LowStockItem[];
  saleVolumeMonths: SaleVolumeMonth[];
}

export const DEMO_USER = {
  username: "admin",
  fullName: "ADMIN",
  role: "admin",
};

/**
 * Demo dashboard dataset matching the UI layout.
 * Later, replace this with data fetched from GET /api/reports/dashboard.
 */
export const DEMO_DASHBOARD_DATA: DashboardDemoData = {
  profitAndLoss: {
    title: "Profit & Loss - This Month",
    rows: [
      { key: "sale", label: "Sale", amount: 278056, percentage: 100, color: "#6d3bd6" },
      { key: "salesReturn", label: "Sales Return", amount: 0, percentage: 0, color: "#94a3b8" },
      { key: "purchase", label: "Purchase", amount: 0, percentage: 0, color: "#94a3b8" },
      { key: "purchaseReturn", label: "Purchase Return", amount: 0, percentage: 0, color: "#94a3b8" },
      { key: "expense", label: "Expense", amount: 90, percentage: 0, color: "#6d3bd6" },
    ],
  },
  topSaleProducts: [
    { id: "1", name: "4MM PLAIN", sale: 32948 },
    { id: "2", name: "5MM PLAIN", sale: 20717 },
    { id: "3", name: "3MM PLAIN", sale: 18258 },
    { id: "4", name: "NORMAL POLISH ALL SIDE (4MM-6MM)", sale: 17122 },
    { id: "5", name: "8MM PLAIN", sale: 15675 },
  ],
  lowStockItems: [
    { id: "1", name: "OGC 1", stock: -4 },
    { id: "2", name: "SHOWER HANDLE (NB) 25MM", stock: -2 },
    { id: "3", name: "FLIM", stock: -1 },
    { id: "4", name: "GLUE", stock: -1 },
    { id: "5", name: "A2 ROLLER (GLASS ON)", stock: 0 },
  ],
  saleVolumeMonths: [
    {
      monthLabel: "November, 2026",
      sale: 312450.0,
      salePercent: 64,
      due: 175800.0,
      duePercent: 36,
    },
    {
      monthLabel: "December, 2026",
      sale: 361761.0,
      salePercent: 59,
      due: 254138.0,
      duePercent: 41,
    },
    {
      monthLabel: "January, 2027",
      sale: 198420.0,
      salePercent: 72,
      due: 77160.0,
      duePercent: 28,
    },
  ],
};
