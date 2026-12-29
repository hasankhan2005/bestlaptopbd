import { useMemo, useState } from 'react';
import { FileText, Search, ShoppingBag } from 'lucide-react';
import {
  PAYMENT_TYPES,
  PaymentType,
  Sale,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, formatDateTime } from '../utils/format';

interface PosViewProps {
  onSaleCompleted: (sale: Sale) => void;
}

const PAYMENT_FILTERS: ('All' | PaymentType)[] = ['All', ...PAYMENT_TYPES];

function getPaymentBadge(paymentType: PaymentType) {
  switch (paymentType) {
    case 'Cash':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'bKash':
      return 'bg-pink-50 text-[#D12053] border-pink-200';
    case 'Nagad':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'Rocket':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Card':
      return 'bg-blue-50 text-[#3749BB] border-blue-200';
    case 'Due':
      return 'bg-red-50 text-red-700 border-red-200';
  }
}

export function PosView({ onSaleCompleted }: PosViewProps) {
  const { state, canViewFinancials } = useStore();
  const hideFinancials = !canViewFinancials;
  const sales = state.sales ?? [];
  const orders = state.customerOrders ?? [];

  const [paymentFilter, setPaymentFilter] = useState<'All' | PaymentType>('All');
  const [search, setSearch] = useState('');

  const uniqueSales = useMemo(() => {
    const seen = new Set<string>();
    const list: Sale[] = [];
    const sorted = [...sales].sort((a, b) => {
      const ta = new Date(a.date).getTime() || 0;
      const tb = new Date(b.date).getTime() || 0;
      return tb - ta;
    });
    for (const s of sorted) {
      if (!s || seen.has(s.id)) continue;
      seen.add(s.id);
      list.push(s);
    }
    return list;
  }, [sales]);

  const getOrderIdForSale = (sale: Sale): string => {
    const matched = orders.find(
      (o) =>
        (o.saleId && o.saleId === sale.id) ||
        (o.invoiceNumber && o.invoiceNumber === sale.invoiceNumber) ||
        Boolean(o.orderNumber && o.orderNumber.length >= 4 && sale.notes?.includes(o.orderNumber))
    );
    return matched?.orderNumber || sale.invoiceNumber;
  };

  const summary = useMemo(() => {
    const totalRevenue = uniqueSales.reduce((sum, s) => sum + (s.total || 0), 0);
    const totalPaid = uniqueSales.reduce((sum, s) => sum + (s.paidAmount || 0), 0);
    const totalDue = uniqueSales.reduce((sum, s) => sum + (s.dueAmount || 0), 0);
    return {
      count: uniqueSales.length,
      totalRevenue,
      totalPaid,
      totalDue,
    };
  }, [uniqueSales]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uniqueSales.filter((sale) => {
      if (paymentFilter !== 'All' && sale.paymentType !== paymentFilter) return false;
      if (!q) return true;
      const orderId = getOrderIdForSale(sale).toLowerCase();
      const productText = (sale.items ?? [])
        .map((it) => it.productName.toLowerCase())
        .join(' ');
      return (
        orderId.includes(q) ||
        sale.invoiceNumber.toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.customerPhone.toLowerCase().includes(q) ||
        productText.includes(q) ||
        (sale.transactionId || '').toLowerCase().includes(q)
      );
    });
  }, [uniqueSales, orders, paymentFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#3749BB] text-white flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              All Sales
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Completed orders and sales records with payment details and invoice view.
            </p>
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Sales</p>
          <p className="text-2xl font-bold font-mono-num text-[#3749BB] mt-1">
            {summary.count}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Amount</p>
          <p className="text-2xl font-bold font-mono-num text-[#EF4A23] mt-1">
            {hideFinancials ? '—' : formatBDT(summary.totalRevenue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Paid</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-700 mt-1">
            {hideFinancials ? '—' : formatBDT(summary.totalPaid)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Due</p>
          <p className="text-2xl font-bold font-mono-num text-red-600 mt-1">
            {hideFinancials ? '—' : formatBDT(summary.totalDue)}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PAYMENT_FILTERS.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => setPaymentFilter(pt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                paymentFilter === pt
                  ? 'bg-[#081621] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {pt}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order ID, Customer, Product..."
            className="w-full lg:w-72 pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
          />
        </div>
      </div>

      {/* All Sales Table */}
      {filteredSales.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No sales found</p>
          <p className="text-xs text-slate-500">
            All completed and delivered sales will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4 text-center">Payment</th>
                  <th className="py-3 px-4 text-center">Invoice View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSales.map((sale) => {
                  const orderId = getOrderIdForSale(sale);
                  const firstItem = sale.items[0];
                  const extraCount = Math.max(0, sale.items.length - 1);
                  const productSummary = firstItem
                    ? `${firstItem.productName} × ${firstItem.quantity}${extraCount > 0 ? ` (+${extraCount} more)` : ''}`
                    : '—';

                  return (
                    <tr
                      key={sale.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono-num text-[11px]">
                        {formatDateTime(sale.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="font-extrabold font-mono-num text-[#3749BB]">
                            {orderId}
                          </span>
                          {orderId !== sale.invoiceNumber && (
                            <span className="text-[10px] text-slate-500 font-mono-num">
                              {sale.invoiceNumber}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 whitespace-nowrap">
                          {sale.customerName}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-num">
                          {sale.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="text-slate-800 font-medium line-clamp-2">
                          {productSummary}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold font-mono-num text-[#EF4A23]">
                          {formatBDT(sale.total)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getPaymentBadge(
                              sale.paymentType
                            )}`}
                          >
                            {sale.paymentType}
                          </span>
                          {sale.dueAmount > 0 && (
                            <span className="text-[10px] font-mono-num font-semibold text-red-600">
                              Due: {formatBDT(sale.dueAmount)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSaleCompleted(sale)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081621] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Invoice</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
