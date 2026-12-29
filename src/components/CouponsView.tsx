import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit2,
  Plus,
  Tag,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from 'lucide-react';
import { Coupon } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../utils/format';

interface CouponFormState {
  code: string;
  discountType: 'fixed' | 'percent';
  discountValue: string;
  minOrderAmount: string;
  maxDiscount: string;
  expiresAt: string;
  active: boolean;
  description: string;
}

const EMPTY_FORM: CouponFormState = {
  code: '',
  discountType: 'fixed',
  discountValue: '500',
  minOrderAmount: '0',
  maxDiscount: '',
  expiresAt: '',
  active: true,
  description: '',
};

export function CouponsView() {
  const { state, addCoupon, updateCoupon, deleteCoupon, notify } = useStore();
  const coupons = state.coupons ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Coupon | null>(null);

  const summary = useMemo(() => {
    const active = coupons.filter((c) => c.active).length;
    return { total: coupons.length, active, inactive: coupons.length - active };
  }, [coupons]);

  const openAddModal = () => {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (c: Coupon) => {
    setEditingCoupon(c);
    setForm({
      code: c.code,
      discountType: c.discountType,
      discountValue: String(c.discountValue),
      minOrderAmount: String(c.minOrderAmount ?? 0),
      maxDiscount: c.maxDiscount ? String(c.maxDiscount) : '',
      expiresAt: c.expiresAt ?? '',
      active: c.active,
      description: c.description ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = form.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (cleanedCode.length < 2) {
      notify('Coupon code must be at least 2 alphanumeric characters.', 'error');
      return;
    }

    const val = Number(form.discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      notify('Enter a valid positive discount value.', 'error');
      return;
    }
    if (form.discountType === 'percent' && val > 100) {
      notify('Percentage discount cannot exceed 100%.', 'error');
      return;
    }

    const minOrder = Math.max(0, Math.round(Number(form.minOrderAmount) || 0));
    const maxDisc =
      form.maxDiscount.trim() !== ''
        ? Math.max(0, Math.round(Number(form.maxDiscount) || 0))
        : undefined;

    const payload = {
      code: cleanedCode,
      discountType: form.discountType,
      discountValue: Math.round(val),
      minOrderAmount: minOrder > 0 ? minOrder : undefined,
      maxDiscount: maxDisc && maxDisc > 0 ? maxDisc : undefined,
      expiresAt: form.expiresAt.trim() || undefined,
      active: form.active,
      description: form.description.trim() || undefined,
    };

    if (editingCoupon) {
      updateCoupon(editingCoupon.id, payload);
    } else {
      addCoupon(payload);
    }
    setModalOpen(false);
  };

  const handleCopy = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    notify(`Copied coupon code "${code}"`);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#3749BB] text-white flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Coupon &amp; Voucher Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Create and manage promotional discount codes applied in Cart &amp; Checkout.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Coupon</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Coupons</p>
          <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {summary.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Active</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-700 mt-1">
            {summary.active}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Paused / Inactive</p>
          <p className="text-2xl font-bold font-mono-num text-slate-500 mt-1">
            {summary.inactive}
          </p>
        </div>
      </div>

      {/* Coupon List */}
      {coupons.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Tag className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No coupons created yet</p>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            Create First Coupon
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coupons.map((c) => {
            const isExpired = Boolean(
              c.expiresAt &&
                new Date(`${c.expiresAt}T23:59:59`).getTime() < Date.now()
            );
            return (
              <div
                key={c.id}
                className={`bg-white border rounded-xl p-4 space-y-3 ${
                  c.active && !isExpired
                    ? 'border-slate-200'
                    : 'border-slate-200 bg-slate-50/70 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-md bg-[#081621] text-white font-mono-num text-xs font-bold tracking-wider">
                        {c.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(c.code)}
                        className="p-1 text-slate-400 hover:text-[#3749BB] cursor-pointer"
                        title="Copy code"
                      >
                        {copiedCode === c.code ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-lg font-extrabold text-[#EF4A23] font-mono-num mt-2">
                      {c.discountType === 'fixed'
                        ? `${formatBDT(c.discountValue)} OFF`
                        : `${c.discountValue}% OFF`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateCoupon(c.id, { active: !c.active })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                      c.active && !isExpired
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {c.active ? (
                      <>
                        <ToggleRight className="w-3.5 h-3.5" />
                        <span>{isExpired ? 'Expired' : 'Active'}</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="w-3.5 h-3.5" />
                        <span>Paused</span>
                      </>
                    )}
                  </button>
                </div>

                {c.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {c.description}
                  </p>
                )}

                <div className="text-[11px] text-slate-500 space-y-0.5 pt-2 border-t border-slate-100">
                  <p>
                    Min Order:{' '}
                    <span className="font-semibold text-slate-800 font-mono-num">
                      {c.minOrderAmount ? formatBDT(c.minOrderAmount) : 'No minimum'}
                    </span>
                  </p>
                  {c.maxDiscount && c.discountType === 'percent' && (
                    <p>
                      Max Discount:{' '}
                      <span className="font-semibold text-slate-800 font-mono-num">
                        {formatBDT(c.maxDiscount)}
                      </span>
                    </p>
                  )}
                  <p>
                    Expiry:{' '}
                    <span className="font-semibold text-slate-800">
                      {c.expiresAt || 'No expiry'}
                    </span>
                  </p>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#3749BB] cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {editingCoupon ? `Edit Coupon (${editingCoupon.code})` : 'Create Coupon'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Coupon Code *
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingCoupon)}
                  value={form.code}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                    })
                  }
                  placeholder="e.g., EID2026 or SAVE500"
                  className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-slate-200 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        discountType: e.target.value as 'fixed' | 'percent',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    <option value="fixed">Fixed Amount (৳)</option>
                    <option value="percent">Percentage (%)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Value ({form.discountType === 'fixed' ? '৳' : '%'}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={form.discountType === 'percent' ? 100 : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Min Order (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.minOrderAmount}
                    onChange={(e) =>
                      setForm({ ...form, minOrderAmount: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              {form.discountType === 'percent' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Discount Cap (৳, Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.maxDiscount}
                    onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                    placeholder="e.g., 2000"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g., Winter laptop special discount"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="w-4 h-4 accent-[#3749BB] rounded"
                />
                <span>Coupon is Active</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#3749BB] hover:bg-[#2a3998] rounded-lg cursor-pointer"
                >
                  {editingCoupon ? 'Save Changes' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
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
              <h3 className="text-base font-bold text-slate-900">Delete Coupon?</h3>
              <p className="text-sm text-slate-600 mt-1">
                Delete coupon <span className="font-bold">{confirmDelete.code}</span>?
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCoupon(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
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
