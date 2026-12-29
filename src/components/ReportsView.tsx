import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  Clock,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  PackageX,
  Search,
  TrendingUp,
} from 'lucide-react';
import { PaymentType, Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import {
  downloadCsvFile,
  formatBDT,
  formatDateShort,
  formatDateTime,
  toLocalDateKey,
  toLocalMonthKey,
} from '../utils/format';
import {
  ExportDataset,
  buildBestBrandsExportDataset,
  buildDeadStockExportDataset,
  buildSalesExportDataset,
  buildTopCustomersExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';
import {
  computeBestSellingBrands,
  computeDeadStockReport,
  computeTopCustomers,
} from '../utils/reportAnalytics';

interface ReportsViewProps {
  onOpenInvoice: (sale: Sale) => void;
}

function getDateKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return toLocalDateKey(trimmed);
}

function getMonthKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  return toLocalMonthKey(trimmed);
}

function barWidthClass(sales: number, maxSales: number): string {
  if (sales <= 0 || maxSales <= 0) return 'w-0';
  const pct = (sales / maxSales) * 100;
  if (pct >= 95) return 'w-full';
  if (pct >= 85) return 'w-11/12';
  if (pct >= 75) return 'w-10/12';
  if (pct >= 65) return 'w-8/12';
  if (pct >= 55) return 'w-7/12';
  if (pct >= 45) return 'w-6/12';
  if (pct >= 35) return 'w-5/12';
  if (pct >= 25) return 'w-4/12';
  if (pct >= 15) return 'w-3/12';
  if (pct >= 8) return 'w-2/12';
  return 'w-1/12';
}

export function ReportsView({ onOpenInvoice }: ReportsViewProps) {
  const { state, notify } = useStore();
  const { sales, expenses = [], products = [], purchases = [], customers = [], brands = [] } = state;

  const [periodMode, setPeriodMode] = useState<'daily' | 'monthly' | 'range' | 'all'>('monthly');
  const [selectedDate, setSelectedDate] = useState(() =>
    toLocalDateKey(new Date().toISOString())
  );
  const [selectedMonth, setSelectedMonth] = useState(() =>
    toLocalMonthKey(new Date().toISOString())
  );
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toLocalDateKey(d.toISOString());
  });
  const [toDate, setToDate] = useState(() =>
    toLocalDateKey(new Date().toISOString())
  );
  const [deadStockDays, setDeadStockDays] = useState<number>(60);
  const [includeRecentUnsold, setIncludeRecentUnsold] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [exportingType, setExportingType] = useState<string | null>(null);

  const periodSales = useMemo(() => {
    if (periodMode === 'all') return sales;
    return sales.filter((s) => {
      const key = getDateKey(s.date);
      if (periodMode === 'daily') return key === selectedDate;
      if (periodMode === 'monthly') return getMonthKey(s.date) === selectedMonth;
      if (fromDate && key < fromDate) return false;
      if (toDate && key > toDate) return false;
      return true;
    });
  }, [sales, periodMode, selectedDate, selectedMonth, fromDate, toDate]);

  const periodExpenses = useMemo(() => {
    if (periodMode === 'all') return expenses;
    return expenses.filter((e) => {
      const key = getDateKey(e.date);
      if (periodMode === 'daily') return key === selectedDate;
      if (periodMode === 'monthly') return getMonthKey(e.date) === selectedMonth;
      if (fromDate && key < fromDate) return false;
      if (toDate && key > toDate) return false;
      return true;
    });
  }, [expenses, periodMode, selectedDate, selectedMonth, fromDate, toDate]);

  const periodStats = useMemo(() => {
    const revenue = periodSales.reduce((sum, s) => sum + s.total, 0);
    const grossProfit = periodSales.reduce((sum, s) => sum + s.profit, 0);
    const expensesTotal = periodExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossProfit - expensesTotal;
    const collected = periodSales.reduce((sum, s) => sum + s.paidAmount, 0);
    const due = periodSales.reduce((sum, s) => sum + s.dueAmount, 0);
    const unitsSold = periodSales.reduce(
      (sum, s) => sum + s.items.reduce((isum, i) => isum + i.quantity, 0),
      0
    );
    const marginPct = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;

    const byMethod: Record<PaymentType, number> = {
      Cash: 0,
      bKash: 0,
      Nagad: 0,
      Rocket: 0,
      Card: 0,
      Due: 0,
    };
    for (const s of periodSales) {
      byMethod[s.paymentType] = (byMethod[s.paymentType] ?? 0) + s.total;
    }

    return {
      revenue,
      grossProfit,
      expensesTotal,
      profit: netProfit,
      collected,
      due,
      unitsSold,
      marginPct,
      byMethod,
    };
  }, [periodSales, periodExpenses]);

  // Last 7 days bar series
  const dailyTrend = useMemo(() => {
    const days: {
      key: string;
      label: string;
      sales: number;
      grossProfit: number;
      expenses: number;
      profit: number;
    }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = toLocalDateKey(d.toISOString());
      const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      const matchingSales = sales.filter((s) => getDateKey(s.date) === key);
      const matchingExp = expenses.filter((e) => getDateKey(e.date) === key);
      const gross = matchingSales.reduce((sum, s) => sum + s.profit, 0);
      const expTotal = matchingExp.reduce((sum, e) => sum + e.amount, 0);
      days.push({
        key,
        label,
        sales: matchingSales.reduce((sum, s) => sum + s.total, 0),
        grossProfit: gross,
        expenses: expTotal,
        profit: gross - expTotal,
      });
    }
    const maxSales = Math.max(1, ...days.map((d) => d.sales));
    return { days, maxSales };
  }, [sales, expenses]);

  // Best-selling products for the selected period / date range
  const bestSellers = useMemo(() => {
    const map = new Map<
      string,
      { productId: string; name: string; brand: string; units: number; revenue: number; profit: number }
    >();
    for (const sale of periodSales) {
      const discountRatio =
        sale.subtotal > 0 ? Math.max(0, 1 - sale.discount / sale.subtotal) : 1;
      for (const item of sale.items) {
        const existing = map.get(item.productId) ?? {
          productId: item.productId,
          name: item.productName,
          brand: item.brand,
          units: 0,
          revenue: 0,
          profit: 0,
        };
        const netRev = Math.round(item.lineTotal * discountRatio);
        const cost = item.buyingPrice * item.quantity;
        existing.units += item.quantity;
        existing.revenue += netRev;
        existing.profit += netRev - cost;
        map.set(item.productId, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 8);
  }, [periodSales]);

  const bestSellingBrands = useMemo(
    () => computeBestSellingBrands(periodSales, brands),
    [periodSales, brands]
  );

  const deadStockSummary = useMemo(
    () =>
      computeDeadStockReport(
        products,
        sales,
        purchases,
        deadStockDays,
        includeRecentUnsold
      ),
    [products, sales, purchases, deadStockDays, includeRecentUnsold]
  );

  const topCustomers = useMemo(
    () => computeTopCustomers(periodSales, customers),
    [periodSales, customers]
  );

  const periodFileSlug =
    periodMode === 'daily'
      ? selectedDate
      : periodMode === 'monthly'
      ? selectedMonth
      : periodMode === 'all'
      ? 'all-time'
      : `${fromDate}_to_${toDate}`;

  const periodSubtitle =
    periodMode === 'daily'
      ? `Daily · ${selectedDate}`
      : periodMode === 'monthly'
      ? `Monthly · ${selectedMonth}`
      : periodMode === 'all'
      ? 'All Time'
      : `Date Range · ${fromDate} to ${toDate}`;

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return periodSales;
    return periodSales.filter(
      (s) =>
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q)
    );
  }, [periodSales, invoiceSearch]);

  const handleExportCsv = () => {
    const headers = [
      'Invoice Number',
      'Date',
      'Customer Name',
      'Customer Phone',
      'Items',
      'Subtotal (BDT)',
      'Discount (BDT)',
      'Delivery Charge (BDT)',
      'Total (BDT)',
      'Profit (BDT)',
      'Payment Type',
      'Paid (BDT)',
      'Due (BDT)',
    ];
    const rows = periodSales.map((s) => [
      s.invoiceNumber,
      formatDateTime(s.date),
      s.customerName,
      s.customerPhone,
      s.items.map((i) => `${i.productName} x${i.quantity}`).join('; '),
      s.subtotal,
      s.discount,
      s.deliveryCharge ?? 0,
      s.total,
      s.profit,
      s.paymentType,
      s.paidAmount,
      s.dueAmount,
    ]);
    downloadCsvFile(headers, rows, `best-laptop-bd-report-${periodFileSlug}.csv`);
    notify(`Exported ${periodSales.length} sales records to CSV`);
  };

  const buildActivePeriodDataset = () => {
    return buildSalesExportDataset(
      periodSales,
      'Sales & Accounts Report',
      periodSubtitle,
      `best-laptop-bd-sales-${periodFileSlug}`,
      periodExpenses
    );
  };

  const runDatasetExport = async (
    key: string,
    format: 'pdf' | 'excel' | 'csv',
    dataset: ExportDataset
  ) => {
    if (exportingType) return;
    if (format === 'csv') {
      downloadCsvFile(
        dataset.columns.map((c) => c.header),
        dataset.rows,
        `${dataset.filenameBase}.csv`
      );
      notify(`Exported ${dataset.title} to CSV`, 'success');
      return;
    }
    setExportingType(`${key}-${format}`);
    try {
      const fileName =
        format === 'pdf'
          ? await exportDatasetToPdf(dataset, state.settings)
          : exportDatasetToExcel(dataset, state.settings);
      notify(
        `${format === 'pdf' ? 'PDF' : 'Excel'} ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`,
        'success'
      );
    } catch (err) {
      console.error(`Report ${format} export failed:`, err);
      notify(`${format === 'pdf' ? 'PDF' : 'Excel'} তৈরি করতে সমস্যা হয়েছে।`, 'error');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPdf = async () => {
    await runDatasetExport('main', 'pdf', buildActivePeriodDataset());
  };

  const handleExportExcel = () => {
    void runDatasetExport('main', 'excel', buildActivePeriodDataset());
  };

  return (
    <div className="space-y-6">
      {/* Period Selector + Date Range + CSV Export */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setPeriodMode('daily')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                periodMode === 'daily'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                periodMode === 'monthly'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('range')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                periodMode === 'range'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Date Range
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                periodMode === 'all'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Time
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          {periodMode === 'daily' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          ) : periodMode === 'monthly' ? (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          ) : periodMode === 'all' ? (
            <span className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg">
              All Recorded Dates
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5 text-[#EF4A23]" />
              <span>{exportingType === 'main-pdf' ? 'PDF...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>{exportingType === 'main-excel' ? 'Excel...' : 'Excel'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#081621] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#EF4A23]" />
              <span>CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            {periodMode === 'daily'
              ? 'Daily Sales'
              : periodMode === 'monthly'
              ? 'Monthly Sales'
              : periodMode === 'all'
              ? 'All-Time Sales'
              : 'Range Sales'}
          </p>
          <p className="text-2xl font-bold font-mono-num text-blue-700 mt-1.5">
            {formatBDT(periodStats.revenue)}
          </p>
          <p className="text-xs text-slate-400 mt-2 tabular-nums">
            {periodSales.length} invoices · {periodStats.unitsSold} items sold
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            {periodMode === 'daily'
              ? 'Daily Net Profit'
              : periodMode === 'monthly'
              ? 'Monthly Net Profit'
              : periodMode === 'all'
              ? 'All-Time Net Profit'
              : 'Range Net Profit'}
          </p>
          <p
            className={`text-2xl font-bold font-mono-num mt-1.5 ${
              periodStats.profit >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatBDT(periodStats.profit)}
          </p>
          <p className="text-xs text-slate-400 mt-2 tabular-nums">
            Gross {formatBDT(periodStats.grossProfit)} · Margin {periodStats.marginPct}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            {periodMode === 'daily'
              ? 'Daily Expenses'
              : periodMode === 'monthly'
              ? 'Monthly Expenses'
              : periodMode === 'all'
              ? 'All-Time Expenses'
              : 'Range Expenses'}
          </p>
          <p className="text-2xl font-bold font-mono-num text-rose-600 mt-1.5">
            {formatBDT(periodStats.expensesTotal)}
          </p>
          <p className="text-xs text-slate-400 mt-2 tabular-nums">
            {periodExpenses.length}{' '}
            {periodExpenses.length === 1 ? 'expense entry' : 'expense entries'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Collected</p>
          <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1.5">
            {formatBDT(periodStats.collected)}
          </p>
          <p className="text-xs text-slate-400 mt-2 tabular-nums">
            Due added: {formatBDT(periodStats.due)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">By Payment Type</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs pt-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Cash:</span>
              <span className="font-mono-num font-semibold">
                {formatBDT(periodStats.byMethod.Cash)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">bKash:</span>
              <span className="font-mono-num font-semibold">
                {formatBDT(periodStats.byMethod.bKash)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Nagad:</span>
              <span className="font-mono-num font-semibold">
                {formatBDT(periodStats.byMethod.Nagad)}
              </span>
            </div>
            {periodStats.byMethod.Rocket > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Rocket:</span>
                <span className="font-mono-num font-semibold">
                  {formatBDT(periodStats.byMethod.Rocket)}
                </span>
              </div>
            )}
            {periodStats.byMethod.Card > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Card:</span>
                <span className="font-mono-num font-semibold">
                  {formatBDT(periodStats.byMethod.Card)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Due:</span>
              <span className="font-mono-num font-semibold text-red-600">
                {formatBDT(periodStats.byMethod.Due)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Trend + Best Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 7-Day Sales & Profit Bar Chart */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Last 7 Days Sales &amp; Net Profit
            </h3>
          </div>

          <div className="space-y-3 pt-1">
            {dailyTrend.days.map((day) => {
              const wClass = barWidthClass(day.sales, dailyTrend.maxSales);
              return (
                <div key={day.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-700 tabular-nums shrink-0">
                      {day.label}
                    </span>
                    <span className="font-mono-num text-slate-700 text-right truncate">
                      <span className="font-semibold">{formatBDT(day.sales)}</span>
                      <span
                        className={`ml-2 ${
                          day.profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        ({day.profit >= 0 ? `+${formatBDT(day.profit)}` : formatBDT(day.profit)})
                      </span>
                      {day.expenses > 0 && (
                        <span className="text-[10px] text-rose-500 ml-1">
                          −{formatBDT(day.expenses)} exp
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full bg-blue-600 rounded-full transition-all ${wClass}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Best Selling Products */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Best-Selling Products
            </h3>
          </div>

          {bestSellers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No sales data yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Units</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                    <th className="py-2.5 px-4 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {bestSellers.map((item, idx) => (
                    <tr key={item.productId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-xs text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 leading-snug">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-400">{item.brand}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-800">
                        {item.units}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                        {formatBDT(item.revenue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700">
                        {formatBDT(item.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Best Selling Brands & Top Customers */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Best Selling Brands */}
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#EF4A23]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Best Selling Brands ({bestSellingBrands.length})
                </h3>
                <p className="text-[11px] text-slate-500">{periodSubtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'brands',
                    'pdf',
                    buildBestBrandsExportDataset(
                      bestSellingBrands,
                      `Best Selling Brands · ${periodSubtitle}`,
                      `best-laptop-bd-brands-${periodFileSlug}`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3 h-3 text-[#EF4A23]" />
                <span>{exportingType === 'brands-pdf' ? '...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'brands',
                    'excel',
                    buildBestBrandsExportDataset(
                      bestSellingBrands,
                      `Best Selling Brands · ${periodSubtitle}`,
                      `best-laptop-bd-brands-${periodFileSlug}`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                <span>{exportingType === 'brands-excel' ? '...' : 'Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'brands',
                    'csv',
                    buildBestBrandsExportDataset(
                      bestSellingBrands,
                      `Best Selling Brands · ${periodSubtitle}`,
                      `best-laptop-bd-brands-${periodFileSlug}`
                    )
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-semibold rounded-md cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {bestSellingBrands.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No brand sales recorded for this date filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-3 sm:px-4">#</th>
                    <th className="py-2.5 px-3 sm:px-4">Brand</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Units</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Share</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Revenue</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {bestSellingBrands.map((row, idx) => (
                    <tr key={row.brand} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 sm:px-4 text-xs text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 sm:px-4">
                        <p className="font-semibold text-slate-900">{row.brand}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {row.invoices} {row.invoices === 1 ? 'invoice' : 'invoices'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono-num font-semibold text-slate-800">
                        {row.units}
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right text-xs font-mono-num text-blue-700 font-semibold">
                        {row.sharePct}%
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono-num text-slate-900 font-medium">
                        {formatBDT(row.revenue)}
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono-num font-semibold text-emerald-700">
                        {formatBDT(row.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top Customers */}
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#3749BB]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Top Customers ({topCustomers.length})
                </h3>
                <p className="text-[11px] text-slate-500">{periodSubtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'customers',
                    'pdf',
                    buildTopCustomersExportDataset(
                      topCustomers,
                      `Top Customers · ${periodSubtitle}`,
                      `best-laptop-bd-top-customers-${periodFileSlug}`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3 h-3 text-[#EF4A23]" />
                <span>{exportingType === 'customers-pdf' ? '...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'customers',
                    'excel',
                    buildTopCustomersExportDataset(
                      topCustomers,
                      `Top Customers · ${periodSubtitle}`,
                      `best-laptop-bd-top-customers-${periodFileSlug}`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                <span>{exportingType === 'customers-excel' ? '...' : 'Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'customers',
                    'csv',
                    buildTopCustomersExportDataset(
                      topCustomers,
                      `Top Customers · ${periodSubtitle}`,
                      `best-laptop-bd-top-customers-${periodFileSlug}`
                    )
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-semibold rounded-md cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {topCustomers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No customer purchases recorded for this date filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-3 sm:px-4">#</th>
                    <th className="py-2.5 px-3 sm:px-4">Customer</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Orders</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Total Spend</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {topCustomers.slice(0, 12).map((cust, idx) => (
                    <tr key={cust.key} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 sm:px-4 text-xs text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 sm:px-4">
                        <p className="font-semibold text-slate-900">{cust.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono-num">
                          {cust.phone} · Last {formatDateShort(cust.lastPurchaseDate)}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono-num text-xs font-semibold text-slate-700">
                        {cust.invoices} ({cust.units} pcs)
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono-num font-bold text-slate-900">
                        {formatBDT(cust.totalSpent)}
                      </td>
                      <td
                        className={`py-2.5 px-3 sm:px-4 text-right font-mono-num text-xs font-semibold ${
                          cust.currentBalanceDue > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {cust.currentBalanceDue > 0
                          ? formatBDT(cust.currentBalanceDue)
                          : 'Paid'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Dead Stock (Products not sold in 60+ days) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <PackageX className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Dead Stock — Not Sold in {deadStockDays}+ Days ({deadStockSummary.rows.length})
              </h3>
              <p className="text-xs text-slate-500">
                {deadStockSummary.totalUnits} unsold unit(s) · Tied Cost:{' '}
                <strong className="font-mono-num text-slate-800">
                  {formatBDT(deadStockSummary.totalCostValue)}
                </strong>{' '}
                · Retail:{' '}
                <strong className="font-mono-num text-blue-700">
                  {formatBDT(deadStockSummary.totalRetailValue)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-medium">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Window:</span>
              <select
                value={deadStockDays}
                onChange={(e) => setDeadStockDays(Number(e.target.value) || 60)}
                aria-label="Dead stock days threshold"
                className="px-2.5 py-1 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
                <option value={90}>90 days</option>
                <option value={120}>120 days</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRecentUnsold}
                onChange={(e) => setIncludeRecentUnsold(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Include never-sold (&lt;{deadStockDays}d)</span>
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'dead-stock',
                    'pdf',
                    buildDeadStockExportDataset(
                      deadStockSummary,
                      deadStockDays,
                      `Not Sold in ${deadStockDays}+ Days · ${deadStockSummary.rows.length} SKUs`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3 h-3 text-[#EF4A23]" />
                <span>{exportingType === 'dead-stock-pdf' ? '...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'dead-stock',
                    'excel',
                    buildDeadStockExportDataset(
                      deadStockSummary,
                      deadStockDays,
                      `Not Sold in ${deadStockDays}+ Days · ${deadStockSummary.rows.length} SKUs`
                    )
                  )
                }
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                <span>{exportingType === 'dead-stock-excel' ? '...' : 'Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDatasetExport(
                    'dead-stock',
                    'csv',
                    buildDeadStockExportDataset(
                      deadStockSummary,
                      deadStockDays,
                      `Not Sold in ${deadStockDays}+ Days · ${deadStockSummary.rows.length} SKUs`
                    )
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-semibold rounded-md cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>

        {deadStockSummary.rows.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-sm font-medium text-slate-700">
              No stocked items have sat unsold for {deadStockDays}+ days.
            </p>
            {deadStockSummary.recentUnsoldCount > 0 && !includeRecentUnsold && (
              <button
                type="button"
                onClick={() => setIncludeRecentUnsold(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-800 cursor-pointer"
              >
                <span>
                  Show {deadStockSummary.recentUnsoldCount} newer in-stock item(s) with 0 sales so far
                </span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4 text-right">Stock</th>
                    <th className="py-2.5 px-4">Last Sold</th>
                    <th className="py-2.5 px-4 text-right">Days Unsold</th>
                    <th className="py-2.5 px-4 text-right">Cost Value</th>
                    <th className="py-2.5 px-4 text-right">Retail Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {deadStockSummary.rows.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-400">{item.brand}</p>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{item.category}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-slate-800">
                        {item.stock} pcs
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {item.neverSold ? (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                            Never Sold
                          </span>
                        ) : (
                          <span className="text-slate-600">
                            {formatDateShort(item.lastSoldDate || '')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-rose-600">
                        {item.daysUnsold}d
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-slate-800">
                        {formatBDT(item.costValue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-blue-700">
                        {formatBDT(item.retailValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {deadStockSummary.rows.map((item) => (
                <div key={item.productId} className="p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.brand} · {item.category}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-xs font-mono-num font-bold shrink-0">
                      {item.daysUnsold}d unsold
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-600">
                      Stock: <strong className="font-mono-num">{item.stock}</strong> ·{' '}
                      {item.neverSold ? 'Never Sold' : `Last: ${formatDateShort(item.lastSoldDate || '')}`}
                    </span>
                    <span className="font-mono-num font-bold text-slate-900">
                      Cost {formatBDT(item.costValue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* All Sales / Invoice History */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              All Invoices ({filteredInvoices.length})
            </h3>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Search invoice #, customer, phone..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching invoices found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Invoice &amp; Date</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Items</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Profit</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredInvoices.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-mono-num text-xs font-semibold text-slate-900">
                        {sale.invoiceNumber}
                      </p>
                      <p className="text-xs text-slate-400">{formatDateTime(sale.date)}</p>
                      {sale.createdBy && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          By:{' '}
                          <span className="font-semibold text-slate-700">
                            {sale.createdBy.name}
                          </span>{' '}
                          ({sale.createdBy.role})
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{sale.customerName}</p>
                      <p className="text-xs text-slate-400 font-mono-num">
                        {sale.customerPhone}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {sale.items.reduce((sum, i) => sum + i.quantity, 0)} pcs
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold ${
                          sale.dueAmount > 0 ? 'text-red-600' : 'text-slate-700'
                        }`}
                      >
                        {sale.paymentType}
                      </span>
                      {sale.dueAmount > 0 && (
                        <span className="block text-red-600 font-mono-num">
                          Due {formatBDT(sale.dueAmount)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {formatBDT(sale.total)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-medium">
                      {formatBDT(sale.profit)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(sale)}
                        className="text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        View / Print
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
  );
}
