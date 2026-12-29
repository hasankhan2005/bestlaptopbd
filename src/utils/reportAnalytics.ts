import {
  BrandItem,
  Customer,
  Product,
  ProductCategory,
  Purchase,
  Sale,
} from '../types/store';
import { getEffectiveProductPrice } from './format';

export interface BestBrandReportRow {
  brand: string;
  invoices: number;
  units: number;
  revenue: number;
  profit: number;
  marginPct: number;
  sharePct: number;
}

export interface DeadStockReportRow {
  productId: string;
  name: string;
  brand: string;
  category: ProductCategory;
  stock: number;
  buyingPrice: number;
  sellingPrice: number;
  costValue: number;
  retailValue: number;
  lastSoldDate: string | null;
  daysUnsold: number;
  neverSold: boolean;
}

export interface DeadStockReportSummary {
  rows: DeadStockReportRow[];
  strictCount: number;
  recentUnsoldCount: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
}

export interface TopCustomerReportRow {
  key: string;
  customerId?: string;
  name: string;
  phone: string;
  invoices: number;
  units: number;
  totalSpent: number;
  paidAmount: number;
  periodDue: number;
  currentBalanceDue: number;
  lastPurchaseDate: string;
}

function normalizePhoneKey(phone?: string): string {
  const digits = (phone || '').replace(/\D+/g, '');
  if (digits.length >= 6) return digits;
  return '';
}

export function computeBestSellingBrands(
  sales: Sale[],
  brands: BrandItem[] = []
): BestBrandReportRow[] {
  const canonicalNames = new Map<string, string>();
  for (const b of brands) {
    const clean = (b.name || '').trim();
    if (clean) canonicalNames.set(clean.toLowerCase(), clean);
  }

  const accMap = new Map<
    string,
    { brand: string; invoiceIds: Set<string>; units: number; revenue: number; profit: number }
  >();

  for (const sale of sales) {
    const discountRatio =
      sale.subtotal > 0 ? Math.max(0, 1 - (sale.discount || 0) / sale.subtotal) : 1;

    for (const item of sale.items ?? []) {
      const rawBrand = (item.brand || 'Other').trim() || 'Other';
      const key = rawBrand.toLowerCase();
      const label = canonicalNames.get(key) || rawBrand;

      const existing = accMap.get(key) ?? {
        brand: label,
        invoiceIds: new Set<string>(),
        units: 0,
        revenue: 0,
        profit: 0,
      };
      const netRev = Math.round((Number(item.lineTotal) || 0) * discountRatio);
      const cost = (Number(item.buyingPrice) || 0) * (Number(item.quantity) || 0);
      existing.invoiceIds.add(sale.id);
      existing.units += Number(item.quantity) || 0;
      existing.revenue += netRev;
      existing.profit += netRev - cost;
      accMap.set(key, existing);
    }
  }

  const totalRevenue = Array.from(accMap.values()).reduce((s, r) => s + r.revenue, 0);

  return Array.from(accMap.values())
    .map((r) => ({
      brand: r.brand,
      invoices: r.invoiceIds.size,
      units: r.units,
      revenue: r.revenue,
      profit: r.profit,
      marginPct: r.revenue > 0 ? Math.round((r.profit / r.revenue) * 1000) / 10 : 0,
      sharePct: totalRevenue > 0 ? Math.round((r.revenue / totalRevenue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units);
}

export function computeDeadStockReport(
  products: Product[],
  sales: Sale[],
  purchases: Purchase[] = [],
  thresholdDays = 60,
  includeRecentUnsold = false,
  nowMs = Date.now()
): DeadStockReportSummary {
  const safeDays = Math.max(1, Math.floor(thresholdDays));
  const lastSoldMap = new Map<string, { ts: number; date: string }>();

  for (const sale of sales) {
    const ts = new Date(sale.date).getTime();
    if (!Number.isFinite(ts)) continue;
    for (const item of sale.items ?? []) {
      const prev = lastSoldMap.get(item.productId);
      if (!prev || ts > prev.ts) {
        lastSoldMap.set(item.productId, { ts, date: sale.date });
      }
    }
  }

  const lastPurchaseMap = new Map<string, number>();
  for (const pur of purchases) {
    const ts = new Date(pur.date).getTime();
    if (!Number.isFinite(ts)) continue;
    if (pur.productId) {
      const prev = lastPurchaseMap.get(pur.productId);
      if (!prev || ts > prev) lastPurchaseMap.set(pur.productId, ts);
    }
    for (const it of pur.items ?? []) {
      const prev = lastPurchaseMap.get(it.productId);
      if (!prev || ts > prev) lastPurchaseMap.set(it.productId, ts);
    }
  }

  const rows: DeadStockReportRow[] = [];
  let strictCount = 0;
  let recentUnsoldCount = 0;

  for (const p of products) {
    const stock = Number(p.stock) || 0;
    if (stock <= 0) continue;

    const lastSold = lastSoldMap.get(p.id);
    if (lastSold) {
      const daysUnsold = Math.max(0, Math.floor((nowMs - lastSold.ts) / 86_400_000));
      if (daysUnsold >= safeDays) {
        strictCount += 1;
        const sellingPrice = getEffectiveProductPrice(p);
        rows.push({
          productId: p.id,
          name: p.name,
          brand: p.brand,
          category: p.category,
          stock,
          buyingPrice: Number(p.buyingPrice) || 0,
          sellingPrice,
          costValue: (Number(p.buyingPrice) || 0) * stock,
          retailValue: sellingPrice * stock,
          lastSoldDate: lastSold.date,
          daysUnsold,
          neverSold: false,
        });
      }
      continue;
    }

    // Never sold in recorded sales
    const createdTs = new Date(p.createdAt).getTime();
    const purTs = lastPurchaseMap.get(p.id);
    const refTs = Number.isFinite(createdTs)
      ? purTs
        ? Math.min(createdTs, purTs)
        : createdTs
      : purTs ?? nowMs;
    const daysInStock = Math.max(0, Math.floor((nowMs - refTs) / 86_400_000));
    const isOldEnough = daysInStock >= safeDays;

    if (isOldEnough) {
      strictCount += 1;
    } else {
      recentUnsoldCount += 1;
    }

    if (isOldEnough || includeRecentUnsold) {
      const sellingPrice = getEffectiveProductPrice(p);
      rows.push({
        productId: p.id,
        name: p.name,
        brand: p.brand,
        category: p.category,
        stock,
        buyingPrice: Number(p.buyingPrice) || 0,
        sellingPrice,
        costValue: (Number(p.buyingPrice) || 0) * stock,
        retailValue: sellingPrice * stock,
        lastSoldDate: null,
        daysUnsold: daysInStock,
        neverSold: true,
      });
    }
  }

  rows.sort((a, b) => b.daysUnsold - a.daysUnsold || b.costValue - a.costValue);

  return {
    rows,
    strictCount,
    recentUnsoldCount,
    totalUnits: rows.reduce((s, r) => s + r.stock, 0),
    totalCostValue: rows.reduce((s, r) => s + r.costValue, 0),
    totalRetailValue: rows.reduce((s, r) => s + r.retailValue, 0),
  };
}

export function computeTopCustomers(
  sales: Sale[],
  customers: Customer[] = []
): TopCustomerReportRow[] {
  const customerById = new Map<string, Customer>();
  const customerByPhone = new Map<string, Customer>();
  for (const c of customers) {
    customerById.set(c.id, c);
    const pk = normalizePhoneKey(c.phone);
    if (pk) customerByPhone.set(pk, c);
  }

  const map = new Map<
    string,
    {
      key: string;
      customerId?: string;
      name: string;
      phone: string;
      invoices: number;
      units: number;
      totalSpent: number;
      paidAmount: number;
      periodDue: number;
      lastPurchaseTs: number;
      lastPurchaseDate: string;
    }
  >();

  for (const sale of sales) {
    const phoneDigits = normalizePhoneKey(sale.customerPhone);
    const linkedCustomer =
      (sale.customerId ? customerById.get(sale.customerId) : undefined) ||
      (phoneDigits ? customerByPhone.get(phoneDigits) : undefined);

    const key = linkedCustomer
      ? `cust:${linkedCustomer.id}`
      : phoneDigits
      ? `phone:${phoneDigits}`
      : `name:${(sale.customerName || 'Walk-in Customer').trim().toLowerCase()}`;

    const ts = new Date(sale.date).getTime();
    const saleUnits = (sale.items ?? []).reduce(
      (s, it) => s + (Number(it.quantity) || 0),
      0
    );

    const existing = map.get(key) ?? {
      key,
      customerId: linkedCustomer?.id || sale.customerId,
      name: linkedCustomer?.name || sale.customerName || 'Walk-in Customer',
      phone: linkedCustomer?.phone || sale.customerPhone || 'N/A',
      invoices: 0,
      units: 0,
      totalSpent: 0,
      paidAmount: 0,
      periodDue: 0,
      lastPurchaseTs: Number.isFinite(ts) ? ts : 0,
      lastPurchaseDate: sale.date,
    };

    existing.invoices += 1;
    existing.units += saleUnits;
    existing.totalSpent += Number(sale.total) || 0;
    existing.paidAmount += Number(sale.paidAmount) || 0;
    existing.periodDue += Number(sale.dueAmount) || 0;
    if (Number.isFinite(ts) && ts >= existing.lastPurchaseTs) {
      existing.lastPurchaseTs = ts;
      existing.lastPurchaseDate = sale.date;
    }
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((r) => {
      const cust = r.customerId ? customerById.get(r.customerId) : undefined;
      return {
        key: r.key,
        customerId: r.customerId,
        name: r.name,
        phone: r.phone,
        invoices: r.invoices,
        units: r.units,
        totalSpent: r.totalSpent,
        paidAmount: r.paidAmount,
        periodDue: r.periodDue,
        currentBalanceDue: cust ? Number(cust.totalDue) || 0 : r.periodDue,
        lastPurchaseDate: r.lastPurchaseDate,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent || b.invoices - a.invoices);
}
