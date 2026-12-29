import { HomeBudgetTierItem, Product } from '../types/store';
import { getEffectiveProductPrice } from './format';

export interface AutoBudgetTierResult extends HomeBudgetTierItem {
  productCount: number;
}

function formatBDTPlain(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

function getNiceStep(span: number): number {
  if (span >= 100000) return 10000;
  if (span >= 15000) return 5000;
  if (span >= 5000) return 1000;
  return 500;
}

function ceilToStep(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function getInStockBudgetPool(products: Product[]): {
  pool: Product[];
  laptopsOnly: boolean;
} {
  const activeInStock = products.filter(
    (p) => p.isActive !== false && p.stock > 0 && getEffectiveProductPrice(p) > 0
  );
  const inStockLaptops = activeInStock.filter((p) => p.category === 'Laptops');
  if (inStockLaptops.length > 0) {
    return { pool: inStockLaptops, laptopsOnly: true };
  }
  return { pool: activeInStock, laptopsOnly: false };
}

/**
 * Generates clean, contiguous, non-empty BDT budget tiers automatically from live
 * in-stock product selling prices (preferring Laptops when in stock).
 *
 * The first tier ("Under ...") ALWAYS uses the exact lowest in-stock product price
 * so customers immediately see the minimum available price in stock.
 */
export function buildAutoBudgetTiersFromProducts(
  products: Product[],
  maxTiers = 6
): { tiers: AutoBudgetTierResult[]; laptopsOnly: boolean; sourceCount: number } {
  const { pool, laptopsOnly } = getInStockBudgetPool(products);
  if (pool.length === 0) {
    return { tiers: [], laptopsOnly, sourceCount: 0 };
  }

  const prices = pool
    .map((p) => getEffectiveProductPrice(p))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);

  const distinct = Array.from(new Set(prices));
  const minP = Math.round(prices[0]);
  const maxP = Math.round(prices[prices.length - 1]);

  // Single distinct price across stock
  if (distinct.length === 1) {
    return {
      tiers: [
        {
          id: `auto-budget-under-${minP}`,
          label: `Under ${formatBDTPlain(minP)}`,
          min: 0,
          max: minP,
          productCount: prices.length,
        },
      ],
      laptopsOnly,
      sourceCount: prices.length,
    };
  }

  // Tier 1 is ALWAYS "Under <lowest in-stock price>"
  const underCount = prices.filter((p) => Math.round(p) <= minP).length;
  const remainingPrices = prices.filter((p) => Math.round(p) > minP);
  const remainingDistinct = Array.from(new Set(remainingPrices.map((p) => Math.round(p))));

  const tiers: AutoBudgetTierResult[] = [
    {
      id: `auto-budget-under-${minP}`,
      label: `Under ${formatBDTPlain(minP)}`,
      min: 0,
      max: minP,
      productCount: underCount,
    },
  ];

  const remainingBudgetSlots = Math.max(1, maxTiers - 1);

  if (remainingPrices.length === 0) {
    return { tiers, laptopsOnly, sourceCount: prices.length };
  }

  const remMin = remainingPrices[0];
  const span = Math.max(1, maxP - minP);
  const step = getNiceStep(span);
  const topBound = Math.max(maxP, ceilToStep(maxP, step));

  // Build interior cuts strictly between minP and topBound
  const rawCuts: number[] = [];
  if (remainingDistinct.length <= remainingBudgetSlots) {
    for (let i = 0; i < remainingDistinct.length - 1; i++) {
      const a = remainingDistinct[i];
      const b = remainingDistinct[i + 1];
      const mid = (a + b) / 2;
      const snapped = roundToStep(mid, step);
      const cut =
        snapped > a && snapped <= b
          ? snapped
          : Math.round(mid / 100) * 100 || Math.round(mid);
      if (cut > minP && cut < topBound) rawCuts.push(cut);
    }
  } else {
    for (let i = 1; i < remainingBudgetSlots; i++) {
      const idx = Math.floor((i * remainingPrices.length) / remainingBudgetSlots);
      const raw = remainingPrices[Math.min(remainingPrices.length - 1, idx)];
      const snapped = roundToStep(raw, step);
      if (snapped > minP && snapped < topBound && snapped >= remMin) {
        rawCuts.push(snapped);
      } else if (raw > minP && raw < topBound) {
        rawCuts.push(Math.round(raw));
      }
    }
  }

  const sortedCuts = Array.from(new Set(rawCuts)).sort((a, b) => a - b);
  const edges = [minP, ...sortedCuts, topBound];

  const remBuckets: { min: number; max: number; count: number }[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const bMin = edges[i];
    const bMax = edges[i + 1];
    if (bMax <= bMin) continue;
    const isLast = i === edges.length - 2;
    const count = remainingPrices.filter((price) =>
      isLast ? price > bMin && price <= bMax : price > bMin && price <= bMax
    ).length;

    if (count > 0) {
      remBuckets.push({ min: bMin, max: bMax, count });
    }
  }

  if (remBuckets.length === 0) {
    remBuckets.push({ min: minP, max: topBound, count: remainingPrices.length });
  }

  // Keep consecutive buckets contiguous starting right from minP
  remBuckets[0].min = minP;
  for (let i = 1; i < remBuckets.length; i++) {
    remBuckets[i].min = remBuckets[i - 1].max;
  }

  remBuckets.forEach((b, idx) => {
    tiers.push({
      id: `auto-budget-${b.min}-${b.max}-${idx}`,
      label: `${formatBDTPlain(b.min)} to ${formatBDTPlain(b.max)}`,
      min: b.min,
      max: b.max,
      productCount: b.count,
    });
  });

  return { tiers, laptopsOnly, sourceCount: prices.length };
}
