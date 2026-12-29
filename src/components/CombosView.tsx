import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit2,
  Gift,
  Laptop,
  Minus,
  Mouse,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ComboOffer, ComboOfferItem, Product } from '../types/store';
import { formatBDT, getEffectiveProductPrice } from '../utils/format';
import { HardwareIllustration } from './HardwareIllustration';
import { OptimizedImage } from './OptimizedImage';

interface ComboFormState {
  title: string;
  laptopProductId: string;
  accessoryItems: ComboOfferItem[];
  comboPrice: string;
  badge: string;
  description: string;
  active: boolean;
}

const ACCESSORY_CATEGORIES = new Set([
  'Accessories',
  'Laptop Accessories',
  'Computer Accessories',
  'Storage',
]);

export function CombosView() {
  const { state, addCombo, updateCombo, deleteCombo, notify } = useStore();
  const { products, combos = [] } = state;

  const laptopProducts = useMemo(
    () =>
      products
        .filter((p) => p.category === 'Laptops')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  const accessoryProducts = useMemo(
    () =>
      products
        .filter((p) => ACCESSORY_CATEGORIES.has(p.category))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState<ComboOffer | null>(null);
  const [accessorySearch, setAccessorySearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ComboOffer | null>(null);

  const [form, setForm] = useState<ComboFormState>(() => ({
    title: '',
    laptopProductId: laptopProducts[0]?.id ?? '',
    accessoryItems: [],
    comboPrice: '',
    badge: '',
    description: '',
    active: true,
  }));

  const selectedLaptop = useMemo(
    () => products.find((p) => p.id === form.laptopProductId),
    [products, form.laptopProductId]
  );

  const filteredAccessoriesPicker = useMemo(() => {
    const q = accessorySearch.trim().toLowerCase();
    if (!q) return accessoryProducts;
    return accessoryProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.subCategory ?? '').toLowerCase().includes(q)
    );
  }, [accessoryProducts, accessorySearch]);

  const regularTotalCalc = useMemo(() => {
    const laptopPrice = selectedLaptop ? getEffectiveProductPrice(selectedLaptop) : 0;
    const accTotal = form.accessoryItems.reduce((sum, item) => {
      const prod = products.find((p) => p.id === item.productId);
      return sum + (prod ? getEffectiveProductPrice(prod) * item.quantity : 0);
    }, 0);
    return laptopPrice + accTotal;
  }, [selectedLaptop, form.accessoryItems, products]);

  const parsedComboPrice = Math.max(0, Math.round(Number(form.comboPrice) || 0));
  const savingsAmount = Math.max(0, regularTotalCalc - parsedComboPrice);
  const savingsPct =
    regularTotalCalc > 0 && savingsAmount > 0
      ? Math.round((savingsAmount / regularTotalCalc) * 100)
      : 0;

  const openCreateModal = () => {
    const defaultLaptop = laptopProducts[0];
    const defaultAcc = accessoryProducts.slice(0, 2).map((p) => ({ productId: p.id, quantity: 1 }));
    const estTotal =
      (defaultLaptop ? getEffectiveProductPrice(defaultLaptop) : 0) +
      defaultAcc.reduce((sum, item) => {
        const p = accessoryProducts.find((ap) => ap.id === item.productId);
        return sum + (p ? getEffectiveProductPrice(p) : 0);
      }, 0);
    const suggestedComboPrice = estTotal > 1000 ? Math.round((estTotal - 600) / 100) * 100 : estTotal;

    setEditingCombo(null);
    setAccessorySearch('');
    setForm({
      title: defaultLaptop ? `${defaultLaptop.brand} ${defaultLaptop.model || ''} Starter Combo`.replace(/\s+/g, ' ').trim() : '',
      laptopProductId: defaultLaptop?.id ?? '',
      accessoryItems: defaultAcc,
      comboPrice: suggestedComboPrice > 0 ? String(suggestedComboPrice) : '',
      badge: 'Bundle Offer',
      description: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (combo: ComboOffer) => {
    setEditingCombo(combo);
    setAccessorySearch('');
    setForm({
      title: combo.title,
      laptopProductId: combo.laptopProductId,
      accessoryItems: combo.accessoryItems.map((it) => ({ ...it })),
      comboPrice: String(combo.comboPrice),
      badge: combo.badge ?? '',
      description: combo.description ?? '',
      active: combo.active,
    });
    setModalOpen(true);
  };

  const toggleAccessory = (product: Product) => {
    setForm((prev) => {
      const exists = prev.accessoryItems.some((it) => it.productId === product.id);
      if (exists) {
        return {
          ...prev,
          accessoryItems: prev.accessoryItems.filter((it) => it.productId !== product.id),
        };
      }
      if (prev.accessoryItems.length >= 10) {
        notify('Maximum 10 accessories allowed per combo.', 'error');
        return prev;
      }
      return {
        ...prev,
        accessoryItems: [...prev.accessoryItems, { productId: product.id, quantity: 1 }],
      };
    });
  };

  const updateAccessoryQty = (productId: string, delta: number) => {
    setForm((prev) => ({
      ...prev,
      accessoryItems: prev.accessoryItems.map((it) =>
        it.productId === productId
          ? { ...it, quantity: Math.max(1, Math.min(10, it.quantity + delta)) }
          : it
      ),
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      notify('Combo offer title is required.', 'error');
      return;
    }
    if (!form.laptopProductId) {
      notify('Please select a laptop for the combo.', 'error');
      return;
    }
    if (form.accessoryItems.length === 0) {
      notify('Select at least one accessory for the combo.', 'error');
      return;
    }
    const price = Math.round(Number(form.comboPrice) || 0);
    if (price <= 0) {
      notify('Please enter a valid combo price in ৳.', 'error');
      return;
    }

    if (editingCombo) {
      updateCombo(editingCombo.id, {
        title: form.title.trim(),
        laptopProductId: form.laptopProductId,
        accessoryItems: form.accessoryItems,
        comboPrice: price,
        badge: form.badge.trim() || undefined,
        description: form.description.trim() || undefined,
        active: form.active,
      });
    } else {
      addCombo({
        title: form.title.trim(),
        laptopProductId: form.laptopProductId,
        accessoryItems: form.accessoryItems,
        comboPrice: price,
        badge: form.badge.trim() || undefined,
        description: form.description.trim() || undefined,
        active: form.active,
      });
    }
    setModalOpen(false);
  };

  const enrichedCombos = useMemo(() => {
    return combos.map((combo) => {
      const laptop = products.find((p) => p.id === combo.laptopProductId);
      const accessories = combo.accessoryItems
        .map((it) => ({
          qty: it.quantity,
          product: products.find((p) => p.id === it.productId),
          productId: it.productId,
        }));
      const regularTotal =
        (laptop ? getEffectiveProductPrice(laptop) : 0) +
        accessories.reduce(
          (sum, a) => sum + (a.product ? getEffectiveProductPrice(a.product) * a.qty : 0),
          0
        );
      const savings = Math.max(0, regularTotal - combo.comboPrice);
      const outOfStockItems = [
        ...(laptop && laptop.stock <= 0 ? [laptop.name] : []),
        ...accessories
          .filter((a) => !a.product || a.product.stock < a.qty)
          .map((a) => a.product?.name ?? 'Missing Accessory'),
      ];
      const missingProduct = !laptop || accessories.some((a) => !a.product);
      return {
        combo,
        laptop,
        accessories,
        regularTotal,
        savings,
        outOfStockItems,
        missingProduct,
      };
    });
  }, [combos, products]);

  const filteredCombos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedCombos.filter(({ combo, laptop, accessories }) => {
      if (statusFilter === 'active' && !combo.active) return false;
      if (statusFilter === 'inactive' && combo.active) return false;
      if (!q) return true;
      const accNames = accessories.map((a) => a.product?.name ?? '').join(' ');
      return (
        combo.title.toLowerCase().includes(q) ||
        (combo.badge ?? '').toLowerCase().includes(q) ||
        (laptop?.name ?? '').toLowerCase().includes(q) ||
        accNames.toLowerCase().includes(q)
      );
    });
  }, [enrichedCombos, search, statusFilter]);

  const activeCount = combos.filter((c) => c.active).length;
  const stockAlertCount = enrichedCombos.filter(
    (e) => e.outOfStockItems.length > 0 || e.missingProduct
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Gift className="w-6 h-6 text-[#EF4A23]" />
            <span>Combo Offers</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Bundle laptops with accessories at a discounted combo price. Adding a combo to cart automatically deducts stock of every item in it.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#EF4A23] hover:bg-[#d83e18] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create Combo Offer</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Total Combos</p>
          <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {combos.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Active on Store</p>
          <p className="text-2xl font-bold text-emerald-600 font-mono-num mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Available Laptops</p>
          <p className="text-2xl font-bold text-[#3749BB] font-mono-num mt-1">
            {laptopProducts.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Stock Alerts</p>
          <p
            className={`text-2xl font-bold font-mono-num mt-1 ${
              stockAlertCount > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {stockAlertCount}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search combos by title, laptop, or accessory..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(['all', 'active', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#081621] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Combo Cards */}
      {filteredCombos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Gift className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            {combos.length === 0 ? 'No combo offers yet' : 'No combos match your search'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create a bundle by pairing a laptop with accessories like bags, wireless mice, SSDs, or chargers at one discounted price.
          </p>
          {combos.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg hover:bg-[#2a3998] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Combo
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCombos.map(
            ({ combo, laptop, accessories, regularTotal, savings, outOfStockItems, missingProduct }) => (
              <div
                key={combo.id}
                className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-all ${
                  combo.active ? 'border-slate-200' : 'border-slate-200 opacity-75 bg-slate-50/40'
                }`}
              >
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Top Bar */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {combo.badge && (
                          <span className="px-2 py-0.5 bg-[#EF4A23]/10 text-[#EF4A23] text-[10px] font-bold uppercase tracking-wider rounded">
                            {combo.badge}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                            combo.active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {combo.active ? 'Active' : 'Paused'}
                        </span>
                        {(outOfStockItems.length > 0 || missingProduct) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold rounded">
                            <AlertTriangle className="w-3 h-3" />
                            Stock Issue
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 leading-snug">
                        {combo.title}
                      </h3>
                      {combo.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{combo.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCombo(combo.id, { active: !combo.active })}
                        title={combo.active ? 'Pause Combo' : 'Activate Combo'}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        {combo.active ? (
                          <ToggleRight className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(combo)}
                        title="Edit Combo"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#3749BB] hover:bg-blue-50 cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(combo)}
                        title="Delete Combo"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Included Items */}
                  <div className="space-y-2 bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                    {/* Main Laptop */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                          {laptop?.imageUrl ? (
                            <OptimizedImage
                              src={laptop.imageUrl}
                              alt={laptop.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Laptop className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {laptop ? laptop.name : 'Laptop removed'}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {laptop
                              ? `${formatBDT(getEffectiveProductPrice(laptop))} · Stock: ${laptop.stock}`
                              : 'Unavailable'}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 bg-[#3749BB]/10 text-[#3749BB] text-[10px] font-bold rounded shrink-0">
                        Laptop ×1
                      </span>
                    </div>

                    {/* Accessories */}
                    <div className="border-t border-slate-200/80 pt-2 space-y-1.5">
                      {accessories.map((acc, idx) => (
                        <div
                          key={`${acc.productId}-${idx}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Mouse className="w-3.5 h-3.5 text-[#EF4A23] shrink-0" />
                            <span className="text-slate-700 font-medium truncate">
                              {acc.product ? acc.product.name : 'Accessory removed'}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                              ×{acc.qty}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-mono-num shrink-0 ${
                              !acc.product || acc.product.stock < acc.qty
                                ? 'text-red-600 font-semibold'
                                : 'text-slate-500'
                            }`}
                          >
                            {acc.product
                              ? `${formatBDT(getEffectiveProductPrice(acc.product) * acc.qty)} (${acc.product.stock} in stock)`
                              : 'N/A'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pricing Footer */}
                <div className="px-4 sm:px-5 py-3 bg-[#081621]/[0.03] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Combo Price</span>
                      <span className="text-lg font-bold text-[#EF4A23] font-mono-num">
                        {formatBDT(combo.comboPrice)}
                      </span>
                    </div>
                    {regularTotal > combo.comboPrice && (
                      <span className="text-xs text-slate-400 line-through font-mono-num">
                        {formatBDT(regularTotal)}
                      </span>
                    )}
                  </div>

                  {savings > 0 && (
                    <span className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-bold rounded-md font-mono-num">
                      Save {formatBDT(savings)}
                      {regularTotal > 0
                        ? ` (${Math.round((savings / regularTotal) * 100)}%)`
                        : ''}
                    </span>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 px-5 py-4 bg-[#081621] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#EF4A23]" />
                <h2 className="text-sm sm:text-base font-bold">
                  {editingCombo ? 'Edit Combo Offer' : 'Create Combo Offer'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Combo Offer Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g., ASUS VivoBook 15 + Bag & Mouse Bundle"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Promo Badge
                  </label>
                  <input
                    type="text"
                    value={form.badge}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                    placeholder="e.g., Best Value"
                    maxLength={80}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              {/* Select Laptop */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Laptop *
                </label>
                <select
                  value={form.laptopProductId}
                  onChange={(e) => setForm({ ...form, laptopProductId: e.target.value })}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                >
                  {laptopProducts.length === 0 ? (
                    <option value="">No laptops available</option>
                  ) : (
                    laptopProducts.map((lp) => (
                      <option key={lp.id} value={lp.id}>
                        {lp.name} — {formatBDT(getEffectiveProductPrice(lp))} (Stock: {lp.stock})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Select Accessories */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Select Accessories ({form.accessoryItems.length} selected) *
                  </label>
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={accessorySearch}
                      onChange={(e) => setAccessorySearch(e.target.value)}
                      placeholder="Filter accessories..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
                    />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {filteredAccessoriesPicker.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      No accessories found. Add products under the Accessories category first.
                    </p>
                  ) : (
                    filteredAccessoriesPicker.map((acc) => {
                      const picked = form.accessoryItems.find((it) => it.productId === acc.id);
                      return (
                        <div
                          key={acc.id}
                          className={`p-2.5 flex items-center justify-between gap-3 transition-colors ${
                            picked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleAccessory(acc)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                picked
                                  ? 'bg-[#3749BB] border-[#3749BB] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {picked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <div className="w-8 h-8 rounded border border-slate-200 bg-white p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                              {acc.imageUrl ? (
                                <OptimizedImage
                                  src={acc.imageUrl}
                                  alt={acc.name}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <HardwareIllustration
                                  category={acc.category}
                                  brand={acc.brand}
                                  className="w-6 h-6"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {acc.name}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono-num">
                                {acc.subCategory || acc.category} · {formatBDT(getEffectiveProductPrice(acc))} · Stock: {acc.stock}
                              </p>
                            </div>
                          </button>

                          {picked && (
                            <div className="inline-flex items-center border border-slate-200 rounded bg-white shrink-0">
                              <button
                                type="button"
                                onClick={() => updateAccessoryQty(acc.id, -1)}
                                className="px-2 py-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 text-xs font-bold font-mono-num">
                                {picked.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateAccessoryQty(acc.id, 1)}
                                className="px-2 py-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Pricing Summary & Combo Price Input */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <span className="text-[11px] text-slate-500 block">Combined Regular Price</span>
                  <span className="text-base font-bold text-slate-700 line-through font-mono-num">
                    {formatBDT(regularTotalCalc)}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Discounted Combo Price (৳) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.comboPrice}
                    onChange={(e) => setForm({ ...form, comboPrice: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm font-bold font-mono-num text-[#EF4A23] bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 block">Customer Savings</span>
                  {savingsAmount > 0 ? (
                    <span className="text-sm font-bold text-emerald-700 font-mono-num">
                      Save {formatBDT(savingsAmount)} ({savingsPct}%)
                    </span>
                  ) : (
                    <span className="text-xs text-amber-600 font-semibold">
                      Set price lower than {formatBDT(regularTotalCalc)}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Short note shown under Buy together and save..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-[#3749BB] focus:ring-[#3749BB]"
                />
                <span>Active (Show on laptop product page under &ldquo;Buy together and save&rdquo;)</span>
              </label>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#EF4A23] hover:bg-[#d83e18] rounded-lg cursor-pointer"
                >
                  {editingCombo ? 'Save Changes' : 'Publish Combo Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Delete Combo Offer?</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to remove &ldquo;{confirmDelete.title}&rdquo;? Existing products and orders will not be affected.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCombo(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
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
