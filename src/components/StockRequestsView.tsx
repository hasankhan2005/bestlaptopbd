import { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  MessageCircle,
  PackageCheck,
  Phone,
  Search,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildBackInStockWhatsAppUrl,
  formatBDT,
  formatDateTime,
  getEffectiveProductPrice,
} from '../utils/format';

type FilterTab = 'all' | 'ready' | 'waiting' | 'notified';

export function StockRequestsView() {
  const {
    state,
    markStockRequestNotified,
    deleteStockRequest,
  } = useStore();
  const { stockRequests = [], products, settings } = state;

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');

  const enrichedRequests = useMemo(() => {
    return [...stockRequests]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .map((req) => {
        const product = products.find((p) => p.id === req.productId);
        const currentStock = product?.stock ?? 0;
        const effectivePrice = product ? getEffectiveProductPrice(product) : undefined;
        const isReadyToNotify = req.status === 'Pending' && currentStock > 0;
        const whatsappHref = buildBackInStockWhatsAppUrl({
          customerName: req.customerName,
          customerPhone: req.customerPhone,
          productName: product?.name ?? req.productName,
          price: effectivePrice,
          stock: currentStock > 0 ? currentStock : undefined,
          shopName: settings.shopName,
        });
        return {
          ...req,
          product,
          currentStock,
          effectivePrice,
          isReadyToNotify,
          whatsappHref,
        };
      });
  }, [stockRequests, products, settings.shopName]);

  const counts = useMemo(() => {
    const ready = enrichedRequests.filter((r) => r.isReadyToNotify).length;
    const waiting = enrichedRequests.filter(
      (r) => r.status === 'Pending' && r.currentStock <= 0
    ).length;
    const notified = enrichedRequests.filter((r) => r.status === 'Notified').length;
    return {
      all: enrichedRequests.length,
      ready,
      waiting,
      notified,
    };
  }, [enrichedRequests]);

  const readyList = useMemo(
    () => enrichedRequests.filter((r) => r.isReadyToNotify),
    [enrichedRequests]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedRequests.filter((r) => {
      if (filterTab === 'ready' && !r.isReadyToNotify) return false;
      if (filterTab === 'waiting' && !(r.status === 'Pending' && r.currentStock <= 0)) {
        return false;
      }
      if (filterTab === 'notified' && r.status !== 'Notified') return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        (r.product?.brand ?? '').toLowerCase().includes(q)
      );
    });
  }, [enrichedRequests, filterTab, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EF4A23]/10 text-[#EF4A23] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">Stock Requests</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Customer restock notifications for out-of-stock products (validated BD numbers)
            </p>
          </div>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <p className="text-xs font-semibold text-emerald-700">Ready to Notify</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono-num">
            {counts.ready}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Back in stock & Pending</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <p className="text-xs font-semibold text-amber-700">Waiting for Stock</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-num">
            {counts.waiting}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Still out of stock</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <p className="text-xs font-semibold text-[#3749BB]">Notified</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-num">
            {counts.notified}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Completed WhatsApp alerts</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <p className="text-xs font-semibold text-slate-500">Total Requests</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-num">
            {counts.all}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">All customer requests</p>
        </div>
      </div>

      {/* Highlighted Back in Stock Section */}
      {readyList.length > 0 && (
        <section className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-bold text-emerald-950">
                  Back in Stock — Ready to Notify ({readyList.length})
                </h2>
                <p className="text-xs text-emerald-800">
                  These products now have stock above 0. Contact waiting customers on WhatsApp and mark them notified.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {readyList.map((req) => (
              <div
                key={`ready_${req.id}`}
                className="bg-white border border-emerald-200 rounded-lg p-3.5 flex flex-col justify-between gap-3 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2">
                      {req.product?.name ?? req.productName}
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                      {req.currentStock} in stock
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">{req.customerName}</span>
                    <span className="font-mono-num text-[#3749BB] font-semibold inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {req.customerPhone}
                    </span>
                    {req.effectivePrice !== undefined && (
                      <span className="font-mono-num font-bold text-[#EF4A23]">
                        {formatBDT(req.effectivePrice)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Requested: {formatDateTime(req.date)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <a
                    href={req.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Contact on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => markStockRequestNotified(req.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark as notified</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'ready', label: `Ready to Notify (${counts.ready})` },
                { id: 'waiting', label: `Waiting (${counts.waiting})` },
                { id: 'notified', label: `Notified (${counts.notified})` },
              ] as { id: FilterTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-[#081621] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, name or 01..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#3749BB]"
            />
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No stock requests found
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              When customers submit the "Notify me when back in stock" form on out-of-stock products, their requests will appear here.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-3">Product</th>
                    <th className="py-3 px-3">Customer & Phone</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 max-w-xs">
                        <p className="font-semibold text-slate-900 line-clamp-2">
                          {req.product?.name ?? req.productName}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                              req.currentStock > 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {req.currentStock > 0
                              ? `Stock: ${req.currentStock}`
                              : 'Out of Stock'}
                          </span>
                          {req.effectivePrice !== undefined && (
                            <span className="text-[11px] font-mono-num text-slate-500">
                              {formatBDT(req.effectivePrice)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{req.customerName}</p>
                        <p className="text-xs font-mono-num text-[#3749BB] font-semibold mt-0.5">
                          {req.customerPhone}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        <p>{formatDateTime(req.date)}</p>
                        {req.notifiedAt && (
                          <p className="text-[11px] text-emerald-700 mt-0.5">
                            Notified: {formatDateTime(req.notifiedAt)}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {req.status === 'Notified' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Notified</span>
                          </span>
                        ) : req.isReadyToNotify ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                            <Bell className="w-3 h-3" />
                            <span>Pending (In Stock)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <a
                            href={req.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                          {req.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => markStockRequestNotified(req.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Mark Notified</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteStockRequest(req.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            aria-label="Delete stock request"
                            title="Delete request"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 line-clamp-2">
                        {req.product?.name ?? req.productName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {req.customerName} ·{' '}
                        <span className="font-mono-num font-bold text-[#3749BB]">
                          {req.customerPhone}
                        </span>
                      </p>
                    </div>
                    {req.status === 'Notified' ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                        Notified
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatDateTime(req.date)}</span>
                    <span
                      className={`font-bold ${
                        req.currentStock > 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {req.currentStock > 0 ? `${req.currentStock} in stock` : 'Out of Stock'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <a
                      href={req.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Contact on WhatsApp</span>
                    </a>
                    {req.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => markStockRequestNotified(req.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark as notified</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteStockRequest(req.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete request"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
