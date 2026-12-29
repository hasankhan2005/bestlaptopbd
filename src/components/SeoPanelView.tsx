import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Route,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PageSeoOverride,
  Product,
  SeoRedirectRule,
  SiteSeoConfig,
} from '../types/store';
import { createDefaultSiteSeoConfig } from '../data/seedData';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../utils/format';
import { uploadStoreImageWithFallback } from '../utils/firebaseStorage';
import {
  downloadTextFile,
  generateRobotsTxt,
  generateSitemapXml,
  normalizeSiteOrigin,
} from '../utils/sitemap';
import { buildProductJsonLd } from '../utils/productShare';

type SeoMarketingTab =
  | 'general'
  | 'pages'
  | 'social'
  | 'sitemap'
  | 'schema'
  | 'tracking'
  | 'redirects';

interface StorefrontPageMeta {
  id: string;
  label: string;
  path: string;
  category: string;
  defaultTitle: string;
  defaultDesc: string;
  defaultKeyword: string;
  defaultSlug: string;
}

const DEFAULT_STOREFRONT_PAGES: StorefrontPageMeta[] = [
  {
    id: 'home',
    label: 'Home Page',
    path: '/',
    category: 'Storefront Home',
    defaultTitle: 'Best Laptop BD — Authentic Laptops & Computer Shop',
    defaultDesc:
      'Shop authentic ASUS, Lenovo, HP, Dell laptops, NVMe SSDs, routers, and computer accessories at Best Laptop BD with official warranty.',
    defaultKeyword: 'Best Laptop BD, Laptop price in Bangladesh, Authentic laptops Dhaka',
    defaultSlug: 'home',
  },
  {
    id: 'laptops',
    label: 'Laptops Category',
    path: '/?category=Laptops',
    category: 'Laptops',
    defaultTitle: 'Laptops Price in Bangladesh | Best Laptop BD',
    defaultDesc:
      'Explore brand new ASUS, Lenovo, HP, and Dell laptops in Bangladesh with official warranty and nationwide delivery.',
    defaultKeyword: 'Laptop price in Bangladesh, ASUS Lenovo HP Dell laptop BD',
    defaultSlug: 'laptops',
  },
  {
    id: 'desktops',
    label: 'Desktop & Components',
    path: '/?category=Desktop%20%26%20Components',
    category: 'Desktop & Components',
    defaultTitle: 'Desktop PC & Components Price in BD | Best Laptop BD',
    defaultDesc:
      'Shop reliable desktop PCs, RAM, NVMe SSD storage, and PC hardware components at competitive prices in Bangladesh.',
    defaultKeyword: 'Desktop PC BD, NVMe SSD price in Bangladesh, Computer components',
    defaultSlug: 'desktop-components',
  },
  {
    id: 'accessories',
    label: 'Accessories Category',
    path: '/?category=Accessories',
    category: 'Accessories',
    defaultTitle: 'Laptop & Computer Accessories in BD | Best Laptop BD',
    defaultDesc:
      'Browse laptop bags, cooling pads, USB-C hubs, wireless mice, chargers, and genuine computer accessories across Bangladesh.',
    defaultKeyword: 'Laptop accessories BD, USB-C hub, wireless mouse, laptop cooler',
    defaultSlug: 'accessories',
  },
  {
    id: 'networking',
    label: 'Networking & Storage',
    path: '/?category=Networking',
    category: 'Networking',
    defaultTitle: 'Wi-Fi Routers, Networking & Storage | Best Laptop BD',
    defaultDesc:
      'Buy dual-band Gigabit Wi-Fi routers, portable storage drives, and high-speed SSD upgrades with genuine brand warranty.',
    defaultKeyword: 'TP-Link router price BD, Gigabit Wi-Fi router Bangladesh, SSD storage',
    defaultSlug: 'networking',
  },
  {
    id: 'blog',
    label: 'Store Blog & Buying Guides',
    path: '/#blog',
    category: 'Blog',
    defaultTitle: 'Laptop Buying Guides & Tech Tips | Best Laptop BD',
    defaultDesc:
      'Read practical laptop buying guides, SSD & RAM upgrade tutorials, and maintenance tips curated by Best Laptop BD.',
    defaultKeyword: 'Laptop buying guide Bangladesh, SSD upgrade tips, tech blog BD',
    defaultSlug: 'blog',
  },
];

function slugifyText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function buildAutoSeoForProduct(product: Product, shopName: string) {
  const baseTitle = `${product.name} Price in BD | ${shopName}`;
  const seoTitle =
    baseTitle.length <= 60
      ? baseTitle
      : `${product.name.slice(0, 42).trim()} | ${shopName}`.slice(0, 60);

  const specBits = [
    product.processor,
    product.ram,
    product.ssd,
    product.displaySize,
  ]
    .filter(Boolean)
    .slice(0, 3)
    .join(', ');

  const rawDesc = `Buy ${product.name} (${product.brand}) at ${formatBDT(
    product.sellingPrice
  )} from ${shopName}.${specBits ? ` Specs: ${specBits}.` : ''} ${
    product.warrantyPeriod
  }. Fast delivery in Bangladesh.`;
  const seoDescription = rawDesc.slice(0, 160);

  const seoKeywords = [
    product.name,
    product.brand,
    `${product.brand} price in Bangladesh`,
  ]
    .filter(Boolean)
    .slice(0, 3)
    .join(', ');

  const seoSlug = slugifyText(`${product.brand}-${product.name}`);

  return {
    seoTitle,
    seoDescription,
    seoKeywords,
    seoSlug,
  };
}

function isProductSeoOptimized(product: Product): boolean {
  return Boolean(
    product.seoTitle?.trim() &&
      product.seoDescription?.trim() &&
      product.seoSlug?.trim()
  );
}

function isPageSeoOptimized(
  page: StorefrontPageMeta,
  overrides?: Record<string, PageSeoOverride>
): boolean {
  const ov = overrides?.[page.id];
  return Boolean(ov?.metaTitle?.trim() && ov?.metaDescription?.trim());
}

function isRealGa4Id(id?: string): boolean {
  const v = (id ?? '').trim();
  return /^G-[A-Z0-9]{6,}$/i.test(v) && v.toUpperCase() !== 'G-XXXXXXXXXX';
}

function isRealPixelId(id?: string): boolean {
  const v = (id ?? '').trim();
  return /^\d{8,20}$/.test(v) && v !== '123456789012345';
}

function normalizeVerificationToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  if (match && match[1]) return match[1].trim();
  return trimmed;
}

function normalizePathRule(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return clean.startsWith('/') ? clean : `/${clean}`;
}

function LengthBadge({
  length,
  min,
  max,
}: {
  length: number;
  min: number;
  max: number;
}) {
  const optimal = length >= min && length <= max;
  const tooLong = length > max;
  return (
    <span
      className={`text-[11px] font-mono-num font-semibold ${
        optimal
          ? 'text-emerald-700'
          : tooLong
          ? 'text-red-600'
          : 'text-slate-500'
      }`}
    >
      {length} / {max} chars {optimal ? '· Optimal' : tooLong ? '· Too long' : ''}
    </span>
  );
}

export function SeoPanelView() {
  const {
    state,
    updateSiteSeo,
    updateProduct,
    getApiAuthHeader,
    isFirebaseAdmin,
    notify,
  } = useStore();
  const { products, settings } = state;

  const uploadSeoAsset = async (file: File, maxDim = 960): Promise<string> => {
    const authHeader = await getApiAuthHeader();
    const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
    return uploadStoreImageWithFallback(file, 'banners', {
      maxDim,
      quality: 0.86,
      authToken: token,
      preferFirebaseStorage: isFirebaseAdmin,
    });
  };

  const [subTab, setSubTab] = useState<SeoMarketingTab>('general');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Master site SEO configuration draft
  const [siteDraft, setSiteDraftRaw] = useState<SiteSeoConfig>(() => ({
    ...createDefaultSiteSeoConfig(),
    ...(state.siteSeo ?? {}),
  }));
  const siteDraftDirtyRef = useRef(false);
  const lastSyncedSiteSeoJsonRef = useRef<string>(
    state.siteSeo ? JSON.stringify(state.siteSeo) : ''
  );
  const setSiteDraft: React.Dispatch<React.SetStateAction<SiteSeoConfig>> = (updater) => {
    siteDraftDirtyRef.current = true;
    setSiteDraftRaw(updater);
  };

  useEffect(() => {
    if (!state.siteSeo) return;
    const incomingJson = JSON.stringify(state.siteSeo);
    if (incomingJson === lastSyncedSiteSeoJsonRef.current) return;
    if (siteDraftDirtyRef.current) return;
    lastSyncedSiteSeoJsonRef.current = incomingJson;
    setSiteDraftRaw({
      ...createDefaultSiteSeoConfig(),
      ...state.siteSeo,
    });
  }, [state.siteSeo]);

  const displayShopName =
    siteDraft.siteName?.trim() || settings.shopName || 'Best Laptop BD';

  const previewOrigin = useMemo(
    () =>
      normalizeSiteOrigin(
        siteDraft.siteUrl ||
          (typeof window !== 'undefined' ? window.location.origin : '')
      ),
    [siteDraft.siteUrl]
  );

  // Unified Pages + Products selection state (Tab 2: Pages SEO)
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pages' | 'products'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'missing' | 'ready'>('all');
  const [selectedItemKey, setSelectedItemKey] = useState<string>(
    () => (products[0] ? `product:${products[0].id}` : 'page:home')
  );

  const [editTitle, setEditTitleRaw] = useState('');
  const [editDesc, setEditDescRaw] = useState('');
  const [editKeyword, setEditKeywordRaw] = useState('');
  const [editSlug, setEditSlugRaw] = useState('');
  const [editOgImage, setEditOgImageRaw] = useState('');
  const itemSeoDirtyRef = useRef(false);
  const loadedSelectionKeyRef = useRef<string>('');
  const setEditTitle = (v: string) => {
    itemSeoDirtyRef.current = true;
    setEditTitleRaw(v);
  };
  const setEditDesc = (v: string) => {
    itemSeoDirtyRef.current = true;
    setEditDescRaw(v);
  };
  const setEditKeyword = (v: string) => {
    itemSeoDirtyRef.current = true;
    setEditKeywordRaw(v);
  };
  const setEditSlug = (v: string) => {
    itemSeoDirtyRef.current = true;
    setEditSlugRaw(v);
  };
  const setEditOgImage = (v: string) => {
    itemSeoDirtyRef.current = true;
    setEditOgImageRaw(v);
  };
  const [aiLoading, setAiLoading] = useState(false);

  // Selected entity resolution
  const selectedPageMeta = useMemo(() => {
    if (!selectedItemKey.startsWith('page:')) return null;
    const id = selectedItemKey.slice('page:'.length);
    return DEFAULT_STOREFRONT_PAGES.find((p) => p.id === id) ?? null;
  }, [selectedItemKey]);

  const selectedProduct = useMemo(() => {
    if (!selectedItemKey.startsWith('product:')) return null;
    const id = selectedItemKey.slice('product:'.length);
    return products.find((p) => p.id === id) ?? null;
  }, [selectedItemKey, products]);

  // Keep valid selection if items change
  useEffect(() => {
    if (!selectedPageMeta && !selectedProduct) {
      if (products[0]) {
        setSelectedItemKey(`product:${products[0].id}`);
      } else {
        setSelectedItemKey('page:home');
      }
    }
  }, [selectedPageMeta, selectedProduct, products]);

  // Populate editor inputs ONLY when selection key switches (or when clean)
  useEffect(() => {
    const selectionChanged = loadedSelectionKeyRef.current !== selectedItemKey;
    if (!selectionChanged && itemSeoDirtyRef.current) {
      return;
    }
    if (selectionChanged) {
      loadedSelectionKeyRef.current = selectedItemKey;
      itemSeoDirtyRef.current = false;
    }
    if (selectedPageMeta) {
      const existing = siteDraft.pageSeoOverrides?.[selectedPageMeta.id];
      const homeDefaults =
        selectedPageMeta.id === 'home'
          ? {
              title: siteDraft.metaTitle,
              desc: siteDraft.metaDescription,
              keyword: siteDraft.metaKeywords,
            }
          : null;
      setEditTitleRaw(existing?.metaTitle ?? homeDefaults?.title ?? '');
      setEditDescRaw(existing?.metaDescription ?? homeDefaults?.desc ?? '');
      setEditKeywordRaw(existing?.focusKeyword ?? homeDefaults?.keyword ?? '');
      setEditSlugRaw(existing?.slug ?? selectedPageMeta.defaultSlug);
      setEditOgImageRaw('');
      return;
    }
    if (selectedProduct) {
      setEditTitleRaw(selectedProduct.seoTitle ?? '');
      setEditDescRaw(selectedProduct.seoDescription ?? '');
      setEditKeywordRaw(selectedProduct.seoKeywords ?? '');
      setEditSlugRaw(
        selectedProduct.seoSlug ??
          slugifyText(`${selectedProduct.brand}-${selectedProduct.name}`)
      );
      setEditOgImageRaw(selectedProduct.ogImageUrl ?? '');
    }
  }, [
    selectedItemKey,
    selectedPageMeta,
    selectedProduct,
    siteDraft.pageSeoOverrides,
    siteDraft.metaTitle,
    siteDraft.metaDescription,
    siteDraft.metaKeywords,
  ]);

  const seoStats = useMemo(() => {
    const prodReady = products.filter(isProductSeoOptimized).length;
    const pagesReady = DEFAULT_STOREFRONT_PAGES.filter((p) =>
      isPageSeoOptimized(p, siteDraft.pageSeoOverrides)
    ).length;
    const total = products.length + DEFAULT_STOREFRONT_PAGES.length;
    const ready = prodReady + pagesReady;
    return {
      total,
      ready,
      missing: total - ready,
      productsCount: products.length,
      pagesCount: DEFAULT_STOREFRONT_PAGES.length,
    };
  }, [products, siteDraft.pageSeoOverrides]);

  const filteredListItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items: Array<
      | { kind: 'page'; key: string; page: StorefrontPageMeta; ready: boolean }
      | { kind: 'product'; key: string; product: Product; ready: boolean }
    > = [];

    if (typeFilter === 'all' || typeFilter === 'pages') {
      for (const page of DEFAULT_STOREFRONT_PAGES) {
        const ready = isPageSeoOptimized(page, siteDraft.pageSeoOverrides);
        if (statusFilter === 'missing' && ready) continue;
        if (statusFilter === 'ready' && !ready) continue;
        if (
          q &&
          !page.label.toLowerCase().includes(q) &&
          !page.path.toLowerCase().includes(q) &&
          !page.category.toLowerCase().includes(q)
        ) {
          continue;
        }
        items.push({ kind: 'page', key: `page:${page.id}`, page, ready });
      }
    }

    if (typeFilter === 'all' || typeFilter === 'products') {
      for (const product of products) {
        const ready = isProductSeoOptimized(product);
        if (statusFilter === 'missing' && ready) continue;
        if (statusFilter === 'ready' && !ready) continue;
        if (
          q &&
          !product.name.toLowerCase().includes(q) &&
          !product.brand.toLowerCase().includes(q) &&
          !product.category.toLowerCase().includes(q) &&
          !(product.productCode ?? '').toLowerCase().includes(q)
        ) {
          continue;
        }
        items.push({
          kind: 'product',
          key: `product:${product.id}`,
          product,
          ready,
        });
      }
    }

    return items;
  }, [
    searchQuery,
    typeFilter,
    statusFilter,
    products,
    siteDraft.pageSeoOverrides,
  ]);

  // Handlers
  const persistSiteSeo = (next: SiteSeoConfig, message?: string) => {
    setSiteDraftRaw(next);
    siteDraftDirtyRef.current = false;
    lastSyncedSiteSeoJsonRef.current = JSON.stringify(next);
    updateSiteSeo(next);
    if (message) {
      notify(message, 'success');
    }
  };

  const handleSaveSiteForm = (e: React.FormEvent, message?: string) => {
    e.preventDefault();
    persistSiteSeo(siteDraft, message);
  };

  const handleSavePageOrProductSeo = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPageMeta) {
      const cleanSlug =
        slugifyText(editSlug) || selectedPageMeta.defaultSlug;
      const override: PageSeoOverride = {
        id: selectedPageMeta.id,
        label: selectedPageMeta.label,
        path: selectedPageMeta.path,
        metaTitle: editTitle.trim(),
        metaDescription: editDesc.trim(),
        focusKeyword: editKeyword.trim() || undefined,
        slug: cleanSlug,
      };
      const nextOverrides: Record<string, PageSeoOverride> = {
        ...(siteDraft.pageSeoOverrides ?? {}),
        [selectedPageMeta.id]: override,
      };
      const nextDraft: SiteSeoConfig = {
        ...siteDraft,
        pageSeoOverrides: nextOverrides,
        ...(selectedPageMeta.id === 'home' && editTitle.trim()
          ? { metaTitle: editTitle.trim() }
          : {}),
        ...(selectedPageMeta.id === 'home' && editDesc.trim()
          ? { metaDescription: editDesc.trim() }
          : {}),
      };
      itemSeoDirtyRef.current = false;
      persistSiteSeo(
        nextDraft,
        `Saved SEO settings for "${selectedPageMeta.label}".`
      );
      return;
    }

    if (selectedProduct) {
      itemSeoDirtyRef.current = false;
      updateProduct(selectedProduct.id, {
        seoTitle: editTitle.trim() || undefined,
        seoDescription: editDesc.trim() || undefined,
        seoKeywords: editKeyword.trim() || undefined,
        seoSlug: editSlug.trim()
          ? slugifyText(editSlug)
          : slugifyText(`${selectedProduct.brand}-${selectedProduct.name}`),
        ogImageUrl: editOgImage.trim() || undefined,
      });
    }
  };

  const handleAiSuggest = async () => {
    if (!selectedPageMeta && !selectedProduct) return;
    setAiLoading(true);
    try {
      const authHeader = await getApiAuthHeader();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authHeader) {
        headers.Authorization = authHeader;
      }

      const payload = selectedProduct
        ? {
            itemType: 'product',
            name: selectedProduct.name,
            brand: selectedProduct.brand,
            category: selectedProduct.category,
            processor: selectedProduct.processor ?? '',
            ram: selectedProduct.ram ?? '',
            ssd: selectedProduct.ssd ?? '',
            displaySize: selectedProduct.displaySize ?? '',
            display: selectedProduct.display ?? '',
            graphics: selectedProduct.graphics ?? '',
            warrantyPeriod: selectedProduct.warrantyPeriod ?? '',
            sellingPrice: selectedProduct.sellingPrice,
            shopName: displayShopName,
            path: `/?product=${editSlug || selectedProduct.id}`,
          }
        : {
            itemType: 'page',
            name: selectedPageMeta?.label ?? '',
            category: selectedPageMeta?.category ?? '',
            shopName: displayShopName,
            path: selectedPageMeta?.path ?? '/',
          };

      const res = await fetch('/api/ai/seo-suggest', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        metaTitle?: string;
        metaDescription?: string;
        focusKeyword?: string;
        urlSlug?: string;
      };

      if (!res.ok || !json.ok || !json.metaTitle) {
        notify(
          json.error || 'Could not generate AI SEO suggestions right now.',
          'error'
        );
        return;
      }

      setEditTitle(json.metaTitle);
      setEditDesc(json.metaDescription ?? '');
      setEditKeyword(json.focusKeyword ?? '');
      if (json.urlSlug) {
        setEditSlug(json.urlSlug);
      }
      notify(
        'AI SEO suggestion generated! Review and click Save to apply.',
        'success'
      );
    } catch {
      notify('Network error while contacting AI SEO service.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAutoGenerateAllMissingProducts = () => {
    let updatedCount = 0;
    for (const p of products) {
      if (!isProductSeoOptimized(p)) {
        const gen = buildAutoSeoForProduct(p, displayShopName);
        updateProduct(p.id, {
          seoTitle: p.seoTitle?.trim() || gen.seoTitle,
          seoDescription: p.seoDescription?.trim() || gen.seoDescription,
          seoKeywords: p.seoKeywords?.trim() || gen.seoKeywords,
          seoSlug: p.seoSlug?.trim() || gen.seoSlug,
        });
        updatedCount++;
      }
    }
    if (updatedCount === 0) {
      notify('All products already have SEO metadata configured!', 'info');
    } else {
      notify(
        `Auto-generated SEO metadata for ${updatedCount} product(s)!`,
        'success'
      );
    }
  };

  const handleCopyText = (key: string, value: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).then(() => {
        setCopiedKey(key);
        notify(`${label} copied to clipboard!`);
        window.setTimeout(() => setCopiedKey(null), 1800);
      });
    } else {
      notify('Clipboard unavailable in this browser.', 'error');
    }
  };

  // Tab 4: Sitemap & Robots derived values
  const extraPagePaths = useMemo(() => {
    const paths = new Set<string>();
    for (const page of DEFAULT_STOREFRONT_PAGES) {
      if (page.path && page.path !== '/' && !page.path.includes('#')) {
        paths.add(page.path);
      }
    }
    const overrides = siteDraft.pageSeoOverrides ?? {};
    for (const ov of Object.values(overrides)) {
      if (ov?.path && ov.path !== '/' && !ov.path.includes('#')) {
        paths.add(ov.path);
      }
    }
    return Array.from(paths);
  }, [siteDraft.pageSeoOverrides]);

  const sitemapXml = useMemo(
    () => generateSitemapXml(previewOrigin, products, extraPagePaths),
    [previewOrigin, products, extraPagePaths]
  );

  const sitemapUrlCount = useMemo(
    () => (sitemapXml.match(/<url>/g) || []).length,
    [sitemapXml]
  );

  const defaultRobotsContent = useMemo(
    () => generateRobotsTxt(previewOrigin, siteDraft.robotsIndex),
    [previewOrigin, siteDraft.robotsIndex]
  );

  const robotsEditorValue = siteDraft.robotsTxt ?? defaultRobotsContent;

  const handleRegenerateSitemap = () => {
    const nowIso = new Date().toISOString();
    const next: SiteSeoConfig = {
      ...siteDraft,
      sitemapLastGeneratedAt: nowIso,
      sitemapUrlCount,
    };
    persistSiteSeo(
      next,
      `Sitemap regenerated cleanly (${sitemapUrlCount} URLs indexed).`
    );
  };

  // Tab 5: Schema JSON-LD previews
  const [schemaSampleProductId, setSchemaSampleProductId] = useState<string>(
    () => products[0]?.id ?? ''
  );

  const schemaSampleProduct = useMemo(
    () =>
      products.find((p) => p.id === schemaSampleProductId) ??
      products[0] ??
      null,
    [products, schemaSampleProductId]
  );

  const productJsonLd = useMemo(() => {
    if (!schemaSampleProduct) return null;
    const approved = (state.reviews ?? []).filter(
      (r) => r.productId === schemaSampleProduct.id && r.status === 'approved'
    );
    const ratings =
      approved.length > 0
        ? approved.map((r) => r.rating)
        : (schemaSampleProduct.reviews ?? []).map((r) => r.rating);
    const validRatings = ratings.filter(
      (n) => Number.isFinite(n) && n >= 1 && n <= 5
    );
    const ratingStats =
      validRatings.length > 0
        ? {
            ratingValue:
              validRatings.reduce((acc, n) => acc + n, 0) / validRatings.length,
            reviewCount: validRatings.length,
          }
        : null;
    return buildProductJsonLd({
      origin: previewOrigin,
      product: schemaSampleProduct,
      allProducts: products,
      shopName: displayShopName,
      defaultOgImage:
        siteDraft.ogImageUrl || '/assets/images/hero-desk-laptop.jpg',
      sku:
        schemaSampleProduct.productCode ||
        schemaSampleProduct.model ||
        schemaSampleProduct.id,
      ratingStats,
    });
  }, [
    schemaSampleProduct,
    state.reviews,
    products,
    displayShopName,
    siteDraft.ogImageUrl,
    previewOrigin,
  ]);

  const localBusinessJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': ['ComputerStore', 'LocalBusiness'],
      name: displayShopName,
      description: siteDraft.metaDescription,
      url: previewOrigin,
      telephone: settings.phone,
      openingHours:
        siteDraft.schemaOpeningHours?.trim() || 'Mo-Su 10:00-20:00',
      address: {
        '@type': 'PostalAddress',
        streetAddress: settings.address,
        addressCountry: 'BD',
      },
    }),
    [
      displayShopName,
      siteDraft.metaDescription,
      siteDraft.schemaOpeningHours,
      previewOrigin,
      settings.phone,
      settings.address,
    ]
  );

  // Tab 6: Tracking snippets
  const ga4DisplayId = (siteDraft.googleAnalyticsId ?? '').trim() || 'G-XXXXXXXXXX';
  const fbPixelDisplayId =
    (siteDraft.facebookPixelId ?? '').trim() || '123456789012345';
  const gscToken = normalizeVerificationToken(
    siteDraft.googleSearchConsoleCode ?? ''
  );

  const ga4Snippet = useMemo(
    () =>
      `<!-- Google Analytics (GA4) - Storefront Only -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=${ga4DisplayId}"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', '${ga4DisplayId}');\n</script>`,
    [ga4DisplayId]
  );

  const fbPixelSnippet = useMemo(
    () =>
      `<!-- Facebook / Meta Pixel - Storefront Only -->\n<script>\n  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?\n  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;\n  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;\n  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,\n  document,'script','https://connect.facebook.net/en_US/fbevents.js');\n  fbq('init', '${fbPixelDisplayId}');\n  fbq('track', 'PageView');\n</script>`,
    [fbPixelDisplayId]
  );

  const ga4Active = Boolean(
    siteDraft.enableGa4 && isRealGa4Id(siteDraft.googleAnalyticsId)
  );
  const pixelActive = Boolean(
    siteDraft.enableFbPixel && isRealPixelId(siteDraft.facebookPixelId)
  );
  const gscActive = Boolean(gscToken);

  // Tab 7: Redirects state
  const [newFromPath, setNewFromPath] = useState('');
  const [newToPath, setNewToPath] = useState('');

  const handleAddRedirect = (e: React.FormEvent) => {
    e.preventDefault();
    const fromNorm = normalizePathRule(newFromPath);
    const toNorm = normalizePathRule(newToPath);
    if (!fromNorm || !toNorm) {
      notify('Please enter both an Old URL path and a New URL target.', 'error');
      return;
    }
    if (fromNorm.startsWith('http')) {
      notify('Old URL should be a relative path like /old-offer', 'error');
      return;
    }
    if (fromNorm.toLowerCase() === '/admin' || fromNorm.toLowerCase().startsWith('/admin/')) {
      notify('Admin routes cannot be overridden by redirects.', 'error');
      return;
    }
    if (fromNorm.toLowerCase() === toNorm.toLowerCase()) {
      notify('Old path and new target cannot be identical.', 'error');
      return;
    }
    const existing = siteDraft.redirects ?? [];
    if (existing.some((r) => r.fromPath.toLowerCase() === fromNorm.toLowerCase())) {
      notify(`A redirect rule for "${fromNorm}" already exists.`, 'error');
      return;
    }
    const rule: SeoRedirectRule = {
      id: `redir_${Date.now().toString(36)}`,
      fromPath: fromNorm,
      toPath: toNorm,
      statusCode: 301,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const next: SiteSeoConfig = {
      ...siteDraft,
      redirects: [rule, ...existing],
    };
    setNewFromPath('');
    setNewToPath('');
    persistSiteSeo(next, `Added 301 redirect: ${fromNorm} -> ${toNorm}`);
  };

  const handleToggleRedirect = (ruleId: string) => {
    const nextList = (siteDraft.redirects ?? []).map((r) =>
      r.id === ruleId ? { ...r, active: !r.active } : r
    );
    persistSiteSeo(
      { ...siteDraft, redirects: nextList },
      'Redirect rule status updated.'
    );
  };

  const handleDeleteRedirect = (ruleId: string) => {
    const nextList = (siteDraft.redirects ?? []).filter((r) => r.id !== ruleId);
    persistSiteSeo(
      { ...siteDraft, redirects: nextList },
      'Redirect rule deleted.'
    );
  };

  const TABS: Array<{
    id: SeoMarketingTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'general', label: 'General', icon: Globe },
    { id: 'pages', label: 'Pages SEO', icon: FileText },
    { id: 'social', label: 'Social Share', icon: Share2 },
    { id: 'sitemap', label: 'Sitemap & Robots', icon: FileCode2 },
    { id: 'schema', label: 'Schema', icon: Code2 },
    { id: 'tracking', label: 'Tracking', icon: Activity },
    { id: 'redirects', label: 'Redirects', icon: Route },
  ];

  // Google Search Preview computed strings for Tab 2
  const previewUrlString = selectedProduct
    ? `${previewOrigin}/?product=${editSlug || slugifyText(`${selectedProduct.brand}-${selectedProduct.name}`)}`
    : `${previewOrigin}${selectedPageMeta?.path || '/'}`;
  const previewTitleString =
    editTitle.trim() ||
    (selectedProduct
      ? `${selectedProduct.name} | ${displayShopName}`
      : selectedPageMeta?.defaultTitle || displayShopName);
  const previewDescString =
    editDesc.trim() ||
    (selectedProduct
      ? selectedProduct.description ||
        `Buy ${selectedProduct.name} at ${formatBDT(selectedProduct.sellingPrice)} from ${displayShopName}.`
      : selectedPageMeta?.defaultDesc || siteDraft.metaDescription);

  const socialPreviewTitle =
    siteDraft.ogTitle?.trim() || siteDraft.metaTitle || displayShopName;
  const socialPreviewDesc =
    siteDraft.ogDescription?.trim() || siteDraft.metaDescription;
  const socialPreviewImage =
    siteDraft.ogImageUrl?.trim() || '/assets/images/hero-desk-laptop.jpg';
  const socialDomain = previewOrigin.replace(/^https?:\/\//i, '');

  return (
    <div className="space-y-5">
      {/* Top Header + 7-Tab Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#081621] text-white flex items-center justify-center shrink-0">
              <Search className="w-5 h-5 text-[#EF4A23]" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                SEO &amp; Marketing
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Manage site meta tags, AI-assisted page &amp; product SEO, Open Graph social previews, XML sitemaps, JSON-LD schema, storefront tracking &amp; 301 redirects.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {seoStats.ready}/{seoStats.total} Pages &amp; Products Ready
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold ${
                ga4Active
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              GA4: {ga4Active ? 'Active' : 'Off'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold ${
                pixelActive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              Pixel: {pixelActive ? 'Active' : 'Off'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold ${
                gscActive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              GSC: {gscActive ? 'Verified' : 'Unset'}
            </span>
          </div>
        </div>

        {/* 7-Tab Bar */}
        <div
          role="tablist"
          aria-label="SEO & Marketing sections"
          className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg overflow-x-auto"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#3749BB] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: GENERAL */}
      {subTab === 'general' && (
        <form
          onSubmit={(e) =>
            handleSaveSiteForm(e, 'General SEO settings saved successfully.')
          }
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        >
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                General Site Identity &amp; Default Metadata
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure your brand title, tagline, default search snippet, canonical domain, and browser favicon.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Site Name
                </label>
                <input
                  type="text"
                  required
                  value={siteDraft.siteName ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      siteName: e.target.value,
                    }))
                  }
                  placeholder="Best Laptop BD"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Site URL (Canonical Origin)
                </label>
                <input
                  type="url"
                  value={siteDraft.siteUrl ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      siteUrl: e.target.value,
                    }))
                  }
                  placeholder="https://bestlaptopbd.com"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tagline
              </label>
              <input
                type="text"
                value={siteDraft.tagline ?? ''}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    tagline: e.target.value,
                  }))
                }
                placeholder="Authentic Laptops & Computer Accessories in Bangladesh"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Default Meta Title
                </label>
                <LengthBadge
                  length={siteDraft.metaTitle.length}
                  min={30}
                  max={60}
                />
              </div>
              <input
                type="text"
                required
                value={siteDraft.metaTitle}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    metaTitle: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Default Meta Description
                </label>
                <LengthBadge
                  length={siteDraft.metaDescription.length}
                  min={120}
                  max={160}
                />
              </div>
              <textarea
                rows={3}
                required
                value={siteDraft.metaDescription}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    metaDescription: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Meta Keywords (Comma-separated)
              </label>
              <textarea
                rows={2}
                value={siteDraft.metaKeywords}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    metaKeywords: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            {/* Favicon Upload */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Favicon Upload (Browser Tab Icon)
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                  {siteDraft.faviconUrl ? (
                    <img
                      src={siteDraft.faviconUrl}
                      alt="Site favicon preview"
                      className="w-7 h-7 object-contain"
                    />
                  ) : (
                    <Globe className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                  <span>Upload Favicon</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void uploadSeoAsset(file, 256)
                        .then((url) => {
                          setSiteDraft((prev) => ({ ...prev, faviconUrl: url }));
                          notify('Favicon uploaded! Click Save General Settings to apply.');
                        })
                        .catch(() =>
                          notify('Could not process favicon image.', 'error')
                        );
                      e.target.value = '';
                    }}
                  />
                </label>
                <input
                  type="url"
                  value={siteDraft.faviconUrl ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      faviconUrl: e.target.value || undefined,
                    }))
                  }
                  placeholder="https://... or upload icon"
                  className="flex-1 min-w-[160px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                {siteDraft.faviconUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({ ...prev, faviconUrl: undefined }))
                    }
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="Clear favicon"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={siteDraft.robotsIndex}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    robotsIndex: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-[#3749BB] focus:ring-[#3749BB]"
              />
              <span className="text-xs font-semibold text-slate-700">
                Allow Search Engines to Index Site (robots: index, follow)
              </span>
            </label>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save General Settings</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Default Google Search Preview
              </p>
              <div className="flex items-center gap-2 pt-1">
                <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  {siteDraft.faviconUrl ? (
                    <img
                      src={siteDraft.faviconUrl}
                      alt=""
                      className="w-4 h-4 object-contain"
                    />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {displayShopName}
                  </p>
                  <p className="text-[11px] text-emerald-800 truncate">
                    {previewOrigin}/
                  </p>
                </div>
              </div>
              <p className="text-base font-semibold text-[#1a0dab] leading-snug">
                {siteDraft.metaTitle || displayShopName}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {siteDraft.metaDescription}
              </p>
            </div>

            {siteDraft.tagline && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Active Store Tagline
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {siteDraft.tagline}
                </p>
              </div>
            )}
          </div>
        </form>
      )}

      {/* TAB 2: PAGES SEO (Pages + Products with AI Suggest & Google Preview) */}
      {subTab === 'pages' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-slate-500">Storefront Pages:</span>{' '}
                <span className="font-mono-num font-bold text-slate-900">
                  {seoStats.pagesCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Products:</span>{' '}
                <span className="font-mono-num font-bold text-slate-900">
                  {seoStats.productsCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Optimized:</span>{' '}
                <span className="font-mono-num font-bold text-emerald-700">
                  {seoStats.ready}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Needs SEO:</span>{' '}
                <span className="font-mono-num font-bold text-[#EF4A23]">
                  {seoStats.missing}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAutoGenerateAllMissingProducts}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Fill Missing Products</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left List: Pages + Products */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-3 border-b border-slate-200 space-y-2.5 bg-slate-50">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search pages or products..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {(['all', 'pages', 'products'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        typeFilter === t
                          ? 'bg-[#3749BB] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {t === 'all' ? 'All Items' : t === 'pages' ? 'Pages' : 'Products'}
                    </button>
                  ))}
                  <span className="text-slate-300">|</span>
                  {(['all', 'missing', 'ready'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setStatusFilter(f)}
                      className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                        statusFilter === f
                          ? 'bg-[#081621] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {f === 'all' ? 'Any' : f === 'missing' ? 'Needs SEO' : 'Ready'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100">
                {filteredListItems.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No matching pages or products found.
                  </p>
                ) : (
                  filteredListItems.map((entry) => {
                    const isSelected = selectedItemKey === entry.key;
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => setSelectedItemKey(entry.key)}
                        className={`w-full p-3.5 text-left transition-colors flex items-start justify-between gap-2.5 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/80'
                            : 'hover:bg-slate-50 bg-white'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {entry.kind === 'page' ? (
                              <FileText className="w-3.5 h-3.5 text-[#3749BB] shrink-0" />
                            ) : (
                              <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <p
                              className={`text-xs font-bold leading-snug line-clamp-1 ${
                                isSelected ? 'text-[#3749BB]' : 'text-slate-900'
                              }`}
                            >
                              {entry.kind === 'page'
                                ? entry.page.label
                                : entry.product.name}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate pl-5">
                            {entry.kind === 'page'
                              ? entry.page.path
                              : `${entry.product.brand} · ${formatBDT(
                                  entry.product.sellingPrice
                                )}`}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                            entry.ready
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {entry.ready ? 'Ready' : 'Needs SEO'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Editor */}
            <div className="lg:col-span-7 space-y-4">
              {selectedPageMeta || selectedProduct ? (
                <form
                  onSubmit={handleSavePageOrProductSeo}
                  className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {selectedPageMeta
                          ? 'Editing Storefront Page SEO'
                          : 'Editing Product SEO'}
                      </p>
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {selectedPageMeta
                          ? selectedPageMeta.label
                          : selectedProduct?.name}
                      </h2>
                    </div>

                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleAiSuggest()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#081621] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EF4A23]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#EF4A23]" />
                      )}
                      <span>{aiLoading ? 'Generating...' : 'AI Suggest'}</span>
                    </button>
                  </div>

                  {/* Live Google Search Result Preview */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Google Search Result Preview
                    </p>
                    <p className="text-xs text-emerald-800 truncate">
                      {previewUrlString}
                    </p>
                    <p className="text-base font-semibold text-[#1a0dab] leading-snug line-clamp-1">
                      {previewTitleString}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {previewDescString}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Meta Title
                        </label>
                        <LengthBadge
                          length={editTitle.length}
                          min={30}
                          max={60}
                        />
                      </div>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder={
                          selectedProduct
                            ? `${selectedProduct.name} Price in BD | ${displayShopName}`
                            : selectedPageMeta?.defaultTitle
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Meta Description
                        </label>
                        <LengthBadge
                          length={editDesc.length}
                          min={120}
                          max={160}
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Write a clear 120-160 character meta description with specs, price, warranty, and Bangladesh delivery..."
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Focus Keyword
                        </label>
                        <input
                          type="text"
                          value={editKeyword}
                          onChange={(e) => setEditKeyword(e.target.value)}
                          placeholder={
                            selectedProduct
                              ? `${selectedProduct.brand} ${selectedProduct.name}`
                              : selectedPageMeta?.defaultKeyword
                          }
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          URL Slug
                        </label>
                        <input
                          type="text"
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value)}
                          placeholder="asus-vivobook-15-x1504za"
                          className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                    </div>

                    {selectedProduct && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Social Share / OG Image (Optional)
                        </label>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                            <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                            <span>Upload WebP</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                void uploadSeoAsset(file)
                                  .then((url) => {
                                    setEditOgImage(url);
                                    notify('Product OG image uploaded!');
                                  })
                                  .catch(() =>
                                    notify('Could not process image.', 'error')
                                  );
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <input
                            type="url"
                            value={editOgImage}
                            onChange={(e) => setEditOgImage(e.target.value)}
                            placeholder="Optional custom OpenGraph image URL..."
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                          />
                          {editOgImage && (
                            <button
                              type="button"
                              onClick={() => setEditOgImage('')}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Clear image"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {selectedPageMeta ? 'Save Page SEO' : 'Save Product SEO'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                  Select a page or product from the list to edit SEO metadata.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SOCIAL SHARE (Facebook + WhatsApp OpenGraph Previews) */}
      {subTab === 'social' && (
        <form
          onSubmit={(e) =>
            handleSaveSiteForm(e, 'Social Share & Open Graph settings saved.')
          }
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        >
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Open Graph Social Share Defaults
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize the image, title, and description shown when your store link is shared on Facebook and WhatsApp.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default Share Image (Recommended 1200×630 WebP/JPG)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                  <span>Upload Share Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void uploadSeoAsset(file, 1200)
                        .then((url) => {
                          setSiteDraft((prev) => ({ ...prev, ogImageUrl: url }));
                          notify('Social share image uploaded!');
                        })
                        .catch(() =>
                          notify('Could not process share image.', 'error')
                        );
                      e.target.value = '';
                    }}
                  />
                </label>
                <input
                  type="url"
                  value={siteDraft.ogImageUrl ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      ogImageUrl: e.target.value || undefined,
                    }))
                  }
                  placeholder="https://... or upload image"
                  className="flex-1 min-w-[180px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                {siteDraft.ogImageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({ ...prev, ogImageUrl: undefined }))
                    }
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="Clear share image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Social Share Title (og:title)
                </label>
                <LengthBadge
                  length={(siteDraft.ogTitle ?? '').length}
                  min={25}
                  max={65}
                />
              </div>
              <input
                type="text"
                value={siteDraft.ogTitle ?? ''}
                onChange={(e) =>
                  setSiteDraft((prev) => ({ ...prev, ogTitle: e.target.value }))
                }
                placeholder={siteDraft.metaTitle}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Social Share Description (og:description)
                </label>
                <LengthBadge
                  length={(siteDraft.ogDescription ?? '').length}
                  min={80}
                  max={160}
                />
              </div>
              <textarea
                rows={3}
                value={siteDraft.ogDescription ?? ''}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    ogDescription: e.target.value,
                  }))
                }
                placeholder={siteDraft.metaDescription}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Social Share</span>
              </button>
            </div>
          </div>

          {/* Right: Facebook + WhatsApp Link Previews */}
          <div className="lg:col-span-6 space-y-4">
            {/* Facebook Link Preview */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Facebook Post Link Preview
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#1877F2]">
                  Open Graph
                </span>
              </div>
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-[#f0f2f5]">
                <div className="aspect-[1.91/1] bg-slate-200 overflow-hidden">
                  <img
                    src={socialPreviewImage}
                    alt="Facebook OpenGraph preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3 bg-[#f2f3f5] border-t border-slate-200 space-y-0.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {socialDomain}
                  </p>
                  <p className="text-sm font-bold text-slate-900 line-clamp-1">
                    {socialPreviewTitle}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {socialPreviewDesc}
                  </p>
                </div>
              </div>
            </div>

            {/* WhatsApp Link Preview */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  WhatsApp Message Link Preview
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                  WhatsApp Rich Card
                </span>
              </div>
              <div className="rounded-xl bg-[#efeae2] p-3 sm:p-4">
                <div className="max-w-sm ml-auto rounded-lg bg-[#d9fdd3] p-2 shadow-sm border border-emerald-200/70 space-y-2">
                  <div className="flex items-stretch gap-2.5 rounded-md bg-black/5 overflow-hidden border-l-4 border-emerald-600 p-2">
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">
                        {socialPreviewTitle}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2">
                        {socialPreviewDesc}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {socialDomain}
                      </p>
                    </div>
                    <img
                      src={socialPreviewImage}
                      alt="WhatsApp preview thumbnail"
                      className="w-16 h-16 rounded object-cover shrink-0 bg-slate-200"
                    />
                  </div>
                  <p className="text-xs text-[#027eb5] underline truncate px-1">
                    {previewOrigin}/
                  </p>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 4: SITEMAP & ROBOTS */}
      {subTab === 'sitemap' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Sitemap XML Viewer + Regenerate */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FileCode2 className="w-4 h-4 text-[#3749BB]" />
                  <span>Auto-Generated sitemap.xml</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {sitemapUrlCount} live URL(s)
                  {siteDraft.sitemapLastGeneratedAt
                    ? ` · Regenerated ${new Date(
                        siteDraft.sitemapLastGeneratedAt
                      ).toLocaleString()}`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRegenerateSitemap}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText('sitemap', sitemapXml, 'sitemap.xml')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {copiedKey === 'sitemap' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      sitemapXml,
                      'sitemap.xml',
                      'application/xml;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span className="truncate font-mono-num">
                {previewOrigin}/sitemap.xml
              </span>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#3749BB] hover:underline shrink-0 ml-2"
              >
                <span>Open Live</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <pre className="rounded-lg bg-[#081621] text-slate-300 p-3 text-[11px] font-mono-num overflow-x-auto max-h-72 leading-relaxed">
              {sitemapXml}
            </pre>
          </div>

          {/* Editable robots.txt */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              persistSiteSeo(
                { ...siteDraft, robotsTxt: robotsEditorValue },
                'robots.txt updated and published!'
              );
            }}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Editable robots.txt
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Served dynamically at <code className="font-mono-num">/robots.txt</code> for search engine crawlers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      robotsTxt: defaultRobotsContent,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Reset Default
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText('robots', robotsEditorValue, 'robots.txt')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {copiedKey === 'robots' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(robotsEditorValue, 'robots.txt')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span className="truncate font-mono-num">
                {previewOrigin}/robots.txt
              </span>
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#3749BB] hover:underline shrink-0 ml-2"
              >
                <span>Open Live</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <textarea
              rows={10}
              value={robotsEditorValue}
              onChange={(e) =>
                setSiteDraft((prev) => ({
                  ...prev,
                  robotsTxt: e.target.value,
                }))
              }
              className="w-full p-3 rounded-lg bg-[#081621] text-slate-100 border border-slate-800 text-xs font-mono-num leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
            />

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save robots.txt</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 5: SCHEMA (Product + LocalBusiness JSON-LD toggles & previews) */}
      {subTab === 'schema' && (
        <form
          onSubmit={(e) =>
            handleSaveSiteForm(e, 'Schema.org JSON-LD settings saved.')
          }
          className="space-y-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Product JSON-LD Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Product Schema (JSON-LD)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Includes price, BDT currency, stock availability, SKU, brand, and approved aggregate rating on product pages.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={siteDraft.enableProductSchema !== false}
                    onChange={(e) =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        enableProductSchema: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#3749BB] rounded"
                  />
                  <span>
                    {siteDraft.enableProductSchema !== false
                      ? 'Enabled'
                      : 'Disabled'}
                  </span>
                </label>
              </div>

              {products.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Preview Schema for Product
                  </label>
                  <select
                    value={schemaSampleProduct?.id ?? ''}
                    onChange={(e) => setSchemaSampleProductId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatBDT(p.sellingPrice)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {productJsonLd && (
                <pre className="rounded-lg bg-[#081621] text-slate-300 p-3 text-[11px] font-mono-num overflow-x-auto max-h-64 leading-relaxed">
                  {JSON.stringify(productJsonLd, null, 2)}
                </pre>
              )}
            </div>

            {/* LocalBusiness JSON-LD Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    LocalBusiness Schema (JSON-LD)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Outputs <code className="font-mono-num">ComputerStore</code> &amp; <code className="font-mono-num">LocalBusiness</code> rich metadata with shop name, address, phone, and opening hours.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={siteDraft.enableLocalBusinessSchema !== false}
                    onChange={(e) =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        enableLocalBusinessSchema: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#3749BB] rounded"
                  />
                  <span>
                    {siteDraft.enableLocalBusinessSchema !== false
                      ? 'Enabled'
                      : 'Disabled'}
                  </span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Shop Opening Hours (Schema.org format)
                </label>
                <input
                  type="text"
                  value={siteDraft.schemaOpeningHours ?? 'Mo-Su 10:00-20:00'}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      schemaOpeningHours: e.target.value,
                    }))
                  }
                  placeholder="Mo-Su 10:00-20:00"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Shop name, phone &amp; address sync automatically from Store Settings ({settings.phone}).
                </p>
              </div>

              <pre className="rounded-lg bg-[#081621] text-slate-300 p-3 text-[11px] font-mono-num overflow-x-auto max-h-64 leading-relaxed">
                {JSON.stringify(localBusinessJsonLd, null, 2)}
              </pre>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Schema Settings</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 6: TRACKING (Storefront-Only GA4, GSC, Facebook Pixel) */}
      {subTab === 'tracking' && (
        <form
          onSubmit={(e) =>
            handleSaveSiteForm(e, 'Tracking & verification codes saved!')
          }
          className="space-y-4"
        >
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Storefront-Only Injection:</span>{' '}
              Google Analytics, Google Search Console verification, and Facebook Pixel scripts are injected into public storefront pages only — never inside Admin Panel screens.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* GA4 Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Google Analytics 4 (GA4)
                </h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(siteDraft.enableGa4)}
                    onChange={(e) =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        enableGa4: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#3749BB] rounded"
                  />
                  <span>Enable GA4</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Google Analytics Measurement ID
                </label>
                <input
                  type="text"
                  value={siteDraft.googleAnalyticsId ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      googleAnalyticsId: e.target.value,
                    }))
                  }
                  placeholder="G-XXXXXXXXXX"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="rounded-lg bg-[#081621] text-slate-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-sky-300 uppercase tracking-wider">
                    GA4 Script Snippet
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText('ga4', ga4Snippet, 'GA4 snippet')
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white cursor-pointer"
                  >
                    {copiedKey === 'ga4' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'ga4' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="text-[10px] font-mono-num overflow-x-auto text-slate-300 leading-relaxed">
                  {ga4Snippet}
                </pre>
              </div>
            </div>

            {/* Facebook Pixel Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Facebook / Meta Pixel
                </h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(siteDraft.enableFbPixel)}
                    onChange={(e) =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        enableFbPixel: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#3749BB] rounded"
                  />
                  <span>Enable Pixel</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Facebook Pixel ID
                </label>
                <input
                  type="text"
                  value={siteDraft.facebookPixelId ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      facebookPixelId: e.target.value,
                    }))
                  }
                  placeholder="123456789012345"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="rounded-lg bg-[#081621] text-slate-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-sky-300 uppercase tracking-wider">
                    Facebook Pixel Snippet
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'pixel',
                        fbPixelSnippet,
                        'Facebook Pixel snippet'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white cursor-pointer"
                  >
                    {copiedKey === 'pixel' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'pixel' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="text-[10px] font-mono-num overflow-x-auto text-slate-300 leading-relaxed">
                  {fbPixelSnippet}
                </pre>
              </div>
            </div>
          </div>

          {/* Google Search Console Verification */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Google Search Console Verification
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste your verification token or full HTML meta tag; it will be injected automatically on storefront routes.
              </p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-6">
                <input
                  type="text"
                  value={siteDraft.googleSearchConsoleCode ?? ''}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      googleSearchConsoleCode: normalizeVerificationToken(
                        e.target.value
                      ),
                    }))
                  }
                  placeholder="Verification token or full <meta name='google-site-verification' ...>"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="lg:col-span-6 rounded-lg bg-[#081621] text-slate-300 px-3 py-2 text-[11px] font-mono-num truncate">
                {`<meta name="google-site-verification" content="${
                  gscToken || 'YOUR_VERIFICATION_CODE'
                }" />`}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Tracking Settings</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 7: REDIRECTS (301 Rules) */}
      {subTab === 'redirects' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddRedirect}
            className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Add 301 Permanent Redirect Rule
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Forward old or discontinued URLs permanently (HTTP 301) to preserve search rankings and avoid 404 pages.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Old URL Path
                </label>
                <input
                  type="text"
                  required
                  value={newFromPath}
                  onChange={(e) => setNewFromPath(e.target.value)}
                  placeholder="/old-laptop-offer"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Destination URL / Path
                </label>
                <input
                  type="text"
                  required
                  value={newToPath}
                  onChange={(e) => setNewToPath(e.target.value)}
                  placeholder="/?category=Laptops or /product/..."
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add 301</span>
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Configured Redirect Rules ({(siteDraft.redirects ?? []).length})
              </h3>
              <span className="text-[11px] text-slate-500">
                HTTP 301 Permanent
              </span>
            </div>

            {(siteDraft.redirects ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No 301 redirect rules configured yet. Use the form above to add your first rule.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(siteDraft.redirects ?? []).map((rule) => (
                  <div
                    key={rule.id}
                    className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-[#081621] text-white font-mono-num font-bold text-[10px]">
                        301
                      </span>
                      <span className="font-mono-num font-semibold text-slate-800 break-all">
                        {rule.fromPath}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono-num font-semibold text-[#3749BB] break-all">
                        {rule.toPath}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleRedirect(rule.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                          rule.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {rule.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRedirect(rule.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Delete redirect rule"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
