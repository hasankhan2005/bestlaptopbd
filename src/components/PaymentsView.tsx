import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Lock,
  Phone,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  CustomerOrder,
  MobileWalletAccountType,
  PaymentConfig,
  PaymentType,
  PaymentVerificationStatus,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { createDefaultPaymentConfig } from '../data/seedData';
import {
  formatBDT,
  formatDateTime,
  toLocalDateKey,
} from '../utils/format';
import {
  ExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';

type PaymentsTab =
  | 'methods'
  | 'accounts'
  | 'advance'
  | 'transactions'
  | 'verify'
  | 'gateway';

interface GatewayServerStatus {
  configured: boolean;
  enabled: boolean;
  provider: 'sslcommerz' | 'aamarpay' | 'shurjopay';
  storeIdMasked: string;
  hasStorePassword: boolean;
  updatedAt: string | null;
}

const METHOD_BADGE_CLASS: Record<PaymentType, string> = {
  Cash: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  bKash: 'bg-pink-50 text-[#D12053] border-pink-200',
  Nagad: 'bg-orange-50 text-[#EA580C] border-orange-200',
  Rocket: 'bg-purple-50 text-[#7C3AED] border-purple-200',
  Card: 'bg-blue-50 text-[#3749BB] border-blue-200',
  Due: 'bg-amber-50 text-amber-800 border-amber-200',
};

const STATUS_BADGE_CLASS: Record<PaymentVerificationStatus, string> = {
  Pending: 'bg-amber-100 text-amber-800 border-amber-200',
  Verified: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Rejected: 'bg-red-100 text-red-700 border-red-200',
};

function getOrderPaymentStatus(order: CustomerOrder): PaymentVerificationStatus {
  if (order.paymentStatus === 'Verified') return 'Verified';
  if (order.paymentStatus === 'Rejected') return 'Rejected';
  if (order.isPaid) return 'Verified';
  return 'Pending';
}

function getOrderPaymentDisplayAmount(order: CustomerOrder): number {
  if (typeof order.paymentAmount === 'number' && Number.isFinite(order.paymentAmount)) {
    return Math.max(0, Math.round(order.paymentAmount));
  }
  if (
    order.paymentMethod === 'Cash' &&
    typeof order.advanceAmount === 'number' &&
    order.advanceAmount > 0
  ) {
    return Math.max(0, Math.round(order.advanceAmount));
  }
  return Math.max(0, Math.round(order.total));
}

function getDateKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return toLocalDateKey(trimmed);
}

function buildWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return `88${digits}`;
  return digits;
}

export function PaymentsView({
  onOpenOrdersTab,
}: {
  onOpenOrdersTab?: () => void;
}) {
  const {
    state,
    accountRole,
    updatePaymentConfig,
    verifyOrderPayment,
    rejectOrderPayment,
    getApiAuthHeader,
    notify,
  } = useStore();

  const canManagePayments = accountRole === 'Owner' || accountRole === 'Manager';

  const initialConfig = useMemo(
    () => state.settings.paymentConfig ?? createDefaultPaymentConfig(state.settings),
    [state.settings]
  );

  const [activeTab, setActiveTab] = useState<PaymentsTab>('methods');
  const [draftConfig, setDraftConfig] = useState<PaymentConfig>(initialConfig);
  const [isDirty, setIsDirty] = useState(false);

  // Transactions Filters
  const [txDateFrom, setTxDateFrom] = useState('');
  const [txDateTo, setTxDateTo] = useState('');
  const [txMethodFilter, setTxMethodFilter] = useState<'All' | PaymentType>('All');
  const [txStatusFilter, setTxStatusFilter] = useState<'All' | PaymentVerificationStatus>('All');
  const [txSearch, setTxSearch] = useState('');
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);

  // Verify Tab Search & Last Rejected Contact Prompt
  const [verifySearch, setVerifySearch] = useState('');
  const [lastRejectedOrder, setLastRejectedOrder] = useState<CustomerOrder | null>(null);

  // Server Gateway Status (read-only status from server; fields remain disabled until gateway connected)
  const [gatewayStatus, setGatewayStatus] = useState<GatewayServerStatus | null>(null);
  const [gatewayLoading, setGatewayLoading] = useState(false);

  useEffect(() => {
    if (!isDirty) {
      setDraftConfig(initialConfig);
    }
  }, [initialConfig, isDirty]);

  useEffect(() => {
    if (!canManagePayments || activeTab !== 'gateway') return;
    let cancelled = false;
    const loadGatewayStatus = async () => {
      setGatewayLoading(true);
      try {
        const token = await getApiAuthHeader();
        const headers: Record<string, string> = { 'X-Requested-With': 'BestLaptopBD' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/admin/payment-gateway/status', {
          credentials: 'include',
          headers,
        });
        if (!res.ok) return;
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          gateway?: GatewayServerStatus;
        };
        if (!cancelled && json.ok && json.gateway) {
          setGatewayStatus(json.gateway);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!cancelled) setGatewayLoading(false);
      }
    };
    void loadGatewayStatus();
    return () => {
      cancelled = true;
    };
  }, [canManagePayments, activeTab, getApiAuthHeader]);

  const orders = state.customerOrders ?? [];

  const paymentSummary = useMemo(() => {
    let pendingCount = 0;
    let pendingAmount = 0;
    let verifiedCount = 0;
    let verifiedAmount = 0;
    let rejectedCount = 0;
    let rejectedAmount = 0;

    for (const order of orders) {
      const st = getOrderPaymentStatus(order);
      const amt = getOrderPaymentDisplayAmount(order);
      if (st === 'Pending') {
        pendingCount += 1;
        pendingAmount += amt;
      } else if (st === 'Verified') {
        verifiedCount += 1;
        verifiedAmount += amt;
      } else {
        rejectedCount += 1;
        rejectedAmount += amt;
      }
    }
    return {
      totalCount: orders.length,
      pendingCount,
      pendingAmount,
      verifiedCount,
      verifiedAmount,
      rejectedCount,
      rejectedAmount,
    };
  }, [orders]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return orders
      .filter((order) => {
        const dateKey = getDateKey(order.date);
        if (txDateFrom && dateKey < txDateFrom) return false;
        if (txDateTo && dateKey > txDateTo) return false;
        const method: PaymentType = order.paymentMethod || 'Cash';
        if (txMethodFilter !== 'All' && method !== txMethodFilter) return false;
        const status = getOrderPaymentStatus(order);
        if (txStatusFilter !== 'All' && status !== txStatusFilter) return false;
        if (q) {
          const hay = [
            order.orderNumber,
            order.customerName,
            order.customerPhone,
            order.transactionId || '',
            order.senderPhone || '',
            method,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [orders, txDateFrom, txDateTo, txMethodFilter, txStatusFilter, txSearch]);

  const filteredTransactionsTotal = useMemo(
    () =>
      filteredTransactions.reduce(
        (sum, ord) => sum + getOrderPaymentDisplayAmount(ord),
        0
      ),
    [filteredTransactions]
  );

  const pendingVerificationOrders = useMemo(() => {
    const q = verifySearch.trim().toLowerCase();
    return orders
      .filter((order) => {
        if (getOrderPaymentStatus(order) !== 'Pending') return false;
        if (!q) return true;
        return (
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          (order.transactionId || '').toLowerCase().includes(q) ||
          (order.senderPhone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [orders, verifySearch]);

  const recentlyHandledOrders = useMemo(
    () =>
      orders
        .filter((o) => getOrderPaymentStatus(o) !== 'Pending')
        .sort(
          (a, b) =>
            new Date(
              b.paymentVerifiedAt || b.paymentRejectedAt || b.date
            ).getTime() -
            new Date(
              a.paymentVerifiedAt || a.paymentRejectedAt || a.date
            ).getTime()
        )
        .slice(0, 12),
    [orders]
  );

  if (!canManagePayments) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white border border-red-200 rounded-xl p-6 text-center space-y-3 shadow-sm">
        <ShieldAlert className="w-9 h-9 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500">
          Only Owner and Manager roles can view or manage Payments and verification controls.
        </p>
      </div>
    );
  }

  const handleToggleMethod = (key: keyof PaymentConfig['methods']) => {
    setDraftConfig((prev) => {
      const nextValue = !prev.methods[key];
      const nextMethods = {
        ...prev.methods,
        [key]: nextValue,
      };
      const anyActive =
        nextMethods.cod ||
        nextMethods.bKash ||
        nextMethods.nagad ||
        nextMethods.rocket ||
        nextMethods.card;
      if (!anyActive) {
        notify('At least one checkout payment method must stay enabled.', 'error');
        return prev;
      }
      setIsDirty(true);
      return {
        ...prev,
        methods: nextMethods,
        gatewayConnected: key === 'card' ? nextValue : prev.gatewayConnected,
      };
    });
  };

  const handleAccountFieldChange = (
    wallet: 'bKash' | 'Nagad' | 'Rocket',
    patch: Partial<{
      accountNumber: string;
      accountType: MobileWalletAccountType;
      instructions: string;
    }>
  ) => {
    setIsDirty(true);
    setDraftConfig((prev) => ({
      ...prev,
      accounts: {
        ...prev.accounts,
        [wallet]: {
          ...prev.accounts[wallet],
          ...patch,
        },
      },
    }));
  };

  const handleAdvanceChange = (
    patch: Partial<PaymentConfig['advancePayment']>
  ) => {
    setIsDirty(true);
    setDraftConfig((prev) => ({
      ...prev,
      advancePayment: {
        ...prev.advancePayment,
        ...patch,
      },
    }));
  };

  const handleSavePaymentConfig = (sectionLabel: string) => {
    const anyActive =
      draftConfig.methods.cod ||
      draftConfig.methods.bKash ||
      draftConfig.methods.nagad ||
      draftConfig.methods.rocket ||
      draftConfig.methods.card;
    if (!anyActive) {
      notify('Keep at least one checkout payment method enabled.', 'error');
      return;
    }

    const sanitizedAdvanceValue =
      draftConfig.advancePayment.type === 'percent'
        ? Math.min(100, Math.max(0, Math.round(Number(draftConfig.advancePayment.value) || 0)))
        : Math.max(0, Math.round(Number(draftConfig.advancePayment.value) || 0));

    updatePaymentConfig({
      methods: {
        ...draftConfig.methods,
      },
      accounts: draftConfig.accounts,
      advancePayment: {
        ...draftConfig.advancePayment,
        value: sanitizedAdvanceValue,
      },
      gatewayConnected: draftConfig.methods.card,
    });
    setIsDirty(false);
    notify(`${sectionLabel} saved successfully.`, 'success');
  };

  const buildTransactionsDataset = (): ExportDataset => {
    const filterNotes: string[] = [];
    if (txDateFrom || txDateTo) {
      filterNotes.push(`Date: ${txDateFrom || 'Start'} to ${txDateTo || 'Today'}`);
    }
    if (txMethodFilter !== 'All') filterNotes.push(`Method: ${txMethodFilter}`);
    if (txStatusFilter !== 'All') filterNotes.push(`Status: ${txStatusFilter}`);
    if (txSearch.trim()) filterNotes.push(`Search: "${txSearch.trim()}"`);

    return {
      optionId: 'orders',
      title: 'Payment Transactions Report',
      subtitle:
        filterNotes.length > 0 ? filterNotes.join(' · ') : 'All Customer Order Payments',
      filenameBase: 'payment-transactions',
      orientation: 'landscape',
      summaryMetrics: [
        { label: 'Transactions', value: String(filteredTransactions.length) },
        { label: 'Total Amount', value: formatBDT(filteredTransactionsTotal) },
        {
          label: 'Verified',
          value: `${paymentSummary.verifiedCount} (${formatBDT(paymentSummary.verifiedAmount)})`,
        },
        {
          label: 'Pending',
          value: `${paymentSummary.pendingCount} (${formatBDT(paymentSummary.pendingAmount)})`,
        },
      ],
      columns: [
        { header: 'Date', align: 'left', widthWeight: 1.5 },
        { header: 'Order #', align: 'left', widthWeight: 1.1 },
        { header: 'Customer', align: 'left', widthWeight: 1.6 },
        { header: 'Phone', align: 'left', widthWeight: 1.1 },
        { header: 'Method', align: 'left', widthWeight: 0.9 },
        { header: 'Transaction ID', align: 'left', widthWeight: 1.3 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.1 },
        { header: 'Remaining Due (BDT)', align: 'right', widthWeight: 1.1 },
        { header: 'Status', align: 'left', widthWeight: 0.9 },
      ],
      rows: filteredTransactions.map((order) => [
        formatDateTime(order.date),
        order.orderNumber,
        order.customerName,
        order.customerPhone,
        order.paymentMethod || 'Cash',
        order.transactionId || '—',
        getOrderPaymentDisplayAmount(order),
        order.remainingDue ?? 0,
        getOrderPaymentStatus(order),
      ]),
      totalsRow: [
        'Total',
        `${filteredTransactions.length} rows`,
        '',
        '',
        '',
        '',
        filteredTransactionsTotal,
        filteredTransactions.reduce((s, o) => s + (o.remainingDue ?? 0), 0),
        '',
      ],
    };
  };

  const handleExportExcel = () => {
    if (filteredTransactions.length === 0) {
      notify('No matching transactions to export.', 'info');
      return;
    }
    setExportingType('excel');
    try {
      const fileName = exportDatasetToExcel(buildTransactionsDataset(), state.settings);
      notify(`Exported ${fileName}`, 'success');
    } catch {
      notify('Could not generate Excel export.', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPdf = async () => {
    if (filteredTransactions.length === 0) {
      notify('No matching transactions to export.', 'info');
      return;
    }
    setExportingType('pdf');
    try {
      const fileName = await exportDatasetToPdf(buildTransactionsDataset(), state.settings);
      notify(`Downloaded ${fileName}`, 'success');
    } catch {
      notify('Could not generate PDF export.', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const sampleCodOrderTotal = 50000;
  const previewAdvanceAmount = draftConfig.advancePayment.enabled
    ? draftConfig.advancePayment.type === 'percent'
      ? Math.min(
          sampleCodOrderTotal,
          Math.round(
            (sampleCodOrderTotal * Math.min(100, Math.max(0, draftConfig.advancePayment.value))) /
              100
          )
        )
      : Math.min(
          sampleCodOrderTotal,
          Math.max(0, Math.round(draftConfig.advancePayment.value))
        )
    : 0;
  const previewRemainingDue = Math.max(0, sampleCodOrderTotal - previewAdvanceAmount);

  const tabs: {
    id: PaymentsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'methods', label: 'Methods', icon: SlidersHorizontal },
    { id: 'accounts', label: 'Account Numbers', icon: Smartphone },
    { id: 'advance', label: 'Advance Payment', icon: Banknote },
    {
      id: 'transactions',
      label: 'Transactions',
      icon: FileText,
      badge: paymentSummary.totalCount > 0 ? paymentSummary.totalCount : undefined,
    },
    {
      id: 'verify',
      label: 'Verify',
      icon: ShieldCheck,
      badge: paymentSummary.pendingCount > 0 ? paymentSummary.pendingCount : undefined,
    },
    { id: 'gateway', label: 'Gateway', icon: KeyRound },
  ];

  const methodCards: {
    key: keyof PaymentConfig['methods'];
    title: string;
    subtitle: string;
    accentClass: string;
    disabled?: boolean;
  }[] = [
    {
      key: 'cod',
      title: 'Cash on Delivery (COD)',
      subtitle: 'Allow customers to pay cash when the order arrives.',
      accentClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      key: 'bKash',
      title: 'bKash',
      subtitle: 'Manual Send Money / Merchant payment with TrxID verification.',
      accentClass: 'text-[#D12053] bg-pink-50 border-pink-200',
    },
    {
      key: 'nagad',
      title: 'Nagad',
      subtitle: 'Manual Send Money / Merchant payment with TrxID verification.',
      accentClass: 'text-[#EA580C] bg-orange-50 border-orange-200',
    },
    {
      key: 'rocket',
      title: 'Rocket',
      subtitle: 'Dutch-Bangla Rocket wallet payment with TrxID verification.',
      accentClass: 'text-[#7C3AED] bg-purple-50 border-purple-200',
    },
    {
      key: 'card',
      title: 'Card / Online Gateway',
      subtitle: 'Visa, Mastercard, Nexus cards & online payment with TrxID / Reference ID.',
      accentClass: 'text-[#3749BB] bg-blue-50 border-blue-200',
    },
  ];

  const walletMeta: {
    key: 'bKash' | 'Nagad' | 'Rocket';
    title: string;
    colorClass: string;
    badgeClass: string;
  }[] = [
    {
      key: 'bKash',
      title: 'bKash Account',
      colorClass: 'text-[#D12053]',
      badgeClass: 'bg-pink-50 text-[#D12053] border-pink-200',
    },
    {
      key: 'Nagad',
      title: 'Nagad Account',
      colorClass: 'text-[#EA580C]',
      badgeClass: 'bg-orange-50 text-[#EA580C] border-orange-200',
    },
    {
      key: 'Rocket',
      title: 'Rocket Account',
      colorClass: 'text-[#7C3AED]',
      badgeClass: 'bg-purple-50 text-[#7C3AED] border-purple-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#081621] text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-[#EF4A23]" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Payments &amp; Checkout Controls
              </h1>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                Owner &amp; Manager
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Enable storefront payment methods, configure bKash/Nagad/Rocket accounts, set COD advance rules, and verify payments.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {paymentSummary.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('verify')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-700" />
              <span className="tabular-nums">
                {paymentSummary.pendingCount} Pending Verification
              </span>
            </button>
          )}
          {onOpenOrdersTab && (
            <button
              type="button"
              onClick={onOpenOrdersTab}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <span>View Orders</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Verified Payments</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-emerald-700 mt-1">
            {formatBDT(paymentSummary.verifiedAmount)}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num mt-0.5">
            {paymentSummary.verifiedCount} orders verified
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Pending Review</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-amber-600 mt-1">
            {formatBDT(paymentSummary.pendingAmount)}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num mt-0.5">
            {paymentSummary.pendingCount} awaiting verification
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Rejected</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-red-600 mt-1">
            {formatBDT(paymentSummary.rejectedAmount)}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num mt-0.5">
            {paymentSummary.rejectedCount} rejected payments
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Active Methods</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-[#3749BB] mt-1">
            {[
              initialConfig.methods.cod,
              initialConfig.methods.bKash,
              initialConfig.methods.nagad,
              initialConfig.methods.rocket,
              initialConfig.methods.card,
            ].filter(Boolean).length}
            <span className="text-xs font-medium text-slate-400 ml-1">/ 5</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {initialConfig.advancePayment.enabled
              ? `COD Advance: ${
                  initialConfig.advancePayment.type === 'percent'
                    ? `${initialConfig.advancePayment.value}%`
                    : formatBDT(initialConfig.advancePayment.value)
                }`
              : 'COD Advance: Off'}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#081621] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono-num ${
                    tab.id === 'verify'
                      ? 'bg-[#EF4A23] text-white'
                      : isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: METHODS */}
      {activeTab === 'methods' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Checkout Payment Methods
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only enabled methods appear to customers on the storefront checkout page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSavePaymentConfig('Payment methods')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Methods</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {methodCards.map((item) => {
              const checked = draftConfig.methods[item.key];
              const isCardDisabled = Boolean(item.disabled);
              return (
                <div
                  key={item.key}
                  className={`p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                    isCardDisabled
                      ? 'bg-slate-50 border-slate-200 opacity-85'
                      : checked
                      ? 'bg-white border-slate-300'
                      : 'bg-slate-50/60 border-slate-200'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${item.accentClass}`}
                      >
                        {item.title}
                      </span>
                      {isCardDisabled ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                          <Lock className="w-3 h-3" />
                          <span>Gateway Required</span>
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-bold ${
                            checked ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {checked ? 'Enabled at Checkout' : 'Hidden'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={`Toggle ${item.title}`}
                    disabled={isCardDisabled}
                    onClick={() => handleToggleMethod(item.key)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      isCardDisabled
                        ? 'bg-slate-300 cursor-not-allowed'
                        : checked
                        ? 'bg-emerald-600 cursor-pointer'
                        : 'bg-slate-300 cursor-pointer'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: ACCOUNT NUMBERS */}
      {activeTab === 'accounts' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Mobile Wallet Account Numbers &amp; Instructions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure receiving numbers, account types (Personal or Merchant), and step-by-step instructions shown to customers at checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSavePaymentConfig('Account numbers')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Accounts</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {walletMeta.map((wallet) => {
              const cfg = draftConfig.accounts[wallet.key];
              const isEnabled =
                wallet.key === 'Nagad'
                  ? draftConfig.methods.nagad
                  : wallet.key === 'Rocket'
                  ? draftConfig.methods.rocket
                  : draftConfig.methods.bKash;
              return (
                <div
                  key={wallet.key}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded border text-xs font-bold ${wallet.badgeClass}`}
                    >
                      {wallet.title}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        isEnabled ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {isEnabled ? 'Active' : 'Disabled in Methods'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Account Number
                    </label>
                    <input
                      type="tel"
                      value={cfg.accountNumber}
                      onChange={(e) =>
                        handleAccountFieldChange(wallet.key, {
                          accountNumber: e.target.value,
                        })
                      }
                      placeholder="017XX-XXXXXX"
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Account Type
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['Personal', 'Merchant'] as MobileWalletAccountType[]).map(
                        (typeOpt) => (
                          <button
                            key={typeOpt}
                            type="button"
                            onClick={() =>
                              handleAccountFieldChange(wallet.key, {
                                accountType: typeOpt,
                              })
                            }
                            className={`py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                              cfg.accountType === typeOpt
                                ? 'bg-[#081621] text-white border-[#081621]'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {typeOpt}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Customer Payment Instructions
                    </label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={cfg.instructions}
                      onChange={(e) =>
                        handleAccountFieldChange(wallet.key, {
                          instructions: e.target.value,
                        })
                      }
                      placeholder={`Instructions shown to customer when selecting ${wallet.key}...`}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: ADVANCE PAYMENT */}
      {activeTab === 'advance' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cash on Delivery (COD) Advance Payment Rule
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Require an advance payment for COD orders and show the exact remaining due at checkout and on order records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSavePaymentConfig('Advance payment setting')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Advance Rule</span>
            </button>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Require Advance Payment for COD Orders
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Customers choosing Cash on Delivery will be asked to pay the advance amount and submit their TrxID.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={draftConfig.advancePayment.enabled}
                aria-label="Toggle COD advance payment requirement"
                onClick={() =>
                  handleAdvanceChange({
                    enabled: !draftConfig.advancePayment.enabled,
                  })
                }
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer ${
                  draftConfig.advancePayment.enabled
                    ? 'bg-emerald-600'
                    : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    draftConfig.advancePayment.enabled
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
              <span className="text-xs font-bold w-8 text-slate-700">
                {draftConfig.advancePayment.enabled ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Advance Calculation Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdvanceChange({ type: 'fixed' })}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                      draftConfig.advancePayment.type === 'fixed'
                        ? 'bg-[#081621] text-white border-[#081621]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Fixed Amount (৳)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdvanceChange({ type: 'percent' })}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                      draftConfig.advancePayment.type === 'percent'
                        ? 'bg-[#081621] text-white border-[#081621]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Percentage (%)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {draftConfig.advancePayment.type === 'percent'
                    ? 'Advance Percentage (%)'
                    : 'Fixed Advance Amount (BDT ৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={draftConfig.advancePayment.type === 'percent' ? 100 : undefined}
                  value={draftConfig.advancePayment.value}
                  onChange={(e) =>
                    handleAdvanceChange({
                      value: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {draftConfig.advancePayment.type === 'percent'
                    ? 'Capped automatically between 0% and 100% of the order grand total.'
                    : 'Capped automatically if an order total is lower than the fixed amount.'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  Checkout Preview (Sample Order {formatBDT(sampleCodOrderTotal)})
                </p>
                <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-[#3749BB] text-[10px] font-bold">
                  {draftConfig.advancePayment.enabled ? 'Advance Active' : 'No Advance'}
                </span>
              </div>

              <div className="bg-white border border-blue-100 rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Sample Order Total</span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {formatBDT(sampleCodOrderTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Advance Payable Now</span>
                  <span className="font-mono-num font-bold text-[#3749BB]">
                    {formatBDT(previewAdvanceAmount)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="font-bold text-slate-800">Remaining Due on Delivery</span>
                  <span className="font-mono-num font-extrabold text-[#EF4A23]">
                    {formatBDT(previewRemainingDue)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                All Payment Transactions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Filter payments by date range, payment method, and verification status or export to Excel / PDF.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingType === 'excel' ? 'Exporting...' : 'Export Excel'}</span>
              </button>
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() => void handleExportPdf()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#081621] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5 text-[#EF4A23]" />
                <span>{exportingType === 'pdf' ? 'Generating...' : 'Export PDF'}</span>
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                From Date
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={txDateFrom}
                  onChange={(e) => setTxDateFrom(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                To Date
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={txDateTo}
                  onChange={(e) => setTxDateTo(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Payment Method
              </label>
              <select
                value={txMethodFilter}
                onChange={(e) => setTxMethodFilter(e.target.value as 'All' | PaymentType)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="All">All Methods</option>
                <option value="Cash">Cash / COD</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Rocket">Rocket</option>
                <option value="Card">Card</option>
                <option value="Due">Due</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Status
              </label>
              <select
                value={txStatusFilter}
                onChange={(e) =>
                  setTxStatusFilter(e.target.value as 'All' | PaymentVerificationStatus)
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Verified">Verified</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Search
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Order #, Customer, TrxID..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Summary Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
            <span className="text-slate-600">
              Showing <strong className="font-mono-num text-slate-900">{filteredTransactions.length}</strong> payment records
            </span>
            <span className="font-semibold text-slate-700">
              Filtered Total:{' '}
              <strong className="font-mono-num text-[#3749BB]">
                {formatBDT(filteredTransactionsTotal)}
              </strong>
            </span>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="p-10 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
              <Wallet className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No transactions found</p>
              <p className="text-xs text-slate-500">
                Customer storefront payments will appear here as orders are placed.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Order #</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Method</th>
                      <th className="py-2.5 px-3">Transaction ID</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredTransactions.map((order) => {
                      const method: PaymentType = order.paymentMethod || 'Cash';
                      const status = getOrderPaymentStatus(order);
                      const amount = getOrderPaymentDisplayAmount(order);
                      return (
                        <tr key={order.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(order.date)}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num font-bold text-[#3749BB] whitespace-nowrap">
                            {order.orderNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-slate-900">{order.customerName}</p>
                            <p className="text-[11px] text-slate-500 font-mono-num">
                              {order.customerPhone}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold ${METHOD_BADGE_CLASS[method]}`}
                            >
                              {method}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-slate-700">
                            {order.transactionId ? (
                              <div>
                                <p className="font-bold">{order.transactionId}</p>
                                {order.senderPhone && (
                                  <p className="text-[10px] text-slate-500">
                                    Sender: {order.senderPhone}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <p className="font-mono-num font-bold text-slate-900">
                              {formatBDT(amount)}
                            </p>
                            {typeof order.remainingDue === 'number' && order.remainingDue > 0 && (
                              <p className="text-[10px] font-mono-num text-[#EF4A23] font-semibold">
                                Due: {formatBDT(order.remainingDue)}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold ${STATUS_BADGE_CLASS[status]}`}
                            >
                              {status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-2.5">
                {filteredTransactions.map((order) => {
                  const method: PaymentType = order.paymentMethod || 'Cash';
                  const status = getOrderPaymentStatus(order);
                  const amount = getOrderPaymentDisplayAmount(order);
                  return (
                    <div
                      key={order.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-extrabold text-[#3749BB]">
                          {order.orderNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${STATUS_BADGE_CLASS[status]}`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">{order.customerName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {order.customerPhone}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono-num font-extrabold text-slate-900">
                            {formatBDT(amount)}
                          </p>
                          {typeof order.remainingDue === 'number' && order.remainingDue > 0 && (
                            <p className="text-[10px] font-mono-num text-[#EF4A23]">
                              Due: {formatBDT(order.remainingDue)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded border font-bold ${METHOD_BADGE_CLASS[method]}`}
                        >
                          {method}
                        </span>
                        <span className="font-mono-num text-slate-600">
                          {order.transactionId ? `TrxID: ${order.transactionId}` : formatDateTime(order.date)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 5: VERIFY */}
      {activeTab === 'verify' && (
        <div className="space-y-4">
          {lastRejectedOrder && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs text-red-900 space-y-0.5">
                  <p className="font-bold">
                    Payment Rejected for #{lastRejectedOrder.orderNumber} — Please contact customer
                  </p>
                  <p>
                    Customer: <strong>{lastRejectedOrder.customerName}</strong> (
                    <span className="font-mono-num">{lastRejectedOrder.customerPhone}</span>)
                    {lastRejectedOrder.transactionId
                      ? ` · TrxID: ${lastRejectedOrder.transactionId}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={`tel:${lastRejectedOrder.customerPhone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Customer</span>
                </a>
                <a
                  href={`https://wa.me/${buildWhatsAppDigits(lastRejectedOrder.customerPhone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pending Payment Verification ({pendingVerificationOrders.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify confirmed bKash/Nagad/Rocket or COD advance payments to mark orders as Paid, or reject invalid TrxID submissions.
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={verifySearch}
                  onChange={(e) => setVerifySearch(e.target.value)}
                  placeholder="Search Order #, Phone, TrxID..."
                  className="w-full sm:w-64 pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>

            {pendingVerificationOrders.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  All caught up — no pending payments
                </p>
                <p className="text-xs text-slate-500">
                  New online or COD advance orders awaiting verification will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingVerificationOrders.map((order) => {
                  const method: PaymentType = order.paymentMethod || 'Cash';
                  const payAmt = getOrderPaymentDisplayAmount(order);
                  return (
                    <div
                      key={order.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 text-xs min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold font-mono-num text-[#3749BB]">
                            {order.orderNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold ${METHOD_BADGE_CLASS[method]}`}
                          >
                            {method}
                          </span>
                          <span className="px-2 py-0.5 rounded-full border text-[11px] font-bold bg-amber-100 text-amber-800 border-amber-200">
                            Pending
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {formatDateTime(order.date)}
                          </span>
                        </div>

                        <p className="font-bold text-slate-900 text-sm">
                          {order.customerName}{' '}
                          <span className="font-mono-num text-xs font-medium text-slate-600">
                            ({order.customerPhone})
                          </span>
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-slate-700">
                          <span>
                            Payable Now:{' '}
                            <strong className="font-mono-num text-[#EF4A23]">
                              {formatBDT(payAmt)}
                            </strong>
                          </span>
                          {order.total !== payAmt && (
                            <span>
                              Order Total:{' '}
                              <strong className="font-mono-num text-slate-900">
                                {formatBDT(order.total)}
                              </strong>
                            </span>
                          )}
                          {typeof order.remainingDue === 'number' && order.remainingDue > 0 && (
                            <span>
                              Remaining COD Due:{' '}
                              <strong className="font-mono-num text-amber-800">
                                {formatBDT(order.remainingDue)}
                              </strong>
                            </span>
                          )}
                        </div>

                        {(order.transactionId || order.senderPhone) && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {order.transactionId && (
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono-num font-bold text-slate-800">
                                TrxID: {order.transactionId}
                              </span>
                            )}
                            {order.senderPhone && (
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono-num text-slate-700">
                                Sender: {order.senderPhone}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => verifyOrderPayment(order.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            rejectOrderPayment(order.id);
                            setLastRejectedOrder(order);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-700 text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {recentlyHandledOrders.length > 0 && (
              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Recent Verification Decisions
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {recentlyHandledOrders.map((order) => {
                    const status = getOrderPaymentStatus(order);
                    return (
                      <div
                        key={order.id}
                        className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-slate-900">
                              {order.orderNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_BADGE_CLASS[status]}`}
                            >
                              {status}
                            </span>
                          </div>
                          <p className="text-slate-600 truncate mt-0.5">
                            {order.customerName} · {order.customerPhone}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono-num font-bold text-slate-900">
                            {formatBDT(getOrderPaymentDisplayAmount(order))}
                          </p>
                          {status === 'Rejected' && (
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Contact</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: GATEWAY */}
      {activeTab === 'gateway' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-start gap-2.5">
              <CreditCard className="w-5 h-5 text-[#3749BB] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Online Payment Gateway (Server-Side Only)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gateway Store ID and Store Password are stored strictly on the backend server and never saved in frontend state or browser storage.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Manual Card Active</span>
            </span>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Card / Online Gateway Enabled at Checkout</p>
              <p className="mt-0.5 leading-relaxed">
                Customers can now choose Card / Online Gateway at checkout and submit their payment Reference ID / TrxID for verification. Automated redirect gateway credentials (SSLCommerz / aamarPay / ShurjoPay) remain strictly server-side only.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Redirect API Status:{' '}
                <strong className="text-slate-900">
                  {gatewayLoading
                    ? 'Checking server...'
                    : gatewayStatus?.configured
                    ? `Configured (${gatewayStatus.storeIdMasked})`
                    : 'Manual Reference Mode Active'}
                </strong>
              </span>
              <span className="text-[11px] text-slate-500">
                Credentials never leave the server API
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 opacity-75">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gateway Provider
                </label>
                <select
                  disabled
                  value={gatewayStatus?.provider || 'sslcommerz'}
                  aria-label="Payment gateway provider"
                  className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed"
                >
                  <option value="sslcommerz">SSLCommerz</option>
                  <option value="aamarpay">aamarPay</option>
                  <option value="shurjopay">ShurjoPay</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Store ID
                </label>
                <input
                  type="text"
                  disabled
                  value=""
                  readOnly
                  placeholder={
                    gatewayStatus?.configured
                      ? gatewayStatus.storeIdMasked
                      : 'Enter Store ID (disabled until gateway active)'
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-100 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Store Password / Secret
                </label>
                <input
                  type="password"
                  disabled
                  value=""
                  readOnly
                  placeholder={
                    gatewayStatus?.hasStorePassword
                      ? '•••••••••••• (saved on server)'
                      : 'Enter Store Password (disabled)'
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-100 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-300 text-slate-600 text-xs font-semibold whitespace-nowrap cursor-not-allowed"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Connect Gateway (Coming Soon)</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
