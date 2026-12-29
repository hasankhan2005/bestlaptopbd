import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Laptop,
  PieChart,
  Receipt,
  X,
} from 'lucide-react';
import { CustomerOrder, Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import { useCountUp } from '../hooks/useCountUp';
import { formatBDT, formatDateTime, getBDTLakhLabel, toLocalMonthKey } from '../utils/format';
import {
  buildSalesExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';

interface DashboardSalesChartsProps {
  sales: Sale[];
  customerOrders?: CustomerOrder[];
  onOpenInvoice?: (sale: Sale) => void;
}

interface BrandSlice {
  id: string;
  label: string;
  amount: number;
  color: string;
}

interface MonthSlice {
  monthKey: string;
  year: number;
  monthIndex: number;
  shortLabel: string;
  fullLabel: string;
  salesTotal: number;
  ordersCount: number;
  color: string;
}

const BRAND_COLORS = [
  '#3749BB',
  '#0F766E',
  '#D97706',
  '#BE185D',
  '#6D28D9',
  '#DC2626',
  '#0284C7',
  '#059669',
  '#EA580C',
  '#64748B',
];

const MONTH_COLORS = [
  '#3749BB', // Jan
  '#0F766E', // Feb
  '#D97706', // Mar
  '#059669', // Apr
  '#BE185D', // May
  '#2563EB', // Jun
  '#65A30D', // Jul
  '#DC2626', // Aug
  '#7C3AED', // Sep
  '#EA580C', // Oct
  '#0891B2', // Nov
  '#9333EA', // Dec
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DONUT_RADIUS = 72;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

interface ComputedArc {
  id: string;
  color: string;
  startAngle: number;
  endAngle: number;
  isFullCircle: boolean;
}

function buildDonutArcs(
  items: { id: string; value: number; color: string }[]
): ComputedArc[] {
  const positive = items.filter((item) => item.value > 0);
  if (positive.length === 0) return [];
  if (positive.length === 1) {
    return [
      {
        id: positive[0].id,
        color: positive[0].color,
        startAngle: 0,
        endAngle: 360,
        isFullCircle: true,
      },
    ];
  }

  const total = positive.reduce((s, it) => s + it.value, 0);
  if (total <= 0) return [];

  const gapDeg = 1.6;
  const minSweep = 5;
  const rawSweeps = positive.map((it) => Math.max(minSweep, (it.value / total) * 360));
  const sweepSum = rawSweeps.reduce((s, v) => s + v, 0);
  const scale = 360 / sweepSum;

  let cursor = 0;
  return positive.map((it, idx) => {
    const rawAngle = rawSweeps[idx] * scale;
    const startAngle = cursor + gapDeg / 2;
    const endAngle = cursor + Math.max(gapDeg + 1, rawAngle) - gapDeg / 2;
    cursor += rawAngle;
    return {
      id: it.id,
      color: it.color,
      startAngle,
      endAngle: Math.min(startAngle + 358, endAngle),
      isFullCircle: false,
    };
  });
}

function formatOrdersLabel(count: number): string {
  return `${count} ${count === 1 ? 'order' : 'orders'}`;
}

export function DashboardSalesCharts({
  sales,
  customerOrders = [],
  onOpenInvoice,
}: DashboardSalesChartsProps) {
  const { state, notify } = useStore();
  // Keep month boundary reactive so Donut 1 & Donut 2 roll over automatically when a new month starts
  const [monthTick, setMonthTick] = useState(() => toLocalMonthKey(new Date().toISOString()));

  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = toLocalMonthKey(new Date().toISOString());
      setMonthTick((prev) => (prev === next ? prev : next));
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const [selectedPrevMonthKey, setSelectedPrevMonthKey] = useState<string | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<'this-month' | 'prev-months' | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'excel' | null>(null);

  // Exclude any sale linked to a cancelled customer order (defensive safeguard)
  const completedSales = useMemo(() => {
    const cancelledSaleIds = new Set<string>();
    for (const o of customerOrders) {
      if (o.status === 'Cancelled' && o.saleId) {
        cancelledSaleIds.add(o.saleId);
      }
    }
    return sales.filter((s) => {
      if (cancelledSaleIds.has(s.id)) return false;
      const d = new Date(s.date);
      return !Number.isNaN(d.getTime());
    });
  }, [sales, customerOrders]);

  // --- DONUT 1: Current Month Sales by Brand ---
  const currentMonthDonut = useMemo(() => {
    const now = new Date();
    const currentMonthKey = toLocalMonthKey(now.toISOString());
    const currentYear = now.getFullYear();
    const currentMonthIndex = now.getMonth();

    let totalSales = 0;
    let totalProfit = 0;
    let ordersCount = 0;
    const brandMap = new Map<string, number>();
    const monthSalesList: Sale[] = [];

    for (const sale of completedSales) {
      if (toLocalMonthKey(sale.date) !== currentMonthKey) continue;
      monthSalesList.push(sale);
      const saleTotal = Math.max(0, Number(sale.total) || 0);
      totalSales += saleTotal;
      totalProfit += Number(sale.profit) || 0;
      ordersCount += 1;

      const items = sale.items ?? [];
      if (items.length === 0) {
        brandMap.set('Other', (brandMap.get('Other') ?? 0) + saleTotal);
        continue;
      }

      const itemsSum = items.reduce((sum, it) => sum + Math.max(0, Number(it.lineTotal) || 0), 0);
      if (itemsSum <= 0) {
        const primaryBrand = (items[0].brand || 'Other').trim() || 'Other';
        brandMap.set(primaryBrand, (brandMap.get(primaryBrand) ?? 0) + saleTotal);
        continue;
      }

      // Proportionally distribute net invoice total across items so brand slices sum cleanly to totalSales
      for (const item of items) {
        const lineVal = Math.max(0, Number(item.lineTotal) || 0);
        const allocated = (lineVal / itemsSum) * saleTotal;
        const brandName = (item.brand || 'Other').trim() || 'Other';
        brandMap.set(brandName, (brandMap.get(brandName) ?? 0) + allocated);
      }
    }

    monthSalesList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const sortedRaw = Array.from(brandMap.entries())
      .map(([label, amount]) => ({ label, amount }))
      .filter((b) => b.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const roundedTotal = Math.round(totalSales);
    const roundedBrands: BrandSlice[] = sortedRaw.map((b, idx) => ({
      id: b.label,
      label: b.label,
      amount: Math.round(b.amount),
      color: BRAND_COLORS[idx % BRAND_COLORS.length],
    }));

    if (roundedBrands.length > 0) {
      const diff = roundedTotal - roundedBrands.reduce((s, b) => s + b.amount, 0);
      if (diff !== 0) {
        roundedBrands[0].amount = Math.max(0, roundedBrands[0].amount + diff);
      }
    }

    const arcs = buildDonutArcs(
      roundedBrands.map((b) => ({ id: b.id, value: b.amount, color: b.color }))
    );

    return {
      monthKey: currentMonthKey,
      monthLabel: `${MONTH_SHORT[currentMonthIndex]} ${currentYear}`,
      fullMonthLabel: `${MONTH_FULL[currentMonthIndex]} ${currentYear}`,
      totalSales: roundedTotal,
      totalProfit: Math.round(totalProfit),
      ordersCount,
      brands: roundedBrands,
      arcs,
      invoices: monthSalesList,
    };
  }, [completedSales, monthTick]);

  // --- DONUT 2: Completed Previous Months by Selected Year ---
  const previousMonthsData = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthKey = toLocalMonthKey(now.toISOString());

    const byMonth = new Map<
      string,
      {
        monthKey: string;
        year: number;
        monthIndex: number;
        salesTotal: number;
        ordersCount: number;
        invoices: Sale[];
      }
    >();
    const yearsSet = new Set<number>();

    for (const sale of completedSales) {
      const d = new Date(sale.date);
      const mKey = toLocalMonthKey(sale.date);
      if (mKey >= currentMonthKey) continue; // Completed months only (exclude current month)

      const year = d.getFullYear();
      const monthIndex = d.getMonth();
      yearsSet.add(year);

      const existing = byMonth.get(mKey) ?? {
        monthKey: mKey,
        year,
        monthIndex,
        salesTotal: 0,
        ordersCount: 0,
        invoices: [],
      };
      existing.salesTotal += Math.max(0, Number(sale.total) || 0);
      existing.ordersCount += 1;
      existing.invoices.push(sale);
      byMonth.set(mKey, existing);
    }

    const availableYears =
      yearsSet.size > 0
        ? Array.from(yearsSet).sort((a, b) => b - a)
        : [currentYear];

    const getYearMonths = (year: number): MonthSlice[] => {
      return Array.from(byMonth.values())
        .filter((m) => m.year === year)
        .sort((a, b) => a.monthIndex - b.monthIndex)
        .map((m) => ({
          monthKey: m.monthKey,
          year: m.year,
          monthIndex: m.monthIndex,
          shortLabel: MONTH_SHORT[m.monthIndex],
          fullLabel: MONTH_FULL[m.monthIndex],
          salesTotal: Math.round(m.salesTotal),
          ordersCount: m.ordersCount,
          color: MONTH_COLORS[m.monthIndex % MONTH_COLORS.length],
        }));
    };

    const getYearInvoices = (year: number, filterMonthKey?: string | null): Sale[] => {
      const list: Sale[] = [];
      for (const bucket of byMonth.values()) {
        if (bucket.year !== year) continue;
        if (filterMonthKey && bucket.monthKey !== filterMonthKey) continue;
        list.push(...bucket.invoices);
      }
      return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    };

    return {
      availableYears,
      getYearMonths,
      getYearInvoices,
    };
  }, [completedSales, monthTick]);

  const [selectedYear, setSelectedYear] = useState<number>(
    () => previousMonthsData.availableYears[0]
  );

  useEffect(() => {
    if (!previousMonthsData.availableYears.includes(selectedYear)) {
      setSelectedYear(previousMonthsData.availableYears[0]);
      setSelectedPrevMonthKey(null);
    }
  }, [previousMonthsData.availableYears, selectedYear]);

  const yearMonthSlices = useMemo(
    () => previousMonthsData.getYearMonths(selectedYear),
    [previousMonthsData, selectedYear]
  );

  const yearArcs = useMemo(
    () =>
      buildDonutArcs(
        yearMonthSlices.map((m) => ({
          id: m.monthKey,
          value: m.salesTotal,
          color: m.color,
        }))
      ),
    [yearMonthSlices]
  );

  const yearTotalSales = useMemo(
    () => yearMonthSlices.reduce((sum, m) => sum + m.salesTotal, 0),
    [yearMonthSlices]
  );

  const yearTotalOrders = useMemo(
    () => yearMonthSlices.reduce((sum, m) => sum + m.ordersCount, 0),
    [yearMonthSlices]
  );

  const activeMonthSlice = useMemo(
    () =>
      selectedPrevMonthKey
        ? yearMonthSlices.find((m) => m.monthKey === selectedPrevMonthKey) ?? null
        : null,
    [selectedPrevMonthKey, yearMonthSlices]
  );

  const bestMonthSlice = useMemo(() => {
    if (yearMonthSlices.length === 0) return null;
    return yearMonthSlices.reduce<MonthSlice | null>((best, curr) => {
      if (!best) return curr;
      if (curr.salesTotal > best.salesTotal) return curr;
      if (curr.salesTotal === best.salesTotal && curr.ordersCount > best.ordersCount) return curr;
      return best;
    }, null);
  }, [yearMonthSlices]);

  // Tapping outside Donut 2 segments returns center to year total (unless clicking inside the history page)
  useEffect(() => {
    if (!selectedPrevMonthKey) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (
        target.closest('[data-donut2-segment="true"]') ||
        target.closest('[data-donut-history-panel="true"]')
      ) {
        return;
      }
      setSelectedPrevMonthKey(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [selectedPrevMonthKey]);

  // Invoices & metrics for the expanded history panel below
  const historyPanelData = useMemo(() => {
    if (!expandedHistory) return null;

    const invoices =
      expandedHistory === 'this-month'
        ? currentMonthDonut.invoices
        : previousMonthsData.getYearInvoices(selectedYear, selectedPrevMonthKey);

    const totalSales = invoices.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const totalProfit = invoices.reduce((sum, s) => sum + (Number(s.profit) || 0), 0);
    const totalDue = invoices.reduce((sum, s) => sum + (Number(s.dueAmount) || 0), 0);
    const totalUnits = invoices.reduce(
      (sum, s) =>
        sum + (s.items ?? []).reduce((isum, it) => isum + (Number(it.quantity) || 0), 0),
      0
    );

    const productQty = new Map<string, { name: string; qty: number; rev: number }>();
    for (const s of invoices) {
      for (const it of s.items ?? []) {
        const key = it.productId || it.productName;
        const entry = productQty.get(key) ?? { name: it.productName, qty: 0, rev: 0 };
        entry.qty += Number(it.quantity) || 0;
        entry.rev += Number(it.lineTotal) || 0;
        productQty.set(key, entry);
      }
    }

    let topProduct: { name: string; qty: number; rev: number } | null = null;
    for (const entry of productQty.values()) {
      if (
        !topProduct ||
        entry.qty > topProduct.qty ||
        (entry.qty === topProduct.qty && entry.rev > topProduct.rev)
      ) {
        topProduct = entry;
      }
    }

    const title =
      expandedHistory === 'this-month'
        ? `This Month — ${currentMonthDonut.fullMonthLabel}`
        : activeMonthSlice
        ? `Previous Months — ${activeMonthSlice.fullLabel} ${activeMonthSlice.year}`
        : `Previous Months — ${selectedYear} (Completed Months)`;

    return {
      title,
      invoices,
      totalSales: Math.round(totalSales),
      totalProfit: Math.round(totalProfit),
      totalDue: Math.round(totalDue),
      totalUnits,
      topProduct,
    };
  }, [
    expandedHistory,
    currentMonthDonut,
    previousMonthsData,
    selectedYear,
    selectedPrevMonthKey,
    activeMonthSlice,
  ]);

  const handleToggleDonut1History = () => {
    setExpandedHistory((prev) => (prev === 'this-month' ? null : 'this-month'));
  };

  const handleToggleDonut2Circle = () => {
    if (expandedHistory === 'prev-months' && !selectedPrevMonthKey) {
      setExpandedHistory(null);
      return;
    }
    if (expandedHistory === 'prev-months' && selectedPrevMonthKey) {
      setSelectedPrevMonthKey(null);
      setExpandedHistory(null);
      return;
    }
    setExpandedHistory('prev-months');
  };

  const handleToggleDonut2Segment = (
    monthKey: string,
    e: React.MouseEvent | React.KeyboardEvent
  ) => {
    e.stopPropagation();
    if (selectedPrevMonthKey === monthKey && expandedHistory === 'prev-months') {
      setSelectedPrevMonthKey(null);
      setExpandedHistory(null);
      return;
    }
    setSelectedPrevMonthKey(monthKey);
    setExpandedHistory('prev-months');
  };

  const handleExportHistory = async (format: 'pdf' | 'excel') => {
    if (!historyPanelData || exportingFormat) return;
    setExportingFormat(format);
    try {
      const slug =
        expandedHistory === 'this-month'
          ? `this-month-${currentMonthDonut.monthKey}`
          : activeMonthSlice
          ? `month-${activeMonthSlice.monthKey}`
          : `year-${selectedYear}`;
      const ds = buildSalesExportDataset(
        historyPanelData.invoices,
        historyPanelData.title,
        `${historyPanelData.invoices.length} Completed Invoices · ${historyPanelData.totalUnits} Units`,
        `best-laptop-bd-${slug}`
      );
      if (format === 'pdf') {
        const fileName = await exportDatasetToPdf(ds, state.settings);
        notify(`PDF ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
      } else {
        const fileName = exportDatasetToExcel(ds, state.settings);
        notify(`Excel ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
      }
    } catch (err) {
      console.error('History export failed:', err);
      notify('ফাইল তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const animDonut1Total = useCountUp(currentMonthDonut.totalSales, 820);
  const animDonut1Orders = useCountUp(currentMonthDonut.ordersCount, 760);
  const donut1CenterAmount = formatBDT(animDonut1Total);
  const donut1LakhHint = getBDTLakhLabel(currentMonthDonut.totalSales);

  const donut2DisplaySales = activeMonthSlice ? activeMonthSlice.salesTotal : yearTotalSales;
  const donut2DisplayOrders = activeMonthSlice ? activeMonthSlice.ordersCount : yearTotalOrders;
  const animDonut2Total = useCountUp(donut2DisplaySales, 820);
  const animDonut2Orders = useCountUp(donut2DisplayOrders, 760);
  const donut2CenterAmount = formatBDT(animDonut2Total);
  const donut2LakhHint = getBDTLakhLabel(donut2DisplaySales);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* DONUT 1: This Month · চলতি মাস */}
        <section
          style={{ '--stagger': 10 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white border rounded-[14px] p-4 shadow-xs flex flex-col justify-between min-w-0 ${
            expandedHistory === 'this-month'
              ? 'border-[#3749BB] ring-2 ring-[#3749BB]/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">
                This Month
              </h3>
              <span className="text-xs text-slate-500 font-mono-num shrink-0">
                {currentMonthDonut.monthLabel} · Brand Sales
              </span>
            </div>

            <div className="py-4 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={handleToggleDonut1History}
                aria-expanded={expandedHistory === 'this-month'}
                aria-label={`This month brand sales donut chart: ${formatBDT(
                  currentMonthDonut.totalSales
                )}, ${formatOrdersLabel(currentMonthDonut.ordersCount)}. Click to ${
                  expandedHistory === 'this-month' ? 'hide' : 'view'
                } detailed sales history.`}
                className="relative w-[156px] h-[156px] sm:w-[188px] sm:h-[188px] shrink-0 rounded-full cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3749BB]"
              >
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  <circle
                    cx="100"
                    cy="100"
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="28"
                  />
                  {currentMonthDonut.arcs.map((arc, idx) => {
                    const sweepDeg = arc.isFullCircle
                      ? 360
                      : Math.max(1, arc.endAngle - arc.startAngle);
                    const arcLen = (sweepDeg / 360) * DONUT_CIRCUMFERENCE;
                    return (
                      <circle
                        key={arc.id}
                        cx="100"
                        cy="100"
                        r={DONUT_RADIUS}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth={expandedHistory === 'this-month' ? 31 : 28}
                        strokeDasharray={`${arcLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                        transform={`rotate(${((arc.isFullCircle ? 0 : arc.startAngle) - 90).toFixed(
                          2
                        )} 100 100)`}
                        style={
                          {
                            '--arc-len': `${arcLen.toFixed(2)}`,
                            '--seg-idx': idx,
                          } as React.CSSProperties
                        }
                        className="donut-segment-draw transition-[stroke-width,opacity] duration-200 group-hover:opacity-90"
                      />
                    );
                  })}
                </svg>

                {/* Center Label */}
                <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 sm:px-6 text-center">
                  <span
                    className={`${
                      donut1CenterAmount.length >= 10
                        ? 'text-xs sm:text-sm'
                        : 'text-sm sm:text-base'
                    } font-bold font-mono-num text-slate-900 leading-tight break-all sm:break-normal`}
                  >
                    {donut1CenterAmount}
                  </span>
                  {donut1LakhHint && (
                    <span className="text-[10px] font-semibold text-[#3749BB] font-mono-num leading-tight mt-0.5">
                      {donut1LakhHint}
                    </span>
                  )}
                  <span className="text-[11px] sm:text-xs text-slate-500 font-medium leading-tight mt-0.5 tabular-nums">
                    {formatOrdersLabel(animDonut1Orders)}
                  </span>
                </span>
              </button>
              <span className="mt-2 text-[11px] text-slate-400 font-medium">
                {expandedHistory === 'this-month' ? 'Tap circle to hide' : 'Tap circle for history'}
              </span>
            </div>
          </div>

          {/* Compact Legend */}
          <div className="pt-3 border-t border-slate-100">
            {currentMonthDonut.brands.length === 0 ? (
              <div className="py-3 px-2 text-center space-y-1.5">
                <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <PieChart className="w-4 h-4" />
                </div>
                <p className="text-xs font-medium text-slate-600">
                  No brand sales recorded this month yet
                </p>
                <p className="text-[11px] text-slate-400">
                  Complete an invoice to see brand distribution.
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                {currentMonthDonut.brands.map((brand) => (
                  <li
                    key={brand.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: brand.color }}
                      />
                      <span className="text-slate-600 font-medium truncate">
                        {brand.label}
                      </span>
                    </div>
                    <span className="font-mono-num font-semibold text-slate-900 shrink-0">
                      {formatBDT(brand.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* DONUT 2: Previous Months · আগের মাস */}
        <section
          style={{ '--stagger': 11 } as React.CSSProperties}
          className={`dashboard-fade-up dashboard-card-lift bg-white border rounded-[14px] p-4 shadow-xs flex flex-col justify-between min-w-0 ${
            expandedHistory === 'prev-months'
              ? 'border-[#3749BB] ring-2 ring-[#3749BB]/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">
                Previous Months
              </h3>

              <div className="relative shrink-0">
                <select
                  aria-label="Select completed sales year"
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setSelectedPrevMonthKey(null);
                  }}
                  className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg pl-3 pr-7 py-1 text-xs font-bold font-mono-num text-slate-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                >
                  {previousMonthsData.availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="py-4 flex flex-col items-center justify-center">
              <div
                onClick={handleToggleDonut2Circle}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleDonut2Circle();
                  }
                }}
                aria-expanded={expandedHistory === 'prev-months'}
                aria-label={`Previous completed months sales donut chart for ${selectedYear}: ${formatBDT(
                  donut2DisplaySales
                )}, ${formatOrdersLabel(donut2DisplayOrders)}. Click to ${
                  expandedHistory === 'prev-months' ? 'hide' : 'view'
                } detailed sales history.`}
                className="relative w-[156px] h-[156px] sm:w-[188px] sm:h-[188px] shrink-0 rounded-full cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3749BB]"
              >
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  <circle
                    cx="100"
                    cy="100"
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="28"
                  />
                  {yearArcs.map((arc, idx) => {
                    const isSelected = selectedPrevMonthKey === arc.id;
                    const dimmed = Boolean(selectedPrevMonthKey && !isSelected);
                    const monthSlice = yearMonthSlices.find((m) => m.monthKey === arc.id);
                    const sweepDeg = arc.isFullCircle
                      ? 360
                      : Math.max(1, arc.endAngle - arc.startAngle);
                    const arcLen = (sweepDeg / 360) * DONUT_CIRCUMFERENCE;

                    return (
                      <circle
                        key={arc.id}
                        data-donut2-segment="true"
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        aria-label={
                          monthSlice
                            ? `${monthSlice.fullLabel}: ${formatBDT(
                                monthSlice.salesTotal
                              )}, ${formatOrdersLabel(monthSlice.ordersCount)}`
                            : undefined
                        }
                        cx="100"
                        cy="100"
                        r={DONUT_RADIUS}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth={
                          isSelected
                            ? 32
                            : expandedHistory === 'prev-months'
                            ? 30
                            : 28
                        }
                        strokeDasharray={`${arcLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                        transform={`rotate(${((arc.isFullCircle ? 0 : arc.startAngle) - 90).toFixed(
                          2
                        )} 100 100)`}
                        opacity={dimmed ? 0.35 : 1}
                        style={
                          {
                            '--arc-len': `${arcLen.toFixed(2)}`,
                            '--seg-idx': idx,
                          } as React.CSSProperties
                        }
                        onClick={(e) => handleToggleDonut2Segment(arc.id, e)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleDonut2Segment(arc.id, e);
                          }
                        }}
                        className="donut-segment-draw cursor-pointer transition-[stroke-width,opacity] duration-200 hover:opacity-90 focus:outline-none"
                      />
                    );
                  })}
                </svg>

                {/* Center Label (clicking center circle also toggles Donut 2 history page) */}
                <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 sm:px-6 text-center">
                  {activeMonthSlice && (
                    <span className="text-[10px] sm:text-xs font-bold text-[#3749BB] leading-tight truncate max-w-[76px] sm:max-w-[104px] mb-0.5">
                      {activeMonthSlice.fullLabel}
                    </span>
                  )}
                  <span
                    className={`${
                      donut2CenterAmount.length >= 10
                        ? 'text-xs sm:text-sm'
                        : 'text-sm sm:text-base'
                    } font-bold font-mono-num text-slate-900 leading-tight break-all sm:break-normal`}
                  >
                    {donut2CenterAmount}
                  </span>
                  {donut2LakhHint && (
                    <span className="text-[10px] font-semibold text-[#3749BB] font-mono-num leading-tight mt-0.5">
                      {donut2LakhHint}
                    </span>
                  )}
                  <span className="text-[11px] sm:text-xs text-slate-500 font-medium leading-tight mt-0.5 tabular-nums">
                    {formatOrdersLabel(animDonut2Orders)}
                  </span>
                </span>
              </div>
              <span className="mt-2 text-[11px] text-slate-400 font-medium">
                {expandedHistory === 'prev-months' ? 'Tap circle to hide' : 'Tap circle for history'}
              </span>
            </div>
          </div>

          {/* Best Month Highlight & Compact Legend */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            {bestMonthSlice && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#E6F1FB]/70 border border-[#85B7EB]/50 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0C447C] min-w-0 truncate">
                  <Award className="w-3.5 h-3.5 text-[#185FA5] shrink-0" />
                  <span className="truncate">Best month: {bestMonthSlice.fullLabel}</span>
                </span>
                <span className="font-mono-num font-bold text-[#0C447C] shrink-0">
                  {formatBDT(bestMonthSlice.salesTotal)}
                </span>
              </div>
            )}

            {yearMonthSlices.length === 0 ? (
              <div className="py-3 px-2 text-center space-y-1.5">
                <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <p className="text-xs font-medium text-slate-600">
                  No completed months in {selectedYear} yet
                </p>
                <p className="text-[11px] text-slate-400">
                  Past months appear automatically as months finish.
                </p>
              </div>
            ) : (
              <ul className="space-y-1 max-h-32 overflow-y-auto pr-0.5">
                {yearMonthSlices.map((m) => {
                  const isSelected = selectedPrevMonthKey === m.monthKey;
                  return (
                    <li key={m.monthKey}>
                      <button
                        type="button"
                        data-donut2-segment="true"
                        onClick={(e) => handleToggleDonut2Segment(m.monthKey, e)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-100 font-bold text-slate-900'
                            : 'hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: m.color }}
                          />
                          <span className="truncate">
                            <span className="sm:hidden">{m.shortLabel}</span>
                            <span className="hidden sm:inline">{m.fullLabel}</span>
                          </span>
                        </div>
                        <span className="font-mono-num font-semibold text-slate-900 shrink-0">
                          {formatBDT(m.salesTotal)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Expandable History Page below the two donuts */}
      {historyPanelData && (
        <section
          data-donut-history-panel="true"
          className="bg-white border border-slate-200 rounded-[14px] overflow-hidden shadow-xs"
        >
          {/* History Header */}
          <div className="px-4 sm:px-5 py-3.5 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#EF4A23] shrink-0" />
              <div className="min-w-0">
                <h4 className="text-sm font-bold truncate">{historyPanelData.title}</h4>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {historyPanelData.invoices.length}{' '}
                  {historyPanelData.invoices.length === 1 ? 'invoice' : 'invoices'} ·{' '}
                  {historyPanelData.totalUnits}{' '}
                  {historyPanelData.totalUnits === 1 ? 'unit' : 'units'} sold
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleExportHistory('pdf')}
                disabled={exportingFormat !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EF4A23] hover:bg-[#d83e19] text-xs font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-60"
                title="Download this history as PDF"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{exportingFormat === 'pdf' ? 'PDF...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportHistory('excel')}
                disabled={exportingFormat !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-60"
                title="Download this history as Excel"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingFormat === 'excel' ? 'Excel...' : 'Excel'}</span>
              </button>
              {expandedHistory === 'prev-months' && activeMonthSlice && (
                <button
                  type="button"
                  onClick={() => setSelectedPrevMonthKey(null)}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  All {selectedYear}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExpandedHistory(null);
                  if (expandedHistory === 'prev-months') {
                    setSelectedPrevMonthKey(null);
                  }
                }}
                aria-label="Close sales history page"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Period Totals Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200">
            <div>
              <p className="text-[11px] text-slate-500">Total Sales</p>
              <p className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                {formatBDT(historyPanelData.totalSales)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Total Profit</p>
              <p
                className={`text-base font-bold font-mono-num mt-0.5 ${
                  historyPanelData.totalProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatBDT(historyPanelData.totalProfit)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Completed Invoices</p>
              <p className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                {historyPanelData.invoices.length}
                {historyPanelData.totalDue > 0 && (
                  <span className="text-xs font-semibold text-rose-600 ml-1.5">
                    (Due {formatBDT(historyPanelData.totalDue)})
                  </span>
                )}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Laptop className="w-3 h-3 text-[#3749BB] shrink-0" />
                <span>Top Product</span>
              </p>
              <p className="text-xs font-bold text-slate-900 truncate mt-1">
                {historyPanelData.topProduct
                  ? `${historyPanelData.topProduct.name} (${historyPanelData.topProduct.qty})`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Complete Invoice List Table */}
          {historyPanelData.invoices.length === 0 ? (
            <div className="p-8 text-center">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                No completed invoices found for this period.
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                এই সময়ে এখনো কোনো সম্পূর্ণ ইনভয়েস নেই।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Invoice & Date</th>
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4">Items Sold</th>
                    <th className="py-2.5 px-4">Payment</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Profit</th>
                    {onOpenInvoice && <th className="py-2.5 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {historyPanelData.invoices.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono-num text-xs font-bold text-slate-900">
                          {sale.invoiceNumber}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateTime(sale.date)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{sale.customerName}</p>
                        <p className="text-[11px] text-slate-500 font-mono-num">
                          {sale.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-4 min-w-[200px] max-w-[300px]">
                        <ul className="space-y-0.5 text-xs text-slate-700">
                          {(sale.items ?? []).map((it, idx) => (
                            <li key={`${sale.id}-${it.productId}-${idx}`} className="truncate">
                              <span className="font-semibold text-slate-900">
                                {it.quantity}×
                              </span>{' '}
                              {it.productName}
                              {it.brand ? (
                                <span className="text-slate-400"> · {it.brand}</span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                        {sale.notes && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {sale.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span
                          className={`font-semibold ${
                            sale.dueAmount > 0 ? 'text-rose-600' : 'text-slate-700'
                          }`}
                        >
                          {sale.paymentType}
                        </span>
                        {sale.dueAmount > 0 && (
                          <span className="block text-[11px] text-rose-600 font-mono-num">
                            Due {formatBDT(sale.dueAmount)}
                          </span>
                        )}
                        {sale.transactionId && (
                          <span className="block text-[11px] text-slate-400 font-mono-num">
                            Trx: {sale.transactionId}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono-num font-bold text-slate-900">
                        {formatBDT(sale.total)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right whitespace-nowrap font-mono-num font-semibold ${
                          sale.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {formatBDT(sale.profit)}
                      </td>
                      {onOpenInvoice && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(sale)}
                            className="text-xs font-semibold text-[#3749BB] hover:underline cursor-pointer"
                          >
                            Invoice
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
