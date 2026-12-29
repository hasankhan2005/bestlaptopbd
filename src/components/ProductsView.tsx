import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit2,
  Eye,
  EyeOff,
  History,
  ImagePlus,
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  ACCESSORY_TYPES,
  FEATURED_SUBCATEGORIES,
  PRODUCT_CATEGORIES,
  PRODUCT_CONDITIONS,
  Product,
  ProductCategory,
  ProductCondition,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, formatDateShort, getEffectiveProductPrice } from '../utils/format';
import { getProductPurchaseHistory } from '../utils/purchaseHistory';
import { HardwareIllustration } from './HardwareIllustration';
import {
  uploadMultipleWebpImagesToStorage,
  uploadStoreImageWithFallback,
} from '../utils/firebaseStorage';
import { getNextProductCode } from '../utils/productId';
import { parseProductVideoSource, uploadProductVideoFile } from '../utils/productMedia';

type SortOption =
  | 'newest'
  | 'name_asc'
  | 'price_desc'
  | 'price_asc'
  | 'stock_asc'
  | 'stock_desc';

interface ProductFormState {
  name: string;
  category: ProductCategory;
  subCategory: string;
  brand: string;
  model: string;
  display: string;
  displayResolution: string;
  displaySize: string;
  ram: string;
  ssd: string;
  hdd: string;
  processor: string;
  graphics: string;
  keyboardTouchpad: string;
  cameraAudio: string;
  portsSlots: string;
  networkConnectivity: string;
  security: string;
  operatingSystem: string;
  batteryPower: string;
  physicalSpecs: string;
  buyingPrice: string;
  sellingPrice: string;
  discount: string;
  stock: string;
  condition: ProductCondition;
  isActive: boolean;
  warrantyPeriod: string;
  description: string;
  seoTitle: string;
  imageUrl: string;
  galleryImages: string[];
  videoUrl: string;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  category: 'Laptops',
  subCategory: '',
  brand: '',
  model: '',
  display: '',
  displayResolution: '',
  displaySize: '',
  ram: '',
  ssd: '',
  hdd: '',
  processor: '',
  graphics: '',
  keyboardTouchpad: '',
  cameraAudio: '',
  portsSlots: '',
  networkConnectivity: '',
  security: '',
  operatingSystem: '',
  batteryPower: '',
  physicalSpecs: '',
  buyingPrice: '',
  sellingPrice: '',
  discount: '0',
  stock: '1',
  condition: 'Brand New',
  isActive: true,
  warrantyPeriod: '1 Year Official Warranty',
  description: '',
  seoTitle: '',
  imageUrl: '',
  galleryImages: [],
  videoUrl: '',
};


export function ProductsView() {
  const {
    state,
    canViewFinancials,
    isEditorOnly,
    isReadOnly,
    getApiAuthHeader,
    addProduct,
    updateProduct,
    deleteProduct,
    isFirebaseAdmin,
    notify,
  } = useStore();
  const hideFinancials = !canViewFinancials;
  const canMutateCatalog = !isEditorOnly && !isReadOnly;
  const {
    products,
    purchases = [],
    settings,
    brands = [],
  } = state;

  const availableBrands = useMemo(() => {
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
    brands.filter((b) => b.active !== false).forEach((b) => pushUnique(b.name));
    products.forEach((p) => pushUnique(p.brand));
    return out.sort((a, b) => a.localeCompare(b));
  }, [brands, products]);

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
    (state.homePage?.featuredCategories ?? []).forEach((cat) => {
      if (!cat.coreCategory) pushUnique(cat.id);
    });
    products.forEach((p) => pushUnique(p.subCategory));
    return out;
  }, [state.homePage?.featuredCategories, products]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [showExtendedSpecs, setShowExtendedSpecs] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [generatingAiDesc, setGeneratingAiDesc] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const multiImageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const nextGeneratedProductCode = useMemo(() => getNextProductCode(products), [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.productCode ?? '').toLowerCase().includes(q) ||
        (p.model ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'price_desc':
          return getEffectiveProductPrice(b) - getEffectiveProductPrice(a);
        case 'price_asc':
          return getEffectiveProductPrice(a) - getEffectiveProductPrice(b);
        case 'stock_asc':
          return a.stock - b.stock;
        case 'stock_desc':
          return b.stock - a.stock;
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
  }, [products, search, selectedCategory, sortBy]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setShowExtendedSpecs(false);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      category: product.category,
      subCategory: product.subCategory ?? '',
      brand: product.brand,
      model: product.model ?? '',
      display: product.display ?? '',
      displayResolution: product.displayResolution ?? '',
      displaySize: product.displaySize ?? '',
      ram: product.ram ?? '',
      ssd: product.ssd ?? '',
      hdd: product.hdd ?? '',
      processor: product.processor ?? '',
      graphics: product.graphics ?? '',
      keyboardTouchpad: product.keyboardTouchpad ?? '',
      cameraAudio: product.cameraAudio ?? '',
      portsSlots: product.portsSlots ?? '',
      networkConnectivity: product.networkConnectivity ?? '',
      security: product.security ?? '',
      operatingSystem: product.operatingSystem ?? '',
      batteryPower: product.batteryPower ?? '',
      physicalSpecs: product.physicalSpecs ?? '',
      buyingPrice: String(product.buyingPrice),
      sellingPrice: String(product.sellingPrice),
      discount: String(product.discount ?? 0),
      stock: String(product.stock),
      condition: product.condition ?? 'Brand New',
      isActive: product.isActive !== false,
      warrantyPeriod: product.warrantyPeriod,
      description: product.description ?? product.notes ?? '',
      seoTitle: product.seoTitle ?? '',
      imageUrl: product.imageUrl ?? '',
      galleryImages: product.galleryImages ?? [],
      videoUrl: product.videoUrl ?? '',
    });
    setShowExtendedSpecs(
      Boolean(
        product.model ||
          product.processor ||
          product.graphics ||
          product.portsSlots ||
          product.batteryPower
      )
    );
    setModalOpen(true);
  };

  const uploadOrCompressImage = async (file: File): Promise<string> => {
    const authHeader = await getApiAuthHeader();
    const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
    return uploadStoreImageWithFallback(file, 'products', {
      maxDim: 800,
      quality: 0.82,
      authToken: token,
      preferFirebaseStorage: isFirebaseAdmin,
    });
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImages(true);
    try {
      const url = await uploadOrCompressImage(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      if (url.startsWith('https://') || url.startsWith('/api/uploads/')) {
        notify('Main photo uploaded!', 'success');
      }
    } catch {
      notify('Could not process selected image.', 'error');
    } finally {
      setUploadingImages(false);
    }
    e.target.value = '';
  };

  const handleGallerySlotFile = async (
    slotIdx: number,
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingImages(true);
    try {
      const url = await uploadOrCompressImage(file);
      setForm((prev) => {
        const next = [...prev.galleryImages];
        while (next.length <= slotIdx) next.push('');
        next[slotIdx] = url;
        return { ...prev, galleryImages: next };
      });
      if (url.startsWith('https://') || url.startsWith('/api/uploads/')) {
        notify(`Sample photo #${slotIdx + 1} uploaded!`, 'success');
      }
    } catch {
      notify('Could not process selected gallery image.', 'error');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleMultipleImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingImages(true);
    try {
      const authHeader = await getApiAuthHeader();
      const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
      const uploadedUrls = await uploadMultipleWebpImagesToStorage(files, 'products', {
        maxDim: 800,
        quality: 0.82,
        authToken: token,
        preferFirebaseStorage: isFirebaseAdmin,
      });

      setForm((prev) => {
        const remaining = [...uploadedUrls];
        let nextMain = prev.imageUrl;
        if (!nextMain && remaining.length > 0) {
          nextMain = remaining.shift()!;
        }
        const nextGallery = [...prev.galleryImages];
        for (const url of remaining) {
          const emptyIdx = nextGallery.findIndex((g) => !g.trim());
          if (emptyIdx !== -1) {
            nextGallery[emptyIdx] = url;
          } else {
            nextGallery.push(url);
          }
        }
        return {
          ...prev,
          imageUrl: nextMain,
          galleryImages: nextGallery.slice(0, 6),
        };
      });
      notify(`${uploadedUrls.length} image(s) added!`, 'success');
    } catch {
      notify('Could not process selected images.', 'error');
    } finally {
      setUploadingImages(false);
    }
    e.target.value = '';
  };

  const handleGallerySlotUrl = (slotIdx: number, url: string) => {
    setForm((prev) => {
      const next = [...prev.galleryImages];
      while (next.length <= slotIdx) next.push('');
      next[slotIdx] = url;
      return { ...prev, galleryImages: next };
    });
  };

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const authHeader = await getApiAuthHeader();
    setUploadingVideo(true);
    try {
      const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
      const res = await uploadProductVideoFile(file, token);
      if (res.ok === false) {
        notify(res.error, 'error');
        return;
      }
      setForm((prev) => ({ ...prev, videoUrl: res.videoUrl }));
      notify('Product video uploaded!', 'success');
    } catch {
      notify('Could not upload selected product video.', 'error');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleGenerateAiDescription = async () => {
    if (generatingAiDesc) return;
    if (!form.name.trim() && !form.model.trim()) {
      notify('Enter a product name or model first before generating AI description.', 'error');
      return;
    }
    const authHeader = await getApiAuthHeader();
    setGeneratingAiDesc(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/ai/product-description', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: form.name,
          model: form.model,
          brand: form.brand,
          category: form.category,
          condition: form.condition,
          processor: form.processor,
          ram: form.ram,
          ssd: form.ssd,
          hdd: form.hdd,
          display: form.display,
          displaySize: form.displaySize,
          displayResolution: form.displayResolution,
          graphics: form.graphics,
          batteryPower: form.batteryPower,
          operatingSystem: form.operatingSystem,
          portsSlots: form.portsSlots,
          warrantyPeriod: form.warrantyPeriod,
          sellingPrice: Number(form.sellingPrice) || 0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        combinedDescription?: string;
        seoTitle?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.combinedDescription) {
        notify(data.error || 'Failed to generate AI description.', 'error');
        return;
      }
      setForm((prev) => ({
        ...prev,
        description: data.combinedDescription || prev.description,
        seoTitle: data.seoTitle || prev.seoTitle,
      }));
      notify('Bangla & English description + SEO title generated! Edit freely before saving.', 'success');
    } catch {
      notify('Could not reach AI description service.', 'error');
    } finally {
      setGeneratingAiDesc(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      notify('Viewer role cannot modify products.', 'error');
      return;
    }

    const cleanedGallery = form.galleryImages
      .map((s) => s.trim())
      .filter(Boolean);

    if (isEditorOnly) {
      if (!editingProduct) {
        notify('Editor role cannot add new products.', 'error');
        return;
      }
      updateProduct(editingProduct.id, {
        description: form.description.trim(),
        seoTitle: form.seoTitle.trim() || undefined,
        imageUrl: form.imageUrl.trim() || undefined,
        galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
        videoUrl: form.videoUrl.trim() || undefined,
      });
      setModalOpen(false);
      return;
    }

    const buyingPrice = hideFinancials
      ? editingProduct
        ? editingProduct.buyingPrice
        : 0
      : Number(form.buyingPrice);
    const sellingPrice = Number(form.sellingPrice);
    const rawDiscount = Number(form.discount || 0);
    const stock = Number(form.stock);

    if (!form.name.trim()) {
      notify('Product name is required.', 'error');
      return;
    }
    if (!form.brand.trim()) {
      notify('Brand is required.', 'error');
      return;
    }
    if (!hideFinancials && (!Number.isFinite(buyingPrice) || buyingPrice < 0)) {
      notify('Enter a valid buying price.', 'error');
      return;
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
      notify('Enter a valid selling price.', 'error');
      return;
    }
    if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
      notify('Enter a valid discount amount.', 'error');
      return;
    }
    if (!Number.isFinite(stock) || stock < 0) {
      notify('Enter a valid stock quantity.', 'error');
      return;
    }

    const roundedSell = Math.round(sellingPrice);
    const boundedDiscount = Math.min(roundedSell, Math.max(0, Math.round(rawDiscount)));

    const payload = {
      name: form.name.trim(),
      category: form.category,
      subCategory: form.subCategory.trim() || undefined,
      brand: form.brand.trim(),
      model: form.model.trim() || undefined,
      display: form.display.trim(),
      displayResolution: form.displayResolution.trim(),
      displaySize: form.displaySize.trim(),
      ram: form.ram.trim(),
      ssd: form.ssd.trim(),
      hdd: form.hdd.trim(),
      processor: form.processor.trim() || undefined,
      graphics: form.graphics.trim() || undefined,
      keyboardTouchpad: form.keyboardTouchpad.trim() || undefined,
      cameraAudio: form.cameraAudio.trim() || undefined,
      portsSlots: form.portsSlots.trim() || undefined,
      networkConnectivity: form.networkConnectivity.trim() || undefined,
      security: form.security.trim() || undefined,
      operatingSystem: form.operatingSystem.trim() || undefined,
      batteryPower: form.batteryPower.trim() || undefined,
      physicalSpecs: form.physicalSpecs.trim() || undefined,
      buyingPrice: Math.round(buyingPrice),
      sellingPrice: roundedSell,
      discount: boundedDiscount,
      stock: Math.max(0, Math.floor(stock)),
      condition: form.condition,
      isActive: form.isActive,
      warrantyPeriod: form.warrantyPeriod.trim() || 'No Warranty',
      description: form.description.trim(),
      seoTitle: form.seoTitle.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
      galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
      videoUrl: form.videoUrl.trim() || undefined,
    };

    if (editingProduct) {
      updateProduct(editingProduct.id, payload);
    } else {
      addProduct(payload);
    }
    setModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (confirmDelete) {
      deleteProduct(confirmDelete.id);
      setConfirmDelete(null);
    }
  };

  const formatSpecsSummary = (p: Product): string => {
    const parts = [
      p.displaySize,
      p.display,
      p.displayResolution,
      p.ram ? `RAM: ${p.ram}` : '',
      p.ssd ? `SSD: ${p.ssd}` : '',
      p.hdd && p.hdd.toLowerCase() !== 'none' ? `HDD: ${p.hdd}` : '',
    ].filter(Boolean);
    return parts.join(' · ');
  };

  return (
    <div className="space-y-5">
      {isEditorOnly && (
        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-xs text-cyan-900">
          <strong>Editor Mode:</strong> You can update product photos, gallery images, product video, descriptions, and SEO titles. Adding/deleting products and changing prices or stock is disabled.
        </div>
      )}
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product ID, name, brand, model..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="newest">Sort: Newest</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="stock_asc">Stock: Low to High</option>
              <option value="stock_desc">Stock: High to Low</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="price_asc">Price: Low to High</option>
            </select>

            {canMutateCatalog && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#081621] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All ({products.length})
          </button>
          {PRODUCT_CATEGORIES.map((cat) => {
            const count = products.filter((p) => p.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#081621] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">No matching products found</p>
          <p className="text-xs text-slate-500">
            Try clearing your search filter or add a new product to inventory.
          </p>
          {canMutateCatalog && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Add New Product
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Product &amp; Specs</th>
                    <th className="py-3 px-4">Category &amp; Brand</th>
                    {!hideFinancials && <th className="py-3 px-4 text-right">Buying</th>}
                    <th className="py-3 px-4 text-right">Selling</th>
                    {!hideFinancials && <th className="py-3 px-4 text-right">Profit / Unit</th>}
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4">Status &amp; Warranty</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((p) => {
                    const isOut = p.stock === 0;
                    const isLow = p.stock > 0 && p.stock <= settings.lowStockLimit;
                    const effectivePrice = getEffectiveProductPrice(p);
                    const hasDiscount = (p.discount ?? 0) > 0;
                    const unitProfit = effectivePrice - p.buyingPrice;
                    const isActive = p.isActive !== false;
                    const specs = formatSpecsSummary(p);
                    const hasPhoto = Boolean(p.imageUrl && !brokenImages[p.id]);

                    return (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-50 transition-colors ${
                          !isActive ? 'opacity-65 bg-slate-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4 max-w-sm">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-10 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                              {hasPhoto ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <HardwareIllustration
                                  category={p.category}
                                  brand={p.brand}
                                  className="w-10 h-8"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {p.productCode && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold font-mono-num text-[#3749BB] shrink-0">
                                    {p.productCode}
                                  </span>
                                )}
                                <p className="font-semibold text-slate-900 leading-snug">
                                  {p.name}
                                </p>
                              </div>
                              {specs && (
                                <p className="text-xs text-blue-700 mt-0.5 truncate">
                                  {specs}
                                </p>
                              )}
                              <p className="text-xs text-slate-400 font-mono-num mt-0.5 truncate">
                                {p.condition || 'Brand New'}
                                {p.model ? ` · ${p.model}` : ''}
                                {p.description ? ` · ${p.description}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">{p.brand}</p>
                          <p className="text-slate-500">{p.category}</p>
                        </td>
                        {!hideFinancials && (
                          <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                            {formatBDT(p.buyingPrice)}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right font-mono-num">
                          <p className="font-semibold text-slate-900">
                            {formatBDT(effectivePrice)}
                          </p>
                          {hasDiscount && (
                            <p className="text-[11px] text-slate-400 line-through">
                              {formatBDT(p.sellingPrice)}
                            </p>
                          )}
                        </td>
                        {!hideFinancials && (
                          <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-medium">
                            {formatBDT(unitProfit)}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right tabular-nums">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canMutateCatalog && (
                              <button
                                type="button"
                                disabled={p.stock <= 0}
                                onClick={() =>
                                  updateProduct(p.id, { stock: Math.max(0, p.stock - 1) })
                                }
                                className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-600 cursor-pointer"
                                aria-label={`Decrease stock for ${p.name}`}
                                title="Decrease stock by 1"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                            )}
                            <span
                              className={`min-w-[66px] text-center text-xs font-semibold ${
                                isOut
                                  ? 'text-red-600'
                                  : isLow
                                  ? 'text-amber-600'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {isOut
                                ? 'Out (0)'
                                : isLow
                                ? `${p.stock} (Low)`
                                : `${p.stock} pcs`}
                            </span>
                            {canMutateCatalog && (
                              <button
                                type="button"
                                onClick={() => updateProduct(p.id, { stock: p.stock + 1 })}
                                className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                                aria-label={`Increase stock for ${p.name}`}
                                title="Increase stock by 1"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 space-y-1">
                          {canMutateCatalog ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateProduct(p.id, { isActive: !isActive })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                              }`}
                              title={
                                isActive
                                  ? 'Visible on storefront — click to hide'
                                  : 'Hidden from storefront — click to publish'
                              }
                            >
                              {isActive ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                              <span>{isActive ? 'Active' : 'Hidden'}</span>
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              {isActive ? 'Active' : 'Hidden'}
                            </span>
                          )}
                          <p className="text-[11px] text-slate-500">{p.warrantyPeriod}</p>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!hideFinancials && (
                              <button
                                type="button"
                                onClick={() => setHistoryProduct(p)}
                                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                                aria-label={`Purchase history for ${p.name}`}
                                title="Purchase History"
                              >
                                <History className="w-4 h-4" />
                              </button>
                            )}
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                aria-label={`Edit ${p.name}`}
                                title={isEditorOnly ? 'Edit Photos & Description' : 'Edit Product'}
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canMutateCatalog && (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(p)}
                                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                aria-label={`Delete ${p.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filteredProducts.map((p) => {
              const isOut = p.stock === 0;
              const isLow = p.stock > 0 && p.stock <= settings.lowStockLimit;
              const effectivePrice = getEffectiveProductPrice(p);
              const hasDiscount = (p.discount ?? 0) > 0;
              const isActive = p.isActive !== false;
              const specs = formatSpecsSummary(p);
              const hasPhoto = Boolean(p.imageUrl && !brokenImages[p.id]);

              return (
                <div
                  key={p.id}
                  className={`bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 ${
                    !isActive ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-14 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                      {hasPhoto ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <HardwareIllustration
                          category={p.category}
                          brand={p.brand}
                          className="w-12 h-9"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.productCode && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold font-mono-num text-[#3749BB] shrink-0">
                            {p.productCode}
                          </span>
                        )}
                        <p className="text-sm font-bold text-slate-900 leading-snug">
                          {p.name}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {p.brand} · {p.category} · {p.condition || 'Brand New'}
                      </p>
                      {specs && (
                        <p className="text-xs text-blue-700 mt-0.5">{specs}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <span
                        className={`block text-xs font-semibold whitespace-nowrap tabular-nums ${
                          isOut
                            ? 'text-red-600'
                            : isLow
                            ? 'text-amber-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? 'Out (0)' : `${p.stock} pcs`}
                      </span>
                      {canMutateCatalog ? (
                        <button
                          type="button"
                          onClick={() => updateProduct(p.id, { isActive: !isActive })}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {isActive ? 'Active' : 'Hidden'}
                        </button>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {isActive ? 'Active' : 'Hidden'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                    <div className="space-y-0.5">
                      <p className="text-slate-500">
                        {!hideFinancials && (
                          <>
                            Buy: <span className="font-mono-num">{formatBDT(p.buyingPrice)}</span> ·{' '}
                          </>
                        )}
                        Sell:{' '}
                        <span className="font-mono-num font-bold text-slate-900">
                          {formatBDT(effectivePrice)}
                        </span>
                        {hasDiscount && (
                          <span className="ml-1 font-mono-num text-[11px] text-slate-400 line-through">
                            {formatBDT(p.sellingPrice)}
                          </span>
                        )}
                      </p>
                      <p className="text-slate-400">
                        {p.warrantyPeriod}
                        {p.model ? ` · ${p.model}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canMutateCatalog && (
                        <>
                          <button
                            type="button"
                            disabled={p.stock <= 0}
                            onClick={() =>
                              updateProduct(p.id, { stock: Math.max(0, p.stock - 1) })
                            }
                            className="px-2 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            aria-label={`Decrease stock for ${p.name}`}
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => updateProduct(p.id, { stock: p.stock + 1 })}
                            className="px-2 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            aria-label={`Increase stock for ${p.name}`}
                          >
                            +1
                          </button>
                        </>
                      )}
                      {!hideFinancials && (
                        <button
                          type="button"
                          onClick={() => setHistoryProduct(p)}
                          className="p-2 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
                          aria-label={`Purchase history for ${p.name}`}
                          title="Purchase History"
                        >
                          <History className="w-4 h-4" />
                        </button>
                      )}
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canMutateCatalog && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(p)}
                          className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-xl rounded-xl border border-slate-200 shadow-lg overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-base font-bold text-slate-900">
                  {isEditorOnly
                    ? 'Edit Product Photos & Description'
                    : editingProduct
                    ? 'Edit Product'
                    : 'Add Product'}
                </h3>
                <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-bold font-mono-num text-[#3749BB] shrink-0">
                  {editingProduct
                    ? editingProduct.productCode || nextGeneratedProductCode
                    : `Auto ID: ${nextGeneratedProductCode}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {isEditorOnly && editingProduct && (
                <div className="rounded-lg border border-cyan-200 bg-cyan-50/70 p-3 text-xs text-slate-700 space-y-1">
                  <p className="font-bold text-slate-900">{editingProduct.name}</p>
                  <p className="text-slate-600">
                    {editingProduct.brand} · {editingProduct.category} · Selling Price:{' '}
                    <span className="font-mono-num font-semibold">{formatBDT(editingProduct.sellingPrice)}</span> · Stock: {editingProduct.stock}
                  </p>
                  <p className="text-[11px] text-cyan-800">
                    Editor access: only Description, SEO Title, Product Photos, Sample Gallery, and Video can be saved.
                  </p>
                </div>
              )}
              {!isEditorOnly && (
                <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., ASUS VivoBook 15 Core i5 12th Gen"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setForm({
                        ...form,
                        category: cat,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {form.category === 'Accessories' ? 'Accessory Type *' : 'Featured Sub-Category'}
                  </label>
                  <select
                    value={form.subCategory}
                    onChange={(e) =>
                      setForm({ ...form, subCategory: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">
                      {form.category === 'Accessories' ? 'Select Accessory Type' : 'None (Standard Category)'}
                    </option>
                    {form.category === 'Accessories'
                      ? ACCESSORY_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))
                      : availableSubcategories.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    list="product-brand-options"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="e.g., ASUS, HP, Lenovo"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <datalist id="product-brand-options">
                    {availableBrands.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Condition
                  </label>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as ProductCondition })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {PRODUCT_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Store Visibility
                  </label>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, isActive: !form.isActive })}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      form.isActive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {form.isActive ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Active (Visible)</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hidden (Draft)</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Hardware Specs Below Brand (One by One) */}
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display
                  </label>
                  <input
                    type="text"
                    value={form.display}
                    onChange={(e) => setForm({ ...form, display: e.target.value })}
                    placeholder="e.g., IPS Anti-Glare LED / OLED"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Resolution
                  </label>
                  <input
                    type="text"
                    value={form.displayResolution}
                    onChange={(e) =>
                      setForm({ ...form, displayResolution: e.target.value })
                    }
                    placeholder="e.g., 1920 x 1080 (FHD)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Size
                  </label>
                  <input
                    type="text"
                    value={form.displaySize}
                    onChange={(e) => setForm({ ...form, displaySize: e.target.value })}
                    placeholder="e.g., 15.6 inch / 14.0 inch"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    RAM
                  </label>
                  <input
                    type="text"
                    value={form.ram}
                    onChange={(e) => setForm({ ...form, ram: e.target.value })}
                    placeholder="e.g., 8GB DDR4 / 16GB LPDDR5"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SSD
                  </label>
                  <input
                    type="text"
                    value={form.ssd}
                    onChange={(e) => setForm({ ...form, ssd: e.target.value })}
                    placeholder="e.g., 512GB NVMe M.2"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    HDD
                  </label>
                  <input
                    type="text"
                    value={form.hdd}
                    onChange={(e) => setForm({ ...form, hdd: e.target.value })}
                    placeholder="e.g., 1TB SATA / None"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Collapsible Extended Laptop Specifications (Processor, Graphics, Ports, Power, Physical...) */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowExtendedSpecs((v) => !v)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <span>
                      Extended Specs (Model, Processor, Graphics, Ports, Battery...)
                    </span>
                    {showExtendedSpecs ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>

                  {showExtendedSpecs && (
                    <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Model
                          </label>
                          <input
                            type="text"
                            value={form.model}
                            onChange={(e) =>
                              setForm({ ...form, model: e.target.value })
                            }
                            placeholder="e.g., IdeaPad Slim 3 15AMN8"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Processor
                          </label>
                          <input
                            type="text"
                            value={form.processor}
                            onChange={(e) =>
                              setForm({ ...form, processor: e.target.value })
                            }
                            placeholder="e.g., AMD Ryzen 5 7520U (up to 4.3 GHz)"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Graphics
                          </label>
                          <input
                            type="text"
                            value={form.graphics}
                            onChange={(e) =>
                              setForm({ ...form, graphics: e.target.value })
                            }
                            placeholder="e.g., Intel Iris Xe / RTX 4050 6GB"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Operating System
                          </label>
                          <input
                            type="text"
                            value={form.operatingSystem}
                            onChange={(e) =>
                              setForm({ ...form, operatingSystem: e.target.value })
                            }
                            placeholder="e.g., Windows 11 Home / FreeDOS"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Keyboard &amp; Touchpad
                        </label>
                        <input
                          type="text"
                          value={form.keyboardTouchpad}
                          onChange={(e) =>
                            setForm({ ...form, keyboardTouchpad: e.target.value })
                          }
                          placeholder="e.g., Backlit Keyboard, Precision Touchpad"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Camera &amp; Audio
                        </label>
                        <input
                          type="text"
                          value={form.cameraAudio}
                          onChange={(e) =>
                            setForm({ ...form, cameraAudio: e.target.value })
                          }
                          placeholder="e.g., FHD 1080p Privacy Shutter, Dolby Audio"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Ports &amp; Slots
                        </label>
                        <input
                          type="text"
                          value={form.portsSlots}
                          onChange={(e) =>
                            setForm({ ...form, portsSlots: e.target.value })
                          }
                          placeholder="e.g., 2x USB 3.2, 1x USB-C, 1x HDMI, SD Card"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Network &amp; Connectivity
                          </label>
                          <input
                            type="text"
                            value={form.networkConnectivity}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                networkConnectivity: e.target.value,
                              })
                            }
                            placeholder="e.g., Wi-Fi 6, Bluetooth 5.2"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Security
                          </label>
                          <input
                            type="text"
                            value={form.security}
                            onChange={(e) =>
                              setForm({ ...form, security: e.target.value })
                            }
                            placeholder="e.g., Fingerprint Sensor, TPM 2.0"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Battery &amp; Power Adapter
                          </label>
                          <input
                            type="text"
                            value={form.batteryPower}
                            onChange={(e) =>
                              setForm({ ...form, batteryPower: e.target.value })
                            }
                            placeholder="e.g., 47Wh Battery, 65W Adapter"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Color, Dimensions &amp; Weight
                          </label>
                          <input
                            type="text"
                            value={form.physicalSpecs}
                            onChange={(e) =>
                              setForm({ ...form, physicalSpecs: e.target.value })
                            }
                            placeholder="e.g., Arctic Grey · 1.62 kg"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className={`grid gap-3 ${hideFinancials ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
                {!hideFinancials && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Buying Price (৳) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.buyingPrice}
                      onChange={(e) => setForm({ ...form, buyingPrice: e.target.value })}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price (৳) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.discount}
                    onChange={(e) => setForm({ ...form, discount: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {Number(form.discount) > 0 && Number(form.sellingPrice) > 0 && (
                    <p className="text-[11px] text-emerald-700 font-mono-num mt-0.5">
                      Final:{' '}
                      {formatBDT(
                        Math.max(
                          0,
                          Number(form.sellingPrice) - Number(form.discount)
                        )
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Warranty Period
                  </label>
                  <input
                    type="text"
                    value={form.warrantyPeriod}
                    onChange={(e) =>
                      setForm({ ...form, warrantyPeriod: e.target.value })
                    }
                    placeholder="e.g., 2 Years Official Warranty"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product ID (Auto Sequential)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      editingProduct
                        ? editingProduct.productCode || nextGeneratedProductCode
                        : nextGeneratedProductCode
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num font-bold text-[#3749BB] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>
              </div>
              </>
              )}

              {/* Description & AI Description Generator + Editable SEO Title */}
              <div className="space-y-3">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Description (English &amp; Bangla)
                    </label>
                    <button
                      type="button"
                      disabled={generatingAiDesc}
                      onClick={() => void handleGenerateAiDescription()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081621] hover:bg-[#3749BB] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                    >
                      {generatingAiDesc ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EF4A23]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#EF4A23]" />
                      )}
                      <span>
                        {generatingAiDesc ? 'Writing Bangla & EN...' : 'AI Description'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Processor, graphics, color, ports, full product description (or click AI Description above)..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SEO Title <span className="font-normal text-slate-400">(Page title &amp; Google preview — editable)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={form.seoTitle}
                    onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                    placeholder="e.g., ASUS VivoBook 15 Core i5 12th Gen Laptop | Best Laptop BD"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Product Image Upload / URL */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Product Image
                  </label>
                  <button
                    type="button"
                    disabled={uploadingImages}
                    onClick={() => multiImageInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 text-white text-[11px] font-semibold rounded-md transition-colors cursor-pointer"
                  >
                    {uploadingImages ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Upload Multiple Images</span>
                  </button>
                  <input
                    ref={multiImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleMultipleImagesSelect}
                    className="hidden"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <button
                    type="button"
                    disabled={uploadingImages}
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 border border-slate-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {uploadingImages ? (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    ) : (
                      <ImagePlus className="w-4 h-4 text-blue-600" />
                    )}
                    <span>Upload Main Photo</span>
                  </button>

                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileSelect}
                    className="hidden"
                  />

                  <input
                    type="url"
                    value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="Or paste image URL (https://...)"
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {form.imageUrl && (
                  <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={form.imageUrl}
                      alt="Product preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 object-cover rounded border border-slate-200 bg-white"
                    />
                    <span className="text-xs text-slate-600 flex-1 truncate">
                      {form.imageUrl.startsWith('data:')
                        ? 'Main photo ready (saved offline)'
                        : form.imageUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: '' })}
                      className="text-xs font-semibold text-red-600 hover:underline px-2 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                {/* 3 Bottom Sample / Gallery Photo Slots */}
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Bottom Sample Photos (3 Slots)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      প্রোডাক্টের মূল ছবির নিচে এই ছবিগুলো দেখাবে এবং কাস্টমার ক্লিক করলে স্লাইড আকারে বড় করে দেখতে পারবেন।
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[0, 1, 2].map((slotIdx) => {
                      const slotVal = form.galleryImages[slotIdx] ?? '';
                      return (
                        <div
                          key={slotIdx}
                          className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2"
                        >
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                            <span>Sample Photo {slotIdx + 1}</span>
                            {slotVal && (
                              <button
                                type="button"
                                onClick={() => handleGallerySlotUrl(slotIdx, '')}
                                className="text-red-600 hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="aspect-[4/3] rounded border border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center">
                            {slotVal ? (
                              <img
                                src={slotVal}
                                alt={`Sample ${slotIdx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain p-1"
                              />
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                Empty Slot #{slotIdx + 1}
                              </span>
                            )}
                          </div>
                          <label className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                            <span>Upload Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                void handleGallerySlotFile(slotIdx, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <input
                            type="url"
                            value={slotVal.startsWith('data:') ? '' : slotVal}
                            onChange={(e) =>
                              handleGallerySlotUrl(slotIdx, e.target.value)
                            }
                            placeholder="or image URL..."
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Product Video (YouTube URL or Uploaded Clip) */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-700">
                        Product Video (Optional)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Paste a YouTube link or upload a short MP4/WebM clip (max 15 MB).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={uploadingVideo}
                      onClick={() => videoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 border border-slate-200 text-[11px] font-semibold rounded-md transition-colors cursor-pointer"
                    >
                      {uploadingVideo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      ) : (
                        <Video className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      <span>{uploadingVideo ? 'Uploading Video...' : 'Upload Short Video'}</span>
                    </button>
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleVideoFileSelect}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={form.videoUrl}
                    onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                    placeholder="https://www.youtube.com/watch?v=... or uploaded clip URL"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {(() => {
                    const parsedVideo = parseProductVideoSource(form.videoUrl);
                    if (!parsedVideo) return null;
                    return (
                      <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        {parsedVideo.kind === 'youtube' ? (
                          <img
                            src={parsedVideo.thumbnailUrl}
                            alt="YouTube video preview"
                            referrerPolicy="no-referrer"
                            className="w-20 h-12 object-cover rounded border border-slate-200 bg-black shrink-0"
                          />
                        ) : (
                          <video
                            src={parsedVideo.src}
                            muted
                            preload="metadata"
                            className="w-20 h-12 object-cover rounded border border-slate-200 bg-black shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-700">
                            {parsedVideo.kind === 'youtube'
                              ? 'YouTube Video Ready'
                              : 'Uploaded Product Clip Ready'}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {form.videoUrl}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, videoUrl: '' })}
                          className="text-xs font-semibold text-red-600 hover:underline px-2 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Purchase History inside Edit Modal */}
              {!hideFinancials && editingProduct && (() => {
                const editHistory = getProductPurchaseHistory(editingProduct.id, purchases);
                return (
                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <History className="w-3.5 h-3.5 text-blue-600" />
                        Purchase History ({editHistory.length})
                      </span>
                      <span className="text-[11px] text-slate-400">Date · Supplier · Price</span>
                    </div>
                    {editHistory.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No supplier purchases recorded for this product yet.
                      </p>
                    ) : (
                      <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                        {editHistory.map((h, i) => (
                          <div
                            key={`${h.purchaseId}_${i}`}
                            className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/50"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800 truncate">
                                {h.supplierName}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatDateShort(h.date)} · Qty: +{h.quantity}
                              </p>
                            </div>
                            <div className="text-right font-mono-num shrink-0">
                              <p className="font-bold text-blue-700">{formatBDT(h.unitCost)}</p>
                              <p className="text-[11px] text-slate-500">
                                Total: {formatBDT(h.lineTotal)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Purchase History Modal (Finance-Permitted Only) */}
      {!hideFinancials && historyProduct && (() => {
        const productHistory = getProductPurchaseHistory(historyProduct.id, purchases);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={() => setHistoryProduct(null)}
          >
            <div
              className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-lg overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Purchase History
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{historyProduct.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryProduct(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 max-h-[68vh] overflow-y-auto">
                {productHistory.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-6">
                    No purchase history recorded for this product yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Supplier</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Price / Unit</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {productHistory.map((h, i) => (
                          <tr key={`${h.purchaseId}_${i}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {formatDateShort(h.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {h.supplierName}
                              {h.notes && (
                                <p className="text-[11px] font-normal text-slate-400">
                                  {h.notes}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num">
                              +{h.quantity}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-bold text-blue-700">
                              {formatBDT(h.unitCost)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900">
                              {formatBDT(h.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">Delete Product?</h3>
              <p className="text-sm text-slate-600 mt-1">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-slate-900">{confirmDelete.name}</span>?
                Past sales invoices will still remain intact.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
