import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  ImagePlus,
  Loader2,
  MapPin,
  PackagePlus,
  Phone,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  ACCESSORY_TYPES,
  FEATURED_SUBCATEGORIES,
  PRODUCT_CATEGORIES,
  PAYMENT_TYPES,
  PaymentType,
  ProductCategory,
  Supplier,
} from '../types/store';
import { formatBDT, formatDateShort, toLocalDateKey, toLocalMonthKey } from '../utils/format';
import {
  buildSupplierStatementExportDataset,
  exportDatasetToExcel,
  exportDatasetToPdf,
} from '../utils/dataExport';
import { uploadStoreImageWithFallback } from '../utils/firebaseStorage';
import { getNextProductCode } from '../utils/productId';

type SectionTab = 'purchases' | 'suppliers' | 'payments';
type StockMode = 'existing' | 'new';

interface DraftPurchaseRow {
  rowKey: string;
  productId: string;
  quantity: string;
  unitCost: string;
}

export function PurchasesView() {
  const {
    state,
    addMultiPurchase,
    addNewProductToStock,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    recordSupplierPayment,
    getApiAuthHeader,
    isFirebaseAdmin,
    notify,
  } = useStore();
  const {
    products,
    purchases,
    suppliers = [],
    supplierPayments = [],
    settings,
  } = state;

  const nextAutoProductCode = useMemo(() => getNextProductCode(products), [products]);

  const [sectionTab, setSectionTab] = useState<SectionTab>('purchases');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);

  // --- Purchase (Stock In) Form State ---
  const [mode, setMode] = useState<StockMode>('existing');
  const [purchaseSupplierId, setPurchaseSupplierId] = useState<string>(
    () => suppliers[0]?.id ?? '__new__'
  );
  const [newSupNameInline, setNewSupNameInline] = useState('');
  const [newSupPhoneInline, setNewSupPhoneInline] = useState('');
  const [rows, setRows] = useState<DraftPurchaseRow[]>(() => [
    {
      rowKey: 'row_1',
      productId: products[0]?.id ?? '',
      quantity: '1',
      unitCost: products[0] ? String(products[0].buyingPrice) : '',
    },
  ]);
  const [updateBuyingPrice, setUpdateBuyingPrice] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentType>('Cash');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [paidManuallyEdited, setPaidManuallyEdited] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [purchaseSearch, setPurchaseSearch] = useState('');

  // New Product + Stock fields
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ProductCategory>('Laptops');
  const [newSubCategory, setNewSubCategory] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newProcessor, setNewProcessor] = useState('');
  const [newRam, setNewRam] = useState('');
  const [newSsd, setNewSsd] = useState('');
  const [newDisplaySize, setNewDisplaySize] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newBuyingPrice, setNewBuyingPrice] = useState('');
  const [newSellingPrice, setNewSellingPrice] = useState('');
  const [newWarranty, setNewWarranty] = useState('1 Year Official Warranty');
  const [newDescription, setNewDescription] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [featureOnHome, setFeatureOnHome] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Suppliers List & Modal State ---
  const [supplierSearch, setSupplierSearch] = useState('');
  const [onlyDueSuppliers, setOnlyDueSuppliers] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supFormName, setSupFormName] = useState('');
  const [supFormPhone, setSupFormPhone] = useState('');
  const [supFormAddress, setSupFormAddress] = useState('');
  const [supFormNotes, setSupFormNotes] = useState('');
  const [confirmDeleteSupId, setConfirmDeleteSupId] = useState<string | null>(null);

  // --- Pay Due Modal State ---
  const [payModalSupplier, setPayModalSupplier] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<Exclude<PaymentType, 'Due'>>('Cash');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNote, setPayNote] = useState('');

  // --- Payment History Tab Filters ---
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentFilterSupplierId, setPaymentFilterSupplierId] = useState('all');

  // --- Supplier Detail View Date Filters & Export State ---
  const [detailFromDate, setDetailFromDate] = useState('');
  const [detailToDate, setDetailToDate] = useState('');
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);

  // Synchronize selected supplier dropdown if suppliers list updates
  useEffect(() => {
    if (purchaseSupplierId === '__new__') return;
    if (suppliers.length === 0) {
      setPurchaseSupplierId('__new__');
      return;
    }
    if (!suppliers.some((s) => s.id === purchaseSupplierId)) {
      setPurchaseSupplierId(suppliers[0].id);
    }
  }, [suppliers, purchaseSupplierId]);

  // Synchronize draft rows if products list updates
  useEffect(() => {
    if (products.length === 0) return;
    setRows((prev) =>
      prev.map((r) => {
        if (r.productId && products.some((p) => p.id === r.productId)) return r;
        const first = products[0];
        return {
          ...r,
          productId: first.id,
          unitCost: r.unitCost || String(first.buyingPrice),
        };
      })
    );
  }, [products]);

  const availableSubcategories = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const pushUnique = (val?: string) => {
      const clean = (val ?? '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    FEATURED_SUBCATEGORIES.forEach((s) => pushUnique(s));
    (state.homePage?.featuredCategories ?? []).forEach((cat) => {
      if (!cat.coreCategory) pushUnique(cat.id);
    });
    products.forEach((p) => pushUnique(p.subCategory));
    return out;
  }, [state.homePage?.featuredCategories, products]);

  // Totals preview for current Stock-In draft
  const draftTotalCost = useMemo(() => {
    if (mode === 'new') {
      const q = Math.max(0, Math.floor(Number(newQty) || 0));
      const c = Math.max(0, Math.round(Number(newBuyingPrice) || 0));
      return q * c;
    }
    return rows.reduce((sum, r) => {
      const q = Math.max(0, Math.floor(Number(r.quantity) || 0));
      const c = Math.max(0, Math.round(Number(r.unitCost) || 0));
      return sum + q * c;
    }, 0);
  }, [mode, rows, newQty, newBuyingPrice]);

  // Auto-sync paid amount unless admin explicitly typed custom partial amount
  useEffect(() => {
    if (paymentMethod === 'Due') {
      setPaidAmountInput('0');
      setPaidManuallyEdited(false);
      return;
    }
    if (!paidManuallyEdited) {
      setPaidAmountInput(String(draftTotalCost));
    }
  }, [draftTotalCost, paymentMethod, paidManuallyEdited]);

  const computedPaid = useMemo(() => {
    if (paymentMethod === 'Due') return 0;
    const raw = Math.max(0, Math.round(Number(paidAmountInput) || 0));
    return Math.min(draftTotalCost, raw);
  }, [paymentMethod, paidAmountInput, draftTotalCost]);

  const computedDue = Math.max(0, draftTotalCost - computedPaid);

  const selectedPurchaseSupplier = useMemo(
    () =>
      purchaseSupplierId === '__new__'
        ? undefined
        : suppliers.find((s) => s.id === purchaseSupplierId),
    [purchaseSupplierId, suppliers]
  );

  // --- Draft Row Helpers ---
  const addDraftRow = () => {
    const first = products[0];
    setRows((prev) => [
      ...prev,
      {
        rowKey: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        productId: first?.id ?? '',
        quantity: '1',
        unitCost: first ? String(first.buyingPrice) : '0',
      },
    ]);
  };

  const removeDraftRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.rowKey !== rowKey)));
  };

  const updateDraftRow = (
    rowKey: string,
    patch: Partial<Omit<DraftPurchaseRow, 'rowKey'>>
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const next = { ...r, ...patch };
        const nextProdId = patch.productId ?? r.productId;
        const prod = products.find((p) => p.id === nextProdId);
        if (patch.productId && patch.productId !== r.productId && prod) {
          next.unitCost = String(prod.buyingPrice);
        }
        return next;
      })
    );
  };

  const handleNewImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const authHeader = await getApiAuthHeader();
      const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
      const url = await uploadStoreImageWithFallback(file, 'products', {
        maxDim: 800,
        quality: 0.82,
        authToken: token,
        preferFirebaseStorage: isFirebaseAdmin,
      });
      setNewImageUrl(url);
      notify('Product image ready!', 'success');
    } catch {
      notify('Could not process selected image.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleStockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const resolvedSupName =
      purchaseSupplierId === '__new__'
        ? newSupNameInline.trim()
        : selectedPurchaseSupplier?.name || '';
    const resolvedSupPhone =
      purchaseSupplierId === '__new__'
        ? newSupPhoneInline.trim()
        : selectedPurchaseSupplier?.phone;
    const resolvedSupId =
      purchaseSupplierId !== '__new__' ? selectedPurchaseSupplier?.id : undefined;

    if (!resolvedSupName) {
      notify('Please select a supplier or enter new supplier name.', 'error');
      return;
    }

    if (mode === 'existing') {
      const items = rows.map((r) => ({
        productId: r.productId,
        quantity: Math.floor(Number(r.quantity) || 0),
        unitCost: Math.max(0, Math.round(Number(r.unitCost) || 0)),
      }));

      const res = addMultiPurchase({
        supplierId: resolvedSupId,
        supplierName: resolvedSupName,
        supplierPhone: resolvedSupPhone,
        items,
        updateBuyingPrice,
        paidAmount: computedPaid,
        paymentMethod,
        date,
        notes,
      });

      if (res.ok === false) {
        notify(res.error, 'error');
        return;
      }

      if (res.purchase.supplierId) {
        setPurchaseSupplierId(res.purchase.supplierId);
      }
      setNewSupNameInline('');
      setNewSupPhoneInline('');
      setRows([
        {
          rowKey: `row_${Date.now()}`,
          productId: products[0]?.id ?? '',
          quantity: '1',
          unitCost: products[0] ? String(products[0].buyingPrice) : '',
        },
      ]);
      setPaidManuallyEdited(false);
      setPaymentMethod('Cash');
      setNotes('');
      return;
    }

    const sellingPrice = Math.round(Number(newSellingPrice) || 0);
    if (sellingPrice < 0 || !newSellingPrice.trim()) {
      notify('Please enter a valid selling price.', 'error');
      return;
    }

    const qty = Math.floor(Number(newQty) || 0);
    const buyCost = Math.max(0, Math.round(Number(newBuyingPrice) || 0));

    const res = addNewProductToStock({
      product: {
        name: newName.trim(),
        category: newCategory,
        subCategory: newSubCategory.trim() || undefined,
        brand: newBrand.trim(),
        processor: newProcessor.trim() || undefined,
        ram: newRam.trim(),
        ssd: newSsd.trim(),
        displaySize: newDisplaySize.trim(),
        display: '',
        displayResolution: '',
        hdd: '',
        buyingPrice: buyCost,
        sellingPrice,
        stock: qty,
        warrantyPeriod: newWarranty.trim() || '1 Year Official Warranty',
        description: newDescription.trim(),
        imageUrl: newImageUrl.trim() || undefined,
      },
      supplierId: resolvedSupId,
      supplierName: resolvedSupName,
      supplierPhone: resolvedSupPhone,
      paidAmount: computedPaid,
      paymentMethod,
      date,
      notes,
      featureOnHome,
    });

    if (res.ok === false) {
      notify(res.error, 'error');
      return;
    }

    if (res.purchase.supplierId) {
      setPurchaseSupplierId(res.purchase.supplierId);
    }
    setNewSupNameInline('');
    setNewSupPhoneInline('');
    setNewName('');
    setNewSubCategory('');
    setNewBrand('');
    setNewProcessor('');
    setNewRam('');
    setNewSsd('');
    setNewDisplaySize('');
    setNewQty('1');
    setNewBuyingPrice('');
    setNewSellingPrice('');
    setNewDescription('');
    setNewImageUrl('');
    setPaidManuallyEdited(false);
    setPaymentMethod('Cash');
    setNotes('');
  };

  // --- Supplier Modal Handlers ---
  const openAddSupplierModal = () => {
    setEditingSupplier(null);
    setSupFormName('');
    setSupFormPhone('');
    setSupFormAddress('');
    setSupFormNotes('');
    setSupplierModalOpen(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupFormName(sup.name);
    setSupFormPhone(sup.phone === 'N/A' ? '' : sup.phone);
    setSupFormAddress(sup.address ?? '');
    setSupFormNotes(sup.notes ?? '');
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supFormName.trim()) {
      notify('Supplier name is required.', 'error');
      return;
    }
    if (!supFormPhone.trim()) {
      notify('Supplier phone number is required.', 'error');
      return;
    }
    if (editingSupplier) {
      updateSupplier(editingSupplier.id, {
        name: supFormName.trim(),
        phone: supFormPhone.trim(),
        address: supFormAddress.trim(),
        notes: supFormNotes.trim(),
      });
    } else {
      const created = addSupplier({
        name: supFormName.trim(),
        phone: supFormPhone.trim(),
        address: supFormAddress.trim() || undefined,
        notes: supFormNotes.trim() || undefined,
      });
      setPurchaseSupplierId(created.id);
    }
    setSupplierModalOpen(false);
  };

  // --- Pay Due Handlers ---
  const openPayDueModal = (sup: Supplier) => {
    setPayModalSupplier(sup);
    setPayAmount(String(sup.totalDue));
    setPayMethod('Cash');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayNote('');
  };

  const handlePayDueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalSupplier) return;
    const res = recordSupplierPayment({
      supplierId: payModalSupplier.id,
      amount: Number(payAmount),
      paymentMethod: payMethod,
      date: payDate,
      note: payNote,
    });
    if (res.ok === false) {
      notify(res.error, 'error');
      return;
    }
    setPayModalSupplier(null);
  };

  const openSupplierDetail = (supplierId?: string, supplierName?: string) => {
    const matched =
      (supplierId ? suppliers.find((s) => s.id === supplierId) : undefined) ??
      (supplierName
        ? suppliers.find(
            (s) => s.name.trim().toLowerCase() === supplierName.trim().toLowerCase()
          )
        : undefined);
    if (matched) {
      setSelectedSupplierId(matched.id);
      setDetailFromDate('');
      setDetailToDate('');
      setSectionTab('suppliers');
    } else {
      notify('Supplier profile not found in directory.', 'info');
    }
  };

  // --- Computed Summaries ---
  const summary = useMemo(() => {
    const currentMonth = toLocalMonthKey(new Date().toISOString());
    const totalSpend = purchases.reduce((sum, p) => sum + p.totalCost, 0);
    const monthSpend = purchases
      .filter((p) => toLocalMonthKey(p.date) === currentMonth)
      .reduce((sum, p) => sum + p.totalCost, 0);
    const totalDue = suppliers.reduce((sum, s) => sum + (s.totalDue || 0), 0);
    const dueSuppliersCount = suppliers.filter((s) => s.totalDue > 0).length;
    return {
      totalSpend,
      monthSpend,
      totalDue,
      dueSuppliersCount,
      totalSuppliers: suppliers.length,
    };
  }, [purchases, suppliers]);

  const filteredPurchases = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter((p) => {
      const itemsMatch = (p.items ?? []).some((it) =>
        it.productName.toLowerCase().includes(q)
      );
      return (
        p.productName.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        (p.notes ?? '').toLowerCase().includes(q) ||
        itemsMatch
      );
    });
  }, [purchases, purchaseSearch]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    return suppliers
      .filter((s) => {
        if (onlyDueSuppliers && s.totalDue <= 0) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          (s.address ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalDue - a.totalDue || b.totalPurchased - a.totalPurchased);
  }, [suppliers, supplierSearch, onlyDueSuppliers]);

  const filteredAllPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return supplierPayments.filter((pay) => {
      if (paymentFilterSupplierId !== 'all' && pay.supplierId !== paymentFilterSupplierId) {
        return false;
      }
      if (!q) return true;
      return (
        pay.supplierName.toLowerCase().includes(q) ||
        pay.paymentMethod.toLowerCase().includes(q) ||
        (pay.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [supplierPayments, paymentSearch, paymentFilterSupplierId]);

  // --- Supplier Detail Data ---
  const activeSupplier = useMemo(
    () => (selectedSupplierId ? suppliers.find((s) => s.id === selectedSupplierId) : undefined),
    [selectedSupplierId, suppliers]
  );

  const detailPurchases = useMemo(() => {
    if (!activeSupplier) return [];
    return purchases.filter((p) => {
      const belongs =
        p.supplierId === activeSupplier.id ||
        (!p.supplierId &&
          p.supplierName.trim().toLowerCase() === activeSupplier.name.trim().toLowerCase());
      if (!belongs) return false;
      const dKey = toLocalDateKey(p.date);
      if (detailFromDate && dKey < detailFromDate) return false;
      if (detailToDate && dKey > detailToDate) return false;
      return true;
    });
  }, [activeSupplier, purchases, detailFromDate, detailToDate]);

  const detailPayments = useMemo(() => {
    if (!activeSupplier) return [];
    return supplierPayments.filter((pay) => {
      if (pay.supplierId !== activeSupplier.id) return false;
      const dKey = toLocalDateKey(pay.date);
      if (detailFromDate && dKey < detailFromDate) return false;
      if (detailToDate && dKey > detailToDate) return false;
      return true;
    });
  }, [activeSupplier, supplierPayments, detailFromDate, detailToDate]);

  const handleExportSupplier = async (type: 'excel' | 'pdf') => {
    if (!activeSupplier) return;
    setExportingType(type);
    try {
      const dataset = buildSupplierStatementExportDataset(
        activeSupplier,
        detailPurchases,
        detailPayments,
        detailFromDate || undefined,
        detailToDate || undefined
      );
      if (type === 'excel') {
        const fname = exportDatasetToExcel(dataset, settings);
        notify(`Exported ${fname}`, 'success');
      } else {
        const fname = await exportDatasetToPdf(dataset, settings);
        notify(`Exported ${fname}`, 'success');
      }
    } catch {
      notify(`Failed to export ${type.toUpperCase()} report.`, 'error');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">This Month&apos;s Stock In</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-blue-700 mt-1">
            {formatBDT(summary.monthSpend)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Purchased</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {formatBDT(summary.totalSpend)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Supplier Due</p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono-num mt-1 ${
              summary.totalDue > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {formatBDT(summary.totalDue)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {summary.dueSuppliersCount} supplier{summary.dueSuppliersCount === 1 ? '' : 's'} with due
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Active Suppliers</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {summary.totalSuppliers}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {supplierPayments.length} due payment{supplierPayments.length === 1 ? '' : 's'} logged
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedSupplierId(null);
              setSectionTab('purchases');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              sectionTab === 'purchases'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <PackagePlus className="w-4 h-4" />
            <span>Purchases (Stock In)</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('suppliers')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              sectionTab === 'suppliers'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Suppliers ({suppliers.length})</span>
            {summary.dueSuppliersCount > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  sectionTab === 'suppliers'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {summary.dueSuppliersCount} due
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedSupplierId(null);
              setSectionTab('payments');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              sectionTab === 'payments'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Payment History ({supplierPayments.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={openAddSupplierModal}
          className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Add Supplier</span>
        </button>
      </div>

      {/* TAB 1: PURCHASES (STOCK IN) */}
      {sectionTab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Stock In Multi-Product Form */}
          <form
            onSubmit={handleStockInSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Add Stock / Purchase</h3>
              </div>
              <span className="text-[11px] font-medium text-slate-400">Multi-product ready</span>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('existing');
                  setPaidManuallyEdited(false);
                }}
                className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'existing'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restock Existing</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('new');
                  setPaidManuallyEdited(false);
                }}
                className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'new'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New Product + Stock</span>
              </button>
            </div>

            {/* Supplier Selector */}
            <div className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">Supplier *</label>
                <button
                  type="button"
                  onClick={() =>
                    setPurchaseSupplierId((prev) =>
                      prev === '__new__' && suppliers[0] ? suppliers[0].id : '__new__'
                    )
                  }
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  {purchaseSupplierId === '__new__' && suppliers.length > 0
                    ? 'Choose Saved Supplier'
                    : '+ Quick New Supplier'}
                </button>
              </div>

              {purchaseSupplierId !== '__new__' && suppliers.length > 0 ? (
                <div>
                  <select
                    value={purchaseSupplierId}
                    onChange={(e) => setPurchaseSupplierId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} ({sup.phone})
                        {sup.totalDue > 0 ? ` — Due: ${formatBDT(sup.totalDue)}` : ''}
                      </option>
                    ))}
                    <option value="__new__">+ Enter New Supplier...</option>
                  </select>
                  {selectedPurchaseSupplier && selectedPurchaseSupplier.totalDue > 0 && (
                    <p className="text-[11px] text-amber-700 font-medium mt-1">
                      Previous due balance with {selectedPurchaseSupplier.name}:{' '}
                      <span className="font-mono-num font-bold">
                        {formatBDT(selectedPurchaseSupplier.totalDue)}
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newSupNameInline}
                    onChange={(e) => setNewSupNameInline(e.target.value)}
                    placeholder="Supplier name *"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="tel"
                    value={newSupPhoneInline}
                    onChange={(e) => setNewSupPhoneInline(e.target.value)}
                    placeholder="Phone (e.g., 017...)"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>

            {mode === 'existing' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Products ({rows.length}) *
                  </label>
                  <button
                    type="button"
                    onClick={addDraftRow}
                    disabled={products.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Product</span>
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[28rem] overflow-y-auto pr-0.5">
                  {rows.map((row, idx) => {
                    const liveProd = products.find((p) => p.id === row.productId);
                    const rowQty = Math.max(0, Math.floor(Number(row.quantity) || 0));
                    const rowCost = Math.max(0, Math.round(Number(row.unitCost) || 0));
                    const rowSubtotal = rowQty * rowCost;

                    return (
                      <div
                        key={row.rowKey}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-500">
                            Item #{idx + 1}
                            {liveProd?.productCode ? ` · ${liveProd.productCode}` : ''}
                          </span>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDraftRow(row.rowKey)}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              aria-label="Remove product row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <select
                          value={row.productId}
                          onChange={(e) =>
                            updateDraftRow(row.rowKey, { productId: e.target.value })
                          }
                          required
                          className="w-full px-2.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {products.length === 0 ? (
                            <option value="">No products available</option>
                          ) : (
                            products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.productCode ? `[${p.productCode}] ` : ''}
                                {p.name} (Stock: {p.stock})
                              </option>
                            ))
                          )}
                        </select>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              Qty *
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={row.quantity}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, { quantity: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              Purchase Price / Unit (৳) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={row.unitCost}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, { unitCost: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </div>

                        {liveProd && (
                          <div className="flex items-center justify-between text-[11px] pt-0.5">
                            <span className="text-slate-500">
                              Stock: {liveProd.stock} →{' '}
                              <strong className="text-emerald-700">
                                {liveProd.stock + rowQty} pcs
                              </strong>
                            </span>
                            <span className="font-mono-num font-semibold text-slate-800">
                              Line: {formatBDT(rowSubtotal)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={updateBuyingPrice}
                    onChange={(e) => setUpdateBuyingPrice(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Update each product&apos;s purchase price from this entry</span>
                </label>
              </div>
            ) : (
              <div className="space-y-3 p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    Adds new product to catalog, storefront &amp; supplier purchase ledger.
                  </p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-200 text-[11px] font-mono-num font-bold text-emerald-800">
                    Auto ID: {nextAutoProductCode}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Lenovo IdeaPad Slim 3 Core i5"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Brand *
                    </label>
                    <input
                      type="text"
                      required
                      value={newBrand}
                      onChange={(e) => setNewBrand(e.target.value)}
                      placeholder="e.g., Lenovo, ASUS, HP"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category *
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => {
                        setNewCategory(e.target.value as ProductCategory);
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {newCategory === 'Accessories' ? 'Accessory Type' : 'Sub-Category'}
                    </label>
                    <select
                      value={newSubCategory}
                      onChange={(e) => setNewSubCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">
                        {newCategory === 'Accessories'
                          ? 'Select Accessory Type'
                          : 'None (Standard Category)'}
                      </option>
                      {newCategory === 'Accessories'
                        ? ACCESSORY_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))
                        : availableSubcategories.map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Selling Price (৳) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newSellingPrice}
                      onChange={(e) => setNewSellingPrice(e.target.value)}
                      placeholder="e.g., 58000"
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Initial Qty *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Purchase Price / Unit (৳) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newBuyingPrice}
                      onChange={(e) => setNewBuyingPrice(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newProcessor}
                    onChange={(e) => setNewProcessor(e.target.value)}
                    placeholder="Processor (optional)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newRam}
                    onChange={(e) => setNewRam(e.target.value)}
                    placeholder="RAM (e.g., 8GB)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newSsd}
                    onChange={(e) => setNewSsd(e.target.value)}
                    placeholder="SSD (e.g., 512GB)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newDisplaySize}
                    onChange={(e) => setNewDisplaySize(e.target.value)}
                    placeholder="Display (e.g., 15.6 inch)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    value={newWarranty}
                    onChange={(e) => setNewWarranty(e.target.value)}
                    placeholder="Warranty"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Short description..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                  >
                    {uploadingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                    )}
                    <span>Photo</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleNewImageSelect}
                    className="hidden"
                  />
                  <input
                    type="url"
                    value={newImageUrl.startsWith('data:') ? '' : newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="or paste image URL (https://...)"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={featureOnHome}
                    onChange={(e) => setFeatureOnHome(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Show immediately in Storefront Featured Products</span>
                </label>
              </div>
            )}

            {/* Payment & Date Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    const m = e.target.value as PaymentType;
                    setPaymentMethod(m);
                    if (m === 'Due') {
                      setPaidAmountInput('0');
                      setPaidManuallyEdited(false);
                    } else {
                      setPaidManuallyEdited(false);
                      setPaidAmountInput(String(draftTotalCost));
                    }
                  }}
                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PAYMENT_TYPES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Paid Amount (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  max={draftTotalCost}
                  disabled={paymentMethod === 'Due'}
                  value={paidAmountInput}
                  onChange={(e) => {
                    setPaidManuallyEdited(true);
                    setPaidAmountInput(e.target.value);
                  }}
                  className="w-full px-2.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notes / Challan Ref
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Challan number or batch note..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Automatic Calculation Summary Box */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Total Purchase Cost:</span>
                <span className="font-bold font-mono-num text-sm text-slate-900">
                  {formatBDT(draftTotalCost)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Paid ({paymentMethod}):</span>
                <span className="font-semibold font-mono-num text-emerald-700">
                  {formatBDT(computedPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="font-semibold text-slate-700">Remaining Due:</span>
                <span
                  className={`font-bold font-mono-num text-sm ${
                    computedDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {formatBDT(computedDue)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={mode === 'existing' && products.length === 0}
              className={`w-full py-2.5 px-4 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:bg-slate-300 ${
                mode === 'new'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {mode === 'new' ? 'Save New Product & Add Stock' : 'Save Purchase & Update Stock'}
            </button>
          </form>

          {/* Right: Purchase History Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Purchase History ({filteredPurchases.length})
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={purchaseSearch}
                  onChange={(e) => setPurchaseSearch(e.target.value)}
                  placeholder="Search product or supplier..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {filteredPurchases.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No stock purchases recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Date &amp; Supplier</th>
                      <th className="py-2.5 px-4">Product(s)</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Paid / Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredPurchases.map((pur) => {
                      const items =
                        pur.items && pur.items.length > 0
                          ? pur.items
                          : [
                              {
                                productId: pur.productId,
                                productName: pur.productName,
                                quantity: pur.quantity,
                                unitCost: pur.unitCost,
                                lineTotal: pur.totalCost,
                              },
                            ];
                      const paid =
                        pur.paidAmount !== undefined ? pur.paidAmount : pur.totalCost;
                      const due = pur.dueAmount ?? Math.max(0, pur.totalCost - paid);

                      return (
                        <tr key={pur.id} className="hover:bg-slate-50 align-top">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => openSupplierDetail(pur.supplierId, pur.supplierName)}
                              className="font-semibold text-slate-900 hover:text-blue-600 text-left cursor-pointer"
                            >
                              {pur.supplierName}
                            </button>
                            <p className="text-xs text-slate-400">
                              {formatDateShort(pur.date)}
                              {pur.supplierPhone ? ` · ${pur.supplierPhone}` : ''}
                            </p>
                            {pur.paymentMethod && (
                              <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {pur.paymentMethod}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs space-y-1">
                            {items.map((it, idx) => (
                              <div key={`${pur.id}_${it.productId}_${idx}`} className="text-xs">
                                <span className="font-medium text-slate-800">
                                  {it.productName}
                                </span>
                                <span className="text-slate-500 font-mono-num ml-1.5">
                                  ({it.quantity} × {formatBDT(it.unitCost)})
                                </span>
                              </div>
                            ))}
                            {pur.notes && (
                              <p className="text-[11px] text-slate-400 truncate">{pur.notes}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-800 whitespace-nowrap">
                            +{pur.quantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                            {formatBDT(pur.totalCost)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                            <p className="text-xs font-semibold text-emerald-700">
                              Paid: {formatBDT(paid)}
                            </p>
                            {due > 0 ? (
                              <p className="text-xs font-bold text-amber-700">
                                Due: {formatBDT(due)}
                              </p>
                            ) : (
                              <p className="text-[11px] text-slate-400">Settled</p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2A: SUPPLIERS DIRECTORY */}
      {sectionTab === 'suppliers' && !activeSupplier && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Suppliers ({filteredSuppliers.length})
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyDueSuppliers}
                  onChange={(e) => setOnlyDueSuppliers(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span>Only with Due</span>
              </label>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Search supplier name, phone, address..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No suppliers match your filter. Click &ldquo;Add Supplier&rdquo; to create one.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openSupplierDetail(sup.id)}
                        className="text-sm sm:text-base font-bold text-slate-900 hover:text-blue-600 text-left cursor-pointer"
                      >
                        {sup.name}
                      </button>
                      {sup.totalDue > 0 ? (
                        <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800">
                          Due: {formatBDT(sup.totalDue)}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-100 text-emerald-800">
                          No Due
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {sup.phone}
                      </span>
                      {sup.address && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {sup.address}
                        </span>
                      )}
                    </div>
                    {sup.notes && (
                      <p className="text-xs text-slate-400 line-clamp-1">{sup.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
                    <div className="flex items-center gap-5 text-right">
                      <div>
                        <p className="text-[11px] text-slate-400">Total Purchased</p>
                        <p className="text-sm font-bold font-mono-num text-slate-900">
                          {formatBDT(sup.totalPurchased)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Total Due</p>
                        <p
                          className={`text-sm font-bold font-mono-num ${
                            sup.totalDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatBDT(sup.totalDue)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sup.totalDue > 0 && (
                        <button
                          type="button"
                          onClick={() => openPayDueModal(sup)}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Pay Due</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openSupplierDetail(sup.id)}
                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSupplierModal(sup)}
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                        title="Edit Supplier"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {confirmDeleteSupId === sup.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteSupplier(sup.id);
                              setConfirmDeleteSupId(null);
                            }}
                            className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold rounded cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSupId(null)}
                            className="px-2 py-1 bg-slate-200 text-slate-700 text-[11px] font-semibold rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSupId(sup.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="Delete Supplier"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2B: SUPPLIER DETAIL PAGE */}
      {sectionTab === 'suppliers' && activeSupplier && (
        <div className="space-y-5">
          {/* Header Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedSupplierId(null)}
                  className="mt-0.5 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                  aria-label="Back to suppliers"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{activeSupplier.name}</h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Phone className="w-3.5 h-3.5" />
                      {activeSupplier.phone}
                    </span>
                    {activeSupplier.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {activeSupplier.address}
                      </span>
                    )}
                  </div>
                  {activeSupplier.notes && (
                    <p className="text-xs text-slate-500 mt-1.5 bg-slate-50 px-2.5 py-1.5 rounded-md border border-slate-100">
                      {activeSupplier.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeSupplier.totalDue > 0 && (
                  <button
                    type="button"
                    onClick={() => openPayDueModal(activeSupplier)}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Pay Due</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditSupplierModal(activeSupplier)}
                  className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={exportingType !== null}
                  onClick={() => handleExportSupplier('excel')}
                  className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {exportingType === 'excel' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  )}
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  disabled={exportingType !== null}
                  onClick={() => handleExportSupplier('pdf')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {exportingType === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {/* Supplier KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Total Purchased</p>
                <p className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
                  {formatBDT(activeSupplier.totalPurchased)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <p className="text-xs text-emerald-700">Total Paid</p>
                <p className="text-lg font-bold font-mono-num text-emerald-800 mt-0.5">
                  {formatBDT(activeSupplier.totalPaid)}
                </p>
              </div>
              <div
                className={`p-3 rounded-lg border ${
                  activeSupplier.totalDue > 0
                    ? 'bg-amber-50/80 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <p
                  className={`text-xs ${
                    activeSupplier.totalDue > 0 ? 'text-amber-800' : 'text-slate-500'
                  }`}
                >
                  Current Due Balance
                </p>
                <p
                  className={`text-lg font-bold font-mono-num mt-0.5 ${
                    activeSupplier.totalDue > 0 ? 'text-amber-800' : 'text-emerald-700'
                  }`}
                >
                  {formatBDT(activeSupplier.totalDue)}
                </p>
              </div>
            </div>

            {/* Date Filter */}
            <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 pb-2">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>Filter by Date:</span>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">From</label>
                <input
                  type="date"
                  value={detailFromDate}
                  onChange={(e) => setDetailFromDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">To</label>
                <input
                  type="date"
                  value={detailToDate}
                  onChange={(e) => setDetailToDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              {(detailFromDate || detailToDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailFromDate('');
                    setDetailToDate('');
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Clear Filter
                </button>
              )}
            </div>
          </div>

          {/* Supplier Detail Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Purchases */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">
                  Purchases ({detailPurchases.length})
                </h3>
              </div>
              {detailPurchases.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No purchases found for this period.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Products</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                        <th className="py-2.5 px-4 text-right">Paid / Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {detailPurchases.map((pur) => {
                        const items =
                          pur.items && pur.items.length > 0
                            ? pur.items
                            : [
                                {
                                  productId: pur.productId,
                                  productName: pur.productName,
                                  quantity: pur.quantity,
                                  unitCost: pur.unitCost,
                                  lineTotal: pur.totalCost,
                                },
                              ];
                        const paid =
                          pur.paidAmount !== undefined ? pur.paidAmount : pur.totalCost;
                        const due = pur.dueAmount ?? Math.max(0, pur.totalCost - paid);
                        return (
                          <tr key={pur.id} className="hover:bg-slate-50 align-top">
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                              <p className="font-medium text-slate-800">
                                {formatDateShort(pur.date)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {pur.paymentMethod || 'Cash'}
                              </p>
                            </td>
                            <td className="py-3 px-4 space-y-1">
                              {items.map((it, idx) => (
                                <div key={`${pur.id}_${idx}`}>
                                  <span className="font-medium text-slate-900">
                                    {it.productName}
                                  </span>
                                  <span className="font-mono-num text-slate-500 ml-1">
                                    ({it.quantity} × {formatBDT(it.unitCost)})
                                  </span>
                                </div>
                              ))}
                              {pur.notes && (
                                <p className="text-[11px] text-slate-400">{pur.notes}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                              {formatBDT(pur.totalCost)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                              <p className="text-emerald-700 font-semibold">
                                Paid: {formatBDT(paid)}
                              </p>
                              {due > 0 && (
                                <p className="text-amber-700 font-bold">Due: {formatBDT(due)}</p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Due Payments History */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">
                  Due Payments ({detailPayments.length})
                </h3>
              </div>
              {detailPayments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No due payments recorded in this period.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {detailPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="p-3.5 sm:px-5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            {formatDateShort(pay.date)}
                          </span>
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-50 text-blue-700">
                            {pay.paymentMethod}
                          </span>
                        </div>
                        {pay.note && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{pay.note}</p>
                        )}
                      </div>
                      <span className="text-sm font-bold font-mono-num text-emerald-700">
                        {formatBDT(pay.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENT HISTORY */}
      {sectionTab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">
              Supplier Due Payment History ({filteredAllPayments.length})
            </h3>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <select
                value={paymentFilterSupplierId}
                onChange={(e) => setPaymentFilterSupplierId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder="Search supplier or note..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {filteredAllPayments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No supplier due payments recorded yet. Use &ldquo;Pay Due&rdquo; on any supplier with a due balance.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Supplier</th>
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-4">Note</th>
                    <th className="py-2.5 px-4 text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAllPayments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateShort(pay.date)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openSupplierDetail(pay.supplierId, pay.supplierName)}
                          className="font-semibold text-slate-900 hover:text-blue-600 cursor-pointer"
                        >
                          {pay.supplierName}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-blue-50 text-blue-700">
                          <CreditCard className="w-3 h-3" />
                          {pay.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">{pay.note || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                        {formatBDT(pay.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT SUPPLIER */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
              </h3>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supplier Name *
                </label>
                <input
                  type="text"
                  required
                  value={supFormName}
                  onChange={(e) => setSupFormName(e.target.value)}
                  placeholder="e.g., Global Brand Pvt. Ltd."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={supFormPhone}
                  onChange={(e) => setSupFormPhone(e.target.value)}
                  placeholder="e.g., 01711-000000"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={supFormAddress}
                  onChange={(e) => setSupFormAddress(e.target.value)}
                  placeholder="Market / Shop / City..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={supFormNotes}
                  onChange={(e) => setSupFormNotes(e.target.value)}
                  placeholder="Brands supplied, credit terms, contact person..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {editingSupplier ? 'Save Changes' : 'Add Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PAY SUPPLIER DUE */}
      {payModalSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Record Supplier Due Payment</h3>
              <button
                type="button"
                onClick={() => setPayModalSupplier(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePayDueSubmit} className="p-5 space-y-3.5">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">{payModalSupplier.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono-num">
                    {payModalSupplier.phone}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-amber-800">Current Due</p>
                  <p className="text-sm font-bold font-mono-num text-amber-800">
                    {formatBDT(payModalSupplier.totalDue)}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Payment Amount (৳) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payModalSupplier.totalDue))}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Full Due ({formatBDT(payModalSupplier.totalDue)})
                  </button>
                </div>
                <input
                  type="number"
                  min="1"
                  max={payModalSupplier.totalDue}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as Exclude<PaymentType, 'Due'>)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Receipt ref, challan, or remark..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalSupplier(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
