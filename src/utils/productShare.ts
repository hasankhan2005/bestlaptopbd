export interface ShareableProductLike {
  id: string;
  productCode?: string;
  name: string;
  brand: string;
  category?: string;
  sellingPrice: number;
  discount?: number;
  stock?: number;
  warrantyPeriod?: string;
  description?: string;
  imageUrl?: string;
  galleryImages?: string[];
  videoUrl?: string;
  ogImageUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoSlug?: string;
}

export function slugifyProductText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function getProductEffectivePrice(product: {
  sellingPrice: number;
  discount?: number;
}): number {
  const base = Number.isFinite(product.sellingPrice) ? product.sellingPrice : 0;
  const rawDisc = Number.isFinite(product.discount) ? Number(product.discount) : 0;
  const clampedDisc = Math.max(0, Math.min(base, rawDisc));
  return Math.max(0, Math.round(base - clampedDisc));
}

export function formatBDTPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}৳${Math.abs(safe).toLocaleString('en-IN')}`;
}

export function buildBaseProductSlug(
  product: Pick<ShareableProductLike, 'name' | 'brand' | 'seoSlug'>
): string {
  if (product.seoSlug?.trim()) return product.seoSlug.trim();
  return slugifyProductText(`${product.brand}-${product.name}`);
}

export function buildUniqueProductSlug(
  product: Pick<ShareableProductLike, 'id' | 'name' | 'brand' | 'seoSlug'>,
  allProducts?: Array<Pick<ShareableProductLike, 'id' | 'name' | 'brand' | 'seoSlug'>>
): string {
  const base = buildBaseProductSlug(product) || product.id;
  if (!allProducts || allProducts.length === 0) {
    return base;
  }
  const hasCollision = allProducts.some(
    (other) => other.id !== product.id && buildBaseProductSlug(other) === base
  );
  if (!hasCollision) {
    return base;
  }
  return `${base}--${product.id}`;
}

export function buildProductShareUrl(
  origin: string,
  product: Pick<ShareableProductLike, 'id' | 'name' | 'brand' | 'seoSlug'>,
  allProducts?: Array<Pick<ShareableProductLike, 'id' | 'name' | 'brand' | 'seoSlug'>>
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const slug = buildUniqueProductSlug(product, allProducts);
  return `${cleanOrigin}/?product=${encodeURIComponent(slug)}`;
}

export function findProductByUrlKey<T extends ShareableProductLike>(
  products: T[],
  rawKey: string | null | undefined
): T | undefined {
  const key = (rawKey ?? '').trim();
  if (!key) return undefined;

  const byId = products.find((p) => p.id === key);
  if (byId) return byId;

  const byCode = products.find(
    (p) => p.productCode && p.productCode.trim().toLowerCase() === key.toLowerCase()
  );
  if (byCode) return byCode;

  const bySeoSlug = products.find((p) => p.seoSlug?.trim() === key);
  if (bySeoSlug) return bySeoSlug;

  const byCompound = products.find(
    (p) => `${buildBaseProductSlug(p)}--${p.id}` === key
  );
  if (byCompound) return byCompound;

  const byBaseSlug = products.find((p) => buildBaseProductSlug(p) === key);
  if (byBaseSlug) return byBaseSlug;

  const normalized = key.toLowerCase();
  return products.find(
    (p) =>
      p.id.toLowerCase() === normalized ||
      buildBaseProductSlug(p).toLowerCase() === normalized ||
      normalized.endsWith(`--${p.id.toLowerCase()}`)
  );
}

export function resolveProductOgImageUrl(
  origin: string,
  product: Pick<ShareableProductLike, 'id' | 'imageUrl' | 'galleryImages' | 'ogImageUrl'>,
  fallbackImage = '/assets/images/hero-desk-laptop.jpg'
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const candidate =
    product.ogImageUrl?.trim() ||
    product.imageUrl?.trim() ||
    product.galleryImages?.[0]?.trim() ||
    fallbackImage;

  if (!candidate) {
    return `${cleanOrigin}/assets/images/hero-desk-laptop.jpg`;
  }
  if (/^data:image\//i.test(candidate)) {
    return `${cleanOrigin}/api/product-og-image/${encodeURIComponent(product.id)}`;
  }
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  if (candidate.startsWith('/')) {
    return `${cleanOrigin}${candidate}`;
  }
  return `${cleanOrigin}/${candidate}`;
}

export function buildProductOgMetadata(
  origin: string,
  product: ShareableProductLike,
  allProducts: ShareableProductLike[],
  shopName = 'Best Laptop BD',
  defaultOgImage = '/assets/images/hero-desk-laptop.jpg'
) {
  const effectivePrice = getProductEffectivePrice(product);
  const priceText = formatBDTPlain(effectivePrice);
  const shareUrl = buildProductShareUrl(origin, product, allProducts);
  const imageUrl = resolveProductOgImageUrl(origin, product, defaultOgImage);

  const rawTitle = product.seoTitle?.trim();
  const title = rawTitle
    ? rawTitle.includes('৳')
      ? rawTitle
      : `${rawTitle} — ${priceText}`
    : `${product.name} — ${priceText} | ${shopName}`;

  const rawDesc =
    product.seoDescription?.trim() ||
    product.description?.trim() ||
    `Buy ${product.name} (${product.brand}) from ${shopName}${product.warrantyPeriod ? ` with ${product.warrantyPeriod}` : ''}.`;

  const description = rawDesc.includes('৳')
    ? rawDesc
    : `Price: ${priceText} · ${rawDesc}`;

  return {
    title,
    description,
    imageUrl,
    shareUrl,
    priceAmount: String(effectivePrice),
    priceFormatted: priceText,
    availability: (product.stock ?? 0) > 0 ? 'in stock' : 'out of stock',
  };
}

export interface ProductJsonLdRatingStats {
  ratingValue: number;
  reviewCount: number;
}

export function buildProductJsonLd(params: {
  origin: string;
  product: ShareableProductLike & { model?: string };
  allProducts?: ShareableProductLike[];
  shopName?: string;
  defaultOgImage?: string;
  sku?: string;
  ratingStats?: ProductJsonLdRatingStats | null;
}): Record<string, unknown> {
  const {
    origin,
    product,
    allProducts = [],
    shopName = 'Best Laptop BD',
    defaultOgImage = '/assets/images/hero-desk-laptop.jpg',
    sku,
    ratingStats,
  } = params;
  const og = buildProductOgMetadata(origin, product, allProducts, shopName, defaultOgImage);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const galleryUrls = [
    og.imageUrl,
    ...(product.galleryImages ?? []).map((src) => {
      const trimmed = (src || '').trim();
      if (!trimmed || /^data:image\//i.test(trimmed)) return '';
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
      return `${cleanOrigin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }),
  ].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: og.description,
    image: galleryUrls.length > 1 ? galleryUrls : og.imageUrl || undefined,
    brand: {
      '@type': 'Brand',
      name: product.brand,
    },
    sku: sku || product.productCode || product.model || product.id,
    url: og.shareUrl,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'BDT',
      price: Number(og.priceAmount),
      availability:
        (product.stock ?? 0) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
  };

  if (ratingStats && ratingStats.reviewCount > 0 && ratingStats.ratingValue > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(ratingStats.ratingValue.toFixed(1)),
      reviewCount: ratingStats.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return schema;
}
