import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Grid,
  ImagePlus,
  LayoutTemplate,
  MapPin,
  Megaphone,
  Navigation,
  Package,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  FEATURED_SUBCATEGORIES,
  FeaturedIconKey,
  HomeBannerSlide,
  HomeBlogPost,
  HomeCustomerPhoto,
  HomeFeaturedCategoryItem,
  HomePageConfig,
  HomeQuickActionItem,
  HomeSectionVisibility,
  HomeTopBrandLogoItem,
  HomeTopCategoryItem,
  HomeTrustHighlightItem,
  HomeWarrantyPopupConfig,
  PRODUCT_CATEGORIES,
  Product,
  ProductCategory,
} from '../types/store';
import {
  createDefaultCustomerPhotos,
  createDefaultFeaturedCategories,
  createDefaultHomePageConfig,
  createDefaultTopBrandLogos,
  createDefaultTopCategoryBar,
  createDefaultTrustHighlights,
  createDefaultWarrantyPopupConfig,
} from '../data/seedData';
import { useStore } from '../context/StoreContext';
import { uploadStoreImageWithFallback } from '../utils/firebaseStorage';
import { formatBDT, formatOfficialBrandName, generateId } from '../utils/format';
import { getYouTubeThumbnailUrl, getYouTubeWatchUrl } from '../utils/youtube';
import {
  FEATURED_ICON_OPTIONS,
  FeaturedCategoryIcon,
} from './FeaturedCategoryIcons';
import { BrandWordmark } from './HomeShowcaseSections';
import { ServicingCenterEditorSection } from './ServicingCenterEditorSection';

type EditorSectionTab =
  | 'all'
  | 'top-nav'
  | 'hero'
  | 'top-brands'
  | 'actions'
  | 'featured-category'
  | 'featured-products'
  | 'blog'
  | 'servicing'
  | 'footer'
  | 'visibility';

const SECTION_TAB_GROUPS: {
  label: string;
  items: { id: EditorSectionTab; label: string; icon: React.ReactNode }[];
}[] = [
  {
    label: 'Header & Hero',
    items: [
      { id: 'top-nav', label: 'Top Category Bar', icon: <Navigation className="w-3.5 h-3.5" /> },
      { id: 'hero', label: 'Hero & Promos', icon: <ImagePlus className="w-3.5 h-3.5" /> },
      { id: 'actions', label: 'Notice & Popup', icon: <Megaphone className="w-3.5 h-3.5" /> },
    ],
  },
  {
    label: 'Catalog & Brands',
    items: [
      { id: 'featured-category', label: 'Featured Category', icon: <Grid className="w-3.5 h-3.5" /> },
      { id: 'featured-products', label: 'Featured Products', icon: <Package className="w-3.5 h-3.5" /> },
      { id: 'top-brands', label: 'Top Brands', icon: <Award className="w-3.5 h-3.5" /> },
    ],
  },
  {
    label: 'Pages & Contact',
    items: [
      { id: 'servicing', label: 'Servicing Center', icon: <Wrench className="w-3.5 h-3.5" /> },
      { id: 'blog', label: 'Blog Posts', icon: <BookOpen className="w-3.5 h-3.5" /> },
      { id: 'footer', label: 'Footer & Map', icon: <MapPin className="w-3.5 h-3.5" /> },
    ],
  },
  {
    label: 'Controls',
    items: [
      { id: 'visibility', label: 'Show / Hide', icon: <Sliders className="w-3.5 h-3.5" /> },
      { id: 'all', label: 'All Sections', icon: <LayoutTemplate className="w-3.5 h-3.5" /> },
    ],
  },
];

const VISIBILITY_ITEMS: {
  key: keyof HomeSectionVisibility;
  label: string;
}[] = [
  { key: 'topCategoryBar', label: 'Top Header Category Line' },
  { key: 'hero', label: 'Hero Carousel & Promo Cards' },
  { key: 'trustStrip', label: 'Trust Highlights Strip (Above Notice)' },
  { key: 'marquee', label: 'Scrolling Notice Ticker' },
  { key: 'quickActions', label: 'Quick Action Cards' },
  { key: 'featuredCategories', label: 'Featured Category Slider' },
  { key: 'featuredProducts', label: 'Featured Products Grid' },
  { key: 'shopByBrand', label: 'Top Brands Strip' },
  { key: 'happyCustomers', label: 'Happy Customers Gallery' },
  { key: 'blog', label: 'Tech Guides & Blog' },
  { key: 'googleMap', label: 'Showroom Google Map' },
  { key: 'socialLinks', label: 'Social Media Icons (Footer)' },
  { key: 'whatsappWidget', label: 'WhatsApp Floating Popup' },
  { key: 'warrantyPopup', label: 'Warranty Promotional Popup' },
  { key: 'footer', label: 'Storefront Footer' },
];

const EDITOR_VISIBLE_TABS: EditorSectionTab[] = [
  'all',
  'hero',
  'top-brands',
  'actions',
  'servicing',
  'blog',
  'visibility',
];

const EDITOR_VISIBILITY_KEYS: (keyof HomeSectionVisibility)[] = [
  'hero',
  'shopByBrand',
  'trustStrip',
  'marquee',
  'warrantyPopup',
  'blog',
];

function SerialOrderInput({
  value,
  max,
  ariaLabel,
  className,
  onCommit,
}: {
  value: number;
  max: number;
  ariaLabel: string;
  className: string;
  onCommit: (nextPos: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseInt(text, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, parsed);
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
      className={className}
    />
  );
}

export function HomePageEditorView() {
  const {
    state,
    updateHomePage,
    updateSettings,
    resetHomePage,
    addProduct,
    updateProduct,
    getApiAuthHeader,
    isFirebaseAdmin,
    isEditorOnly,
    notify,
  } = useStore();

  const [draft, setDraftRaw] = useState<HomePageConfig>(
    () => state.homePage ?? createDefaultHomePageConfig()
  );
  const [autoSync, setAutoSync] = useState(true);
  const lastSyncedJsonRef = useRef<string>(
    JSON.stringify(state.homePage ?? createDefaultHomePageConfig())
  );
  const lastUserEditAtRef = useRef<number>(0);
  const hasUnsyncedDraftRef = useRef<boolean>(false);
  const skipNextAutoPushRef = useRef<boolean>(false);
  const setDraft: React.Dispatch<React.SetStateAction<HomePageConfig>> = (updater) => {
    lastUserEditAtRef.current = Date.now();
    hasUnsyncedDraftRef.current = true;
    setDraftRaw(updater);
  };

  const [activeSection, setActiveSection] = useState<EditorSectionTab>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  // Featured Products Editor Local State
  const [productSearch, setProductSearch] = useState('');
  const [productBrandFilter, setProductBrandFilter] = useState('All');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productDraft, setProductDraft] = useState<Partial<Product>>({});
  const [showQuickAddProduct, setShowQuickAddProduct] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('');
  const [newProdCategory, setNewProdCategory] =
    useState<ProductCategory>('Laptops');
  const [newProdSubCategory, setNewProdSubCategory] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdBuyPrice, setNewProdBuyPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('5');
  const [newProdWarranty, setNewProdWarranty] = useState('1 Year Official Warranty');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdImage, setNewProdImage] = useState('');
  const [newProdGallery, setNewProdGallery] = useState<string[]>(['', '', '']);

  // Showroom Contact & WhatsApp Number (synced with Shop Settings)
  const [shopPhone, setShopPhoneRaw] = useState(state.settings.phone);
  const [shopAddress, setShopAddressRaw] = useState(state.settings.address);
  const [whatsappNumber, setWhatsappNumberRaw] = useState(
    state.settings.whatsappNumber ?? ''
  );
  const contactDirtyRef = useRef(false);
  const setShopPhone = (val: string) => {
    contactDirtyRef.current = true;
    setShopPhoneRaw(val);
  };
  const setShopAddress = (val: string) => {
    contactDirtyRef.current = true;
    setShopAddressRaw(val);
  };
  const setWhatsappNumber = (val: string) => {
    contactDirtyRef.current = true;
    setWhatsappNumberRaw(val);
  };

  // Blog Post Editor Local State
  const [newBlogTitle, setNewBlogTitle] = useState('');
  const [newBlogCategory, setNewBlogCategory] = useState('Buying Guide');
  const [newBlogSummary, setNewBlogSummary] = useState('');
  const [newBlogContent, setNewBlogContent] = useState('');
  const [newBlogImage, setNewBlogImage] = useState('');
  const [newBlogPublished, setNewBlogPublished] = useState(true);
  const [editingBlogId, setEditingBlogId] = useState<string | null>(null);

  // Top Brands Logo Manager Local State
  const [newTopBrandName, setNewTopBrandName] = useState('');
  const [newTopBrandLogoUrl, setNewTopBrandLogoUrl] = useState('');
  const [uploadingBrandKey, setUploadingBrandKey] = useState<string | null>(null);

  // Sync external updates (Stock In, Products, Cross-tab, Firestore, Reset) into draft ONLY when user is not actively editing
  useEffect(() => {
    if (!state.homePage) return;
    const incomingJson = JSON.stringify(state.homePage);
    if (incomingJson === lastSyncedJsonRef.current) {
      return;
    }
    const recentlyEdited = Date.now() - lastUserEditAtRef.current < 1800;
    if (hasUnsyncedDraftRef.current || recentlyEdited) {
      return;
    }
    lastSyncedJsonRef.current = incomingJson;
    skipNextAutoPushRef.current = true;
    setDraftRaw(state.homePage);
  }, [state.homePage]);

  // Live Auto-Sync draft changes back to live Home Page
  useEffect(() => {
    if (!autoSync) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      hasUnsyncedDraftRef.current = false;
      return;
    }
    if (draft.slides.length === 0) return;
    const draftJson = JSON.stringify(draft);
    if (draftJson === lastSyncedJsonRef.current) {
      hasUnsyncedDraftRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      lastSyncedJsonRef.current = draftJson;
      hasUnsyncedDraftRef.current = false;
      updateHomePage(draft, { silent: true });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft, autoSync, updateHomePage]);

  useEffect(() => {
    if (contactDirtyRef.current) return;
    setShopPhoneRaw(state.settings.phone);
    setShopAddressRaw(state.settings.address);
    setWhatsappNumberRaw(state.settings.whatsappNumber ?? '');
  }, [state.settings.phone, state.settings.address, state.settings.whatsappNumber]);

  useEffect(() => {
    if (isEditorOnly && !EDITOR_VISIBLE_TABS.includes(activeSection)) {
      setActiveSection('all');
    }
  }, [isEditorOnly, activeSection]);

  const showBlock = (tab: EditorSectionTab) => {
    if (
      isEditorOnly &&
      !['hero', 'top-brands', 'actions', 'servicing', 'blog', 'visibility'].includes(tab)
    ) {
      return false;
    }
    return activeSection === 'all' || activeSection === tab;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.slides.length === 0) {
      notify('At least one Hero Slide is required.', 'error');
      return;
    }
    lastSyncedJsonRef.current = JSON.stringify(draft);
    hasUnsyncedDraftRef.current = false;
    lastUserEditAtRef.current = Date.now();
    updateHomePage(draft);
    if (isEditorOnly) return;
    const nextPhone = shopPhone.trim() || state.settings.phone;
    const nextAddr = shopAddress.trim() || state.settings.address;
    const nextWa = whatsappNumber.trim() || undefined;
    contactDirtyRef.current = false;
    if (
      nextPhone !== state.settings.phone ||
      nextAddr !== state.settings.address ||
      nextWa !== state.settings.whatsappNumber
    ) {
      updateSettings({
        phone: nextPhone,
        address: nextAddr,
        whatsappNumber: nextWa,
      });
    }
  };

  const handleSlideChange = (
    idx: number,
    patch: Partial<HomeBannerSlide>
  ) => {
    setDraft((prev) => ({
      ...prev,
      slides: prev.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddSlide = () => {
    const newSlide: HomeBannerSlide = {
      id: generateId('slide'),
      eyebrow: 'NEW OFFER',
      headline: 'নতুন স্পেশাল অফার',
      highlight: 'আকর্ষণীয় ডিসকাউন্ট ও অফিশিয়াল ওয়ারেন্টি',
      subtext: 'Authentic Laptops & Accessories at Best Laptop BD',
      cta: 'Shop Now',
      category: 'All',
    };
    setDraft((prev) => ({
      ...prev,
      slides: [...prev.slides, newSlide],
    }));
  };

  const handleRemoveSlide = (idx: number) => {
    if (draft.slides.length <= 1) {
      notify('Minimum 1 hero slide must remain.', 'error');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, i) => i !== idx),
    }));
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.slides.length) return;
    setDraft((prev) => {
      const next = [...prev.slides];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, slides: next };
    });
  };

  const handleUploadImage = async (
    file: File | undefined,
    onResult: (dataUrl: string) => void,
    maxDim = 960,
    quality = 0.82
  ) => {
    if (!file) return;
    try {
      const authHeader = await getApiAuthHeader();
      const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
      const url = await uploadStoreImageWithFallback(file, 'banners', {
        maxDim,
        quality,
        authToken: token,
        preferFirebaseStorage: isFirebaseAdmin,
      });
      onResult(url);
      if (url.startsWith('https://') || url.startsWith('/api/uploads/')) {
        notify('Image uploaded!', 'success');
      }
    } catch {
      notify('Could not process selected image.', 'error');
    }
  };

  // --- Top Brands Logo Helpers ---
  const topBrandLogosList: HomeTopBrandLogoItem[] = Array.isArray(draft.topBrandLogos)
    ? draft.topBrandLogos
    : createDefaultTopBrandLogos();

  const handleAddTopBrandLogo = () => {
    const cleanName = newTopBrandName.trim();
    const cleanUrl = newTopBrandLogoUrl.trim();
    if (!cleanName && !cleanUrl) {
      notify('Please enter a brand name or upload a logo.', 'error');
      return;
    }
    const nextItem: HomeTopBrandLogoItem = {
      id: generateId('tbrand'),
      name: cleanName || `Brand ${topBrandLogosList.length + 1}`,
      logoUrl: cleanUrl,
    };
    setDraft((prev) => ({
      ...prev,
      topBrandLogos: [
        ...(Array.isArray(prev.topBrandLogos)
          ? prev.topBrandLogos
          : createDefaultTopBrandLogos()),
        nextItem,
      ],
    }));
    setNewTopBrandName('');
    setNewTopBrandLogoUrl('');
    notify('Brand logo added to Top Brands.', 'success');
  };

  const handleUpdateTopBrandLogo = (
    id: string,
    patch: Partial<HomeTopBrandLogoItem>
  ) => {
    setDraft((prev) => {
      const list = Array.isArray(prev.topBrandLogos)
        ? prev.topBrandLogos
        : createDefaultTopBrandLogos();
      return {
        ...prev,
        topBrandLogos: list.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        ),
      };
    });
  };

  const handleDeleteTopBrandLogo = (id: string) => {
    setDraft((prev) => {
      const list = Array.isArray(prev.topBrandLogos)
        ? prev.topBrandLogos
        : createDefaultTopBrandLogos();
      return {
        ...prev,
        topBrandLogos: list.filter((item) => item.id !== id),
      };
    });
  };

  const handleMoveTopBrandLogo = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const list = [
        ...(Array.isArray(prev.topBrandLogos)
          ? prev.topBrandLogos
          : createDefaultTopBrandLogos()),
      ];
      const target = idx + dir;
      if (target < 0 || target >= list.length) return prev;
      const [moved] = list.splice(idx, 1);
      list.splice(target, 0, moved);
      return { ...prev, topBrandLogos: list };
    });
  };

  // --- Quick Actions Helpers ---
  const quickActionsList: HomeQuickActionItem[] = (
    draft.quickActions ?? createDefaultHomePageConfig().quickActions ?? []
  ).filter((qa) => (qa.id as string) !== 'ac-calc');

  const handleQuickActionChange = (
    id: HomeQuickActionItem['id'],
    patch: Partial<HomeQuickActionItem>
  ) => {
    const next = quickActionsList.map((qa) =>
      qa.id === id ? { ...qa, ...patch } : qa
    );
    setDraft((prev) => ({ ...prev, quickActions: next }));
  };

  // --- Top Category Bar Helpers ---
  const topCategoryBarList: HomeTopCategoryItem[] =
    draft.topCategoryBar && draft.topCategoryBar.length > 0
      ? draft.topCategoryBar
      : createDefaultTopCategoryBar();

  const handleUpdateTopNavItem = (
    idx: number,
    patch: Partial<HomeTopCategoryItem>
  ) => {
    const next = topCategoryBarList.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    setDraft((prev) => ({ ...prev, topCategoryBar: next }));
  };

  const handleAddTopNavItem = () => {
    const newItem: HomeTopCategoryItem = {
      id: generateId('top'),
      label: 'New Link',
      coreCategory: 'All',
      visible: true,
    };
    setDraft((prev) => ({
      ...prev,
      topCategoryBar: [newItem, ...topCategoryBarList],
    }));
  };

  const handleRemoveTopNavItem = (idx: number) => {
    if (topCategoryBarList.length <= 1) {
      notify('At least 1 top category link is recommended.', 'error');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      topCategoryBar: topCategoryBarList.filter((_, i) => i !== idx),
    }));
  };

  const handleMoveTopNavItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= topCategoryBarList.length) return;
    const next = [...topCategoryBarList];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setDraft((prev) => ({ ...prev, topCategoryBar: next }));
  };

  // --- Featured Category Helpers ---
  const featuredCategoriesList: HomeFeaturedCategoryItem[] =
    draft.featuredCategories ?? createDefaultFeaturedCategories();

  const availableSubcategories = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const pushUnique = (val?: string) => {
      const clean = (val ?? '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    FEATURED_SUBCATEGORIES.forEach((s) => pushUnique(s));
    featuredCategoriesList.forEach((cat) => {
      if (!cat.coreCategory) pushUnique(cat.id);
    });
    state.products.forEach((p) => pushUnique(p.subCategory));
    return out;
  }, [featuredCategoriesList, state.products]);

  const handleUpdateFeaturedCat = (
    idx: number,
    patch: Partial<HomeFeaturedCategoryItem>
  ) => {
    const next = featuredCategoriesList.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    setDraft((prev) => ({ ...prev, featuredCategories: next }));
  };

  const handleAddFeaturedCat = () => {
    const id = `Cat-${Date.now().toString().slice(-4)}`;
    const newItem: HomeFeaturedCategoryItem = {
      id,
      label: 'New Category',
      iconKey: 'laptop',
      keywords: ['laptop'],
      visible: true,
    };
    setDraft((prev) => ({
      ...prev,
      featuredCategories: [newItem, ...featuredCategoriesList],
    }));
    notify('Added new featured category tile & synced with Home Page.', 'info');
  };

  const handleRemoveFeaturedCat = (idx: number) => {
    if (featuredCategoriesList.length <= 1) {
      notify('At least 1 featured category tile is recommended.', 'error');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      featuredCategories: featuredCategoriesList.filter((_, i) => i !== idx),
    }));
  };

  const handleMoveFeaturedCat = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= featuredCategoriesList.length) return;
    const next = [...featuredCategoriesList];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setDraft((prev) => ({ ...prev, featuredCategories: next }));
  };

  // --- Featured Products Helpers ---
  const featuredIds = draft.featuredProductIds ?? [];
  const featuredBadges = draft.featuredProductBadges ?? {};

  const toggleFeaturedProduct = (productId: string) => {
    const exists = featuredIds.includes(productId);
    const nextIds = exists
      ? featuredIds.filter((id) => id !== productId)
      : [...featuredIds, productId];
    setDraft((prev) => ({ ...prev, featuredProductIds: nextIds }));
  };

  const moveFeaturedProduct = (productId: string, dir: -1 | 1) => {
    const idx = featuredIds.indexOf(productId);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= featuredIds.length) return;
    const next = [...featuredIds];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setDraft((prev) => ({ ...prev, featuredProductIds: next }));
  };

  const setFeaturedProductPosition = (productId: string, serialOneBased: number) => {
    const idx = featuredIds.indexOf(productId);
    if (idx === -1 || !Number.isFinite(serialOneBased)) return;
    const target = Math.max(0, Math.min(featuredIds.length - 1, Math.round(serialOneBased) - 1));
    if (target === idx) return;
    const next = [...featuredIds];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setDraft((prev) => ({ ...prev, featuredProductIds: next }));
  };

  const setProductBadge = (productId: string, badge: string) => {
    const next = { ...featuredBadges };
    if (badge.trim()) {
      next[productId] = badge;
    } else {
      delete next[productId];
    }
    setDraft((prev) => ({ ...prev, featuredProductBadges: next }));
  };

  // --- Brand Row Serial Order Helpers ---
  const orderedProductBrands = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const p of state.products) {
      if (p.isActive === false) continue;
      const official = formatOfficialBrandName(p.brand);
      if (!official) continue;
      const key = official.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { name: official, count: 1 });
      }
    }

    const customRank = new Map<string, number>();
    (draft.featuredBrandOrder ?? []).forEach((name, idx) => {
      const key = formatOfficialBrandName(name).toLowerCase();
      if (key && !customRank.has(key)) customRank.set(key, idx);
    });

    const configuredRank = new Map<string, number>();
    (state.brands ?? []).forEach((b, idx) => {
      const key = formatOfficialBrandName(b.name).toLowerCase();
      if (key && !configuredRank.has(key)) configuredRank.set(key, idx);
    });

    return Array.from(counts.entries())
      .sort(([keyA, a], [keyB, b]) => {
        const custA = customRank.get(keyA);
        const custB = customRank.get(keyB);
        if (custA !== undefined && custB !== undefined) return custA - custB;
        if (custA !== undefined) return -1;
        if (custB !== undefined) return 1;

        const ordA = configuredRank.get(keyA);
        const ordB = configuredRank.get(keyB);
        if (ordA !== undefined && ordB !== undefined) return ordA - ordB;
        if (ordA !== undefined) return -1;
        if (ordB !== undefined) return 1;

        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name);
      })
      .map(([, val]) => val);
  }, [state.products, state.brands, draft.featuredBrandOrder]);

  const moveFeaturedBrand = (brandName: string, dir: -1 | 1) => {
    const names = orderedProductBrands.map((b) => b.name);
    const idx = names.findIndex((n) => n.toLowerCase() === brandName.toLowerCase());
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= names.length) return;
    const [moved] = names.splice(idx, 1);
    names.splice(target, 0, moved);
    setDraft((prev) => ({ ...prev, featuredBrandOrder: names }));
  };

  const setFeaturedBrandPosition = (brandName: string, serialOneBased: number) => {
    const names = orderedProductBrands.map((b) => b.name);
    const idx = names.findIndex((n) => n.toLowerCase() === brandName.toLowerCase());
    if (idx === -1 || !Number.isFinite(serialOneBased)) return;
    const target = Math.max(0, Math.min(names.length - 1, Math.round(serialOneBased) - 1));
    if (target === idx) return;
    const [moved] = names.splice(idx, 1);
    names.splice(target, 0, moved);
    setDraft((prev) => ({ ...prev, featuredBrandOrder: names }));
  };

  const handleSyncBrandOrderToTopBrands = () => {
    const orderNames = orderedProductBrands.map((b) => b.name);
    const rank = new Map<string, number>();
    orderNames.forEach((name, idx) => rank.set(name.toLowerCase(), idx));
    const currentLogos = Array.isArray(draft.topBrandLogos)
      ? [...draft.topBrandLogos]
      : createDefaultTopBrandLogos();
    currentLogos.sort((a, b) => {
      const ra = rank.get(formatOfficialBrandName(a.name).toLowerCase());
      const rb = rank.get(formatOfficialBrandName(b.name).toLowerCase());
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return 0;
    });
    setDraft((prev) => ({
      ...prev,
      featuredBrandOrder: orderNames,
      topBrandLogos: currentLogos,
    }));
    notify('Top Brands logo serial synced with Brand Row Order!', 'success');
  };

  const filteredProductsForEditor = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const brandLower =
      productBrandFilter === 'All'
        ? null
        : formatOfficialBrandName(productBrandFilter).toLowerCase();
    return state.products.filter((p) => {
      if (
        brandLower &&
        formatOfficialBrandName(p.brand).toLowerCase() !== brandLower
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subCategory || '').toLowerCase().includes(q)
      );
    });
  }, [state.products, productSearch, productBrandFilter]);

  const curatedFeaturedProducts = useMemo(() => {
    return featuredIds
      .map((id) => state.products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
  }, [featuredIds, state.products]);

  const startInlineEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProductDraft({
      name: product.name,
      brand: product.brand,
      category: product.category,
      subCategory: product.subCategory ?? '',
      sellingPrice: product.sellingPrice,
      buyingPrice: product.buyingPrice,
      stock: product.stock,
      warrantyPeriod: product.warrantyPeriod,
      description: product.description,
      imageUrl: product.imageUrl ?? '',
      galleryImages: [
        product.galleryImages?.[0] ?? '',
        product.galleryImages?.[1] ?? '',
        product.galleryImages?.[2] ?? '',
      ],
    });
  };

  const saveInlineProduct = (productId: string) => {
    if (!productDraft.name?.trim()) {
      notify('Product name cannot be empty.', 'error');
      return;
    }
    const cleanedGallery = (productDraft.galleryImages ?? [])
      .map((s) => s.trim())
      .filter(Boolean);
    updateProduct(productId, {
      name: productDraft.name.trim(),
      brand: productDraft.brand?.trim() || 'Generic',
      category: productDraft.category ?? 'Laptops',
      subCategory: productDraft.subCategory?.trim() || undefined,
      sellingPrice: Math.max(0, Number(productDraft.sellingPrice) || 0),
      buyingPrice: Math.max(0, Number(productDraft.buyingPrice) || 0),
      stock: Math.max(0, Math.floor(Number(productDraft.stock) || 0)),
      warrantyPeriod: productDraft.warrantyPeriod?.trim() || '1 Year Warranty',
      description: productDraft.description ?? '',
      imageUrl: productDraft.imageUrl?.trim() || undefined,
      galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
    });
    setEditingProductId(null);
  };

  const handleQuickCreateFeaturedProduct = () => {
    if (!newProdName.trim()) {
      notify('Please enter product name.', 'error');
      return;
    }
    const sell = Math.max(0, Number(newProdPrice) || 0);
    const buy = Math.max(0, Number(newProdBuyPrice) || Math.round(sell * 0.88));
    const stock = Math.max(0, Math.floor(Number(newProdStock) || 0));
    const cleanedGallery = newProdGallery.map((s) => s.trim()).filter(Boolean);
    const created = addProduct({
      name: newProdName.trim(),
      brand: newProdBrand.trim() || 'Brand',
      category: newProdCategory,
      subCategory: newProdSubCategory.trim() || undefined,
      buyingPrice: buy,
      sellingPrice: sell,
      stock,
      warrantyPeriod: newProdWarranty.trim() || '1 Year Official Warranty',
      description: newProdDesc.trim() || `${newProdName.trim()} available at Best Laptop BD.`,
      imageUrl: newProdImage.trim() || undefined,
      galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
    });

    const nextIds = [created.id, ...featuredIds];
    const updatedConfig: HomePageConfig = {
      ...draft,
      featuredProductIds: nextIds,
    };
    setDraft(updatedConfig);
    updateHomePage(updatedConfig);

    setNewProdName('');
    setNewProdBrand('');
    setNewProdSubCategory('');
    setNewProdPrice('');
    setNewProdBuyPrice('');
    setNewProdStock('5');
    setNewProdDesc('');
    setNewProdImage('');
    setNewProdGallery(['', '', '']);
    setShowQuickAddProduct(false);
  };

  const blogPostsList: HomeBlogPost[] = draft.blogPosts ?? [];

  const handleAddBlogPost = () => {
    const title = newBlogTitle.trim();
    const summary = newBlogSummary.trim();
    const content = newBlogContent.trim();
    if (!title || !summary) {
      notify('Blog post title and summary are required.', 'error');
      return;
    }
    const post: HomeBlogPost = {
      id: generateId('blog'),
      title,
      summary,
      content: content || summary,
      category: newBlogCategory.trim() || 'Tech Guide',
      imageUrl: newBlogImage.trim() || undefined,
      date: new Date().toISOString().slice(0, 10),
      published: newBlogPublished,
    };
    setDraft((prev) => ({
      ...prev,
      blogPosts: [post, ...(prev.blogPosts ?? [])],
    }));
    setNewBlogTitle('');
    setNewBlogSummary('');
    setNewBlogContent('');
    setNewBlogImage('');
    setNewBlogPublished(true);
    notify('Blog post added to Home Page.', 'success');
  };

  const handleUpdateBlogPost = (id: string, patch: Partial<HomeBlogPost>) => {
    setDraft((prev) => ({
      ...prev,
      blogPosts: (prev.blogPosts ?? []).map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const handleRemoveBlogPost = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      blogPosts: (prev.blogPosts ?? []).filter((p) => p.id !== id),
    }));
    if (editingBlogId === id) setEditingBlogId(null);
  };

  const visibility = draft.sectionVisibility ?? {};
  const footerCfg = draft.footer ?? {};
  const whatsappCfg = draft.whatsapp ?? {};
  const visibleTabGroups = SECTION_TAB_GROUPS.map((group) => ({
    ...group,
    items: isEditorOnly
      ? group.items.filter((t) => EDITOR_VISIBLE_TABS.includes(t.id))
      : group.items,
  })).filter((group) => group.items.length > 0);
  const visibleVisibilityItems = isEditorOnly
    ? VISIBILITY_ITEMS.filter((item) => EDITOR_VISIBILITY_KEYS.includes(item.key))
    : VISIBILITY_ITEMS;

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {isEditorOnly && (
        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-xs text-cyan-950 font-medium">
          Editor Mode: You can update hero banners, promo cards, marquee notice, festival/storehouse banners, and store blog posts. Pricing, categories, and shop settings are locked.
        </div>
      )}

      {/* Header Bar */}
      <div className="lg:sticky lg:top-2 lg:z-20 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#3749BB] text-white flex items-center justify-center shrink-0">
            <LayoutTemplate className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              {isEditorOnly ? 'Banners & Blog Editor' : 'Home Page Editor'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {isEditorOnly
                ? 'ব্যানার, প্রোমো কার্ড, নোটিশ টিকার এবং ব্লগ পোস্ট এডিট করুন।'
                : 'হোম পেজের ব্যানার, প্রোমো কার্ড, ফিচার্ড ক্যাটাগরি, ফিচার্ড প্রোডাক্ট, ব্লগ ও ফুটারসহ সবকিছু এডিট করুন।'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoSync((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
              autoSync
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
            title="Automatically sync all Home Page changes both ways"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoSync ? 'text-emerald-600' : ''}`} />
            <span>{autoSync ? 'Live Sync: ON' : 'Live Sync: OFF'}</span>
          </button>

          {!isEditorOnly && (!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <span className="text-xs font-semibold text-amber-900">
                Reset all?
              </span>
              <button
                type="button"
                onClick={() => {
                  resetHomePage();
                  setConfirmReset(false);
                }}
                className="px-2 py-1 text-xs font-bold bg-[#EF4A23] text-white rounded cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                No
              </button>
            </div>
          ))}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Home Page</span>
          </button>
        </div>
      </div>

      {/* Organized Grouped Section Navigation */}
      <nav
        aria-label="Home Page Editor sections"
        className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {visibleTabGroups.map((group) => (
            <div key={group.label} className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                {group.label}
              </p>
              <div className="flex flex-wrap xl:flex-col gap-1.5">
                {group.items.map((tab) => {
                  const active = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      className={`min-h-[36px] inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#081621] text-white shadow-xs'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                      }`}
                    >
                      <span
                        className={
                          active
                            ? 'text-[#EF4A23]'
                            : tab.id === 'servicing'
                            ? 'text-[#EF4A23]'
                            : 'text-slate-400'
                        }
                      >
                        {tab.icon}
                      </span>
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* Section 0: Visibility Toggles */}
      {showBlock('visibility') && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Home Page Section Visibility
            </h2>
            <p className="text-xs text-slate-500">
              যেকোনো সেকশন চাইলে হোম পেজ থেকে হাইড বা শো করতে পারবেন।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleVisibilityItems.map((item) => {
              const isVisible = visibility[item.key] !== false;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      sectionVisibility: {
                        ...(prev.sectionVisibility ?? {}),
                        [item.key]: !isVisible,
                      },
                    }))
                  }
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    isVisible
                      ? 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                    <p className="text-xs font-bold truncate">{item.label}</p>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                      isVisible
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isVisible ? (
                      <>
                        <Eye className="w-3 h-3" /> Visible
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Hidden
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Top Header Category Navigation Strip Editor */}
      {showBlock('top-nav') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">
                0. Top Category Navigation Line ({topCategoryBarList.length})
              </h2>
              <p className="text-[11px] text-slate-300">
                হোম পেজের উপরের ক্যাটাগরি লাইনের বাটন যোগ, এডিট, হাইড বা রিঅর্ডার করুন — ক্লিক করলে ক্যাটাগরি ইন্টার পেজ ওপেন হবে।
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddTopNavItem}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Menu Link</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {topCategoryBarList.map((item, idx) => {
              const isVisible = item.visible !== false;
              return (
                <div
                  key={`${item.id}_${idx}`}
                  className={`border rounded-xl p-3 space-y-2 ${
                    isVisible
                      ? 'border-slate-200 bg-slate-50/40'
                      : 'border-slate-200 bg-slate-100/80 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80">
                    <span className="text-xs font-bold text-slate-800 truncate">
                      #{idx + 1} · {item.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateTopNavItem(idx, { visible: !isVisible })
                        }
                        className={`p-1 rounded border text-xs cursor-pointer ${
                          isVisible
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-500'
                        }`}
                        title={isVisible ? 'Hide Link' : 'Show Link'}
                      >
                        {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveTopNavItem(idx, -1)}
                        className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                        title="Move Left"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === topCategoryBarList.length - 1}
                        onClick={() => handleMoveTopNavItem(idx, 1)}
                        className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                        title="Move Right"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveTopNavItem(idx)}
                        className="p-1 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Remove Link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Menu Label
                      </label>
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          handleUpdateTopNavItem(idx, { label: e.target.value })
                        }
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Core Category
                      </label>
                      <select
                        value={item.coreCategory ?? 'All'}
                        onChange={(e) =>
                          handleUpdateTopNavItem(idx, {
                            coreCategory: e.target.value as 'All' | ProductCategory,
                          })
                        }
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      >
                        <option value="All">All / Use Subcategory</option>
                        {PRODUCT_CATEGORIES.map((pc) => (
                          <option key={pc} value={pc}>
                            {pc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Featured Tag(s)
                      </label>
                      <input
                        type="text"
                        value={
                          item.featuredTags && item.featuredTags.length > 0
                            ? item.featuredTags.join(', ')
                            : item.featuredTag ?? ''
                        }
                        onChange={(e) => {
                          const parts = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          handleUpdateTopNavItem(idx, {
                            featuredTag: parts.length === 1 ? parts[0] : undefined,
                            featuredTags: parts.length > 1 ? parts : undefined,
                          });
                        }}
                        placeholder="e.g., AC, TV"
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Keyword Filter
                      </label>
                      <input
                        type="text"
                        value={item.searchKeyword ?? ''}
                        onChange={(e) =>
                          handleUpdateTopNavItem(idx, {
                            searchKeyword: e.target.value || undefined,
                          })
                        }
                        placeholder="Optional keyword"
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 1: Hero Banner Carousel Slides & Promo Cards */}
      {showBlock('hero') && (
        <>
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">
                  1. Hero Banner Slides ({draft.slides.length})
                </h2>
                <p className="text-[11px] text-slate-300">
                  Fixed Size — Full Designed Banner: <strong className="text-amber-300">1200 × 500 px</strong> (Ratio 12:5) · Side Photo with Text: <strong className="text-amber-300">800 × 600 px</strong> (Ratio 4:3)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      heroAutoSlide: prev.heroAutoSlide === false,
                    }))
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    draft.heroAutoSlide !== false
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-700 border-slate-600 text-slate-300'
                  }`}
                >
                  Auto-Slide: {draft.heroAutoSlide !== false ? 'ON' : 'OFF'}
                </button>
                <select
                  value={draft.heroIntervalMs ?? 5500}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      heroIntervalMs: Number(e.target.value),
                    }))
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px] font-semibold"
                  title="Hero slide interval"
                >
                  <option value={3500}>3.5s</option>
                  <option value={5500}>5.5s</option>
                  <option value={7500}>7.5s</option>
                  <option value={10000}>10s</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddSlide}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Slide</span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {draft.slides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="text-xs font-bold text-[#3749BB]">
                      Slide #{idx + 1} · {slide.eyebrow || 'Banner'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveSlide(idx, -1)}
                        className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.slides.length - 1}
                        onClick={() => handleMoveSlide(idx, 1)}
                        className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlide(idx)}
                        className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Remove Slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Eyebrow Tag
                        </label>
                        <input
                          type="text"
                          value={slide.eyebrow}
                          onChange={(e) =>
                            handleSlideChange(idx, { eyebrow: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Button Text (CTA)
                        </label>
                        <input
                          type="text"
                          value={slide.cta}
                          onChange={(e) =>
                            handleSlideChange(idx, { cta: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Headline
                        </label>
                        <input
                          type="text"
                          value={slide.headline}
                          onChange={(e) =>
                            handleSlideChange(idx, { headline: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Highlight Text (Amber Line)
                        </label>
                        <input
                          type="text"
                          value={slide.highlight}
                          onChange={(e) =>
                            handleSlideChange(idx, { highlight: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Subtext
                        </label>
                        <input
                          type="text"
                          value={slide.subtext}
                          onChange={(e) =>
                            handleSlideChange(idx, { subtext: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Target Category
                        </label>
                        <select
                          value={slide.category}
                          onChange={(e) =>
                            handleSlideChange(idx, {
                              category: e.target.value as 'All' | ProductCategory,
                            })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        >
                          <option value="All">All Products</option>
                          {PRODUCT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 pt-2 border-t border-slate-200/80 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Play className="w-3.5 h-3.5 text-[#FF0000] fill-current" />
                            <span>YouTube Video Link (Optional)</span>
                          </label>
                          {(() => {
                            const ytThumb = getYouTubeThumbnailUrl(slide.youtubeUrl);
                            if (!ytThumb) return null;
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSlideChange(idx, { imageUrl: ytThumb })
                                }
                                className="text-[11px] font-semibold text-[#3749BB] hover:underline cursor-pointer"
                              >
                                Use YouTube Thumbnail
                              </button>
                            );
                          })()}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={slide.youtubeUrl ?? ''}
                            onChange={(e) => {
                              const rawUrl = e.target.value;
                              const nextThumb = getYouTubeThumbnailUrl(rawUrl);
                              const prevThumb = getYouTubeThumbnailUrl(slide.youtubeUrl);
                              const shouldAutoFillThumb =
                                Boolean(nextThumb) &&
                                (!slide.imageUrl || slide.imageUrl === prevThumb);
                              handleSlideChange(idx, {
                                youtubeUrl: rawUrl.trim() ? rawUrl : undefined,
                                ...(shouldAutoFillThumb && nextThumb ? { imageUrl: nextThumb } : {}),
                              });
                            }}
                            placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                            className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                          />
                          {slide.youtubeUrl && getYouTubeWatchUrl(slide.youtubeUrl) && (
                            <a
                              href={getYouTubeWatchUrl(slide.youtubeUrl)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#FF0000] hover:bg-[#d90000] text-white text-[11px] font-bold shrink-0 whitespace-nowrap"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Test</span>
                            </a>
                          )}
                        </div>
                        {slide.youtubeUrl && !getYouTubeWatchUrl(slide.youtubeUrl) ? (
                          <p className="text-[11px] font-medium text-amber-700">
                            সঠিক YouTube লিংক দিন (যেমন: https://youtu.be/... বা https://www.youtube.com/watch?v=...)
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-500 leading-snug">
                            থাম্বনেইলে ক্লিক করলে সরাসরি YouTube-এ গিয়ে ভিডিও প্লে হবে। কাস্টম থাম্বনেইল আপলোড না করলে YouTube-এর অটো থাম্বনেইল দেখাবে।
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Slide Banner Image Upload / URL */}
                    <div className="md:col-span-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          {getYouTubeWatchUrl(slide.youtubeUrl)
                            ? 'Video Thumbnail'
                            : `Banner Image (${slide.fullImage ? '1200 × 500 px' : '800 × 600 px'})`}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            handleSlideChange(idx, { fullImage: !slide.fullImage })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer shrink-0 ${
                            slide.fullImage
                              ? 'bg-[#3749BB] border-[#3749BB] text-white'
                              : 'bg-white border-slate-300 text-slate-600 hover:border-[#3749BB]'
                          }`}
                          title="Switch between full-width designed banner (1200×500) and text + side photo (800×600)"
                        >
                          {slide.fullImage ? 'Full Banner (12:5)' : 'Side Photo (4:3)'}
                        </button>
                      </div>
                      <div
                        className={`${
                          slide.fullImage
                            ? 'aspect-[12/5] bg-[#061830]'
                            : 'aspect-[4/3] bg-white'
                        } rounded-lg border border-dashed border-slate-300 overflow-hidden flex items-center justify-center relative`}
                      >
                        {(slide.imageUrl || getYouTubeThumbnailUrl(slide.youtubeUrl)) ? (
                          <>
                            <img
                              src={slide.imageUrl || getYouTubeThumbnailUrl(slide.youtubeUrl)!}
                              alt={slide.headline}
                              referrerPolicy="no-referrer"
                              className={`w-full h-full ${
                                slide.fullImage && !getYouTubeWatchUrl(slide.youtubeUrl)
                                  ? 'object-contain'
                                  : 'object-cover'
                              }`}
                            />
                            {getYouTubeWatchUrl(slide.youtubeUrl) && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-black/20 flex items-center justify-center"
                              >
                                <span className="w-11 h-8 rounded-lg bg-[#FF0000] text-white flex items-center justify-center shadow-md">
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                </span>
                              </span>
                            )}
                            {slide.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSlideChange(idx, { imageUrl: undefined })
                                }
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                                title="Remove custom image"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400 px-3 text-center">
                            {slide.fullImage
                              ? 'Upload 1200 × 500 px banner (Bangla & English supported)'
                              : 'Recommended 800 × 600 px (Ratio 4:3)'}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-snug">
                        {slide.fullImage
                          ? 'Full Banner mode (1200 × 500 px): বাংলা ও ইংরেজি লেখাসহ সম্পূর্ণ ডিজাইন কাটবে না (no crop, crisp quality).'
                          : 'Side Photo mode (800 × 600 px): toggle above to upload a full-width Bangla/English banner design.'}
                      </p>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                          <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleUploadImage(
                                file,
                                (url) => handleSlideChange(idx, { imageUrl: url }),
                                slide.fullImage ? 1440 : 800,
                                slide.fullImage ? 0.92 : 0.88
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <input
                          type="url"
                          value={slide.imageUrl ?? ''}
                          onChange={(e) =>
                            handleSlideChange(idx, {
                              imageUrl: e.target.value || undefined,
                            })
                          }
                          placeholder="or paste image URL..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Side-by-Side Promo Cards */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                2A. Left Promo Card (Feedback/Notice)
              </h2>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Small Top Text
                  </label>
                  <input
                    type="text"
                    value={draft.promoLeft.eyebrow}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        promoLeft: { ...prev.promoLeft, eyebrow: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Main Title
                  </label>
                  <input
                    type="text"
                    value={draft.promoLeft.title}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        promoLeft: { ...prev.promoLeft, title: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={draft.promoLeft.buttonText}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        promoLeft: { ...prev.promoLeft, buttonText: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Background Image (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                      <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void handleUploadImage(file, (url) =>
                            setDraft((prev) => ({
                              ...prev,
                              promoLeft: { ...prev.promoLeft, imageUrl: url },
                            }))
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={draft.promoLeft.imageUrl ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          promoLeft: {
                            ...prev.promoLeft,
                            imageUrl: e.target.value || undefined,
                          },
                        }))
                      }
                      placeholder="Optional image URL..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    {draft.promoLeft.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            promoLeft: { ...prev.promoLeft, imageUrl: undefined },
                          }))
                        }
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        title="Clear image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                2B. Right Promo Card (Offer Banner)
              </h2>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Main Title
                  </label>
                  <input
                    type="text"
                    value={draft.promoRight.title}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        promoRight: { ...prev.promoRight, title: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subtitle / Offer Highlight
                  </label>
                  <input
                    type="text"
                    value={draft.promoRight.subtitle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        promoRight: { ...prev.promoRight, subtitle: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Footer Label
                    </label>
                    <input
                      type="text"
                      value={draft.promoRight.footerTag}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          promoRight: {
                            ...prev.promoRight,
                            footerTag: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Click Category
                    </label>
                    <select
                      value={draft.promoRight.category}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          promoRight: {
                            ...prev.promoRight,
                            category: e.target.value as 'All' | ProductCategory,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    >
                      <option value="All">All Products</option>
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Background Image (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                      <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void handleUploadImage(file, (url) =>
                            setDraft((prev) => ({
                              ...prev,
                              promoRight: { ...prev.promoRight, imageUrl: url },
                            }))
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={draft.promoRight.imageUrl ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          promoRight: {
                            ...prev.promoRight,
                            imageUrl: e.target.value || undefined,
                          },
                        }))
                      }
                      placeholder="Optional image URL..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    {draft.promoRight.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            promoRight: { ...prev.promoRight, imageUrl: undefined },
                          }))
                        }
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        title="Clear image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Section 3: Marquee Notice & Quick Action Cards */}
      {showBlock('actions') && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-slate-900">
            3. Notice Ticker &amp; Quick Action Cards
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Scrolling Marquee Notice Text
            </label>
            <textarea
              rows={2}
              value={draft.marqueeText}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, marqueeText: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
            />
          </div>

          {/* Quick Action Cards (hidden for Editor role) */}
          {!isEditorOnly && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <p className="text-xs font-bold text-slate-800">
              Quick Action Cards
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {quickActionsList.map((qa) => (
                <div
                  key={qa.id}
                  className="border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase text-[#3749BB]">
                      {qa.id}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickActionChange(qa.id, { visible: !qa.visible })
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                        qa.visible
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {qa.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>{qa.visible ? 'Visible' : 'Hidden'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={qa.title}
                      onChange={(e) =>
                        handleQuickActionChange(qa.id, { title: e.target.value })
                      }
                      placeholder="Card Title"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <input
                      type="text"
                      value={qa.subtitle}
                      onChange={(e) =>
                        handleQuickActionChange(qa.id, { subtitle: e.target.value })
                      }
                      placeholder="Card Subtitle"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}
          {/* Trust Highlights Strip Editor (Above Notice) */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Trust &amp; Service Highlights Strip (Above Notice)
                </p>
                <p className="text-[11px] text-slate-500">
                  Edit the highlight cards shown directly above the Notice bar (e.g. 15 Days Replacement, 100% Genuine Products).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      sectionVisibility: {
                        ...(prev.sectionVisibility ?? {}),
                        trustStrip: prev.sectionVisibility?.trustStrip === false,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    visibility.trustStrip !== false
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {visibility.trustStrip !== false ? (
                    <>
                      <Eye className="w-3 h-3" /> Visible
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3" /> Hidden
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      trustHighlights: createDefaultTrustHighlights(),
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const current: HomeTrustHighlightItem[] = Array.isArray(draft.trustHighlights)
                      ? draft.trustHighlights
                      : createDefaultTrustHighlights();
                    setDraft((prev) => ({
                      ...prev,
                      trustHighlights: [
                        ...current,
                        {
                          id: generateId('trust'),
                          title: 'New Highlight',
                          subtitle: 'Short detail text',
                          action: 'none',
                        },
                      ],
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3749BB] text-white text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Card
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(Array.isArray(draft.trustHighlights)
                ? draft.trustHighlights
                : createDefaultTrustHighlights()
              ).map((item, idx, arr) => {
                const updateTrust = (patch: Partial<HomeTrustHighlightItem>) => {
                  setDraft((prev) => {
                    const list = Array.isArray(prev.trustHighlights)
                      ? prev.trustHighlights
                      : createDefaultTrustHighlights();
                    return {
                      ...prev,
                      trustHighlights: list.map((t) =>
                        t.id === item.id ? { ...t, ...patch } : t
                      ),
                    };
                  });
                };
                const moveTrust = (dir: -1 | 1) => {
                  setDraft((prev) => {
                    const list = [
                      ...(Array.isArray(prev.trustHighlights)
                        ? prev.trustHighlights
                        : createDefaultTrustHighlights()),
                    ];
                    const target = idx + dir;
                    if (target < 0 || target >= list.length) return prev;
                    [list[idx], list[target]] = [list[target], list[idx]];
                    return { ...prev, trustHighlights: list };
                  });
                };

                return (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-slate-600">
                        Card #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveTrust(-1)}
                          disabled={idx === 0}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                          title="Move left"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTrust(1)}
                          disabled={idx === arr.length - 1}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                          title="Move right"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (arr.length <= 1) return;
                            setDraft((prev) => ({
                              ...prev,
                              trustHighlights: (Array.isArray(prev.trustHighlights)
                                ? prev.trustHighlights
                                : createDefaultTrustHighlights()
                              ).filter((t) => t.id !== item.id),
                            }));
                          }}
                          disabled={arr.length <= 1}
                          className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                          title="Delete card"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateTrust({ title: e.target.value })}
                      placeholder="Bold Title (e.g. 100% Genuine)"
                      className="w-full px-2.5 py-1.5 text-xs font-bold text-[#EF4A23] bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={item.subtitle}
                      onChange={(e) => updateTrust({ subtitle: e.target.value })}
                      placeholder="Subtitle (e.g. Products)"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <select
                      value={item.action ?? 'none'}
                      onChange={(e) =>
                        updateTrust({
                          action: e.target.value === 'servicing' ? 'servicing' : 'none',
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="none">No Click Action</option>
                      <option value="servicing">Open Servicing Center</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Promotional Popup Editor */}
          {(() => {
            const popupCfg: HomeWarrantyPopupConfig = {
              ...createDefaultWarrantyPopupConfig(),
              ...(draft.warrantyPopupConfig ?? {}),
            };
            const isPopupOn =
              visibility.warrantyPopup !== false && popupCfg.enabled !== false;
            const updatePopup = (patch: Partial<HomeWarrantyPopupConfig>) => {
              setDraft((prev) => ({
                ...prev,
                warrantyPopupConfig: {
                  ...createDefaultWarrantyPopupConfig(),
                  ...(prev.warrantyPopupConfig ?? {}),
                  ...patch,
                },
              }));
            };

            return (
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Home Page Promotional Popup
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Edit the welcome popup text, target category, or upload a custom popup banner image.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isPopupOn;
                        setDraft((prev) => ({
                          ...prev,
                          warrantyPopupConfig: {
                            ...createDefaultWarrantyPopupConfig(),
                            ...(prev.warrantyPopupConfig ?? {}),
                            enabled: next,
                          },
                          sectionVisibility: {
                            ...(prev.sectionVisibility ?? {}),
                            warrantyPopup: next,
                          },
                        }));
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        isPopupOn
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isPopupOn ? (
                        <>
                          <Eye className="w-3 h-3" /> Enabled
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" /> Disabled
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          warrantyPopupConfig: createDefaultWarrantyPopupConfig(),
                          sectionVisibility: {
                            ...(prev.sectionVisibility ?? {}),
                            warrantyPopup: true,
                          },
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Top Line Text
                    </label>
                    <input
                      type="text"
                      value={popupCfg.topText ?? ''}
                      onChange={(e) => updatePopup({ topText: e.target.value })}
                      placeholder="প্রতিটি ল্যাপটপে"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Highlight Text (Middle)
                    </label>
                    <input
                      type="text"
                      value={popupCfg.highlightText ?? ''}
                      onChange={(e) => updatePopup({ highlightText: e.target.value })}
                      placeholder="১ বছরের"
                      className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Bottom Line Text
                    </label>
                    <input
                      type="text"
                      value={popupCfg.bottomText ?? ''}
                      onChange={(e) => updatePopup({ bottomText: e.target.value })}
                      placeholder="রিপ্লেসমেন্ট ওয়ারেন্টি"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      On Click Category
                    </label>
                    <select
                      value={popupCfg.targetCategory ?? 'Laptops'}
                      onChange={(e) =>
                        updatePopup({
                          targetCategory: e.target.value as 'All' | ProductCategory,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="All">All Products</option>
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                    <span>Upload Custom Popup Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        void handleUploadImage(
                          f,
                          (url) => updatePopup({ imageUrl: url }),
                          1000
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    value={popupCfg.imageUrl ?? ''}
                    onChange={(e) => updatePopup({ imageUrl: e.target.value })}
                    placeholder="Or paste custom popup image URL (optional — leave blank for default design)"
                    className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  {popupCfg.imageUrl && (
                    <button
                      type="button"
                      onClick={() => updatePopup({ imageUrl: '' })}
                      className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    >
                      Clear Image
                    </button>
                  )}
                </div>
                {popupCfg.imageUrl && (
                  <div className="flex items-center gap-3 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={popupCfg.imageUrl}
                      alt="Popup preview"
                      className="w-20 h-16 object-cover rounded border border-slate-200"
                    />
                    <span className="text-[11px] text-slate-600">
                      Custom image is active and replaces the default yellow/blue popup artwork.
                    </span>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* Section 4: Featured Category Full Editor */}
      {showBlock('featured-category') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">
                4. Featured Category Slider Editor ({featuredCategoriesList.length})
              </h2>
              <p className="text-[11px] text-slate-300">
                নতুন ক্যাটাগরি যোগ করুন, অটো-স্লাইড স্পিড সেট করুন এবং নাম/আইকন/ছবি/ব্যাজ পরিবর্তন করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    featuredCategoryAutoSlide: prev.featuredCategoryAutoSlide === false,
                  }))
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  draft.featuredCategoryAutoSlide !== false
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-slate-700 border-slate-600 text-slate-300'
                }`}
              >
                Carousel Auto-Slide: {draft.featuredCategoryAutoSlide !== false ? 'ON' : 'OFF'}
              </button>
              <select
                value={draft.featuredCategoryIntervalMs ?? 3000}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    featuredCategoryIntervalMs: Number(e.target.value),
                  }))
                }
                className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px] font-semibold"
                title="Featured category slider interval"
              >
                <option value={2000}>2s</option>
                <option value={3000}>3s</option>
                <option value={4500}>4.5s</option>
                <option value={6000}>6s</option>
              </select>
              <button
                type="button"
                onClick={handleAddFeaturedCat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Category Tile</span>
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Heading & Subtitle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Featured Category Heading
                </label>
                <input
                  type="text"
                  value={draft.featuredSectionTitle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      featuredSectionTitle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Featured Category Subtitle
                </label>
                <input
                  type="text"
                  value={draft.featuredSectionSubtitle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      featuredSectionSubtitle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>

            {/* Category Tiles Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {featuredCategoriesList.map((cat, idx) => {
                const isVisible = cat.visible !== false;
                return (
                  <div
                    key={`${cat.id}_${idx}`}
                    className={`border rounded-xl p-3.5 space-y-2.5 ${
                      isVisible
                        ? 'border-slate-200 bg-slate-50/40'
                        : 'border-slate-200 bg-slate-100/80 opacity-75'
                    }`}
                  >
                    {/* Header row */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 overflow-hidden">
                          {cat.imageUrl ? (
                            <img
                              src={cat.imageUrl}
                              alt={cat.label}
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <FeaturedCategoryIcon
                              iconKey={cat.iconKey}
                              className="w-5 h-5"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            #{idx + 1} · {cat.label}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            ID: {cat.id}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFeaturedCat(idx, { visible: !isVisible })
                          }
                          className={`p-1.5 rounded border text-xs cursor-pointer ${
                            isVisible
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-500'
                          }`}
                          title={isVisible ? 'Hide Category' : 'Show Category'}
                        >
                          {isVisible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveFeaturedCat(idx, -1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === featuredCategoriesList.length - 1}
                          onClick={() => handleMoveFeaturedCat(idx, 1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFeaturedCat(idx)}
                          className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete Category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Fields */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Display Name
                        </label>
                        <input
                          type="text"
                          value={cat.label}
                          onChange={(e) =>
                            handleUpdateFeaturedCat(idx, { label: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Badge Tag (Optional)
                        </label>
                        <input
                          type="text"
                          value={cat.badge ?? ''}
                          onChange={(e) =>
                            handleUpdateFeaturedCat(idx, {
                              badge: e.target.value || undefined,
                            })
                          }
                          placeholder="e.g., HOT / NEW"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Icon Style
                        </label>
                        <select
                          value={cat.iconKey}
                          onChange={(e) =>
                            handleUpdateFeaturedCat(idx, {
                              iconKey: e.target.value as FeaturedIconKey,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        >
                          {FEATURED_ICON_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Core Category Filter
                        </label>
                        <select
                          value={cat.coreCategory ?? ''}
                          onChange={(e) =>
                            handleUpdateFeaturedCat(idx, {
                              coreCategory:
                                (e.target.value as ProductCategory) || undefined,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        >
                          <option value="">Use Subcategory / Keywords</option>
                          {PRODUCT_CATEGORIES.map((pc) => (
                            <option key={pc} value={pc}>
                              {pc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {!cat.coreCategory && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                            Tag / Subcategory ID
                          </label>
                          <input
                            type="text"
                            value={cat.id}
                            onChange={(e) =>
                              handleUpdateFeaturedCat(idx, {
                                id: e.target.value || cat.label,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                            Search Keywords (comma separated)
                          </label>
                          <input
                            type="text"
                            value={(cat.keywords ?? []).join(', ')}
                            onChange={(e) =>
                              handleUpdateFeaturedCat(idx, {
                                keywords: e.target.value
                                  .split(',')
                                  .map((s) => s.trim().toLowerCase())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="e.g., watch, smartwatch"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Optional Custom Icon Image */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 hover:border-[#3749BB] rounded-md text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
                        <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                        <span>Custom Icon</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleUploadImage(
                              file,
                              (url) =>
                                handleUpdateFeaturedCat(idx, { imageUrl: url }),
                              160
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <input
                        type="url"
                        value={cat.imageUrl ?? ''}
                        onChange={(e) =>
                          handleUpdateFeaturedCat(idx, {
                            imageUrl: e.target.value || undefined,
                          })
                        }
                        placeholder="Optional custom icon URL..."
                        className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      {cat.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFeaturedCat(idx, { imageUrl: undefined })
                          }
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          title="Reset to default vector icon"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Section 5: Featured Products Full Editor */}
      {showBlock('featured-products') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">
                5. Featured Products Editor ({featuredIds.length} Featured)
              </h2>
              <p className="text-[11px] text-slate-300">
                কোন প্রোডাক্টগুলো ফিচার্ড হিসেবে দেখাবে তা সিলেক্ট করুন, অর্ডার সাজান, ব্যাজ দিন অথবা এখান থেকেই প্রোডাক্টের নাম/দাম/ছবি এডিট করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAddProduct((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Featured Product</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {/* Heading, Subtitle & Display Mode */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-4 border-b border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Featured Products Heading
                </label>
                <input
                  type="text"
                  value={draft.productsSectionTitle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      productsSectionTitle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Featured Products Subtitle
                </label>
                <input
                  type="text"
                  value={draft.productsSectionSubtitle ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      productsSectionSubtitle: e.target.value,
                    }))
                  }
                  placeholder="Authentic laptops, components, gadgets..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Home Page Display Mode
                </label>
                <select
                  value={draft.featuredProductsMode ?? 'all'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      featuredProductsMode: e.target.value as
                        | 'all'
                        | 'curated-first'
                        | 'curated-only',
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                >
                  <option value="all">Show All Products (Default)</option>
                  <option value="curated-first">
                    Pin Featured Products First
                  </option>
                  <option value="curated-only">
                    Show Selected Featured Products Only
                  </option>
                </select>
              </div>
            </div>

            {/* Quick Add New Featured Product Form */}
            {showQuickAddProduct && (
              <div className="border border-blue-200 bg-blue-50/40 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#3749BB]">
                    Quick Add New Product to Store &amp; Featured List
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowQuickAddProduct(false)}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="Product Name *"
                    className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newProdBrand}
                    onChange={(e) => setNewProdBrand(e.target.value)}
                    placeholder="Brand (e.g., ASUS, HP)"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <select
                    value={newProdCategory}
                    onChange={(e) =>
                      setNewProdCategory(e.target.value as ProductCategory)
                    }
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newProdSubCategory}
                    onChange={(e) => setNewProdSubCategory(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">Subcategory (Optional)</option>
                    {availableSubcategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newProdWarranty}
                    onChange={(e) => setNewProdWarranty(e.target.value)}
                    placeholder="Warranty Period"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Selling Price (৳) *"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={newProdBuyPrice}
                    onChange={(e) => setNewProdBuyPrice(e.target.value)}
                    placeholder="Buying Price (৳)"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={newProdStock}
                    onChange={(e) => setNewProdStock(e.target.value)}
                    placeholder="Stock Qty"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    placeholder="Short Description..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                      <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                      <span>Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          void handleUploadImage(
                            f,
                            (url) => setNewProdImage(url),
                            640
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={newProdImage}
                      onChange={(e) => setNewProdImage(e.target.value)}
                      placeholder="or image URL..."
                      className="w-40 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[0, 1, 2].map((slotIdx) => {
                    const slotVal = newProdGallery[slotIdx] ?? '';
                    return (
                      <div
                        key={slotIdx}
                        className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1.5"
                      >
                        <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold cursor-pointer shrink-0">
                          <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                          <span>Sample {slotIdx + 1}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadImage(
                                f,
                                (url) =>
                                  setNewProdGallery((prev) => {
                                    const next = [...prev];
                                    next[slotIdx] = url;
                                    return next;
                                  }),
                                640
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <input
                          type="url"
                          value={slotVal.startsWith('data:') ? '' : slotVal}
                          onChange={(e) =>
                            setNewProdGallery((prev) => {
                              const next = [...prev];
                              next[slotIdx] = e.target.value;
                              return next;
                            })
                          }
                          placeholder={`Sample #${slotIdx + 1} URL...`}
                          className="flex-1 min-w-0 text-[11px] bg-transparent focus:outline-none"
                        />
                        {slotVal && (
                          <button
                            type="button"
                            onClick={() =>
                              setNewProdGallery((prev) => {
                                const next = [...prev];
                                next[slotIdx] = '';
                                return next;
                              })
                            }
                            className="text-red-500 hover:text-red-700 cursor-pointer"
                            title="Remove sample photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleQuickCreateFeaturedProduct}
                    className="px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Create &amp; Add to Featured
                  </button>
                </div>
              </div>
            )}

            {/* Brand Row Serial Order (under Featured Products on Home Page) */}
            {orderedProductBrands.length > 0 && (
              <div className="border border-blue-200 bg-blue-50/35 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Brand Serial Order ({orderedProductBrands.length})
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Featured Products-এর নিচে প্রতিটি ব্র্যান্ড কোন সিরিয়ালে দেখাবে তা এখানে সাজিয়ে দিন (১, ২, ৩...)।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSyncBrandOrderToTopBrands}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3a94] text-white text-[11px] font-bold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Sync to Top Brands</span>
                    </button>
                    {(draft.featuredBrandOrder?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, featuredBrandOrder: [] }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {orderedProductBrands.map((bItem, idx) => (
                    <div
                      key={bItem.name}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SerialOrderInput
                          value={idx + 1}
                          max={orderedProductBrands.length}
                          ariaLabel={`${bItem.name} serial number`}
                          onCommit={(val) => setFeaturedBrandPosition(bItem.name, val)}
                          className="w-11 px-1.5 py-1 text-center text-xs font-extrabold rounded-md bg-blue-50 border border-blue-200 text-[#3749BB] focus:outline-none focus:ring-2 focus:ring-[#3749BB] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {bItem.name}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {bItem.count} {bItem.count === 1 ? 'product' : 'products'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFeaturedBrand(bItem.name, -1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedProductBrands.length - 1}
                          onClick={() => moveFeaturedBrand(bItem.name, 1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Curated Featured Order Strip */}
            {curatedFeaturedProducts.length > 0 && (
              <div className="space-y-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Product Serial Order ({curatedFeaturedProducts.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    পিন করা প্রোডাক্টগুলো প্রতিটি ব্র্যান্ডের সারিতে এই সিরিয়াল অনুযায়ী আগে দেখাবে (Selected Only মোডে ঠিক এই ক্রমেই গ্রিডে দেখাবে)।
                  </p>
                </div>
                <div className="space-y-2">
                  {curatedFeaturedProducts.map((prod, idx) => (
                    <div
                      key={prod.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SerialOrderInput
                          value={idx + 1}
                          max={curatedFeaturedProducts.length}
                          ariaLabel={`${prod.name} serial number`}
                          onCommit={(val) => setFeaturedProductPosition(prod.id, val)}
                          className="w-12 px-1.5 py-1 text-center text-xs font-extrabold rounded-md bg-amber-400 border border-amber-500 text-[#081621] focus:outline-none focus:ring-2 focus:ring-[#3749BB] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {prod.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {formatOfficialBrandName(prod.brand)}
                            </span>{' '}
                            · {formatBDT(prod.sellingPrice)} · Stock: {prod.stock}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={featuredBadges[prod.id] ?? ''}
                          onChange={(e) =>
                            setProductBadge(prod.id, e.target.value)
                          }
                          placeholder="Badge (e.g. HOT)"
                          className="w-28 px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFeaturedProduct(prod.id, -1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === curatedFeaturedProducts.length - 1}
                          onClick={() => moveFeaturedProduct(prod.id, 1)}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFeaturedProduct(prod.id)}
                          className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove from Featured"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* All Products Picker & Inline Quick Edit */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  All Products ({filteredProductsForEditor.length})
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={productBrandFilter}
                    onChange={(e) => setProductBrandFilter(e.target.value)}
                    aria-label="Filter products by brand"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    <option value="All">All Brands</option>
                    {orderedProductBrands.map((bItem) => (
                      <option key={bItem.name} value={bItem.name}>
                        {bItem.name} ({bItem.count})
                      </option>
                    ))}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product to feature or edit..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB] w-full sm:w-64"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {filteredProductsForEditor.map((product) => {
                  const isFeatured = featuredIds.includes(product.id);
                  const isEditing = editingProductId === product.id;

                  return (
                    <div
                      key={product.id}
                      className={`border rounded-xl p-3 transition-colors ${
                        isFeatured
                          ? 'border-amber-300 bg-amber-50/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">
                                {product.brand.slice(0, 4)}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {product.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {product.category}
                              {product.subCategory ? ` · ${product.subCategory}` : ''} ·{' '}
                              <span className="font-bold text-[#EF4A23]">
                                {formatBDT(product.sellingPrice)}
                              </span>{' '}
                              · Stock: {product.stock}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFeaturedProduct(product.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              isFeatured
                                ? 'bg-amber-400 border-amber-500 text-[#081621]'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-[#3749BB]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isFeatured ? 'fill-current' : ''
                              }`}
                            />
                            <span>{isFeatured ? 'Featured' : 'Mark Featured'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              isEditing
                                ? setEditingProductId(null)
                                : startInlineEditProduct(product)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-3 pt-3 border-t border-slate-200 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Product Name
                              </label>
                              <input
                                type="text"
                                value={productDraft.name ?? ''}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    name: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Brand
                              </label>
                              <input
                                type="text"
                                value={productDraft.brand ?? ''}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    brand: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Selling Price (৳)
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={productDraft.sellingPrice ?? 0}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    sellingPrice: Number(e.target.value),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Stock Qty
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={productDraft.stock ?? 0}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    stock: Number(e.target.value),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Warranty
                              </label>
                              <input
                                type="text"
                                value={productDraft.warrantyPeriod ?? ''}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    warrantyPeriod: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Category
                              </label>
                              <select
                                value={productDraft.category ?? 'Laptops'}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    category: e.target.value as ProductCategory,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              >
                                {PRODUCT_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Subcategory Tag
                              </label>
                              <input
                                type="text"
                                list="editor-subcategory-options"
                                value={productDraft.subCategory ?? ''}
                                onChange={(e) =>
                                  setProductDraft((p) => ({
                                    ...p,
                                    subCategory: e.target.value,
                                  }))
                                }
                                placeholder="e.g. Smart Watch, Tablet PC"
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                              />
                              <datalist id="editor-subcategory-options">
                                {availableSubcategories.map((sub) => (
                                  <option key={sub} value={sub} />
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                Product Image
                              </label>
                              <div className="flex items-center gap-1.5">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0">
                                  <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                                  <span>Upload</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      void handleUploadImage(
                                        f,
                                        (url) =>
                                          setProductDraft((p) => ({
                                            ...p,
                                            imageUrl: url,
                                          })),
                                        640
                                      );
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <input
                                  type="url"
                                  value={productDraft.imageUrl ?? ''}
                                  onChange={(e) =>
                                    setProductDraft((p) => ({
                                      ...p,
                                      imageUrl: e.target.value,
                                    }))
                                  }
                                  placeholder="Image URL..."
                                  className="flex-1 min-w-0 px-2 py-1.5 text-[11px] border border-slate-200 rounded-lg"
                                />
                              </div>
                            </div>
                          </div>

                          {/* 3 Bottom Sample Photos */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {[0, 1, 2].map((slotIdx) => {
                              const slotVal =
                                productDraft.galleryImages?.[slotIdx] ?? '';
                              return (
                                <div
                                  key={slotIdx}
                                  className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50/70"
                                >
                                  <label className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold cursor-pointer shrink-0">
                                    <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                                    <span>Sample {slotIdx + 1}</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        void handleUploadImage(
                                          f,
                                          (url) =>
                                            setProductDraft((p) => {
                                              const next = [
                                                ...(p.galleryImages ?? ['', '', '']),
                                              ];
                                              while (next.length <= slotIdx) next.push('');
                                              next[slotIdx] = url;
                                              return { ...p, galleryImages: next };
                                            }),
                                          640
                                        );
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  <input
                                    type="url"
                                    value={slotVal.startsWith('data:') ? '' : slotVal}
                                    onChange={(e) =>
                                      setProductDraft((p) => {
                                        const next = [
                                          ...(p.galleryImages ?? ['', '', '']),
                                        ];
                                        while (next.length <= slotIdx) next.push('');
                                        next[slotIdx] = e.target.value;
                                        return { ...p, galleryImages: next };
                                      })
                                    }
                                    placeholder={`Sample #${slotIdx + 1} URL...`}
                                    className="flex-1 min-w-0 text-[11px] bg-transparent focus:outline-none"
                                  />
                                  {slotVal && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setProductDraft((p) => {
                                          const next = [
                                            ...(p.galleryImages ?? ['', '', '']),
                                          ];
                                          next[slotIdx] = '';
                                          return { ...p, galleryImages: next };
                                        })
                                      }
                                      className="text-red-500 hover:text-red-700 cursor-pointer"
                                      title="Remove sample photo"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                            <input
                              type="text"
                              value={productDraft.description ?? ''}
                              onChange={(e) =>
                                setProductDraft((p) => ({
                                  ...p,
                                  description: e.target.value,
                                }))
                              }
                              placeholder="Product description..."
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => saveInlineProduct(product.id)}
                              className="inline-flex items-center justify-center gap-1 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Update Product</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 5.5: Store Blog Posts Editor */}
      {showBlock('blog') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-cyan-300" />
              <div>
                <h2 className="text-sm font-bold">
                  Tech Guides &amp; Store Blog ({blogPostsList.length})
                </h2>
                <p className="text-[11px] text-slate-300">
                  Publish helpful tech guides, laptop buying tips, and store news on the home page.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Blog Section Heading
              </label>
              <input
                type="text"
                value={draft.blogSectionTitle ?? 'Tech Guides & Store Blog'}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, blogSectionTitle: e.target.value }))
                }
                placeholder="Tech Guides & Store Blog"
                className="w-full max-w-md px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            {/* Add Blog Post Card */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#3749BB]" />
                <span>Add New Blog Post</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Post Title *
                  </label>
                  <input
                    type="text"
                    value={newBlogTitle}
                    onChange={(e) => setNewBlogTitle(e.target.value)}
                    placeholder="e.g. Best Student Laptops Under 55,000 BDT in 2026"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Category Tag
                  </label>
                  <input
                    type="text"
                    value={newBlogCategory}
                    onChange={(e) => setNewBlogCategory(e.target.value)}
                    placeholder="Buying Guide"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Short Summary *
                  </label>
                  <input
                    type="text"
                    value={newBlogSummary}
                    onChange={(e) => setNewBlogSummary(e.target.value)}
                    placeholder="One-line summary shown on the blog card..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Cover Image (Upload or URL)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex items-center gap-1 px-2.5 py-2 bg-white border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold cursor-pointer shrink-0">
                      <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          void handleUploadImage(f, (url) => setNewBlogImage(url), 960);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={newBlogImage}
                      onChange={(e) => setNewBlogImage(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Full Article Content
                </label>
                <textarea
                  rows={3}
                  value={newBlogContent}
                  onChange={(e) => setNewBlogContent(e.target.value)}
                  placeholder="Write the full buying guide, review, or announcement..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newBlogPublished}
                    onChange={(e) => setNewBlogPublished(e.target.checked)}
                    className="rounded border-slate-300 text-[#3749BB]"
                  />
                  <span>Publish immediately on storefront</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddBlogPost}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2c3a99] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Blog Post</span>
                </button>
              </div>
            </div>

            {/* Existing Blog Posts */}
            {blogPostsList.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                No blog posts published yet. Use the form above to add your first guide or announcement.
              </p>
            ) : (
              <div className="space-y-2.5">
                {blogPostsList.map((post) => {
                  const isEditingPost = editingBlogId === post.id;
                  return (
                    <div
                      key={post.id}
                      className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {post.imageUrl && (
                            <img
                              src={post.imageUrl}
                              alt={post.title}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {post.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {post.category || 'Tech Guide'} · {post.date} · {post.summary}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlogPost(post.id, { published: !post.published })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              post.published
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {post.published ? (
                              <>
                                <Eye className="w-3 h-3" /> Published
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" /> Draft
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingBlogId(isEditingPost ? null : post.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{isEditingPost ? 'Done' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveBlogPost(post.id)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete blog post"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditingPost && (
                        <div className="pt-3 border-t border-slate-100 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={post.title}
                              onChange={(e) =>
                                handleUpdateBlogPost(post.id, { title: e.target.value })
                              }
                              placeholder="Title"
                              className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                            />
                            <input
                              type="text"
                              value={post.category ?? ''}
                              onChange={(e) =>
                                handleUpdateBlogPost(post.id, { category: e.target.value })
                              }
                              placeholder="Category"
                              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                          <input
                            type="text"
                            value={post.summary}
                            onChange={(e) =>
                              handleUpdateBlogPost(post.id, { summary: e.target.value })
                            }
                            placeholder="Summary"
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <textarea
                            rows={3}
                            value={post.content}
                            onChange={(e) =>
                              handleUpdateBlogPost(post.id, { content: e.target.value })
                            }
                            placeholder="Full article content..."
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Top Brands Logo Manager */}
      {showBlock('top-brands') && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Top Brands (Brand Logos)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                শুধু brand logo আপলোড, যোগ, ক্রম পরিবর্তন বা মুছে দিন। স্বচ্ছ (transparent PNG / WebP / SVG) logo সবচেয়ে ভালো দেখাবে।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    sectionVisibility: {
                      ...(prev.sectionVisibility ?? {}),
                      shopByBrand: !(visibility.shopByBrand !== false),
                    },
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  visibility.shopByBrand !== false
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                {visibility.shopByBrand !== false ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>{visibility.shopByBrand !== false ? 'Visible' : 'Hidden'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    topBrandLogos: createDefaultTopBrandLogos(),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>

          {/* Section Heading & Subtitle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Top Brands Heading
              </label>
              <input
                type="text"
                value={
                  draft.shopByBrandTitle && draft.shopByBrandTitle !== 'Shop by Brand'
                    ? draft.shopByBrandTitle
                    : 'Top Brands'
                }
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, shopByBrandTitle: e.target.value }))
                }
                placeholder="Top Brands"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Top Brands Subtitle (optional)
              </label>
              <input
                type="text"
                value={draft.shopByBrandSubtitle ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, shopByBrandSubtitle: e.target.value }))
                }
                placeholder="Optional subtitle (like Featured Category)"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>
          </div>

          {/* Add New Brand Logo */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#3749BB]" />
              <span>Add Brand Logo</span>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Brand Name
                </label>
                <input
                  type="text"
                  value={newTopBrandName}
                  onChange={(e) => setNewTopBrandName(e.target.value)}
                  placeholder="e.g. Apple, HP, Lenovo"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Upload Logo Image or Paste URL
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-[#3749BB] rounded-lg text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                    <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                    <span>{uploadingBrandKey === 'new' ? 'Uploading...' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          if (!newTopBrandName.trim()) {
                            const inferred = file.name
                              .replace(/\.[^/.]+$/, '')
                              .replace(/[-_]+/g, ' ')
                              .trim();
                            if (inferred) setNewTopBrandName(inferred);
                          }
                          setUploadingBrandKey('new');
                          void handleUploadImage(
                            file,
                            (url) => setNewTopBrandLogoUrl(url),
                            600,
                            0.94
                          ).finally(() => setUploadingBrandKey(null));
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    value={newTopBrandLogoUrl}
                    onChange={(e) => setNewTopBrandLogoUrl(e.target.value)}
                    placeholder="or paste logo URL..."
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="h-[38px] rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center px-2 overflow-hidden">
                  {newTopBrandLogoUrl.trim() ? (
                    <img
                      src={newTopBrandLogoUrl}
                      alt={newTopBrandName || 'Brand preview'}
                      referrerPolicy="no-referrer"
                      className="max-h-7 max-w-full w-auto h-auto object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Preview</span>
                  )}
                </div>
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddTopBrandLogo}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#3749BB] hover:bg-[#2c3a94] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Logo</span>
                </button>
              </div>
            </div>
          </div>

          {/* Current Brand Logos List */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">
              Current Brand Logos ({topBrandLogosList.length})
            </p>
            {topBrandLogosList.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                No brand logos yet. Use the form above to add your brand logos.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {topBrandLogosList.map((brandItem, idx) => (
                  <div
                    key={brandItem.id}
                    className="border border-slate-200 rounded-xl p-3 bg-slate-50/60 space-y-2.5"
                  >
                    <div className="h-[68px] rounded-lg bg-white border border-slate-200 flex items-center justify-center px-3 relative overflow-hidden">
                      {brandItem.logoUrl?.trim() ? (
                        <>
                          <img
                            src={brandItem.logoUrl}
                            alt={brandItem.name}
                            referrerPolicy="no-referrer"
                            className="max-h-11 max-w-[140px] w-auto h-auto object-contain"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateTopBrandLogo(brandItem.id, { logoUrl: '' })
                            }
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                            title="Remove custom logo image"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <BrandWordmark brand={brandItem.name} />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={brandItem.name}
                        onChange={(e) =>
                          handleUpdateTopBrandLogo(brandItem.id, {
                            name: e.target.value,
                          })
                        }
                        placeholder="Brand name"
                        className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:border-[#3749BB] rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
                          <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                          <span>
                            {uploadingBrandKey === brandItem.id
                              ? '...'
                              : brandItem.logoUrl
                              ? 'Change'
                              : 'Upload'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                setUploadingBrandKey(brandItem.id);
                                void handleUploadImage(
                                  file,
                                  (url) =>
                                    handleUpdateTopBrandLogo(brandItem.id, {
                                      logoUrl: url,
                                    }),
                                  600,
                                  0.94
                                ).finally(() => setUploadingBrandKey(null));
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <input
                          type="url"
                          value={brandItem.logoUrl ?? ''}
                          onChange={(e) =>
                            handleUpdateTopBrandLogo(brandItem.id, {
                              logoUrl: e.target.value,
                            })
                          }
                          placeholder="Logo URL..."
                          className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                        <button
                          type="button"
                          onClick={() => handleMoveTopBrandLogo(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Move left / up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveTopBrandLogo(idx, 1)}
                          disabled={idx === topBrandLogosList.length - 1}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Move right / down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopBrandLogo(brandItem.id)}
                          className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete brand logo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Section 6: Google Map Title & Footer */}
      {showBlock('footer') && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-slate-900">
            6. Google Map &amp; Footer
          </h2>

          <div className="max-w-md">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Google Map Section Heading
            </label>
            <input
              type="text"
              value={draft.mapSectionTitle ?? ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  mapSectionTitle: e.target.value,
                }))
              }
              placeholder="Showroom Google Map..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
            />
          </div>

          {/* Footer Texts */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <p className="text-xs font-bold text-slate-800">
              Footer Texts
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Support Column Heading
                </label>
                <input
                  type="text"
                  value={footerCfg.supportTitle ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        supportTitle: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Opening Hours Text
                </label>
                <input
                  type="text"
                  value={footerCfg.supportHours ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        supportHours: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Categories Column Heading
                </label>
                <input
                  type="text"
                  value={footerCfg.categoriesTitle ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        categoriesTitle: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Warranty Column Heading
                </label>
                <input
                  type="text"
                  value={footerCfg.warrantyTitle ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        warrantyTitle: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Copyright Text
                </label>
                <input
                  type="text"
                  value={footerCfg.copyrightText ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        copyrightText: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bottom Tagline
                </label>
                <input
                  type="text"
                  value={footerCfg.tagline ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      footer: {
                        ...(prev.footer ?? {}),
                        tagline: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Social Media Links & Showroom Contact */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  Social Media Links &amp; Showroom Contact
                </p>
                <span className="text-[11px] text-slate-400">
                  Displayed below Showroom Address
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Showroom Support Phone
                  </label>
                  <input
                    type="text"
                    value={shopPhone}
                    onChange={(e) => setShopPhone(e.target.value)}
                    placeholder="+880 1711-000000"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Showroom Address
                  </label>
                  <input
                    type="text"
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="Shop 412, Level 4, Multiplan Center..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Social Section Heading
                  </label>
                  <input
                    type="text"
                    value={footerCfg.socialTitle ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: {
                          ...(prev.footer ?? {}),
                          socialTitle: e.target.value,
                        },
                      }))
                    }
                    placeholder="Follow Us"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Facebook Page URL
                  </label>
                  <input
                    type="text"
                    value={footerCfg.facebookUrl ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: {
                          ...(prev.footer ?? {}),
                          facebookUrl: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://www.facebook.com/yourpage"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    YouTube Channel URL
                  </label>
                  <input
                    type="text"
                    value={footerCfg.youtubeUrl ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: {
                          ...(prev.footer ?? {}),
                          youtubeUrl: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://www.youtube.com/@yourchannel"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Instagram Profile URL
                  </label>
                  <input
                    type="text"
                    value={footerCfg.instagramUrl ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: {
                          ...(prev.footer ?? {}),
                          instagramUrl: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://www.instagram.com/yourprofile"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>
            </div>

            {/* WhatsApp Floating Popup Editor */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  7. WhatsApp Floating Popup
                </p>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  Linked directly to Home Page WhatsApp Button
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Linked WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder={shopPhone || '+880 1711-000000'}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Popup Header Subtitle
                  </label>
                  <input
                    type="text"
                    value={whatsappCfg.subtitle ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        whatsapp: {
                          ...(prev.whatsapp ?? {}),
                          subtitle: e.target.value,
                        },
                      }))
                    }
                    placeholder="WhatsApp এ সরাসরি যোগাযোগ করুন"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Online Hours Label
                  </label>
                  <input
                    type="text"
                    value={whatsappCfg.hoursText ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        whatsapp: {
                          ...(prev.whatsapp ?? {}),
                          hoursText: e.target.value,
                        },
                      }))
                    }
                    placeholder="10 AM – 8 PM · Online Support"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Popup Greeting Message
                  </label>
                  <input
                    type="text"
                    value={whatsappCfg.greeting ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        whatsapp: {
                          ...(prev.whatsapp ?? {}),
                          greeting: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quick Topics (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(whatsappCfg.quickTopics ?? []).join(', ')}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        whatsapp: {
                          ...(prev.whatsapp ?? {}),
                          quickTopics: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      }))
                    }
                    placeholder="দাম ও স্টক জানতে চাই, অর্ডার করতে চাই"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>
            {/* Section 8: Happy Customers Editor */}
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    8. Happy Customers
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Customize Happy Customers heading, Facebook link label, and customer showcase photos. (Top Brands logo manager now has its own dedicated &ldquo;Top Brands&rdquo; tab above.)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Happy Customers Heading
                  </label>
                  <input
                    type="text"
                    value={draft.happyCustomersTitle ?? 'Happy Customers'}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, happyCustomersTitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Facebook Link Label
                  </label>
                  <input
                    type="text"
                    value={draft.happyCustomersFacebookLabel ?? 'See all on Facebook'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        happyCustomersFacebookLabel: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Happy Customers Photo List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Happy Customer Photos ({(draft.customerPhotos ?? createDefaultCustomerPhotos()).length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const baseList: HomeCustomerPhoto[] =
                        draft.customerPhotos && draft.customerPhotos.length > 0
                          ? draft.customerPhotos
                          : createDefaultCustomerPhotos();
                      setDraft((prev) => ({
                        ...prev,
                        customerPhotos: [
                          ...baseList,
                          {
                            id: generateId('cust_photo'),
                            imageUrl: '/src/assets/images/customer_ultrabook_silver_1797414132544.jpg',
                            customerName: 'New Customer',
                            productName: 'Best Laptop BD',
                          },
                        ],
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3749BB] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Photo
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {(draft.customerPhotos && draft.customerPhotos.length > 0
                    ? draft.customerPhotos
                    : createDefaultCustomerPhotos()
                  ).map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={photo.imageUrl}
                          alt={photo.customerName || `Customer ${idx + 1}`}
                          className="w-11 h-11 rounded object-cover border border-slate-200 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <input
                            type="text"
                            value={photo.customerName ?? ''}
                            onChange={(e) => {
                              const current: HomeCustomerPhoto[] =
                                draft.customerPhotos && draft.customerPhotos.length > 0
                                  ? draft.customerPhotos
                                  : createDefaultCustomerPhotos();
                              setDraft((prev) => ({
                                ...prev,
                                customerPhotos: current.map((cp) =>
                                  cp.id === photo.id
                                    ? { ...cp, customerName: e.target.value }
                                    : cp
                                ),
                              }));
                            }}
                            placeholder="Customer Name"
                            className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                          />
                          <input
                            type="text"
                            value={photo.productName ?? ''}
                            onChange={(e) => {
                              const current: HomeCustomerPhoto[] =
                                draft.customerPhotos && draft.customerPhotos.length > 0
                                  ? draft.customerPhotos
                                  : createDefaultCustomerPhotos();
                              setDraft((prev) => ({
                                ...prev,
                                customerPhotos: current.map((cp) =>
                                  cp.id === photo.id
                                    ? { ...cp, productName: e.target.value }
                                    : cp
                                ),
                              }));
                            }}
                            placeholder="Product Purchased"
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold cursor-pointer shrink-0">
                          <ImagePlus className="w-3 h-3 text-[#3749BB]" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadImage(
                                f,
                                (url) => {
                                  const current: HomeCustomerPhoto[] =
                                    draft.customerPhotos && draft.customerPhotos.length > 0
                                      ? draft.customerPhotos
                                      : createDefaultCustomerPhotos();
                                  setDraft((prev) => ({
                                    ...prev,
                                    customerPhotos: current.map((cp) =>
                                      cp.id === photo.id ? { ...cp, imageUrl: url } : cp
                                    ),
                                  }));
                                },
                                800
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <input
                          type="url"
                          value={photo.imageUrl}
                          onChange={(e) => {
                            const current: HomeCustomerPhoto[] =
                              draft.customerPhotos && draft.customerPhotos.length > 0
                                ? draft.customerPhotos
                                : createDefaultCustomerPhotos();
                            setDraft((prev) => ({
                              ...prev,
                              customerPhotos: current.map((cp) =>
                                cp.id === photo.id ? { ...cp, imageUrl: e.target.value } : cp
                              ),
                            }));
                          }}
                          placeholder="Photo URL..."
                          className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const current: HomeCustomerPhoto[] =
                              draft.customerPhotos && draft.customerPhotos.length > 0
                                ? draft.customerPhotos
                                : createDefaultCustomerPhotos();
                            if (current.length <= 1) return;
                            setDraft((prev) => ({
                              ...prev,
                              customerPhotos: current.filter((cp) => cp.id !== photo.id),
                            }));
                          }}
                          className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        </section>
      )}

      {/* Servicing Center Page Full Editor */}
      {showBlock('servicing') && (
        <ServicingCenterEditorSection
          config={draft.servicingCenter}
          defaultShopName={state.settings.shopName}
          defaultHotline={state.settings.phone}
          defaultWhatsapp={state.settings.whatsappNumber}
          defaultAddress={state.settings.address}
          defaultWarrantyNote={state.settings.warrantyNote}
          onChange={(nextServicing) =>
            setDraft((prev) => ({
              ...prev,
              servicingCenter: nextServicing,
            }))
          }
          onUploadImage={handleUploadImage}
          onNotify={notify}
        />
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Save All Home Page Changes</span>
        </button>
      </div>
    </form>
  );
}
