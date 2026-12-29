import { ComboOffer, Product } from '../types/store';
import { formatOfficialBrandName, getEffectiveProductPrice } from './format';

const RECENTLY_VIEWED_KEY = 'best_laptop_bd_recently_viewed_v1';
const CO_VIEW_MAP_KEY = 'best_laptop_bd_coview_v1';
const MAX_RECENTLY_VIEWED = 12;
const MAX_COVIEW_PARENTS = 30;
const MAX_COVIEW_CHILDREN = 10;

export const RECENTLY_VIEWED_EVENT = 'blbd-recently-viewed-updated';

export function getRecentlyViewedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function clearRecentlyViewedIds(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENTLY_VIEWED_KEY);
    window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT));
  } catch {
    // ignore storage quota/privacy errors
  }
}

function getCoViewMap(): Record<string, Record<string, number>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CO_VIEW_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Record<string, number>>) : {};
  } catch {
    return {};
  }
}

export function recordProductView(productId: string): string[] {
  if (typeof window === 'undefined' || !productId) return [];
  const prev = getRecentlyViewedIds();
  const next = [productId, ...prev.filter((id) => id !== productId)].slice(
    0,
    MAX_RECENTLY_VIEWED
  );

  try {
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));

    // Track lightweight pairwise co-views among the visitor's last few viewed products
    const recentPeers = prev.filter((id) => id !== productId).slice(0, 3);
    if (recentPeers.length > 0) {
      const map = getCoViewMap();
      for (let i = 0; i < recentPeers.length; i++) {
        const peerId = recentPeers[i];
        const weight = i === 0 ? 3 : 1;
        if (!map[productId]) map[productId] = {};
        if (!map[peerId]) map[peerId] = {};
        map[productId][peerId] = Math.min(50, (map[productId][peerId] ?? 0) + weight);
        map[peerId][productId] = Math.min(50, (map[peerId][productId] ?? 0) + weight);
      }

      // Keep storage tiny by trimming oldest entries if needed
      const keys = Object.keys(map);
      if (keys.length > MAX_COVIEW_PARENTS) {
        for (const k of keys.slice(0, keys.length - MAX_COVIEW_PARENTS)) {
          delete map[k];
        }
      }
      for (const k of Object.keys(map)) {
        const entries = Object.entries(map[k]);
        if (entries.length > MAX_COVIEW_CHILDREN) {
          entries.sort((a, b) => b[1] - a[1]);
          map[k] = Object.fromEntries(entries.slice(0, MAX_COVIEW_CHILDREN));
        }
      }

      window.localStorage.setItem(CO_VIEW_MAP_KEY, JSON.stringify(map));
    }

    window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT));
  } catch {
    // ignore storage quota/privacy errors
  }

  return next;
}

export function getCustomersAlsoViewed(
  currentProduct: Product,
  allProducts: Product[],
  combos: ComboOffer[] = [],
  count = 4
): Product[] {
  const candidates = allProducts.filter(
    (p) => p.id !== currentProduct.id && p.isActive !== false
  );
  if (candidates.length === 0) return [];

  const curBrand = formatOfficialBrandName(currentProduct.brand).toLowerCase();
  const curPrice = Math.max(1, getEffectiveProductPrice(currentProduct));
  const coViewScores = getCoViewMap()[currentProduct.id] ?? {};

  // Build set of products paired with currentProduct inside active combo offers
  const comboPeerIds = new Set<string>();
  for (const combo of combos) {
    if (!combo.active) continue;
    const isLaptop = combo.laptopProductId === currentProduct.id;
    const isAccessory = combo.accessoryItems.some(
      (it) => it.productId === currentProduct.id
    );
    if (isLaptop || isAccessory) {
      if (combo.laptopProductId !== currentProduct.id) {
        comboPeerIds.add(combo.laptopProductId);
      }
      for (const it of combo.accessoryItems) {
        if (it.productId !== currentProduct.id) {
          comboPeerIds.add(it.productId);
        }
      }
    }
  }

  const scored = candidates.map((candidate) => {
    let score = 0;
    const candBrand = formatOfficialBrandName(candidate.brand).toLowerCase();
    const candPrice = getEffectiveProductPrice(candidate);
    const priceDiffRatio = Math.abs(candPrice - curPrice) / curPrice;

    // 1. Same brand signal
    if (candBrand === curBrand) {
      score += 46;
    }

    // 2. Similar price range signal
    if (priceDiffRatio <= 0.2) {
      score += 42;
    } else if (priceDiffRatio <= 0.35) {
      score += 28;
    } else if (priceDiffRatio <= 0.6) {
      score += 14;
    } else {
      score += Math.max(0, 8 - priceDiffRatio * 4);
    }

    // 3. Same category / sub-category signal
    if (candidate.category === currentProduct.category) {
      score += 34;
    }
    if (
      currentProduct.subCategory &&
      candidate.subCategory &&
      currentProduct.subCategory === candidate.subCategory
    ) {
      score += 10;
    }

    // 4. Frequently viewed / bundled together signal
    if (comboPeerIds.has(candidate.id)) {
      score += 55;
    }
    const coViewWeight = coViewScores[candidate.id] ?? 0;
    if (coViewWeight > 0) {
      score += Math.min(45, coViewWeight * 10);
    }

    // 5. Companion accessory affinity for Laptops (commonly viewed together)
    if (
      currentProduct.category === 'Laptops' &&
      (candidate.category === 'Accessories' ||
        candidate.category === 'Laptop Accessories')
    ) {
      score += 16;
    }

    // Prefer in-stock recommendations slightly on ties
    if (candidate.stock > 0) {
      score += 8;
    }

    return {
      product: candidate,
      score,
      priceDiff: Math.abs(candPrice - curPrice),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.priceDiff - b.priceDiff;
  });

  return scored.slice(0, count).map((entry) => entry.product);
}
