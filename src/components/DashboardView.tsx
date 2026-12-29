import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BellRing,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  CloudUpload,
  Eye,
  FileCheck2,
  FileText,
  LayoutTemplate,
  Package,
  PackagePlus,
  Plus,
  ShoppingCart,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { NavTab, Product, Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import { useCountUp } from '../hooks/useCountUp';
import {
  formatBDT,
  formatBDTLakh,
  formatDateShort,
  formatDateTime,
  getBDTLakhLabel,
  toLocalDateKey,
  toLocalMonthKey,
} from '../utils/format';
import { DashboardSalesCharts } from './DashboardSalesCharts';
import { OptimizedImage } from './OptimizedImage';
import { HardwareIllustration } from './HardwareIllustration';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenInvoice: (sale: Sale) => void;
}

type DashboardOptionKey =
  | 'today-orders'
  | 'pending-orders'
  | 'total-sales'
  | 'low-stock'
  | 'today-sales'
  | 'month-sales'
  | 'net-profit'
  | 'stock-value';

const DASHBOARD_OPTION_STORAGE_KEY = 'blbd_dashboard_selected_option_v1';

const DASHBOARD_OPTION_META: {
  key: DashboardOptionKey;
  label: string;
  targetTab: NavTab;
  targetLabel: string;
}[] = [
  { key: 'today-orders', label: "Today's Orders", targetTab: 'orders', targetLabel: 'Open Orders' },
  { key: 'pending-orders', label: 'Pending Orders', targetTab: 'orders', targetLabel: 'Manage Orders' },
  { key: 'total-sales', label: 'Total Sales', targetTab: 'reports', targetLabel: 'All Invoices' },
  { key: 'low-stock', label: 'Low-Stock Alerts', targetTab: 'purchases', targetLabel: 'Restock Now' },
  { key: 'today-sales', label: "Today's Sales", targetTab: 'pos', targetLabel: 'Open Sales' },
  { key: 'month-sales', label: "This Month's Sales", targetTab: 'reports', targetLabel: 'Monthly Report' },
  { key: 'net-profit', label: 'Net Profit', targetTab: 'expenses', targetLabel: 'Open Expenses' },
  { key: 'stock-value', label: 'Total Stock Value', targetTab: 'products', targetLabel: 'All Products' },
];

function normalizeDateKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return toLocalDateKey(trimmed);
}

function normalizeMonthKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  return toLocalMonthKey(trimmed);
}

function shiftLocalDateKey(baseDate: Date, deltaDays: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + deltaDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPreviousMonthKey(baseDate: Date): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - 1, 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getBengaliGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'শুভ সকাল';
  if (hour >= 12 && hour < 17) return 'শুভ দুপুর';
  return 'শুভ সন্ধ্যা';
}

function formatShortDayBox(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function computePercentChange(current: number, previous: number): {
  pct: number;
  direction: 'up' | 'down' | 'flat';
  label: string;
} {
  if (previous === 0) {
    if (current > 0) {
      return { pct: 100, direction: 'up', label: '+100%' };
    }
    if (current < 0) {
      return { pct: -100, direction: 'down', label: '-100%' };
    }
    return { pct: 0, direction: 'flat', label: '0%' };
  }
  const raw = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (raw > 0) return { pct: raw, direction: 'up', label: `+${raw}%` };
  if (raw < 0) return { pct: raw, direction: 'down', label: `${raw}%` };
  return { pct: 0, direction: 'flat', label: '0%' };
}

function buildSmoothCurvePaths(
  values: number[],
  width: number,
  height: number,
  padX: number,
  padY: number
): {
  linePath: string;
  areaPath: string;
  lastPoint: { x: number; y: number };
} {
  const safeValues = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const minVal = Math.min(...safeValues);
  const maxVal = Math.max(...safeValues);
  const span = maxVal - minVal;
  const usableW = Math.max(1, width - padX * 2);
  const usableH = Math.max(1, height - padY * 2);

  const pts = safeValues.map((val, idx) => {
    const x = padX + (idx / Math.max(1, safeValues.length - 1)) * usableW;
    const normalized = span <= 0 ? (maxVal > 0 ? 0.55 : 0.12) : (val - minVal) / span;
    const y = padY + (1 - normalized) * usableH;
    return { x, y };
  });

  if (pts.length === 0) {
    return { linePath: '', areaPath: '', lastPoint: { x: padX, y: height - padY } };
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(2);
    const cy = ((p0.y + p1.y) / 2).toFixed(2);
    if (i === 0) {
      d += ` Q ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}, ${cx} ${cy}`;
    } else {
      d += ` T ${cx} ${cy}`;
    }
  }
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  d += ` Q ${prev.x.toFixed(2)} ${prev.y.toFixed(2)}, ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;

  const baselineY = (height - 2).toFixed(2);
  const areaPath = `${d} L ${last.x.toFixed(2)} ${baselineY} L ${pts[0].x.toFixed(2)} ${baselineY} Z`;

  return { linePath: d, areaPath, lastPoint: last };
}

interface SmoothSparklineProps {
  values: number[];
  stroke: string;
  fillTop: string;
  width?: number;
  height?: number;
  strokeWidth?: number;
  showDot?: boolean;
  dotFill?: string;
  dotRing?: string;
}

function SmoothSparkline({
  values,
  stroke,
  fillTop,
  width = 112,
  height = 32,
  strokeWidth = 2,
  showDot = false,
  dotFill = '#FFFFFF',
  dotRing = 'rgba(255,255,255,0.35)',
}: SmoothSparklineProps) {
  const rawId = useId();
  const gradId = `spark_${rawId.replace(/:/g, '')}`;
  const { linePath, areaPath, lastPoint } = useMemo(
    () => buildSmoothCurvePaths(values, width, height, 4, 5),
    [values, width, height]
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillTop} stopOpacity="0.28" />
          <stop offset="100%" stopColor={fillTop} stopOpacity="0" />
        </linearGradient>
      </defs>
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="sparkline-draw"
        />
      )}
      {showDot && (
        <>
          <circle cx={lastPoint.x} cy={lastPoint.y} r="6" fill={dotRing} />
          <circle cx={lastPoint.x} cy={lastPoint.y} r="3.2" fill={dotFill} />
        </>
      )}
    </svg>
  );
}

function ProductThumb({ product }: { product: Product }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = (product.imageUrl || '').trim();

  if (!src || imgFailed) {
    return (
      <div className="w-10 h-10 rounded-[10px] border border-slate-200 bg-slate-50 p-1 shrink-0 overflow-hidden flex items-center justify-center">
        <HardwareIllustration
          category={product.category}
          brand={product.brand}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="w-10 h-10 rounded-[10px] border border-slate-200 bg-white p-0.5 shrink-0 overflow-hidden">
      <OptimizedImage
        src={src}
        alt={product.name}
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover rounded-[8px]"
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading dashboard">
      {/* Header skeleton */}
      <div className="bg-white border border-slate-200 rounded-[14px] p-4 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="h-4 w-40 bg-slate-200 rounded" />
          <div className="h-3 w-56 max-w-full bg-slate-100 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-slate-200" />
          <div className="w-10 h-10 rounded-full bg-slate-200" />
        </div>
      </div>

      {/* Hero skeleton */}
      <div className="bg-[#0F3567]/90 rounded-[14px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3.5 w-24 bg-white/20 rounded" />
            <div className="h-9 w-48 bg-white/25 rounded" />
          </div>
          <div className="h-20 w-full sm:w-60 bg-white/10 rounded-[12px]" />
        </div>
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/15">
          <div className="h-8 bg-white/15 rounded" />
          <div className="h-8 bg-white/15 rounded" />
          <div className="h-8 bg-white/15 rounded" />
        </div>
      </div>

      {/* Quick actions skeleton */}
      <div className="bg-white border border-slate-200 rounded-[14px] p-4 grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-slate-200" />
            <div className="h-3 w-14 bg-slate-100 rounded" />
          </div>
        ))}
      </div>

      {/* Stat cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className="bg-white border border-slate-200 rounded-[14px] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 bg-slate-200 rounded" />
              <div className="w-9 h-9 rounded-full bg-slate-200" />
            </div>
            <div className="h-7 w-28 bg-slate-200 rounded" />
            <div className="h-7 w-full bg-slate-100 rounded" />
          </div>
        ))}
      </div>

      {/* Charts skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="bg-white border border-slate-200 rounded-[14px] p-4 space-y-4"
          >
            <div className="h-4 w-32 bg-slate-200 rounded" />
            <div className="w-40 h-40 rounded-full border-[22px] border-slate-100 mx-auto" />
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-4/5 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardView({ onNavigate, onOpenInvoice }: DashboardViewProps) {
  const {
    state,
    cloudSynced,
    isFirebaseAdmin,
    adminSignInGoogle,
    ownerSessionUnlocked,
    sessionRestoreReady,
    adminRole,
    accountRole,
    isReadOnly,
    staffUser,
    firebaseUser,
    staffHasTab,
    orderNotifications,
    unreadOrderCount,
    markOrderNotificationRead,
    markAllOrderNotificationsRead,
    updateSettings,
    notify,
  } = useStore();

  const canNavigateTo = (tab: NavTab) => adminRole === 'owner' || staffHasTab(tab);
  const {
    products,
    sales,
    customers,
    expenses = [],
    purchases = [],
    customerOrders = [],
    settings,
  } = state;

  const [nowDate, setNowDate] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNowDate(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = toLocalDateKey(nowDate.toISOString());
  const yesterdayKey = shiftLocalDateKey(nowDate, -1);
  const monthKey = toLocalMonthKey(nowDate.toISOString());
  const prevMonthKey = getPreviousMonthKey(nowDate);
  const greetingText = getBengaliGreeting(nowDate.getHours());

  const defaultThreshold = Math.max(1, settings.lowStockLimit || 3);
  const [stockThreshold, setStockThreshold] = useState<number>(defaultThreshold);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const [selectedOption, setSelectedOption] = useState<DashboardOptionKey | null>(() => {
    try {
      const saved = sessionStorage.getItem(DASHBOARD_OPTION_STORAGE_KEY) as DashboardOptionKey | null;
      if (saved && DASHBOARD_OPTION_META.some((m) => m.key === saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'today-orders';
  });

  const [selectedDateFilter, setSelectedDateFilter] = useState<string>(todayKey);
  const detailPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setStockThreshold(Math.max(1, settings.lowStockLimit || 3));
  }, [settings.lowStockLimit]);

  const handleThresholdChange = (rawValue: number) => {
    if (isReadOnly) return;
    const clamped = Math.min(50, Math.max(1, Math.floor(rawValue || 1)));
    setStockThreshold(clamped);
    updateSettings({ lowStockLimit: clamped }, { silent: true });
  };

  const handleSelectOption = (option: DashboardOptionKey) => {
    setSelectedOption(option);
    try {
      sessionStorage.setItem(DASHBOARD_OPTION_STORAGE_KEY, option);
    } catch {
      // ignore storage errors
    }
    if (option === 'today-orders' || option === 'today-sales') {
      setSelectedDateFilter(todayKey);
    } else if (option === 'month-sales') {
      setSelectedDateFilter('all');
    } else if (selectedDateFilter === '') {
      setSelectedDateFilter('all');
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const metrics = useMemo(() => {
    let todaySalesTotal = 0;
    let todaySalesCount = 0;
    let todayGrossProfit = 0;
    let yesterdaySalesTotal = 0;
    let monthSalesTotal = 0;
    let monthGrossProfit = 0;
    let prevMonthSalesTotal = 0;
    let totalSalesAllTime = 0;
    let grossProfitAllTime = 0;

    let recent30Sales = 0;
    let prior30Sales = 0;
    let recent30GrossProfit = 0;
    let prior30GrossProfit = 0;

    const cutoffRecent30 = shiftLocalDateKey(nowDate, -29);
    const cutoffPrior30Start = shiftLocalDateKey(nowDate, -59);
    const cutoffPrior30End = shiftLocalDateKey(nowDate, -30);

    const salesByDateMap = new Map<string, number>();
    const profitByDateMap = new Map<string, number>();

    for (const s of sales) {
      totalSalesAllTime += s.total;
      grossProfitAllTime += s.profit;
      const sDate = normalizeDateKey(s.date);
      const sMonth = normalizeMonthKey(s.date);

      if (sDate) {
        salesByDateMap.set(sDate, (salesByDateMap.get(sDate) ?? 0) + s.total);
        profitByDateMap.set(sDate, (profitByDateMap.get(sDate) ?? 0) + s.profit);
      }

      if (sDate === todayKey) {
        todaySalesTotal += s.total;
        todaySalesCount += 1;
        todayGrossProfit += s.profit;
      }
      if (sDate === yesterdayKey) {
        yesterdaySalesTotal += s.total;
      }
      if (sMonth === monthKey) {
        monthSalesTotal += s.total;
        monthGrossProfit += s.profit;
      } else if (sMonth === prevMonthKey) {
        prevMonthSalesTotal += s.total;
      }

      if (sDate >= cutoffRecent30 && sDate <= todayKey) {
        recent30Sales += s.total;
        recent30GrossProfit += s.profit;
      } else if (sDate >= cutoffPrior30Start && sDate <= cutoffPrior30End) {
        prior30Sales += s.total;
        prior30GrossProfit += s.profit;
      }
    }

    let monthExpenses = 0;
    let totalExpenses = 0;
    let todayExpenses = 0;
    let recent30Expenses = 0;
    let prior30Expenses = 0;
    const expByDateMap = new Map<string, number>();

    for (const e of expenses) {
      totalExpenses += e.amount;
      const eDate = normalizeDateKey(e.date);
      if (eDate) {
        expByDateMap.set(eDate, (expByDateMap.get(eDate) ?? 0) + e.amount);
      }
      if (normalizeMonthKey(e.date) === monthKey) {
        monthExpenses += e.amount;
      }
      if (eDate === todayKey) {
        todayExpenses += e.amount;
      }
      if (eDate >= cutoffRecent30 && eDate <= todayKey) {
        recent30Expenses += e.amount;
      } else if (eDate >= cutoffPrior30Start && eDate <= cutoffPrior30End) {
        prior30Expenses += e.amount;
      }
    }

    const todayProfit = todayGrossProfit - todayExpenses;
    const monthProfit = monthGrossProfit - monthExpenses;
    const totalProfit = grossProfitAllTime - totalExpenses;
    const recent30NetProfit = recent30GrossProfit - recent30Expenses;
    const prior30NetProfit = prior30GrossProfit - prior30Expenses;

    let todayOrdersTotal = 0;
    let todayOrdersCount = 0;
    let yesterdayOrdersCount = 0;
    let pendingOnlyCount = 0;
    let pendingOnlyTotal = 0;
    let processingCount = 0;
    let outForDeliveryCount = 0;
    let deliveredCount = 0;
    let activeOrdersCount = 0;
    const ordersByDateMap = new Map<string, number>();

    for (const o of customerOrders) {
      const oDate = normalizeDateKey(o.date);
      if (o.status === 'Pending') {
        pendingOnlyCount += 1;
        pendingOnlyTotal += o.total;
      } else if (o.status === 'Processing') {
        processingCount += 1;
      } else if (o.status === 'Out for Delivery') {
        outForDeliveryCount += 1;
      } else if (o.status === 'Delivered') {
        deliveredCount += 1;
      }
      if (o.status === 'Pending' || o.status === 'Processing' || o.status === 'Out for Delivery') {
        activeOrdersCount += 1;
      }
      if (o.status !== 'Cancelled') {
        if (oDate) {
          ordersByDateMap.set(oDate, (ordersByDateMap.get(oDate) ?? 0) + 1);
        }
        if (oDate === todayKey) {
          todayOrdersTotal += o.total;
          todayOrdersCount += 1;
        }
        if (oDate === yesterdayKey) {
          yesterdayOrdersCount += 1;
        }
      }
    }

    // Build real 7-day trend arrays ending today
    const last7Keys = Array.from({ length: 7 }, (_, i) => shiftLocalDateKey(nowDate, i - 6));
    const last7SalesSeries = last7Keys.map((dk) => salesByDateMap.get(dk) ?? 0);
    const last7ProfitSeries = last7Keys.map(
      (dk) => (profitByDateMap.get(dk) ?? 0) - (expByDateMap.get(dk) ?? 0)
    );
    const last7OrdersSeries = last7Keys.map((dk) => ordersByDateMap.get(dk) ?? 0);

    // Build month-to-date daily sales sparkline (up to current day of month)
    const daysInMonthSoFar = Math.max(2, nowDate.getDate());
    const monthSalesSeries: number[] = [];
    for (let d = 1; d <= daysInMonthSoFar; d++) {
      const key = `${monthKey}-${String(d).padStart(2, '0')}`;
      monthSalesSeries.push(salesByDateMap.get(key) ?? 0);
    }

    // Build recent 14-day non-zero average for daily target progress bar
    const recent14Keys = Array.from({ length: 14 }, (_, i) => shiftLocalDateKey(nowDate, i - 13));
    const activeDayTotals = recent14Keys
      .map((dk) => salesByDateMap.get(dk) ?? 0)
      .filter((v) => v > 0);
    const avgActiveDaily =
      activeDayTotals.length > 0
        ? activeDayTotals.reduce((a, b) => a + b, 0) / activeDayTotals.length
        : 0;
    const dailyTarget = Math.max(50_000, Math.ceil(avgActiveDaily / 5000) * 5000);
    const targetProgressPct = Math.min(
      100,
      Math.max(0, Math.round((todaySalesTotal / Math.max(1, dailyTarget)) * 100))
    );

    const totalStockValue = products.reduce(
      (sum, p) => sum + p.buyingPrice * p.stock,
      0
    );
    const totalRetailValue = products.reduce(
      (sum, p) => sum + p.sellingPrice * p.stock,
      0
    );
    const totalUnits = products.reduce((sum, p) => sum + p.stock, 0);
    const lowStockProducts = products
      .filter((p) => p.stock < stockThreshold)
      .sort((a, b) => a.stock - b.stock);
    const outOfStockCount = lowStockProducts.filter((p) => p.stock === 0).length;
    const healthyStockPct =
      products.length > 0
        ? Math.round(((products.length - lowStockProducts.length) / products.length) * 100)
        : 100;
    const stockMarkupPct =
      totalStockValue > 0
        ? Math.round(((totalRetailValue - totalStockValue) / totalStockValue) * 100)
        : 0;
    const totalDue = customers.reduce((sum, c) => sum + c.totalDue, 0);

    return {
      todayOrdersTotal,
      todayOrdersCount,
      yesterdayOrdersCount,
      pendingOnlyCount,
      pendingOnlyTotal,
      processingCount,
      outForDeliveryCount,
      deliveredCount,
      activeOrdersCount,
      todaySalesTotal,
      todaySalesCount,
      todayProfit,
      yesterdaySalesTotal,
      monthSalesTotal,
      prevMonthSalesTotal,
      monthProfit,
      monthExpenses,
      todayExpenses,
      totalSalesAllTime,
      totalProfit,
      totalExpenses,
      recent30Sales,
      prior30Sales,
      recent30NetProfit,
      prior30NetProfit,
      last7Keys,
      last7SalesSeries,
      last7ProfitSeries,
      last7OrdersSeries,
      monthSalesSeries,
      dailyTarget,
      targetProgressPct,
      totalStockValue,
      totalRetailValue,
      totalUnits,
      healthyStockPct,
      stockMarkupPct,
      lowStockProducts,
      outOfStockCount,
      totalDue,
    };
  }, [
    products,
    sales,
    customers,
    expenses,
    customerOrders,
    stockThreshold,
    todayKey,
    yesterdayKey,
    monthKey,
    prevMonthKey,
    nowDate,
  ]);

  // Animated count-up values (~800ms on load, respects prefers-reduced-motion)
  const animTodaySales = useCountUp(metrics.todaySalesTotal, 820);
  const animTodayOrdersCount = useCountUp(metrics.todayOrdersCount, 760);
  const animTodayProfit = useCountUp(metrics.todayProfit, 820);
  const animPendingOrdersCount = useCountUp(metrics.pendingOnlyCount, 760);
  const animTotalSales = useCountUp(metrics.totalSalesAllTime, 840);
  const animLowStockCount = useCountUp(metrics.lowStockProducts.length, 760);
  const animMonthSales = useCountUp(metrics.monthSalesTotal, 840);
  const animNetProfit = useCountUp(metrics.totalProfit, 840);
  const animStockValue = useCountUp(metrics.totalStockValue, 840);

  const todayVsYesterday = useMemo(
    () => computePercentChange(metrics.todaySalesTotal, metrics.yesterdaySalesTotal),
    [metrics.todaySalesTotal, metrics.yesterdaySalesTotal]
  );
  const ordersVsYesterday = useMemo(
    () => computePercentChange(metrics.todayOrdersCount, metrics.yesterdayOrdersCount),
    [metrics.todayOrdersCount, metrics.yesterdayOrdersCount]
  );
  const totalSalesVsPrior = useMemo(
    () => computePercentChange(metrics.recent30Sales, metrics.prior30Sales),
    [metrics.recent30Sales, metrics.prior30Sales]
  );
  const monthSalesVsPrev = useMemo(
    () => computePercentChange(metrics.monthSalesTotal, metrics.prevMonthSalesTotal),
    [metrics.monthSalesTotal, metrics.prevMonthSalesTotal]
  );
  const profitVsPrior = useMemo(
    () => computePercentChange(metrics.recent30NetProfit, metrics.prior30NetProfit),
    [metrics.recent30NetProfit, metrics.prior30NetProfit]
  );

  const dailyAutoRows = useMemo(() => {
    const byDay = new Map<
      string,
      {
        dateKey: string;
        ordersCount: number;
        ordersTotal: number;
        pendingCount: number;
        salesCount: number;
        salesTotal: number;
        grossProfit: number;
        expensesTotal: number;
        purchasesTotal: number;
        netProfit: number;
      }
    >();

    const ensureDay = (dateKey: string) => {
      let entry = byDay.get(dateKey);
      if (!entry) {
        entry = {
          dateKey,
          ordersCount: 0,
          ordersTotal: 0,
          pendingCount: 0,
          salesCount: 0,
          salesTotal: 0,
          grossProfit: 0,
          expensesTotal: 0,
          purchasesTotal: 0,
          netProfit: 0,
        };
        byDay.set(dateKey, entry);
      }
      return entry;
    };

    ensureDay(todayKey);

    for (const o of customerOrders) {
      const dk = normalizeDateKey(o.date);
      if (!dk) continue;
      const row = ensureDay(dk);
      if (o.status !== 'Cancelled') {
        row.ordersCount += 1;
        row.ordersTotal += o.total;
      }
      if (o.status === 'Pending') {
        row.pendingCount += 1;
      }
    }

    for (const s of sales) {
      const dk = normalizeDateKey(s.date);
      if (!dk) continue;
      const row = ensureDay(dk);
      row.salesCount += 1;
      row.salesTotal += s.total;
      row.grossProfit += s.profit;
    }

    for (const e of expenses) {
      const dk = normalizeDateKey(e.date);
      if (!dk) continue;
      const row = ensureDay(dk);
      row.expensesTotal += e.amount;
    }

    for (const p of purchases) {
      const dk = normalizeDateKey(p.date);
      if (!dk) continue;
      const row = ensureDay(dk);
      row.purchasesTotal += p.totalCost;
    }

    const list = Array.from(byDay.values()).map((r) => ({
      ...r,
      netProfit: r.grossProfit - r.expensesTotal,
    }));

    list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    return list;
  }, [customerOrders, sales, expenses, purchases, todayKey]);

  const filteredOrders = useMemo(() => {
    return customerOrders.filter((o) => {
      if (selectedOption === 'pending-orders' && o.status !== 'Pending') {
        return false;
      }
      if (selectedDateFilter && selectedDateFilter !== 'all') {
        return normalizeDateKey(o.date) === selectedDateFilter;
      }
      return true;
    });
  }, [customerOrders, selectedOption, selectedDateFilter]);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (selectedOption === 'month-sales' && selectedDateFilter === 'all') {
        return normalizeMonthKey(s.date) === monthKey;
      }
      if (selectedDateFilter && selectedDateFilter !== 'all') {
        return normalizeDateKey(s.date) === selectedDateFilter;
      }
      return true;
    });
  }, [sales, selectedOption, selectedDateFilter, monthKey]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (selectedDateFilter && selectedDateFilter !== 'all') {
        return normalizeDateKey(e.date) === selectedDateFilter;
      }
      return true;
    });
  }, [expenses, selectedDateFilter]);

  const sortedStockProducts = useMemo(() => {
    return [...products].sort((a, b) => b.buyingPrice * b.stock - a.buyingPrice * a.stock);
  }, [products]);

  useEffect(() => {
    if (metrics.lowStockProducts.length > 0) {
      setAlertDismissed(false);
    }
  }, [metrics.lowStockProducts.length]);

  const activeMeta = useMemo(
    () => DASHBOARD_OPTION_META.find((m) => m.key === selectedOption) ?? null,
    [selectedOption]
  );

  const recentSales = sales.slice(0, 6);

  const profileName =
    staffUser?.name?.trim() ||
    firebaseUser?.displayName?.trim() ||
    firebaseUser?.email?.split('@')[0] ||
    settings.shopName ||
    'Owner';
  const profileInitial = profileName.charAt(0).toUpperCase() || 'B';
  const profileRoleLabel = staffUser?.accountRole || (adminRole === 'owner' ? 'Owner' : accountRole);

  const unreadNotifs = useMemo(
    () => orderNotifications.filter((n) => !n.read),
    [orderNotifications]
  );
  const hasUnreadBellItems = unreadOrderCount > 0 || metrics.lowStockProducts.length > 0;

  if (!sessionRestoreReady) {
    return <DashboardSkeleton />;
  }

  const quickActions: {
    id: string;
    label: string;
    tab: NavTab;
    icon: React.ReactNode;
    circleStyle: React.CSSProperties;
    disabled: boolean;
  }[] = [
    {
      id: 'pos',
      label: 'Sales',
      tab: 'pos',
      icon: <ShoppingCart className="w-5 h-5" />,
      circleStyle: { backgroundColor: 'var(--blue-bg)', color: 'var(--blue-label)' },
      disabled: !canNavigateTo('pos') || isReadOnly,
    },
    {
      id: 'stock-in',
      label: 'Stock In',
      tab: 'purchases',
      icon: <PackagePlus className="w-5 h-5" />,
      circleStyle: { backgroundColor: 'var(--teal-bg)', color: 'var(--teal-label)' },
      disabled: !canNavigateTo('purchases') || isReadOnly,
    },
    {
      id: 'add-product',
      label: 'Add Product',
      tab: 'products',
      icon: <Plus className="w-5 h-5" />,
      circleStyle: { backgroundColor: 'var(--coral-bg)', color: 'var(--coral-label)' },
      disabled: !canNavigateTo('products') || isReadOnly,
    },
    {
      id: 'invoices',
      label: 'Invoices',
      tab: 'reports',
      icon: <FileText className="w-5 h-5" />,
      circleStyle: { backgroundColor: 'var(--green-bg)', color: 'var(--green-label)' },
      disabled: !canNavigateTo('reports'),
    },
  ];

  const todaySalesLakh = getBDTLakhLabel(metrics.todaySalesTotal);
  const totalSalesLakh = getBDTLakhLabel(metrics.totalSalesAllTime);
  const monthSalesLakh = getBDTLakhLabel(metrics.monthSalesTotal);
  const netProfitLakh = getBDTLakhLabel(metrics.totalProfit);
  const stockValueLakh = getBDTLakhLabel(metrics.totalStockValue);

  return (
    <div className="space-y-4">
      {/* 1. Header: Dynamic Bengali Greeting, Shop Name, Notification Bell & Round Avatar */}
      <header
        style={{ '--stagger': 0 } as React.CSSProperties}
        className="dashboard-fade-up bg-white border border-slate-200 rounded-[14px] p-4 flex items-center justify-between gap-3 shadow-xs relative z-20"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm sm:text-base font-bold text-[#3749BB]">
              {greetingText}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              {settings.shopName}
            </h2>
          </div>
          <p className="text-xs text-slate-500 truncate">
            <span>{formatDateShort(todayKey)}</span>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            <span
              className={`font-medium ${
                cloudSynced || isFirebaseAdmin
                  ? 'text-emerald-700'
                  : ownerSessionUnlocked
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {cloudSynced || isFirebaseAdmin
                ? 'Cloud Synced'
                : ownerSessionUnlocked
                ? 'Local Only (Cloud Off)'
                : 'Synced'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canNavigateTo('homepage-editor') && (
            <button
              type="button"
              onClick={() => onNavigate('homepage-editor')}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LayoutTemplate className="w-3.5 h-3.5 text-[#3749BB]" />
              <span>Home Editor</span>
            </button>
          )}
          {/* Notification Bell with solid red dot when unread items exist */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Notifications (${unreadOrderCount} unread orders)`}
              aria-expanded={notifOpen}
              className="relative w-10 h-10 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {hasUnreadBellItems && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white"
                />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[300px] sm:w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-[14px] shadow-xl overflow-hidden z-40">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-[#3749BB] shrink-0" />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      Notifications
                    </span>
                    {unreadOrderCount > 0 && (
                      <span className="text-[11px] font-bold font-mono-num text-red-600">
                        ({unreadOrderCount})
                      </span>
                    )}
                  </div>
                  {unreadOrderCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllOrderNotificationsRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3749BB] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {metrics.lowStockProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        handleSelectOption('low-stock');
                      }}
                      className="w-full px-4 py-3 bg-amber-50/60 hover:bg-amber-50 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-amber-900">
                          {metrics.lowStockProducts.length} Low-Stock{' '}
                          {metrics.lowStockProducts.length === 1 ? 'Product' : 'Products'}
                        </p>
                        <p className="text-[11px] text-amber-700 truncate">
                          Below {stockThreshold} units
                          {metrics.outOfStockCount > 0 ? ` · ${metrics.outOfStockCount} out` : ''}
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    </button>
                  )}

                  {unreadNotifs.length === 0 ? (
                    <div className="px-4 py-6 text-center space-y-1">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                      <p className="text-xs font-semibold text-slate-700">
                        All order notifications caught up
                      </p>
                      {canNavigateTo('orders') && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNavigate('orders');
                          }}
                          className="mt-1 text-xs font-semibold text-[#3749BB] hover:underline cursor-pointer"
                        >
                          View Customer Orders
                        </button>
                      )}
                    </div>
                  ) : (
                    unreadNotifs.slice(0, 6).map((notif) => (
                      <div
                        key={notif.id}
                        className="px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            markOrderNotificationRead(notif.orderId);
                            setNotifOpen(false);
                            if (canNavigateTo('orders')) onNavigate('orders');
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="text-xs font-bold text-slate-900 truncate">
                            #{notif.orderNumber} · {notif.customerName}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono-num truncate">
                            {formatBDT(notif.total)} · {notif.itemCount}{' '}
                            {notif.itemCount === 1 ? 'item' : 'items'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => markOrderNotificationRead(notif.orderId)}
                          aria-label={`Mark #${notif.orderNumber} as read`}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {canNavigateTo('orders') && unreadNotifs.length > 0 && (
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('orders');
                      }}
                      className="text-xs font-semibold text-[#3749BB] hover:underline cursor-pointer"
                    >
                      Open All Orders →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Round Profile Initial Avatar */}
          <div className="flex items-center gap-2 pl-1">
            <div
              title={`${profileName} (${profileRoleLabel})`}
              className="w-10 h-10 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#0B2241] text-white font-bold text-sm flex items-center justify-center shadow-xs ring-2 ring-blue-100 shrink-0 select-none"
            >
              {profileInitial}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-bold text-slate-900 max-w-[110px] truncate">
                {profileName}
              </p>
              <p className="text-[11px] text-slate-500">{profileRoleLabel}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Cloud Sync Safety Banner when Owner is logged in with PIN only (no Google Firebase Cloud) */}
      {adminRole === 'owner' && ownerSessionUnlocked && !isFirebaseAdmin && !staffUser && (
        <div
          role="alert"
          style={{ '--stagger': 1 } as React.CSSProperties}
          className="dashboard-fade-up rounded-[14px] border border-amber-300 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-amber-950">
                Cloud Sync বন্ধ আছে — হিসাব স্থায়ীভাবে সেভ করতে Google দিয়ে লগইন করুন
              </p>
              <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5 leading-relaxed">
                PIN মোডে ডাটা শুধু অস্থায়ী সার্ভারে থাকে এবং রিস্টার্টে মুছে যেতে পারে। স্থায়ী ব্যাকআপ ও আগের হিসাব ফিরে পেতে Google Admin অ্যাকাউন্ট কানেক্ট করুন।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await adminSignInGoogle();
              if (!res.ok) {
                notify(res.error || 'Google Cloud Sync চালু করা যায়নি।', 'error');
              } else {
                notify('Google Cloud Sync চালু হয়েছে! সব হিসাব এখন ক্লাউডে সেভ থাকবে।', 'success');
              }
            }}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            <span>Connect Google Cloud</span>
          </button>
        </div>
      )}

      {/* Slim Low-Stock Notice Bar */}
      {metrics.lowStockProducts.length > 0 && !alertDismissed && (
        <div
          role="status"
          aria-live="polite"
          style={{ '--stagger': 1 } as React.CSSProperties}
          className="dashboard-fade-up rounded-[14px] border border-amber-200 bg-amber-50/85 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-slate-900">
                Low Stock Alert: {metrics.lowStockProducts.length}{' '}
                {metrics.lowStockProducts.length === 1 ? 'item' : 'items'} below {stockThreshold} units
                {metrics.outOfStockCount > 0 ? ` (${metrics.outOfStockCount} out of stock)` : ''}
              </p>
              <p className="text-xs text-slate-600 truncate mt-0.5">
                {metrics.lowStockProducts
                  .slice(0, 3)
                  .map((p) => `${p.name} (${p.stock})`)
                  .join(' · ')}
                {metrics.lowStockProducts.length > 3
                  ? ` · +${metrics.lowStockProducts.length - 3} more`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => handleSelectOption('low-stock')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#081621] hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Items</span>
            </button>
            <button
              type="button"
              onClick={() => setAlertDismissed(true)}
              aria-label="Dismiss low stock notification"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-100 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Hero Card: "Today's Sales" with Deep Blue Gradient, % vs Yesterday, Smooth White Curve & 1-Row Metrics */}
      <section
        style={{ '--stagger': 1 } as React.CSSProperties}
        onClick={() => handleSelectOption('today-sales')}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleSelectOption('today-sales');
          }
        }}
        aria-label={`Today's Sales ${formatBDT(metrics.todaySalesTotal)}. Click to inspect daily sales breakdown.`}
        className="dashboard-fade-up dashboard-card-lift bg-gradient-to-br from-[#071E3D] via-[#0F3567] to-[#1D4ED8] text-white rounded-[14px] p-4 sm:p-6 shadow-md cursor-pointer focus-visible:ring-2 focus-visible:ring-[#3749BB]"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-blue-100 tracking-wide">
                Today&apos;s Sales
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono-num border ${
                  todayVsYesterday.direction === 'down'
                    ? 'bg-rose-400/20 text-rose-100 border-rose-300/35'
                    : 'bg-emerald-400/20 text-emerald-200 border-emerald-300/35'
                }`}
              >
                {todayVsYesterday.direction === 'down' ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                )}
                <span>{todayVsYesterday.label} vs yesterday</span>
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight font-mono-num tabular-nums text-white leading-none">
                {formatBDT(animTodaySales)}
              </p>
              {todaySalesLakh && (
                <span className="text-xs font-semibold text-blue-200 font-mono-num">
                  ({todaySalesLakh})
                </span>
              )}
            </div>

            <p className="text-xs text-blue-100/80 tabular-nums">
              {metrics.todaySalesCount} {metrics.todaySalesCount === 1 ? 'invoice' : 'invoices'} completed today
              {metrics.yesterdaySalesTotal > 0 && (
                <span> · Yesterday: {formatBDT(metrics.yesterdaySalesTotal)}</span>
              )}
            </p>
          </div>

          {/* Smooth Date Box Sales Trend Line (white line with dot on latest point) */}
          <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-[12px] p-3 w-full md:w-[270px] shrink-0">
            <div className="flex items-center justify-between text-[11px] text-blue-100/90 mb-1.5">
              <span className="font-medium">7-Day Sales Trend</span>
              <span className="font-mono-num font-semibold text-white">
                {formatBDTLakh(metrics.todaySalesTotal)}
              </span>
            </div>
            <div className="h-[54px] w-full">
              <SmoothSparkline
                values={metrics.last7SalesSeries}
                stroke="#FFFFFF"
                fillTop="#FFFFFF"
                width={220}
                height={54}
                strokeWidth={2.4}
                showDot
                dotFill="#FFFFFF"
                dotRing="rgba(255,255,255,0.38)"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-blue-100/75 font-mono-num mt-1">
              <span>{formatShortDayBox(metrics.last7Keys[0])}</span>
              <span>{formatShortDayBox(metrics.last7Keys[3])}</span>
              <span className="font-bold text-white">Today</span>
            </div>
          </div>
        </div>

        {/* Single Row Below: Orders, Profit, Target Progress */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-4 pt-3.5 border-t border-white/15">
          <div className="min-w-0">
            <p className="text-[11px] text-blue-200/85 font-medium">Orders</p>
            <p className="text-sm sm:text-base font-bold font-mono-num tabular-nums text-white mt-0.5 truncate">
              {animTodayOrdersCount}
              <span className="hidden sm:inline text-xs font-medium text-blue-200/85 ml-1.5">
                ({formatBDT(metrics.todayOrdersTotal)})
              </span>
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] text-blue-200/85 font-medium">Profit</p>
            <p
              className={`text-sm sm:text-base font-bold font-mono-num tabular-nums mt-0.5 truncate ${
                metrics.todayProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatBDT(animTodayProfit)}
            </p>
          </div>

          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 text-[11px]">
              <span className="text-blue-200/85 font-medium truncate">Target</span>
              <span className="font-mono-num font-bold text-white shrink-0">
                {metrics.targetProgressPct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden mt-1.5">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                style={{ width: `${metrics.targetProgressPct}%` }}
              />
            </div>
            <p className="text-[10px] text-blue-200/75 font-mono-num mt-0.5 truncate">
              Goal {formatBDTLakh(metrics.dailyTarget)}
            </p>
          </div>
        </div>
      </section>

      {/* 2.5 Live Order Pipeline Overview */}
      {canNavigateTo('orders') && (
        <section
          aria-label="Order pipeline status"
          style={{ '--stagger': 2 } as React.CSSProperties}
          className="dashboard-fade-up bg-white border border-slate-200 rounded-[14px] overflow-hidden shadow-xs"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            {(
              [
                {
                  label: 'Pending',
                  count: metrics.pendingOnlyCount,
                  sub: 'Needs confirmation',
                  icon: Clock,
                  color: 'text-amber-700',
                  iconBg: 'bg-amber-50 text-amber-700',
                },
                {
                  label: 'Processing',
                  count: metrics.processingCount,
                  sub: 'Confirmed & packing',
                  icon: Package,
                  color: 'text-blue-700',
                  iconBg: 'bg-blue-50 text-blue-700',
                },
                {
                  label: 'Out for Delivery',
                  count: metrics.outForDeliveryCount,
                  sub: 'Handed to courier',
                  icon: Truck,
                  color: 'text-purple-700',
                  iconBg: 'bg-purple-50 text-purple-700',
                },
                {
                  label: 'Delivered',
                  count: metrics.deliveredCount,
                  sub: 'Completed orders',
                  icon: CheckCircle2,
                  color: 'text-emerald-700',
                  iconBg: 'bg-emerald-50 text-emerald-700',
                },
              ] as const
            ).map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <button
                  key={stage.label}
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className={`px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors cursor-pointer ${
                    idx % 2 === 0 ? 'border-r lg:border-r-0 border-slate-100' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{stage.label}</p>
                    <p className={`text-xl font-bold font-mono-num tabular-nums mt-0.5 ${stage.color}`}>
                      {stage.count}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{stage.sub}</p>
                  </div>
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${stage.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Quick-Action Row: 4 Round Buttons (POS, Stock In, Add Product, Invoices) */}
      <section
        aria-label="Quick actions"
        style={{ '--stagger': 2 } as React.CSSProperties}
        className="dashboard-fade-up bg-white border border-slate-200 rounded-[14px] p-4 shadow-xs"
      >
        <div className="grid grid-cols-4 gap-2 sm:gap-4">
          {quickActions.map((qa) => (
            <button
              key={qa.id}
              type="button"
              disabled={qa.disabled}
              onClick={() => !qa.disabled && onNavigate(qa.tab)}
              className={`flex flex-col items-center justify-center gap-2 py-1.5 px-1 rounded-[12px] transition-colors ${
                qa.disabled
                  ? 'opacity-45 cursor-not-allowed'
                  : 'hover:bg-slate-50 cursor-pointer group'
              }`}
            >
              <span
                style={qa.circleStyle}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95"
              >
                {qa.icon}
              </span>
              <span className="text-xs sm:text-[13px] font-semibold text-slate-700 text-center leading-tight">
                {qa.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Interactive 8-Option Stat Cards Grid (Consistent 14px radius, section colors, circular tinted icons, sparklines & Stock Value progress bar) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {/* Card 1: Today's Orders (Blue Theme) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'today-orders'}
          onClick={() => handleSelectOption('today-orders')}
          style={{ '--stagger': 3 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'today-orders'
              ? 'border-[#3749BB] ring-2 ring-[#3749BB]/15 bg-[#E6F1FB]/25'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Today&apos;s Orders</p>
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num mt-1 ${
                  ordersVsYesterday.direction === 'down' ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {ordersVsYesterday.direction === 'down' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <ArrowUpRight className="w-3 h-3" />
                )}
                <span>{ordersVsYesterday.label}</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--blue-bg)', color: 'var(--blue-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums">
              {animTodayOrdersCount}
            </p>
            <div className="h-7 w-full mt-1.5">
              <SmoothSparkline
                values={metrics.last7OrdersSeries}
                stroke="#185FA5"
                fillTop="#85B7EB"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {formatBDT(metrics.todayOrdersTotal)} today
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'today-orders' ? 'text-[#3749BB]' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'today-orders' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 2: Pending Orders (Amber Theme) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'pending-orders'}
          onClick={() => handleSelectOption('pending-orders')}
          style={{ '--stagger': 4 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'pending-orders'
              ? 'border-[#EF9F27] ring-2 ring-[#EF9F27]/20 bg-[#FAEEDA]/30'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Pending Orders</p>
              <p className="text-[11px] font-medium text-amber-700 mt-1 tabular-nums">
                {metrics.activeOrdersCount} active queue
              </p>
            </div>
            <div
              style={{ backgroundColor: 'var(--amber-bg)', color: 'var(--amber-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <Clock className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums">
              {animPendingOrdersCount}
            </p>
            <div className="mt-2.5">
              <div className="w-full h-1.5 rounded-full bg-amber-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-500"
                  style={{
                    width: `${
                      metrics.activeOrdersCount > 0
                        ? Math.min(
                            100,
                            Math.max(12, Math.round((metrics.pendingOnlyCount / metrics.activeOrdersCount) * 100))
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-500 font-mono-num mt-1 truncate">
                Value: {formatBDT(metrics.pendingOnlyTotal)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              Awaiting confirmation
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'pending-orders' ? 'text-amber-700' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'pending-orders' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 3: Total Sales (Blue Theme — circular icon, % vs prior period, amount, sparkline) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'total-sales'}
          onClick={() => handleSelectOption('total-sales')}
          style={{ '--stagger': 5 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'total-sales'
              ? 'border-[#3749BB] ring-2 ring-[#3749BB]/15 bg-[#E6F1FB]/25'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Total Sales</p>
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num mt-1 ${
                  totalSalesVsPrior.direction === 'down' ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {totalSalesVsPrior.direction === 'down' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <ArrowUpRight className="w-3 h-3" />
                )}
                <span>{totalSalesVsPrior.label} 30d</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--blue-bg)', color: 'var(--blue-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-lg sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums break-words">
              {formatBDT(animTotalSales)}
            </p>
            {totalSalesLakh && (
              <p className="text-[11px] font-semibold text-[#185FA5] font-mono-num">
                {totalSalesLakh}
              </p>
            )}
            <div className="h-7 w-full mt-1">
              <SmoothSparkline
                values={metrics.last7SalesSeries}
                stroke="#3749BB"
                fillTop="#85B7EB"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {sales.length} invoices
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'total-sales' ? 'text-[#3749BB]' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'total-sales' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 4: Low-Stock Alerts (Coral / Red Theme) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'low-stock'}
          onClick={() => handleSelectOption('low-stock')}
          style={{ '--stagger': 6 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'low-stock'
              ? 'border-[#F09595] ring-2 ring-rose-500/15 bg-[#FCEBEB]/35'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Low-Stock Alerts</p>
              <p className="text-[11px] font-medium text-rose-600 mt-1 tabular-nums">
                {metrics.outOfStockCount} out of stock
              </p>
            </div>
            <div
              style={{ backgroundColor: 'var(--red-bg)', color: 'var(--red-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p
              className={`text-xl sm:text-2xl font-bold font-mono-num tabular-nums ${
                metrics.lowStockProducts.length > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {animLowStockCount}
            </p>
            <div className="mt-2.5">
              <div className="w-full h-1.5 rounded-full bg-rose-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${metrics.healthyStockPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 font-mono-num mt-1">
                {metrics.healthyStockPct}% SKUs healthy
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              &lt; {stockThreshold} units
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'low-stock' ? 'text-rose-600' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'low-stock' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 5: Today's Sales (Blue/Indigo Theme) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'today-sales'}
          onClick={() => handleSelectOption('today-sales')}
          style={{ '--stagger': 7 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'today-sales'
              ? 'border-[#3749BB] ring-2 ring-[#3749BB]/15 bg-[#E6F1FB]/25'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Today&apos;s Sales</p>
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num mt-1 ${
                  todayVsYesterday.direction === 'down' ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {todayVsYesterday.direction === 'down' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <ArrowUpRight className="w-3 h-3" />
                )}
                <span>{todayVsYesterday.label}</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--blue-bg)', color: 'var(--blue-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <ShoppingCart className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-lg sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums break-words">
              {formatBDT(animTodaySales)}
            </p>
            <div className="h-7 w-full mt-1.5">
              <SmoothSparkline
                values={metrics.last7SalesSeries}
                stroke="#2563EB"
                fillTop="#93C5FD"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {metrics.todaySalesCount} {metrics.todaySalesCount === 1 ? 'invoice' : 'invoices'} today
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'today-sales' ? 'text-[#3749BB]' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'today-sales' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 6: This Month's Sales (Teal Theme — circular icon, % vs last month, amount, sparkline) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'month-sales'}
          onClick={() => handleSelectOption('month-sales')}
          style={{ '--stagger': 8 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'month-sales'
              ? 'border-[#5DCAA5] ring-2 ring-teal-500/20 bg-[#E1F5EE]/35'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">This Month&apos;s Sales</p>
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num mt-1 ${
                  monthSalesVsPrev.direction === 'down' ? 'text-rose-600' : 'text-teal-700'
                }`}
              >
                {monthSalesVsPrev.direction === 'down' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <ArrowUpRight className="w-3 h-3" />
                )}
                <span>{monthSalesVsPrev.label} vs last mo</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--teal-bg)', color: 'var(--teal-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <Calendar className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-lg sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums break-words">
              {formatBDT(animMonthSales)}
            </p>
            {monthSalesLakh && (
              <p className="text-[11px] font-semibold text-[#0F6E56] font-mono-num">
                {monthSalesLakh}
              </p>
            )}
            <div className="h-7 w-full mt-1">
              <SmoothSparkline
                values={metrics.monthSalesSeries}
                stroke="#0F766E"
                fillTop="#5DCAA5"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              Net: {formatBDT(metrics.monthProfit)}
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'month-sales' ? 'text-[#0F6E56]' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'month-sales' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 7: Total Profit / Net Profit (Green Theme — circular icon, % vs prior, amount, sparkline) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'net-profit'}
          onClick={() => handleSelectOption('net-profit')}
          style={{ '--stagger': 9 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'net-profit'
              ? 'border-[#97C459] ring-2 ring-emerald-500/20 bg-[#EAF3DE]/40'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Total Profit (Net)</p>
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num mt-1 ${
                  profitVsPrior.direction === 'down' ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {profitVsPrior.direction === 'down' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <ArrowUpRight className="w-3 h-3" />
                )}
                <span>{profitVsPrior.label} 30d</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--green-bg)', color: 'var(--green-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p
              className={`text-lg sm:text-2xl font-bold font-mono-num tabular-nums break-words ${
                metrics.totalProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {formatBDT(animNetProfit)}
            </p>
            {netProfitLakh && (
              <p className="text-[11px] font-semibold text-[#3B6D11] font-mono-num">
                {netProfitLakh}
              </p>
            )}
            <div className="h-7 w-full mt-1">
              <SmoothSparkline
                values={metrics.last7ProfitSeries}
                stroke="#059669"
                fillTop="#6EE7B7"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              Exp: {formatBDT(metrics.totalExpenses)}
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'net-profit' ? 'text-emerald-700' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'net-profit' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        {/* Card 8: Stock Value (Purple Theme — circular icon, % markup, amount, PROGRESS BAR instead of sparkline) */}
        <button
          type="button"
          aria-pressed={selectedOption === 'stock-value'}
          onClick={() => handleSelectOption('stock-value')}
          style={{ '--stagger': 10 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white rounded-[14px] p-4 flex flex-col justify-between text-left border cursor-pointer ${
            selectedOption === 'stock-value'
              ? 'border-[#AFA9EC] ring-2 ring-[#534AB7]/20 bg-[#EEEDFE]/40'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Stock Value</p>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-num text-[#534AB7] mt-1">
                <ArrowUpRight className="w-3 h-3" />
                <span>+{metrics.stockMarkupPct}% margin</span>
              </span>
            </div>
            <div
              style={{ backgroundColor: 'var(--purple-bg)', color: 'var(--purple-label)' }}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            >
              <Package className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2.5">
            <p className="text-lg sm:text-2xl font-bold text-slate-900 font-mono-num tabular-nums break-words">
              {formatBDT(animStockValue)}
            </p>
            {stockValueLakh && (
              <p className="text-[11px] font-semibold text-[#534AB7] font-mono-num">
                {stockValueLakh}
              </p>
            )}
            <div className="mt-2">
              <div className="w-full h-2 rounded-full bg-[#EEEDFE] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#534AB7] transition-all duration-500"
                  style={{
                    width: `${
                      metrics.totalRetailValue > 0
                        ? Math.min(
                            100,
                            Math.max(8, Math.round((metrics.totalStockValue / metrics.totalRetailValue) * 100))
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-slate-500 font-mono-num mt-1 truncate">
                Retail: {formatBDTLakh(metrics.totalRetailValue)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-slate-100 w-full">
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {metrics.totalUnits} units · Due: {formatBDT(metrics.totalDue)}
            </p>
            <span
              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 ${
                selectedOption === 'stock-value' ? 'text-[#534AB7]' : 'text-slate-400'
              }`}
            >
              <span>{selectedOption === 'stock-value' ? 'Open' : 'View'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>
      </div>

      {/* Selected Option Live Data & Automatic Daily Breakdown Panel */}
      {selectedOption && activeMeta && (
        <section
          ref={detailPanelRef}
          aria-label={`${activeMeta.label} details and daily auto data`}
          className="bg-white border border-slate-200 rounded-[14px] overflow-hidden shadow-xs"
        >
          {/* Panel Header + Date Filter */}
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#3749BB]" />
                <h3 className="text-base font-bold text-slate-900">
                  {activeMeta.label} — Live Data &amp; Daily Log
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-updated daily · Every entry saves automatically
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedOption !== 'low-stock' && selectedOption !== 'stock-value' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter(todayKey)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedDateFilter === todayKey
                        ? 'bg-[#081621] text-white border-[#081621]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter(yesterdayKey)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedDateFilter === yesterdayKey
                        ? 'bg-[#081621] text-white border-[#081621]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Yesterday
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter('all')}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedDateFilter === 'all'
                        ? 'bg-[#3749BB] text-white border-[#3749BB]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    All Days
                  </button>
                  <input
                    type="date"
                    value={selectedDateFilter === 'all' ? '' : selectedDateFilter}
                    onChange={(e) => setSelectedDateFilter(e.target.value || 'all')}
                    aria-label="Filter dashboard option by date"
                    className="min-h-[34px] px-2.5 py-1 text-xs font-mono-num bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </>
              )}

              {canNavigateTo(activeMeta.targetTab) && (
                <button
                  type="button"
                  onClick={() => onNavigate(activeMeta.targetTab)}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{activeMeta.targetLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {canNavigateTo('daily-closing') && (
                <button
                  type="button"
                  onClick={() => onNavigate('daily-closing')}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Daily Closing</span>
                </button>
              )}
            </div>
          </div>

          {/* Single-line Horizontal Scrollable Quick Option Tabs */}
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 overflow-x-auto no-scrollbar flex items-center gap-1.5">
            {DASHBOARD_OPTION_META.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSelectOption(opt.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedOption === opt.key
                    ? 'bg-[#081621] text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* 1. Today's Orders / Pending Orders View */}
          {(selectedOption === 'today-orders' || selectedOption === 'pending-orders') && (
            <div className="divide-y divide-slate-200">
              <div className="p-4 sm:p-5 bg-slate-50/40">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">
                  Daily Order Summary (Click a day to filter)
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Orders</th>
                        <th className="py-2 px-3 text-right">Pending</th>
                        <th className="py-2 px-3 text-right">Order Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyAutoRows.slice(0, 10).map((row) => {
                        const isSelected = selectedDateFilter === row.dateKey;
                        return (
                          <tr
                            key={row.dateKey}
                            onClick={() => setSelectedDateFilter(row.dateKey)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-blue-50/70 font-semibold' : 'hover:bg-slate-100/70'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono-num text-slate-800 whitespace-nowrap">
                              {formatDateShort(row.dateKey)}
                              {row.dateKey === todayKey && (
                                <span className="ml-2 text-[11px] font-sans font-bold text-[#3749BB]">
                                  (Today)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-800">
                              {row.ordersCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                              {row.pendingCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-900">
                              {formatBDT(row.ordersTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-700">
                    No {selectedOption === 'pending-orders' ? 'pending ' : ''}orders found for{' '}
                    {selectedDateFilter === 'all' ? 'all days' : formatDateShort(selectedDateFilter)}.
                  </p>
                  {canNavigateTo('orders') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('orders')}
                      className="mt-1 px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Open Customer Orders
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Order</th>
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-4">Items</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <p className="font-mono-num text-xs font-bold text-slate-900">
                              {ord.orderNumber || ord.id}
                            </p>
                            <p className="text-xs text-slate-500">{formatDateTime(ord.date)}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{ord.customerName}</p>
                            <p className="text-xs text-slate-500 font-mono-num">{ord.customerPhone}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {ord.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                            {ord.status}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                            {formatBDT(ord.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 2. Total Sales / Today's Sales / This Month's Sales View */}
          {(selectedOption === 'total-sales' ||
            selectedOption === 'today-sales' ||
            selectedOption === 'month-sales') && (
            <div className="divide-y divide-slate-200">
              <div className="p-4 sm:p-5 bg-slate-50/40">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">
                  Daily Sales Auto History (Click any day to view invoices)
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Invoices</th>
                        <th className="py-2 px-3 text-right">Sales Total</th>
                        <th className="py-2 px-3 text-right">Gross Profit</th>
                        <th className="py-2 px-3 text-right">Expenses</th>
                        <th className="py-2 px-3 text-right">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyAutoRows
                        .filter((r) =>
                          selectedOption === 'month-sales'
                            ? r.dateKey.startsWith(monthKey) || r.dateKey === todayKey
                            : true
                        )
                        .slice(0, 15)
                        .map((row) => {
                          const isSelected = selectedDateFilter === row.dateKey;
                          return (
                            <tr
                              key={row.dateKey}
                              onClick={() => setSelectedDateFilter(row.dateKey)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-blue-50/70 font-semibold' : 'hover:bg-slate-100/70'
                              }`}
                            >
                              <td className="py-2.5 px-3 font-mono-num text-slate-800 whitespace-nowrap">
                                {formatDateShort(row.dateKey)}
                                {row.dateKey === todayKey && (
                                  <span className="ml-2 text-[11px] font-sans font-bold text-[#3749BB]">
                                    (Today)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num text-slate-800">
                                {row.salesCount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num text-slate-900">
                                {formatBDT(row.salesTotal)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                                {formatBDT(row.grossProfit)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num text-rose-700">
                                {formatBDT(row.expensesTotal)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                                {formatBDT(row.netProfit)}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              {filteredSales.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-700">
                    No completed invoices for{' '}
                    {selectedDateFilter === 'all' ? 'this period' : formatDateShort(selectedDateFilter)}.
                  </p>
                  {canNavigateTo('pos') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('pos')}
                      className="mt-1 px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      View All Sales
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Invoice</th>
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-4">Payment</th>
                        <th className="py-2.5 px-4 text-right">Profit</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSales.map((sale) => (
                        <tr key={sale.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <p className="font-mono-num text-xs font-bold text-slate-900">
                              {sale.invoiceNumber}
                            </p>
                            <p className="text-xs text-slate-500">{formatDateTime(sale.date)}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{sale.customerName}</p>
                            <p className="text-xs text-slate-500 font-mono-num">
                              {sale.customerPhone}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {sale.paymentType}
                            {sale.dueAmount > 0 && (
                              <span className="block text-rose-600 font-mono-num font-semibold">
                                Due {formatBDT(sale.dueAmount)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-semibold whitespace-nowrap">
                            {formatBDT(sale.profit)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                            {formatBDT(sale.total)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(sale)}
                              className="text-xs font-semibold text-[#3749BB] hover:underline cursor-pointer"
                            >
                              Invoice
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 3. Net Profit (After Expenses) View */}
          {selectedOption === 'net-profit' && (
            <div className="divide-y divide-slate-200">
              <div className="p-4 sm:p-5 bg-slate-50/40">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">
                  Daily Profit &amp; Expense Breakdown (Click a day to filter expenses)
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Sales</th>
                        <th className="py-2 px-3 text-right">Gross Profit</th>
                        <th className="py-2 px-3 text-right">Expenses</th>
                        <th className="py-2 px-3 text-right">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyAutoRows.slice(0, 15).map((row) => (
                        <tr
                          key={row.dateKey}
                          onClick={() => setSelectedDateFilter(row.dateKey)}
                          className={`cursor-pointer transition-colors ${
                            selectedDateFilter === row.dateKey
                              ? 'bg-emerald-50/70 font-semibold'
                              : 'hover:bg-slate-100/70'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono-num text-slate-800 whitespace-nowrap">
                            {formatDateShort(row.dateKey)}
                            {row.dateKey === todayKey && (
                              <span className="ml-2 text-[11px] font-sans font-bold text-[#3749BB]">
                                (Today)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-slate-800">
                            {formatBDT(row.salesTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                            {formatBDT(row.grossProfit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-rose-700">
                            {formatBDT(row.expensesTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                            {formatBDT(row.netProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {filteredExpenses.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-700">
                    No shop expenses recorded for{' '}
                    {selectedDateFilter === 'all' ? 'all days' : formatDateShort(selectedDateFilter)}.
                  </p>
                  {canNavigateTo('expenses') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('expenses')}
                      className="mt-1 px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Open Expenses
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4">Note</th>
                        <th className="py-2.5 px-4">Method</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredExpenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-700 whitespace-nowrap">
                            {formatDateShort(exp.date)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {exp.category}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {exp.note || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {exp.paymentMethod}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-rose-700 whitespace-nowrap">
                            {formatBDT(exp.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 4. Low-Stock Alerts View */}
          {selectedOption === 'low-stock' && (
            <div className="divide-y divide-slate-200">
              <div className="px-4 sm:px-5 py-3 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-semibold text-slate-700">
                  Products below {stockThreshold} units ({metrics.lowStockProducts.length} items)
                </p>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                  <span>Alert Below</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    disabled={isReadOnly}
                    value={stockThreshold}
                    onChange={(e) => handleThresholdChange(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-bold font-mono-num text-center bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB] disabled:opacity-60"
                  />
                  <span>units</span>
                </label>
              </div>
              {metrics.lowStockProducts.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-800">
                    All products have at least {stockThreshold} units in stock.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">ID</th>
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4">Brand · Category</th>
                        <th className="py-2.5 px-4 text-right">Stock</th>
                        <th className="py-2.5 px-4 text-right">Cost</th>
                        <th className="py-2.5 px-4 text-right">Selling Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {metrics.lowStockProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-600">
                            {p.productCode || p.id}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {p.brand} · {p.category}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-rose-700 whitespace-nowrap">
                            {p.stock === 0 ? 'Out (0)' : `${p.stock} left`}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                            {formatBDT(p.buyingPrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                            {formatBDT(p.sellingPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 5. Total Stock Value View */}
          {selectedOption === 'stock-value' && (
            <div className="divide-y divide-slate-200">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:p-5 bg-slate-50/40 text-xs">
                <div>
                  <span className="text-slate-500">Total Cost Value</span>
                  <p className="text-sm font-bold font-mono-num text-slate-900 mt-0.5">
                    {formatBDT(metrics.totalStockValue)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Retail Value</span>
                  <p className="text-sm font-bold font-mono-num text-slate-900 mt-0.5">
                    {formatBDT(metrics.totalRetailValue)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Units in Stock</span>
                  <p className="text-sm font-bold font-mono-num text-slate-900 mt-0.5">
                    {metrics.totalUnits}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Customer Due</span>
                  <p className="text-sm font-bold font-mono-num text-amber-700 mt-0.5">
                    {formatBDT(metrics.totalDue)}
                  </p>
                </div>
              </div>
              {sortedStockProducts.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Package className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-700">No products in inventory yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">ID</th>
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4 text-right">Stock</th>
                        <th className="py-2.5 px-4 text-right">Unit Cost</th>
                        <th className="py-2.5 px-4 text-right">Total Value</th>
                        <th className="py-2.5 px-4 text-right">Retail Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedStockProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono-num text-xs text-slate-500">
                            {p.productCode || p.id}
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-slate-900">{p.name}</p>
                            <p className="text-xs text-slate-500">{p.brand} · {p.category}</p>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-slate-800">
                            {p.stock}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                            {formatBDT(p.buyingPrice)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                            {formatBDT(p.buyingPrice * p.stock)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                            {formatBDT(p.sellingPrice * p.stock)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. Sales Donut Charts: This Month & Previous Months */}
      <DashboardSalesCharts
        sales={sales}
        customerOrders={customerOrders}
        onOpenInvoice={onOpenInvoice}
      />

      {/* 7. Bottom Two-Column Section: Low Stock Alerts + Recent Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Low Stock Alert List */}
        <section
          style={{ '--stagger': 12 } as React.CSSProperties}
          className="dashboard-fade-up lg:col-span-5 bg-white border border-slate-200 rounded-[14px] overflow-hidden shadow-xs"
        >
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                style={{ backgroundColor: 'var(--red-bg)', color: 'var(--red-label)' }}
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Low-Stock Alerts
              </h3>
              {metrics.lowStockProducts.length > 0 && (
                <span className="text-xs font-bold font-mono-num text-rose-600">
                  ({metrics.lowStockProducts.length})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <span>Below</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={isReadOnly}
                  value={stockThreshold}
                  onChange={(e) => handleThresholdChange(Number(e.target.value))}
                  aria-label="Low stock threshold"
                  className="w-12 px-1.5 py-1 text-xs font-bold font-mono-num text-center text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB] disabled:opacity-60"
                />
              </label>
              {canNavigateTo('purchases') && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => onNavigate('purchases')}
                  className="text-xs font-semibold text-[#3749BB] hover:text-[#2a3998] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Stock In</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {metrics.lowStockProducts.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                All products are stocked at or above {stockThreshold} units.
              </p>
              <p className="text-xs text-slate-500">
                সব পণ্যের স্টক স্বাভাবিক আছে।
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.lowStockProducts.map((product) => {
                const isOut = product.stock === 0;
                const pct = isOut
                  ? 100
                  : Math.max(14, Math.min(100, Math.round((product.stock / Math.max(1, stockThreshold)) * 100)));
                const isCritical = isOut || pct <= 40;
                return (
                  <div
                    key={product.id}
                    className="px-4 py-3 flex items-center gap-3 transition-colors hover:bg-slate-50"
                  >
                    <ProductThumb product={product} />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {product.name}
                        </p>
                        <span
                          className={`text-xs font-bold tabular-nums shrink-0 ${
                            isOut ? 'text-rose-600' : isCritical ? 'text-rose-600' : 'text-amber-700'
                          }`}
                        >
                          {isOut ? 'Out of stock' : `${product.stock} left`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isCritical ? 'bg-rose-600' : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono-num shrink-0">
                          {formatBDT(product.buyingPrice)}
                        </span>
                      </div>
                    </div>

                    {canNavigateTo('purchases') && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => onNavigate('purchases')}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-blue-200 bg-[#E6F1FB] hover:bg-blue-100 text-[#0C447C] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Restock
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Sales */}
        <section
          style={{ '--stagger': 13 } as React.CSSProperties}
          className="dashboard-fade-up lg:col-span-7 bg-white border border-slate-200 rounded-[14px] overflow-hidden shadow-xs"
        >
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div
                style={{ backgroundColor: 'var(--green-bg)', color: 'var(--green-label)' }}
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              >
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Recent Sales
              </h3>
            </div>
            {canNavigateTo('reports') && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-[#3749BB] hover:text-[#2a3998] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>All Invoices</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {recentSales.length === 0 ? (
            <div className="p-8 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">No recent sales yet</p>
                <p className="text-xs text-slate-500">
                  Delivered customer orders and completed sales will appear here.
                </p>
              </div>
              {canNavigateTo('pos') && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="mt-1 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                >
                  Open Sales
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Invoice</th>
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-mono-num text-xs font-semibold text-slate-900">
                          {sale.invoiceNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(sale.date)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{sale.customerName}</p>
                        <p className="text-xs text-slate-500 font-mono-num">
                          {sale.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-slate-700">
                          {sale.paymentType}
                        </span>
                        {sale.dueAmount > 0 && (
                          <span className="block text-rose-600 font-semibold font-mono-num">
                            Due {formatBDT(sale.dueAmount)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {formatBDT(sale.total)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(sale)}
                          className="text-xs font-semibold text-[#3749BB] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Invoice
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
