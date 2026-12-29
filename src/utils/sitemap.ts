import { Product } from '../types/store';
import { buildUniqueProductSlug } from './productShare';

export function buildProductSlug(product: Product, allProducts?: Product[]): string {
  return buildUniqueProductSlug(product, allProducts);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function normalizeSiteOrigin(rawUrl?: string): string {
  const fallback =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://bestlaptopbd.com';
  const trimmed = rawUrl?.trim();
  if (!trimmed) return fallback;
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

export function generateSitemapXml(
  origin: string,
  products: Product[],
  extraPaths: string[] = []
): string {
  const base = normalizeSiteOrigin(origin);
  const today = new Date().toISOString().split('T')[0];

  const seenLocs = new Set<string>();
  const urls: string[] = [];

  const addUrl = (loc: string, lastMod: string, changefreq: string, priority: string) => {
    if (seenLocs.has(loc)) return;
    seenLocs.add(loc);
    urls.push(
      `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastMod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
    );
  };

  addUrl(`${base}/`, today, 'daily', '1.0');

  for (const rawPath of extraPaths) {
    const clean = rawPath.trim();
    if (!clean || clean === '/') continue;
    const full = /^https?:\/\//i.test(clean)
      ? clean
      : `${base}${clean.startsWith('/') ? clean : `/${clean}`}`;
    addUrl(full, today, 'weekly', '0.7');
  }

  for (const product of products) {
    if (product.isActive === false) continue;
    const slug = buildProductSlug(product, products);
    const lastMod = (product.updatedAt || product.createdAt || today).split('T')[0];
    addUrl(`${base}/?product=${encodeURIComponent(slug)}`, lastMod, 'weekly', '0.8');
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function generateRobotsTxt(origin: string, allowIndex = true): string {
  const base = normalizeSiteOrigin(origin);
  if (!allowIndex) {
    return [
      'User-agent: *',
      'Disallow: /',
      '',
      `Sitemap: ${base}/sitemap.xml`,
      '',
    ].join('\n');
  }
  return [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
