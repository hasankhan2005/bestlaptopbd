import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  FolderTree,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  BrandItem,
  FeaturedIconKey,
  HomeFeaturedCategoryItem,
  PRODUCT_CATEGORIES,
  ProductCategory,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { createDefaultFeaturedCategories } from '../data/seedData';
import { formatDateShort } from '../utils/format';

const ICON_OPTIONS: { value: FeaturedIconKey; label: string }[] = [
  { value: 'laptop', label: 'Laptop' },
  { value: 'desktop', label: 'Desktop / PC' },
  { value: 'laptop-acc', label: 'Laptop Accessories' },
  { value: 'comp-acc', label: 'Computer Accessories' },
  { value: 'networking', label: 'Networking / Router' },
  { value: 'storage', label: 'SSD & Storage' },
  { value: 'tablet', label: 'Tablet PC' },
  { value: 'mobile', label: 'Mobile Phone' },
  { value: 'mobile-acc', label: 'Mobile Accessories' },
  { value: 'smart-watch', label: 'Smart Watch' },
  { value: 'earbuds', label: 'Earbuds / Audio' },
  { value: 'tv', label: 'TV / Display' },
  { value: 'wifi-camera', label: 'WiFi Camera' },
  { value: 'power', label: 'Power Station / UPS' },
  { value: 'drone', label: 'Drone' },
  { value: 'gimbal', label: 'Gimbal' },
  { value: 'ac', label: 'AC' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'air-fryer', label: 'Air Fryer' },
  { value: 'bp-monitor', label: 'BP Monitor' },
  { value: 'trimmer', label: 'Trimmer' },
  { value: 'torch', label: 'Torch Light' },
  { value: 'other', label: 'Other' },
];

export function CategoriesBrandsView() {
  const { state, addBrand, updateBrand, deleteBrand, updateHomePage, notify } = useStore();
  const { products, brands = [], homePage } = state;

  const [sectionTab, setSectionTab] = useState<'brands' | 'categories'>('brands');
  const [brandSearch, setBrandSearch] = useState('');
  const [catSearch, setCatSearch] = useState('');

  // Brand Add / Edit form
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandOrigin, setNewBrandOrigin] = useState('');
  const [editingBrand, setEditingBrand] = useState<BrandItem | null>(null);
  const [editBrandName, setEditBrandName] = useState('');
  const [editBrandOrigin, setEditBrandOrigin] = useState('');
  const [confirmDeleteBrandId, setConfirmDeleteBrandId] = useState<string | null>(null);

  // Featured Category Add / Edit
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatCore, setNewCatCore] = useState<'' | ProductCategory>('');
  const [newCatIcon, setNewCatIcon] = useState<FeaturedIconKey>('other');
  const [newCatBadge, setNewCatBadge] = useState('');
  const [newCatKeywords, setNewCatKeywords] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const featuredCategories = useMemo(
    () =>
      homePage?.featuredCategories && homePage.featuredCategories.length > 0
        ? homePage.featuredCategories
        : createDefaultFeaturedCategories(),
    [homePage?.featuredCategories]
  );

  // Count products per brand (case-insensitive)
  const productCountByBrand = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      const key = p.brand.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [products]);

  // Core categories product stats
  const coreCategoryStats = useMemo(() => {
    return PRODUCT_CATEGORIES.map((cat) => {
      const matched = products.filter((p) => p.category === cat);
      const totalStock = matched.reduce((s, p) => s + p.stock, 0);
      const activeCount = matched.filter((p) => p.isActive !== false).length;
      return {
        category: cat,
        productCount: matched.length,
        activeCount,
        totalStock,
      };
    });
  }, [products]);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    return brands.filter(
      (b) =>
        !q ||
        b.name.toLowerCase().includes(q) ||
        (b.origin ?? '').toLowerCase().includes(q)
    );
  }, [brands, brandSearch]);

  const filteredFeaturedCats = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return featuredCategories.filter(
      (c) =>
        !q ||
        c.label.toLowerCase().includes(q) ||
        (c.coreCategory ?? '').toLowerCase().includes(q)
    );
  }, [featuredCategories, catSearch]);

  // Brands missing from Brand table that exist in products
  const uncatalogedProductBrands = useMemo(() => {
    const existing = new Set(brands.map((b) => b.name.trim().toLowerCase()));
    const missing = new Set<string>();
    for (const p of products) {
      const clean = p.brand.trim();
      if (clean && !existing.has(clean.toLowerCase())) {
        missing.add(clean);
      }
    }
    return Array.from(missing);
  }, [brands, products]);

  const handleCreateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newBrandName.trim();
    if (!clean) return;
    if (brands.some((b) => b.name.trim().toLowerCase() === clean.toLowerCase())) {
      notify(`Brand "${clean}" already exists.`, 'error');
      return;
    }
    addBrand({
      name: clean,
      origin: newBrandOrigin.trim() || undefined,
      active: true,
    });
    setNewBrandName('');
    setNewBrandOrigin('');
  };

  const handleSaveBrandEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBrand || !editBrandName.trim()) return;
    updateBrand(editingBrand.id, {
      name: editBrandName.trim(),
      origin: editBrandOrigin.trim() || undefined,
    });
    setEditingBrand(null);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newCatLabel.trim();
    if (!cleanLabel) return;
    const kwList = newCatKeywords
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (editingCatId) {
      const updated = featuredCategories.map((c) =>
        c.id === editingCatId
          ? {
              ...c,
              label: cleanLabel,
              iconKey: newCatIcon,
              badge: newCatBadge.trim() || undefined,
              coreCategory: newCatCore || undefined,
              keywords: kwList.length > 0 ? kwList : c.keywords,
            }
          : c
      );
      updateHomePage({ featuredCategories: updated });
      setEditingCatId(null);
    } else {
      if (
        featuredCategories.some(
          (c) => c.label.trim().toLowerCase() === cleanLabel.toLowerCase()
        )
      ) {
        notify(`Category "${cleanLabel}" already exists.`, 'error');
        return;
      }
      const newTile: HomeFeaturedCategoryItem = {
        id: cleanLabel,
        label: cleanLabel,
        iconKey: newCatIcon,
        badge: newCatBadge.trim() || undefined,
        coreCategory: newCatCore || undefined,
        keywords: kwList.length > 0 ? kwList : [cleanLabel.toLowerCase()],
        visible: true,
      };
      updateHomePage({ featuredCategories: [newTile, ...featuredCategories] });
    }

    setNewCatLabel('');
    setNewCatCore('');
    setNewCatIcon('other');
    setNewCatBadge('');
    setNewCatKeywords('');
  };

  const startEditCategory = (cat: HomeFeaturedCategoryItem) => {
    setEditingCatId(cat.id);
    setNewCatLabel(cat.label);
    setNewCatCore(cat.coreCategory ?? '');
    setNewCatIcon(cat.iconKey);
    setNewCatBadge(cat.badge ?? '');
    setNewCatKeywords((cat.keywords ?? []).join(', '));
  };

  const toggleCategoryVisibility = (catId: string) => {
    const updated = featuredCategories.map((c) =>
      c.id === catId ? { ...c, visible: c.visible === false ? true : false } : c
    );
    updateHomePage({ featuredCategories: updated });
  };

  const removeCategory = (catId: string) => {
    const updated = featuredCategories.filter((c) => c.id !== catId);
    updateHomePage({ featuredCategories: updated });
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Categories &amp; Brands
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage store brands and storefront featured categories synced with your catalog.
          </p>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSectionTab('brands')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              sectionTab === 'brands'
                ? 'bg-[#081621] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Brands ({brands.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('categories')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              sectionTab === 'categories'
                ? 'bg-[#081621] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span>Categories ({featuredCategories.length})</span>
          </button>
        </div>
      </div>

      {sectionTab === 'brands' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Add Brand Form */}
          <form
            onSubmit={handleCreateBrand}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Add New Brand
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Brand Name *
              </label>
              <input
                type="text"
                required
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                placeholder="e.g. Gigabyte, Corsair, Razer"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Origin / Country (Optional)
              </label>
              <input
                type="text"
                value={newBrandOrigin}
                onChange={(e) => setNewBrandOrigin(e.target.value)}
                placeholder="e.g. Taiwan, USA, Global"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Brand</span>
            </button>

            {uncatalogedProductBrands.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-semibold text-slate-600">
                  Found in products (click to register):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {uncatalogedProductBrands.map((bName) => (
                    <button
                      key={bName}
                      type="button"
                      onClick={() => addBrand({ name: bName, active: true })}
                      className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-[#3749BB] text-xs font-semibold border border-blue-200 cursor-pointer"
                    >
                      + {bName}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Right: Brands Table */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Registered Brands ({filteredBrands.length})
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  placeholder="Search brands..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>

            {filteredBrands.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No brands match your search.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredBrands.map((brand) => {
                  const count = productCountByBrand.get(brand.name.trim().toLowerCase()) ?? 0;
                  return (
                    <div
                      key={brand.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {brand.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              brand.active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {brand.active ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {brand.origin ? `${brand.origin} · ` : ''}
                          <span className="font-mono-num font-semibold text-slate-700">
                            {count}
                          </span>{' '}
                          {count === 1 ? 'product' : 'products'} · Added{' '}
                          {formatDateShort(brand.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateBrand(brand.id, { active: !brand.active })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title={brand.active ? 'Hide brand' : 'Activate brand'}
                        >
                          {brand.active ? (
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>{brand.active ? 'Hide' : 'Show'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBrand(brand);
                            setEditBrandName(brand.name);
                            setEditBrandOrigin(brand.origin ?? '');
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 cursor-pointer"
                          aria-label={`Edit ${brand.name}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteBrandId === brand.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteBrand(brand.id);
                                setConfirmDeleteBrandId(null);
                              }}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBrandId(null)}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBrandId(brand.id)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 cursor-pointer"
                            aria-label={`Delete ${brand.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Core Categories Overview */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Core Catalog Categories
                </h3>
                <p className="text-xs text-slate-500">
                  Fixed catalog classifications used by inventory, POS, and search filters.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {coreCategoryStats.map((stat) => (
                <div
                  key={stat.category}
                  className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-1"
                >
                  <p className="text-xs font-bold text-slate-900">{stat.category}</p>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      <strong className="font-mono-num text-slate-900">
                        {stat.productCount}
                      </strong>{' '}
                      products ({stat.activeCount} active)
                    </span>
                    <span className="font-mono-num font-semibold text-blue-700">
                      {stat.totalStock} pcs
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Featured Categories Manager */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveCategory}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {editingCatId ? 'Edit Featured Category' : 'Add Featured Category'}
                </h3>
                {editingCatId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(null);
                      setNewCatLabel('');
                      setNewCatCore('');
                      setNewCatIcon('other');
                      setNewCatBadge('');
                      setNewCatKeywords('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category Label *
                </label>
                <input
                  type="text"
                  required
                  value={newCatLabel}
                  onChange={(e) => setNewCatLabel(e.target.value)}
                  placeholder="e.g. Gaming Laptop, Smart Watch"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Icon Style
                  </label>
                  <select
                    value={newCatIcon}
                    onChange={(e) => setNewCatIcon(e.target.value as FeaturedIconKey)}
                    className="w-full px-2.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Core Category Map
                  </label>
                  <select
                    value={newCatCore}
                    onChange={(e) =>
                      setNewCatCore(e.target.value as '' | ProductCategory)
                    }
                    className="w-full px-2.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    <option value="">Sub-Category Tag</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Badge (Optional)
                </label>
                <input
                  type="text"
                  value={newCatBadge}
                  onChange={(e) => setNewCatBadge(e.target.value)}
                  placeholder="e.g. HOT DEAL, NEW"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Search Keywords (Comma separated)
                </label>
                <input
                  type="text"
                  value={newCatKeywords}
                  onChange={(e) => setNewCatKeywords(e.target.value)}
                  placeholder="e.g. gaming, rtx, rog"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {editingCatId ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Category</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Add Featured Category</span>
                  </>
                )}
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Storefront Featured Categories ({filteredFeaturedCats.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={catSearch}
                    onChange={(e) => setCatSearch(e.target.value)}
                    placeholder="Search featured categories..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredFeaturedCats.map((cat) => {
                  const isVisible = cat.visible !== false;
                  return (
                    <div
                      key={cat.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {cat.label}
                          </span>
                          {cat.badge && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EF4A23]/10 text-[#EF4A23] text-[10px] font-bold">
                              {cat.badge}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              isVisible
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {isVisible ? 'Visible' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Icon: {cat.iconKey}
                          {cat.coreCategory ? ` · Maps to ${cat.coreCategory}` : ''}
                          {cat.keywords && cat.keywords.length > 0
                            ? ` · Keywords: ${cat.keywords.join(', ')}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleCategoryVisibility(cat.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          {isVisible ? (
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>{isVisible ? 'Hide' : 'Show'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 cursor-pointer"
                          aria-label={`Edit ${cat.label}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCategory(cat.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 cursor-pointer"
                          aria-label={`Remove ${cat.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Brand Modal */}
      {editingBrand && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEditingBrand(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <h4 className="text-sm font-bold">Edit Brand</h4>
              <button
                type="button"
                onClick={() => setEditingBrand(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBrandEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={editBrandName}
                  onChange={(e) => setEditBrandName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Origin (Optional)
                </label>
                <input
                  type="text"
                  value={editBrandOrigin}
                  onChange={(e) => setEditBrandOrigin(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingBrand(null)}
                  className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-[#3749BB] hover:bg-[#2a3998] text-white rounded-lg cursor-pointer"
                >
                  Save Brand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
