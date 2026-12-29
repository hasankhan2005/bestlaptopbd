import React, { useMemo, useState } from 'react';
import {
  Bell,
  Gift,
  Home,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import { Product, ProductCategory } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, getEffectiveProductPrice } from '../utils/format';
import { HardwareIllustration } from './HardwareIllustration';
import { OptimizedImage } from './OptimizedImage';
import { StockNotifyModal } from './StockNotifyForm';

interface ShoppingCartViewProps {
  onBackToStorefront: (category?: 'All' | ProductCategory) => void;
  onOpenProduct: (productId: string) => void;
  onConfirmOrder: () => void;
}

const ACTIVE_COUPON_SESSION_KEY = 'best_laptop_bd_active_coupon';

export function ShoppingCartView({
  onBackToStorefront,
  onOpenProduct,
  onConfirmOrder,
}: ShoppingCartViewProps) {
  const {
    state,
    cart,
    addToCartWithQty,
    updateCartQty,
    removeFromCart,
    validateCouponCode,
    notify,
  } = useStore();
  const { products } = state;

  const [extraTab, setExtraTab] = useState<'coupon' | 'voucher'>('coupon');
  const [promoCode, setPromoCode] = useState('');
  const [appliedCode, setAppliedCode] = useState<{
    code: string;
    discount: number;
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem(ACTIVE_COUPON_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.code && typeof parsed.discount === 'number') return parsed;
    } catch {
      // ignore
    }
    return null;
  });
  const [promoError, setPromoError] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [notifyProduct, setNotifyProduct] = useState<Product | null>(null);

  const cartItems = useMemo(() => {
    return cart.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return { item, product };
    });
  }, [cart, products]);

  const subTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    if (!appliedCode || subTotal <= 0) return 0;
    return Math.min(subTotal, appliedCode.discount);
  }, [appliedCode, subTotal]);

  const finalTotal = Math.max(0, subTotal - discountAmount);

  const recommendedProducts = useMemo(() => {
    const inCartIds = new Set(cart.map((c) => c.productId));
    const cartCategories = new Set(
      cartItems
        .map(({ product }) => product?.category)
        .filter((c): c is ProductCategory => Boolean(c))
    );

    const candidates = products.filter(
      (p) => p.isActive !== false && !inCartIds.has(p.id) && p.stock > 0
    );
    const sameCategory = candidates.filter((p) => cartCategories.has(p.category));
    const others = candidates.filter((p) => !cartCategories.has(p.category));
    const pool = [...sameCategory, ...others];
    if (pool.length >= 4) return pool.slice(0, 4);
    const fallback = products.filter((p) => p.isActive !== false && !inCartIds.has(p.id));
    return [...pool, ...fallback.filter((f) => !pool.some((p) => p.id === f.id))].slice(
      0,
      4
    );
  }, [products, cart, cartItems]);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promoCode.trim().toUpperCase();
    setPromoError('');

    if (!trimmed) {
      setPromoError(
        extraTab === 'coupon'
          ? 'Please enter a promo or coupon code.'
          : 'Please enter a gift voucher code.'
      );
      return;
    }

    if (cart.length === 0) {
      setPromoError('Add at least one product to your cart first.');
      return;
    }

    setApplyingPromo(true);
    try {
      const res = await validateCouponCode(trimmed, subTotal);
      if (res.ok) {
        const applied = { code: res.coupon.code, discount: res.discount };
        setAppliedCode(applied);
        try {
          sessionStorage.setItem(ACTIVE_COUPON_SESSION_KEY, JSON.stringify(applied));
        } catch {
          // ignore
        }
        notify(`Code "${res.coupon.code}" applied (${formatBDT(res.discount)} discount).`);
      } else {
        setAppliedCode(null);
        try {
          sessionStorage.removeItem(ACTIVE_COUPON_SESSION_KEY);
        } catch {
          // ignore
        }
        setPromoError(res.error);
      }
    } finally {
      setApplyingPromo(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Breadcrumb Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs text-slate-600">
        <button
          type="button"
          onClick={() => onBackToStorefront('All')}
          className="inline-flex items-center gap-1 hover:text-[#3749BB] cursor-pointer"
          aria-label="Home"
        >
          <Home className="w-3.5 h-3.5" />
        </button>
        <span className="text-slate-400">/</span>
        <span className="font-semibold text-slate-900">Shopping Cart</span>
      </div>

      {/* Main Heading */}
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
        Shopping Cart
      </h1>

      {/* 2-Column Layout: Left (Your Products + You May Also Like), Right (Order Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Your Products Card */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Your Products
              </h2>
            </div>

            {cartItems.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-3">
                <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  Your shopping cart is empty
                </p>
                <p className="text-xs text-slate-500">
                  Browse our catalog and click Buy Now on any product to add it here.
                </p>
                <button
                  type="button"
                  onClick={() => onBackToStorefront('All')}
                  className="inline-flex items-center px-5 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-semibold rounded transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {cartItems.map(({ item, product }) => {
                  const isCombo = Boolean(item.comboItems && item.comboItems.length > 0);
                  const primaryProduct = isCombo
                    ? products.find((p) => p.id === item.comboItems?.[0]?.productId)
                    : product;
                  const extraComboUnitsPossible = isCombo
                    ? Math.min(
                        ...(item.comboItems ?? []).map((ci) => {
                          const p = products.find((pr) => pr.id === ci.productId);
                          return p ? Math.floor(p.stock / Math.max(1, ci.quantity)) : 0;
                        })
                      )
                    : 0;
                  const maxStock = isCombo
                    ? item.quantity + Math.max(0, extraComboUnitsPossible)
                    : product?.stock ?? 99;
                  return (
                    <div
                      key={item.productId}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      {/* Thumbnail + Info */}
                      <div className="flex items-start gap-3.5 flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            primaryProduct && onOpenProduct(primaryProduct.id)
                          }
                          className="w-16 h-14 sm:w-20 sm:h-16 border border-slate-200/80 rounded-lg bg-[#F8FAFC] p-1.5 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                        >
                          {primaryProduct?.imageUrl ? (
                            <OptimizedImage
                              src={primaryProduct.imageUrl}
                              alt={isCombo ? item.comboTitle || 'Combo Offer' : primaryProduct.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <HardwareIllustration
                              category={primaryProduct?.category ?? 'Laptops'}
                              brand={primaryProduct?.brand ?? 'Brand'}
                              className="w-14 h-12"
                            />
                          )}
                        </button>

                        <div className="min-w-0 space-y-1">
                          {isCombo && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#EF4A23]/10 text-[#EF4A23] text-[10px] font-bold uppercase tracking-wider rounded">
                              <Gift className="w-3 h-3" />
                              Combo Offer
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              primaryProduct && onOpenProduct(primaryProduct.id)
                            }
                            className="block text-sm font-semibold text-slate-900 hover:text-[#3749BB] text-left leading-snug cursor-pointer"
                          >
                            {isCombo
                              ? item.comboTitle || 'Combo Bundle'
                              : product?.name ?? 'Product'}
                          </button>
                          {isCombo && item.comboItems ? (
                            <ul className="space-y-0.5 text-xs text-slate-500">
                              {item.comboItems.map((ci) => (
                                <li key={ci.productId}>
                                  • {ci.quantity * item.quantity}× {ci.productName}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            (product?.model || product?.brand) && (
                              <p className="text-xs text-slate-500">
                                Model:{' '}
                                <span className="font-medium text-slate-700">
                                  {product.model || product.brand}
                                </span>
                              </p>
                            )
                          )}
                        </div>
                      </div>

                      {/* Stepper + Line Price + Remove */}
                      <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0">
                        <div className="inline-flex items-center border border-slate-200 rounded bg-white">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, -1)}
                            className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs sm:text-sm font-semibold text-slate-900 tabular-nums font-mono-num">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= maxStock}
                            onClick={() => updateCartQty(item.productId, 1)}
                            className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right min-w-[95px]">
                          <p className="text-sm sm:text-base font-bold text-slate-900 font-mono-num tabular-nums">
                            {formatBDT(item.unitPrice * item.quantity)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono-num tabular-nums">
                            {formatBDT(item.unitPrice)}/unit
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          aria-label="Remove product from cart"
                          title="Remove"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* You May Also Like Section */}
          {recommendedProducts.length > 0 && (
            <section className="space-y-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  You May Also Like
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  People frequently buy these with the products on your cart
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {recommendedProducts.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl p-3.5 flex items-center gap-3.5 shadow-[0_1px_2px_rgba(8,22,33,0.03)] hover:shadow-sm transition-all duration-200"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProduct(rec.id)}
                      className="w-20 h-20 rounded-lg border border-slate-100 bg-[#F8FAFC] p-1.5 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                    >
                      {rec.imageUrl ? (
                        <OptimizedImage
                          src={rec.imageUrl}
                          alt={rec.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <HardwareIllustration
                          category={rec.category}
                          brand={rec.brand}
                          className="w-16 h-14"
                        />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(rec.id)}
                        className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-[#3749BB] text-left leading-snug line-clamp-2 cursor-pointer"
                      >
                        {rec.name}
                      </button>

                      <p className="text-sm font-bold text-[#EF4A23] font-mono-num">
                        {formatBDT(getEffectiveProductPrice(rec))}
                        {(rec.discount ?? 0) > 0 && (
                          <span className="ml-1.5 text-xs text-slate-400 line-through font-normal">
                            {formatBDT(rec.sellingPrice)}
                          </span>
                        )}
                      </p>

                      {rec.stock <= 0 ? (
                        <button
                          type="button"
                          onClick={() => setNotifyProduct(rec)}
                          className="w-full py-1.5 px-3 bg-amber-50 hover:bg-[#EF4A23] text-[#EF4A23] hover:text-white border border-amber-200 text-xs font-semibold rounded flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>Notify Me</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCartWithQty(rec, 1)}
                          className="w-full py-1.5 px-3 bg-slate-100 hover:bg-[#3749BB] text-[#3749BB] hover:text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                        >
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Order Summary */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-5 lg:sticky lg:top-20">
          <h2 className="text-base font-bold text-slate-900">Order Summary</h2>

          {/* Get Some Extra */}
          <div className="bg-slate-100/80 border border-slate-200 rounded-md p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Get Some Extra</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Use coupon/voucher/star points
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setExtraTab('coupon');
                  setPromoError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  extraTab === 'coupon'
                    ? 'bg-[#3749BB] text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Coupon</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExtraTab('voucher');
                  setPromoError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  extraTab === 'voucher'
                    ? 'bg-[#3749BB] text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Gift Voucher</span>
              </button>
            </div>

            <form onSubmit={handleApplyPromo} className="space-y-1.5">
              <div className="flex items-stretch">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => {
                    setPromoCode(e.target.value);
                    if (promoError) setPromoError('');
                  }}
                  placeholder={
                    extraTab === 'coupon'
                      ? 'Promo / Coupon Code'
                      : 'Gift Voucher Code'
                  }
                  className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-l focus:outline-none focus:ring-1 focus:ring-[#3749BB]"
                />
                <button
                  type="submit"
                  disabled={applyingPromo}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 disabled:opacity-60 text-slate-800 text-xs sm:text-sm font-semibold rounded-r border border-l-0 border-slate-300 transition-colors cursor-pointer"
                >
                  {applyingPromo ? '...' : 'Apply'}
                </button>
              </div>
              {promoError && (
                <p className="text-[11px] text-red-600 font-medium">
                  {promoError}
                </p>
              )}
              {appliedCode && (
                <div className="flex items-center justify-between text-[11px] text-emerald-700 font-semibold">
                  <span>
                    Applied {appliedCode.code} (-{formatBDT(discountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCode(null);
                      setPromoCode('');
                      try {
                        sessionStorage.removeItem(ACTIVE_COUPON_SESSION_KEY);
                      } catch {
                        // ignore
                      }
                    }}
                    className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Sub-Total & Total */}
          <div className="space-y-2.5 border-b border-slate-200 pb-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 font-medium">Sub-Total:</span>
              <span className="font-bold text-slate-900 font-mono-num tabular-nums">
                {formatBDT(subTotal)}
              </span>
            </div>

            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-emerald-700 font-medium">Discount:</span>
                <span className="font-bold text-emerald-700 font-mono-num tabular-nums">
                  -{formatBDT(discountAmount)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-sm pt-1">
              <span className="text-slate-700 font-semibold">Total:</span>
              <span className="text-base sm:text-lg font-bold text-[#EF4A23] font-mono-num tabular-nums">
                {formatBDT(finalTotal)}
              </span>
            </div>
          </div>

          {/* Confirm Order Button */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={onConfirmOrder}
            className="w-full py-2.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:bg-slate-300 text-white text-sm font-semibold rounded transition-colors cursor-pointer"
          >
            Confirm Order
          </button>
        </aside>
      </div>

      <StockNotifyModal
        product={notifyProduct}
        onClose={() => setNotifyProduct(null)}
      />
    </div>
  );
}
