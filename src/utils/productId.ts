import { Product } from '../types/store';

export const PRODUCT_CODE_PREFIX = 'BLBD-';

export function formatProductCode(seq: number): string {
  const safe = Math.max(1, Math.floor(Number(seq) || 1));
  return `${PRODUCT_CODE_PREFIX}${String(safe).padStart(4, '0')}`;
}

export function parseProductCodeNumber(code?: string | null): number {
  if (!code || typeof code !== 'string') return 0;
  const match = code.trim().match(/^BLBD-(\d+)$/i);
  if (!match) return 0;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

export function getNextProductCode(
  products: ReadonlyArray<Pick<Product, 'productCode'>>
): string {
  let maxNum = 0;
  for (const p of products) {
    const n = parseProductCodeNumber(p.productCode);
    if (n > maxNum) maxNum = n;
  }
  return formatProductCode(maxNum + 1);
}

export function ensureSequentialProductCodes<
  T extends Pick<Product, 'id' | 'productCode'> & { createdAt?: string },
>(products: ReadonlyArray<T>): T[] {
  if (products.length === 0) return [];
  let maxNum = 0;
  const usedCodes = new Set<string>();
  for (const p of products) {
    const n = parseProductCodeNumber(p.productCode);
    if (n > 0) {
      if (n > maxNum) maxNum = n;
      usedCodes.add(formatProductCode(n));
    }
  }

  const missingSorted = products
    .filter((p) => parseProductCodeNumber(p.productCode) === 0)
    .slice()
    .sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return a.id.localeCompare(b.id);
    });

  if (missingSorted.length === 0) return [...products];

  const assignedMap = new Map<string, string>();
  let nextSeq = maxNum + 1;
  for (const item of missingSorted) {
    let code = formatProductCode(nextSeq);
    while (usedCodes.has(code)) {
      nextSeq += 1;
      code = formatProductCode(nextSeq);
    }
    usedCodes.add(code);
    assignedMap.set(item.id, code);
    nextSeq += 1;
  }

  return products.map((p) => {
    const code = assignedMap.get(p.id);
    return code ? { ...p, productCode: code } : p;
  });
}
