import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  CustomerOrder,
  OrderStatus,
  PAYMENT_TYPES,
  PaymentType,
  Sale,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../utils/format';

interface OrdersViewProps {
  onOpenInvoice: (sale: Sale) => void;
}

const STATUS_FILTERS: ('All' | OrderStatus)[] = [
  'All',
  'Pending',
  'Processing',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

export function OrdersView({ onOpenInvoice }: OrdersViewProps) {
  const {
    state,
    canViewFinancials,
    isSalesStaffOnly,
    isReadOnly,
    isFirebaseAdmin,
    accountRole,
    updateOrderStatus,
    deliverCustomerOrder,
    getApiAuthHeader,
    notify,
  } = useStore();
  const isAdminUser = isFirebaseAdmin || accountRole === 'Owner';
  const hideFinancials = !canViewFinancials;
  const orders = state.customerOrders ?? [];
  const { sales, settings } = state;

  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [search, setSearch] = useState('');

  // Confirm OTP Modal State
  const [confirmTarget, setConfirmTarget] = useState<CustomerOrder | null>(null);
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpMaskedPhone, setOtpMaskedPhone] = useState('');
  const [otpSmsConfigured, setOtpSmsConfigured] = useState(true);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);

  // Delivery Confirmation Modal State
  const [deliverTarget, setDeliverTarget] = useState<CustomerOrder | null>(null);
  const [paymentType, setPaymentType] = useState<PaymentType>('Cash');
  const [deliverTrxId, setDeliverTrxId] = useState('');
  const [deliverSenderPhone, setDeliverSenderPhone] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [deliveryChargeInput, setDeliveryChargeInput] = useState('0');
  const [paidNowInput, setPaidNowInput] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  // Courier Service Modal State (for Out for Delivery)
  const [courierTarget, setCourierTarget] = useState<CustomerOrder | null>(null);
  const [courierNameInput, setCourierNameInput] = useState('');
  const [courierAdvanceStatus, setCourierAdvanceStatus] = useState(false);

  const openCourierModal = (order: CustomerOrder, advanceToOutForDelivery: boolean) => {
    if (order.courierName && !isAdminUser) {
      notify('কুরিয়ার সার্ভিস একবার সিলেক্ট করার পর শুধু Admin পরিবর্তন করতে পারবেন।', 'error');
      return;
    }
    setCourierTarget(order);
    setCourierNameInput(order.courierName || '');
    setCourierAdvanceStatus(advanceToOutForDelivery);
  };

  const handleSaveCourier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courierTarget) return;
    if (courierTarget.courierName && !isAdminUser) {
      notify('কুরিয়ার সার্ভিস শুধু Admin পরিবর্তন করতে পারবেন।', 'error');
      setCourierTarget(null);
      return;
    }
    const cleanCourier = courierNameInput.trim().slice(0, 120);
    if (!cleanCourier) {
      notify('Please enter the courier service name.', 'error');
      return;
    }
    const nextStatus: OrderStatus = courierAdvanceStatus
      ? 'Out for Delivery'
      : courierTarget.status;
    updateOrderStatus(courierTarget.id, nextStatus, { courierName: cleanCourier });
    notify(
      courierAdvanceStatus
        ? `Order ${courierTarget.orderNumber} sent via ${cleanCourier}.`
        : `Courier updated to ${cleanCourier}.`,
      'success'
    );
    setCourierTarget(null);
    setCourierNameInput('');
    setCourierAdvanceStatus(false);
  };

  React.useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  const sendConfirmOtpRequest = async (order: CustomerOrder) => {
    setOtpSending(true);
    setOtpError('');
    try {
      const authHeader = await getApiAuthHeader();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader;
      }
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}/send-confirm-otp`,
        {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            customerPhone: order.customerPhone,
            orderNumber: order.orderNumber,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        smsConfigured?: boolean;
        smsSent?: boolean;
        maskedPhone?: string;
        cooldownSec?: number;
        retryAfterSec?: number;
        previewCode?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.retryAfterSec) setOtpCooldown(data.retryAfterSec);
        setOtpError(data.error || 'Could not send confirmation code.');
        return;
      }
      setOtpMaskedPhone(data.maskedPhone || order.customerPhone);
      setOtpSmsConfigured(Boolean(data.smsConfigured));
      setOtpPreviewCode(data.previewCode || null);
      setOtpCooldown(data.cooldownSec ?? 30);
      if (data.smsConfigured && data.smsSent) {
        notify(`Confirmation code sent to ${data.maskedPhone || order.customerPhone}`, 'success');
      }
    } catch {
      setOtpError('Network error while sending verification code.');
    } finally {
      setOtpSending(false);
    }
  };

  const openConfirmOtpModal = (order: CustomerOrder) => {
    setConfirmTarget(order);
    setOtpCodeInput('');
    setOtpError('');
    setOtpPreviewCode(null);
    setOtpMaskedPhone(order.customerPhone);
    void sendConfirmOtpRequest(order);
  };

  const handleVerifyConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    const cleanCode = otpCodeInput.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }
    setOtpVerifying(true);
    setOtpError('');
    try {
      const authHeader = await getApiAuthHeader();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader;
      }
      const res = await fetch(
        `/api/orders/${encodeURIComponent(confirmTarget.id)}/verify-confirm-otp`,
        {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ code: cleanCode }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        phoneConfirmedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.verified) {
        setOtpError(data.error || 'Invalid verification code.');
        return;
      }
      const nextStatus: OrderStatus =
        confirmTarget.status === 'Pending' ? 'Processing' : confirmTarget.status;
      updateOrderStatus(confirmTarget.id, nextStatus, {
        phoneConfirmed: true,
        phoneConfirmedAt: data.phoneConfirmedAt || new Date().toISOString(),
      });
      notify(`Order ${confirmTarget.orderNumber} confirmed!`, 'success');
      setConfirmTarget(null);
      setOtpCodeInput('');
      setOtpPreviewCode(null);
    } catch {
      setOtpError('Network error while verifying code.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const summary = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'Pending');
    const processing = orders.filter(
      (o) => o.status === 'Processing' || o.status === 'Out for Delivery'
    );
    const delivered = orders.filter((o) => o.status === 'Delivered');
    const cancelled = orders.filter((o) => o.status === 'Cancelled');
    const activeValue = [...pending, ...processing].reduce(
      (s, o) => s + o.total,
      0
    );
    return {
      pendingCount: pending.length,
      processingCount: processing.length,
      deliveredCount: delivered.length,
      cancelledCount: cancelled.length,
      activeValue,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'All' && o.status === 'Cancelled') return false;
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.transactionId || '').toLowerCase().includes(q) ||
        (o.senderPhone || '').toLowerCase().includes(q) ||
        (o.invoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const openDeliverModal = (order: CustomerOrder) => {
    const defDelivery = order.deliveryCharge ?? settings.defaultDeliveryCharge ?? 0;
    const itemSubtotal =
      order.subtotal ?? order.items.reduce((s, i) => s + i.lineTotal, 0);
    const totalAmt = Math.max(0, itemSubtotal - (order.discount ?? 0) + defDelivery);
    setDeliverTarget(order);
    setPaymentType(order.paymentMethod || 'Cash');
    setDeliverTrxId(order.transactionId || '');
    setDeliverSenderPhone(order.senderPhone || '');
    setDiscountInput(String(order.discount ?? 0));
    setDeliveryChargeInput(String(defDelivery));
    setPaidNowInput(
      String(
        order.paymentMethod === 'Cash' && (order.advanceAmount ?? 0) > 0
          ? order.advanceAmount ?? 0
          : totalAmt
      )
    );
    setDeliveryNotes('');
  };

  const findOrderSingleSale = (order: CustomerOrder): Sale | undefined => {
    return sales.find(
      (s) =>
        (order.saleId && s.id === order.saleId) ||
        (order.invoiceNumber && s.invoiceNumber === order.invoiceNumber) ||
        Boolean(s.notes && order.orderNumber && s.notes.includes(order.orderNumber))
    );
  };

  const handleConfirmDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverTarget) return;
    const discount = Math.max(0, Number(discountInput) || 0);
    const deliveryCharge = Math.max(0, Number(deliveryChargeInput) || 0);
    const paidNow = Math.max(0, Number(paidNowInput) || 0);

    const res = deliverCustomerOrder(deliverTarget.id, {
      paymentType,
      transactionId: deliverTrxId.trim() || undefined,
      senderPhone: deliverSenderPhone.trim() || undefined,
      discount,
      deliveryCharge,
      paidNow: paymentType === 'Due' ? paidNow : undefined,
      notes: deliveryNotes.trim() || undefined,
    });

    if (!res.ok) {
      notify(res.error, 'error');
      return;
    }

    setDeliverTarget(null);
    onOpenInvoice(res.sale);
  };

  return (
    <div className="space-y-6">
      {isSalesStaffOnly && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Sales Staff Mode:</strong> You can view customer orders and change order status (Accept &amp; Process, Out for Delivery, Cancel Order). Billing, delivery settlement, and payment edits are restricted.
        </div>
      )}
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#EF4A23] text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              {hideFinancials ? 'Customer Orders Management' : 'Customer Orders & Auto-Ledger'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {isSalesStaffOnly
                ? 'View incoming storefront orders and update fulfillment status.'
                : hideFinancials
                ? 'Process incoming storefront orders, verify payments, update stock, and generate customer invoices.'
                : 'New storefront orders appear here automatically. Marking an order as delivered updates inventory, creates an invoice, and syncs the customer ledger.'}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Pending Orders
          </p>
          <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">
            {summary.pendingCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Processing / Transit
          </p>
          <p className="text-2xl font-bold font-mono-num text-[#3749BB] mt-1">
            {summary.processingCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            {hideFinancials ? 'Delivered Orders' : 'Delivered (Auto-Synced)'}
          </p>
          <p className="text-2xl font-bold font-mono-num text-emerald-700 mt-1">
            {summary.deliveredCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Active Order Value
          </p>
          <p className="text-2xl font-bold font-mono-num text-[#EF4A23] mt-1">
            {formatBDT(summary.activeValue)}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#081621] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st === 'Cancelled' && summary.cancelledCount > 0
                ? `Cancelled (${summary.cancelledCount})`
                : st}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order #, Phone or TrxID..."
            className="w-full lg:w-72 pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
          />
        </div>
      </div>

      {/* Orders Table */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            No customer orders found
          </p>
          <p className="text-xs text-slate-500">
            {statusFilter === 'Cancelled'
              ? 'No cancelled orders.'
              : hideFinancials
              ? 'Orders placed from the storefront appear here for processing and delivery.'
              : 'Orders placed from the storefront appear here and sync automatically with your Account Ledger.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4 text-center">Confirm</th>
                  <th className="py-3 px-4 text-center">Courier Service</th>
                  <th className="py-3 px-4 text-center">Cancelled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredOrders.map((order) => {
                  const firstItem = order.items[0];
                  const extraCount = Math.max(0, order.items.length - 1);
                  const productSummary = firstItem
                    ? `${firstItem.productName} × ${firstItem.quantity}${extraCount > 0 ? ` (+${extraCount} more)` : ''}`
                    : '—';
                  const linkedSale = findOrderSingleSale(order);

                  return (
                    <tr
                      key={`tbl_${order.id}`}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-extrabold font-mono-num text-[#3749BB]">
                            {order.orderNumber}
                          </span>
                          {linkedSale && !isSalesStaffOnly && (
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(linkedSale)}
                              className="inline-flex items-center gap-1 text-[10px] font-mono-num font-semibold text-slate-600 hover:text-[#081621] hover:underline cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>{linkedSale.invoiceNumber}</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 whitespace-nowrap">
                          {order.customerName}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-num">
                          {order.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-[220px]">
                        <p className="text-slate-600 line-clamp-2">
                          {order.address || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <p className="text-slate-800 font-medium line-clamp-2">
                          {productSummary}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold font-mono-num text-[#EF4A23]">
                          {formatBDT(order.total)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {order.status === 'Cancelled' ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : order.status === 'Delivered' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Delivered
                          </span>
                        ) : order.status === 'Out for Delivery' ? (
                          isReadOnly || isSalesStaffOnly ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-purple-700 text-[11px] font-bold">
                              Out for Delivery
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openDeliverModal(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                              title="Click to mark as Delivered"
                            >
                              <span>Out for Delivery</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )
                        ) : order.status === 'Processing' ? (
                          isReadOnly ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold">
                              Processing
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCourierModal(order, true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                              title="Click to enter courier service & move to Out for Delivery"
                            >
                              <span>Processing</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )
                        ) : isReadOnly ? (
                          <span className="text-[11px] text-slate-400">Pending</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openConfirmOtpModal(order)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {order.courierName ? (
                          !isAdminUser || isReadOnly || order.status === 'Cancelled' ? (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold shadow-xs"
                              title="Locked — only Admin can change courier"
                            >
                              <Lock className="w-3 h-3 shrink-0 text-teal-100" />
                              <span className="max-w-[130px] truncate">{order.courierName}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCourierModal(order, false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shadow-xs cursor-pointer transition-colors"
                              title="Admin: click to change courier service"
                            >
                              <Truck className="w-3 h-3 shrink-0" />
                              <span className="max-w-[130px] truncate">{order.courierName}</span>
                            </button>
                          )
                        ) : !isReadOnly &&
                          (order.status === 'Processing' ||
                            order.status === 'Out for Delivery' ||
                            order.status === 'Delivered') ? (
                          <button
                            type="button"
                            onClick={() =>
                              openCourierModal(order, order.status === 'Processing')
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shadow-xs cursor-pointer transition-colors"
                          >
                            <Truck className="w-3 h-3 shrink-0" />
                            <span>+ Courier</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {order.status === 'Cancelled' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-600 text-[11px] font-bold">
                            Cancelled
                          </span>
                        ) : order.status === 'Delivered' || isReadOnly ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              updateOrderStatus(order.id, 'Cancelled');
                              notify(`Order ${order.orderNumber} cancelled & hidden.`, 'info');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                          >
                            Cancelled
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delivery & Auto-Ledger Settlement Modal */}
      {deliverTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDeliverTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-bold">
                  {hideFinancials
                    ? `Deliver & Invoice (${deliverTarget.orderNumber})`
                    : `Deliver & Auto-Process (${deliverTarget.orderNumber})`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDeliverTarget(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDelivery} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 space-y-1">
                <p className="font-bold">Confirming delivery will automatically:</p>
                <p>
                  {hideFinancials
                    ? '1) Deduct stock from inventory, and 2) Generate an official customer invoice.'
                    : '1) Deduct stock from inventory, 2) Generate an official invoice, and 3) Sync customer balance & net profit into Account Ledger.'}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                <span className="text-slate-600">
                  {deliverTarget.customerName} ({deliverTarget.customerPhone})
                </span>
                <span className="font-bold font-mono-num text-[#EF4A23]">
                  {formatBDT(deliverTarget.total)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentType}
                    onChange={(e) =>
                      setPaymentType(e.target.value as PaymentType)
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    {PAYMENT_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={deliverTarget.total}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={deliveryChargeInput}
                    onChange={(e) => setDeliveryChargeInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              {paymentType === 'Due' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Paid Now (৳) — remaining amount goes to Customer Due
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={Math.max(
                      0,
                      (deliverTarget.subtotal ??
                        deliverTarget.items.reduce((s, i) => s + i.lineTotal, 0)) -
                        (Number(discountInput) || 0) +
                        (Number(deliveryChargeInput) || 0)
                    )}
                    value={paidNowInput}
                    onChange={(e) => setPaidNowInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              )}

              {(paymentType === 'bKash' ||
                paymentType === 'Nagad' ||
                paymentType === 'Rocket' ||
                paymentType === 'Card') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className={paymentType === 'Card' ? 'sm:col-span-2' : ''}>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {paymentType === 'Card'
                        ? 'Card / Online Reference ID (TrxID)'
                        : `${paymentType} Transaction ID (TrxID)`}
                    </label>
                    <input
                      type="text"
                      value={deliverTrxId}
                      onChange={(e) => setDeliverTrxId(e.target.value)}
                      placeholder={
                        paymentType === 'Card'
                          ? 'e.g., REF-2026-84920'
                          : 'e.g., BK9X72LM4P'
                      }
                      className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                  {paymentType !== 'Card' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Sender Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={deliverSenderPhone}
                        onChange={(e) => setDeliverSenderPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Note (Optional)
                </label>
                <input
                  type="text"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="e.g., Delivered by rider / courier..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeliverTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  Confirm Delivery &amp; Sync Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Phone Confirmation Code (OTP) Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setConfirmTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-100" />
                <h4 className="text-sm font-bold">
                  Confirm Order ({confirmTarget.orderNumber})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="p-1 text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyConfirmOtp} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {confirmTarget.customerName}
                  </span>
                  <span className="font-extrabold font-mono-num text-[#EF4A23]">
                    {formatBDT(confirmTarget.total)}
                  </span>
                </div>
                <p className="text-slate-600 font-mono-num">
                  Phone: {otpMaskedPhone || confirmTarget.customerPhone}
                </p>
                {confirmTarget.address && (
                  <p className="text-slate-500 line-clamp-2">
                    {confirmTarget.address}
                  </p>
                )}
              </div>

              {otpSending ? (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Sending 6-digit verification code...</span>
                </div>
              ) : otpSmsConfigured ? (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  কাস্টমারের ফোন নাম্বারে (<strong>{otpMaskedPhone}</strong>) একটি ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি নিচে লিখে কনফার্ম করুন।
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                  <p className="font-bold">
                    লাইভ SMS গেটওয়ে এখনো যুক্ত করা হয়নি
                  </p>
                  <p className="leading-relaxed">
                    কাস্টমারের ফোনে সরাসরি SMS পাঠাতে Secrets-এ <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">SMS_PROVIDER</code>, <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">SMS_API_KEY</code> ও <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">SMS_SENDER_ID</code> সেট করুন।
                  </p>
                  {otpPreviewCode && (
                    <p className="pt-1 border-t border-amber-200/80">
                      এখন টেস্ট করার কোড:{' '}
                      <span className="inline-block px-2 py-0.5 rounded bg-white border border-amber-300 font-mono-num font-extrabold tracking-widest text-slate-900">
                        {otpPreviewCode}
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Verification Code (৬ সংখ্যার কোড)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otpCodeInput}
                  onChange={(e) => {
                    setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (otpError) setOtpError('');
                  }}
                  placeholder="• • • • • •"
                  className="w-full px-4 py-2.5 text-center text-xl font-extrabold font-mono-num tracking-[0.45em] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              {otpError && (
                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {otpError}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={otpSending || otpCooldown > 0}
                  onClick={() => void sendConfirmOtpRequest(confirmTarget)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${otpSending ? 'animate-spin' : ''}`} />
                  <span>
                    {otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Resend Code'}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={otpVerifying || otpCodeInput.length !== 6}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{otpVerifying ? 'Confirming...' : 'Verify & Confirm'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Courier Service Name Modal */}
      {courierTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setCourierTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-teal-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-teal-100" />
                <h4 className="text-sm font-bold">
                  {courierAdvanceStatus
                    ? `Out for Delivery (${courierTarget.orderNumber})`
                    : `Courier Service (${courierTarget.orderNumber})`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setCourierTarget(null)}
                className="p-1 text-teal-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCourier} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <p className="font-bold text-slate-900">{courierTarget.customerName}</p>
                <p className="text-slate-600 font-mono-num">{courierTarget.customerPhone}</p>
                {courierTarget.address && (
                  <p className="text-slate-500 line-clamp-2">{courierTarget.address}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Courier Service Name (কুরিয়ার সার্ভিসের নাম)
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={120}
                  value={courierNameInput}
                  onChange={(e) => setCourierNameInput(e.target.value)}
                  placeholder="যেমন: Steadfast, Pathao, Sundarban, RedX..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['Steadfast', 'Pathao', 'RedX', 'Sundarban', 'SA Paribahan', 'Own Rider'].map(
                    (name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setCourierNameInput(name)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                          courierNameInput === name
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-teal-50 hover:border-teal-300'
                        }`}
                      >
                        {name}
                      </button>
                    )
                  )}
                </div>
                {!courierTarget.courierName && (
                  <p className="mt-2 text-[11px] text-amber-700 font-medium">
                    সিলেক্ট করার পর শুধু Admin কুরিয়ার সার্ভিস পরিবর্তন করতে পারবেন।
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCourierTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>
                    {courierAdvanceStatus ? 'Save & Out for Delivery' : 'Save Courier'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
