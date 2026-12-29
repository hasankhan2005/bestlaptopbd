import { useEffect, useMemo, useState } from 'react';
import { Clock, Sparkles, Trash2 } from 'lucide-react';
import { ComboOffer, Product } from '../types/store';
import {
  clearRecentlyViewedIds,
  getCustomersAlsoViewed,
  getRecentlyViewedIds,
  RECENTLY_VIEWED_EVENT,
} from '../utils/browsingHistory';
import {
  formatBDT,
  formatOfficialBrandName,
  getEffectiveProductPrice,
} from '../utils/format';
import { HardwareIllustration } from './HardwareIllustration';
import { OptimizedImage } from './OptimizedImage';

interface RecentlyViewedRowProps {
  products: Product[];
  onOpenProduct: (productId: string) => void;
  excludeProductId?: string;
}

export function RecentlyViewedRow({
  products,
  onOpenProduct,
  excludeProductId,
}: RecentlyViewedRowProps) {
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentlyViewedIds());
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const sync = () => setRecentIds(getRecentlyViewedIds());
    sync();
    window.addEventListener(RECENTLY_VIEWED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(RECENTLY_VIEWED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const items = useMemo(() => {
    if (recentIds.length === 0 || products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return recentIds
      .filter((id) => id !== excludeProductId)
      .map((id) => byId.get(id))
      .filter((p): p is Product => Boolean(p && p.isActive !== false));
  }, [recentIds, products, excludeProductId]);

  if (items.length === 0) return null;

  return (
    <section
      aria-label="Recently Viewed products"
      className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-[0_1px_2px_rgba(8,22,33,0.03)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#3749BB]/10 text-[#3749BB] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              Recently Viewed
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 font-mono-num shrink-0">
            ({items.length})
          </span>
        </div>

        <button
          type="button"
          onClick={() => clearRecentlyViewedIds()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-red-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          aria-label="Clear recently viewed history"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      <div
        className="flex flex-nowrap items-stretch gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory scroll-smooth"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {items.map((product) => {
          const price = getEffectiveProductPrice(product);
          const hasDiscount = (product.discount ?? 0) > 0;
          const isOut = product.stock === 0;
          const brand = formatOfficialBrandName(product.brand);

          return (
            <button
              key={product.id}
              type="button"
              onClick={() => onOpenProduct(product.id)}
              className="group flex-shrink-0 snap-start w-[156px] sm:w-[184px] md:w-[200px] text-left bg-white border border-slate-200/90 hover:border-[#3749BB]/70 rounded-xl overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(8,22,33,0.03)] hover:shadow-md transition-all duration-150 cursor-pointer"
            >
              <div className="w-full aspect-[4/3] bg-[#F8FAFC] border-b border-slate-100 flex items-center justify-center overflow-hidden">
                {product.imageUrl && !broken[product.id] ? (
                  <OptimizedImage
                    src={product.imageUrl}
                    alt={product.name}
                    onError={() =>
                      setBroken((prev) => ({ ...prev, [product.id]: true }))
                    }
                    className="w-full h-full object-contain p-2.5 group-hover:scale-[1.03] transition-transform duration-150"
                  />
                ) : (
                  <div className="p-2.5 w-full h-full flex items-center justify-center">
                    <HardwareIllustration
                      category={product.category}
                      brand={product.brand}
                    />
                  </div>
                )}
              </div>

              <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-[#3749BB] uppercase tracking-wide truncate">
                      {brand}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isOut ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                      title={isOut ? 'Out of Stock' : 'In Stock'}
                    />
                  </div>
                  <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug mt-0.5 group-hover:text-[#3749BB] transition-colors">
                    {product.name}
                  </p>
                </div>

                <div className="flex items-baseline gap-1.5 pt-0.5">
                  <span className="text-xs sm:text-sm font-bold text-[#EF4A23] font-mono-num">
                    {formatBDT(price)}
                  </span>
                  {hasDiscount && (
                    <span className="text-[10px] text-slate-400 line-through font-mono-num">
                      {formatBDT(product.sellingPrice)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface CustomersAlsoViewedSectionProps {
  currentProduct: Product;
  products: Product[];
  combos: ComboOffer[];
  onOpenProduct: (productId: string) => void;
}

export function CustomersAlsoViewedSection({
  currentProduct,
  products,
  combos,
  onOpenProduct,
}: CustomersAlsoViewedSectionProps) {
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  const relatedItems = useMemo(
    () => getCustomersAlsoViewed(currentProduct, products, combos, 4),
    [currentProduct, products, combos]
  );

  if (relatedItems.length === 0) return null;

  return (
    <section
      aria-label="Customers also viewed"
      className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#EF4A23]/10 text-[#EF4A23] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Customers also viewed
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500">
              Related picks matched by brand, price range &amp; popular pairs
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {relatedItems.map((item) => {
          const price = getEffectiveProductPrice(item);
          const hasDiscount = (item.discount ?? 0) > 0;
          const isOut = item.stock === 0;
          const brand = formatOfficialBrandName(item.brand);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenProduct(item.id)}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#3749BB]/70 rounded-xl overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(8,22,33,0.03)] hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 cursor-pointer"
            >
              <div className="w-full aspect-[4/3] bg-[#F8FAFC] border-b border-slate-100 flex items-center justify-center overflow-hidden">
                {item.imageUrl && !broken[item.id] ? (
                  <OptimizedImage
                    src={item.imageUrl}
                    alt={item.name}
                    onError={() =>
                      setBroken((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="w-full h-full object-contain p-3 group-hover:scale-[1.03] transition-transform duration-150"
                  />
                ) : (
                  <div className="p-3 w-full h-full flex items-center justify-center">
                    <HardwareIllustration
                      category={item.category}
                      brand={item.brand}
                    />
                  </div>
                )}
              </div>

              <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold text-[#3749BB] uppercase tracking-wide truncate">
                      {brand}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        isOut
                          ? 'bg-red-50 text-red-600'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {isOut ? 'Out' : 'In Stock'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-semibold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#3749BB] transition-colors">
                    {item.name}
                  </p>
                </div>

                <div className="flex items-baseline gap-1.5 pt-1 border-t border-slate-100">
                  <span className="text-sm sm:text-base font-bold text-[#EF4A23] font-mono-num">
                    {formatBDT(price)}
                  </span>
                  {hasDiscount && (
                    <span className="text-[11px] text-slate-400 line-through font-mono-num">
                      {formatBDT(item.sellingPrice)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
