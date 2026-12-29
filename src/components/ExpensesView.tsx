import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  Plus,
  Receipt,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  PaymentType,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import {
  downloadCsvFile,
  formatBDT,
  formatDateShort,
  toLocalDateKey,
  toLocalMonthKey,
} from '../utils/format';
import {
  ExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';

type ExpenseMethod = Exclude<PaymentType, 'Due'>;
type PeriodFilter = 'this-month' | 'today' | 'all' | 'range';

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

function categoryBadgeClass(category: ExpenseCategory): string {
  switch (category) {
    case 'Shop Rent':
      return 'bg-blue-50 text-[#3749BB] border-blue-200';
    case 'Salary':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Electricity':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function CategoryIcon({ category }: { category: ExpenseCategory }) {
  switch (category) {
    case 'Shop Rent':
      return <Building2 className="w-4 h-4 text-[#3749BB]" />;
    case 'Salary':
      return <Users className="w-4 h-4 text-purple-600" />;
    case 'Electricity':
      return <Zap className="w-4 h-4 text-amber-600" />;
    default:
      return <Receipt className="w-4 h-4 text-slate-600" />;
  }
}

export function ExpensesView() {
  const { state, addExpense, updateExpense, deleteExpense, notify } = useStore();
  const expenses = state.expenses ?? [];

  const todayKey = toLocalDateKey(new Date().toISOString());
  const thisMonthKey = toLocalMonthKey(new Date().toISOString());

  // Add / Edit Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [dateInput, setDateInput] = useState(todayKey);
  const [categoryInput, setCategoryInput] = useState<ExpenseCategory>('Shop Rent');
  const [amountInput, setAmountInput] = useState('');
  const [methodInput, setMethodInput] = useState<ExpenseMethod>('Cash');
  const [noteInput, setNoteInput] = useState('');
  const [formError, setFormError] = useState('');

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Filters
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('this-month');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toLocalDateKey(d.toISOString());
  });
  const [toDate, setToDate] = useState(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingType, setExportingType] = useState<'pdf' | 'excel' | null>(null);

  const openAddForm = () => {
    setEditingExpense(null);
    setDateInput(todayKey);
    setCategoryInput('Shop Rent');
    setAmountInput('');
    setMethodInput('Cash');
    setNoteInput('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (exp: Expense) => {
    setEditingExpense(exp);
    setDateInput(getDateKey(exp.date));
    setCategoryInput(exp.category);
    setAmountInput(String(exp.amount));
    setMethodInput(exp.paymentMethod || 'Cash');
    setNoteInput(exp.note ?? '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsedAmount = Math.round(Number(amountInput));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount greater than ৳0.');
      return;
    }
    if (!dateInput) {
      setFormError('Select an expense date.');
      return;
    }

    if (editingExpense) {
      const res = updateExpense(editingExpense.id, {
        date: dateInput,
        category: categoryInput,
        amount: parsedAmount,
        paymentMethod: methodInput,
        note: noteInput,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setFormOpen(false);
      setEditingExpense(null);
    } else {
      const res = addExpense({
        date: dateInput,
        category: categoryInput,
        amount: parsedAmount,
        paymentMethod: methodInput,
        note: noteInput,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setAmountInput('');
      setNoteInput('');
      setFormOpen(false);
    }
  };

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...expenses]
      .filter((exp) => {
        if (categoryFilter !== 'All' && exp.category !== categoryFilter) {
          return false;
        }
        const dKey = getDateKey(exp.date);
        const mKey = getMonthKey(exp.date);
        if (periodFilter === 'today' && dKey !== todayKey) return false;
        if (periodFilter === 'this-month' && mKey !== thisMonthKey) return false;
        if (periodFilter === 'range') {
          if (fromDate && dKey < fromDate) return false;
          if (toDate && dKey > toDate) return false;
        }
        if (q) {
          const hay = `${exp.category} ${exp.paymentMethod} ${exp.note || ''} ${dKey}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = getDateKey(a.date);
        const db = getDateKey(b.date);
        if (db !== da) return db.localeCompare(da);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [
    expenses,
    categoryFilter,
    periodFilter,
    todayKey,
    thisMonthKey,
    fromDate,
    toDate,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    const filteredTotal = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const byCategory: Record<ExpenseCategory, number> = {
      'Shop Rent': 0,
      Salary: 0,
      Electricity: 0,
      Other: 0,
    };
    const byMethod: Record<ExpenseMethod, number> = {
      Cash: 0,
      bKash: 0,
      Nagad: 0,
      Rocket: 0,
      Card: 0,
    };
    for (const exp of filteredExpenses) {
      byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount;
      byMethod[exp.paymentMethod || 'Cash'] =
        (byMethod[exp.paymentMethod || 'Cash'] || 0) + exp.amount;
    }

    const todayTotal = expenses
      .filter((e) => getDateKey(e.date) === todayKey)
      .reduce((s, e) => s + e.amount, 0);
    const monthTotal = expenses
      .filter((e) => getMonthKey(e.date) === thisMonthKey)
      .reduce((s, e) => s + e.amount, 0);

    return { filteredTotal, byCategory, byMethod, todayTotal, monthTotal };
  }, [filteredExpenses, expenses, todayKey, thisMonthKey]);

  const periodSubtitle =
    periodFilter === 'today'
      ? `Today (${todayKey})`
      : periodFilter === 'this-month'
      ? `This Month (${thisMonthKey})`
      : periodFilter === 'range'
      ? `${fromDate || 'Start'} to ${toDate || todayKey}`
      : 'All Recorded Expenses';

  const buildExportDatasetForExpenses = (): ExportDataset => {
    return {
      optionId: 'expenses',
      title: 'Shop Operating Expenses Report',
      subtitle: `${periodSubtitle}${categoryFilter !== 'All' ? ` · ${categoryFilter}` : ''}`,
      filenameBase: 'best-laptop-bd-expenses',
      orientation: 'portrait',
      summaryMetrics: [
        { label: 'Filtered Total', value: formatBDT(summary.filteredTotal) },
        { label: 'Shop Rent', value: formatBDT(summary.byCategory['Shop Rent']) },
        { label: 'Salary', value: formatBDT(summary.byCategory.Salary) },
        { label: 'Electricity & Other', value: formatBDT(summary.byCategory.Electricity + summary.byCategory.Other) },
      ],
      columns: [
        { header: 'Date', align: 'left', widthWeight: 1.2 },
        { header: 'Category', align: 'left', widthWeight: 1.3 },
        { header: 'Method', align: 'left', widthWeight: 1.0 },
        { header: 'Note / Description', align: 'left', widthWeight: 2.5 },
        { header: 'Amount (BDT)', align: 'right', widthWeight: 1.3 },
      ],
      rows: filteredExpenses.map((e) => [
        formatDateShort(e.date),
        e.category,
        e.paymentMethod || 'Cash',
        e.note || '—',
        Math.round(e.amount),
      ]),
      totalsRow: [
        `TOTAL (${filteredExpenses.length})`,
        '',
        '',
        '',
        Math.round(summary.filteredTotal),
      ],
    };
  };

  const handleExportPdf = async () => {
    if (exportingType) return;
    setExportingType('pdf');
    try {
      const fileName = await exportDatasetToPdf(
        buildExportDatasetForExpenses(),
        state.settings
      );
      notify(`PDF ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('Expense PDF export error:', err);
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
        buildExportDatasetForExpenses(),
        state.settings
      );
      notify(`Excel ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('Expense Excel export error:', err);
      notify('Excel তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Category', 'Payment Method', 'Amount (BDT)', 'Note'];
    const rows = filteredExpenses.map((e) => [
      getDateKey(e.date),
      e.category,
      e.paymentMethod || 'Cash',
      Math.round(e.amount),
      e.note || '',
    ]);
    downloadCsvFile(headers, rows, `best-laptop-bd-expenses-${todayKey}.csv`);
    notify(`Exported ${filteredExpenses.length} expense entries to CSV`);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#081621] text-white flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5 text-[#EF4A23]" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Shop Expenses &amp; Cost Tracking
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Record shop rent, staff salary, electricity bills &amp; daily expenses — automatically deducted from Net Profit in Reports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-3.5 h-3.5 text-[#EF4A23]" />
            <span>{exportingType === 'pdf' ? 'PDF...' : 'PDF'}</span>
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
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#081621] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#EF4A23]" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Form Card */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border-2 border-[#3749BB]/30 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#3749BB]" />
              <h3 className="text-sm font-bold text-slate-900">
                {editingExpense ? 'Edit Expense Entry' : 'Record New Expense'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingExpense(null);
              }}
              aria-label="Close expense form"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (BDT ৳) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                placeholder="e.g. 15000"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={methodInput}
                onChange={(e) => setMethodInput(e.target.value as ExpenseMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              >
                <option value="Cash">Cash</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Note / Reference (Optional)
            </label>
            <input
              type="text"
              maxLength={300}
              placeholder="e.g. Monthly shop rent for December, DESCO bill, staff tea/transport..."
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingExpense(null);
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#3749BB] hover:bg-[#2b3a99] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{editingExpense ? 'Save Changes' : 'Save Expense'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#081621] text-white p-4 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide">
              Filtered Expenses
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono-num text-[#EF4A23] mt-1.5">
              {formatBDT(summary.filteredTotal)}
            </p>
          </div>
          <p className="text-[11px] text-slate-300 mt-2 tabular-nums">
            {filteredExpenses.length}{' '}
            {filteredExpenses.length === 1 ? 'entry' : 'entries'} · Today:{' '}
            {formatBDT(summary.todayTotal)}
          </p>
        </div>

        {EXPENSE_CATEGORIES.map((cat) => (
          <div
            key={cat}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">{cat}</p>
              <CategoryIcon category={cat} />
            </div>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-slate-900 mt-2">
              {formatBDT(summary.byCategory[cat])}
            </p>
            <p className="text-[11px] text-slate-400 mt-1.5">
              {summary.filteredTotal > 0
                ? `${Math.round((summary.byCategory[cat] / summary.filteredTotal) * 100)}% of selection`
                : '0% of selection'}
            </p>
          </div>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Period Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-400 mr-1 shrink-0" />
            {(
              [
                { id: 'this-month', label: 'This Month' },
                { id: 'today', label: 'Today' },
                { id: 'all', label: 'All Time' },
                { id: 'range', label: 'Date Range' },
              ] as { id: PeriodFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  periodFilter === opt.id
                    ? 'bg-[#081621] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {periodFilter === 'range' && (
              <div className="flex flex-wrap items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label="From date"
                  className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  aria-label="To date"
                  className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            )}
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'All' | ExpenseCategory)
                }
                aria-label="Filter by expense category"
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              >
                <option value="All">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search note, method..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Expense List (Mobile Cards + Desktop Table) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#3749BB]" />
            <h3 className="text-sm font-bold text-slate-900">
              Expense Entries ({filteredExpenses.length})
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>
              This Month:{' '}
              <strong className="font-mono-num text-slate-900">
                {formatBDT(summary.monthTotal)}
              </strong>
            </span>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <Receipt className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-700">
                No expense records for this selection
              </p>
              <p className="text-xs text-slate-400">
                Add shop rent, salary, electricity, or daily operating costs to track accurate net profit.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Expense</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredExpenses.map((exp) => (
                <div key={exp.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${categoryBadgeClass(
                            exp.category
                          )}`}
                        >
                          {exp.category}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {exp.paymentMethod || 'Cash'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatDateShort(exp.date)}
                      </p>
                    </div>
                    <p className="text-base font-bold font-mono-num text-rose-600 shrink-0">
                      {formatBDT(exp.amount)}
                    </p>
                  </div>

                  {exp.note && (
                    <p className="text-xs text-slate-600 break-words">{exp.note}</p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(exp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteId === exp.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteExpense(exp.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 rounded-md text-xs font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(exp.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Payment Method</th>
                    <th className="py-2.5 px-4">Note / Description</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-700 tabular-nums">
                        {formatDateShort(exp.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-bold border ${categoryBadgeClass(
                            exp.category
                          )}`}
                        >
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold text-slate-600">
                        {exp.paymentMethod || 'Cash'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-md">
                        {exp.note || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono-num font-bold text-rose-600">
                        {formatBDT(exp.amount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(exp)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#3749BB] transition-colors cursor-pointer"
                            title="Edit expense"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === exp.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteExpense(exp.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(exp.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                              title="Delete expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-sm">
                    <td colSpan={4} className="py-3 px-4 text-slate-700">
                      Total ({filteredExpenses.length}{' '}
                      {filteredExpenses.length === 1 ? 'entry' : 'entries'})
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-rose-700">
                      {formatBDT(summary.filteredTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
