import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CreditCard,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import {
  CustomerOrder,
  PaymentType,
  Product,
  ProductCategory,
  Sale,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { createDefaultPaymentConfig } from '../data/seedData';
import {
  formatBDT,
  formatDateTime,
  isValidBDPhone,
  normalizeBDPhone,
  toBDWhatsAppNumber,
} from '../utils/format';
import { OptimizedImage } from './OptimizedImage';
import { HardwareIllustration } from './HardwareIllustration';
import { buildOrderWhatsAppUrl } from '../utils/whatsapp';

interface CheckoutViewProps {
  onBackToStorefront: (category?: 'All' | ProductCategory) => void;
  onGoToCart: () => void;
  onOpenCustomerAccount: () => void;
  onOrderPlacedInvoice: (sale: Sale, options?: { autoDownload?: boolean }) => void;
}

type DeliveryZoneOption = 'inside-dhaka' | 'outside-dhaka' | 'pickup';
type PaymentMethodChoice = 'cod' | 'bKash' | 'Nagad' | 'Rocket' | 'card';

interface DistrictOption {
  id: string;
  nameEn: string;
  nameBn: string;
  isInsideDhaka: boolean;
}

const BANGLADESH_DISTRICTS: DistrictOption[] = [
  { id: 'dhaka-city', nameEn: 'Dhaka (City)', nameBn: 'ঢাকা (সিটি)', isInsideDhaka: true },
  { id: 'dhaka-outside', nameEn: 'Dhaka (Outside City)', nameBn: 'ঢাকা (সিটির বাইরে)', isInsideDhaka: false },
  { id: 'bagerhat', nameEn: 'Bagerhat', nameBn: 'বাগেরহাট', isInsideDhaka: false },
  { id: 'bandarban', nameEn: 'Bandarban', nameBn: 'বান্দরবান', isInsideDhaka: false },
  { id: 'barguna', nameEn: 'Barguna', nameBn: 'বরগুনা', isInsideDhaka: false },
  { id: 'barishal', nameEn: 'Barishal', nameBn: 'বরিশাল', isInsideDhaka: false },
  { id: 'bhola', nameEn: 'Bhola', nameBn: 'ভোলা', isInsideDhaka: false },
  { id: 'bogura', nameEn: 'Bogura', nameBn: 'বগুড়া', isInsideDhaka: false },
  { id: 'brahmanbaria', nameEn: 'Brahmanbaria', nameBn: 'ব্রাহ্মণবাড়িয়া', isInsideDhaka: false },
  { id: 'chandpur', nameEn: 'Chandpur', nameBn: 'চাঁদপুর', isInsideDhaka: false },
  { id: 'chapainawabganj', nameEn: 'Chapainawabganj', nameBn: 'চাঁপাইনবাবগঞ্জ', isInsideDhaka: false },
  { id: 'chattogram', nameEn: 'Chattogram', nameBn: 'চট্টগ্রাম', isInsideDhaka: false },
  { id: 'chuadanga', nameEn: 'Chuadanga', nameBn: 'চুয়াডাঙ্গা', isInsideDhaka: false },
  { id: 'coxs-bazar', nameEn: "Cox's Bazar", nameBn: 'কক্সবাজার', isInsideDhaka: false },
  { id: 'cumilla', nameEn: 'Cumilla', nameBn: 'কুমিল্লা', isInsideDhaka: false },
  { id: 'dinajpur', nameEn: 'Dinajpur', nameBn: 'দিনাজপুর', isInsideDhaka: false },
  { id: 'faridpur', nameEn: 'Faridpur', nameBn: 'ফরিদপুর', isInsideDhaka: false },
  { id: 'feni', nameEn: 'Feni', nameBn: 'ফেনী', isInsideDhaka: false },
  { id: 'gaibandha', nameEn: 'Gaibandha', nameBn: 'গাইবান্ধা', isInsideDhaka: false },
  { id: 'gazipur', nameEn: 'Gazipur', nameBn: 'গাজীপুর', isInsideDhaka: false },
  { id: 'gopalganj', nameEn: 'Gopalganj', nameBn: 'গোপালগঞ্জ', isInsideDhaka: false },
  { id: 'habiganj', nameEn: 'Habiganj', nameBn: 'হবিগঞ্জ', isInsideDhaka: false },
  { id: 'jamalpur', nameEn: 'Jamalpur', nameBn: 'জামালপুর', isInsideDhaka: false },
  { id: 'jashore', nameEn: 'Jashore', nameBn: 'যশোর', isInsideDhaka: false },
  { id: 'jhalokathi', nameEn: 'Jhalokathi', nameBn: 'ঝালকাঠি', isInsideDhaka: false },
  { id: 'jhenaidah', nameEn: 'Jhenaidah', nameBn: 'ঝিনাইদহ', isInsideDhaka: false },
  { id: 'joypurhat', nameEn: 'Joypurhat', nameBn: 'জয়পুরহাট', isInsideDhaka: false },
  { id: 'khagrachhari', nameEn: 'Khagrachhari', nameBn: 'খাগড়াছড়ি', isInsideDhaka: false },
  { id: 'khulna', nameEn: 'Khulna', nameBn: 'খুলনা', isInsideDhaka: false },
  { id: 'kishoreganj', nameEn: 'Kishoreganj', nameBn: 'কিশোরগঞ্জ', isInsideDhaka: false },
  { id: 'kurigram', nameEn: 'Kurigram', nameBn: 'কুড়িগ্রাম', isInsideDhaka: false },
  { id: 'kushtia', nameEn: 'Kushtia', nameBn: 'কুষ্টিয়া', isInsideDhaka: false },
  { id: 'lakshmipur', nameEn: 'Lakshmipur', nameBn: 'লক্ষ্মীপুর', isInsideDhaka: false },
  { id: 'lalmonirhat', nameEn: 'Lalmonirhat', nameBn: 'লালমনিরহাট', isInsideDhaka: false },
  { id: 'madaripur', nameEn: 'Madaripur', nameBn: 'মাদারীপুর', isInsideDhaka: false },
  { id: 'magura', nameEn: 'Magura', nameBn: 'মাগুরা', isInsideDhaka: false },
  { id: 'manikganj', nameEn: 'Manikganj', nameBn: 'মানিকগঞ্জ', isInsideDhaka: false },
  { id: 'meherpur', nameEn: 'Meherpur', nameBn: 'মেহেরপুর', isInsideDhaka: false },
  { id: 'moulvibazar', nameEn: 'Moulvibazar', nameBn: 'মৌলভীবাজার', isInsideDhaka: false },
  { id: 'munshiganj', nameEn: 'Munshiganj', nameBn: 'মুন্সীগঞ্জ', isInsideDhaka: false },
  { id: 'mymensingh', nameEn: 'Mymensingh', nameBn: 'ময়মনসিংহ', isInsideDhaka: false },
  { id: 'naogaon', nameEn: 'Naogaon', nameBn: 'নওগাঁ', isInsideDhaka: false },
  { id: 'narail', nameEn: 'Narail', nameBn: 'নড়াইল', isInsideDhaka: false },
  { id: 'narayanganj', nameEn: 'Narayanganj', nameBn: 'নারায়ণগঞ্জ', isInsideDhaka: false },
  { id: 'narsingdi', nameEn: 'Narsingdi', nameBn: 'নরসিংদী', isInsideDhaka: false },
  { id: 'natore', nameEn: 'Natore', nameBn: 'নাটোর', isInsideDhaka: false },
  { id: 'netrokona', nameEn: 'Netrokona', nameBn: 'নেত্রকোনা', isInsideDhaka: false },
  { id: 'nilphamari', nameEn: 'Nilphamari', nameBn: 'নীলফামারী', isInsideDhaka: false },
  { id: 'noakhali', nameEn: 'Noakhali', nameBn: 'নোয়াখালী', isInsideDhaka: false },
  { id: 'pabna', nameEn: 'Pabna', nameBn: 'পাবনা', isInsideDhaka: false },
  { id: 'panchagarh', nameEn: 'Panchagarh', nameBn: 'পঞ্চগড়', isInsideDhaka: false },
  { id: 'patuakhali', nameEn: 'Patuakhali', nameBn: 'পটুয়াখালী', isInsideDhaka: false },
  { id: 'pirojpur', nameEn: 'Pirojpur', nameBn: 'পিরোজপুর', isInsideDhaka: false },
  { id: 'rajbari', nameEn: 'Rajbari', nameBn: 'রাজবাড়ী', isInsideDhaka: false },
  { id: 'rajshahi', nameEn: 'Rajshahi', nameBn: 'রাজশাহী', isInsideDhaka: false },
  { id: 'rangamati', nameEn: 'Rangamati', nameBn: 'রাঙ্গামাটি', isInsideDhaka: false },
  { id: 'rangpur', nameEn: 'Rangpur', nameBn: 'রংপুর', isInsideDhaka: false },
  { id: 'satkhira', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা', isInsideDhaka: false },
  { id: 'shariatpur', nameEn: 'Shariatpur', nameBn: 'শরীয়তপুর', isInsideDhaka: false },
  { id: 'sherpur', nameEn: 'Sherpur', nameBn: 'শেরপুর', isInsideDhaka: false },
  { id: 'sirajganj', nameEn: 'Sirajganj', nameBn: 'সিরাজগঞ্জ', isInsideDhaka: false },
  { id: 'sunamganj', nameEn: 'Sunamganj', nameBn: 'সুনামগঞ্জ', isInsideDhaka: false },
  { id: 'sylhet', nameEn: 'Sylhet', nameBn: 'সিলেট', isInsideDhaka: false },
  { id: 'tangail', nameEn: 'Tangail', nameBn: 'টাঙ্গাইল', isInsideDhaka: false },
  { id: 'thakurgaon', nameEn: 'Thakurgaon', nameBn: 'ঠাকুরগাঁও', isInsideDhaka: false },
];

const ACTIVE_COUPON_SESSION_KEY = 'best_laptop_bd_active_coupon';
const CHECKOUT_DRAFT_STORAGE_KEY = 'blbd_checkout_draft_v1';
const LAST_PLACED_ORDER_KEY = 'blbd_last_placed_order_v1';

interface CheckoutDraft {
  fullName: string;
  phone: string;
  address: string;
  districtId: string;
  deliveryOption: DeliveryZoneOption;
  selectedPayMethod: PaymentMethodChoice;
  advanceWallet: 'bKash' | 'Nagad' | 'Rocket' | 'Card';
  transactionId: string;
  senderPhone: string;
}

interface PlacedOrderReceipt {
  order: CustomerOrder;
  invoiceSale: Sale;
  deliveryLabel: string;
  estimatedDelivery: string;
  smsTriggered: boolean;
}

function loadCheckoutDraft(): Partial<CheckoutDraft> {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<CheckoutDraft>) : {};
  } catch {
    return {};
  }
}

function saveCheckoutDraft(draft: CheckoutDraft): void {
  try {
    localStorage.setItem(CHECKOUT_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

function clearCheckoutDraft(): void {
  try {
    localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function getImmediatePhoneError(rawPhone: string, forceRequired = false): string {
  const cleaned = normalizeBDPhone(rawPhone);
  if (!cleaned) {
    return forceRequired ? 'অনুগ্রহ করে আপনার ১১ ডিজিটের মোবাইল নম্বর লিখুন।' : '';
  }
  if (/[^\d+]/.test(rawPhone.trim().replace(/[\s()-]+/g, ''))) {
    return 'মোবাইল নম্বরে শুধুমাত্র ইংরেজি সংখ্যা (0-9) ব্যবহার করুন।';
  }
  if (cleaned.length >= 1 && cleaned[0] !== '0') {
    return 'বাংলাদেশি মোবাইল নম্বর 01 দিয়ে শুরু হতে হবে (যেমন: 017XXXXXXXX)।';
  }
  if (cleaned.length >= 2 && cleaned[1] !== '1') {
    return 'নম্বরটি অবশ্যই 01 দিয়ে শুরু হতে হবে (যেমন: 017XXXXXXXX)।';
  }
  if (cleaned.length >= 3 && !/^01[3-9]/.test(cleaned)) {
    return '01 এর পর 3 থেকে 9 এর মধ্যে সংখ্যা হতে হবে (যেমন: 017, 018, 019, 016, 015, 013, 014)।';
  }
  if (cleaned.length > 11) {
    return 'মোবাইল নম্বর ১১ ডিজিটের বেশি হতে পারবে না (সঠিক ফরম্যাট: 01XXXXXXXXX)।';
  }
  if (cleaned.length === 11 && !isValidBDPhone(cleaned)) {
    return 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।';
  }
  if (forceRequired && cleaned.length < 11) {
    return `মোবাইল নম্বরটি ১১ ডিজিটের হতে হবে (এখন ${cleaned.length} ডিজিট)।`;
  }
  return '';
}

function CheckoutItemThumb({
  product,
  altName,
}: {
  product?: Product;
  altName: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = (product?.imageUrl || '').trim();

  if (!src || imgFailed) {
    return (
      <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 p-1.5 shrink-0 overflow-hidden flex items-center justify-center">
        <HardwareIllustration
          category={product?.category ?? 'Laptops'}
          brand={product?.brand}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white p-1 shrink-0 overflow-hidden">
      <OptimizedImage
        src={src}
        alt={altName}
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover rounded-lg"
      />
    </div>
  );
}

export function CheckoutView({
  onBackToStorefront,
  onGoToCart,
  onOpenCustomerAccount,
  onOrderPlacedInvoice,
}: CheckoutViewProps) {
  const {
    state,
    cart,
    updateCartQty,
    removeFromCart,
    placeCustomerOrder,
    clearCart,
    validateCouponCode,
    notify,
    customerProfile,
  } = useStore();
  const { products, settings, customerOrders = [] } = state;

  const insideDhakaCharge =
    settings.insideDhakaDeliveryCharge ?? settings.defaultDeliveryCharge ?? 100;
  const outsideDhakaCharge = settings.outsideDhakaDeliveryCharge ?? 150;

  const initialDraft = useMemo(() => loadCheckoutDraft(), []);

  const [fullName, setFullName] = useState(() => initialDraft.fullName || '');
  const [phone, setPhone] = useState(() => initialDraft.phone || '');
  const [address, setAddress] = useState(() => initialDraft.address || '');
  const [districtId, setDistrictId] = useState<string>(() => {
    const saved = initialDraft.districtId;
    if (saved && BANGLADESH_DISTRICTS.some((d) => d.id === saved)) return saved;
    return 'dhaka-city';
  });
  const [deliveryOption, setDeliveryOption] = useState<DeliveryZoneOption>(() => {
    if (
      initialDraft.deliveryOption === 'inside-dhaka' ||
      initialDraft.deliveryOption === 'outside-dhaka' ||
      initialDraft.deliveryOption === 'pickup'
    ) {
      return initialDraft.deliveryOption;
    }
    return 'inside-dhaka';
  });

  const [selectedPayMethod, setSelectedPayMethod] = useState<PaymentMethodChoice>(() => {
    if (
      initialDraft.selectedPayMethod === 'cod' ||
      initialDraft.selectedPayMethod === 'bKash' ||
      initialDraft.selectedPayMethod === 'Nagad' ||
      initialDraft.selectedPayMethod === 'Rocket' ||
      initialDraft.selectedPayMethod === 'card'
    ) {
      return initialDraft.selectedPayMethod;
    }
    return 'cod';
  });
  const [advanceWallet, setAdvanceWallet] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Card'>(() =>
    initialDraft.advanceWallet === 'Nagad' ||
    initialDraft.advanceWallet === 'Rocket' ||
    initialDraft.advanceWallet === 'Card'
      ? initialDraft.advanceWallet
      : 'bKash'
  );
  const [transactionId, setTransactionId] = useState(() => initialDraft.transactionId || '');
  const [senderPhone, setSenderPhone] = useState(() => initialDraft.senderPhone || '');

  // District searchable dropdown state
  const [districtOpen, setDistrictOpen] = useState(false);
  const [districtQuery, setDistrictQuery] = useState('');
  const districtDropdownRef = useRef<HTMLDivElement | null>(null);
  const districtSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Validation & interaction state
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
    address?: string;
    district?: string;
    transactionId?: string;
  }>({});
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);

  // Coupon state (collapsed by default)
  const [couponOpen, setCouponOpen] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [appliedCode, setAppliedCode] = useState<{
    code: string;
    discount: number;
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem(ACTIVE_COUPON_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.code && typeof parsed.discount === 'number') return parsed;
    } catch {
      // ignore
    }
    return null;
  });
  const [promoError, setPromoError] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);

  // Double-submission lock & receipt view
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingLockRef = useRef(false);
  const [placedReceipt, setPlacedReceipt] = useState<PlacedOrderReceipt | null>(() => {
    try {
      const raw = sessionStorage.getItem(LAST_PLACED_ORDER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PlacedOrderReceipt;
      if (parsed?.order?.orderNumber) return parsed;
    } catch {
      // ignore
    }
    return null;
  });
  const [showInlineTracker, setShowInlineTracker] = useState(false);
  const [copiedOrderNum, setCopiedOrderNum] = useState(false);

  // Field refs for smooth scroll-to-error on mobile
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const addressRef = useRef<HTMLTextAreaElement | null>(null);
  const trxRef = useRef<HTMLInputElement | null>(null);

  // If cart has new items added while an old thank-you receipt was stored, clear old receipt
  useEffect(() => {
    if (cart.length > 0 && placedReceipt) {
      setPlacedReceipt(null);
      try {
        sessionStorage.removeItem(LAST_PLACED_ORDER_KEY);
      } catch {
        // ignore
      }
    }
  }, [cart.length, placedReceipt]);

  // Prefill from logged-in customerProfile without overwriting existing draft values
  useEffect(() => {
    if (!customerProfile) return;
    setFullName((prev) => prev || customerProfile.name?.trim() || '');
    setPhone((prev) => prev || customerProfile.phone?.trim() || '');
    setAddress((prev) => prev || customerProfile.address?.trim() || '');
  }, [customerProfile]);

  // Persist entered checkout info across reloads
  useEffect(() => {
    saveCheckoutDraft({
      fullName,
      phone,
      address,
      districtId,
      deliveryOption,
      selectedPayMethod,
      advanceWallet,
      transactionId,
      senderPhone,
    });
  }, [
    fullName,
    phone,
    address,
    districtId,
    deliveryOption,
    selectedPayMethod,
    advanceWallet,
    transactionId,
    senderPhone,
  ]);

  // Close searchable district dropdown on outside click / Escape
  useEffect(() => {
    if (!districtOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (
        districtDropdownRef.current &&
        !districtDropdownRef.current.contains(e.target as Node)
      ) {
        setDistrictOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDistrictOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside, { passive: true });
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [districtOpen]);

  useEffect(() => {
    if (districtOpen) {
      window.setTimeout(() => {
        districtSearchInputRef.current?.focus();
      }, 20);
    } else {
      setDistrictQuery('');
    }
  }, [districtOpen]);

  const selectedDistrict = useMemo(
    () =>
      BANGLADESH_DISTRICTS.find((d) => d.id === districtId) ?? BANGLADESH_DISTRICTS[0],
    [districtId]
  );

  const filteredDistricts = useMemo(() => {
    const q = districtQuery.trim().toLowerCase();
    if (!q) return BANGLADESH_DISTRICTS;
    return BANGLADESH_DISTRICTS.filter(
      (d) =>
        d.nameEn.toLowerCase().includes(q) ||
        d.nameBn.toLowerCase().includes(q) ||
        d.id.includes(q)
    );
  }, [districtQuery]);

  const handleSelectDistrict = (dist: DistrictOption) => {
    setDistrictId(dist.id);
    setDistrictOpen(false);
    setFieldErrors((prev) => ({ ...prev, district: undefined }));
    // Selecting a district preselects the matching delivery zone & updates total instantly
    setDeliveryOption(dist.isInsideDhaka ? 'inside-dhaka' : 'outside-dhaka');
  };

  const cartItems = useMemo(() => {
    return cart.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return { item, product };
    });
  }, [cart, products]);

  const subTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [cart]
  );

  const deliveryFee = useMemo(() => {
    if (cart.length === 0) return 0;
    if (deliveryOption === 'pickup') return 0;
    if (deliveryOption === 'inside-dhaka') return insideDhakaCharge;
    return outsideDhakaCharge;
  }, [cart.length, deliveryOption, insideDhakaCharge, outsideDhakaCharge]);

  const deliveryLabel =
    deliveryOption === 'pickup'
      ? 'Store Pickup (শপ থেকে সংগ্রহ)'
      : deliveryOption === 'inside-dhaka'
      ? 'Inside Dhaka (ঢাকার ভেতরে)'
      : 'Outside Dhaka (ঢাকার বাইরে)';

  const estimatedDeliveryTime =
    deliveryOption === 'pickup'
      ? 'আজই শোরুম থেকে সংগ্রহযোগ্য (Ready today at showroom)'
      : deliveryOption === 'inside-dhaka'
      ? '২৪ ঘণ্টার মধ্যে ডেলিভারি (Within 24 hours)'
      : '২–৩ কার্যদিবসের মধ্যে ডেলিভারি (2–3 business days)';

  const discountAmount = useMemo(() => {
    if (!appliedCode || subTotal <= 0) return 0;
    return Math.min(subTotal, appliedCode.discount);
  }, [appliedCode, subTotal]);

  const grandTotal = Math.max(0, subTotal - discountAmount + deliveryFee);

  const paymentConfig = useMemo(
    () => settings.paymentConfig ?? createDefaultPaymentConfig(settings),
    [settings]
  );

  const enabledCheckoutMethods = useMemo(() => {
    const list: PaymentMethodChoice[] = [];
    if (paymentConfig.methods.cod) list.push('cod');
    if (paymentConfig.methods.bKash) list.push('bKash');
    if (paymentConfig.methods.nagad) list.push('Nagad');
    if (paymentConfig.methods.rocket) list.push('Rocket');
    if (paymentConfig.methods.card) list.push('card');
    if (list.length === 0) list.push('cod');
    return list;
  }, [paymentConfig]);

  const effectivePayMethod = enabledCheckoutMethods.includes(selectedPayMethod)
    ? selectedPayMethod
    : enabledCheckoutMethods[0];

  const enabledAdvanceWallets = useMemo(() => {
    const list: ('bKash' | 'Nagad' | 'Rocket' | 'Card')[] = [];
    if (paymentConfig.methods.bKash) list.push('bKash');
    if (paymentConfig.methods.nagad) list.push('Nagad');
    if (paymentConfig.methods.rocket) list.push('Rocket');
    if (paymentConfig.methods.card) list.push('Card');
    if (list.length === 0) {
      if (paymentConfig.accounts.bKash.accountNumber) list.push('bKash');
      if (paymentConfig.accounts.Nagad.accountNumber) list.push('Nagad');
      if (paymentConfig.accounts.Rocket.accountNumber) list.push('Rocket');
    }
    return list.length > 0 ? list : (['bKash'] as ('bKash' | 'Nagad' | 'Rocket' | 'Card')[]);
  }, [paymentConfig]);

  const effectiveAdvanceWallet = enabledAdvanceWallets.includes(advanceWallet)
    ? advanceWallet
    : enabledAdvanceWallets[0];

  const codAdvanceAmount = useMemo(() => {
    if (effectivePayMethod !== 'cod') return 0;
    const rawVal = Math.max(0, Number(paymentConfig.advancePayment.value) || 0);
    if (paymentConfig.advancePayment.enabled && rawVal > 0) {
      if (paymentConfig.advancePayment.type === 'percent') {
        return Math.min(grandTotal, Math.round((grandTotal * Math.min(100, rawVal)) / 100));
      }
      return Math.min(grandTotal, Math.round(rawVal));
    }
    return Math.min(grandTotal, 1020);
  }, [effectivePayMethod, paymentConfig.advancePayment, grandTotal]);

  const codRemainingDue =
    effectivePayMethod === 'cod' ? Math.max(0, grandTotal - codAdvanceAmount) : 0;

  const immediatePhoneError = useMemo(
    () => getImmediatePhoneError(phone, phoneTouched),
    [phone, phoneTouched]
  );
  const phoneNormalized = normalizeBDPhone(phone);
  const isPhoneValid = isValidBDPhone(phoneNormalized);

  const handleCopyNumber = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedAccountKey(key);
      notify(`নম্বর কপি করা হয়েছে: ${value}`, 'success');
      window.setTimeout(() => {
        setCopiedAccountKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      notify('কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।', 'error');
    }
  };

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promoCode.trim().toUpperCase();
    setPromoError('');

    if (!trimmed) {
      setPromoError('অনুগ্রহ করে কুপন কোড লিখুন।');
      return;
    }

    if (cart.length === 0) {
      setPromoError('আপনার কার্ট খালি।');
      return;
    }

    setApplyingPromo(true);
    try {
      const res = await validateCouponCode(trimmed, subTotal);
      if (res.ok) {
        const applied = { code: res.coupon.code, discount: res.discount };
        setAppliedCode(applied);
        try {
          sessionStorage.setItem(ACTIVE_COUPON_SESSION_KEY, JSON.stringify(applied));
        } catch {
          // ignore
        }
        notify(`কুপন "${res.coupon.code}" যুক্ত হয়েছে (${formatBDT(res.discount)} ছাড়)!`, 'success');
      } else {
        setAppliedCode(null);
        try {
          sessionStorage.removeItem(ACTIVE_COUPON_SESSION_KEY);
        } catch {
          // ignore
        }
        setPromoError(res.error || 'দুঃখিত, এই কুপন কোডটি সঠিক নয়।');
      }
    } finally {
      setApplyingPromo(false);
    }
  };

  // Prefilled "Order via WhatsApp" URL containing product name, price, quantity & customer details
  const whatsappOrderUrl = useMemo(() => {
    const waNumber = toBDWhatsAppNumber(settings.whatsappNumber || settings.phone || '01700000000');
    const itemLines = cartItems
      .map(({ item, product }, idx) => {
        const name = item.comboTitle || product?.name || 'Product';
        return `${idx + 1}. ${name} × ${item.quantity} = ${formatBDT(item.unitPrice * item.quantity)}`;
      })
      .join('\n');

    const lines = [
      `আসসালামু আলাইকুম ${settings.shopName || 'Best Laptop BD'}, আমি নিচের পণ্যটি অর্ডার করতে চাই:`,
      '',
      itemLines,
      '',
      `পণ্যের দাম: ${formatBDT(subTotal)}`,
      `ডেলিভারি (${deliveryLabel}): ${deliveryFee === 0 ? 'ফ্রি (৳0)' : formatBDT(deliveryFee)}`,
      ...(discountAmount > 0 ? [`ডিসকাউন্ট: -${formatBDT(discountAmount)}`] : []),
      `সর্বমোট: ${formatBDT(grandTotal)}`,
      ...(fullName.trim() ? [`নাম: ${fullName.trim()}`] : []),
      ...(phoneNormalized ? [`মোবাইল: ${phoneNormalized}`] : []),
      ...(address.trim()
        ? [`ঠিকানা: ${address.trim()}, ${selectedDistrict.nameEn}`]
        : [`জেলা: ${selectedDistrict.nameEn}`]),
    ];

    return `https://api.whatsapp.com/send?phone=${waNumber}&text=${encodeURIComponent(
      lines.join('\n')
    )}`;
  }, [
    settings.whatsappNumber,
    settings.phone,
    settings.shopName,
    cartItems,
    subTotal,
    deliveryLabel,
    deliveryFee,
    discountAmount,
    grandTotal,
    fullName,
    phoneNormalized,
    address,
    selectedDistrict.nameEn,
  ]);

  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current || isSubmitting) return;

    if (cart.length === 0) {
      notify('আপনার কার্টে কোনো পণ্য নেই।', 'error');
      return;
    }

    const errors: typeof fieldErrors = {};
    let firstInvalidRef: React.RefObject<
      HTMLInputElement | HTMLTextAreaElement | null
    > | null = null;

    if (!fullName.trim()) {
      errors.fullName = 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।';
      firstInvalidRef = firstInvalidRef ?? nameRef;
    }

    const phoneErr = getImmediatePhoneError(phone, true);
    if (phoneErr) {
      setPhoneTouched(true);
      errors.phone = phoneErr;
      firstInvalidRef = firstInvalidRef ?? phoneRef;
    }

    if (!address.trim()) {
      errors.address = 'অনুগ্রহ করে আপনার সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন।';
      firstInvalidRef = firstInvalidRef ?? addressRef;
    }

    if (!selectedDistrict) {
      errors.district = 'অনুগ্রহ করে আপনার জেলা নির্বাচন করুন।';
    }

    const isWalletMethod =
      effectivePayMethod === 'bKash' ||
      effectivePayMethod === 'Nagad' ||
      effectivePayMethod === 'Rocket';
    const isCardMethod = effectivePayMethod === 'card';
    const hasCodAdvance = effectivePayMethod === 'cod' && codAdvanceAmount > 0;

    if ((isWalletMethod || isCardMethod || hasCodAdvance) && !transactionId.trim()) {
      errors.transactionId = `${
        isCardMethod
          ? 'Card / Online'
          : isWalletMethod
          ? effectivePayMethod
          : effectiveAdvanceWallet
      } পেমেন্টের Transaction / Reference ID (TrxID) লিখুন।`;
      firstInvalidRef = firstInvalidRef ?? trxRef;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstMsg = Object.values(errors)[0];
      if (firstMsg) notify(firstMsg, 'error');
      firstInvalidRef?.current?.focus();
      firstInvalidRef?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // Lock against double submission
    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
      const cleanName = fullName.trim();
      const cleanPhone = normalizeBDPhone(phone);
      const fullAddressText = [address.trim(), selectedDistrict.nameEn].filter(Boolean).join(', ');

      const mappedPaymentMethod: PaymentType =
        effectivePayMethod === 'cod'
          ? 'Cash'
          : effectivePayMethod === 'card'
          ? 'Card'
          : effectivePayMethod;

      const cleanTrxId =
        isWalletMethod || isCardMethod || hasCodAdvance ? transactionId.trim() || undefined : undefined;
      const cleanSenderPhone =
        isWalletMethod || isCardMethod || hasCodAdvance
          ? normalizeBDPhone(senderPhone.trim()) || undefined
          : undefined;

      const noteParts = [
        `Delivery: ${deliveryLabel} (${deliveryFee === 0 ? 'Free' : formatBDT(deliveryFee)})`,
        `Estimated: ${estimatedDeliveryTime}`,
        `Payment Method: ${
          effectivePayMethod === 'cod'
            ? hasCodAdvance
              ? `Cash on Delivery (Advance ${formatBDT(codAdvanceAmount)} via ${effectiveAdvanceWallet}, Remaining Due ${formatBDT(codRemainingDue)})`
              : 'Cash on Delivery'
            : effectivePayMethod === 'card'
            ? 'Card Payment'
            : `Online Payment (${effectivePayMethod})`
        }`,
        cleanTrxId ? `TrxID: ${cleanTrxId}` : '',
        cleanSenderPhone ? `Sender: ${cleanSenderPhone}` : '',
        appliedCode ? `Promo: ${appliedCode.code} (-${formatBDT(discountAmount)})` : '',
      ].filter(Boolean);

      const createdOrder = placeCustomerOrder({
        customerUid: customerProfile?.uid,
        customerAccountId: customerProfile?.uid,
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerEmail: customerProfile?.email || undefined,
        address: fullAddressText,
        paymentMethod: mappedPaymentMethod,
        transactionId: cleanTrxId,
        senderPhone: cleanSenderPhone,
        paymentAmount: hasCodAdvance ? codAdvanceAmount : grandTotal,
        ...(hasCodAdvance
          ? { advanceAmount: codAdvanceAmount, remainingDue: codRemainingDue }
          : {}),
        deliveryCharge: deliveryFee,
        couponCode: appliedCode?.code,
        discount: discountAmount > 0 ? discountAmount : undefined,
        notes: noteParts.join(' | '),
        items: cart,
      });

      // Trigger confirmation SMS only if SMS is enabled on shop settings
      const smsConfig = settings as unknown as {
        smsEnabled?: boolean;
        smsConfirmationEnabled?: boolean;
      };
      const smsEnabled = Boolean(smsConfig.smsEnabled || smsConfig.smsConfirmationEnabled);
      if (smsEnabled) {
        void fetch('/api/orders/sms-notify', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: createdOrder.id,
            orderNumber: createdOrder.orderNumber,
            customerName: cleanName,
            customerPhone: cleanPhone,
            total: createdOrder.total,
            estimatedDelivery: estimatedDeliveryTime,
          }),
        }).catch(() => undefined);
      }

      const whatsappProductSummary = createdOrder.items
        .map((it) => `${it.productName} × ${it.quantity}`)
        .join(', ');
      void fetch('/api/orders/whatsapp-notify', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          customerName: cleanName,
          customerPhone: cleanPhone,
          productSummary: whatsappProductSummary,
          total: createdOrder.total,
          status: 'Pending',
          trackingUrl:
            typeof window !== 'undefined'
              ? `${window.location.origin}/?track=${encodeURIComponent(createdOrder.orderNumber)}`
              : undefined,
        }),
      }).catch(() => undefined);

      const invoiceSale: Sale = {
        id: createdOrder.id,
        invoiceNumber: createdOrder.orderNumber,
        date: createdOrder.date,
        customerName: createdOrder.customerName,
        customerPhone: createdOrder.customerPhone,
        items: createdOrder.items.map((item) => {
          const prod = products.find((p) => p.id === item.productId);
          return {
            productId: item.productId,
            productName: item.productName,
            brand: item.brand,
            productCode: prod?.productCode,
            warrantyPeriod: prod?.warrantyPeriod || 'Standard Warranty',
            quantity: item.quantity,
            buyingPrice: item.buyingPrice,
            sellingPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          };
        }),
        subtotal: createdOrder.subtotal ?? subTotal,
        discount: discountAmount,
        deliveryCharge: createdOrder.deliveryCharge ?? deliveryFee,
        total: Math.max(0, (createdOrder.subtotal ?? subTotal) - discountAmount + deliveryFee),
        paidAmount: 0,
        dueAmount: Math.max(0, (createdOrder.subtotal ?? subTotal) - discountAmount + deliveryFee),
        profit: createdOrder.items.reduce(
          (sum, i) => sum + (i.unitPrice - i.buyingPrice) * i.quantity,
          0
        ),
        paymentType: mappedPaymentMethod,
        transactionId: cleanTrxId,
        senderPhone: cleanSenderPhone,
        notes: noteParts.join(' · '),
      };

      const receipt: PlacedOrderReceipt = {
        order: createdOrder,
        invoiceSale,
        deliveryLabel,
        estimatedDelivery: estimatedDeliveryTime,
        smsTriggered: smsEnabled,
      };

      setPlacedReceipt(receipt);
      try {
        sessionStorage.setItem(LAST_PLACED_ORDER_KEY, JSON.stringify(receipt));
        sessionStorage.removeItem(ACTIVE_COUPON_SESSION_KEY);
      } catch {
        // ignore
      }
      clearCheckoutDraft();
      clearCart(true);

      notify(
        `ধন্যবাদ ${cleanName}! অর্ডার #${createdOrder.orderNumber} (${formatBDT(
          createdOrder.total
        )}) সফলভাবে গ্রহণ করা হয়েছে।`,
        'success'
      );

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Live tracked order lookup (reflects real-time admin status updates if open in session)
  const liveTrackedOrder = useMemo(() => {
    if (!placedReceipt) return null;
    return (
      customerOrders.find((o) => o.id === placedReceipt.order.id) ?? placedReceipt.order
    );
  }, [customerOrders, placedReceipt]);

  // --- THANK-YOU PAGE AFTER SUCCESSFUL ORDER ---
  if (placedReceipt) {
    const orderObj = liveTrackedOrder ?? placedReceipt.order;
    const statusSteps = [
      { key: 'Pending', labelBn: 'অর্ডার গৃহীত', labelEn: 'Order Received' },
      { key: 'Processing', labelBn: 'প্যাকিং চলছে', labelEn: 'Processing' },
      { key: 'Out for Delivery', labelBn: 'ডেলিভারিতে আছে', labelEn: 'Out for Delivery' },
      { key: 'Delivered', labelBn: 'ডেলিভারি সম্পন্ন', labelEn: 'Delivered' },
    ];
    const currentStepIdx = Math.max(
      0,
      statusSteps.findIndex((s) => s.key === orderObj.status)
    );

    return (
      <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              ধন্যবাদ! আপনার অর্ডার কনফার্ম হয়েছে
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              Thank you, <span className="font-semibold text-slate-900">{orderObj.customerName}</span>! We have received your order.
            </p>
          </div>

          {/* Order Summary Key Metrics */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            <div>
              <p className="text-xs font-medium text-slate-500">অর্ডার নম্বর · Order No</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-base font-extrabold font-mono-num text-[#3749BB]">
                  #{orderObj.orderNumber}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(orderObj.orderNumber);
                      setCopiedOrderNum(true);
                      window.setTimeout(() => setCopiedOrderNum(false), 1800);
                    } catch {
                      // ignore
                    }
                  }}
                  aria-label="Copy order number"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#3749BB] cursor-pointer"
                >
                  {copiedOrderNum ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">সর্বমোট · Total</p>
              <p className="text-lg font-extrabold font-mono-num text-[#EF4A23] mt-1 tabular-nums">
                {formatBDT(orderObj.total)}
              </p>
              {orderObj.advanceAmount && orderObj.advanceAmount > 0 ? (
                <p className="text-xs text-slate-600 font-mono-num">
                  বাকি: {formatBDT(orderObj.remainingDue ?? 0)}
                </p>
              ) : null}
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">সম্ভাব্য ডেলিভারি · Delivery</p>
              <p className="text-sm font-bold text-slate-900 mt-1 leading-snug">
                {placedReceipt.estimatedDelivery}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {placedReceipt.smsTriggered
              ? `কনফার্মেশন SMS ${orderObj.customerPhone} নম্বরে পাঠানো হয়েছে।`
              : `আমাদের প্রতিনিধি শীঘ্রই ${orderObj.customerPhone} নম্বরে কল করে অর্ডারটি ভেরিফাই করবেন।`}
          </p>

          {/* Primary Actions: Order Tracking (WhatsApp, Red) + Continue Shopping (Green) + Invoice (Auto PDF) */}
          {(() => {
            const firstItemsSummary = orderObj.items
              .map((it) => `${it.productName} × ${it.quantity}`)
              .join(', ');
            const trackingUrl =
              typeof window !== 'undefined'
                ? `${window.location.origin}/?track=${encodeURIComponent(orderObj.orderNumber)}`
                : undefined;
            const customerWaTrackUrl = buildOrderWhatsAppUrl({
              customerPhone: orderObj.customerPhone,
              shopName: settings.shopName || 'Best Laptop BD',
              orderNumber: orderObj.orderNumber,
              customerName: orderObj.customerName,
              productSummary: firstItemsSummary || orderObj.orderNumber,
              totalText: formatBDT(orderObj.total),
              status: orderObj.status,
              courierName: orderObj.courierName,
              trackingUrl,
            });
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <a
                  href={customerWaTrackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Order Tracking</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setPlacedReceipt(null);
                    try {
                      sessionStorage.removeItem(LAST_PLACED_ORDER_KEY);
                    } catch {
                      // ignore
                    }
                    onBackToStorefront('All');
                  }}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>Continue Shopping</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOrderPlacedInvoice(placedReceipt.invoiceSale)}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-[#3749BB] hover:bg-[#2a3998] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <ReceiptText className="w-4 h-4 shrink-0" />
                  <span>Invoice</span>
                </button>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-sm">
            <button
              type="button"
              onClick={() => setShowInlineTracker((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-slate-600 hover:text-[#3749BB] font-semibold underline cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              <span>অর্ডার স্ট্যাটাস দেখুন</span>
            </button>

            {customerProfile && (
              <button
                type="button"
                onClick={onOpenCustomerAccount}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-slate-600 hover:text-[#3749BB] font-semibold underline cursor-pointer"
              >
                <UserRound className="w-4 h-4" />
                <span>My Account Orders</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Live Order Tracker Panel */}
        {showInlineTracker && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Order Tracking · #{orderObj.orderNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatDateTime(orderObj.date)} · {placedReceipt.deliveryLabel}
                </p>
              </div>
              <span className="text-xs font-bold text-[#3749BB]">
                {orderObj.status}
              </span>
            </div>

            {orderObj.status === 'Cancelled' ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 font-semibold">
                এই অর্ডারটি বাতিল করা হয়েছে (Cancelled)। সহায়তার জন্য {settings.phone} নম্বরে যোগাযোগ করুন।
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {statusSteps.map((step, idx) => {
                  const done = idx <= currentStepIdx;
                  return (
                    <div
                      key={step.key}
                      className={`p-3 rounded-xl border text-left ${
                        done
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {done ? <Check className="w-3 h-3" /> : idx + 1}
                        </span>
                        <span className="text-xs font-bold leading-tight">{step.labelBn}</span>
                      </div>
                      <p className="text-[11px] mt-1 opacity-80">{step.labelEn}</p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 text-sm text-slate-700 space-y-1">
              <p>
                <span className="font-semibold">ঠিকানা:</span> {orderObj.address || '—'}
              </p>
              <p>
                <span className="font-semibold">পণ্য:</span>{' '}
                {orderObj.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
              </p>
            </div>
          </section>
        )}
      </div>
    );
  }

  // --- EMPTY CART VIEW ---
  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-2 text-sm text-slate-600">
          <button
            type="button"
            onClick={() => onBackToStorefront('All')}
            className="inline-flex items-center gap-1.5 hover:text-[#3749BB] cursor-pointer min-h-[36px]"
            aria-label="Home"
          >
            <Home className="w-4 h-4" />
            <span>হোম</span>
          </button>
          <span className="text-slate-400">/</span>
          <button
            type="button"
            onClick={onGoToCart}
            className="hover:text-[#3749BB] cursor-pointer min-h-[36px]"
          >
            কার্ট
          </button>
          <span className="text-slate-400">/</span>
          <span className="font-semibold text-slate-900">চেকআউট</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">আপনার কার্ট খালি · Cart is empty</h1>
            <p className="text-base text-slate-500">
              অর্ডার করার আগে অনুগ্রহ করে শপ থেকে পছন্দের পণ্য কার্টে যোগ করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBackToStorefront('All')}
            className="min-h-[48px] inline-flex items-center justify-center px-6 py-3 bg-[#3749BB] hover:bg-[#2a3998] text-white text-base font-bold rounded-xl cursor-pointer transition-colors"
          >
            শপিং চালিয়ে যান · Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  // --- SINGLE-PAGE MOBILE-FIRST GUEST CHECKOUT ---
  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-28 lg:pb-8">
      {/* Slim Breadcrumb */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-sm text-slate-600">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onBackToStorefront('All')}
            className="inline-flex items-center gap-1 hover:text-[#3749BB] cursor-pointer min-h-[36px]"
            aria-label="Home"
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <span className="text-slate-300">/</span>
          <button
            type="button"
            onClick={onGoToCart}
            className="hover:text-[#3749BB] cursor-pointer min-h-[36px]"
          >
            Cart
          </button>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-slate-900 truncate">অর্ডার চেকআউট · Checkout</span>
        </div>

        {customerProfile ? (
          <span className="text-xs font-medium text-emerald-700 truncate max-w-[160px] sm:max-w-none">
            ✓ {customerProfile.name}
          </span>
        ) : (
          <button
            type="button"
            onClick={onOpenCustomerAccount}
            className="text-xs font-semibold text-[#3749BB] hover:underline whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
          >
            Login (Optional)
          </button>
        )}
      </div>

      {/* Main Layout: 1 column on mobile/tablet, clean 2-column on lg+ */}
      <form
        id="onepage-checkout-form"
        onSubmit={handleConfirmOrder}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left Column (Order Summary at top + Sections 1, 2, 3) */}
        <div className="lg:col-span-7 space-y-4">
          {/* TOP: Compact Order Summary with Image, Name, Price, +/- Stepper & Remove */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#EF4A23] shrink-0" />
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  অর্ডার সামারি · Order Summary ({cart.reduce((s, c) => s + c.quantity, 0)})
                </h1>
              </div>
              <span className="text-base font-extrabold text-[#EF4A23] font-mono-num tabular-nums">
                {formatBDT(subTotal)}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {cartItems.map(({ item, product }) => {
                const isCombo = Boolean(item.comboItems && item.comboItems.length > 0);
                const displayName = isCombo
                  ? item.comboTitle || 'Combo Bundle'
                  : product?.name ?? 'Product';
                const maxStock = product?.stock ?? 99;
                const atMax = !isCombo && item.quantity >= maxStock;

                return (
                  <div
                    key={item.productId}
                    className="py-3 first:pt-1 last:pb-1 flex items-start gap-3"
                  >
                    <CheckoutItemThumb product={product} altName={displayName} />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-slate-900 leading-snug line-clamp-2">
                            {displayName}
                          </p>
                          {isCombo && item.comboItems && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                              {item.comboItems
                                .map((ci) => `${ci.quantity * item.quantity}× ${ci.productName}`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          aria-label={`Remove ${displayName}`}
                          title="সরান / Remove"
                          className="min-w-[44px] min-h-[44px] -mt-1 -mr-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 overflow-hidden">
                          <button
                            type="button"
                            disabled={item.quantity <= 1}
                            onClick={() => updateCartQty(item.productId, -1)}
                            aria-label="Decrease quantity"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 hover:bg-slate-200/70 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="min-w-[34px] text-center text-base font-bold font-mono-num text-slate-900 tabular-nums px-1">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => updateCartQty(item.productId, 1)}
                            aria-label="Increase quantity"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 hover:bg-slate-200/70 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="text-right">
                          <p className="text-base font-bold text-slate-900 font-mono-num tabular-nums">
                            {formatBDT(item.unitPrice * item.quantity)}
                          </p>
                          {item.quantity > 1 && (
                            <p className="text-xs text-slate-500 font-mono-num">
                              {formatBDT(item.unitPrice)} × {item.quantity}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 1: Your Information (ONLY 4 Fields) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
              <span className="w-7 h-7 rounded-full bg-[#3749BB] text-white text-sm font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  1. Your information · আপনার তথ্য
                </h2>
              </div>
            </div>

            {/* Field 1: Full Name */}
            <div className="space-y-1.5">
              <label htmlFor="chk-name" className="block text-sm font-semibold text-slate-800">
                আপনার নাম · Name <span className="text-rose-600">*</span>
              </label>
              <input
                ref={nameRef}
                id="chk-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName && e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                  }
                }}
                placeholder="যেমন: মোঃ তানভীর আহমেদ"
                className={`w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  fieldErrors.fullName
                    ? 'border-rose-500 focus:ring-rose-500/30'
                    : 'border-slate-300 focus:border-[#3749BB] focus:ring-[#3749BB]/25'
                }`}
              />
              {fieldErrors.fullName && (
                <p className="text-sm text-rose-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fieldErrors.fullName}</span>
                </p>
              )}
            </div>

            {/* Field 2: Mobile Number (Numeric keypad + immediate Bangladeshi 01XXXXXXXXX validation) */}
            <div className="space-y-1.5">
              <label htmlFor="chk-phone" className="block text-sm font-semibold text-slate-800">
                মোবাইল নম্বর · Mobile number <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  ref={phoneRef}
                  id="chk-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={14}
                  value={phone}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPhone(val);
                    if (fieldErrors.phone) {
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  onBlur={() => setPhoneTouched(true)}
                  placeholder="01XXXXXXXXX"
                  className={`w-full min-h-[46px] px-3.5 py-2.5 pr-11 text-base font-mono-num bg-white border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.phone || immediatePhoneError
                      ? 'border-rose-500 focus:ring-rose-500/30'
                      : isPhoneValid
                      ? 'border-emerald-500 focus:ring-emerald-500/25'
                      : 'border-slate-300 focus:border-[#3749BB] focus:ring-[#3749BB]/25'
                  }`}
                />
                {isPhoneValid && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="w-5 h-5 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                )}
              </div>
              {(fieldErrors.phone || immediatePhoneError) ? (
                <p role="alert" className="text-sm text-rose-600 font-medium flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{fieldErrors.phone || immediatePhoneError}</span>
                </p>
              ) : isPhoneValid ? (
                <p className="text-xs text-emerald-700 font-medium">
                  সঠিক বাংলাদেশি মোবাইল নম্বর ✓
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)
                </p>
              )}
            </div>

            {/* Field 3: Full Address */}
            <div className="space-y-1.5">
              <label htmlFor="chk-address" className="block text-sm font-semibold text-slate-800">
                সম্পূর্ণ ঠিকানা · Full address <span className="text-rose-600">*</span>
              </label>
              <textarea
                ref={addressRef}
                id="chk-address"
                rows={2}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (fieldErrors.address && e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, address: undefined }));
                  }
                }}
                placeholder="বাসা/হোল্ডিং নং, রোড, এলাকা / থানা লিখুন"
                className={`w-full min-h-[56px] px-3.5 py-2.5 text-base bg-white border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  fieldErrors.address
                    ? 'border-rose-500 focus:ring-rose-500/30'
                    : 'border-slate-300 focus:border-[#3749BB] focus:ring-[#3749BB]/25'
                }`}
              />
              {fieldErrors.address && (
                <p className="text-sm text-rose-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fieldErrors.address}</span>
                </p>
              )}
            </div>

            {/* Field 4: District (Searchable Dropdown) */}
            <div ref={districtDropdownRef} className="space-y-1.5 relative">
              <label
                htmlFor="chk-district-btn"
                className="block text-sm font-semibold text-slate-800"
              >
                জেলা · District <span className="text-rose-600">*</span>
              </label>
              <button
                id="chk-district-btn"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={districtOpen}
                onClick={() => setDistrictOpen((o) => !o)}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB] cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0 truncate text-slate-900 font-medium">
                  <MapPin className="w-4 h-4 text-[#3749BB] shrink-0" />
                  <span className="truncate">
                    {selectedDistrict.nameBn} · {selectedDistrict.nameEn}
                  </span>
                </span>
                <ChevronDown
                  className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                    districtOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {districtOpen && (
                <div className="absolute left-0 right-0 mt-1.5 z-30 bg-white border border-slate-300 rounded-2xl shadow-2xl overflow-hidden">
                  <div className="p-2.5 border-b border-slate-100 bg-slate-50">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={districtSearchInputRef}
                        type="text"
                        value={districtQuery}
                        onChange={(e) => setDistrictQuery(e.target.value)}
                        placeholder="জেলা খুঁজুন (যেমন: Dhaka, Sylhet, খুলনা)..."
                        className="w-full min-h-[44px] pl-9 pr-8 py-2 text-base bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25"
                      />
                      {districtQuery && (
                        <button
                          type="button"
                          onClick={() => setDistrictQuery('')}
                          aria-label="Clear district search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <ul
                    role="listbox"
                    aria-label="Select District"
                    className="max-h-60 overflow-y-auto divide-y divide-slate-100"
                  >
                    {filteredDistricts.length === 0 ? (
                      <li className="px-4 py-4 text-sm text-slate-500 text-center">
                        কোনো জেলা পাওয়া যায়নি
                      </li>
                    ) : (
                      filteredDistricts.map((dist) => {
                        const active = dist.id === districtId;
                        return (
                          <li key={dist.id}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => handleSelectDistrict(dist)}
                              className={`w-full min-h-[44px] px-4 py-2.5 text-left text-base flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#E6F1FB] text-[#0C447C] font-bold'
                                  : 'text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">
                                {dist.nameBn} · {dist.nameEn}
                              </span>
                              <span className="text-xs font-mono-num text-slate-500 shrink-0">
                                {dist.isInsideDhaka
                                  ? formatBDT(insideDhakaCharge)
                                  : formatBDT(outsideDhakaCharge)}
                              </span>
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              )}

              {fieldErrors.district && (
                <p className="text-sm text-rose-600 font-medium">{fieldErrors.district}</p>
              )}
            </div>
          </section>

          {/* SECTION 2: Delivery Options */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
              <span className="w-7 h-7 rounded-full bg-[#3749BB] text-white text-sm font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                2. Delivery · ডেলিভারি পদ্ধতি
              </h2>
            </div>

            <div className="space-y-2.5">
              {/* Inside Dhaka */}
              <label
                className={`min-h-[56px] p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  deliveryOption === 'inside-dhaka'
                    ? 'border-[#3749BB] bg-[#E6F1FB]/45'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="radio"
                    name="deliveryMethod"
                    checked={deliveryOption === 'inside-dhaka'}
                    onChange={() => setDeliveryOption('inside-dhaka')}
                    className="mt-1 w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">
                      ঢাকার ভেতরে · Inside Dhaka
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#3749BB] shrink-0" />
                      <span>সম্ভাব্য সময়: ২৪ ঘণ্টার মধ্যে (Within 24 hours)</span>
                    </p>
                  </div>
                </div>
                <span className="text-base font-extrabold font-mono-num text-slate-900 shrink-0">
                  {formatBDT(insideDhakaCharge)}
                </span>
              </label>

              {/* Outside Dhaka */}
              <label
                className={`min-h-[56px] p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  deliveryOption === 'outside-dhaka'
                    ? 'border-[#3749BB] bg-[#E6F1FB]/45'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="radio"
                    name="deliveryMethod"
                    checked={deliveryOption === 'outside-dhaka'}
                    onChange={() => setDeliveryOption('outside-dhaka')}
                    className="mt-1 w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">
                      ঢাকার বাইরে · Outside Dhaka
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#3749BB] shrink-0" />
                      <span>সম্ভাব্য সময়: ২–৩ কার্যদিবস (2–3 business days)</span>
                    </p>
                  </div>
                </div>
                <span className="text-base font-extrabold font-mono-num text-slate-900 shrink-0">
                  {formatBDT(outsideDhakaCharge)}
                </span>
              </label>

              {/* Store Pickup (Free) */}
              <label
                className={`min-h-[56px] p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  deliveryOption === 'pickup'
                    ? 'border-[#3749BB] bg-[#E6F1FB]/45'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="radio"
                    name="deliveryMethod"
                    checked={deliveryOption === 'pickup'}
                    onChange={() => setDeliveryOption('pickup')}
                    className="mt-1 w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">
                      শপ থেকে সংগ্রহ · Store Pickup
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5">
                      আজই সংগ্রহযোগ্য · {settings.address}
                    </p>
                  </div>
                </div>
                <span className="text-base font-extrabold text-emerald-700 shrink-0">
                  ফ্রি (৳0)
                </span>
              </label>
            </div>
          </section>

          {/* SECTION 3: Payment Method */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
              <span className="w-7 h-7 rounded-full bg-[#3749BB] text-white text-sm font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                3. Payment · পেমেন্ট পদ্ধতি
              </h2>
            </div>

            <div className="space-y-2.5">
              {/* Cash on Delivery (Preselected) */}
              {enabledCheckoutMethods.includes('cod') && (
                <div
                  className={`rounded-xl border transition-colors ${
                    effectivePayMethod === 'cod'
                      ? 'border-[#3749BB] bg-[#E6F1FB]/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <label className="min-h-[56px] p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={effectivePayMethod === 'cod'}
                        onChange={() => {
                          setSelectedPayMethod('cod');
                          setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                        }}
                        className="mt-1 w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-base font-bold text-slate-900">
                          ক্যাশ অন ডেলিভারি · Cash on Delivery
                        </p>
                        <p className="text-sm text-slate-600 mt-0.5">
                          পণ্য হাতে পেয়ে টাকা পরিশোধ করুন · Pay after receiving the product
                        </p>
                      </div>
                    </div>
                  </label>

                  {/* COD Advance Payment Popup Box (default ৳1,020, pay via ANY enabled method) */}
                  {effectivePayMethod === 'cod' && codAdvanceAmount > 0 && (
                    <div className="mx-3.5 mb-3.5 p-4 rounded-xl bg-amber-50 border-2 border-amber-300 shadow-sm space-y-3 text-sm">
                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>অর্ডার কনফার্ম করতে {formatBDT(codAdvanceAmount)} এডভান্স করুন</span>
                        </p>
                        <p className="text-xs text-amber-900/90">
                          নিচের যেকোনো পেমেন্ট মেথড সিলেক্ট করে এডভান্স পাঠাতে পারবেন:
                        </p>
                        <div className="flex items-center justify-between pt-1.5 text-slate-800 border-t border-amber-200/80">
                          <span className="font-semibold">এডভান্স পেমেন্ট · Advance Now:</span>
                          <span className="font-mono-num text-base font-extrabold text-amber-950">
                            {formatBDT(codAdvanceAmount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-700">
                          <span>ডেলিভারির সময় বাকি · Due on Delivery:</span>
                          <span className="font-mono-num font-bold text-[#EF4A23]">
                            {formatBDT(codRemainingDue)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {enabledAdvanceWallets.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setAdvanceWallet(w);
                              setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                            }}
                            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-bold border cursor-pointer transition-colors ${
                              effectiveAdvanceWallet === w
                                ? 'bg-[#3749BB] text-white border-[#3749BB]'
                                : 'bg-white text-slate-700 border-slate-300 hover:border-[#3749BB]'
                            }`}
                          >
                            {w === 'Card' ? 'Card / Online' : w}
                          </button>
                        ))}
                      </div>

                      {effectiveAdvanceWallet === 'Card' ? (
                        <div className="bg-white border border-amber-200 rounded-xl p-3 space-y-1.5 text-xs text-slate-700">
                          <p className="font-bold text-[#3749BB] flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 shrink-0" />
                            <span>Card / Online Payment ({formatBDT(codAdvanceAmount)})</span>
                          </p>
                          <p>
                            Visa / Mastercard / Nexus বা অনলাইন ব্যাংকিং-এ {formatBDT(codAdvanceAmount)} পেমেন্ট করে নিচে Transaction / Reference ID দিন।
                          </p>
                        </div>
                      ) : (() => {
                        const accNum =
                          paymentConfig.accounts[effectiveAdvanceWallet].accountNumber ||
                          settings.phone ||
                          '01700000000';
                        return (
                          <div className="bg-white border border-amber-200 rounded-xl p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="min-w-0">
                                <p className="text-xs text-slate-500">
                                  {effectiveAdvanceWallet} ({paymentConfig.accounts[effectiveAdvanceWallet].accountType})
                                </p>
                                <p className="text-base font-extrabold font-mono-num text-[#3749BB]">
                                  {accNum}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyNumber(`cod-${effectiveAdvanceWallet}`, accNum)}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {copiedAccountKey === `cod-${effectiveAdvanceWallet}` ? (
                                  <>
                                    <Check className="w-4 h-4 text-emerald-600" />
                                    <span>কপি হয়েছে</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-4 h-4" />
                                    <span>কপি করুন</span>
                                  </>
                                )}
                              </button>
                            </div>
                            {paymentConfig.accounts[effectiveAdvanceWallet].instructions && (
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {paymentConfig.accounts[effectiveAdvanceWallet].instructions}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="chk-cod-trx"
                          className="block text-sm font-semibold text-slate-800"
                        >
                          {effectiveAdvanceWallet === 'Card'
                            ? 'Card / Online Reference / TrxID'
                            : `${effectiveAdvanceWallet} Transaction ID (TrxID)`}{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          ref={trxRef}
                          id="chk-cod-trx"
                          type="text"
                          value={transactionId}
                          onChange={(e) => {
                            setTransactionId(e.target.value);
                            if (fieldErrors.transactionId && e.target.value.trim()) {
                              setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                            }
                          }}
                          placeholder={effectiveAdvanceWallet === 'Card' ? 'যেমন: REF-982341' : 'যেমন: BK9X72LM4P'}
                          className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25"
                        />
                        {fieldErrors.transactionId && (
                          <p className="text-sm text-rose-600 font-medium">
                            {fieldErrors.transactionId}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* bKash, Nagad (and Rocket if enabled in Admin) */}
              {(['bKash', 'Nagad', 'Rocket'] as const)
                .filter((wallet) => enabledCheckoutMethods.includes(wallet))
                .map((wallet) => {
                  const walletCfg = paymentConfig.accounts[wallet];
                  const isSelected = effectivePayMethod === wallet;
                  const accountNo = walletCfg.accountNumber || settings.phone || '01700000000';
                  const brandColor =
                    wallet === 'bKash'
                      ? '#D12053'
                      : wallet === 'Nagad'
                      ? '#EA580C'
                      : '#7C3AED';
                  const walletBn =
                    wallet === 'bKash' ? 'বিকাশ' : wallet === 'Nagad' ? 'নগদ' : 'রকেট';

                  return (
                    <div
                      key={wallet}
                      className={`rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-[#3749BB] bg-[#E6F1FB]/35'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <label className="min-h-[56px] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="radio"
                            name="paymentMethod"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedPayMethod(wallet);
                              setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                            }}
                            className="w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-base font-bold text-slate-900">
                              {walletBn} · {wallet}{' '}
                              <span className="text-sm font-medium text-slate-500">
                                ({walletCfg.accountType})
                              </span>
                            </p>
                          </div>
                        </div>
                        <span
                          style={{ color: brandColor }}
                          className="text-sm font-extrabold shrink-0"
                        >
                          {wallet}
                        </span>
                      </label>

                      {isSelected && (
                        <div className="mx-3.5 mb-3.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                          {/* Account Number + Copy Button */}
                          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3 flex-wrap">
                            <div className="min-w-0">
                              <p className="text-xs text-slate-500">
                                {wallet} ({walletCfg.accountType}) নম্বর:
                              </p>
                              <p
                                style={{ color: brandColor }}
                                className="text-lg font-extrabold font-mono-num tracking-wide"
                              >
                                {accountNo}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyNumber(wallet, accountNo)}
                              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              {copiedAccountKey === wallet ? (
                                <>
                                  <Check className="w-4 h-4 text-emerald-600" />
                                  <span>কপি হয়েছে</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-4 h-4" />
                                  <span>কপি করুন</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Short Payment Instructions */}
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {walletCfg.instructions ||
                              `আপনার ${walletBn} অ্যাপ থেকে উপরের নম্বরে ${formatBDT(
                                grandTotal
                              )} Send Money / Payment করে নিচে Transaction ID দিন।`}
                          </p>

                          {/* Transaction ID & Optional Sender Number */}
                          <div className="space-y-1.5">
                            <label
                              htmlFor={`chk-trx-${wallet}`}
                              className="block text-sm font-semibold text-slate-800"
                            >
                              {wallet} Transaction ID (TrxID){' '}
                              <span className="text-rose-600">*</span>
                            </label>
                            <input
                              ref={trxRef}
                              id={`chk-trx-${wallet}`}
                              type="text"
                              value={transactionId}
                              onChange={(e) => {
                                setTransactionId(e.target.value);
                                if (fieldErrors.transactionId && e.target.value.trim()) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    transactionId: undefined,
                                  }));
                                }
                              }}
                              placeholder="যেমন: BK9X72LM4P"
                              className={`w-full min-h-[46px] px-3.5 py-2.5 text-base font-mono-num bg-white border rounded-xl focus:outline-none focus:ring-2 ${
                                fieldErrors.transactionId
                                  ? 'border-rose-500 focus:ring-rose-500/30'
                                  : 'border-slate-300 focus:border-[#3749BB] focus:ring-[#3749BB]/25'
                              }`}
                            />
                            {fieldErrors.transactionId && (
                              <p className="text-sm text-rose-600 font-medium flex items-center gap-1.5">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{fieldErrors.transactionId}</span>
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor={`chk-sender-${wallet}`}
                              className="block text-sm font-medium text-slate-700"
                            >
                              যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)
                            </label>
                            <input
                              id={`chk-sender-${wallet}`}
                              type="tel"
                              inputMode="numeric"
                              value={senderPhone}
                              onChange={(e) => setSenderPhone(e.target.value)}
                              placeholder="01XXXXXXXXX"
                              className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              {enabledCheckoutMethods.includes('card') && (
                <div
                  className={`rounded-xl border transition-colors ${
                    effectivePayMethod === 'card'
                      ? 'border-[#3749BB] bg-[#E6F1FB]/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <label className="min-h-[56px] p-3.5 flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={effectivePayMethod === 'card'}
                      onChange={() => {
                        setSelectedPayMethod('card');
                        setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                      }}
                      className="w-5 h-5 accent-[#3749BB] cursor-pointer shrink-0"
                    />
                    <CreditCard className="w-5 h-5 text-[#3749BB] shrink-0" />
                    <span className="text-base font-bold text-slate-900">
                      Card / Online Gateway
                    </span>
                  </label>
                  {effectivePayMethod === 'card' && (
                    <div className="mx-3.5 mb-3.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-sm">
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Visa, Mastercard, Nexus বা অনলাইন পেমেন্টের মাধ্যমে <strong>{formatBDT(grandTotal)}</strong> পরিশোধ করে নিচে Transaction / Reference ID দিন।
                      </p>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="chk-trx-card"
                          className="block text-sm font-semibold text-slate-800"
                        >
                          Card / Online Reference ID (TrxID){' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          ref={trxRef}
                          id="chk-trx-card"
                          type="text"
                          value={transactionId}
                          onChange={(e) => {
                            setTransactionId(e.target.value);
                            if (fieldErrors.transactionId && e.target.value.trim()) {
                              setFieldErrors((prev) => ({ ...prev, transactionId: undefined }));
                            }
                          }}
                          placeholder="যেমন: REF-982341"
                          className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25"
                        />
                        {fieldErrors.transactionId && (
                          <p className="text-sm text-rose-600 font-medium">
                            {fieldErrors.transactionId}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Coupon (Collapsed by Default), Price Summary, Trust Strip, Desktop Confirm & WhatsApp */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          {/* Collapsible Coupon Code Row (Collapsed by default) */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setCouponOpen((o) => !o)}
              aria-expanded={couponOpen}
              className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-base font-semibold text-slate-800">
                <Tag className="w-4 h-4 text-[#EF4A23] shrink-0" />
                <span>কুপন কোড আছে? · Have a coupon code?</span>
              </span>
              {couponOpen ? (
                <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
              )}
            </button>

            {(couponOpen || appliedCode) && (
              <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-slate-100 space-y-2.5">
                {appliedCode ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-sm text-emerald-800 font-semibold">
                    <span>
                      ✓ কুপন <span className="font-mono-num">{appliedCode.code}</span> (-{formatBDT(discountAmount)})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCode(null);
                        setPromoCode('');
                        try {
                          sessionStorage.removeItem(ACTIVE_COUPON_SESSION_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="min-h-[36px] px-2 text-slate-600 hover:text-rose-600 underline cursor-pointer"
                    >
                      সরান
                    </button>
                  </div>
                ) : (
                  <div className="flex items-stretch gap-2 pt-1">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => {
                        setPromoCode(e.target.value);
                        if (promoError) setPromoError('');
                      }}
                      placeholder="কুপন কোড লিখুন"
                      className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-base bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25"
                    />
                    <button
                      type="button"
                      disabled={applyingPromo}
                      onClick={handleApplyPromo}
                      className="min-h-[44px] px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer shrink-0"
                    >
                      {applyingPromo ? '...' : 'Apply'}
                    </button>
                  </div>
                )}

                {promoError && (
                  <p className="text-sm text-rose-600 font-medium">{promoError}</p>
                )}
              </div>
            )}
          </div>

          {/* Price Summary Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 pb-2.5 border-b border-slate-100">
              মূল্যের বিবরণ · Price Summary
            </h2>

            <div className="space-y-2.5 text-base">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">পণ্যের দাম · Product price</span>
                <span className="font-bold text-slate-900 font-mono-num tabular-nums">
                  {formatBDT(subTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">ডেলিভারি চার্জ · Delivery charge</span>
                <span className="font-bold text-slate-900 font-mono-num tabular-nums">
                  {deliveryFee === 0 ? 'ফ্রি (৳0)' : formatBDT(deliveryFee)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className={discountAmount > 0 ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
                  ডিসকাউন্ট · Discount
                </span>
                <span
                  className={`font-bold font-mono-num tabular-nums ${
                    discountAmount > 0 ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {discountAmount > 0 ? `-${formatBDT(discountAmount)}` : formatBDT(0)}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                <span className="text-lg font-bold text-slate-900">সর্বমোট · Total</span>
                <span className="text-xl font-extrabold text-[#EF4A23] font-mono-num tabular-nums">
                  {formatBDT(grandTotal)}
                </span>
              </div>

              {effectivePayMethod === 'cod' && codAdvanceAmount > 0 && (
                <div className="pt-2 border-t border-dashed border-slate-200 space-y-1 text-sm">
                  <div className="flex items-center justify-between text-[#3749BB] font-bold">
                    <span>অগ্রিম প্রদেয় · Advance Now</span>
                    <span className="font-mono-num">{formatBDT(codAdvanceAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 font-semibold">
                    <span>হাতে পেয়ে বাকি · Due on Delivery</span>
                    <span className="font-mono-num text-[#EF4A23]">{formatBDT(codRemainingDue)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Primary CTA Button (Mobile uses sticky bottom bar below) */}
            <button
              type="submit"
              disabled={isSubmitting || cart.length === 0}
              className="hidden lg:flex w-full min-h-[52px] items-center justify-center gap-2 px-5 py-3.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:bg-slate-400 text-white text-base font-extrabold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>অর্ডার কনফার্ম হচ্ছে...</span>
                </>
              ) : (
                <span>অর্ডার কনফার্ম করুন</span>
              )}
            </button>

            {/* Secondary Link: Order via WhatsApp */}
            <a
              href={whatsappOrderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 text-base font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Order via WhatsApp · হোয়াটসঅ্যাপে অর্ডার করুন</span>
            </a>
          </section>

          {/* Trust Strip: Genuine products, Warranty, Easy return */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 grid grid-cols-3 gap-2 text-center shadow-xs">
            <div className="flex flex-col items-center gap-1 px-1">
              <ShieldCheck className="w-5 h-5 text-[#3749BB]" />
              <p className="text-xs font-bold text-slate-900 leading-tight">
                Genuine products
              </p>
              <p className="text-[11px] text-slate-500 leading-tight">১০০% অরিজিনাল</p>
            </div>
            <div className="flex flex-col items-center gap-1 px-1 border-x border-slate-100">
              <Award className="w-5 h-5 text-[#EF4A23]" />
              <p className="text-xs font-bold text-slate-900 leading-tight">
                Warranty
              </p>
              <p className="text-[11px] text-slate-500 leading-tight">অফিশিয়াল ওয়ারেন্টি</p>
            </div>
            <div className="flex flex-col items-center gap-1 px-1">
              <RotateCcw className="w-5 h-5 text-emerald-600" />
              <p className="text-xs font-bold text-slate-900 leading-tight">
                Easy return
              </p>
              <p className="text-[11px] text-slate-500 leading-tight">সহজ রিটার্ন</p>
            </div>
          </div>
        </aside>
      </form>

      {/* Mobile Sticky Bottom Bar (Compact, >= 48px button, shows Total + অর্ডার কনফার্ম করুন) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-2.5 shadow-[0_-6px_20px_-8px_rgba(15,23,42,0.16)]">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500 leading-none">সর্বমোট · Total</p>
            <p className="text-lg font-extrabold text-[#EF4A23] font-mono-num tabular-nums mt-1 leading-none">
              {formatBDT(grandTotal)}
            </p>
          </div>
          <button
            type="submit"
            form="onepage-checkout-form"
            disabled={isSubmitting || cart.length === 0}
            className="min-h-[48px] flex-1 max-w-[240px] px-4 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:bg-slate-400 text-white text-base font-extrabold rounded-xl flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-transform cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                <span>অর্ডার হচ্ছে...</span>
              </>
            ) : (
              <span>অর্ডার কনফার্ম করুন</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
