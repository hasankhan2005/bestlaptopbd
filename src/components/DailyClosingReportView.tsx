import { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  Calculator,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Receipt,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
import { Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import {
  formatBDT,
  formatDateShort,
  formatDateTime,
  toLocalDateKey,
} from '../utils/format';
import {
  ExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';

interface DailyClosingReportViewProps {
  onOpenInvoice?: (sale: Sale) => void;
}

function getDateKey(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return toLocalDateKey(trimmed);
}

export function DailyClosingReportView({
  onOpenInvoice,
}: DailyClosingReportViewProps) {
  const { state, notify } = useStore();
  const { sales, duePayments, expenses = [], customers } = state;

  const todayKey = toLocalDateKey(new Date().toISOString());
  const yesterdayKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalDateKey(d.toISOString());
  }, []);

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [exportingType, setExportingType] = useState<'pdf' | 'excel' | null>(null);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const closingData = useMemo(() => {
    const dateSales = sales
      .filter((s) => getDateKey(s.date) === selectedDate)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const dateDuePayments = duePayments
      .filter((d) => getDateKey(d.date) === selectedDate)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const dateExpenses = expenses
      .filter((e) => getDateKey(e.date) === selectedDate)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const todaysSales = dateSales.reduce((sum, s) => sum + s.total, 0);
    const totalSaleDueAdded = dateSales.reduce((sum, s) => sum + s.dueAmount, 0);
    const grossProfit = dateSales.reduce((sum, s) => sum + s.profit, 0);

    let cashFromSales = 0;
    let bkashFromSales = 0;
    let nagadFromSales = 0;
    let otherDigitalFromSales = 0;

    for (const s of dateSales) {
      if (s.paymentType === 'Cash') cashFromSales += s.paidAmount;
      else if (s.paymentType === 'bKash') bkashFromSales += s.paidAmount;
      else if (s.paymentType === 'Nagad') nagadFromSales += s.paidAmount;
      else if (s.paymentType === 'Rocket' || s.paymentType === 'Card') {
        otherDigitalFromSales += s.paidAmount;
      }
    }

    let cashFromDue = 0;
    let bkashFromDue = 0;
    let nagadFromDue = 0;
    let otherDigitalFromDue = 0;

    for (const d of dateDuePayments) {
      if (d.paymentMethod === 'Cash') cashFromDue += d.amount;
      else if (d.paymentMethod === 'bKash') bkashFromDue += d.amount;
      else if (d.paymentMethod === 'Nagad') nagadFromDue += d.amount;
      else if (d.paymentMethod === 'Rocket' || d.paymentMethod === 'Card') {
        otherDigitalFromDue += d.amount;
      }
    }

    const cashReceived = cashFromSales + cashFromDue;
    const bkashReceived = bkashFromSales + bkashFromDue;
    const nagadReceived = nagadFromSales + nagadFromDue;
    const otherDigitalReceived = otherDigitalFromSales + otherDigitalFromDue;
    const bkashNagadReceived = bkashReceived + nagadReceived + otherDigitalReceived;
    const totalCollected = cashReceived + bkashNagadReceived;

    const totalExpenses = dateExpenses.reduce((sum, e) => sum + e.amount, 0);
    const expensesCash = dateExpenses
      .filter((e) => (e.paymentMethod || 'Cash') === 'Cash')
      .reduce((sum, e) => sum + e.amount, 0);
    const expensesDigital = totalExpenses - expensesCash;

    const netAmount = totalCollected - totalExpenses;

    return {
      dateSales,
      dateDuePayments,
      dateExpenses,
      todaysSales,
      totalSaleDueAdded,
      grossProfit,
      cashFromSales,
      cashFromDue,
      cashReceived,
      bkashFromSales,
      bkashFromDue,
      bkashReceived,
      nagadFromSales,
      nagadFromDue,
      nagadReceived,
      otherDigitalFromSales,
      otherDigitalFromDue,
      otherDigitalReceived,
      bkashNagadReceived,
      totalCollected,
      totalExpenses,
      expensesCash,
      expensesDigital,
      netAmount,
    };
  }, [sales, duePayments, expenses, selectedDate]);

  const buildDailyClosingDataset = (): ExportDataset => {
    const formattedDate = formatDateShort(selectedDate);
    const rows: (string | number)[][] = [
      [
        'Summary',
        "Today's Sales (Invoices)",
        `${closingData.dateSales.length} invoices (${formatBDT(closingData.totalSaleDueAdded)} due)`,
        Math.round(closingData.todaysSales),
      ],
      [
        'Collection',
        'Cash Received',
        `Sales ${formatBDT(closingData.cashFromSales)} + Due ${formatBDT(closingData.cashFromDue)}`,
        Math.round(closingData.cashReceived),
      ],
      [
        'Collection',
        'bKash Received',
        `Sales ${formatBDT(closingData.bkashFromSales)} + Due ${formatBDT(closingData.bkashFromDue)}`,
        Math.round(closingData.bkashReceived),
      ],
      [
        'Collection',
        'Nagad Received',
        `Sales ${formatBDT(closingData.nagadFromSales)} + Due ${formatBDT(closingData.nagadFromDue)}`,
        Math.round(closingData.nagadReceived),
      ],
      ...(closingData.otherDigitalReceived > 0
        ? [
            [
              'Collection',
              'Rocket / Card Received',
              `Sales ${formatBDT(closingData.otherDigitalFromSales)} + Due ${formatBDT(closingData.otherDigitalFromDue)}`,
              Math.round(closingData.otherDigitalReceived),
            ] as (string | number)[],
          ]
        : []),
      [
        'Collection',
        'Total Digital Received',
        'bKash + Nagad + Rocket/Card collections',
        Math.round(closingData.bkashNagadReceived),
      ],
      [
        'Outflow',
        'Total Expenses',
        `${closingData.dateExpenses.length} expense entries`,
        Math.round(closingData.totalExpenses),
      ],
      [
        'Closing',
        'Net Closing Amount',
        'Cash Received + bKash/Nagad Received - Expenses',
        Math.round(closingData.netAmount),
      ],
    ];

    for (const s of closingData.dateSales) {
      rows.push([
        'Sale Invoice',
        `${s.invoiceNumber} · ${s.customerName}`,
        `${s.paymentType}${s.dueAmount > 0 ? ` (Due ${formatBDT(s.dueAmount)})` : ''}`,
        Math.round(s.total),
      ]);
    }

    for (const d of closingData.dateDuePayments) {
      const cust = customerMap.get(d.customerId);
      rows.push([
        'Due Collection',
        cust?.name || 'Customer',
        `${d.paymentMethod}${d.note ? ` · ${d.note}` : ''}`,
        Math.round(d.amount),
      ]);
    }

    for (const e of closingData.dateExpenses) {
      rows.push([
        'Expense',
        e.category,
        `${e.paymentMethod || 'Cash'}${e.note ? ` · ${e.note}` : ''}`,
        -Math.round(e.amount),
      ]);
    }

    return {
      optionId: 'daily-closing',
      title: `Daily Closing Report — ${formattedDate}`,
      subtitle: `Date: ${selectedDate} · ${closingData.dateSales.length} Invoices · ${closingData.dateDuePayments.length} Due Collections · ${closingData.dateExpenses.length} Expenses`,
      filenameBase: `best-laptop-bd-daily-closing-${selectedDate}`,
      orientation: 'portrait',
      summaryMetrics: [
        { label: "Today's Sales", value: formatBDT(closingData.todaysSales) },
        { label: 'Cash Received', value: formatBDT(closingData.cashReceived) },
        {
          label: 'bKash / Nagad',
          value: formatBDT(closingData.bkashNagadReceived),
        },
        { label: 'Expenses', value: formatBDT(closingData.totalExpenses) },
        { label: 'Net Amount', value: formatBDT(closingData.netAmount) },
      ],
      columns: [
        { header: 'Type', align: 'left', widthWeight: 1.1 },
        { header: 'Line Item / Party', align: 'left', widthWeight: 1.9 },
        { header: 'Details / Payment', align: 'left', widthWeight: 2.2 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.2 },
      ],
      rows,
      totalsRow: [
        'NET CLOSING',
        formattedDate,
        'Received minus Expenses',
        Math.round(closingData.netAmount),
      ],
    };
  };

  const handleExportPdf = async () => {
    if (exportingType) return;
    setExportingType('pdf');
    try {
      const fileName = await exportDatasetToPdf(
        buildDailyClosingDataset(),
        state.settings
      );
      notify(`PDF ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('Daily closing PDF export error:', err);
      notify('PDF তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportExcel = () => {
    if (exportingType) return;
    setExportingType('excel');
    try {
      const fileName = exportDatasetToExcel(
        buildDailyClosingDataset(),
        state.settings
      );
      notify(`Excel ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('Daily closing Excel export error:', err);
      notify('Excel তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#081621] text-white flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5 text-[#EF4A23]" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Daily Closing Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              End-of-day cash drawer &amp; mobile wallet settlement for{' '}
              <span className="font-semibold text-slate-700">
                {formatDateShort(selectedDate)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                selectedDate === todayKey
                  ? 'bg-white text-[#3749BB] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayKey)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                selectedDate === yesterdayKey
                  ? 'bg-white text-[#3749BB] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yesterday
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayKey)}
              aria-label="Closing report date"
              className="px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
            />
          </div>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exportingType === 'pdf' ? 'Generating PDF...' : 'Export PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>{exportingType === 'excel' ? 'Excel...' : 'Excel'}</span>
          </button>
        </div>
      </div>

      {/* 5 Core Closing KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Today's Sales */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">
              Today&apos;s Sales
            </p>
            <ShoppingBag className="w-4 h-4 text-[#3749BB]" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-[#3749BB] mt-2">
            {formatBDT(closingData.todaysSales)}
          </p>
          <p className="text-[11px] text-slate-400 mt-2 tabular-nums">
            {closingData.dateSales.length}{' '}
            {closingData.dateSales.length === 1 ? 'invoice' : 'invoices'}
            {closingData.totalSaleDueAdded > 0
              ? ` · Due: ${formatBDT(closingData.totalSaleDueAdded)}`
              : ' · Fully settled'}
          </p>
        </div>

        {/* Cash Received */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">Cash Received</p>
            <Banknote className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-emerald-700 mt-2">
            {formatBDT(closingData.cashReceived)}
          </p>
          <p className="text-[11px] text-slate-400 mt-2 tabular-nums">
            Sales: {formatBDT(closingData.cashFromSales)} · Due:{' '}
            {formatBDT(closingData.cashFromDue)}
          </p>
        </div>

        {/* bKash / Nagad Received */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">
              bKash / Nagad Received
            </p>
            <Smartphone className="w-4 h-4 text-pink-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-slate-900 mt-2">
            {formatBDT(closingData.bkashNagadReceived)}
          </p>
          <p className="text-[11px] text-slate-500 mt-2 tabular-nums">
            bKash: <strong className="font-mono-num">{formatBDT(closingData.bkashReceived)}</strong>{' '}
            · Nagad:{' '}
            <strong className="font-mono-num">{formatBDT(closingData.nagadReceived)}</strong>
            {closingData.otherDigitalReceived > 0 && (
              <>
                {' '}· Rocket/Card:{' '}
                <strong className="font-mono-num">
                  {formatBDT(closingData.otherDigitalReceived)}
                </strong>
              </>
            )}
          </p>
        </div>

        {/* Expenses */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">Expenses</p>
            <Receipt className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-rose-600 mt-2">
            {formatBDT(closingData.totalExpenses)}
          </p>
          <p className="text-[11px] text-slate-400 mt-2 tabular-nums">
            {closingData.dateExpenses.length}{' '}
            {closingData.dateExpenses.length === 1 ? 'entry' : 'entries'} · Cash:{' '}
            {formatBDT(closingData.expensesCash)}
          </p>
        </div>

        {/* Net Amount */}
        <div className="rounded-xl bg-[#081621] text-white p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-300">Net Amount</p>
            <Calculator className="w-4 h-4 text-[#EF4A23]" />
          </div>
          <p
            className={`text-2xl font-bold font-mono-num mt-2 ${
              closingData.netAmount >= 0 ? 'text-emerald-400' : 'text-[#EF4A23]'
            }`}
          >
            {formatBDT(closingData.netAmount)}
          </p>
          <p className="text-[11px] text-slate-300 mt-2 tabular-nums">
            {formatBDT(closingData.totalCollected)} in −{' '}
            {formatBDT(closingData.totalExpenses)} exp
          </p>
        </div>
      </div>

      {/* Closing Reconciliation & Cash Drawer Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Closing Settlement Formula
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Total Received (Cash + Mobile)</p>
            <p className="text-base font-bold font-mono-num text-slate-900 mt-1">
              {formatBDT(closingData.totalCollected)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Less: Day Expenses</p>
            <p className="text-base font-bold font-mono-num text-rose-600 mt-1">
              − {formatBDT(closingData.totalExpenses)}
            </p>
          </div>
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
            <p className="text-emerald-800 font-medium">
              Net Cash in Drawer (After Cash Exp.)
            </p>
            <p className="text-base font-bold font-mono-num text-emerald-700 mt-1">
              {formatBDT(closingData.cashReceived - closingData.expensesCash)}
            </p>
          </div>
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
            <p className="text-[#3749BB] font-medium">
              Gross Profit on Day&apos;s Sales
            </p>
            <p className="text-base font-bold font-mono-num text-[#3749BB] mt-1">
              {formatBDT(closingData.grossProfit)}
            </p>
          </div>
        </div>
      </div>

      {/* Itemized Sections: Sales/Collections & Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sales & Due Collections */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Sales &amp; Due Collections ({closingData.dateSales.length + closingData.dateDuePayments.length})
            </h3>
            <span className="text-xs font-mono-num font-bold text-emerald-700">
              {formatBDT(closingData.totalCollected)} received
            </span>
          </div>

          {closingData.dateSales.length === 0 &&
          closingData.dateDuePayments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No sales or due collections recorded on {formatDateShort(selectedDate)}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {closingData.dateSales.map((sale) => (
                <div
                  key={sale.id}
                  className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-slate-900">
                        {sale.invoiceNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {sale.customerName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {sale.paymentType}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatDateTime(sale.date)} ·{' '}
                      {sale.items.reduce((s, i) => s + i.quantity, 0)} items
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-bold font-mono-num text-slate-900">
                        {formatBDT(sale.total)}
                      </p>
                      <p className="text-[11px] font-mono-num text-emerald-700">
                        Paid: {formatBDT(sale.paidAmount)}
                        {sale.dueAmount > 0
                          ? ` · Due: ${formatBDT(sale.dueAmount)}`
                          : ''}
                      </p>
                    </div>
                    {onOpenInvoice && (
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(sale)}
                        className="text-xs font-semibold text-[#3749BB] hover:underline cursor-pointer"
                      >
                        Invoice
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {closingData.dateDuePayments.map((dp) => {
                const cust = customerMap.get(dp.customerId);
                return (
                  <div
                    key={dp.id}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-blue-50/30"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-[#3749BB] text-[10px] font-bold">
                          Due Collection
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {cust?.name || 'Customer'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {dp.paymentMethod}
                        {dp.note ? ` · ${dp.note}` : ''}
                      </p>
                    </div>
                    <span className="text-sm font-bold font-mono-num text-emerald-700 shrink-0">
                      +{formatBDT(dp.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expenses List for Date */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Day Expenses ({closingData.dateExpenses.length})
            </h3>
            <span className="text-xs font-mono-num font-bold text-rose-600">
              {formatBDT(closingData.totalExpenses)}
            </span>
          </div>

          {closingData.dateExpenses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No expenses recorded on {formatDateShort(selectedDate)}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {closingData.dateExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {exp.category}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        {exp.paymentMethod || 'Cash'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 break-words">
                      {exp.note || 'No note'}
                    </p>
                  </div>
                  <span className="text-sm font-bold font-mono-num text-rose-600 shrink-0">
                    −{formatBDT(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
