import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Home,
  PlusSquare,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { createDefaultFeaturedCategories } from '../data/seedData';
import {
  ACCESSORY_TYPES,
  NavTab,
  PRODUCT_CONDITIONS,
  Product,
  ProductCategory,
} from '../types/store';
import { formatBDT, getEffectiveProductPrice } from '../utils/format';
import { HardwareIllustration } from './HardwareIllustration';
import { OptimizedImage } from './OptimizedImage';
import { StockNotifyModal } from './StockNotifyForm';
import { matchesProductSearch } from '../utils/searchMatch';

interface CategoryPageViewProps {
  categoryLabel: string;
  selectedCategory: 'All' | ProductCategory;
  featuredTag: string;
  featuredTags?: string[];
  searchQuery: string;
  onBackToHome: () => void;
  onOpenProduct: (productId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onApplyPillFilter?: (opts: {
    label: string;
    coreCategory?: 'All' | ProductCategory;
    featuredTag?: string;
    featuredTags?: string[];
    searchKeyword?: string;
  }) => void;
}

interface SubPillOption {
  id: string;
  label: string;
  matcher?: (p: Product) => boolean;
  switchTo?: {
    label: string;
    coreCategory?: 'All' | ProductCategory;
    featuredTag?: string;
    searchKeyword?: string;
  };
}

interface FilterState {
  minPrice: number;
  maxPrice: number;
  availability: string[];
  series: string[];
  brands: string[];
  accessoryTypes: string[];
  conditions: string[];
  processorTypes: string[];
  processorModels: string[];
  generations: string[];
  displaySizes: string[];
  displayTypes: string[];
  ramSizes: string[];
  ramTypes: string[];
  ssdSizes: string[];
  graphics: string[];
  operatingSystems: string[];
  specialFeatures: string[];
}

const LAPTOP_SUB_PILLS: SubPillOption[] = [
  { id: 'all-laptop', label: 'All Laptop' },
  {
    id: 'oled-laptop',
    label: 'OLED Laptop',
    matcher: (p) => `${p.display ?? ''} ${p.name}`.toLowerCase().includes('oled'),
  },
  {
    id: 'gaming-laptop',
    label: 'Gaming Laptop',
    matcher: (p) =>
      `${p.name} ${p.description} ${p.graphics ?? ''}`.toLowerCase().includes('gaming') ||
      `${p.graphics ?? ''}`.toLowerCase().includes('rtx') ||
      `${p.graphics ?? ''}`.toLowerCase().includes('gtx'),
  },
  {
    id: 'ultrabook',
    label: 'Premium Ultrabook',
    matcher: (p) =>
      `${p.name} ${p.description}`.toLowerCase().includes('ultrabook') ||
      `${p.name} ${p.description}`.toLowerCase().includes('slim') ||
      getEffectiveProductPrice(p) >= 85000,
  },
  {
    id: 'laptop-bag',
    label: 'Laptop Bag',
    switchTo: { label: 'Accessories', coreCategory: 'Accessories', searchKeyword: 'Bag' },
  },
  {
    id: 'laptop-acc',
    label: 'Laptop Accessories',
    switchTo: { label: 'Accessories', coreCategory: 'Accessories' },
  },
  {
    id: 'core-i3',
    label: 'Intel Core i3 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('core i3'),
  },
  {
    id: 'core-i5',
    label: 'Intel Core i5 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('core i5'),
  },
  {
    id: 'core-i7',
    label: 'Intel Core i7 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('core i7'),
  },
  {
    id: 'core-i9',
    label: 'Intel Core i9 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('core i9'),
  },
  {
    id: 'core-ultra',
    label: 'Intel Core Ultra Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('core ultra'),
  },
  {
    id: 'ryzen-3',
    label: 'AMD Ryzen 3 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('ryzen 3'),
  },
  {
    id: 'ryzen-5',
    label: 'AMD Ryzen 5 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('ryzen 5'),
  },
  {
    id: 'ryzen-7',
    label: 'AMD Ryzen 7 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('ryzen 7'),
  },
  {
    id: 'ryzen-9',
    label: 'AMD Ryzen 9 Laptop',
    matcher: (p) => `${p.processor ?? ''} ${p.name}`.toLowerCase().includes('ryzen 9'),
  },
];

const AVAILABILITY_OPTIONS = ['In Stock', 'Pre Order', 'Up Coming', 'Out of Stock'];
const SERIES_OPTIONS = [
  'Consumer Laptops',
  'Business Laptops',
  'Gaming Laptops',
  'Premium Ultrabook Laptops',
];
const STANDARD_LAPTOP_BRANDS = [
  'Apple',
  'Microsoft',
  'HP',
  'Dell',
  'Lenovo',
  'ASUS',
  'Acer',
  'MSI',
  'Gigabyte',
];
const PROCESSOR_TYPE_OPTIONS = ['Intel', 'AMD', 'Apple', 'Snapdragon'];
const PROCESSOR_MODEL_OPTIONS = [
  'Intel CDC',
  'Intel Core i3',
  'Intel Core i5',
  'Intel Core i7',
  'Intel Core i9',
  'Intel Core 5',
  'Intel Core 7',
  'AMD Ryzen 3',
  'AMD Ryzen 5',
  'AMD Ryzen 7',
  'AMD Ryzen 9',
];
const GENERATION_OPTIONS = [
  'Intel 10th Gen',
  'Intel 12th Gen',
  'Intel 13th Gen',
  'Intel 14th Gen',
  'Core Series 1',
  'Core Series 2',
  'Ultra Series 1',
  'Ryzen 5000',
  'Ryzen 7000',
];
const DISPLAY_SIZE_OPTIONS = [
  'Below 13-inch',
  '13-Inch to 13.9-Inch',
  '14-Inch to 14.9-Inch',
  '15-Inch to 15.9-Inch',
  '16-Inch to 16.9-Inch',
  '17-Inch to 17.9-Inch',
];
const DISPLAY_TYPE_OPTIONS = ['LED', 'IPS', 'OLED'];
const RAM_SIZE_OPTIONS = ['8 GB', '12 GB', '16 GB', '18 GB', '24 GB', '32 GB', '48 GB', '64 GB'];
const RAM_TYPE_OPTIONS = ['DDR4', 'DDR5', 'LPDDR5'];
const SSD_OPTIONS = ['256 GB', '512 GB', '1 TB', '2 TB'];
const GRAPHICS_OPTIONS = [
  'Shared / Integrated',
  'Dedicated 4GB',
  'Dedicated 6GB',
  'Dedicated 8GB',
  'Dedicated 12GB',
  'Dedicated 16GB',
];
const OS_OPTIONS = ['Free Dos', 'Windows', 'macOS'];
const SPECIAL_FEATURE_OPTIONS = [
  'Backlit Keyboard',
  'Finger Print',
  '360°',
  'Touch Screen',
  'Dual Display',
  'Type-C Port',
  'RJ45 LAN Port',
];

function matchesAccessoryType(p: Product, type: string): boolean {
  const t = type.trim().toLowerCase();
  const sub = (p.subCategory ?? '').trim().toLowerCase();
  if (sub === t) return true;
  const hay = `${p.name} ${p.subCategory ?? ''} ${p.description}`.toLowerCase();
  if (t === 'charger') return hay.includes('charger') || hay.includes('adapter');
  if (t === 'battery') return hay.includes('battery');
  if (t === 'ram') return /\bram\b|ddr[345]|sodimm/i.test(hay);
  if (t === 'ssd') return /\bssd\b|nvme|m\.2/i.test(hay);
  if (t === 'bag') return hay.includes('bag') || hay.includes('backpack') || hay.includes('sleeve');
  if (t === 'mouse') return hay.includes('mouse');
  if (t === 'cooling pad') return hay.includes('cooling') || hay.includes('cooler');
  if (t === 'hub & dock') return hay.includes('hub') || hay.includes('dock') || hay.includes('dongle');
  return hay.includes(t);
}

const ACCESSORY_SUB_PILLS: SubPillOption[] = [
  { id: 'all', label: 'All Accessories' },
  { id: 'acc-charger', label: 'Chargers', matcher: (p) => matchesAccessoryType(p, 'Charger') },
  { id: 'acc-battery', label: 'Batteries', matcher: (p) => matchesAccessoryType(p, 'Battery') },
  { id: 'acc-ram', label: 'RAM', matcher: (p) => matchesAccessoryType(p, 'RAM') },
  { id: 'acc-ssd', label: 'SSD', matcher: (p) => matchesAccessoryType(p, 'SSD') },
  { id: 'acc-bag', label: 'Bags', matcher: (p) => matchesAccessoryType(p, 'Bag') },
  { id: 'acc-mouse', label: 'Mouse', matcher: (p) => matchesAccessoryType(p, 'Mouse') },
  { id: 'in-stock', label: 'In Stock Only', matcher: (p) => p.stock > 0 },
];

function createEmptyFilters(maxPriceLimit: number): FilterState {
  return {
    minPrice: 0,
    maxPrice: maxPriceLimit,
    availability: [],
    series: [],
    brands: [],
    accessoryTypes: [],
    conditions: [],
    processorTypes: [],
    processorModels: [],
    generations: [],
    displaySizes: [],
    displayTypes: [],
    ramSizes: [],
    ramTypes: [],
    ssdSizes: [],
    graphics: [],
    operatingSystems: [],
    specialFeatures: [],
  };
}

function combinedSpecText(p: Product): string {
  return [
    p.name,
    p.brand,
    p.model,
    p.category,
    p.subCategory,
    p.processor,
    p.ram,
    p.ssd,
    p.hdd,
    p.display,
    p.displaySize,
    p.displayResolution,
    p.graphics,
    p.keyboardTouchpad,
    p.portsSlots,
    p.networkConnectivity,
    p.security,
    p.operatingSystem,
    p.physicalSpecs,
    p.description,
    p.notes,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function extractDisplayInches(p: Product): number | null {
  const src = `${p.displaySize ?? ''} ${p.display ?? ''} ${p.name}`;
  const match = src.match(/(\d{2}(?:\.\d+)?)\s*(?:"|inch|in\b)/i);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? val : null;
}

function FilterAccordion({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between text-left border-b border-slate-100 hover:bg-slate-50/70 transition-colors cursor-pointer"
      >
        <span className="text-[13px] font-bold text-slate-900">{title}</span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500" />
        )}
      </button>
      {open && <div className="px-4 py-3 space-y-2 max-h-60 overflow-y-auto">{children}</div>}
    </div>
  );
}

export function CategoryPageView({
  categoryLabel,
  selectedCategory,
  featuredTag,
  featuredTags = [],
  searchQuery,
  onBackToHome,
  onOpenProduct,
  onNavigate,
  onApplyPillFilter,
}: CategoryPageViewProps) {
  const { state, addToCartWithQty, notify } = useStore();
  const { products, homePage, settings } = state;

  const allFeaturedTiles = useMemo(
    () =>
      homePage?.featuredCategories && homePage.featuredCategories.length > 0
        ? homePage.featuredCategories
        : createDefaultFeaturedCategories(),
    [homePage?.featuredCategories]
  );

  // Active tag list (supports single featuredTag or multi-tag groups like Appliance/Gadget)
  const activeTagList = useMemo(() => {
    if (featuredTags && featuredTags.length > 0) return featuredTags;
    return featuredTag ? [featuredTag] : [];
  }, [featuredTag, featuredTags]);

  // Base products matching the selected category / featuredTag(s) / header search
  const categoryBaseProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.isActive === false) return false;
      if (activeTagList.length > 0) {
        const prodSub = (p.subCategory ?? '').trim().toLowerCase();
        const prodCat = p.category.trim().toLowerCase();
        const matchesAnyTag = activeTagList.some((tag) => {
          const tagLower = tag.trim().toLowerCase();
          const tile = allFeaturedTiles.find(
            (t) => t.id.trim().toLowerCase() === tagLower
          );
          const matchesSub = prodSub === tagLower || prodCat === tagLower;
          const matchesKeyword =
            tile?.keywords && tile.keywords.length > 0
              ? tile.keywords.some(
                  (kw) =>
                    p.name.toLowerCase().includes(kw) ||
                    (p.description || '').toLowerCase().includes(kw) ||
                    p.brand.toLowerCase().includes(kw)
                )
              : p.name.toLowerCase().includes(tagLower) ||
                (p.description || '').toLowerCase().includes(tagLower) ||
                p.brand.toLowerCase().includes(tagLower) ||
                prodCat.includes(tagLower);
          return matchesSub || matchesKeyword;
        });
        if (!matchesAnyTag) return false;
      } else {
        let catOk = selectedCategory === 'All' || p.category === selectedCategory;
        if (selectedCategory === 'Accessories') {
          catOk =
            p.category === 'Accessories' ||
            p.category === 'Laptop Accessories' ||
            p.category === 'Computer Accessories' ||
            (p.category === 'Storage' && /ssd|nvme|ram/i.test(p.name));
        }
        if (!catOk) return false;
      }

      if (!q) return true;
      return matchesProductSearch(p, q) || combinedSpecText(p).includes(q);
    });
  }, [products, selectedCategory, activeTagList, searchQuery, allFeaturedTiles]);

  const ceilingPrice = useMemo(() => {
    const highest = Math.max(
      100000,
      ...products.filter((p) => p.isActive !== false).map((p) => getEffectiveProductPrice(p)),
      ...categoryBaseProducts.map((p) => getEffectiveProductPrice(p))
    );
    return Math.ceil(highest / 5000) * 5000;
  }, [products, categoryBaseProducts]);

  const prevCeilingRef = useRef(ceilingPrice);
  const [activePillId, setActivePillId] = useState<string>('all');
  const [filters, setFilters] = useState<FilterState>(() => createEmptyFilters(ceilingPrice));
  const [showCount, setShowCount] = useState<number>(20);
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'newest'>('default');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [notifyProduct, setNotifyProduct] = useState<Product | null>(null);

  // Reset filters & pagination ONLY when switching category / featured tag
  useEffect(() => {
    setActivePillId(selectedCategory === 'Laptops' && activeTagList.length === 0 ? 'all-laptop' : 'all');
    setFilters(createEmptyFilters(ceilingPrice));
    prevCeilingRef.current = ceilingPrice;
    setCurrentPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryLabel, selectedCategory, featuredTag, featuredTags]);

  // Smoothly expand maxPrice ceiling when new higher-priced products arrive in stock
  useEffect(() => {
    const prevCeiling = prevCeilingRef.current;
    if (ceilingPrice !== prevCeiling) {
      setFilters((prev) => ({
        ...prev,
        maxPrice:
          prev.maxPrice >= prevCeiling || prev.maxPrice > ceilingPrice
            ? ceilingPrice
            : prev.maxPrice,
      }));
      prevCeilingRef.current = ceilingPrice;
    }
  }, [ceilingPrice]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, sortBy, showCount, activePillId]);

  const isComputerCategory =
    selectedCategory === 'Laptops' ||
    selectedCategory === 'Desktop & Components' ||
    selectedCategory === 'All';

  const isAccessoriesCategory =
    selectedCategory === 'Accessories' ||
    selectedCategory === 'Laptop Accessories' ||
    selectedCategory === 'Computer Accessories';

  // Dynamic Sub-pills bar
  const subPills: SubPillOption[] = useMemo(() => {
    if (selectedCategory === 'Laptops' && !featuredTag) {
      return LAPTOP_SUB_PILLS;
    }
    if (isAccessoriesCategory && !featuredTag) {
      return ACCESSORY_SUB_PILLS;
    }
    const baseBrands = Array.from(
      new Set(categoryBaseProducts.map((p) => p.brand).filter(Boolean))
    ).slice(0, 10);

    const pills: SubPillOption[] = [
      { id: 'all', label: `All ${categoryLabel}` },
      ...baseBrands.map((brand) => ({
        id: `brand-${brand}`,
        label: `${brand} ${categoryLabel === 'All' ? '' : categoryLabel}`.trim(),
        matcher: (p: Product) => p.brand.toLowerCase() === brand.toLowerCase(),
      })),
    ];

    if (categoryBaseProducts.some((p) => p.stock > 0)) {
      pills.push({
        id: 'in-stock',
        label: 'In Stock Only',
        matcher: (p) => p.stock > 0,
      });
    }
    return pills;
  }, [selectedCategory, isAccessoriesCategory, featuredTag, categoryBaseProducts, categoryLabel]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    if (selectedCategory === 'Laptops') {
      STANDARD_LAPTOP_BRANDS.forEach((b) => set.add(b));
    }
    categoryBaseProducts.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    if (set.size === 0) {
      products
        .filter((p) => p.isActive !== false)
        .forEach((p) => {
          if (p.brand) set.add(p.brand);
        });
    }
    return Array.from(set);
  }, [selectedCategory, categoryBaseProducts, products]);

  const toggleArrayFilter = (key: keyof Omit<FilterState, 'minPrice' | 'maxPrice'>, value: string) => {
    setFilters((prev) => {
      const current = prev[key];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.minPrice > 0 || filters.maxPrice < ceilingPrice) count += 1;
    count += filters.availability.length;
    count += filters.series.length;
    count += filters.brands.length;
    count += filters.accessoryTypes.length;
    count += filters.conditions.length;
    count += filters.processorTypes.length;
    count += filters.processorModels.length;
    count += filters.generations.length;
    count += filters.displaySizes.length;
    count += filters.displayTypes.length;
    count += filters.ramSizes.length;
    count += filters.ramTypes.length;
    count += filters.ssdSizes.length;
    count += filters.graphics.length;
    count += filters.operatingSystems.length;
    count += filters.specialFeatures.length;
    return count;
  }, [filters, ceilingPrice]);

  // Apply sub-pill + sidebar filters + sorting
  const filteredProducts = useMemo(() => {
    const selectedPill = subPills.find((sp) => sp.id === activePillId);

    const list = categoryBaseProducts.filter((p) => {
      if (selectedPill?.matcher && !selectedPill.matcher(p)) return false;

      const effPrice = getEffectiveProductPrice(p);
      if (effPrice < filters.minPrice || effPrice > filters.maxPrice) {
        return false;
      }

      if (filters.availability.length > 0) {
        const matchesAvail = filters.availability.some((a) => {
          if (a === 'In Stock') return p.stock > 0;
          if (a === 'Out of Stock') return p.stock <= 0;
          return `${p.notes ?? ''} ${p.description}`.toLowerCase().includes(a.toLowerCase());
        });
        if (!matchesAvail) return false;
      }

      if (filters.brands.length > 0) {
        if (!filters.brands.some((b) => b.toLowerCase() === p.brand.toLowerCase())) {
          return false;
        }
      }

      if (filters.accessoryTypes.length > 0) {
        if (!filters.accessoryTypes.some((t) => matchesAccessoryType(p, t))) {
          return false;
        }
      }

      if (filters.conditions.length > 0) {
        const cond = p.condition ?? 'Brand New';
        if (!filters.conditions.includes(cond)) {
          return false;
        }
      }

      const specText = combinedSpecText(p);

      if (filters.series.length > 0) {
        const matchesSeries = filters.series.some((s) => {
          if (s.includes('Consumer')) return effPrice < 75000 || specText.includes('ideapad') || specText.includes('vivobook');
          if (s.includes('Business')) return specText.includes('thinkpad') || specText.includes('probook') || specText.includes('pavilion') || specText.includes('latitude');
          if (s.includes('Gaming')) return specText.includes('gaming') || specText.includes('rtx') || specText.includes('katana') || specText.includes('tuf');
          if (s.includes('Ultrabook')) return effPrice >= 85000 || specText.includes('ultrabook') || specText.includes('macbook') || specText.includes('slim');
          return false;
        });
        if (!matchesSeries) return false;
      }

      if (filters.processorTypes.length > 0) {
        const matchesCpuType = filters.processorTypes.some((t) =>
          specText.includes(t.toLowerCase())
        );
        if (!matchesCpuType) return false;
      }

      if (filters.processorModels.length > 0) {
        const matchesCpuModel = filters.processorModels.some((m) => {
          const clean = m.toLowerCase().replace('intel ', '').replace('amd ', '');
          return specText.includes(clean);
        });
        if (!matchesCpuModel) return false;
      }

      if (filters.generations.length > 0) {
        const matchesGen = filters.generations.some((g) => {
          if (g.includes('10th')) return specText.includes('10th') || /i[3579]-10\d{3}/i.test(specText);
          if (g.includes('12th')) return specText.includes('12th') || /i[3579]-12\d{2,3}/i.test(specText);
          if (g.includes('13th')) return specText.includes('13th') || /i[3579]-13\d{2,3}/i.test(specText);
          if (g.includes('14th')) return specText.includes('14th') || /i[3579]-14\d{2,3}/i.test(specText);
          if (g.includes('Ryzen 5000')) return /ryzen\s*\d\s*5\d{3}/i.test(specText);
          if (g.includes('Ryzen 7000')) return /ryzen\s*\d\s*7\d{3}/i.test(specText);
          return specText.includes(g.toLowerCase());
        });
        if (!matchesGen) return false;
      }

      if (filters.displaySizes.length > 0) {
        const inches = extractDisplayInches(p);
        const matchesSize = filters.displaySizes.some((sz) => {
          if (inches === null) return false;
          if (sz.startsWith('Below 13')) return inches < 13;
          if (sz.startsWith('13-Inch')) return inches >= 13 && inches < 14;
          if (sz.startsWith('14-Inch')) return inches >= 14 && inches < 15;
          if (sz.startsWith('15-Inch')) return inches >= 15 && inches < 16;
          if (sz.startsWith('16-Inch')) return inches >= 16 && inches < 17;
          if (sz.startsWith('17-Inch')) return inches >= 17;
          return false;
        });
        if (!matchesSize) return false;
      }

      if (filters.displayTypes.length > 0) {
        const matchesDisp = filters.displayTypes.some((d) =>
          `${p.display ?? ''} ${p.name}`.toLowerCase().includes(d.toLowerCase())
        );
        if (!matchesDisp) return false;
      }

      if (filters.ramSizes.length > 0) {
        const matchesRam = filters.ramSizes.some((r) => {
          const num = r.replace(/\s+/g, '').toLowerCase();
          return `${p.ram ?? ''} ${p.name}`.toLowerCase().replace(/\s+/g, '').includes(num);
        });
        if (!matchesRam) return false;
      }

      if (filters.ramTypes.length > 0) {
        const matchesRamType = filters.ramTypes.some((rt) =>
          `${p.ram ?? ''} ${p.description}`.toLowerCase().includes(rt.toLowerCase())
        );
        if (!matchesRamType) return false;
      }

      if (filters.ssdSizes.length > 0) {
        const matchesSsd = filters.ssdSizes.some((s) => {
          const compact = s.replace(/\s+/g, '').toLowerCase();
          return `${p.ssd ?? ''} ${p.name}`.toLowerCase().replace(/\s+/g, '').includes(compact);
        });
        if (!matchesSsd) return false;
      }

      if (filters.graphics.length > 0) {
        const gfx = `${p.graphics ?? ''} ${p.description}`.toLowerCase();
        const matchesGfx = filters.graphics.some((g) => {
          if (g.includes('Shared')) return gfx.includes('shared') || gfx.includes('integrated') || gfx.includes('iris') || gfx.includes('radeon 610');
          const gb = g.match(/\d+gb/i)?.[0]?.toLowerCase() ?? '';
          return gb ? gfx.includes(gb) : false;
        });
        if (!matchesGfx) return false;
      }

      if (filters.operatingSystems.length > 0) {
        const osText = `${p.operatingSystem ?? ''} ${p.description}`.toLowerCase();
        const matchesOs = filters.operatingSystems.some((os) =>
          osText.includes(os.toLowerCase().replace(/\s+/g, '')) || osText.includes(os.toLowerCase())
        );
        if (!matchesOs) return false;
      }

      if (filters.specialFeatures.length > 0) {
        const matchesFeat = filters.specialFeatures.some((f) => {
          const needle = f.toLowerCase().replace('finger print', 'fingerprint').replace('360°', '360');
          return specText.includes(needle);
        });
        if (!matchesFeat) return false;
      }

      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort(
        (a, b) => getEffectiveProductPrice(a) - getEffectiveProductPrice(b)
      );
    }
    if (sortBy === 'price-desc') {
      return [...list].sort(
        (a, b) => getEffectiveProductPrice(b) - getEffectiveProductPrice(a)
      );
    }
    if (sortBy === 'newest') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return list;
  }, [categoryBaseProducts, subPills, activePillId, filters, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / showCount));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * showCount;
    return filteredProducts.slice(start, start + showCount);
  }, [filteredProducts, safePage, showCount]);

  const showingFrom = filteredProducts.length === 0 ? 0 : (safePage - 1) * showCount + 1;
  const showingTo = Math.min(filteredProducts.length, safePage * showCount);

  const handleToggleCompare = (product: Product) => {
    setCompareIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      if (prev.length >= 4) {
        notify('Maximum 4 products can be compared at once.', 'info');
        return prev;
      }
      notify(`Added "${product.name}" to compare list`, 'info');
      return [...prev, product.id];
    });
  };

  const compareProducts = useMemo(
    () => products.filter((p) => p.isActive !== false && compareIds.includes(p.id)),
    [products, compareIds]
  );

  const resetAllFilters = () => {
    setActivePillId(selectedCategory === 'Laptops' && !featuredTag ? 'all-laptop' : 'all');
    setFilters(createEmptyFilters(ceilingPrice));
  };

  const renderCheckboxList = (
    items: string[],
    selectedList: string[],
    filterKey: keyof Omit<FilterState, 'minPrice' | 'maxPrice'>
  ) => (
    <div className="space-y-1.5">
      {items.map((item) => {
        const checked = selectedList.includes(item);
        return (
          <label
            key={item}
            className="flex items-center gap-2.5 text-xs text-slate-700 hover:text-[#3749BB] cursor-pointer select-none py-0.5"
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleArrayFilter(filterKey, item)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-[#EF4A23] focus:ring-[#EF4A23] cursor-pointer"
            />
            <span className={checked ? 'font-semibold text-[#3749BB]' : ''}>{item}</span>
          </label>
        );
      })}
    </div>
  );

  const renderFilterSidebar = () => (
    <div className="space-y-2.5">
      {/* Price Range */}
      <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-bold text-slate-900">Price Range</span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EF4A23] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {/* Dual Track Slider */}
        <div className="relative h-6 flex items-center">
          <div className="w-full h-1.5 bg-slate-200 rounded-full relative overflow-hidden">
            <div
              className="absolute top-0 bottom-0 bg-[#EF4A23]"
              style={{
                left: `${Math.min(100, (filters.minPrice / ceilingPrice) * 100)}%`,
                right: `${Math.max(0, 100 - (filters.maxPrice / ceilingPrice) * 100)}%`,
              }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={ceilingPrice}
            step={500}
            value={filters.minPrice}
            onChange={(e) => {
              const val = Math.min(Number(e.target.value), filters.maxPrice);
              setFilters((prev) => ({ ...prev, minPrice: val }));
            }}
            aria-label="Minimum price"
            className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#EF4A23] [&::-webkit-slider-thumb]:cursor-pointer"
          />
          <input
            type="range"
            min={0}
            max={ceilingPrice}
            step={500}
            value={filters.maxPrice}
            onChange={(e) => {
              const val = Math.max(Number(e.target.value), filters.minPrice);
              setFilters((prev) => ({ ...prev, maxPrice: val }));
            }}
            aria-label="Maximum price"
            className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#EF4A23] [&::-webkit-slider-thumb]:cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="number"
            min={0}
            max={filters.maxPrice}
            value={filters.minPrice}
            onChange={(e) => {
              const v = Math.max(0, Math.min(Number(e.target.value) || 0, filters.maxPrice));
              setFilters((prev) => ({ ...prev, minPrice: v }));
            }}
            className="w-full px-2.5 py-1.5 text-xs text-center border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
          />
          <input
            type="number"
            min={filters.minPrice}
            max={ceilingPrice}
            value={filters.maxPrice}
            onChange={(e) => {
              const v = Math.max(filters.minPrice, Number(e.target.value) || ceilingPrice);
              setFilters((prev) => ({ ...prev, maxPrice: v }));
            }}
            className="w-full px-2.5 py-1.5 text-xs text-center border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
          />
        </div>
      </div>

      <FilterAccordion title="Availability">
        {renderCheckboxList(AVAILABILITY_OPTIONS, filters.availability, 'availability')}
      </FilterAccordion>

      {isComputerCategory && (
        <FilterAccordion title="Series">
          {renderCheckboxList(SERIES_OPTIONS, filters.series, 'series')}
        </FilterAccordion>
      )}

      <FilterAccordion title="Brand">
        {renderCheckboxList(availableBrands, filters.brands, 'brands')}
      </FilterAccordion>

      {isAccessoriesCategory && (
        <>
          <FilterAccordion title="Accessory Type">
            {renderCheckboxList([...ACCESSORY_TYPES], filters.accessoryTypes, 'accessoryTypes')}
          </FilterAccordion>

          <FilterAccordion title="Condition" defaultOpen={false}>
            {renderCheckboxList([...PRODUCT_CONDITIONS], filters.conditions, 'conditions')}
          </FilterAccordion>
        </>
      )}

      {isComputerCategory && (
        <>
          <FilterAccordion title="Processor Type">
            {renderCheckboxList(PROCESSOR_TYPE_OPTIONS, filters.processorTypes, 'processorTypes')}
          </FilterAccordion>

          <FilterAccordion title="Processor Model">
            {renderCheckboxList(PROCESSOR_MODEL_OPTIONS, filters.processorModels, 'processorModels')}
          </FilterAccordion>

          <FilterAccordion title="Generation/Series" defaultOpen={false}>
            {renderCheckboxList(GENERATION_OPTIONS, filters.generations, 'generations')}
          </FilterAccordion>

          <FilterAccordion title="Display Size" defaultOpen={false}>
            {renderCheckboxList(DISPLAY_SIZE_OPTIONS, filters.displaySizes, 'displaySizes')}
          </FilterAccordion>

          <FilterAccordion title="Display Type" defaultOpen={false}>
            {renderCheckboxList(DISPLAY_TYPE_OPTIONS, filters.displayTypes, 'displayTypes')}
          </FilterAccordion>

          <FilterAccordion title="RAM Size" defaultOpen={false}>
            {renderCheckboxList(RAM_SIZE_OPTIONS, filters.ramSizes, 'ramSizes')}
          </FilterAccordion>

          <FilterAccordion title="RAM Type" defaultOpen={false}>
            {renderCheckboxList(RAM_TYPE_OPTIONS, filters.ramTypes, 'ramTypes')}
          </FilterAccordion>

          <FilterAccordion title="SSD" defaultOpen={false}>
            {renderCheckboxList(SSD_OPTIONS, filters.ssdSizes, 'ssdSizes')}
          </FilterAccordion>

          <FilterAccordion title="Graphics" defaultOpen={false}>
            {renderCheckboxList(GRAPHICS_OPTIONS, filters.graphics, 'graphics')}
          </FilterAccordion>

          <FilterAccordion title="Operating System" defaultOpen={false}>
            {renderCheckboxList(OS_OPTIONS, filters.operatingSystems, 'operatingSystems')}
          </FilterAccordion>

          <FilterAccordion title="Special Features" defaultOpen={false}>
            {renderCheckboxList(SPECIAL_FEATURE_OPTIONS, filters.specialFeatures, 'specialFeatures')}
          </FilterAccordion>
        </>
      )}
    </div>
  );

  const badgeTextForProduct = (p: Product): string | undefined => {
    const customBadge = homePage?.featuredProductBadges?.[p.id]?.trim();
    if (customBadge) return customBadge;
    if (p.warrantyPeriod && p.warrantyPeriod !== 'No Warranty') {
      return p.warrantyPeriod.length > 26 ? 'Official Warranty' : p.warrantyPeriod;
    }
    return undefined;
  };

  const buildSpecBullets = (p: Product): string[] => {
    const bullets: string[] = [];
    if (p.processor) bullets.push(`Processor: ${p.processor}`);
    if (p.ram || p.ssd) {
      bullets.push(
        [p.ram ? `RAM: ${p.ram}` : '', p.ssd ? `Storage: ${p.ssd}` : '']
          .filter(Boolean)
          .join(', ')
      );
    }
    if (p.display || p.displaySize) {
      bullets.push(
        `Display: ${[p.displaySize, p.displayResolution, p.display].filter(Boolean).join(' ')}`
      );
    }
    if (p.graphics) {
      bullets.push(`Graphics: ${p.graphics}`);
    }
    const featureBits = [p.keyboardTouchpad, p.networkConnectivity, p.portsSlots]
      .filter(Boolean)
      .join(', ');
    if (featureBits && bullets.length < 4) {
      bullets.push(`Features: ${featureBits}`);
    }
    if (bullets.length === 0) {
      bullets.push(`Brand: ${p.brand}${p.model ? ` (${p.model})` : ''}`);
      if (p.warrantyPeriod) bullets.push(`Warranty: ${p.warrantyPeriod}`);
      if (p.description) bullets.push(p.description);
    }
    return bullets.slice(0, 4);
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Breadcrumb + Sub-Category Quick Pills */}
      <div className="bg-white border border-slate-200 rounded-md px-4 py-3 space-y-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1 text-slate-700 hover:text-[#EF4A23] font-medium cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <span className="text-slate-400">/</span>
          <span className="font-semibold text-slate-900">{categoryLabel}</span>
        </nav>

        {/* Sub-category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {subPills.map((pill) => {
            const isActive = activePillId === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  if (pill.switchTo && onApplyPillFilter) {
                    onApplyPillFilter(pill.switchTo);
                  } else {
                    setActivePillId(pill.id);
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#3749BB] text-white border-[#3749BB]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#3749BB] hover:text-[#3749BB]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Category Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[276px_minmax(0,1fr)] gap-4 items-start">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:block">{renderFilterSidebar()}</aside>

        {/* Right Column: Toolbar, Product Grid, Pagination, Category SEO Block */}
        <div className="space-y-3.5 min-w-0">
          {/* Header Toolbar */}
          <div className="bg-white border border-slate-200 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#EF4A23] text-white text-[10px]">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                {categoryLabel}
              </h1>
              <span className="text-xs text-slate-500">
                ({filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'item' : 'items'})
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-[#EF4A23] hover:underline cursor-pointer"
                >
                  Clear All Filters
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Show:</span>
                <select
                  value={showCount}
                  onChange={(e) => setShowCount(Number(e.target.value))}
                  className="bg-slate-100 border border-slate-200 rounded px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
                >
                  <option value={20}>20</option>
                  <option value={24}>24</option>
                  <option value={48}>48</option>
                  <option value={90}>90</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Sort By:</span>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as 'default' | 'price-asc' | 'price-desc' | 'newest'
                    )
                  }
                  className="bg-slate-100 border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
                >
                  <option value="default">Default</option>
                  <option value="price-asc">Price (Low &gt; High)</option>
                  <option value="price-desc">Price (High &gt; Low)</option>
                  <option value="newest">Newest Arrivals</option>
                </select>
              </label>
            </div>
          </div>

          {/* Product Grid */}
          {paginatedProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-md p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800">
                No products matched your selected filters in "{categoryLabel}".
              </p>
              <p className="text-xs text-slate-500">
                Try clearing some filters or browsing all products from our showroom catalog.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4 py-2 rounded bg-[#3749BB] text-white text-xs font-bold hover:bg-[#2a3998] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="px-4 py-2 rounded border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Back to Home
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {paginatedProducts.map((product) => {
                const badgeText = badgeTextForProduct(product);
                const bullets = buildSpecBullets(product);
                const isCompared = compareIds.includes(product.id);
                const effectivePrice = getEffectiveProductPrice(product);
                const hasDiscount = (product.discount ?? 0) > 0;

                return (
                  <div
                    key={product.id}
                    className="group bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl flex flex-col justify-between transition-all duration-200 shadow-[0_1px_3px_rgba(8,22,33,0.04)] hover:shadow-[0_10px_24px_-6px_rgba(8,22,33,0.10)] hover:-translate-y-0.5 relative overflow-hidden"
                  >
                    {badgeText && (
                      <span className="absolute top-2.5 left-2.5 z-10 bg-slate-900/85 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs">
                        {badgeText}
                      </span>
                    )}

                    <div className="flex flex-col flex-1">
                      {/* Neutral Studio Image Backdrop */}
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="w-full aspect-[4/3] bg-[#F8FAFC] border-b border-slate-100 flex items-center justify-center mb-3 overflow-hidden cursor-pointer"
                      >
                        {product.imageUrl && !brokenImages[product.id] ? (
                          <OptimizedImage
                            src={product.imageUrl}
                            alt={product.name}
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [product.id]: true }))
                            }
                            className="w-full h-full object-contain p-3.5 group-hover:scale-[1.03] transition-transform duration-200"
                            wrapperClassName="relative w-full h-full flex items-center justify-center"
                          />
                        ) : (
                          <div className="w-full h-full p-3 flex items-center justify-center">
                            <HardwareIllustration
                              category={product.category}
                              brand={product.brand}
                            />
                          </div>
                        )}
                      </button>

                      <div className="px-4 pb-2 flex flex-col flex-1">

                      {/* Title */}
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="text-left text-[13px] font-bold text-slate-900 hover:text-[#EF4A23] hover:underline line-clamp-2 leading-snug mb-2.5 cursor-pointer"
                      >
                        {product.name}
                      </button>

                      {/* Key Spec Bullets */}
                      <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4 flex-1 border-b border-slate-100 pb-3">
                        {bullets.map((line, i) => (
                          <li key={i} className="line-clamp-2 leading-relaxed">
                            {line}
                          </li>
                        ))}
                      </ul>
                      </div>
                    </div>

                    {/* Bottom Price + Actions */}
                    <div className="px-4 pb-3.5 pt-2 space-y-2.5">
                      <div className="text-center space-y-0.5">
                        {product.stock > 0 ? (
                          <>
                            <div className="flex items-baseline justify-center gap-1.5 flex-wrap">
                              <span className="text-base sm:text-[17px] font-extrabold text-[#EF4A23] font-mono-num">
                                {formatBDT(effectivePrice)}
                              </span>
                              {hasDiscount && (
                                <span className="text-xs text-slate-400 line-through font-mono-num">
                                  {formatBDT(product.sellingPrice)}
                                </span>
                              )}
                            </div>
                            <span className="block text-[10px] font-semibold text-emerald-700">
                              In Stock ({product.stock} pcs) · {product.condition || 'Brand New'}
                            </span>
                          </>
                        ) : (
                          <span className="text-sm font-extrabold text-red-600">
                            Out Of Stock
                          </span>
                        )}
                      </div>

                      {product.stock > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            addToCartWithQty(product, 1);
                            onNavigate('cart');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="w-full py-2 px-3 rounded bg-[#eef0fb] hover:bg-[#3749BB] text-[#3749BB] hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Buy Now</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setNotifyProduct(product)}
                          className="w-full py-2 px-3 rounded bg-amber-50 hover:bg-[#EF4A23] text-[#EF4A23] hover:text-white border border-amber-200 hover:border-[#EF4A23] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>Notify Me</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleCompare(product)}
                        className={`w-full py-1 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isCompared
                            ? 'text-[#3749BB]'
                            : 'text-slate-500 hover:text-[#3749BB]'
                        }`}
                      >
                        {isCompared ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <PlusSquare className="w-3.5 h-3.5" />
                        )}
                        <span>{isCompared ? 'Added to Compare' : 'Add to Compare'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Bar */}
          {filteredProducts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:text-[#EF4A23] disabled:text-slate-300 disabled:cursor-not-allowed cursor-pointer"
                >
                  PREV
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => {
                      setCurrentPage(page);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-8 h-8 rounded text-xs font-bold transition-colors cursor-pointer ${
                      page === safePage
                        ? 'bg-[#EF4A23] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {page}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:text-[#EF4A23] disabled:text-slate-300 disabled:cursor-not-allowed cursor-pointer"
                >
                  NEXT
                </button>
              </div>

              <p className="text-xs text-slate-600">
                Showing {showingFrom} to {showingTo} of {filteredProducts.length} ({totalPages}{' '}
                {totalPages === 1 ? 'Page' : 'Pages'})
              </p>
            </div>
          )}

          {/* Category Description SEO Block */}
          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Buy {categoryLabel} at best price in Bangladesh — {settings.shopName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Explore authentic {categoryLabel.toLowerCase()} products at {settings.shopName} (
              {settings.address}). Every item includes transparent pricing
              in BDT, official warranty coverage, and fast nationwide Cash on Delivery, bKash, or
              Nagad checkout. Need advice choosing the right specs? Call us at {settings.phone}.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative z-10 w-80 max-w-[85vw] bg-[#F2F4F8] h-full overflow-y-auto p-3.5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-md px-3.5 py-2.5">
              <span className="text-sm font-bold text-slate-900">Filter {categoryLabel}</span>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close filters"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderFilterSidebar()}
          </div>
        </div>
      )}

      {/* Floating Compare Bar */}
      {compareProducts.length > 0 && (
        <div className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#081621] text-white rounded-xl shadow-xl border border-slate-700 px-4 py-2.5 flex items-center gap-3 max-w-[95vw] flex-wrap justify-center">
          <span className="text-xs font-bold">
            Compare ({compareProducts.length}/4):
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {compareProducts.map((cp) => (
              <span
                key={cp.id}
                className="inline-flex items-center gap-1 bg-white/10 px-2 py-1 rounded text-[11px] max-w-[140px]"
              >
                <span className="truncate">{cp.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleCompare(cp)}
                  className="text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          {compareProducts.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="px-3 py-1.5 rounded bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold cursor-pointer"
            >
              Compare Now
            </button>
          )}
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Product Comparison Modal */}
      {compareModalOpen && compareProducts.length >= 2 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[85vh] overflow-auto shadow-2xl border border-slate-200">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Product Comparison ({compareProducts.length})
              </h3>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 px-3 font-bold text-slate-500 w-32">Specification</th>
                    {compareProducts.map((cp) => (
                      <th key={cp.id} className="py-2.5 px-3 font-bold text-slate-900 min-w-[180px]">
                        {cp.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Price</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3 font-extrabold text-[#EF4A23]">
                        {formatBDT(getEffectiveProductPrice(cp))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Brand</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.brand}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Processor</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.processor || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">RAM</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.ram || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Storage</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.ssd || cp.hdd || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Display</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">
                        {[cp.displaySize, cp.displayResolution, cp.display].filter(Boolean).join(' · ') || '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Graphics</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.graphics || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-600">Warranty</td>
                    {compareProducts.map((cp) => (
                      <td key={cp.id} className="py-2 px-3">{cp.warrantyPeriod}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <StockNotifyModal
        product={notifyProduct}
        onClose={() => setNotifyProduct(null)}
      />
    </div>
  );
}
