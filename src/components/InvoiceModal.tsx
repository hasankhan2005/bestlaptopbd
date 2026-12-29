import { useEffect, useRef, useState } from 'react';
import { FileDown, FileText, Printer, Receipt, X } from 'lucide-react';
import { Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, formatDateTime } from '../utils/format';

interface InvoiceModalProps {
  sale: Sale | null;
  onClose: () => void;
  autoDownloadPdf?: boolean;
}

export function InvoiceModal({ sale, onClose, autoDownloadPdf = false }: InvoiceModalProps) {
  const { state, notify } = useStore();
  const [printSize, setPrintSize] = useState<'a4' | 'receipt'>('a4');
  const autoPrintedSaleIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!sale) return;
    const styleId = 'blbd-dynamic-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      printSize === 'receipt'
        ? '@media print { @page { size: 80mm auto; margin: 4mm; } }'
        : '@media print { @page { size: A4; margin: 12mm; } }';
    return () => {
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [sale, printSize]);

  useEffect(() => {
    if (!sale || !autoDownloadPdf) {
      if (!sale) autoPrintedSaleIdRef.current = null;
      return;
    }
    if (autoPrintedSaleIdRef.current === sale.id) return;
    autoPrintedSaleIdRef.current = sale.id;
    const prevTitle = document.title;
    const shopLabel = state.settings.shopName || 'Best Laptop BD';
    document.title = `${sale.invoiceNumber}_${shopLabel.replace(/\s+/g, '_')}`;
    notify('Print dialog-এ Destination হিসেবে "Save as PDF" সিলেক্ট করুন।', 'info');
    const restoreTitle = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    const printTimer = window.setTimeout(() => {
      window.print();
    }, 280);
    const restoreTimer = window.setTimeout(restoreTitle, 15000);
    return () => {
      window.clearTimeout(printTimer);
      window.clearTimeout(restoreTimer);
      window.removeEventListener('afterprint', restoreTitle);
    };
  }, [sale, autoDownloadPdf, state.settings.shopName, notify]);

  if (!sale) return null;

  const { settings } = state;
  const shopName = settings.shopName || 'Best Laptop BD';
  const deliveryCharge = sale.deliveryCharge ?? 0;

  const handlePrint = () => {
    window.print();
  };

  const handleSavePdf = () => {
    const prevTitle = document.title;
    const cleanName = `${sale.invoiceNumber}_${shopName.replace(/\s+/g, '_')}`;
    document.title = cleanName;
    notify('Print dialog-এ Destination হিসেবে "Save as PDF" সিলেক্ট করুন।', 'info');

    const restoreTitle = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.setTimeout(() => {
      window.print();
    }, 80);
    window.setTimeout(restoreTitle, 15000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-start justify-center p-2 sm:p-6 overflow-y-auto print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`print-only-container bg-white w-full rounded-xl border border-slate-200 shadow-lg overflow-hidden my-auto ${
          printSize === 'receipt'
            ? 'max-w-[360px] print-receipt-container'
            : 'max-w-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action Bar (Hidden on Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Invoice Preview
            </h2>
            <p className="text-xs text-slate-500 font-mono-num">
              {sale.invoiceNumber}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* A4 vs Small Receipt Switcher */}
            <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPrintSize('a4')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  printSize === 'a4'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>A4</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintSize('receipt')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  printSize === 'receipt'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Receipt</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleSavePdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#081621] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-[#EF4A23]" />
              <span>Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Content */}
        {printSize === 'receipt' ? (
          /* Compact 80mm Thermal Receipt Layout */
          <div className="p-4 space-y-3 text-slate-900 bg-white text-[12px] leading-snug">
            <div className="text-center space-y-1 pb-2.5 border-b border-dashed border-slate-300">
              {settings.logoUrl && (
                <img
                  src={settings.logoUrl}
                  alt={shopName}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 mx-auto rounded object-contain bg-white"
                />
              )}
              <h1 className="text-base font-extrabold text-slate-900">{shopName}</h1>
              <p className="text-[11px] text-slate-600">{settings.address}</p>
              <p className="text-[11px] font-mono-num text-slate-700">
                Phone: {settings.phone}
              </p>
            </div>

            <div className="space-y-0.5 pb-2 border-b border-dashed border-slate-300 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice:</span>
                <span className="font-mono-num font-bold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="tabular-nums">{formatDateTime(sale.date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold text-right">{sale.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone:</span>
                <span className="font-mono-num">{sale.customerPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment:</span>
                <span className="font-semibold">{sale.paymentType}</span>
              </div>
              {sale.transactionId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">TrxID:</span>
                  <span className="font-mono-num font-bold">{sale.transactionId}</span>
                </div>
              )}
              {sale.createdBy && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Handled By:</span>
                  <span className="font-semibold">
                    {sale.createdBy.name} ({sale.createdBy.role === 'staff' ? 'Staff' : 'Owner'})
                  </span>
                </div>
              )}
              {sale.senderPhone && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Sender:</span>
                  <span className="font-mono-num">{sale.senderPhone}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5 pb-2 border-b border-dashed border-slate-300">
              <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase">
                <span>Item</span>
                <span>Qty × Price = Total</span>
              </div>
              {sale.items.map((item, idx) => {
                const prodCode =
                  item.productCode ||
                  state.products.find((p) => p.id === item.productId)?.productCode;
                return (
                  <div key={`${item.productId}_${idx}`} className="space-y-0.5">
                    <p className="font-semibold text-slate-900">{item.productName}</p>
                    {prodCode && (
                      <p className="text-[10px] font-mono-num font-semibold text-slate-600">
                        ID: {prodCode}
                      </p>
                    )}
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>{item.warrantyPeriod || 'Warranty'}</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {item.quantity} × {formatBDT(item.sellingPrice)} ={' '}
                        {formatBDT(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1 text-[11px] pb-2 border-b border-dashed border-slate-300">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatBDT(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount</span>
                <span className="font-mono-num">
                  {sale.discount > 0 ? `-${formatBDT(sale.discount)}` : formatBDT(0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Charge</span>
                <span className="font-mono-num">{formatBDT(deliveryCharge)}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold pt-1 border-t border-slate-200">
                <span>Total (৳)</span>
                <span className="font-mono-num">{formatBDT(sale.total)}</span>
              </div>
              <div className="flex justify-between">
                <span>Paid ({sale.paymentType})</span>
                <span className="font-mono-num">{formatBDT(sale.paidAmount)}</span>
              </div>
              {sale.dueAmount > 0 && (
                <div className="flex justify-between font-bold text-red-600">
                  <span>Due Balance</span>
                  <span className="font-mono-num">{formatBDT(sale.dueAmount)}</span>
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-600 space-y-1.5 text-center pt-1">
              <p className="text-left bg-slate-50 p-2 rounded border border-slate-200">
                <span className="font-bold">Warranty:</span> {settings.warrantyNote}
              </p>
              <p className="font-semibold text-slate-700 pt-1">
                Thank you for shopping with {shopName}!
              </p>
            </div>
          </div>
        ) : (
          /* Standard A4 Invoice Layout */
          <div className="p-6 sm:p-8 space-y-6 text-slate-900 bg-white">
            {/* Shop Header */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="flex items-start gap-3">
                {settings.logoUrl && (
                  <img
                    src={settings.logoUrl}
                    alt={shopName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg border border-slate-200 object-contain p-1 bg-white shrink-0"
                  />
                )}
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold tracking-tight text-blue-700">
                    {shopName}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md leading-relaxed">
                    {settings.address}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 font-medium font-mono-num">
                    Phone: {settings.phone}
                  </p>
                </div>
              </div>

              <div className="sm:text-right space-y-1">
                <p className="text-xs font-semibold text-slate-500 tracking-wide">
                  INVOICE
                </p>
                <p className="text-sm font-bold text-slate-900 font-mono-num">
                  {sale.invoiceNumber}
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  Date: {formatDateTime(sale.date)}
                </p>
                {sale.createdBy && (
                  <p className="text-xs text-slate-600">
                    Handled by:{' '}
                    <span className="font-semibold text-slate-800">
                      {sale.createdBy.name}
                    </span>{' '}
                    ({sale.createdBy.role === 'staff' ? 'Staff' : 'Owner'})
                  </p>
                )}
              </div>
            </div>

            {/* Customer & Payment Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm pb-4 border-b border-slate-200">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">Customer</p>
                <p className="font-semibold text-slate-900">{sale.customerName}</p>
                <p className="text-slate-600 font-mono-num">Phone: {sale.customerPhone}</p>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-xs font-semibold text-slate-500">Payment</p>
                <p className="font-semibold text-slate-900">{sale.paymentType}</p>
                {sale.transactionId && (
                  <p className="text-xs font-mono-num text-slate-700">
                    TrxID: <span className="font-bold">{sale.transactionId}</span>
                    {sale.senderPhone ? ` (${sale.senderPhone})` : ''}
                  </p>
                )}
                <p className="text-slate-600 tabular-nums">
                  Status:{' '}
                  {sale.dueAmount > 0 ? (
                    <span className="font-semibold text-red-600">
                      Due ({formatBDT(sale.dueAmount)})
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-700">Paid in Full</span>
                  )}
                </p>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 pr-3">#</th>
                    <th className="py-2.5 pr-3">Product &amp; Warranty</th>
                    <th className="py-2.5 px-2 text-right">Qty</th>
                    <th className="py-2.5 px-2 text-right">Unit Price</th>
                    <th className="py-2.5 pl-2 text-right">Total (৳)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                  {sale.items.map((item, idx) => {
                    const prodCode =
                      item.productCode ||
                      state.products.find((p) => p.id === item.productId)?.productCode;
                    return (
                      <tr key={`${item.productId}_${idx}`}>
                        <td className="py-3 pr-3 align-top text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3 pr-3 align-top">
                          <p className="font-semibold text-slate-900">{item.productName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {prodCode ? (
                              <span className="font-mono-num font-semibold text-slate-700 mr-1.5">
                                [{prodCode}]
                              </span>
                            ) : null}
                            {item.brand}
                            {item.warrantyPeriod ? ` · Warranty: ${item.warrantyPeriod}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-2 align-top text-right tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="py-3 px-2 align-top text-right font-mono-num">
                          {formatBDT(item.sellingPrice)}
                        </td>
                        <td className="py-3 pl-2 align-top text-right font-semibold font-mono-num">
                          {formatBDT(item.lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="flex justify-end pt-2">
              <div className="w-full sm:w-72 space-y-2 text-sm border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatBDT(sale.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Discount</span>
                  <span className="font-mono-num text-emerald-700">
                    {sale.discount > 0 ? `-${formatBDT(sale.discount)}` : formatBDT(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Delivery Charge</span>
                  <span className="font-mono-num">{formatBDT(deliveryCharge)}</span>
                </div>
                <div className="flex items-center justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-300">
                  <span>Net Total</span>
                  <span className="font-mono-num text-blue-700">{formatBDT(sale.total)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>Paid ({sale.paymentType})</span>
                  <span className="font-mono-num">{formatBDT(sale.paidAmount)}</span>
                </div>
                {sale.dueAmount > 0 && (
                  <div className="flex items-center justify-between text-xs font-semibold text-red-600">
                    <span>Due Balance</span>
                    <span className="font-mono-num">{formatBDT(sale.dueAmount)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Warranty Note & Signatures */}
            <div className="pt-5 border-t border-slate-200 space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">
                  Warranty Note:{' '}
                </span>
                {settings.warrantyNote}
              </div>

              <div className="grid grid-cols-2 gap-8 pt-6 text-xs text-slate-500">
                <div className="border-t border-slate-300 pt-2 text-center">
                  Customer Signature
                </div>
                <div className="border-t border-slate-300 pt-2 text-center">
                  Authorized Signature ({shopName})
                </div>
              </div>

              <p className="text-center text-xs text-slate-400">
                Thank you for shopping with {shopName}!
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
