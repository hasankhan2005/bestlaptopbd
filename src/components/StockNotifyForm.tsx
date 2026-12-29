import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Phone, User, X } from 'lucide-react';
import { Product } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, getEffectiveProductPrice, isValidBDPhone, normalizeBDPhone } from '../utils/format';

interface StockNotifyFormProps {
  product: Product;
  onSubmitted?: () => void;
  compact?: boolean;
}

const SESSION_PREFIX = 'best_laptop_bd_stock_req_';

export function StockNotifyForm({
  product,
  onSubmitted,
  compact = false,
}: StockNotifyFormProps) {
  const { addStockRequest, customerProfile } = useStore();

  const [name, setName] = useState(customerProfile?.name ?? '');
  const [phone, setPhone] = useState(
    customerProfile?.phone ? normalizeBDPhone(customerProfile.phone) : ''
  );
  const [error, setError] = useState('');
  const [savedInfo, setSavedInfo] = useState<{ name: string; phone: string } | null>(() => {
    try {
      const raw = sessionStorage.getItem(`${SESSION_PREFIX}${product.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { name?: string; phone?: string };
      if (parsed?.name && parsed?.phone) {
        return { name: parsed.name, phone: parsed.phone };
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  useEffect(() => {
    if (!savedInfo) {
      if (customerProfile?.name && !name) setName(customerProfile.name);
      if (customerProfile?.phone && !phone) setPhone(normalizeBDPhone(customerProfile.phone));
    }
  }, [customerProfile, name, phone, savedInfo]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(`${SESSION_PREFIX}${product.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; phone?: string };
        if (parsed?.name && parsed?.phone) {
          setSavedInfo({ name: parsed.name, phone: parsed.phone });
          return;
        }
      }
      setSavedInfo(null);
    } catch {
      setSavedInfo(null);
    }
    setError('');
  }, [product.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = normalizeBDPhone(phone);

    if (!cleanName) {
      setError('Please enter your name.');
      return;
    }
    if (!isValidBDPhone(cleanPhone)) {
      setError('Enter a valid Bangladeshi phone number (01XXXXXXXXX).');
      return;
    }

    const res = addStockRequest({
      productId: product.id,
      customerName: cleanName,
      customerPhone: cleanPhone,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError('');
    const info = { name: cleanName, phone: cleanPhone };
    setSavedInfo(info);
    try {
      sessionStorage.setItem(`${SESSION_PREFIX}${product.id}`, JSON.stringify(info));
    } catch {
      // ignore storage errors
    }
    onSubmitted?.();
  };

  if (savedInfo) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 sm:p-4 space-y-2">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs sm:text-sm font-bold text-emerald-900">
              You are on the restock list!
            </p>
            <p className="text-xs text-emerald-800 leading-relaxed">
              We will notify <span className="font-semibold">{savedInfo.name}</span> at{' '}
              <span className="font-mono-num font-bold">{savedInfo.phone}</span> as soon as{' '}
              <span className="font-semibold">{product.name}</span> is back in stock.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSavedInfo(null);
            setError('');
          }}
          className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
        >
          Request with another phone number
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border border-amber-200 bg-amber-50/60 ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-[#EF4A23]/10 text-[#EF4A23] flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" />
        </div>
        <div>
          <p className="text-xs sm:text-sm font-bold text-slate-900">
            Notify me when back in stock
          </p>
          <p className="text-[11px] text-slate-600">
            Currently out of stock — leave your Bangladeshi number (01XXXXXXXXX) for a WhatsApp alert.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Your Name *
          </label>
          <div className="relative">
            <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Tariqul Islam"
              className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#3749BB]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Phone Number (BD) *
          </label>
          <div className="relative">
            <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError('');
              }}
              placeholder="017XXXXXXXX"
              maxLength={16}
              className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#3749BB]"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-600">{error}</p>
      )}

      <button
        type="submit"
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d93d18] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        <span>Notify Me When Back in Stock</span>
      </button>
    </form>
  );
}

interface StockNotifyModalProps {
  product: Product | null;
  onClose: () => void;
}

export function StockNotifyModal({ product, onClose }: StockNotifyModalProps) {
  if (!product) return null;
  const effectivePrice = getEffectiveProductPrice(product);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#081621] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[#EF4A23] shrink-0" />
            <h3 className="text-sm font-bold truncate">Notify Me When Back in Stock</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-300 hover:text-white rounded cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">{product.brand}</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2">
                {product.name}
              </p>
            </div>
            <span className="text-sm font-bold text-[#EF4A23] font-mono-num shrink-0">
              {formatBDT(effectivePrice)}
            </span>
          </div>

          <StockNotifyForm product={product} compact />
        </div>
      </div>
    </div>
  );
}
