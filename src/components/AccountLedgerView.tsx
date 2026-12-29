import React, { useMemo } from 'react';
import {
  BarChart3,
  ClipboardList,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { NavTab, Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../utils/format';
import { OrdersView } from './OrdersView';
import { CustomersDueView } from './CustomersDueView';
import { ReportsView } from './ReportsView';

export type AccountLedgerSubTab = 'account-ledger' | 'orders' | 'customers' | 'reports';

interface AccountLedgerViewProps {
  activeSubTab: AccountLedgerSubTab;
  onSelectSubTab: (tab: NavTab) => void;
  onOpenInvoice: (sale: Sale) => void;
}

export function AccountLedgerView({
  activeSubTab,
  onSelectSubTab,
  onOpenInvoice,
}: AccountLedgerViewProps) {
  const {
    state,
    adminRole,
    staffHasTab,
    canViewFinancials,
    isReadOnly,
    isSalesStaffOnly,
    updateOrderStatus,
    deliverCustomerOrder,
    notify,
  } = useStore();
  const canSeeTab = (tab: AccountLedgerSubTab) =>
    adminRole === 'owner' || staffHasTab(tab);
  const {
    sales,
    customers,
    purchases,
    duePayments,
    expenses = [],
    customerOrders = [],
  } = state;

  const accountsSummary = useMemo(() => {
    const totalSales = sales.reduce((sum, s) => sum + s.total, 0);
    const grossProfit = sales.reduce((sum, s) => sum + s.profit, 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalProfit = grossProfit - totalExpenses;
    const salesPaid = sales.reduce((sum, s) => sum + s.paidAmount, 0);
    const dueCollected = duePayments.reduce((sum, p) => sum + p.amount, 0);
    const totalReceived = salesPaid + dueCollected;
    const totalDue = customers.reduce((sum, c) => sum + c.totalDue, 0);
    const totalPurchaseCost = purchases.reduce((sum, p) => sum + p.totalCost, 0);
    return {
      totalSales,
      grossProfit,
      totalExpenses,
      totalProfit,
      totalReceived,
      totalDue,
      totalPurchaseCost,
    };
  }, [sales, customers, purchases, duePayments, expenses]);

  const ordersSummary = useMemo(() => {
    const activeOrders = customerOrders.filter(
      (o) =>
        o.status === 'Pending' ||
        o.status === 'Processing' ||
        o.status === 'Out for Delivery'
    );
    const deliveredOrders = customerOrders.filter((o) => o.status === 'Delivered');
    return {
      activeOrders,
      activeCount: activeOrders.length,
      activeTotal: activeOrders.reduce((sum, o) => sum + o.total, 0),
      deliveredCount: deliveredOrders.length,
      deliveredTotal: deliveredOrders.reduce((sum, o) => sum + o.total, 0),
    };
  }, [customerOrders]);

  const dueCustomersCount = useMemo(
    () => customers.filter((c) => c.totalDue > 0).length,
    [customers]
  );

  const subTabs: {
    id: AccountLedgerSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'account-ledger',
      label: 'Account Ledger',
      icon: Wallet,
    },
    {
      id: 'orders',
      label: 'Customer Orders',
      icon: ClipboardList,
      badge: ordersSummary.activeCount,
    },
    {
      id: 'customers',
      label: 'Customers & Due',
      icon: Users,
      badge: dueCustomersCount > 0 ? dueCustomersCount : undefined,
    },
    {
      id: 'reports',
      label: 'Reports & Accounts',
      icon: BarChart3,
    },
  ];

  const visibleSubTabs = subTabs.filter((tab) => canSeeTab(tab.id));

  return (
    <div className="space-y-5">
      {/* Compact Sub-Navigation Strip when inside a permitted sub-section */}
      {visibleSubTabs.length > 1 && activeSubTab !== 'account-ledger' && (
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-2.5">
          {visibleSubTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#081621] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#EF4A23] text-white text-[10px] font-bold font-mono-num">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Account Ledger View (Permitted Accounts) */}
      {canSeeTab('account-ledger') && activeSubTab === 'account-ledger' && (
        <div className="space-y-5">
          {/* Customer Orders, Customers & Due, Reports & Accounts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {canSeeTab('orders') && (
              <button
                type="button"
                onClick={() => onSelectSubTab('orders')}
                className="text-left bg-white border border-slate-200 hover:border-[#3749BB] rounded-xl p-4 transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">Customer Orders</p>
                  <p className="text-xs text-slate-500 mt-0.5">{customerOrders.length} total orders</p>
                  <p className="text-xs font-mono-num font-bold text-[#EF4A23] mt-2">
                    {ordersSummary.activeCount} active ({formatBDT(ordersSummary.activeTotal)})
                  </p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-amber-50 text-[#EF4A23] flex items-center justify-center shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
              </button>
            )}

            {canSeeTab('customers') && (
              <button
                type="button"
                onClick={() => onSelectSubTab('customers')}
                className="text-left bg-white border border-slate-200 hover:border-[#3749BB] rounded-xl p-4 transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">Customers &amp; Due</p>
                  <p className="text-xs text-slate-500 mt-0.5">{customers.length} customers</p>
                  <p className="text-xs font-mono-num font-bold text-red-600 mt-2">
                    Due: {formatBDT(accountsSummary.totalDue)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#3749BB] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
              </button>
            )}

            {canSeeTab('reports') && (
              <button
                type="button"
                onClick={() => onSelectSubTab('reports')}
                className="text-left bg-white border border-slate-200 hover:border-[#3749BB] rounded-xl p-4 transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">Reports &amp; Accounts</p>
                  <p className="text-xs text-slate-500 mt-0.5">{sales.length} invoices</p>
                  {canViewFinancials && (
                    <p className="text-xs font-mono-num font-bold text-emerald-700 mt-2">
                      Net Profit: {formatBDT(accountsSummary.totalProfit)}
                    </p>
                  )}
                </div>
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Orders & Delivery Auto-Sync */}
            <section className="lg:col-span-12 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#3749BB]" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Orders &amp; Delivery (Auto-Sync)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectSubTab('orders')}
                  className="text-xs font-bold text-[#3749BB] hover:underline cursor-pointer whitespace-nowrap"
                >
                  View All →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 border border-amber-200 px-3.5 py-2.5">
                  <p className="text-xs text-slate-500">
                    Active Orders ({ordersSummary.activeCount})
                  </p>
                  <p className="text-base font-mono-num font-bold text-amber-700 mt-1">
                    {formatBDT(ordersSummary.activeTotal)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 border border-emerald-200 px-3.5 py-2.5">
                  <p className="text-xs text-slate-500">
                    Delivered ({ordersSummary.deliveredCount})
                  </p>
                  <p className="text-base font-mono-num font-bold text-emerald-700 mt-1">
                    {formatBDT(ordersSummary.deliveredTotal)}
                  </p>
                </div>
              </div>

              {ordersSummary.activeOrders.length === 0 ? (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500 text-center">
                  New customer orders appear here and automatically update stock and ledger accounts on delivery.
                </div>
              ) : (
                <div className="space-y-2">
                  {ordersSummary.activeOrders.slice(0, 5).map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 truncate">
                            #{ord.orderNumber} · {ord.customerName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                              ord.status === 'Pending'
                                ? 'bg-amber-100 text-amber-800'
                                : ord.status === 'Processing'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                          {ord.customerPhone} · {ord.paymentMethod || 'Cash'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <span className="font-mono-num font-bold text-sm text-[#EF4A23]">
                          {formatBDT(ord.total)}
                        </span>
                        {!isReadOnly && (
                          <div className="flex items-center gap-1.5">
                            {ord.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => updateOrderStatus(ord.id, 'Processing')}
                                className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Process
                              </button>
                            )}
                            {!isSalesStaffOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = deliverCustomerOrder(ord.id, {
                                    paymentType: ord.paymentMethod || 'Cash',
                                  });
                                  if (!res.ok) {
                                    notify(res.error, 'error');
                                  }
                                }}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                title="Deliver ও একাউন্ট অটো-আপডেট করুন"
                              >
                                Deliver ✓
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {canSeeTab('orders') && activeSubTab === 'orders' && (
        <OrdersView onOpenInvoice={onOpenInvoice} />
      )}
      {canSeeTab('customers') && activeSubTab === 'customers' && (
        <CustomersDueView onOpenInvoice={onOpenInvoice} />
      )}
      {canSeeTab('reports') && activeSubTab === 'reports' && (
        <ReportsView onOpenInvoice={onOpenInvoice} />
      )}
    </div>
  );
}
