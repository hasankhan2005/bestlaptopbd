import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  Expense,
  NavTab,
  OrderStatus,
  PRODUCT_CATEGORIES,
  Purchase,
  Sale,
  ShopSettings,
  StoreState,
  Supplier,
  SupplierPayment,
} from '../types/store';
import {
  formatBDT,
  formatDateShort,
  formatDateTime,
  getEffectiveProductPrice,
  toLocalDateKey,
  toLocalMonthKey,
} from './format';
import {
  BestBrandReportRow,
  DeadStockReportSummary,
  TopCustomerReportRow,
  computeBestSellingBrands,
  computeDeadStockReport,
  computeTopCustomers,
} from './reportAnalytics';

export type ExportOptionId =
  | 'overview'
  | 'sales'
  | 'orders'
  | 'products'
  | 'customers'
  | 'due-payments'
  | 'purchases'
  | 'expenses'
  | 'daily-closing'
  | 'best-brands'
  | 'dead-stock'
  | 'top-customers'
  | 'categories-brands'
  | 'coupons'
  | 'reviews';

export type SalesExportRange = 'all' | 'this-month' | 'prev-month' | 'custom';
export type OrdersExportFilter = 'all' | 'active' | OrderStatus;

export interface ExportFilterOptions {
  salesRange?: SalesExportRange;
  fromDate?: string;
  toDate?: string;
  orderStatus?: OrdersExportFilter;
}

export interface ExportColumn {
  header: string;
  align?: 'left' | 'right';
  widthWeight?: number;
}

export interface ExportMetric {
  label: string;
  value: string;
}

export interface ExportSheetTab {
  sheetName: string;
  title: string;
  columns: ExportColumn[];
  rows: (string | number)[][];
  totalsRow?: (string | number)[];
}

export interface ExportDataset {
  optionId: ExportOptionId;
  title: string;
  subtitle: string;
  filenameBase: string;
  orientation: 'portrait' | 'landscape';
  summaryMetrics: ExportMetric[];
  columns: ExportColumn[];
  rows: (string | number)[][];
  totalsRow?: (string | number)[];
  extraSheets?: ExportSheetTab[];
}

export interface ExportOptionMeta {
  id: ExportOptionId;
  label: string;
  description: string;
  getCount: (state: StoreState) => number;
}

export const EXPORT_OPTIONS: ExportOptionMeta[] = [
  {
    id: 'sales',
    label: 'Sales Invoices',
    description: 'Completed POS & delivered invoice history with profit and due',
    getCount: (s) => s.sales.length,
  },
  {
    id: 'orders',
    label: 'Customer Orders',
    description: 'Online orders, customer info, bKash/Nagad TrxID & status',
    getCount: (s) => (s.customerOrders ?? []).length,
  },
  {
    id: 'products',
    label: 'Products & Stock',
    description: 'Full catalog with buying/selling prices, discount & stock value',
    getCount: (s) => s.products.length,
  },
  {
    id: 'customers',
    label: 'Customers & Due',
    description: 'Customer contact list, total purchases & remaining due balance',
    getCount: (s) => s.customers.length,
  },
  {
    id: 'due-payments',
    label: 'Due Collections',
    description: 'Recorded due repayments by payment method and date',
    getCount: (s) => s.duePayments.length,
  },
  {
    id: 'purchases',
    label: 'Stock-In / Purchases',
    description: 'Supplier purchases, unit costs, quantities & total spend',
    getCount: (s) => s.purchases.length,
  },
  {
    id: 'expenses',
    label: 'Operating Expenses',
    description: 'Shop rent, salary, electricity & other business expenses',
    getCount: (s) => (s.expenses ?? []).length,
  },
  {
    id: 'daily-closing',
    label: 'Daily Closing Report',
    description: "Today's sales, cash, bKash/Nagad, expenses & net closing",
    getCount: (s) => {
      const todayKey = toLocalDateKey(new Date().toISOString());
      return (
        s.sales.filter((x) => toLocalDateKey(x.date) === todayKey).length +
        (s.expenses ?? []).filter((e) => {
          const raw = (e.date ?? '').trim();
          return /^\d{4}-\d{2}-\d{2}$/.test(raw)
            ? raw === todayKey
            : toLocalDateKey(raw) === todayKey;
        }).length
      );
    },
  },
  {
    id: 'best-brands',
    label: 'Best Selling Brands',
    description: 'Brand sales volume, revenue share & net profit ranking',
    getCount: (s) => computeBestSellingBrands(s.sales, s.brands ?? []).length,
  },
  {
    id: 'dead-stock',
    label: 'Dead Stock (60+ Days)',
    description: 'In-stock items not sold in the last 60 days and capital tied up',
    getCount: (s) => computeDeadStockReport(s.products, s.sales, s.purchases, 60).rows.length,
  },
  {
    id: 'top-customers',
    label: 'Top Customers',
    description: 'Highest spending customers by invoices, revenue & due balance',
    getCount: (s) => computeTopCustomers(s.sales, s.customers).length,
  },
  {
    id: 'categories-brands',
    label: 'Categories & Brands',
    description: 'Stock units & retail inventory breakdown by category and brand',
    getCount: (s) => PRODUCT_CATEGORIES.length + (s.brands?.length ?? 0),
  },
  {
    id: 'coupons',
    label: 'Coupons & Vouchers',
    description: 'Discount codes, validity, minimum order & active state',
    getCount: (s) => (s.coupons ?? []).length,
  },
  {
    id: 'reviews',
    label: 'Customer Reviews',
    description: 'Product ratings, review comments & approval statuses',
    getCount: (s) => (s.reviews ?? []).length,
  },
  {
    id: 'overview',
    label: 'Complete Store Report',
    description: 'All-in-one multi-sheet Excel & executive PDF summary',
    getCount: (s) => s.sales.length + s.products.length + (s.customerOrders ?? []).length,
  },
];

export function getDefaultExportOptionForTab(tab: NavTab): ExportOptionId {
  switch (tab) {
    case 'account-ledger':
      return 'overview';
    case 'pos':
    case 'reports':
      return 'sales';
    case 'orders':
      return 'orders';
    case 'products':
      return 'products';
    case 'customers':
      return 'customers';
    case 'purchases':
      return 'purchases';
    case 'expenses':
      return 'expenses';
    case 'daily-closing':
      return 'daily-closing';
    case 'categories-brands':
      return 'categories-brands';
    case 'coupons':
      return 'coupons';
    case 'reviews':
      return 'reviews';
    default:
      return 'overview';
  }
}

function getPreviousMonthKey(): string {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function buildSalesExportDataset(
  salesList: Sale[],
  title = 'Sales Invoices Report',
  subtitle = 'Completed Sales & Profit Ledger',
  filenameBase = 'best-laptop-bd-sales',
  expensesList?: Expense[]
): ExportDataset {
  const sorted = [...salesList].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const totalRevenue = sorted.reduce((s, r) => s + (Number(r.total) || 0), 0);
  const grossProfit = sorted.reduce((s, r) => s + (Number(r.profit) || 0), 0);
  const expensesTotal = (expensesList ?? []).reduce(
    (s, e) => s + (Number(e.amount) || 0),
    0
  );
  const netProfit = grossProfit - expensesTotal;
  const totalPaid = sorted.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
  const totalDue = sorted.reduce((s, r) => s + (Number(r.dueAmount) || 0), 0);
  const totalUnits = sorted.reduce(
    (s, r) => s + (r.items ?? []).reduce((is, it) => is + (Number(it.quantity) || 0), 0),
    0
  );

  const rows: (string | number)[][] = sorted.map((sale) => {
    const itemsText = (sale.items ?? [])
      .map((it) => `${it.quantity}x ${it.productName}`)
      .join(', ');
    const paymentMeta = sale.transactionId
      ? `${sale.paymentType} (${sale.transactionId})`
      : sale.paymentType;
    return [
      sale.invoiceNumber,
      formatDateShort(sale.date),
      `${sale.customerName}${sale.customerPhone ? ` (${sale.customerPhone})` : ''}`,
      itemsText || '—',
      paymentMeta,
      Math.round(sale.total),
      Math.round(sale.paidAmount),
      Math.round(sale.dueAmount),
      Math.round(sale.profit),
    ];
  });

  const summaryMetrics: ExportMetric[] = expensesList
    ? [
        { label: 'Invoices / Revenue', value: `${sorted.length} (${formatBDT(totalRevenue)})` },
        { label: 'Gross Profit', value: formatBDT(grossProfit) },
        { label: 'Expenses', value: formatBDT(expensesTotal) },
        { label: 'Net Profit', value: formatBDT(netProfit) },
      ]
    : [
        { label: 'Total Invoices', value: `${sorted.length} (${totalUnits} pcs)` },
        { label: 'Total Sales', value: formatBDT(totalRevenue) },
        { label: 'Total Profit', value: formatBDT(grossProfit) },
        { label: 'Collected / Due', value: `${formatBDT(totalPaid)} / ${formatBDT(totalDue)}` },
      ];

  return {
    optionId: 'sales',
    title,
    subtitle,
    filenameBase,
    orientation: 'landscape',
    summaryMetrics,
    columns: [
      { header: 'Invoice #', align: 'left', widthWeight: 1.4 },
      { header: 'Date', align: 'left', widthWeight: 1.1 },
      { header: 'Customer', align: 'left', widthWeight: 1.8 },
      { header: 'Items Sold', align: 'left', widthWeight: 2.6 },
      { header: 'Payment', align: 'left', widthWeight: 1.2 },
      { header: 'Total (BDT)', align: 'right', widthWeight: 1.1 },
      { header: 'Paid (BDT)', align: 'right', widthWeight: 1.1 },
      { header: 'Due (BDT)', align: 'right', widthWeight: 1.0 },
      { header: 'Profit (BDT)', align: 'right', widthWeight: 1.1 },
    ],
    rows,
    totalsRow: [
      `TOTAL (${sorted.length})`,
      '',
      '',
      `${totalUnits} items sold`,
      '',
      Math.round(totalRevenue),
      Math.round(totalPaid),
      Math.round(totalDue),
      Math.round(grossProfit),
    ],
  };
}

export function buildBestBrandsExportDataset(
  rows: BestBrandReportRow[],
  subtitle = 'Best Selling Brands Report',
  filenameBase = 'best-laptop-bd-best-brands'
): ExportDataset {
  const totalUnits = rows.reduce((s, r) => s + r.units, 0);
  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
  const totalProfit = rows.reduce((s, r) => s + r.profit, 0);
  const topBrand = rows[0]?.brand || '—';

  return {
    optionId: 'best-brands',
    title: 'Best Selling Brands Report',
    subtitle,
    filenameBase,
    orientation: 'portrait',
    summaryMetrics: [
      { label: 'Brands Ranked', value: `${rows.length}` },
      { label: 'Top Brand', value: topBrand },
      { label: 'Total Units Sold', value: `${totalUnits}` },
      { label: 'Total Revenue', value: formatBDT(totalRevenue) },
    ],
    columns: [
      { header: 'Rank', align: 'right', widthWeight: 0.6 },
      { header: 'Brand', align: 'left', widthWeight: 1.8 },
      { header: 'Invoices', align: 'right', widthWeight: 0.9 },
      { header: 'Units Sold', align: 'right', widthWeight: 1.0 },
      { header: 'Share (%)', align: 'right', widthWeight: 0.9 },
      { header: 'Revenue (BDT)', align: 'right', widthWeight: 1.3 },
      { header: 'Profit (BDT)', align: 'right', widthWeight: 1.3 },
    ],
    rows: rows.map((r, idx) => [
      idx + 1,
      r.brand,
      r.invoices,
      r.units,
      `${r.sharePct}%`,
      Math.round(r.revenue),
      Math.round(r.profit),
    ]),
    totalsRow: [
      '',
      `TOTAL (${rows.length} Brands)`,
      '',
      totalUnits,
      '100%',
      Math.round(totalRevenue),
      Math.round(totalProfit),
    ],
  };
}

export function buildDeadStockExportDataset(
  summary: DeadStockReportSummary,
  thresholdDays = 60,
  subtitle?: string,
  filenameBase = `best-laptop-bd-dead-stock-${thresholdDays}d`
): ExportDataset {
  return {
    optionId: 'dead-stock',
    title: `Dead Stock Report (Not Sold in ${thresholdDays}+ Days)`,
    subtitle:
      subtitle ||
      `Products with active stock that have not sold in ${thresholdDays} days or more`,
    filenameBase,
    orientation: 'landscape',
    summaryMetrics: [
      { label: 'Dead Stock SKUs', value: `${summary.rows.length}` },
      { label: 'Unsold Units', value: `${summary.totalUnits}` },
      { label: 'Tied Cost Value', value: formatBDT(summary.totalCostValue) },
      { label: 'Retail Stock Value', value: formatBDT(summary.totalRetailValue) },
    ],
    columns: [
      { header: 'Product Name', align: 'left', widthWeight: 2.5 },
      { header: 'Brand', align: 'left', widthWeight: 1.0 },
      { header: 'Category', align: 'left', widthWeight: 1.2 },
      { header: 'Stock Qty', align: 'right', widthWeight: 0.8 },
      { header: 'Last Sold', align: 'left', widthWeight: 1.2 },
      { header: 'Days Unsold', align: 'right', widthWeight: 0.9 },
      { header: 'Cost Value (BDT)', align: 'right', widthWeight: 1.2 },
      { header: 'Retail Value (BDT)', align: 'right', widthWeight: 1.2 },
    ],
    rows: summary.rows.map((r) => [
      r.name,
      r.brand,
      r.category,
      r.stock,
      r.neverSold ? 'Never Sold' : formatDateShort(r.lastSoldDate || ''),
      `${r.daysUnsold}d`,
      Math.round(r.costValue),
      Math.round(r.retailValue),
    ]),
    totalsRow: [
      `TOTAL (${summary.rows.length} SKUs)`,
      '',
      '',
      summary.totalUnits,
      '',
      '',
      Math.round(summary.totalCostValue),
      Math.round(summary.totalRetailValue),
    ],
  };
}

export function buildTopCustomersExportDataset(
  rows: TopCustomerReportRow[],
  subtitle = 'Top Customers by Purchase Spend',
  filenameBase = 'best-laptop-bd-top-customers'
): ExportDataset {
  const totalSpent = rows.reduce((s, r) => s + r.totalSpent, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paidAmount, 0);
  const totalDue = rows.reduce((s, r) => s + r.currentBalanceDue, 0);
  const totalInvoices = rows.reduce((s, r) => s + r.invoices, 0);

  return {
    optionId: 'top-customers',
    title: 'Top Customers Report',
    subtitle,
    filenameBase,
    orientation: 'landscape',
    summaryMetrics: [
      { label: 'Ranked Customers', value: `${rows.length}` },
      { label: 'Top Buyer', value: rows[0]?.name || '—' },
      { label: 'Total Spend', value: formatBDT(totalSpent) },
      { label: 'Current Balance Due', value: formatBDT(totalDue) },
    ],
    columns: [
      { header: 'Rank', align: 'right', widthWeight: 0.6 },
      { header: 'Customer Name', align: 'left', widthWeight: 1.8 },
      { header: 'Phone', align: 'left', widthWeight: 1.2 },
      { header: 'Invoices', align: 'right', widthWeight: 0.8 },
      { header: 'Units', align: 'right', widthWeight: 0.7 },
      { header: 'Total Spend (BDT)', align: 'right', widthWeight: 1.3 },
      { header: 'Paid (BDT)', align: 'right', widthWeight: 1.2 },
      { header: 'Current Due (BDT)', align: 'right', widthWeight: 1.2 },
      { header: 'Last Purchase', align: 'left', widthWeight: 1.1 },
    ],
    rows: rows.map((r, idx) => [
      idx + 1,
      r.name,
      r.phone,
      r.invoices,
      r.units,
      Math.round(r.totalSpent),
      Math.round(r.paidAmount),
      Math.round(r.currentBalanceDue),
      formatDateShort(r.lastPurchaseDate),
    ]),
    totalsRow: [
      '',
      `TOTAL (${rows.length})`,
      '',
      totalInvoices,
      rows.reduce((s, r) => s + r.units, 0),
      Math.round(totalSpent),
      Math.round(totalPaid),
      Math.round(totalDue),
      '',
    ],
  };
}

export function buildExportDataset(
  optionId: ExportOptionId,
  state: StoreState,
  filters: ExportFilterOptions = {}
): ExportDataset {
  const customerOrders = state.customerOrders ?? [];
  const coupons = state.coupons ?? [];
  const brands = state.brands ?? [];
  const reviews = state.reviews ?? [];

  if (optionId === 'sales') {
    const cancelledSaleIds = new Set<string>();
    for (const o of customerOrders) {
      if (o.status === 'Cancelled' && o.saleId) {
        cancelledSaleIds.add(o.saleId);
      }
    }

    const nowKey = toLocalMonthKey(new Date().toISOString());
    const prevKey = getPreviousMonthKey();
    const range = filters.salesRange ?? 'all';

    const filtered = state.sales.filter((s) => {
      if (cancelledSaleIds.has(s.id)) return false;
      const mKey = toLocalMonthKey(s.date);
      const dKey = toLocalDateKey(s.date);
      if (range === 'this-month') return mKey === nowKey;
      if (range === 'prev-month') return mKey === prevKey;
      if (range === 'custom') {
        if (filters.fromDate && dKey < filters.fromDate) return false;
        if (filters.toDate && dKey > filters.toDate) return false;
      }
      return true;
    });

    const rangeLabel =
      range === 'this-month'
        ? `Current Month (${nowKey})`
        : range === 'prev-month'
        ? `Previous Month (${prevKey})`
        : range === 'custom'
        ? `${filters.fromDate || 'Start'} to ${filters.toDate || 'Today'}`
        : 'All Completed Invoices';

    return buildSalesExportDataset(
      filtered,
      'Sales Invoices Report',
      rangeLabel,
      `best-laptop-bd-sales-${range}`
    );
  }

  if (optionId === 'orders') {
    const statusFilter = filters.orderStatus ?? 'all';
    const filtered = [...customerOrders]
      .filter((o) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'active') {
          return (
            o.status === 'Pending' ||
            o.status === 'Processing' ||
            o.status === 'Out for Delivery'
          );
        }
        return o.status === statusFilter;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const activeCount = filtered.filter(
      (o) =>
        o.status === 'Pending' ||
        o.status === 'Processing' ||
        o.status === 'Out for Delivery'
    ).length;
    const deliveredCount = filtered.filter((o) => o.status === 'Delivered').length;
    const totalOrderValue = filtered
      .filter((o) => o.status !== 'Cancelled')
      .reduce((s, o) => s + (Number(o.total) || 0), 0);

    return {
      optionId: 'orders',
      title: 'Customer Orders Report',
      subtitle:
        statusFilter === 'all'
          ? 'All Online & Storefront Orders'
          : statusFilter === 'active'
          ? 'Active Orders (Pending / Processing / Out for Delivery)'
          : `Status: ${statusFilter}`,
      filenameBase: `best-laptop-bd-orders-${statusFilter.toLowerCase().replace(/\s+/g, '-')}`,
      orientation: 'landscape',
      summaryMetrics: [
        { label: 'Total Orders', value: `${filtered.length}` },
        { label: 'Active Queue', value: `${activeCount}` },
        { label: 'Delivered', value: `${deliveredCount}` },
        { label: 'Order Value (Excl. Cancelled)', value: formatBDT(totalOrderValue) },
      ],
      columns: [
        { header: 'Order #', align: 'left', widthWeight: 1.2 },
        { header: 'Date', align: 'left', widthWeight: 1.1 },
        { header: 'Customer & Phone', align: 'left', widthWeight: 1.7 },
        { header: 'Address', align: 'left', widthWeight: 1.7 },
        { header: 'Items Ordered', align: 'left', widthWeight: 2.3 },
        { header: 'Payment / TrxID', align: 'left', widthWeight: 1.4 },
        { header: 'Status', align: 'left', widthWeight: 1.1 },
        { header: 'Total (BDT)', align: 'right', widthWeight: 1.1 },
      ],
      rows: filtered.map((o) => [
        `#${o.orderNumber}`,
        formatDateShort(o.date),
        `${o.customerName} (${o.customerPhone})`,
        o.address || 'Shop Pickup / N/A',
        (o.items ?? []).map((it) => `${it.quantity}x ${it.productName}`).join(', ') || '—',
        o.transactionId
          ? `${o.paymentMethod || 'Cash'} · ${o.transactionId}`
          : o.paymentMethod || 'Cash',
        o.status,
        Math.round(o.total),
      ]),
      totalsRow: [
        `TOTAL (${filtered.length})`,
        '',
        '',
        '',
        '',
        '',
        `${deliveredCount} Delivered`,
        Math.round(totalOrderValue),
      ],
    };
  }

  if (optionId === 'products') {
    const sorted = [...state.products].sort((a, b) => a.name.localeCompare(b.name));
    const totalUnits = sorted.reduce((s, p) => s + (Number(p.stock) || 0), 0);
    const totalCostValue = sorted.reduce(
      (s, p) => s + (Number(p.buyingPrice) || 0) * (Number(p.stock) || 0),
      0
    );
    const totalRetailValue = sorted.reduce(
      (s, p) => s + getEffectiveProductPrice(p) * (Number(p.stock) || 0),
      0
    );
    const lowStockLimit = Math.max(1, state.settings.lowStockLimit || 3);
    const lowStockCount = sorted.filter((p) => p.stock < lowStockLimit).length;

    return {
      optionId: 'products',
      title: 'Products & Stock Inventory',
      subtitle: `${sorted.length} Products · Low Stock Threshold < ${lowStockLimit}`,
      filenameBase: 'best-laptop-bd-products-stock',
      orientation: 'landscape',
      summaryMetrics: [
        { label: 'Total SKUs / Units', value: `${sorted.length} / ${totalUnits} pcs` },
        { label: 'Stock Cost Value', value: formatBDT(totalCostValue) },
        { label: 'Stock Retail Value', value: formatBDT(totalRetailValue) },
        { label: 'Low / Out of Stock', value: `${lowStockCount}` },
      ],
      columns: [
        { header: 'Product Name', align: 'left', widthWeight: 2.3 },
        { header: 'Brand / Cat', align: 'left', widthWeight: 1.5 },
        { header: 'Condition', align: 'left', widthWeight: 1.0 },
        { header: 'Specs (CPU / RAM / SSD)', align: 'left', widthWeight: 2.0 },
        { header: 'Buy (BDT)', align: 'right', widthWeight: 1.0 },
        { header: 'Sell (BDT)', align: 'right', widthWeight: 1.0 },
        { header: 'Disc.', align: 'right', widthWeight: 0.8 },
        { header: 'Stock', align: 'right', widthWeight: 0.7 },
        { header: 'Stock Value', align: 'right', widthWeight: 1.1 },
        { header: 'Status', align: 'left', widthWeight: 0.9 },
      ],
      rows: sorted.map((p) => {
        const specs = [p.processor, p.ram, p.ssd].filter(Boolean).join(' / ') || '—';
        const effective = getEffectiveProductPrice(p);
        const stockVal = effective * (Number(p.stock) || 0);
        return [
          p.name,
          `${p.brand} · ${p.category}`,
          p.condition || 'Brand New',
          specs,
          Math.round(p.buyingPrice),
          Math.round(p.sellingPrice),
          Math.round(p.discount || 0),
          p.stock,
          Math.round(stockVal),
          p.isActive === false ? 'Hidden' : 'Active',
        ];
      }),
      totalsRow: [
        `TOTAL (${sorted.length} products)`,
        '',
        '',
        '',
        '',
        '',
        '',
        totalUnits,
        Math.round(totalRetailValue),
        '',
      ],
    };
  }

  if (optionId === 'customers') {
    const sorted = [...state.customers].sort((a, b) => b.totalDue - a.totalDue);
    const totalPurchases = sorted.reduce((s, c) => s + (Number(c.totalPurchases) || 0), 0);
    const totalDue = sorted.reduce((s, c) => s + (Number(c.totalDue) || 0), 0);
    const dueCustomersCount = sorted.filter((c) => c.totalDue > 0).length;

    return {
      optionId: 'customers',
      title: 'Customers & Due Ledger',
      subtitle: 'Registered Customers, Purchase Totals & Outstanding Due',
      filenameBase: 'best-laptop-bd-customers-due',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Total Customers', value: `${sorted.length}` },
        { label: 'With Due Balance', value: `${dueCustomersCount}` },
        { label: 'Lifetime Purchases', value: formatBDT(totalPurchases) },
        { label: 'Total Outstanding Due', value: formatBDT(totalDue) },
      ],
      columns: [
        { header: 'Customer Name', align: 'left', widthWeight: 1.8 },
        { header: 'Phone', align: 'left', widthWeight: 1.3 },
        { header: 'Address', align: 'left', widthWeight: 2.0 },
        { header: 'Purchases (BDT)', align: 'right', widthWeight: 1.3 },
        { header: 'Due Balance (BDT)', align: 'right', widthWeight: 1.3 },
      ],
      rows: sorted.map((c) => [
        c.name,
        c.phone || '—',
        c.address || '—',
        Math.round(c.totalPurchases),
        Math.round(c.totalDue),
      ]),
      totalsRow: [
        `TOTAL (${sorted.length})`,
        '',
        '',
        Math.round(totalPurchases),
        Math.round(totalDue),
      ],
    };
  }

  if (optionId === 'due-payments') {
    const customerMap = new Map(state.customers.map((c) => [c.id, c]));
    const sorted = [...state.duePayments].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    const totalCollected = sorted.reduce((s, p) => s + (Number(p.amount) || 0), 0);

    return {
      optionId: 'due-payments',
      title: 'Due Collection Ledger',
      subtitle: 'All Recorded Customer Due Repayments',
      filenameBase: 'best-laptop-bd-due-collections',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Total Entries', value: `${sorted.length}` },
        { label: 'Total Due Collected', value: formatBDT(totalCollected) },
      ],
      columns: [
        { header: 'Date & Time', align: 'left', widthWeight: 1.5 },
        { header: 'Customer Name', align: 'left', widthWeight: 1.7 },
        { header: 'Phone', align: 'left', widthWeight: 1.2 },
        { header: 'Method', align: 'left', widthWeight: 1.0 },
        { header: 'Note', align: 'left', widthWeight: 1.8 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.2 },
      ],
      rows: sorted.map((p) => {
        const cust = customerMap.get(p.customerId);
        return [
          formatDateTime(p.date),
          cust?.name || 'Unknown Customer',
          cust?.phone || '—',
          p.paymentMethod,
          p.note || '—',
          Math.round(p.amount),
        ];
      }),
      totalsRow: [
        `TOTAL (${sorted.length})`,
        '',
        '',
        '',
        '',
        Math.round(totalCollected),
      ],
    };
  }

  if (optionId === 'purchases') {
    const sorted = [...state.purchases].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    const totalUnits = sorted.reduce((s, p) => s + (Number(p.quantity) || 0), 0);
    const totalCost = sorted.reduce((s, p) => s + (Number(p.totalCost) || 0), 0);
    const totalPaid = sorted.reduce(
      (s, p) => s + (p.paidAmount !== undefined ? Number(p.paidAmount) || 0 : Number(p.totalCost) || 0),
      0
    );
    const totalDue = sorted.reduce((s, p) => s + (Number(p.dueAmount) || 0), 0);

    return {
      optionId: 'purchases',
      title: 'Stock-In & Purchases Report',
      subtitle: 'Supplier Stock Acquisitions, Paid/Due & Unit Cost History',
      filenameBase: 'best-laptop-bd-purchases',
      orientation: 'landscape',
      summaryMetrics: [
        { label: 'Purchase Entries', value: `${sorted.length}` },
        { label: 'Total Units Added', value: `${totalUnits} pcs` },
        { label: 'Total Purchase Cost', value: formatBDT(totalCost) },
        { label: 'Total Paid', value: formatBDT(totalPaid) },
        { label: 'Total Due', value: formatBDT(totalDue) },
      ],
      columns: [
        { header: 'Date', align: 'left', widthWeight: 1.1 },
        { header: 'Product(s)', align: 'left', widthWeight: 2.3 },
        { header: 'Supplier', align: 'left', widthWeight: 1.5 },
        { header: 'Qty', align: 'right', widthWeight: 0.6 },
        { header: 'Total (BDT)', align: 'right', widthWeight: 1.1 },
        { header: 'Paid (BDT)', align: 'right', widthWeight: 1.1 },
        { header: 'Due (BDT)', align: 'right', widthWeight: 1.0 },
        { header: 'Method', align: 'left', widthWeight: 0.8 },
        { header: 'Notes', align: 'left', widthWeight: 1.3 },
      ],
      rows: sorted.map((p) => {
        const productsText =
          p.items && p.items.length > 0
            ? p.items
                .map((it) => `${it.productName} (${it.quantity} x ${formatBDT(it.unitCost)})`)
                .join('; ')
            : `${p.productName} (${p.quantity} x ${formatBDT(p.unitCost)})`;
        const paid = p.paidAmount !== undefined ? p.paidAmount : p.totalCost;
        const due = p.dueAmount ?? Math.max(0, p.totalCost - paid);
        return [
          formatDateShort(p.date),
          productsText,
          p.supplierPhone ? `${p.supplierName} (${p.supplierPhone})` : p.supplierName,
          p.quantity,
          Math.round(p.totalCost),
          Math.round(paid),
          Math.round(due),
          p.paymentMethod || 'Cash',
          p.notes || '—',
        ];
      }),
      totalsRow: [
        `TOTAL (${sorted.length})`,
        '',
        '',
        totalUnits,
        Math.round(totalCost),
        Math.round(totalPaid),
        Math.round(totalDue),
        '',
        '',
      ],
    };
  }

  if (optionId === 'categories-brands') {
    const rows: (string | number)[][] = [];
    let totalSkus = 0;
    let totalStockUnits = 0;
    let totalInventoryVal = 0;

    for (const cat of PRODUCT_CATEGORIES) {
      const catProducts = state.products.filter((p) => p.category === cat);
      const units = catProducts.reduce((s, p) => s + (Number(p.stock) || 0), 0);
      const val = catProducts.reduce(
        (s, p) => s + getEffectiveProductPrice(p) * (Number(p.stock) || 0),
        0
      );
      totalSkus += catProducts.length;
      totalStockUnits += units;
      totalInventoryVal += val;
      rows.push([
        'Category',
        cat,
        'Store Category',
        catProducts.length,
        units,
        Math.round(val),
        'Active',
      ]);
    }

    for (const b of brands) {
      const bProducts = state.products.filter(
        (p) => p.brand.trim().toLowerCase() === b.name.trim().toLowerCase()
      );
      const units = bProducts.reduce((s, p) => s + (Number(p.stock) || 0), 0);
      const val = bProducts.reduce(
        (s, p) => s + getEffectiveProductPrice(p) * (Number(p.stock) || 0),
        0
      );
      rows.push([
        'Brand',
        b.name,
        b.origin || '—',
        bProducts.length,
        units,
        Math.round(val),
        b.active ? 'Active' : 'Inactive',
      ]);
    }

    return {
      optionId: 'categories-brands',
      title: 'Categories & Brands Summary',
      subtitle: `${PRODUCT_CATEGORIES.length} Categories & ${brands.length} Brands`,
      filenameBase: 'best-laptop-bd-categories-brands',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Categories', value: `${PRODUCT_CATEGORIES.length}` },
        { label: 'Configured Brands', value: `${brands.length}` },
        { label: 'Catalog SKUs', value: `${totalSkus}` },
        { label: 'Total Stock Units', value: `${totalStockUnits} pcs` },
      ],
      columns: [
        { header: 'Type', align: 'left', widthWeight: 1.0 },
        { header: 'Name', align: 'left', widthWeight: 2.0 },
        { header: 'Origin / Group', align: 'left', widthWeight: 1.4 },
        { header: 'Products', align: 'right', widthWeight: 0.9 },
        { header: 'Stock Units', align: 'right', widthWeight: 1.0 },
        { header: 'Retail Value (BDT)', align: 'right', widthWeight: 1.4 },
        { header: 'Status', align: 'left', widthWeight: 0.9 },
      ],
      rows,
      totalsRow: [
        'CATEGORIES SUM',
        '',
        '',
        totalSkus,
        totalStockUnits,
        Math.round(totalInventoryVal),
        '',
      ],
    };
  }

  if (optionId === 'coupons') {
    const activeCount = coupons.filter((c) => c.active).length;
    return {
      optionId: 'coupons',
      title: 'Coupons & Vouchers',
      subtitle: 'Configured Storefront Promo Codes',
      filenameBase: 'best-laptop-bd-coupons',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Total Coupons', value: `${coupons.length}` },
        { label: 'Active Coupons', value: `${activeCount}` },
      ],
      columns: [
        { header: 'Coupon Code', align: 'left', widthWeight: 1.4 },
        { header: 'Discount Type', align: 'left', widthWeight: 1.1 },
        { header: 'Value', align: 'right', widthWeight: 1.0 },
        { header: 'Min Order (BDT)', align: 'right', widthWeight: 1.2 },
        { header: 'Expires At', align: 'left', widthWeight: 1.2 },
        { header: 'Status', align: 'left', widthWeight: 0.9 },
        { header: 'Description', align: 'left', widthWeight: 2.0 },
      ],
      rows: coupons.map((c) => [
        c.code,
        c.discountType === 'percent' ? 'Percentage (%)' : 'Fixed (BDT)',
        c.discountType === 'percent' ? `${c.discountValue}%` : Math.round(c.discountValue),
        c.minOrderAmount ? Math.round(c.minOrderAmount) : 0,
        c.expiresAt ? formatDateShort(c.expiresAt) : 'No Expiry',
        c.active ? 'Active' : 'Disabled',
        c.description || '—',
      ]),
    };
  }

  if (optionId === 'reviews') {
    const sorted = [...reviews].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const approvedCount = sorted.filter((r) => r.status === 'approved').length;
    const pendingCount = sorted.filter((r) => r.status === 'pending').length;

    return {
      optionId: 'reviews',
      title: 'Customer Reviews Report',
      subtitle: 'Submitted Product Ratings & Moderation Status',
      filenameBase: 'best-laptop-bd-reviews',
      orientation: 'landscape',
      summaryMetrics: [
        { label: 'Total Reviews', value: `${sorted.length}` },
        { label: 'Approved', value: `${approvedCount}` },
        { label: 'Pending Approval', value: `${pendingCount}` },
      ],
      columns: [
        { header: 'Date', align: 'left', widthWeight: 1.1 },
        { header: 'Product Name', align: 'left', widthWeight: 2.0 },
        { header: 'Reviewer', align: 'left', widthWeight: 1.3 },
        { header: 'Rating', align: 'right', widthWeight: 0.8 },
        { header: 'Comment', align: 'left', widthWeight: 3.0 },
        { header: 'Status', align: 'left', widthWeight: 1.0 },
      ],
      rows: sorted.map((r) => [
        formatDateShort(r.date || r.createdAt),
        r.productName,
        r.author,
        `${r.rating} / 5`,
        r.comment,
        r.status.toUpperCase(),
      ]),
    };
  }

  if (optionId === 'expenses') {
    const expenses = [...(state.expenses ?? [])].sort((a, b) =>
      (b.date ?? '').localeCompare(a.date ?? '')
    );
    const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const rentTotal = expenses
      .filter((e) => e.category === 'Shop Rent')
      .reduce((s, e) => s + e.amount, 0);
    const salaryTotal = expenses
      .filter((e) => e.category === 'Salary')
      .reduce((s, e) => s + e.amount, 0);
    const utilOtherTotal = totalExpenses - rentTotal - salaryTotal;

    return {
      optionId: 'expenses',
      title: 'Operating Expenses Report',
      subtitle: 'Shop Rent, Salary, Electricity & Daily Costs',
      filenameBase: 'best-laptop-bd-expenses',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Total Expenses', value: formatBDT(totalExpenses) },
        { label: 'Shop Rent', value: formatBDT(rentTotal) },
        { label: 'Salary', value: formatBDT(salaryTotal) },
        { label: 'Electricity & Other', value: formatBDT(utilOtherTotal) },
      ],
      columns: [
        { header: 'Date', align: 'left', widthWeight: 1.2 },
        { header: 'Category', align: 'left', widthWeight: 1.3 },
        { header: 'Method', align: 'left', widthWeight: 1.0 },
        { header: 'Note', align: 'left', widthWeight: 2.5 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.3 },
      ],
      rows: expenses.map((e) => [
        formatDateShort(e.date),
        e.category,
        e.paymentMethod || 'Cash',
        e.note || '—',
        Math.round(e.amount),
      ]),
      totalsRow: [
        `TOTAL (${expenses.length})`,
        '',
        '',
        '',
        Math.round(totalExpenses),
      ],
    };
  }

  if (optionId === 'daily-closing') {
    const todayKey = toLocalDateKey(new Date().toISOString());
    const dateMatch = (raw?: string) => {
      const clean = (raw ?? '').trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(clean)
        ? clean === todayKey
        : toLocalDateKey(clean) === todayKey;
    };

    const daySales = state.sales.filter((s) => dateMatch(s.date));
    const dayDuePayments = state.duePayments.filter((d) => dateMatch(d.date));
    const dayExpenses = (state.expenses ?? []).filter((e) => dateMatch(e.date));

    const todaysSales = daySales.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const cashReceived =
      daySales
        .filter((s) => s.paymentType === 'Cash')
        .reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      dayDuePayments
        .filter((d) => d.paymentMethod === 'Cash')
        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const bkashReceived =
      daySales
        .filter((s) => s.paymentType === 'bKash')
        .reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      dayDuePayments
        .filter((d) => d.paymentMethod === 'bKash')
        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const nagadReceived =
      daySales
        .filter((s) => s.paymentType === 'Nagad')
        .reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      dayDuePayments
        .filter((d) => d.paymentMethod === 'Nagad')
        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const otherDigitalReceived =
      daySales
        .filter((s) => s.paymentType === 'Rocket' || s.paymentType === 'Card')
        .reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      dayDuePayments
        .filter((d) => d.paymentMethod === 'Rocket' || d.paymentMethod === 'Card')
        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const digitalReceived = bkashReceived + nagadReceived + otherDigitalReceived;
    const totalExpenses = dayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netAmount = cashReceived + digitalReceived - totalExpenses;

    return {
      optionId: 'daily-closing',
      title: `Daily Closing Report — ${formatDateShort(todayKey)}`,
      subtitle: `${daySales.length} Invoices · ${dayDuePayments.length} Due Collections · ${dayExpenses.length} Expenses`,
      filenameBase: `best-laptop-bd-daily-closing-${todayKey}`,
      orientation: 'portrait',
      summaryMetrics: [
        { label: "Today's Sales", value: formatBDT(todaysSales) },
        { label: 'Cash Received', value: formatBDT(cashReceived) },
        { label: 'Digital Received', value: formatBDT(digitalReceived) },
        { label: 'Expenses', value: formatBDT(totalExpenses) },
        { label: 'Net Amount', value: formatBDT(netAmount) },
      ],
      columns: [
        { header: 'Type', align: 'left', widthWeight: 1.2 },
        { header: 'Particulars', align: 'left', widthWeight: 2.0 },
        { header: 'Details', align: 'left', widthWeight: 2.2 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.2 },
      ],
      rows: [
        ['Sales', "Today's Sales", `${daySales.length} invoices`, Math.round(todaysSales)],
        ['Collection', 'Cash Received', 'Sales + Due Collections', Math.round(cashReceived)],
        ['Collection', 'bKash Received', 'Sales + Due Collections', Math.round(bkashReceived)],
        ['Collection', 'Nagad Received', 'Sales + Due Collections', Math.round(nagadReceived)],
        ...(otherDigitalReceived > 0
          ? [['Collection', 'Rocket / Card Received', 'Sales + Due Collections', Math.round(otherDigitalReceived)] as (string | number)[]]
          : []),
        ['Outflow', 'Expenses', `${dayExpenses.length} expense entries`, Math.round(totalExpenses)],
        ['Closing', 'Net Amount', 'Cash + Digital - Expenses', Math.round(netAmount)],
      ],
      totalsRow: ['NET CLOSING', todayKey, '', Math.round(netAmount)],
    };
  }

  if (optionId === 'best-brands') {
    const brandRows = computeBestSellingBrands(state.sales, brands);
    return buildBestBrandsExportDataset(brandRows);
  }

  if (optionId === 'dead-stock') {
    const deadSummary = computeDeadStockReport(state.products, state.sales, state.purchases, 60);
    return buildDeadStockExportDataset(deadSummary, 60);
  }

  if (optionId === 'top-customers') {
    const topRows = computeTopCustomers(state.sales, state.customers);
    return buildTopCustomersExportDataset(topRows);
  }

  // 'overview' — Complete Store Report (Executive summary + multi-sheet workbook)
  const salesDs = buildExportDataset('sales', state, { salesRange: 'all' });
  const ordersDs = buildExportDataset('orders', state, { orderStatus: 'all' });
  const productsDs = buildExportDataset('products', state);
  const customersDs = buildExportDataset('customers', state);
  const purchasesDs = buildExportDataset('purchases', state);
  const expensesDs = buildExportDataset('expenses', state);

  const totalSales = state.sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const grossProfit = state.sales.reduce((s, x) => s + (Number(x.profit) || 0), 0);
  const totalExpenses = (state.expenses ?? []).reduce(
    (s, e) => s + (Number(e.amount) || 0),
    0
  );
  const netProfit = grossProfit - totalExpenses;
  const salesPaid = state.sales.reduce((s, x) => s + (Number(x.paidAmount) || 0), 0);
  const dueCollected = state.duePayments.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const totalReceived = salesPaid + dueCollected;
  const totalDue = state.customers.reduce((s, x) => s + (Number(x.totalDue) || 0), 0);
  const totalPurchaseCost = state.purchases.reduce((s, x) => s + (Number(x.totalCost) || 0), 0);
  const stockCostVal = state.products.reduce(
    (s, p) => s + (Number(p.buyingPrice) || 0) * (Number(p.stock) || 0),
    0
  );
  const stockRetailVal = state.products.reduce(
    (s, p) => s + getEffectiveProductPrice(p) * (Number(p.stock) || 0),
    0
  );
  const totalUnits = state.products.reduce((s, p) => s + (Number(p.stock) || 0), 0);

  const overviewRows: (string | number)[][] = [
    ['Sales & Invoices', 'Total Completed Invoices', state.sales.length, 'invoices'],
    ['Sales & Invoices', 'Gross Sales Revenue', Math.round(totalSales), formatBDT(totalSales)],
    ['Sales & Invoices', 'Gross Sales Profit', Math.round(grossProfit), formatBDT(grossProfit)],
    ['Expenses & Costs', 'Total Operating Expenses', Math.round(totalExpenses), formatBDT(totalExpenses)],
    ['Sales & Invoices', 'Net Profit (After Expenses)', Math.round(netProfit), formatBDT(netProfit)],
    ['Cash & Due', 'Total Received (Sales + Due Paid)', Math.round(totalReceived), formatBDT(totalReceived)],
    ['Cash & Due', 'Total Outstanding Customer Due', Math.round(totalDue), formatBDT(totalDue)],
    ['Online Orders', 'Total Online Orders', customerOrders.length, `${customerOrders.filter((o) => o.status === 'Delivered').length} Delivered`],
    ['Inventory', 'Total Products / Stock Units', `${state.products.length} SKUs`, `${totalUnits} units`],
    ['Inventory', 'Inventory Cost Value', Math.round(stockCostVal), formatBDT(stockCostVal)],
    ['Inventory', 'Inventory Retail Value', Math.round(stockRetailVal), formatBDT(stockRetailVal)],
    ['Purchases', 'Total Stock-In Spend', Math.round(totalPurchaseCost), formatBDT(totalPurchaseCost)],
    ['Storefront', 'Customers / Brands / Coupons / Reviews', state.customers.length, `${brands.length} Brands · ${coupons.length} Coupons · ${reviews.length} Reviews`],
  ];

  return {
    optionId: 'overview',
    title: 'Complete Business Summary',
    subtitle: 'Full Store Financial, Inventory, Order & Ledger Snapshot',
    filenameBase: 'best-laptop-bd-complete-report',
    orientation: 'portrait',
    summaryMetrics: [
      { label: 'Total Sales', value: formatBDT(totalSales) },
      { label: 'Expenses', value: formatBDT(totalExpenses) },
      { label: 'Net Profit', value: formatBDT(netProfit) },
      { label: 'Due Balance', value: formatBDT(totalDue) },
    ],
    columns: [
      { header: 'Section', align: 'left', widthWeight: 1.5 },
      { header: 'Metric / Account Line', align: 'left', widthWeight: 2.2 },
      { header: 'Value / Count', align: 'right', widthWeight: 1.2 },
      { header: 'Notes / Formatted', align: 'right', widthWeight: 1.5 },
    ],
    rows: overviewRows,
    extraSheets: [
      {
        sheetName: 'Sales Invoices',
        title: salesDs.title,
        columns: salesDs.columns,
        rows: salesDs.rows,
        totalsRow: salesDs.totalsRow,
      },
      {
        sheetName: 'Operating Expenses',
        title: expensesDs.title,
        columns: expensesDs.columns,
        rows: expensesDs.rows,
        totalsRow: expensesDs.totalsRow,
      },
      {
        sheetName: 'Customer Orders',
        title: ordersDs.title,
        columns: ordersDs.columns,
        rows: ordersDs.rows,
        totalsRow: ordersDs.totalsRow,
      },
      {
        sheetName: 'Products & Stock',
        title: productsDs.title,
        columns: productsDs.columns,
        rows: productsDs.rows,
        totalsRow: productsDs.totalsRow,
      },
      {
        sheetName: 'Customers & Due',
        title: customersDs.title,
        columns: customersDs.columns,
        rows: customersDs.rows,
        totalsRow: customersDs.totalsRow,
      },
      {
        sheetName: 'Purchases',
        title: purchasesDs.title,
        columns: purchasesDs.columns,
        rows: purchasesDs.rows,
        totalsRow: purchasesDs.totalsRow,
      },
    ],
  };
}

function buildWorksheetFromTable(
  shopName: string,
  title: string,
  subtitle: string,
  summaryMetrics: ExportMetric[],
  columns: ExportColumn[],
  rows: (string | number)[][],
  totalsRow?: (string | number)[]
): XLSX.WorkSheet {
  const aoa: (string | number)[][] = [
    [shopName, title],
    ['Generated At', formatDateTime(new Date().toISOString()), subtitle],
  ];

  if (summaryMetrics.length > 0) {
    aoa.push(summaryMetrics.map((m) => `${m.label}: ${m.value}`));
  }

  aoa.push([]);
  aoa.push(columns.map((c) => c.header));

  if (rows.length === 0) {
    aoa.push(['No records found for this selection.']);
  } else {
    for (const r of rows) {
      aoa.push(r);
    }
  }

  if (totalsRow && rows.length > 0) {
    aoa.push(totalsRow);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((col, idx) => {
    let maxLen = col.header.length + 2;
    for (const row of rows) {
      const cell = row[idx];
      const len = cell !== undefined && cell !== null ? String(cell).length : 0;
      if (len > maxLen) maxLen = len;
    }
    if (totalsRow && totalsRow[idx] !== undefined) {
      const tLen = String(totalsRow[idx]).length;
      if (tLen > maxLen) maxLen = tLen;
    }
    return { wch: Math.min(44, Math.max(12, maxLen + 3)) };
  });

  return ws;
}

export function createExcelWorkbook(
  dataset: ExportDataset,
  settings: ShopSettings
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const primarySheetName =
    dataset.optionId === 'overview' ? 'Summary' : dataset.title.split('·')[0].trim().slice(0, 28) || 'Report';

  const mainWs = buildWorksheetFromTable(
    settings.shopName || 'Best Laptop BD',
    dataset.title,
    dataset.subtitle,
    dataset.summaryMetrics,
    dataset.columns,
    dataset.rows,
    dataset.totalsRow
  );

  XLSX.utils.book_append_sheet(wb, mainWs, primarySheetName);

  if (dataset.extraSheets) {
    for (const extra of dataset.extraSheets) {
      const safeName = extra.sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet';
      const extraWs = buildWorksheetFromTable(
        settings.shopName || 'Best Laptop BD',
        extra.title,
        dataset.subtitle,
        [],
        extra.columns,
        extra.rows,
        extra.totalsRow
      );
      XLSX.utils.book_append_sheet(wb, extraWs, safeName);
    }
  }

  return wb;
}

export function exportDatasetToExcel(
  dataset: ExportDataset,
  settings: ShopSettings
): string {
  const wb = createExcelWorkbook(dataset, settings);
  const dateStamp = toLocalDateKey(new Date().toISOString());
  const fileName = `${dataset.filenameBase}-${dateStamp}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text ?? '').toString().replace(/\s+/g, ' ').trim() || '—';
  if (maxWidth <= 20) return [clean];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = '';
      }
      // Handle single long token (e.g., invoice/phone/URL)
      if (ctx.measureText(word).width > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['—'];
}

function formatCellForPdf(value: string | number, column: ExportColumn): string {
  if (typeof value === 'number') {
    const h = column.header.toLowerCase();
    if (h.includes('bdt') || h.includes('value') || h.includes('cost') || h.includes('disc')) {
      return formatBDT(value);
    }
    return value.toLocaleString('en-IN');
  }
  return String(value ?? '—');
}

export async function exportDatasetToPdf(
  dataset: ExportDataset,
  settings: ShopSettings
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness error
    }
  }

  const isLandscape = dataset.orientation === 'landscape';
  const pageWidthPx = isLandscape ? 1754 : 1240;
  const pageHeightPx = isLandscape ? 1240 : 1754;
  const marginX = 56;
  const marginBottom = 64;
  const contentW = pageWidthPx - marginX * 2;
  const uiFont = '"Plus Jakarta Sans", "Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';
  const numFont = '"Plus Jakarta Sans", "Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';

  // Compute proportional column pixel widths
  const totalWeight = dataset.columns.reduce(
    (s, c) => s + (c.widthWeight ?? 1),
    0
  );
  const colWidths = dataset.columns.map(
    (c) => ((c.widthWeight ?? 1) / totalWeight) * contentW
  );

  // Use a scratch measurement context
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = pageWidthPx;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d')!;
  const cellPadX = 10;
  const cellPadY = 9;
  const lineHeight = 20;
  const fontSize = 14;

  const prepareWrappedRows = (
    rawRows: (string | number)[][],
    isBold = false
  ): { linesPerCol: string[][]; rowHeight: number; raw: (string | number)[] }[] => {
    return rawRows.map((row) => {
      let maxLines = 1;
      const linesPerCol = dataset.columns.map((col, ci) => {
        mCtx.font = `${isBold ? 700 : 500} ${fontSize}px ${
          col.align === 'right' ? numFont : uiFont
        }`;
        const formatted = formatCellForPdf(row[ci] ?? '', col);
        const lines = wrapTextToLines(
          mCtx,
          formatted,
          Math.max(24, colWidths[ci] - cellPadX * 2)
        );
        if (lines.length > maxLines) maxLines = lines.length;
        return lines;
      });
      return {
        linesPerCol,
        rowHeight: maxLines * lineHeight + cellPadY * 2,
        raw: row,
      };
    });
  };

  const headerLinesPerCol = dataset.columns.map((col, ci) => {
    mCtx.font = `700 13px ${uiFont}`;
    return wrapTextToLines(
      mCtx,
      col.header,
      Math.max(24, colWidths[ci] - cellPadX * 2)
    );
  });
  const tableHeaderHeight =
    Math.max(1, ...headerLinesPerCol.map((l) => l.length)) * 18 + 18;

  const preparedRows = prepareWrappedRows(dataset.rows, false);
  const preparedTotals =
    dataset.totalsRow && dataset.rows.length > 0
      ? prepareWrappedRows([dataset.totalsRow], true)[0]
      : null;

  const pages: HTMLCanvasElement[] = [];

  const createPageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidthPx;
    canvas.height = pageHeightPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);
    return { canvas, ctx };
  };

  const drawTopHeader = (
    ctx: CanvasRenderingContext2D,
    isFirstPage: boolean
  ): number => {
    // Dark Navy Header Banner
    const bannerH = isFirstPage ? 104 : 64;
    ctx.fillStyle = '#081621';
    ctx.fillRect(0, 0, pageWidthPx, bannerH);

    // Orange top stripe
    ctx.fillStyle = '#EF4A23';
    ctx.fillRect(0, 0, pageWidthPx, 5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isFirstPage ? 26 : 18}px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(settings.shopName || 'Best Laptop BD', marginX, isFirstPage ? 22 : 18);

    if (isFirstPage) {
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 13px ${uiFont}`;
      const contactLine = [settings.address, settings.phone]
        .filter(Boolean)
        .join('  ·  ');
      if (contactLine) {
        ctx.fillText(contactLine, marginX, 56);
      }
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#EF4A23';
    ctx.font = `700 13px ${uiFont}`;
    ctx.fillText('OFFICIAL DATA EXPORT', pageWidthPx - marginX, isFirstPage ? 24 : 16);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `500 12px ${numFont}`;
    ctx.fillText(
      `Generated: ${formatDateTime(new Date().toISOString())}`,
      pageWidthPx - marginX,
      isFirstPage ? 48 : 36
    );

    let cursorY = bannerH + (isFirstPage ? 24 : 18);

    // Report Title & Subtitle
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${isFirstPage ? 22 : 16}px ${uiFont}`;
    ctx.fillText(dataset.title, marginX, cursorY);
    cursorY += isFirstPage ? 30 : 22;

    if (isFirstPage) {
      ctx.fillStyle = '#475569';
      ctx.font = `500 14px ${uiFont}`;
      ctx.fillText(dataset.subtitle, marginX, cursorY);
      cursorY += 28;

      // Summary KPI Strip
      if (dataset.summaryMetrics.length > 0) {
        const count = dataset.summaryMetrics.length;
        const gap = 14;
        const boxW = (contentW - gap * (count - 1)) / count;
        const boxH = 62;

        dataset.summaryMetrics.forEach((m, idx) => {
          const bx = marginX + idx * (boxW + gap);
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(bx, cursorY, boxW, boxH);
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, cursorY, boxW, boxH);

          ctx.fillStyle = '#64748B';
          ctx.font = `600 12px ${uiFont}`;
          ctx.textAlign = 'left';
          ctx.fillText(m.label, bx + 12, cursorY + 11, boxW - 24);

          ctx.fillStyle = '#0F172A';
          ctx.font = `700 17px ${numFont}`;
          ctx.fillText(m.value, bx + 12, cursorY + 32, boxW - 24);
        });

        cursorY += boxH + 20;
      }
    } else {
      cursorY += 8;
    }

    return cursorY;
  };

  const drawTableHeader = (ctx: CanvasRenderingContext2D, y: number): number => {
    ctx.fillStyle = '#081621';
    ctx.fillRect(marginX, y, contentW, tableHeaderHeight);

    let x = marginX;
    dataset.columns.forEach((col, ci) => {
      const w = colWidths[ci];
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 13px ${uiFont}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = col.align === 'right' ? 'right' : 'left';
      const lines = headerLinesPerCol[ci];
      lines.forEach((line, li) => {
        const tx = col.align === 'right' ? x + w - cellPadX : x + cellPadX;
        ctx.fillText(line, tx, y + 9 + li * 18, w - cellPadX * 2);
      });
      x += w;
    });

    return y + tableHeaderHeight;
  };

  const drawDataRow = (
    ctx: CanvasRenderingContext2D,
    y: number,
    rowData: { linesPerCol: string[][]; rowHeight: number },
    rowIndex: number,
    isTotals = false
  ): number => {
    const h = rowData.rowHeight;
    ctx.fillStyle = isTotals
      ? '#EEF2FF'
      : rowIndex % 2 === 1
      ? '#F8FAFC'
      : '#FFFFFF';
    ctx.fillRect(marginX, y, contentW, h);

    ctx.strokeStyle = isTotals ? '#94A3B8' : '#E2E8F0';
    ctx.lineWidth = isTotals ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(marginX, y + h);
    ctx.lineTo(marginX + contentW, y + h);
    ctx.stroke();

    let x = marginX;
    dataset.columns.forEach((col, ci) => {
      const w = colWidths[ci];
      ctx.fillStyle = isTotals ? '#081621' : '#1E293B';
      ctx.font = `${isTotals ? 700 : 500} ${fontSize}px ${
        col.align === 'right' ? numFont : uiFont
      }`;
      ctx.textBaseline = 'top';
      ctx.textAlign = col.align === 'right' ? 'right' : 'left';

      const lines = rowData.linesPerCol[ci];
      lines.forEach((line, li) => {
        const tx = col.align === 'right' ? x + w - cellPadX : x + cellPadX;
        ctx.fillText(line, tx, y + cellPadY + li * lineHeight, w - cellPadX * 2);
      });

      // Vertical hairline divider
      if (ci > 0) {
        ctx.strokeStyle = '#F1F5F9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + h);
        ctx.stroke();
      }
      x += w;
    });

    // Outer left/right border
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(marginX, y, contentW, h);

    return y + h;
  };

  let { canvas, ctx } = createPageCanvas();
  pages.push(canvas);
  let y = drawTopHeader(ctx, true);
  y = drawTableHeader(ctx, y);

  if (preparedRows.length === 0) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(marginX, y, contentW, 84);
    ctx.strokeStyle = '#E2E8F0';
    ctx.strokeRect(marginX, y, contentW, 84);
    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${uiFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'No data records available for this selection.',
      marginX + contentW / 2,
      y + 42
    );
  } else {
    for (let i = 0; i < preparedRows.length; i++) {
      const rowItem = preparedRows[i];
      if (y + rowItem.rowHeight > pageHeightPx - marginBottom) {
        ({ canvas, ctx } = createPageCanvas());
        pages.push(canvas);
        y = drawTopHeader(ctx, false);
        y = drawTableHeader(ctx, y);
      }
      y = drawDataRow(ctx, y, rowItem, i, false);
    }

    if (preparedTotals) {
      if (y + preparedTotals.rowHeight > pageHeightPx - marginBottom) {
        ({ canvas, ctx } = createPageCanvas());
        pages.push(canvas);
        y = drawTopHeader(ctx, false);
        y = drawTableHeader(ctx, y);
      }
      y = drawDataRow(ctx, y, preparedTotals, preparedRows.length, true);
    }
  }

  // Paint footer with total page numbers
  const totalPages = pages.length;
  pages.forEach((pgCanvas, idx) => {
    const pgCtx = pgCanvas.getContext('2d')!;
    const footerY = pageHeightPx - 34;

    pgCtx.strokeStyle = '#E2E8F0';
    pgCtx.lineWidth = 1;
    pgCtx.beginPath();
    pgCtx.moveTo(marginX, footerY - 12);
    pgCtx.lineTo(pageWidthPx - marginX, footerY - 12);
    pgCtx.stroke();

    pgCtx.fillStyle = '#64748B';
    pgCtx.font = `500 12px ${uiFont}`;
    pgCtx.textBaseline = 'top';
    pgCtx.textAlign = 'left';
    pgCtx.fillText(
      `${settings.shopName || 'Best Laptop BD'} · ${dataset.title}`,
      marginX,
      footerY
    );

    pgCtx.textAlign = 'right';
    pgCtx.font = `600 12px ${numFont}`;
    pgCtx.fillText(`Page ${idx + 1} of ${totalPages}`, pageWidthPx - marginX, footerY);
  });

  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  pages.forEach((pgCanvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = pgCanvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  });

  const dateStamp = toLocalDateKey(new Date().toISOString());
  const fileName = `${dataset.filenameBase}-${dateStamp}.pdf`;
  pdf.save(fileName);
  return fileName;
}

export function buildSupplierStatementExportDataset(
  supplier: Supplier,
  purchases: Purchase[],
  payments: SupplierPayment[],
  fromDate?: string,
  toDate?: string
): ExportDataset {
  const sortedPurchases = [...purchases].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const sortedPayments = [...payments].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const periodPurchaseTotal = sortedPurchases.reduce((s, p) => s + p.totalCost, 0);
  const periodPurchasePaid = sortedPurchases.reduce(
    (s, p) => s + (p.paidAmount !== undefined ? p.paidAmount : p.totalCost),
    0
  );
  const periodDuePayments = sortedPayments.reduce((s, p) => s + p.amount, 0);
  const periodTotalPaid = periodPurchasePaid + periodDuePayments;

  const combinedRows: {
    ts: number;
    dateStr: string;
    type: string;
    particulars: string;
    qty: string | number;
    method: string;
    totalBdt: string | number;
    paidBdt: string | number;
  }[] = [];

  for (const pur of sortedPurchases) {
    const prodDesc =
      pur.items && pur.items.length > 0
        ? pur.items
            .map((it) => `${it.productName} (${it.quantity} x ${formatBDT(it.unitCost)})`)
            .join('; ')
        : `${pur.productName} (${pur.quantity} x ${formatBDT(pur.unitCost)})`;
    const paid = pur.paidAmount !== undefined ? pur.paidAmount : pur.totalCost;
    combinedRows.push({
      ts: new Date(pur.date).getTime(),
      dateStr: formatDateShort(pur.date),
      type: 'Purchase (Stock In)',
      particulars: pur.notes ? `${prodDesc} — ${pur.notes}` : prodDesc,
      qty: pur.quantity,
      method: pur.paymentMethod || 'Cash',
      totalBdt: Math.round(pur.totalCost),
      paidBdt: Math.round(paid),
    });
  }

  for (const pay of sortedPayments) {
    combinedRows.push({
      ts: new Date(pay.date).getTime(),
      dateStr: formatDateShort(pay.date),
      type: 'Due Payment',
      particulars: pay.note || 'Supplier due settlement',
      qty: '—',
      method: pay.paymentMethod,
      totalBdt: 0,
      paidBdt: Math.round(pay.amount),
    });
  }

  combinedRows.sort((a, b) => b.ts - a.ts);

  const dateSubtitle =
    fromDate || toDate
      ? `Period: ${fromDate || 'Beginning'} to ${toDate || 'Today'}`
      : 'All Dates';
  const safeSlug = supplier.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'supplier';

  return {
    optionId: 'purchases',
    title: `Supplier Statement: ${supplier.name}`,
    subtitle: `${supplier.phone}${supplier.address ? ` · ${supplier.address}` : ''} | ${dateSubtitle}`,
    filenameBase: `supplier-statement-${safeSlug}`,
    orientation: 'landscape',
    summaryMetrics: [
      { label: 'Total Purchased', value: formatBDT(periodPurchaseTotal) },
      { label: 'Total Paid', value: formatBDT(periodTotalPaid) },
      { label: 'Current Supplier Due', value: formatBDT(supplier.totalDue) },
      { label: 'Transactions', value: `${sortedPurchases.length} Pur / ${sortedPayments.length} Pay` },
    ],
    columns: [
      { header: 'Date', align: 'left', widthWeight: 1.1 },
      { header: 'Type', align: 'left', widthWeight: 1.2 },
      { header: 'Particulars / Products', align: 'left', widthWeight: 2.8 },
      { header: 'Qty', align: 'right', widthWeight: 0.6 },
      { header: 'Method', align: 'left', widthWeight: 0.8 },
      { header: 'Purchased (BDT)', align: 'right', widthWeight: 1.2 },
      { header: 'Paid (BDT)', align: 'right', widthWeight: 1.2 },
    ],
    rows: combinedRows.map((r) => [
      r.dateStr,
      r.type,
      r.particulars,
      r.qty,
      r.method,
      r.totalBdt,
      r.paidBdt,
    ]),
    totalsRow: [
      `TOTAL (${combinedRows.length})`,
      '',
      `Current Balance Due: ${formatBDT(supplier.totalDue)}`,
      sortedPurchases.reduce((s, p) => s + p.quantity, 0),
      '',
      Math.round(periodPurchaseTotal),
      Math.round(periodTotalPaid),
    ],
    extraSheets: [
      {
        sheetName: 'Purchases',
        title: `${supplier.name} — Purchases (${dateSubtitle})`,
        columns: [
          { header: 'Date', align: 'left' },
          { header: 'Products', align: 'left' },
          { header: 'Qty', align: 'right' },
          { header: 'Total (BDT)', align: 'right' },
          { header: 'Paid (BDT)', align: 'right' },
          { header: 'Due (BDT)', align: 'right' },
          { header: 'Method', align: 'left' },
          { header: 'Notes', align: 'left' },
        ],
        rows: sortedPurchases.map((p) => {
          const prodDesc =
            p.items && p.items.length > 0
              ? p.items
                  .map((it) => `${it.productName} (${it.quantity} x ${formatBDT(it.unitCost)})`)
                  .join('; ')
              : `${p.productName} (${p.quantity} x ${formatBDT(p.unitCost)})`;
          const paid = p.paidAmount !== undefined ? p.paidAmount : p.totalCost;
          const due = p.dueAmount ?? Math.max(0, p.totalCost - paid);
          return [
            formatDateShort(p.date),
            prodDesc,
            p.quantity,
            Math.round(p.totalCost),
            Math.round(paid),
            Math.round(due),
            p.paymentMethod || 'Cash',
            p.notes || '—',
          ];
        }),
        totalsRow: [
          `TOTAL (${sortedPurchases.length})`,
          '',
          sortedPurchases.reduce((s, p) => s + p.quantity, 0),
          Math.round(periodPurchaseTotal),
          Math.round(periodPurchasePaid),
          Math.round(sortedPurchases.reduce((s, p) => s + (p.dueAmount ?? 0), 0)),
          '',
          '',
        ],
      },
      {
        sheetName: 'Due Payments',
        title: `${supplier.name} — Due Payments (${dateSubtitle})`,
        columns: [
          { header: 'Date', align: 'left' },
          { header: 'Payment Method', align: 'left' },
          { header: 'Note', align: 'left' },
          { header: 'Amount Paid (BDT)', align: 'right' },
        ],
        rows: sortedPayments.map((pay) => [
          formatDateShort(pay.date),
          pay.paymentMethod,
          pay.note || '—',
          Math.round(pay.amount),
        ]),
        totalsRow: [`TOTAL (${sortedPayments.length})`, '', '', Math.round(periodDuePayments)],
      },
    ],
  };
}

