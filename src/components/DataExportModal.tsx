import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { NavTab, OrderStatus } from '../types/store';
import {
  EXPORT_OPTIONS,
  ExportOptionId,
  OrdersExportFilter,
  SalesExportRange,
  buildExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
  getDefaultExportOptionForTab,
} from '../utils/dataExport';
import { toLocalDateKey } from '../utils/format';

interface DataExportModalProps {
  open: boolean;
  onClose: () => void;
  activeTab: NavTab;
}

export function DataExportModal({ open, onClose, activeTab }: DataExportModalProps) {
  const { state, notify } = useStore();
  const [selectedOption, setSelectedOption] = useState<ExportOptionId>(() =>
    getDefaultExportOptionForTab(activeTab)
  );
  const [salesRange, setSalesRange] = useState<SalesExportRange>('all');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toLocalDateKey(d.toISOString());
  });
  const [toDate, setToDate] = useState(() => toLocalDateKey(new Date().toISOString()));
  const [orderStatus, setOrderStatus] = useState<OrdersExportFilter>('all');
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'excel' | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedOption(getDefaultExportOptionForTab(activeTab));
    }
  }, [open, activeTab]);

  const dataset = useMemo(
    () =>
      buildExportDataset(selectedOption, state, {
        salesRange,
        fromDate,
        toDate,
        orderStatus,
      }),
    [selectedOption, state, salesRange, fromDate, toDate, orderStatus]
  );

  if (!open) return null;

  const handleDownloadPdf = async () => {
    if (exportingFormat) return;
    setExportingFormat('pdf');
    try {
      const fileName = await exportDatasetToPdf(dataset, state.settings);
      notify(`PDF ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('PDF export failed:', err);
      notify('PDF তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadExcel = () => {
    if (exportingFormat) return;
    setExportingFormat('excel');
    try {
      const fileName = exportDatasetToExcel(dataset, state.settings);
      notify(`Excel ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`, 'success');
    } catch (err) {
      console.error('Excel export failed:', err);
      notify('Excel তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const selectedMeta = EXPORT_OPTIONS.find((o) => o.id === selectedOption);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-export-modal-title"
        className="w-full max-w-3xl max-h-[92vh] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#3749BB] text-white flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="data-export-modal-title"
                className="text-sm sm:text-base font-bold leading-snug truncate"
              >
                Data Export (PDF &amp; Excel)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Select any dataset and download in print-ready PDF or Excel format
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Step 1: Select Data Option */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#3749BB]" />
                <span>1. Select Data Option</span>
              </label>
              <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                {EXPORT_OPTIONS.length} options
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EXPORT_OPTIONS.map((opt) => {
                const isSelected = selectedOption === opt.id;
                const count = opt.getCount(state);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedOption(opt.id)}
                    aria-pressed={isSelected}
                    className={`text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'border-[#3749BB] bg-blue-50/70 ring-1 ring-[#3749BB]/25'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span
                        className={`text-xs font-bold leading-snug ${
                          isSelected ? 'text-[#3749BB]' : 'text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </span>
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-[#3749BB] shrink-0 mt-0.5" />
                      ) : (
                        <span className="text-[11px] font-mono-num font-semibold text-slate-400 shrink-0">
                          {count}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span className="truncate">{opt.description}</span>
                      {isSelected && (
                        <span className="font-mono-num font-semibold text-[#3749BB] shrink-0">
                          {count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Context Filters */}
          {selectedOption === 'sales' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Sales Timeframe
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'all', label: 'All Time' },
                      { id: 'this-month', label: 'This Month' },
                      { id: 'prev-month', label: 'Last Month' },
                      { id: 'custom', label: 'Date Range' },
                    ] as { id: SalesExportRange; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSalesRange(item.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        salesRange === item.id
                          ? 'bg-[#081621] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {salesRange === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    aria-label="Export from date"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    aria-label="Export to date"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              )}
            </div>
          )}

          {selectedOption === 'orders' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Order Status Filter
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'Pending', label: 'Pending' },
                    { id: 'Processing', label: 'Processing' },
                    { id: 'Out for Delivery', label: 'Out for Delivery' },
                    { id: 'Delivered', label: 'Delivered' },
                    { id: 'Cancelled', label: 'Cancelled' },
                  ] as { id: OrdersExportFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOrderStatus(item.id as OrdersExportFilter | OrderStatus)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      orderStatus === item.id
                        ? 'bg-[#081621] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Option Live Preview Summary */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">{dataset.title}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedMeta?.description} · {dataset.subtitle}
                </p>
              </div>
              <span className="text-xs font-mono-num font-bold text-[#3749BB] shrink-0">
                {dataset.rows.length} {dataset.rows.length === 1 ? 'row' : 'rows'} ready
              </span>
            </div>

            {dataset.summaryMetrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {dataset.summaryMetrics.map((m) => (
                  <div key={m.label} className="min-w-0">
                    <p className="text-[11px] text-slate-500 truncate">{m.label}</p>
                    <p className="text-xs sm:text-sm font-bold font-mono-num text-slate-900 truncate mt-0.5">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 2: Dedicated PDF & Excel Boxes */}
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm font-bold text-slate-900">
              2. Choose Export Format
            </p>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* PDF Box */}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={exportingFormat !== null}
                className="group text-left rounded-xl border-2 border-rose-200 hover:border-[#EF4A23] bg-rose-50/40 hover:bg-rose-50/80 p-3.5 sm:p-4 transition-colors cursor-pointer disabled:opacity-60 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-lg bg-[#EF4A23] text-white flex items-center justify-center shrink-0">
                    {exportingFormat === 'pdf' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num font-bold text-rose-700">
                    .PDF
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    PDF Document
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                    Print-ready A4 PDF report with shop header and totals
                  </p>
                </div>

                <div className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-[#EF4A23] group-hover:bg-[#d83e19] text-white text-xs font-bold whitespace-nowrap transition-colors">
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {exportingFormat === 'pdf' ? 'Creating PDF...' : 'Download PDF'}
                  </span>
                </div>
              </button>

              {/* Excel Box */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={exportingFormat !== null}
                className="group text-left rounded-xl border-2 border-emerald-200 hover:border-emerald-600 bg-emerald-50/40 hover:bg-emerald-50/80 p-3.5 sm:p-4 transition-colors cursor-pointer disabled:opacity-60 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    {exportingFormat === 'excel' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-5 h-5" />
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num font-bold text-emerald-700">
                    .XLSX
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Excel Spreadsheet
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                    Editable Excel (.xlsx) workbook with full columns and totals
                  </p>
                </div>

                <div className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-emerald-600 group-hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition-colors">
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {exportingFormat === 'excel' ? 'Creating Excel...' : 'Download Excel'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
