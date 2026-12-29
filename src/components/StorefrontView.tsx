import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Laptop,
  MapPin,
  MessageSquareWarning,
  Phone,
  Play,
  Search,
  Settings,
  ShoppingCart,
  Wrench,
  X,
} from 'lucide-react';
import {
  HomeFeaturedCategoryItem,
  NavTab,
  Product,
  ProductCategory,
} from '../types/store';
import {
  createDefaultFeaturedCategories,
  createDefaultHomePageConfig,
  createDefaultTrustHighlights,
  createDefaultWarrantyPopupConfig,
} from '../data/seedData';
import { useStore } from '../context/StoreContext';
import {
  formatBDT,
  formatOfficialBrandName,
  getEffectiveProductPrice,
} from '../utils/format';
import { getYouTubeThumbnailUrl, getYouTubeWatchUrl } from '../utils/youtube';
import { HardwareIllustration } from './HardwareIllustration';
import { FeaturedCategoryIcon } from './FeaturedCategoryIcons';
import { WhatsAppWidget } from './WhatsAppWidget';
import { OptimizedImage } from './OptimizedImage';
import { StockNotifyModal } from './StockNotifyForm';
import { matchesProductSearch, scoreProductSearchMatch } from '../utils/searchMatch';
import { buildAutoBudgetTiersFromProducts } from '../utils/budgetTiers';
import { HomeShowcaseSections, TopBrandsSection } from './HomeShowcaseSections';

interface StorefrontViewProps {
  selectedCategory: 'All' | ProductCategory;
  onSelectCategory: (cat: 'All' | ProductCategory) => void;
  featuredTag: string;
  onSelectFeaturedTag: (tag: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenProduct: (productId: string) => void;
  onOpenAdminPanel?: () => void;
  previewMode?: boolean;
  onOpenCategoryPage?: (opts: {
    label: string;
    coreCategory?: 'All' | ProductCategory;
    featuredTag?: string;
    searchKeyword?: string;
  }) => void;
}

const SLIDE_GRADIENTS = [
  'from-[#061830] via-[#0c2e64] to-[#134696]',
  'from-[#081621] via-[#132f63] to-[#2563EB]',
  'from-[#081621] via-[#19284d] to-[#3749BB]',
  'from-[#0b1f3a] via-[#163a6b] to-[#0284c7]',
];

function normalizeSocialUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function FacebookBrandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14A22.7 22.7 0 0 0 14.32 4c-2.45 0-4.12 1.5-4.12 4.24v2.36H7.44v3.2H10.2V22h3.3Z" />
    </svg>
  );
}

function YouTubeBrandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
    </svg>
  );
}

function InstagramBrandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5A3.75 3.75 0 0 0 20 16.25v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5Zm8.88 1.5a1.12 1.12 0 1 1 0 2.25 1.12 1.12 0 0 1 0-2.25ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
    </svg>
  );
}

function WhatsAppBrandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.78 14.02c-.24.68-1.4 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3 0-1.42.74-2.12 1-2.41.26-.29.57-.36.76-.36.19 0 .38.01.54.02.18.01.42-.07.65.49.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.15.31-.3.48-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.45.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.37Z" />
    </svg>
  );
}

function renderTwoToneTitle(text: string) {
  const clean = text.trim();
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) {
    return <span className="text-slate-950">{clean}</span>;
  }
  const lastWord = parts[parts.length - 1];
  const leadingWords = parts.slice(0, -1).join(' ');
  return (
    <>
      <span className="text-slate-950">{leadingWords} </span>
      <span className="text-[#EF4A23]">{lastWord}</span>
    </>
  );
}

export function StorefrontView({
  selectedCategory,
  onSelectCategory,
  featuredTag,
  onSelectFeaturedTag,
  searchQuery,
  onSearchChange,
  onNavigate,
  onOpenProduct,
  onOpenAdminPanel,
  previewMode = false,
  onOpenCategoryPage,
}: StorefrontViewProps) {
  const { state, cart, notify } = useStore();
  const { products, settings } = state;
  const homePage = state.homePage ?? createDefaultHomePageConfig();
  const heroSlides =
    homePage.slides.length > 0
      ? homePage.slides
      : createDefaultHomePageConfig().slides;
  const catalogRef = useRef<HTMLElement | null>(null);
  const footerRef = useRef<HTMLElement | null>(null);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [notifyProduct, setNotifyProduct] = useState<Product | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const heroTouchStartX = useRef<number | null>(null);

  // Featured Categories Carousel Refs & State
  const catTrackRef = useRef<HTMLDivElement | null>(null);
  const [catPaused, setCatPaused] = useState(false);
  const [catDragging, setCatDragging] = useState(false);
  const catDragStateRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  // Quick Action Interactive Modals
  const [activeModal, setActiveModal] = useState<
    null | 'complain' | 'laptop-finder'
  >(null);
  const [activePolicyKey, setActivePolicyKey] = useState<
    null | 'about' | 'delivery' | 'return' | 'privacy' | 'terms' | 'warranty'
  >(null);
  const [showWarrantyPopup, setShowWarrantyPopup] = useState<boolean>(() => {
    if (previewMode || typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem('best_laptop_bd_warranty_popup_dismissed_v1') !== '1';
    } catch {
      return true;
    }
  });

  const dismissWarrantyPopup = () => {
    setShowWarrantyPopup(false);
    try {
      sessionStorage.setItem('best_laptop_bd_warranty_popup_dismissed_v1', '1');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!showWarrantyPopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissWarrantyPopup();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showWarrantyPopup]);

  // Complain / Feedback state
  const [fbName, setFbName] = useState('');
  const [fbPhone, setFbPhone] = useState('');
  const [fbMsg, setFbMsg] = useState('');

  // Laptop Finder quick filter state
  const [finderMaxBudget, setFinderMaxBudget] = useState<number>(120000);
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedBrand('All');
    setSelectedBudgetId(null);
  }, [selectedCategory, featuredTag]);

  useEffect(() => {
    setSlideIdx((prev) => (prev >= heroSlides.length ? 0 : prev));
  }, [heroSlides.length]);

  const heroAutoSlide = homePage.heroAutoSlide !== false;
  const heroIntervalMs = Math.max(2000, Math.min(15000, homePage.heroIntervalMs ?? 5500));

  useEffect(() => {
    if (!heroAutoSlide || heroPaused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, heroIntervalMs);
    return () => window.clearInterval(timer);
  }, [heroAutoSlide, heroIntervalMs, heroPaused, heroSlides.length]);

  const goPrevSlide = () => {
    setSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const goNextSlide = () => {
    setSlideIdx((prev) => (prev + 1) % heroSlides.length);
  };

  const safeSlideIdx = slideIdx % heroSlides.length;
  const activeHeroSlide = heroSlides[safeSlideIdx];
  const isActiveFullBanner = Boolean(
    activeHeroSlide?.fullImage &&
      (activeHeroSlide?.imageUrl || getYouTubeThumbnailUrl(activeHeroSlide?.youtubeUrl)) &&
      !brokenImages[`slide_${activeHeroSlide.id}`]
  );

  const allFeaturedTiles = useMemo(
    () =>
      homePage.featuredCategories && homePage.featuredCategories.length > 0
        ? homePage.featuredCategories
        : createDefaultFeaturedCategories(),
    [homePage.featuredCategories]
  );

  const visibleFeaturedTiles = useMemo(
    () => allFeaturedTiles.filter((t) => t.visible !== false),
    [allFeaturedTiles]
  );

  const catAutoSlide = homePage.featuredCategoryAutoSlide !== false;
  const catIntervalMs = Math.max(1500, Math.min(15000, homePage.featuredCategoryIntervalMs ?? 3000));

  // Auto-slide Featured Categories on configurable interval (paused on hover, touch, or drag)
  useEffect(() => {
    if (!catAutoSlide || catPaused || catDragging || visibleFeaturedTiles.length <= 1) return;
    const timer = window.setInterval(() => {
      const el = catTrackRef.current;
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return;
      if (el.scrollLeft >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        const firstCard = el.firstElementChild as HTMLElement | null;
        const cardStep = firstCard ? firstCard.offsetWidth + 12 : 152;
        el.scrollBy({ left: cardStep, behavior: 'smooth' });
      }
    }, catIntervalMs);
    return () => window.clearInterval(timer);
  }, [catAutoSlide, catIntervalMs, catPaused, catDragging, visibleFeaturedTiles.length]);

  const scrollFeaturedCats = (direction: -1 | 1) => {
    const el = catTrackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const cardStep = firstCard ? firstCard.offsetWidth + 12 : 160;
    const cardsPerStep = el.clientWidth >= 640 ? 2 : 1;
    const step = cardStep * cardsPerStep;

    if (direction === 1 && el.scrollLeft >= maxScroll - 8) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }
    if (direction === -1 && el.scrollLeft <= 8) {
      el.scrollTo({ left: maxScroll, behavior: 'smooth' });
      return;
    }
    const targetLeft = Math.max(0, Math.min(maxScroll, el.scrollLeft + direction * step));
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  const handleCatMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = catTrackRef.current;
    if (!el || e.button !== 0) return;
    catDragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    setCatDragging(true);
  };

  const handleCatMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = catTrackRef.current;
    const drag = catDragStateRef.current;
    if (!el || !drag.active) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6) {
      drag.moved = true;
    }
    el.scrollLeft = drag.startScrollLeft - dx;
  };

  const handleCatMouseEnd = () => {
    if (!catDragStateRef.current.active) return;
    catDragStateRef.current.active = false;
    setCatDragging(false);
    window.setTimeout(() => {
      catDragStateRef.current.moved = false;
    }, 60);
  };

  const sectionVisibility = homePage.sectionVisibility ?? {};
  const quickActionsList = useMemo(
    () =>
      (homePage.quickActions && homePage.quickActions.length > 0
        ? homePage.quickActions
        : createDefaultHomePageConfig().quickActions ?? []
      ).filter((qa) => qa.visible !== false && (qa.id as string) !== 'ac-calc'),
    [homePage.quickActions]
  );
  const footerConfig = homePage.footer ?? createDefaultHomePageConfig().footer!;
  const trustHighlights = useMemo(
    () =>
      Array.isArray(homePage.trustHighlights)
        ? homePage.trustHighlights
        : createDefaultTrustHighlights(),
    [homePage.trustHighlights]
  );
  const autoBudgetInfo = useMemo(
    () => buildAutoBudgetTiersFromProducts(products, 6),
    [products]
  );
  const budgetTiers = autoBudgetInfo.tiers;
  const budgetLaptopsOnly = autoBudgetInfo.laptopsOnly;
  const warrantyPopupConfig = useMemo(
    () => ({
      ...createDefaultWarrantyPopupConfig(),
      ...(homePage.warrantyPopupConfig ?? {}),
    }),
    [homePage.warrantyPopupConfig]
  );

  const activeBudgetTier = useMemo(
    () => budgetTiers.find((t) => t.id === selectedBudgetId) ?? null,
    [budgetTiers, selectedBudgetId]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isUnfiltered =
      !featuredTag && selectedCategory === 'All' && !q && !activeBudgetTier;
    const featuredIds = homePage.featuredProductIds ?? [];
    const mode = homePage.featuredProductsMode ?? 'all';

    let list = products.filter((p) => {
      if (p.isActive === false) return false;
      if (featuredTag) {
        const tagLower = featuredTag.trim().toLowerCase();
        const tile = allFeaturedTiles.find((t) => t.id.trim().toLowerCase() === tagLower);
        const matchesSub = (p.subCategory ?? '').trim().toLowerCase() === tagLower;
        const matchesKeyword = tile?.keywords && tile.keywords.length > 0
          ? tile.keywords.some(
              (kw) =>
                p.name.toLowerCase().includes(kw) ||
                (p.description || '').toLowerCase().includes(kw) ||
                p.brand.toLowerCase().includes(kw)
            )
          : p.name.toLowerCase().includes(tagLower) ||
            (p.description || '').toLowerCase().includes(tagLower) ||
            p.brand.toLowerCase().includes(tagLower) ||
            p.category.toLowerCase().includes(tagLower);
        if (!matchesSub && !matchesKeyword) return false;
      } else {
        const catOk =
          selectedCategory === 'All' || p.category === selectedCategory;
        if (!catOk) return false;
      }

      if (activeBudgetTier) {
        if (
          budgetLaptopsOnly &&
          selectedCategory === 'All' &&
          !featuredTag &&
          p.category !== 'Laptops'
        ) {
          return false;
        }
        if (p.stock <= 0) {
          return false;
        }
        const price = getEffectiveProductPrice(p);
        const maxVal =
          activeBudgetTier.max === null || activeBudgetTier.max === undefined
            ? Number.POSITIVE_INFINITY
            : activeBudgetTier.max;
        if (activeBudgetTier.min === 0) {
          if (price > maxVal) return false;
        } else if (price <= activeBudgetTier.min || price > maxVal) {
          return false;
        }
      }

      if (!q) return true;
      return matchesProductSearch(p, q);
    });

    if (q) {
      list = [...list].sort(
        (a, b) => scoreProductSearchMatch(b, q) - scoreProductSearchMatch(a, q)
      );
    }

    if (isUnfiltered && featuredIds.length > 0) {
      const rank = new Map<string, number>();
      featuredIds.forEach((id, idx) => rank.set(id, idx));
      if (mode === 'curated-only') {
        list = list
          .filter((p) => rank.has(p.id))
          .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
      } else if (mode === 'curated-first') {
        list = [...list].sort((a, b) => {
          const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
          const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
          return ra - rb;
        });
      }
    }

    return list;
  }, [
    products,
    selectedCategory,
    featuredTag,
    searchQuery,
    activeBudgetTier,
    budgetLaptopsOnly,
    allFeaturedTiles,
    homePage.featuredProductIds,
    homePage.featuredProductsMode,
  ]);

  // Group products by official Brand name; respect admin's custom brand & product serial order
  const brandSections = useMemo(() => {
    const map = new Map<string, { displayBrand: string; items: typeof products }>();
    for (const p of filteredProducts) {
      const displayBrand = formatOfficialBrandName(p.brand);
      const key = displayBrand.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(p);
      } else {
        map.set(key, { displayBrand, items: [p] });
      }
    }

    const customBrandOrder = new Map<string, number>();
    (homePage.featuredBrandOrder ?? []).forEach((name, idx) => {
      const key = formatOfficialBrandName(name).toLowerCase();
      if (key && !customBrandOrder.has(key)) {
        customBrandOrder.set(key, idx);
      }
    });

    const configuredOrder = new Map<string, number>();
    (state.brands ?? []).forEach((b, idx) => {
      const key = formatOfficialBrandName(b.name).toLowerCase();
      if (key && !configuredOrder.has(key)) {
        configuredOrder.set(key, idx);
      }
    });

    const productRank = new Map<string, number>();
    (homePage.featuredProductIds ?? []).forEach((id, idx) => {
      productRank.set(id, idx);
    });

    const getTimeMs = (iso?: string) => {
      const ms = iso ? new Date(iso).getTime() : 0;
      return Number.isFinite(ms) ? ms : 0;
    };

    return Array.from(map.entries())
      .sort(([keyA, groupA], [keyB, groupB]) => {
        const custA = customBrandOrder.get(keyA);
        const custB = customBrandOrder.get(keyB);
        if (custA !== undefined && custB !== undefined) return custA - custB;
        if (custA !== undefined) return -1;
        if (custB !== undefined) return 1;

        const ordA = configuredOrder.get(keyA);
        const ordB = configuredOrder.get(keyB);
        if (ordA !== undefined && ordB !== undefined) return ordA - ordB;
        if (ordA !== undefined) return -1;
        if (ordB !== undefined) return 1;

        if (groupB.items.length !== groupA.items.length) {
          return groupB.items.length - groupA.items.length;
        }
        return groupA.displayBrand.localeCompare(groupB.displayBrand);
      })
      .map(([, group]) => ({
        brand: group.displayBrand,
        items: [...group.items].sort((a, b) => {
          const rankA = productRank.get(a.id);
          const rankB = productRank.get(b.id);
          if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
          if (rankA !== undefined) return -1;
          if (rankB !== undefined) return 1;
          const diff = getTimeMs(b.createdAt) - getTimeMs(a.createdAt);
          if (diff !== 0) return diff;
          return getTimeMs(b.updatedAt) - getTimeMs(a.updatedAt);
        }),
      }));
  }, [
    filteredProducts,
    state.brands,
    homePage.featuredBrandOrder,
    homePage.featuredProductIds,
  ]);

  const selectedBrandModels = useMemo(() => {
    if (selectedBrand === 'All') return [];
    const brandLower = formatOfficialBrandName(selectedBrand).toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const productRank = new Map<string, number>();
    (homePage.featuredProductIds ?? []).forEach((id, idx) => {
      productRank.set(id, idx);
    });
    const getTimeMs = (iso?: string) => {
      const ms = iso ? new Date(iso).getTime() : 0;
      return Number.isFinite(ms) ? ms : 0;
    };
    return products
      .filter((p) => {
        if (p.isActive === false) return false;
        if (formatOfficialBrandName(p.brand).toLowerCase() !== brandLower) return false;
        if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
        if (!q) return true;
        return matchesProductSearch(p, q);
      })
      .sort((a, b) => {
        const rankA = productRank.get(a.id);
        const rankB = productRank.get(b.id);
        if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
        if (rankA !== undefined) return -1;
        if (rankB !== undefined) return 1;
        const diff = getTimeMs(b.createdAt) - getTimeMs(a.createdAt);
        if (diff !== 0) return diff;
        return getTimeMs(b.updatedAt) - getTimeMs(a.updatedAt);
      });
  }, [products, selectedBrand, searchQuery, selectedCategory, homePage.featuredProductIds]);

  const handleBrandPick = (brandName: string) => {
    const official = formatOfficialBrandName(brandName);
    setSelectedBrand(official);
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleShowcaseBrandPick = (brandName: string) => {
    const official = formatOfficialBrandName(brandName);
    if (
      selectedBrand !== 'All' &&
      formatOfficialBrandName(selectedBrand).toLowerCase() === official.toLowerCase()
    ) {
      setSelectedBrand('All');
    } else {
      setSelectedBrand(official);
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCategoryPick = (cat: 'All' | ProductCategory) => {
    onSelectFeaturedTag('');
    onSelectCategory(cat);
    setSelectedBrand('All');
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFeaturedTileClick = (tile: HomeFeaturedCategoryItem) => {
    if (onOpenCategoryPage) {
      onOpenCategoryPage({
        label: tile.label,
        coreCategory: tile.coreCategory ?? 'All',
        featuredTag: tile.coreCategory ? undefined : tile.id,
      });
      return;
    }
    if (tile.coreCategory) {
      onSelectFeaturedTag('');
      onSelectCategory(
        selectedCategory === tile.coreCategory ? 'All' : tile.coreCategory
      );
    } else {
      onSelectCategory('All');
      onSelectFeaturedTag(featuredTag === tile.id ? '' : tile.id);
    }
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmitComplain = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbName.trim() || !fbMsg.trim()) {
      notify('Please enter your name and message.', 'error');
      return;
    }
    try {
      const key = 'best_laptop_bd_feedback';
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift({
        id: Date.now().toString(),
        name: fbName.trim(),
        phone: fbPhone.trim(),
        message: fbMsg.trim(),
        date: new Date().toISOString(),
      });
      localStorage.setItem(key, JSON.stringify(existing.slice(0, 50)));
    } catch {
      // ignore storage errors
    }
    notify('আপনার মতামত/অভিযোগ গ্রহণ করা হয়েছে। ধন্যবাদ!', 'success');
    setFbName('');
    setFbPhone('');
    setFbMsg('');
    setActiveModal(null);
  };

  const finderMatches = useMemo(() => {
    return products
      .filter(
        (p) =>
          p.isActive !== false &&
          p.category === 'Laptops' &&
          getEffectiveProductPrice(p) <= finderMaxBudget
      )
      .sort((a, b) => getEffectiveProductPrice(b) - getEffectiveProductPrice(a));
  }, [products, finderMaxBudget]);

  return (
    <div className="space-y-6">
      {/* 1. Hero Carousel + 2 Stacked Right Promo Cards */}
      {sectionVisibility.hero !== false && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* Main Banner Carousel (~75% width on desktop) */}
        <div
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onTouchStart={(e) => {
            setHeroPaused(true);
            heroTouchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            setHeroPaused(false);
            const startX = heroTouchStartX.current;
            const endX = e.changedTouches[0]?.clientX;
            heroTouchStartX.current = null;
            if (startX !== null && endX !== undefined) {
              const dx = endX - startX;
              if (dx < -40) goNextSlide();
              else if (dx > 40) goPrevSlide();
            }
          }}
          className={`lg:col-span-9 rounded-2xl relative overflow-hidden aspect-[12/5] ${
            isActiveFullBanner ? '' : 'min-h-[200px]'
          } w-full shadow-[0_14px_36px_-14px_rgba(6,24,48,0.34)] ring-1 ring-slate-900/10 bg-[#061830]`}
        >
          {/* Prev / Next Arrows */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrevSlide();
            }}
            className="flex absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/60 backdrop-blur-sm border border-white/15 text-white items-center justify-center transition-colors duration-200 cursor-pointer"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNextSlide();
            }}
            className="flex absolute right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/60 backdrop-blur-sm border border-white/15 text-white items-center justify-center transition-colors duration-200 cursor-pointer"
            aria-label="Next slide"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Horizontal Sliding Track */}
          <div
            className="flex h-full w-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${safeSlideIdx * 100}%)` }}
          >
            {heroSlides.map((slide, idx) => {
              const slideBg = SLIDE_GRADIENTS[idx % SLIDE_GRADIENTS.length];
              const illustrationCat: ProductCategory =
                slide.category === 'All' ? 'Laptops' : slide.category;
              const ytWatchUrl = getYouTubeWatchUrl(slide.youtubeUrl);
              const ytThumbUrl = getYouTubeThumbnailUrl(slide.youtubeUrl);
              const effectiveImageUrl = slide.imageUrl || ytThumbUrl || undefined;
              const isImageBroken = Boolean(brokenImages[`slide_${slide.id}`]);

              if (slide.fullImage && effectiveImageUrl && !isImageBroken) {
                if (ytWatchUrl) {
                  return (
                    <a
                      key={slide.id}
                      href={ytWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Watch on YouTube: ${slide.headline || slide.eyebrow || `Video ${idx + 1}`}`}
                      className="group relative w-full h-full flex-shrink-0 overflow-hidden bg-[#061830] cursor-pointer block"
                    >
                      <OptimizedImage
                        priority={idx === 0}
                        src={effectiveImageUrl}
                        alt={slide.headline || slide.eyebrow || `YouTube Video ${idx + 1}`}
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [`slide_${slide.id}`]: true,
                          }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        wrapperClassName="relative w-full h-full overflow-hidden flex items-center justify-center bg-[#061830]"
                        skeletonClassName="from-white/10 via-white/20 to-white/10"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center"
                      >
                        <span className="w-16 h-11 sm:w-[74px] sm:h-[52px] rounded-2xl bg-[#FF0000] group-hover:bg-[#e60000] text-white shadow-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-200">
                          <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />
                        </span>
                      </span>
                    </a>
                  );
                }

                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => handleCategoryPick(slide.category)}
                    aria-label={slide.headline || slide.eyebrow || `Banner ${idx + 1}`}
                    className="relative w-full h-full flex-shrink-0 overflow-hidden bg-[#061830] cursor-pointer block"
                  >
                    <OptimizedImage
                      priority={idx === 0}
                      src={effectiveImageUrl}
                      alt={slide.headline || slide.eyebrow || `Banner ${idx + 1}`}
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [`slide_${slide.id}`]: true,
                        }))
                      }
                      className="w-full h-full object-contain"
                      wrapperClassName="relative w-full h-full overflow-hidden flex items-center justify-center bg-[#061830]"
                      skeletonClassName="from-white/10 via-white/20 to-white/10"
                    />
                  </button>
                );
              }

              return (
                <div
                  key={slide.id}
                  className={`relative w-full h-full flex-shrink-0 bg-gradient-to-br ${slideBg} text-white px-10 py-4 sm:px-14 sm:py-6 pb-8 sm:pb-10 flex flex-col justify-center overflow-hidden`}
                >
                  {/* Subtle ambient radial glow behind showcase */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 rounded-full bg-sky-400/15 blur-3xl"
                  />
                  <div className="grid grid-cols-12 gap-3 sm:gap-5 items-center relative z-10 h-full">
                    <div className="col-span-7 space-y-1.5 sm:space-y-3">
                      <span className="inline-block px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-amber-400 text-[#081621] text-[9px] sm:text-[11px] font-extrabold uppercase shadow-xs">
                        {slide.eyebrow}
                      </span>
                      <h2 className="text-sm sm:text-2xl lg:text-[2rem] font-extrabold leading-[1.25] text-white line-clamp-2">
                        {slide.headline}
                      </h2>
                      <p className="text-[11px] sm:text-sm lg:text-base font-bold text-amber-300 leading-snug line-clamp-1 sm:line-clamp-2">
                        {slide.highlight}
                      </p>
                      <p className="hidden md:block text-xs sm:text-sm text-blue-100/90 max-w-md leading-relaxed line-clamp-2">
                        {slide.subtext}
                      </p>
                      <div className="pt-0.5 sm:pt-1">
                        {ytWatchUrl ? (
                          <a
                            href={ytWatchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-5 sm:py-2.5 bg-[#FF0000] hover:bg-[#d90000] text-white text-[11px] sm:text-sm font-bold rounded-lg shadow-sm transition-colors duration-200 whitespace-nowrap cursor-pointer"
                          >
                            <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
                            <span>{slide.cta || 'Watch on YouTube'}</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCategoryPick(slide.category)}
                            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-5 sm:py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-[11px] sm:text-sm font-bold rounded-lg shadow-sm transition-colors duration-200 whitespace-nowrap cursor-pointer"
                          >
                            <span>{slide.cta}</span>
                            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="col-span-5 flex items-center justify-center">
                      {ytWatchUrl ? (
                        <a
                          href={ytWatchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch on YouTube: ${slide.headline || 'Video'}`}
                          className="group relative w-full max-w-[295px] aspect-[4/3] rounded-xl overflow-hidden shadow-lg ring-1 ring-white/25 bg-[#061830] block cursor-pointer"
                        >
                          {effectiveImageUrl && !isImageBroken ? (
                            <OptimizedImage
                              priority={idx === 0}
                              src={effectiveImageUrl}
                              alt={slide.headline || 'YouTube Video Thumbnail'}
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`slide_${slide.id}`]: true,
                                }))
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              wrapperClassName="relative w-full h-full overflow-hidden"
                              skeletonClassName="from-white/15 via-white/25 to-white/15"
                            />
                          ) : (
                            <HardwareIllustration
                              category={illustrationCat}
                              brand={slide.eyebrow}
                            />
                          )}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center"
                          >
                            <span className="w-12 h-8 sm:w-14 sm:h-10 rounded-xl bg-[#FF0000] group-hover:bg-[#e60000] text-white shadow-lg flex items-center justify-center group-hover:scale-105 transition-transform duration-200">
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            </span>
                          </span>
                        </a>
                      ) : (
                        <div className="w-full max-w-[295px] aspect-[4/3] rounded-xl overflow-hidden shadow-lg ring-1 ring-white/20 bg-white/5">
                          {effectiveImageUrl && !isImageBroken ? (
                            <OptimizedImage
                              priority={idx === 0}
                              src={effectiveImageUrl}
                              alt={slide.headline}
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`slide_${slide.id}`]: true,
                                }))
                              }
                              className="w-full h-full object-cover"
                              wrapperClassName="relative w-full h-full overflow-hidden"
                              skeletonClassName="from-white/15 via-white/25 to-white/15"
                            />
                          ) : (
                            <HardwareIllustration
                              category={illustrationCat}
                              brand={slide.eyebrow}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Dash Indicators */}
          <div className="absolute bottom-3.5 left-0 right-0 flex items-center justify-center gap-1.5 z-20">
            {heroSlides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                  idx === safeSlideIdx
                    ? 'w-7 bg-[#EF4A23]'
                    : 'w-3.5 bg-white/40 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Two Promo Cards on Right (~25% width on desktop, stacked) */}
        <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-3.5 sm:gap-4">
          {/* Card 1: Feedback / Complain */}
          <button
            type="button"
            onClick={() => setActiveModal('complain')}
            className="group relative overflow-hidden text-center rounded-2xl bg-gradient-to-br from-[#073a8a] via-[#1053b8] to-[#1d63cf] text-white p-4 sm:p-5 flex flex-col justify-center items-center gap-3 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer shadow-[0_10px_24px_-12px_rgba(7,58,138,0.45)] hover:shadow-[0_14px_30px_-10px_rgba(7,58,138,0.5)] ring-1 ring-white/10"
          >
            {homePage.promoLeft.imageUrl && !brokenImages['promo_left'] && (
              <img
                src={homePage.promoLeft.imageUrl}
                alt={homePage.promoLeft.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenImages((prev) => ({ ...prev, promo_left: true }))
                }
                className="absolute inset-0 w-full h-full object-cover opacity-15 group-hover:scale-105 transition-transform duration-300 pointer-events-none"
              />
            )}
            <div className="space-y-1 relative z-10">
              <p className="text-xs font-medium text-blue-100/95">
                {homePage.promoLeft.eyebrow}
              </p>
              <p className="text-base sm:text-xl font-extrabold leading-snug">
                {homePage.promoLeft.title}
              </p>
            </div>
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#EF4A23] group-hover:bg-[#d83e19] text-white text-xs font-bold shadow-xs transition-colors">
                {homePage.promoLeft.buttonText}
              </span>
            </div>
          </button>

          {/* Card 2: Desktop & Laptop Offer */}
          <button
            type="button"
            onClick={() => handleCategoryPick(homePage.promoRight.category)}
            className="group relative overflow-hidden text-center rounded-2xl bg-gradient-to-br from-[#081621] via-[#10294b] to-[#1a3e6e] text-white p-4 sm:p-5 flex flex-col justify-center items-center gap-2 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer shadow-[0_10px_24px_-12px_rgba(8,22,33,0.45)] hover:shadow-[0_14px_30px_-10px_rgba(8,22,33,0.55)] ring-1 ring-white/10"
          >
            {homePage.promoRight.imageUrl && !brokenImages['promo_right'] && (
              <img
                src={homePage.promoRight.imageUrl}
                alt={homePage.promoRight.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenImages((prev) => ({ ...prev, promo_right: true }))
                }
                className="absolute inset-0 w-full h-full object-cover opacity-15 group-hover:scale-105 transition-transform duration-300 pointer-events-none"
              />
            )}
            <div className="space-y-1.5 relative z-10">
              <p className="text-lg sm:text-2xl font-extrabold text-amber-400 leading-snug">
                {homePage.promoRight.title}
              </p>
              <p className="text-xs sm:text-sm font-bold text-sky-200 leading-relaxed">
                {homePage.promoRight.subtitle}
              </p>
            </div>
            <div className="mt-1 pt-2 border-t border-white/15 w-full flex items-center justify-center gap-1.5 text-[11px] sm:text-xs text-slate-200 group-hover:text-white relative z-10 transition-colors">
              <span>{homePage.promoRight.footerTag}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
          </div>
        </section>
      )}

      {/* 1.5 Store Trust & Service Highlights Strip (Above Notice) */}
      {sectionVisibility.trustStrip !== false && trustHighlights.length > 0 && (
        <section className="bg-white border border-slate-200/85 rounded-2xl shadow-[0_2px_8px_-2px_rgba(8,22,33,0.04)] overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4">
            {trustHighlights.map((item, idx) => {
              const isLast = idx === trustHighlights.length - 1;
              const isOddMobile = idx % 2 === 0;
              const borderClasses = `${isOddMobile ? 'border-r' : ''} ${
                !isLast ? 'lg:border-r' : 'lg:border-r-0'
              } ${
                idx < trustHighlights.length - 2 ? 'border-b lg:border-b-0' : ''
              } border-slate-200/80`;

              if (item.action === 'servicing') {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate('servicing-center');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`px-5 py-4 ${borderClasses} text-left hover:bg-slate-50/70 transition-colors cursor-pointer flex flex-col justify-center`}
                  >
                    <p className="text-sm sm:text-base font-bold text-[#EF4A23]">
                      {item.title}
                    </p>
                    <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
                      {item.subtitle}
                    </p>
                  </button>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`px-5 py-4 ${borderClasses} flex flex-col justify-center`}
                >
                  <p className="text-sm sm:text-base font-bold text-[#EF4A23]">
                    {item.title}
                  </p>
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Scrolling Notice Ticker Strip */}
      {sectionVisibility.marquee !== false && (
        <div className="bg-white border border-slate-200/85 rounded-2xl px-4 py-2.5 flex items-center gap-3 overflow-hidden shadow-[0_2px_8px_-2px_rgba(8,22,33,0.03)]">
          <span className="hidden sm:inline-block shrink-0 text-[#EF4A23] text-xs font-bold">
            Notice
          </span>
          <span className="hidden sm:inline-block w-px h-3.5 bg-slate-200 shrink-0" aria-hidden="true" />
          <div className="flex-1 overflow-hidden">
            <div className="animate-marquee text-xs text-slate-700 font-medium gap-10">
              <span>
                {homePage.marqueeText} · ঠিকানা: {settings.address} | হটলাইন: {settings.phone}
              </span>
              <span>{homePage.marqueeText}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick Action Cards */}
      {sectionVisibility.quickActions !== false && quickActionsList.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {quickActionsList.map((qa) => {
            const icon =
              qa.id === 'laptop-finder' ? (
                <Laptop className="w-4 h-4" />
              ) : qa.id === 'complain' ? (
                <MessageSquareWarning className="w-4 h-4" />
              ) : (
                <Settings className="w-4 h-4" />
              );

            return (
              <button
                key={qa.id}
                type="button"
                onClick={() => {
                  if (qa.id === 'servicing') {
                    onNavigate('servicing-center');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  setActiveModal(qa.id);
                }}
                className="group bg-white border border-slate-200/85 hover:border-[#EF4A23]/70 rounded-2xl px-4 py-4 flex items-center justify-between gap-3 text-left shadow-[0_2px_8px_-2px_rgba(8,22,33,0.04)] hover:shadow-[0_12px_26px_-12px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-lg bg-[#EF4A23]/10 text-[#EF4A23] group-hover:bg-[#EF4A23] group-hover:text-white transition-colors duration-200 flex items-center justify-center shrink-0">
                    {icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {qa.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {qa.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#EF4A23] group-hover:translate-x-0.5 transition-all duration-200 shrink-0" />
              </button>
            );
          })}
        </section>
      )}

      {/* 5. Featured Category Single-Row Carousel */}
      {sectionVisibility.featuredCategories !== false && (
        <section className="space-y-4">
          <div className="text-center space-y-0.5">
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">
              {renderTwoToneTitle(homePage.featuredSectionTitle || 'Featured Category')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              {homePage.featuredSectionSubtitle}
            </p>
          </div>

          <div
            className="relative group"
            onMouseEnter={() => setCatPaused(true)}
            onMouseLeave={() => {
              setCatPaused(false);
              handleCatMouseEnd();
            }}
            onTouchStart={() => setCatPaused(true)}
            onTouchEnd={() => setCatPaused(false)}
            onTouchCancel={() => setCatPaused(false)}
          >
            {/* Left Arrow */}
            <button
              type="button"
              onClick={() => scrollFeaturedCats(-1)}
              aria-label="Scroll categories left"
              className="flex absolute left-1 lg:-left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white/95 hover:bg-[#3749BB] text-slate-700 hover:text-white border border-slate-200 shadow-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 lg:w-5 lg:h-5" />
            </button>

            {/* Right Arrow */}
            <button
              type="button"
              onClick={() => scrollFeaturedCats(1)}
              aria-label="Scroll categories right"
              className="flex absolute right-1 lg:-right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white/95 hover:bg-[#3749BB] text-slate-700 hover:text-white border border-slate-200 shadow-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 lg:w-5 lg:h-5" />
            </button>

            <div
              ref={catTrackRef}
              onMouseDown={handleCatMouseDown}
              onMouseMove={handleCatMouseMove}
              onMouseUp={handleCatMouseEnd}
              className={`no-scrollbar flex flex-nowrap items-stretch gap-3 overflow-x-auto pt-2 pb-2 px-0.5 select-none scroll-smooth ${
                catDragging ? 'snap-none cursor-grabbing' : 'snap-x snap-mandatory cursor-grab'
              }`}
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {visibleFeaturedTiles.map((tile) => {
                const isActive = tile.coreCategory
                  ? !featuredTag && selectedCategory === tile.coreCategory
                  : featuredTag === tile.id;

                return (
                  <button
                    key={tile.id}
                    type="button"
                    draggable={false}
                    onClick={() => {
                      if (catDragStateRef.current.moved) return;
                      handleFeaturedTileClick(tile);
                    }}
                    className={`relative flex-shrink-0 snap-start w-[140px] sm:w-[calc((100%-36px)/4)] lg:w-[calc((100%-60px)/6)] bg-white border rounded-2xl px-2.5 py-4 flex flex-col items-center justify-center text-center gap-2.5 shadow-[0_2px_8px_-2px_rgba(8,22,33,0.04)] hover:shadow-[0_12px_26px_-12px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'border-[#EF4A23] ring-1 ring-[#EF4A23] bg-orange-50/40 text-[#EF4A23]'
                        : 'border-slate-200/85 hover:border-[#3749BB]/70 text-slate-800 hover:text-[#3749BB]'
                    }`}
                  >
                    {tile.badge && (
                      <span className="absolute -top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#EF4A23] text-white text-[8px] font-bold tracking-tight leading-none">
                        {tile.badge}
                      </span>
                    )}
                    <div className="flex items-center justify-center h-9 pointer-events-none">
                      {tile.imageUrl && !brokenImages[`cat_${tile.id}`] ? (
                        <OptimizedImage
                          src={tile.imageUrl}
                          alt={tile.label}
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`cat_${tile.id}`]: true,
                            }))
                          }
                          className="w-8 h-8 object-contain"
                          wrapperClassName="relative w-8 h-8 flex items-center justify-center overflow-hidden rounded"
                        />
                      ) : (
                        <FeaturedCategoryIcon iconKey={tile.iconKey} />
                      )}
                    </div>
                    <span className="text-xs font-medium leading-tight line-clamp-2 pointer-events-none">
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 6. Top Brands Showcase */}
      <TopBrandsSection
        homePage={homePage}
        brands={state.brands}
        selectedBrand={selectedBrand}
        onSelectBrand={handleShowcaseBrandPick}
        sectionVisibility={sectionVisibility}
      />

      {/* 6.5 Your Budget (Below Top Brands — Always Auto-Updated from Stock) */}
      {budgetTiers.length > 0 && (
        <section className="space-y-3.5">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight">
            {renderTwoToneTitle(homePage.budgetSectionTitle || 'Your Budget')}
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {budgetTiers.map((tier) => {
              const isSelected = selectedBudgetId === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setSelectedBudgetId(null);
                    } else {
                      setSelectedBrand('All');
                      setSelectedBudgetId(tier.id);
                      catalogRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`rounded-2xl bg-white border px-4 py-4 text-left transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'border-[#EF4A23] ring-1 ring-[#EF4A23] bg-orange-50/25 shadow-sm'
                      : 'border-slate-200/90 hover:border-[#EF4A23]/80 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.2)]'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums leading-snug">
                    {tier.label}
                  </p>
                  <p className="text-xs font-semibold text-[#EF4A23] mt-1">
                    {homePage.budgetCardCtaText || 'View laptops'}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. Featured Products Grid (Each Row Side-by-Side by Brand + Right Arrow to View All Models) */}
      {sectionVisibility.featuredProducts !== false && (
        <section
          id="storefront-catalog-section"
          ref={catalogRef}
          className="space-y-4 scroll-mt-28"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h3 className="text-lg sm:text-xl font-bold tracking-tight">
                {selectedBrand !== 'All' ? (
                  <span className="text-slate-950">
                    {formatOfficialBrandName(selectedBrand)}
                  </span>
                ) : activeBudgetTier ? (
                  <>
                    <span className="text-slate-950">Laptops · </span>
                    <span className="text-[#EF4A23]">{activeBudgetTier.label}</span>
                  </>
                ) : (
                  renderTwoToneTitle(homePage.productsSectionTitle || 'Featured Products')
                )}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                {selectedBrand !== 'All'
                  ? `Showing all ${formatOfficialBrandName(selectedBrand)} models`
                  : activeBudgetTier
                  ? `Showing laptops priced ${activeBudgetTier.label}`
                  : featuredTag
                  ? `Showing ${featuredTag}`
                  : selectedCategory === 'All'
                  ? homePage.productsSectionSubtitle
                  : `Showing ${selectedCategory}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Filter products..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-56"
                />
              </div>
              {(selectedCategory !== 'All' ||
                featuredTag !== '' ||
                selectedBrand !== 'All' ||
                selectedBudgetId !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectFeaturedTag('');
                    onSelectCategory('All');
                    setSelectedBrand('All');
                    setSelectedBudgetId(null);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Show All Products
                </button>
              )}
            </div>
          </div>

          {(() => {
            const renderProductCard = (
              product: (typeof products)[number],
              sizeClass = ''
            ) => {
              const isOut = product.stock === 0;
              const customBadge = homePage.featuredProductBadges?.[product.id];
              const effectivePrice = getEffectiveProductPrice(product);
              const hasDiscount = (product.discount ?? 0) > 0;
              const officialBrand = formatOfficialBrandName(product.brand);

              return (
                <article
                  key={product.id}
                  className={`group relative bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_-2px_rgba(8,22,33,0.05)] hover:shadow-[0_16px_34px_-12px_rgba(8,22,33,0.14)] hover:-translate-y-0.5 transition-all duration-200 ${sizeClass}`}
                >
                  <div>
                    {/* Neutral Studio Image Backdrop */}
                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.id)}
                      className="relative w-full aspect-[4/3] bg-[#F8FAFC] border-b border-slate-100 overflow-hidden flex items-center justify-center cursor-pointer"
                      aria-label={`View details for ${product.name}`}
                    >
                      {customBadge && (
                        <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded bg-[#EF4A23] text-white text-[10px] font-bold shadow-xs">
                          {customBadge}
                        </span>
                      )}
                      {product.imageUrl && !brokenImages[product.id] ? (
                        <OptimizedImage
                          src={product.imageUrl}
                          alt={product.name}
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [product.id]: true,
                            }))
                          }
                          className="w-full h-full object-contain p-3.5 group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <div className="p-3 w-full h-full flex items-center justify-center">
                          <HardwareIllustration
                            category={product.category}
                            brand={product.brand}
                          />
                        </div>
                      )}
                    </button>

                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-500">
                          {officialBrand}
                        </span>
                        <span
                          className={`font-semibold whitespace-nowrap ${
                            isOut ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : 'In Stock'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="text-left text-[15px] font-bold text-slate-900 group-hover:text-[#3749BB] leading-snug line-clamp-2 min-h-[2.6rem] transition-colors cursor-pointer"
                      >
                        {product.name}
                      </button>

                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {product.subCategory || product.category} ·{' '}
                        {product.condition || 'Brand New'} ·{' '}
                        {product.warrantyPeriod}
                      </p>

                      {(product.displaySize ||
                        product.ram ||
                        product.ssd ||
                        product.hdd) && (
                        <p className="text-[11px] font-medium text-[#3749BB] line-clamp-1 pt-0.5">
                          {[
                            product.displaySize,
                            product.ram,
                            product.ssd,
                            product.hdd && product.hdd.toLowerCase() !== 'none'
                              ? product.hdd
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 pb-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <span className="text-base font-extrabold text-[#EF4A23] font-mono-num">
                        {formatBDT(effectivePrice)}
                      </span>
                      {hasDiscount && (
                        <span className="text-[11px] text-slate-400 line-through font-mono-num">
                          {formatBDT(product.sellingPrice)}
                        </span>
                      )}
                    </div>
                    {isOut ? (
                      <button
                        type="button"
                        onClick={() => setNotifyProduct(product)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-50 hover:bg-[#EF4A23] text-[#EF4A23] hover:text-white border border-amber-200 hover:border-[#EF4A23] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Bell className="w-3 h-3" />
                        <span>Notify Me</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#3749BB] hover:text-[#2a3998] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>View Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            };

            if (selectedBrand !== 'All') {
              if (selectedBrandModels.length === 0) {
                return (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
                    <p className="text-sm font-semibold text-slate-700">
                      No models found for{' '}
                      <span className="text-[#3749BB]">
                        {formatOfficialBrandName(selectedBrand)}
                      </span>
                      .
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedBrand('All')}
                      className="px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Show All Products
                    </button>
                  </div>
                );
              }

              return (
                <div
                  className={`grid gap-4 ${
                    previewMode
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                  }`}
                >
                  {selectedBrandModels.map((product) => renderProductCard(product))}
                </div>
              );
            }

            if (brandSections.length === 0) {
              return (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-slate-700">
                    No products currently listed under{' '}
                    <span className="text-[#3749BB]">
                      {featuredTag || selectedCategory}
                    </span>
                    .
                  </p>
                  <p className="text-xs text-slate-500">
                    Add products with this category or tag from the Products menu, or browse all items.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFeaturedTag('');
                      onSelectCategory('All');
                      onSearchChange('');
                      setSelectedBrand('All');
                    }}
                    className="px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Show All Products
                  </button>
                </div>
              );
            }

            const isCuratedOnlyGrid =
              !featuredTag &&
              selectedCategory === 'All' &&
              !searchQuery.trim() &&
              !activeBudgetTier &&
              (homePage.featuredProductsMode ?? 'all') === 'curated-only' &&
              (homePage.featuredProductIds?.length ?? 0) > 0;

            if (isCuratedOnlyGrid && filteredProducts.length > 0) {
              return (
                <div
                  className={`grid gap-4 ${
                    previewMode
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                  }`}
                >
                  {filteredProducts.map((product) => renderProductCard(product))}
                </div>
              );
            }

            return (
              <div className="space-y-4">
                {brandSections.map((section) => (
                  <div key={section.brand} className="relative">
                    <div
                      className="flex flex-nowrap items-stretch gap-4 overflow-x-auto no-scrollbar pb-1.5 pr-11 sm:pr-10 snap-x snap-mandatory scroll-smooth"
                      style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                      {section.items.map((product) =>
                        renderProductCard(
                          product,
                          previewMode
                            ? 'w-[225px] sm:w-[calc((100%-16px)/2)] shrink-0 snap-start'
                            : 'w-[78%] sm:w-[46%] md:w-[32%] lg:w-[calc((100%-48px)/4)] shrink-0 snap-start'
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleBrandPick(section.brand)}
                      aria-label={`${section.brand} এর সব মডেল দেখুন`}
                      title={`${section.brand} এর সব মডেল দেখুন`}
                      className="flex absolute right-1 lg:-right-3.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white hover:bg-[#3749BB] text-[#3749BB] hover:text-white border border-slate-200 hover:border-[#3749BB] shadow-md items-center justify-center transition-all duration-200 cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
      )}

      {/* 7.9 Happy Customers Showcase */}
      <HomeShowcaseSections
        homePage={homePage}
        settings={settings}
        sectionVisibility={sectionVisibility}
        brokenImages={brokenImages}
        onImageError={(key) =>
          setBrokenImages((prev) => ({ ...prev, [key]: true }))
        }
      />

      {/* 8. Customer-Facing Dark Navy Footer */}
      {sectionVisibility.footer !== false && (
        <footer
          ref={footerRef}
          className="bg-[#081621] text-slate-300 rounded-xl px-6 py-8 sm:px-10 sm:py-9 space-y-6 shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: SUPPORT */}
            <div className="lg:col-span-3 space-y-3.5">
              <p className="text-[11px] font-semibold text-white uppercase tracking-[0.2em]">
                {footerConfig.supportTitle || 'SUPPORT'}
              </p>

              <div className="space-y-3">
                <a
                  href={`tel:${settings.phone.replace(/[^+\d]/g, '')}`}
                  className="w-full rounded-full border border-white/15 hover:border-[#EF4A23]/70 bg-white/[0.02] px-5 py-3 flex items-center gap-4 transition-colors group"
                >
                  <Phone className="w-4 h-4 text-white shrink-0" />
                  <div className="border-l border-white/15 pl-4 min-w-0">
                    <p className="text-[11px] text-slate-400 leading-tight">
                      {footerConfig.supportHours || '9 AM - 8 PM'}
                    </p>
                    <p className="text-base sm:text-lg font-bold text-[#EF4A23] group-hover:text-amber-400 transition-colors font-mono-num tabular-nums truncate">
                      {settings.phone}
                    </p>
                  </div>
                </a>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${settings.shopName} ${settings.address}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full text-left rounded-full border border-white/15 hover:border-[#EF4A23]/70 bg-white/[0.02] px-5 py-3 flex items-center gap-4 transition-colors group cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-white shrink-0" />
                  <div className="border-l border-white/15 pl-4 min-w-0">
                    <p className="text-[11px] text-slate-400 leading-tight">
                      Store Locator
                    </p>
                    <p className="text-sm sm:text-base font-bold text-[#EF4A23] group-hover:text-amber-400 transition-colors truncate">
                      Find Our Stores
                    </p>
                  </div>
                </a>
              </div>
            </div>

            {/* Middle Column: ABOUT US (3-column clean link grid) */}
            <div className="lg:col-span-6 space-y-3.5">
              <p className="text-[11px] font-semibold text-white uppercase tracking-[0.2em]">
                ABOUT US
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => handleCategoryPick('Laptops')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Laptops
                </button>
                <button
                  type="button"
                  onClick={() => handleCategoryPick('Desktop & Components')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Desktop &amp; PC
                </button>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey('about')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  About Us
                </button>

                <button
                  type="button"
                  onClick={() => setActivePolicyKey('delivery')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Online Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey('privacy')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey('terms')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Terms and Conditions
                </button>

                <button
                  type="button"
                  onClick={() => setActivePolicyKey('return')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Refund and Return Policy
                </button>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey('warranty')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Warranty Policy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('servicing-center');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Servicing Center
                </button>

                <button
                  type="button"
                  onClick={() => handleCategoryPick('Accessories')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Accessories
                </button>
                <button
                  type="button"
                  onClick={() => {
                    footerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                  }}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Contact Us
                </button>
                <button
                  type="button"
                  onClick={() => handleCategoryPick('All')}
                  className="text-left hover:text-[#EF4A23] transition-colors py-0.5 cursor-pointer"
                >
                  Top Brands
                </button>
              </div>
            </div>

            {/* Right Column: STAY CONNECTED */}
            <div className="lg:col-span-3 space-y-2.5 text-xs">
              <p className="text-[11px] font-semibold text-white uppercase tracking-[0.2em]">
                STAY CONNECTED
              </p>

              <p className="font-bold text-white text-sm">{settings.shopName}</p>
              <p className="text-slate-400 leading-relaxed">
                Head Office: {settings.address}
              </p>
              <div className="pt-0.5 space-y-1">
                <p className="text-slate-400">
                  Hotline:{' '}
                  <a
                    href={`tel:${settings.phone.replace(/[^+\d]/g, '')}`}
                    className="text-[#EF4A23] hover:text-amber-400 font-semibold font-mono-num"
                  >
                    {settings.phone}
                  </a>
                </p>
                <p className="text-slate-400">Email:</p>
                <a
                  href="mailto:support@bestlaptopbd.com"
                  className="inline-block text-[#EF4A23] hover:text-amber-400 transition-colors font-medium"
                >
                  support@bestlaptopbd.com
                </a>
              </div>
            </div>
          </div>

          {/* Middle Action & Social Strip */}
          <div className="border-y border-white/10 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-400">
                Quick Access on {settings.shopName}:
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('cart');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-white/25 hover:border-[#EF4A23] bg-white/[0.03] hover:bg-white/[0.06] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5 text-slate-200" />
                  <span className="text-left leading-tight">
                    <span className="block text-[9px] text-slate-400">Order Now</span>
                    <span className="block text-[11px] font-bold">
                      Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('servicing-center');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-white/25 hover:border-[#EF4A23] bg-white/[0.03] hover:bg-white/[0.06] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5 text-slate-200" />
                  <span className="text-left leading-tight">
                    <span className="block text-[9px] text-slate-400">Tech Support</span>
                    <span className="block text-[11px] font-bold">Servicing Center</span>
                  </span>
                </button>
              </div>
            </div>

            {sectionVisibility.socialLinks !== false &&
              (() => {
                const waDigits = (settings.whatsappNumber || settings.phone || '').replace(
                  /\D/g,
                  ''
                );
                const waIntl = waDigits.startsWith('0')
                  ? `88${waDigits}`
                  : waDigits.startsWith('88')
                  ? waDigits
                  : `88${waDigits}`;
                const waUrl = waDigits ? `https://wa.me/${waIntl}` : '';
                const fbUrl = normalizeSocialUrl(
                  footerConfig.facebookUrl ?? 'https://www.facebook.com'
                );
                const ytUrl = normalizeSocialUrl(
                  footerConfig.youtubeUrl ?? 'https://www.youtube.com'
                );
                const igUrl = normalizeSocialUrl(
                  footerConfig.instagramUrl ?? 'https://www.instagram.com'
                );

                return (
                  <div className="flex items-center gap-2.5">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Chat on WhatsApp"
                        title="WhatsApp"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#16a34a] text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <WhatsAppBrandIcon className="w-4 h-4" />
                      </a>
                    )}
                    {fbUrl && (
                      <a
                        href={fbUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Follow us on Facebook"
                        title="Facebook"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#1877F2] text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <FacebookBrandIcon className="w-4 h-4" />
                      </a>
                    )}
                    {ytUrl && (
                      <a
                        href={ytUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Subscribe on YouTube"
                        title="YouTube"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#FF0000] text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <YouTubeBrandIcon className="w-4 h-4" />
                      </a>
                    )}
                    {igUrl && (
                      <a
                        href={igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Follow us on Instagram"
                        title="Instagram"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#dd2a7b] text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <InstagramBrandIcon className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                );
              })()}
          </div>

          {/* Bottom Copyright Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-400">
            <span>
              {footerConfig.copyrightText || `© 2026 ${settings.shopName} | All rights reserved`}
            </span>
            <div className="flex items-center gap-4">
              <span>
                {footerConfig.tagline || `Powered By: ${settings.shopName}`}
              </span>
              {!previewMode && (
                <a
                  href={
                    typeof window !== 'undefined'
                      ? `${window.location.pathname}?tab=admin`
                      : '/?tab=admin'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    if (!e.currentTarget.getAttribute('href') && onOpenAdminPanel) {
                      e.preventDefault();
                      onOpenAdminPanel();
                    }
                  }}
                  title="Open Admin Panel in a new tab (Home Page stays open here)"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  <span>Admin Panel</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </footer>
      )}

      {/* Footer Store Policy Information Modal */}
      {activePolicyKey && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setActivePolicyKey(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <h4 className="text-sm font-bold">
                {activePolicyKey === 'about' && `About ${settings.shopName}`}
                {activePolicyKey === 'delivery' && 'Online Delivery Policy'}
                {activePolicyKey === 'return' && 'Refund and Return Policy'}
                {activePolicyKey === 'privacy' && 'Privacy Policy'}
                {activePolicyKey === 'terms' && 'Terms and Conditions'}
                {activePolicyKey === 'warranty' && 'Warranty & Support Policy'}
              </h4>
              <button
                type="button"
                onClick={() => setActivePolicyKey(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close policy dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-600 leading-relaxed">
              {activePolicyKey === 'about' && (
                <>
                  <p>
                    <strong className="text-slate-900">{settings.shopName}</strong> is your
                    trusted showroom in Bangladesh for 100% authentic laptops, desktops,
                    accessories, and official warranty support.
                  </p>
                  <p>Showroom Address: {settings.address}</p>
                </>
              )}
              {activePolicyKey === 'delivery' && (
                <p>
                  We offer fast home delivery inside Dhaka (24 hours) and nationwide courier
                  delivery across all 64 districts (48–72 hours), with Cash on Delivery, bKash,
                  Nagad, and Store Pickup options.
                </p>
              )}
              {activePolicyKey === 'return' && (
                <p>
                  All unopened or defective hardware items are eligible for easy replacement or
                  return within 7 days of delivery alongside the original invoice and packaging.
                </p>
              )}
              {activePolicyKey === 'privacy' && (
                <p>
                  Customer name, phone number, and delivery address are used solely to confirm
                  orders, issue warranty invoices, and arrange courier shipping.
                </p>
              )}
              {activePolicyKey === 'terms' && (
                <p>
                  Product prices, warranty coverage, and stock availability reflect real-time
                  showroom inventory. All orders include an official {settings.shopName} invoice.
                </p>
              )}
              {activePolicyKey === 'warranty' && <p>{settings.warrantyNote}</p>}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePolicyKey(null)}
                  className="px-4 py-2 bg-[#081621] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Action Interactive Modals */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <h4 className="text-sm font-bold">
                {activeModal === 'complain' && 'Raise a Complain'}
                {activeModal === 'laptop-finder' && 'Laptop Finder'}
              </h4>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === 'complain' && (
              <form onSubmit={handleSubmitComplain} className="p-5 space-y-3">
                <p className="text-xs text-slate-500 leading-relaxed">
                  Share your feedback, suggestion, or complaint about {settings.shopName}.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fbName}
                    onChange={(e) => setFbName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={fbPhone}
                    onChange={(e) => setFbPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Feedback or Complaint *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={fbMsg}
                    onChange={(e) => setFbMsg(e.target.value)}
                    placeholder="Write your feedback or query..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#EF4A23] hover:bg-[#d83e19] rounded-lg cursor-pointer"
                  >
                    Submit
                  </button>
                </div>
              </form>
            )}

            {activeModal === 'laptop-finder' && (
              <div className="p-5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Maximum Budget</span>
                    <span className="font-mono-num text-[#EF4A23]">
                      {formatBDT(finderMaxBudget)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={30000}
                    max={250000}
                    step={5000}
                    value={finderMaxBudget}
                    onChange={(e) => setFinderMaxBudget(Number(e.target.value))}
                    className="w-full accent-[#EF4A23]"
                  />
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {finderMatches.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      No laptops within {formatBDT(finderMaxBudget)}. Increase budget slider.
                    </p>
                  ) : (
                    finderMatches.map((laptop) => (
                      <button
                        key={laptop.id}
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenProduct(laptop.id);
                        }}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {laptop.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {[laptop.ram, laptop.ssd, laptop.displaySize]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#EF4A23] font-mono-num shrink-0">
                          {formatBDT(getEffectiveProductPrice(laptop))}
                        </span>
                      </button>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    handleCategoryPick('Laptops');
                  }}
                  className="w-full py-2.5 bg-[#3749BB] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  View All Laptops
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Promotional Popup */}
      {!previewMode &&
        sectionVisibility.warrantyPopup !== false &&
        warrantyPopupConfig.enabled !== false &&
        showWarrantyPopup && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${warrantyPopupConfig.topText ?? ''} ${warrantyPopupConfig.highlightText ?? ''} ${warrantyPopupConfig.bottomText ?? ''}`.trim() || 'Promotional Offer'}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
            onClick={dismissWarrantyPopup}
          >
            <div
              onClick={(e) => {
                e.stopPropagation();
                dismissWarrantyPopup();
                handleCategoryPick(warrantyPopupConfig.targetCategory || 'Laptops');
              }}
              className="relative w-full max-w-[540px] aspect-[540/470] rounded-2xl overflow-hidden shadow-2xl bg-[#FFD000] cursor-pointer select-none"
            >
              {warrantyPopupConfig.imageUrl && !brokenImages['warranty_popup_custom'] ? (
                <img
                  src={warrantyPopupConfig.imageUrl}
                  alt={warrantyPopupConfig.topText || 'Promotional Offer'}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, warranty_popup_custom: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <>
                  {/* Sunburst Rays, Halftone Dots, Organic Blob & Megaphone Artwork */}
                  <svg
                    viewBox="0 0 540 470"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      <pattern
                        id="warrantyHalftoneDots"
                        width="12"
                        height="12"
                        patternUnits="userSpaceOnUse"
                      >
                        <circle cx="4" cy="4" r="2.1" fill="#0F172A" opacity="0.82" />
                      </pattern>
                    </defs>

                    <rect width="540" height="470" fill="#FFD200" />
                    <g fill="#FFC200">
                      <polygon points="270,235 0,0 75,0" />
                      <polygon points="270,235 155,0 235,0" />
                      <polygon points="270,235 315,0 395,0" />
                      <polygon points="270,235 465,0 540,0" />
                      <polygon points="270,235 540,70 540,160" />
                      <polygon points="270,235 540,255 540,345" />
                      <polygon points="270,235 540,420 460,470" />
                      <polygon points="270,235 385,470 300,470" />
                      <polygon points="270,235 220,470 135,470" />
                      <polygon points="270,235 60,470 0,400" />
                      <polygon points="270,235 0,315 0,225" />
                      <polygon points="270,235 0,145 0,65" />
                    </g>

                    <circle cx="405" cy="195" r="82" fill="url(#warrantyHalftoneDots)" />
                    <circle cx="135" cy="275" r="72" fill="url(#warrantyHalftoneDots)" />

                    <path
                      d="M118,92 C168,40 245,64 318,74 C396,84 484,82 496,158 C508,236 456,310 426,382 C398,448 338,470 250,470 C158,470 76,434 62,366 C48,298 76,252 64,194 C52,136 82,126 118,92 Z"
                      fill="#FFFFFF"
                    />
                    <path
                      d="M112,86 C168,54 228,108 294,78 C360,48 446,40 468,128 C488,210 422,256 446,326 C470,394 404,458 310,450 C216,442 152,434 94,376 C36,318 82,258 66,196 C50,134 68,112 112,86 Z"
                      fill="#0095FF"
                    />

                    <g transform="translate(8, 250) rotate(-18 90 120)">
                      <path
                        d="M46,125 L68,125 L82,175 C84,182 78,188 71,188 L56,188 C49,188 45,182 46,174 Z"
                        fill="#475569"
                        stroke="#0F172A"
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                      />
                      <ellipse
                        cx="32"
                        cy="96"
                        rx="13"
                        ry="22"
                        fill="#0284C7"
                        stroke="#0F172A"
                        strokeWidth="3.5"
                      />
                      <path
                        d="M34,74 L132,36 L132,156 L34,118 Z"
                        fill="#E2E8F0"
                        stroke="#0F172A"
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M44,80 L84,64 L84,128 L44,112 Z"
                        fill="#38BDF8"
                        stroke="#0F172A"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <ellipse
                        cx="134"
                        cy="96"
                        rx="19"
                        ry="62"
                        fill="#FACC15"
                        stroke="#0F172A"
                        strokeWidth="3.5"
                      />
                      <ellipse
                        cx="131"
                        cy="96"
                        rx="11"
                        ry="45"
                        fill="#D97706"
                        stroke="#0F172A"
                        strokeWidth="3"
                      />
                      <line x1="164" y1="68" x2="188" y2="54" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
                      <line x1="168" y1="96" x2="196" y2="96" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
                      <line x1="164" y1="124" x2="188" y2="138" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
                    </g>
                  </svg>

                  {/* Centered High-Contrast Copy */}
                  <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-6 sm:px-10 text-center pb-4">
                    <p className="text-[28px] sm:text-[38px] font-black text-slate-950 leading-[1.15] tracking-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.35)]">
                      {warrantyPopupConfig.topText}
                    </p>
                    <p className="mt-1 text-[44px] sm:text-[62px] font-black text-[#6B2D00] leading-[1.08] tracking-tight">
                      {warrantyPopupConfig.highlightText}
                    </p>
                    <p className="mt-2 text-[22px] sm:text-[30px] font-extrabold text-white leading-[1.2] drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)]">
                      {warrantyPopupConfig.bottomText}
                    </p>
                  </div>
                </>
              )}

              {/* Close Button Top-Right */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissWarrantyPopup();
                }}
                aria-label="Close warranty promotion"
                className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-md bg-white hover:bg-slate-100 border border-slate-900/80 text-slate-950 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        )}

      {/* Floating WhatsApp Contact Logo & Popup */}
      {!previewMode && sectionVisibility.whatsappWidget !== false && <WhatsAppWidget />}

      <StockNotifyModal
        product={notifyProduct}
        onClose={() => setNotifyProduct(null)}
      />
    </div>
  );
}
