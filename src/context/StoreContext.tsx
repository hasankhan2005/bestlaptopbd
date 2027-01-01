import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import {
  createDefaultBrands,
  createDefaultBudgetTiers,
  createDefaultCombos,
  createDefaultCoupons,
  createDefaultFeaturedCategories,
  createDefaultHomePageConfig,
  createDefaultPaymentConfig,
  createDefaultServicingCenterConfig,
  createDefaultSiteSeoConfig,
  createDefaultTopBrandLogos,
  createDefaultTopCategoryBar,
  createDefaultTrustHighlights,
  createDefaultWarrantyPopupConfig,
  createSeedData,
} from '../data/seedData';
import {
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isEmailAllowedAdmin,
  stripUndefinedDeep,
} from '../firebase';
import {
  saveLocalMyOrder,
  updateLocalMyOrderStatus,
} from '../utils/myOrdersHistory';
import {
  resolveCustomerPublicIp,
  sanitizeIpAddress,
} from '../utils/clientIp';
import {
  AdminRole,
  AuditActor,
  BrandItem,
  CartComboItemDetail,
  CartItem,
  ComboOffer,
  Coupon,
  Customer,
  CustomerOrder,
  CustomerOrderItem,
  CustomerProfile,
  DuePayment,
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  FeaturedIconKey,
  HomeFeaturedCategoryItem,
  HomePageConfig,
  NavTab,
  OrderNotificationItem,
  OrderStatus,
  PaymentConfig,
  PaymentType,
  Product,
  Purchase,
  PurchaseLineItem,
  QuestionRecord,
  QuestionStatus,
  ReviewRecord,
  ReviewStatus,
  Sale,
  SaleItem,
  ShopSettings,
  SiteSeoConfig,
  StaffAccountPublic,
  StaffUserRole,
  StockRequest,
  StoreState,
  Supplier,
  SupplierPayment,
} from '../types/store';
import {
  ALL_MANAGEABLE_PERMISSION_TABS,
  DEFAULT_MANAGED_TABS,
  canRoleViewFinancials,
  enforceRoleAllowedTabs,
  hasAnyCustomerDueTab,
  isRoleReadOnly,
  normalizeStaffUserRole,
} from '../utils/accountPermissions';
import { ensureSequentialProductCodes, getNextProductCode } from '../utils/productId';
import {
  downloadJsonFile,
  formatBDT,
  generateId,
  generateInvoiceNumber,
  getEffectiveProductPrice,
  isValidBDPhone,
  normalizeBDPhone,
  toLocalDateKey,
} from '../utils/format';
import { evaluatePasswordStrength } from '../utils/passwordStrength';
import {
  playOrderNotificationSound,
  primeOrderNotificationAudio,
} from '../utils/notificationSound';

const STORAGE_KEY = 'best_laptop_bd_store_v1';
const LEGACY_ORDERS_KEY = 'best_laptop_bd_customer_orders';
const CUSTOMER_ACCOUNTS_KEY = 'best_laptop_bd_customer_accounts';
const LEGACY_CUSTOMER_SESSION_KEY = 'best_laptop_bd_customer_session';
const LAST_BACKUP_DATE_KEY = 'best_laptop_bd_last_backup_date';
const BACKUP_REMINDER_DISMISSED_KEY = 'best_laptop_bd_backup_reminder_dismissed';
const ORDER_NOTIF_READ_KEY = 'best_laptop_bd_read_order_notifs_v1';
const ORDER_SOUND_ENABLED_KEY = 'best_laptop_bd_order_sound_enabled';
const ADMIN_UNLOCK_STORAGE_KEY = 'best_laptop_bd_admin_unlocked';
const ADMIN_LOCKED_STORAGE_KEY = 'best_laptop_bd_admin_explicit_lock';
const CONFIG_TOUCH_STORAGE_KEY = 'best_laptop_bd_config_touch_v1';
const PROD_TOUCH_STORAGE_KEY = 'best_laptop_bd_prod_touch_v1';
const CART_STORAGE_KEY = 'best_laptop_bd_cart_v1';

type ConfigTouchKey = 'homePage' | 'siteSeo' | 'publicShop' | 'brands' | 'combos' | 'coupons';
const ALL_CONFIG_TOUCH_KEYS: readonly ConfigTouchKey[] = [
  'homePage',
  'siteSeo',
  'publicShop',
  'brands',
  'combos',
  'coupons',
];

function loadPersistedConfigTouches(): Map<ConfigTouchKey, number> {
  const map = new Map<ConfigTouchKey, number>();
  try {
    const raw = localStorage.getItem(CONFIG_TOUCH_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as Partial<Record<ConfigTouchKey, unknown>>;
    for (const k of ALL_CONFIG_TOUCH_KEYS) {
      if (typeof parsed[k] === 'number' && Number.isFinite(parsed[k])) {
        map.set(k, parsed[k] as number);
      }
    }
  } catch {
    // ignore storage errors
  }
  return map;
}

function savePersistedConfigTouches(map: Map<ConfigTouchKey, number>): void {
  try {
    const obj: Partial<Record<ConfigTouchKey, number>> = {};
    for (const [k, v] of map.entries()) {
      obj[k] = v;
    }
    localStorage.setItem(CONFIG_TOUCH_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage errors
  }
}

function loadPersistedProductTouches(): {
  touched: Map<string, number>;
  deleted: Set<string>;
} {
  const touched = new Map<string, number>();
  const deleted = new Set<string>();
  try {
    const raw = localStorage.getItem(PROD_TOUCH_STORAGE_KEY);
    if (!raw) return { touched, deleted };
    const parsed = JSON.parse(raw) as {
      touched?: Record<string, unknown>;
      deleted?: unknown;
    };
    if (parsed.touched && typeof parsed.touched === 'object') {
      for (const [k, v] of Object.entries(parsed.touched)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          touched.set(k, v);
        }
      }
    }
    if (Array.isArray(parsed.deleted)) {
      for (const id of parsed.deleted) {
        if (typeof id === 'string' && id.trim()) {
          deleted.add(id.trim());
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return { touched, deleted };
}

function savePersistedProductTouches(
  touched: Map<string, number>,
  deleted: Set<string>
): void {
  try {
    const touchedObj: Record<string, number> = {};
    for (const [k, v] of touched.entries()) {
      touchedObj[k] = v;
    }
    localStorage.setItem(
      PROD_TOUCH_STORAGE_KEY,
      JSON.stringify({
        touched: touchedObj,
        deleted: Array.from(deleted).slice(-500),
      })
    );
  } catch {
    // ignore storage errors
  }
}

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is CartItem =>
          Boolean(it) &&
          typeof it.productId === 'string' &&
          typeof it.quantity === 'number' &&
          it.quantity > 0 &&
          typeof it.unitPrice === 'number' &&
          Number.isFinite(it.unitPrice)
      )
      .slice(0, 100);
  } catch {
    return [];
  }
}

function stripLargeInlineDataUris(payload: StoreState): StoreState {
  const cleanUrl = (url?: string) =>
    url && url.startsWith('data:') && url.length > 40_000 ? undefined : url;
  return {
    ...payload,
    products: payload.products.map((p) => ({
      ...p,
      imageUrl: cleanUrl(p.imageUrl),
      galleryImages: Array.isArray(p.galleryImages)
        ? p.galleryImages.map((g) => cleanUrl(g) || '').filter(Boolean)
        : undefined,
      ogImageUrl: cleanUrl(p.ogImageUrl),
    })),
    settings: {
      ...payload.settings,
      logoUrl: cleanUrl(payload.settings.logoUrl),
    },
    homePage: payload.homePage
      ? {
          ...payload.homePage,
          slides: Array.isArray(payload.homePage.slides)
            ? payload.homePage.slides.map((s) => ({
                ...s,
                imageUrl: cleanUrl(s.imageUrl),
              }))
            : payload.homePage.slides,
          promoLeft: payload.homePage.promoLeft
            ? {
                ...payload.homePage.promoLeft,
                imageUrl: cleanUrl(payload.homePage.promoLeft.imageUrl),
              }
            : payload.homePage.promoLeft,
          promoRight: payload.homePage.promoRight
            ? {
                ...payload.homePage.promoRight,
                imageUrl: cleanUrl(payload.homePage.promoRight.imageUrl),
              }
            : payload.homePage.promoRight,
          festivalBanner: payload.homePage.festivalBanner
            ? {
                ...payload.homePage.festivalBanner,
                imageUrl: cleanUrl(payload.homePage.festivalBanner.imageUrl),
              }
            : payload.homePage.festivalBanner,
          customerPhotos: Array.isArray(payload.homePage.customerPhotos)
            ? payload.homePage.customerPhotos
                .map((cp) => ({
                  ...cp,
                  imageUrl: cleanUrl(cp.imageUrl) || '',
                }))
                .filter((cp) => Boolean(cp.imageUrl))
            : payload.homePage.customerPhotos,
          locations: Array.isArray(payload.homePage.locations)
            ? payload.homePage.locations.map((loc) => ({
                ...loc,
                imageUrl: cleanUrl(loc.imageUrl),
              }))
            : payload.homePage.locations,
        }
      : payload.homePage,
    siteSeo: payload.siteSeo
      ? {
          ...payload.siteSeo,
          ogImageUrl: cleanUrl(payload.siteSeo.ogImageUrl),
          faviconUrl: cleanUrl(payload.siteSeo.faviconUrl),
        }
      : payload.siteSeo,
  };
}

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'bestlaptopbd',
  'best_laptop_bd',
  'root',
  'staff',
  'support',
  'owner',
  'system',
]);

export function sanitizeCustomerUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
  orderId?: string;
  actionLabel?: string;
}

export interface CreateSaleInput {
  items: {
    productId: string;
    quantity: number;
    customPrice?: number;
    comboId?: string;
    comboTitle?: string;
    comboItems?: CartComboItemDetail[];
    stockDeductedOnCart?: boolean;
  }[];
  discount: number;
  deliveryCharge?: number;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  paymentType: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  paidNow?: number;
  notes?: string;
}

export interface AddPurchaseInput {
  productId: string;
  supplierId?: string;
  supplierName: string;
  supplierPhone?: string;
  quantity: number;
  unitCost: number;
  updateBuyingPrice: boolean;
  paidAmount?: number;
  paymentMethod?: PaymentType;
  date?: string;
  notes?: string;
}

export interface AddMultiPurchaseInput {
  supplierId?: string;
  supplierName: string;
  supplierPhone?: string;
  items: {
    productId: string;
    quantity: number;
    unitCost: number;
  }[];
  updateBuyingPrice: boolean;
  paidAmount: number;
  paymentMethod: PaymentType;
  date?: string;
  notes?: string;
}

export interface AddNewProductToStockInput {
  product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;
  supplierId?: string;
  supplierName: string;
  supplierPhone?: string;
  paidAmount?: number;
  paymentMethod?: PaymentType;
  date?: string;
  notes?: string;
  featureOnHome?: boolean;
}

export interface PlaceCustomerOrderInput {
  customerUid?: string;
  customerAccountId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address?: string;
  customerIp?: string;
  paymentMethod?: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  paymentAmount?: number;
  advanceAmount?: number;
  remainingDue?: number;
  deliveryCharge?: number;
  couponCode?: string;
  discount?: number;
  notes?: string;
  items: {
    productId: string;
    quantity: number;
    unitPrice: number;
    comboId?: string;
    comboTitle?: string;
    comboItems?: CartComboItemDetail[];
    stockDeductedOnCart?: boolean;
  }[];
}

export interface DeliverOrderOptions {
  paymentType?: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  paidNow?: number;
  discount?: number;
  deliveryCharge?: number;
  notes?: string;
}

export interface UpdateOrderDetailsInput {
  paymentMethod?: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  deliveryCharge?: number;
  discount?: number;
  notes?: string;
}

export interface RestockedNotification {
  productId: string;
  productName: string;
  newStock: number;
  sellingPrice: number;
  requestIds: string[];
}

interface StoreContextValue {
  state: StoreState;
  cart: CartItem[];
  addToCart: (product: Product) => void;
  addToCartWithQty: (product: Product, qty: number) => void;
  addComboToCart: (comboId: string, qty?: number) => boolean;
  updateCartQty: (productId: string, delta: number) => void;
  updateCartPrice: (productId: string, newPrice: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: (keepReservedStock?: boolean | unknown) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (
    text: string,
    type?: ToastMessage['type'],
    options?: { orderId?: string; actionLabel?: string; durationMs?: number }
  ) => void;
  orderNotifications: OrderNotificationItem[];
  unreadOrderCount: number;
  orderSoundEnabled: boolean;
  setOrderSoundEnabled: (enabled: boolean) => void;
  markOrderNotificationRead: (orderId: string) => void;
  markAllOrderNotificationsRead: () => void;
  addProduct: (
    input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    options?: { featureOnHome?: boolean }
  ) => Product;
  updateProduct: (id: string, updates: Partial<Omit<Product, 'id' | 'createdAt'>>) => void;
  deleteProduct: (id: string) => void;
  addCombo: (input: Omit<ComboOffer, 'id' | 'createdAt' | 'updatedAt'>) => ComboOffer;
  updateCombo: (id: string, updates: Partial<Omit<ComboOffer, 'id' | 'createdAt'>>) => void;
  deleteCombo: (id: string) => void;
  addProductQuestion: (
    productId: string,
    author: string,
    question: string
  ) => { ok: boolean; error?: string };
  replyToQuestion: (
    questionId: string,
    answer: string,
    options?: { approve?: boolean }
  ) => void;
  moderateQuestion: (questionId: string, status: QuestionStatus) => void;
  deleteQuestion: (questionId: string) => void;
  addProductReview: (productId: string, author: string, rating: number, comment: string) => void;
  moderateReview: (reviewId: string, status: ReviewStatus) => void;
  deleteReview: (reviewId: string) => void;
  addBrand: (input: { name: string; origin?: string; active?: boolean }) => BrandItem;
  updateBrand: (id: string, updates: Partial<Omit<BrandItem, 'id' | 'createdAt'>>) => void;
  deleteBrand: (id: string) => void;
  addStockRequest: (input: {
    productId: string;
    customerName: string;
    customerPhone: string;
  }) => { ok: true; request: StockRequest } | { ok: false; error: string };
  markStockRequestNotified: (requestId: string) => void;
  deleteStockRequest: (requestId: string) => void;
  restockedNotification: RestockedNotification | null;
  dismissRestockedNotification: () => void;
  createSale: (input: CreateSaleInput) => { ok: true; sale: Sale } | { ok: false; error: string };
  placeCustomerOrder: (input: PlaceCustomerOrderInput) => CustomerOrder;
  placeCustomerOrderAsync: (
    input: PlaceCustomerOrderInput
  ) => Promise<
    | { ok: true; order: CustomerOrder; firestoreSaved: boolean; mirrorSaved: boolean }
    | { ok: false; error: string }
  >;
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    meta?: { phoneConfirmed?: boolean; phoneConfirmedAt?: string; courierName?: string }
  ) => { ok: true; sale?: Sale } | { ok: false; error: string };
  updateOrderDetails: (orderId: string, updates: UpdateOrderDetailsInput) => void;
  deliverCustomerOrder: (
    orderId: string,
    options?: DeliverOrderOptions
  ) => { ok: true; sale: Sale } | { ok: false; error: string };
  addPurchase: (input: AddPurchaseInput) => { ok: true } | { ok: false; error: string };
  addMultiPurchase: (
    input: AddMultiPurchaseInput
  ) => { ok: true; purchase: Purchase } | { ok: false; error: string };
  addNewProductToStock: (
    input: AddNewProductToStockInput
  ) => { ok: true; product: Product; purchase: Purchase } | { ok: false; error: string };
  addSupplier: (input: {
    name: string;
    phone: string;
    address?: string;
    notes?: string;
  }) => Supplier;
  updateSupplier: (
    id: string,
    updates: Partial<Pick<Supplier, 'name' | 'phone' | 'address' | 'notes'>>
  ) => void;
  deleteSupplier: (id: string) => void;
  recordSupplierPayment: (input: {
    supplierId: string;
    amount: number;
    paymentMethod: Exclude<PaymentType, 'Due'>;
    date?: string;
    note?: string;
    purchaseId?: string;
  }) => { ok: true; payment: SupplierPayment } | { ok: false; error: string };
  addExpense: (input: {
    date: string;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: Exclude<PaymentType, 'Due'>;
    note?: string;
  }) => { ok: true; expense: Expense } | { ok: false; error: string };
  updateExpense: (
    id: string,
    updates: Partial<Pick<Expense, 'date' | 'category' | 'amount' | 'paymentMethod' | 'note'>>
  ) => { ok: true } | { ok: false; error: string };
  deleteExpense: (id: string) => void;
  addCustomer: (input: { name: string; phone: string; address?: string }) => Customer;
  updateCustomer: (id: string, updates: Partial<Pick<Customer, 'name' | 'phone' | 'address'>>) => void;
  recordDuePayment: (input: {
    customerId: string;
    amount: number;
    paymentMethod: Exclude<PaymentType, 'Due'>;
    note?: string;
  }) => { ok: true } | { ok: false; error: string };
  addCoupon: (input: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => Coupon;
  updateCoupon: (id: string, updates: Partial<Omit<Coupon, 'id' | 'createdAt'>>) => void;
  deleteCoupon: (id: string) => void;
  validateCouponCode: (
    rawCode: string,
    subtotal: number
  ) => Promise<{ ok: true; coupon: Coupon; discount: number } | { ok: false; error: string }>;
  updateSettings: (updates: Partial<ShopSettings>, options?: { silent?: boolean }) => void;
  updatePaymentConfig: (updates: Partial<PaymentConfig>) => void;
  verifyOrderPayment: (orderId: string) => void;
  rejectOrderPayment: (orderId: string) => void;
  updateHomePage: (updates: Partial<HomePageConfig>, options?: { silent?: boolean }) => void;
  resetHomePage: () => void;
  updateSiteSeo: (updates: Partial<SiteSeoConfig>) => void;
  exportBackup: () => void;
  importBackup: (rawJson: string) => { ok: true } | { ok: false; error: string };
  resetToSampleData: () => void;
  lastBackupDate: string | null;
  backupNeededToday: boolean;
  backupReminderDismissedToday: boolean;
  dismissBackupReminderToday: () => void;
  firebaseUser: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  cloudSynced: boolean;
  customerProfile: CustomerProfile | null;
  customerProfileLoading: boolean;
  customerSignInEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  customerRegisterEmail: (input: {
    name: string;
    phone: string;
    email: string;
    address?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  customerSignInGoogle: () => Promise<{ ok: boolean; error?: string }>;
  customerResetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  customerUpdatePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  customerSaveProfile: (updates: {
    name?: string;
    phone?: string;
    address?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  customerCheckUsername: (rawUsername: string) => Promise<{
    clean: string;
    state: 'empty' | 'invalid' | 'reserved' | 'taken' | 'available';
    message: string;
  }>;
  customerClaimUsername: (
    rawUsername: string
  ) => Promise<{ ok: boolean; error?: string; username?: string }>;
  customerSignOut: () => Promise<void>;
  adminSignInEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  adminRegisterEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; verificationSent?: boolean }>;
  adminSignInGoogle: () => Promise<{ ok: boolean; error?: string }>;
  adminSendVerification: () => Promise<{ ok: boolean; error?: string }>;
  adminResetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  adminReloadUser: () => Promise<boolean>;
  adminSignOut: () => Promise<void>;
  syncLocalDataToCloud: () => Promise<void>;
  adminRole: AdminRole;
  accountRole: StaffUserRole;
  isReadOnly: boolean;
  isEditorOnly: boolean;
  isSalesStaffOnly: boolean;
  staffUser: StaffAccountPublic | null;
  staffAllowedTabs: NavTab[];
  staffHasTab: (tab: NavTab) => boolean;
  canViewFinancials: boolean;
  getOwnerAuthHeader: () => Promise<string | null>;
  getApiAuthHeader: () => Promise<string | null>;
  staffSignIn: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; staff?: StaffAccountPublic; error?: string }>;
  staffSignOut: () => void;
  ownerSessionUnlocked: boolean;
  sessionRestoreReady: boolean;
  ownerPinUnlock: (pin: string) => Promise<{ ok: boolean; error?: string; notConfigured?: boolean }>;
  ownerSetupPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  unlockOwnerWithFirebase: () => { ok: boolean; error?: string };
  ownerPinLock: () => void;
  currentActor: AuditActor;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function tsToIso(val: unknown, fallback?: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return fallback ?? new Date().toISOString();
}

function normalizeProducts(list: Product[]): Product[] {
  const seedById = new Map(createSeedData().products.map((sp) => [sp.id, sp]));
  const mapped = list.map((p) => {
    const seedProd = seedById.get(p.id);
    return {
      ...p,
      condition: p.condition ?? 'Brand New',
      discount: Math.max(0, Number(p.discount) || 0),
      isActive: p.isActive !== false,
      description: p.description ?? p.notes ?? '',
      imageUrl: p.imageUrl || seedProd?.imageUrl,
      galleryImages:
        Array.isArray(p.galleryImages) && p.galleryImages.length > 0
          ? p.galleryImages
          : seedProd?.galleryImages,
    };
  });
  return ensureSequentialProductCodes(mapped);
}

function inferFeaturedIconKey(nameOrTag: string): FeaturedIconKey {
  const lower = nameOrTag.toLowerCase();
  if (lower.includes('ac') || lower.includes('conditioner')) return 'ac';
  if (lower.includes('power') || lower.includes('ups')) return 'power';
  if (lower.includes('fryer')) return 'air-fryer';
  if (lower.includes('drone')) return 'drone';
  if (lower.includes('gimbal')) return 'gimbal';
  if (lower.includes('tablet') || lower.includes('ipad')) return 'tablet';
  if (lower.includes('tv')) return 'tv';
  if (lower.includes('fridge')) return 'fridge';
  if (lower.includes('phone') || lower.includes('mobile')) return 'mobile';
  if (lower.includes('camera') || lower.includes('cctv')) return 'wifi-camera';
  if (lower.includes('trimmer')) return 'trimmer';
  if (lower.includes('watch')) return 'smart-watch';
  if (lower.includes('earbud') || lower.includes('tws') || lower.includes('audio')) return 'earbuds';
  if (lower.includes('torch') || lower.includes('light')) return 'torch';
  if (lower.includes('router') || lower.includes('network')) return 'networking';
  if (lower.includes('ssd') || lower.includes('hdd') || lower.includes('storage')) return 'storage';
  if (lower.includes('desktop') || lower.includes('pc')) return 'desktop';
  if (lower.includes('laptop')) return 'laptop';
  return 'other';
}

function syncSubCategoryIntoFeatured(
  existing: HomeFeaturedCategoryItem[] | undefined,
  subCategory?: string
): { list: HomeFeaturedCategoryItem[]; changed: boolean } {
  const base =
    Array.isArray(existing) && existing.length > 0
      ? existing
      : createDefaultFeaturedCategories();
  const clean = (subCategory ?? '').trim();
  if (!clean) return { list: base, changed: false };
  const lower = clean.toLowerCase();
  const exists = base.some(
    (item) =>
      item.id.trim().toLowerCase() === lower ||
      item.label.trim().toLowerCase() === lower
  );
  if (exists) return { list: base, changed: false };

  const newTile: HomeFeaturedCategoryItem = {
    id: clean,
    label: clean,
    iconKey: inferFeaturedIconKey(clean),
    keywords: [lower],
    visible: true,
  };
  return { list: [newTile, ...base], changed: true };
}

function mergeHomePage(candidate?: Partial<HomePageConfig>): HomePageConfig {
  const def = createDefaultHomePageConfig();
  if (!candidate) return def;
  const defSlideById = new Map(def.slides.map((s) => [s.id, s]));
  const mergedSlides =
    Array.isArray(candidate.slides) && candidate.slides.length > 0
      ? candidate.slides.map((slide, idx) => {
          const fallbackSlide = defSlideById.get(slide.id) ?? def.slides[idx];
          return {
            ...slide,
            imageUrl: slide.imageUrl || (slide.youtubeUrl ? undefined : fallbackSlide?.imageUrl),
          };
        })
      : def.slides;

  const defQuickById = new Map((def.quickActions ?? []).map((q) => [q.id, q]));
  const candidateQuickActions = Array.isArray(candidate.quickActions)
    ? candidate.quickActions.filter((qa) => (qa.id as string) !== 'ac-calc')
    : [];
  const mergedQuickActions = candidateQuickActions.length > 0
    ? [
        ...candidateQuickActions.map((qa) => ({
          ...(defQuickById.get(qa.id) ?? {}),
          ...qa,
        })),
        ...(def.quickActions ?? []).filter(
          (dq) => !candidateQuickActions.some((cq) => cq.id === dq.id)
        ),
      ]
    : def.quickActions;

  const rawTopBar =
    Array.isArray(candidate.topCategoryBar) && candidate.topCategoryBar.length > 0
      ? candidate.topCategoryBar
      : createDefaultTopCategoryBar();
  const mergedTopCategoryBar = rawTopBar.map((item) =>
    item.id === 'top_accessories' && item.coreCategory === 'Laptop Accessories'
      ? { ...item, coreCategory: 'Accessories' as const }
      : item
  );

  const cleanProductsTitle =
    candidate.productsSectionTitle === 'Featured Products · আমাদের সেরা পণ্যসমূহ'
      ? def.productsSectionTitle
      : candidate.productsSectionTitle ?? def.productsSectionTitle;

  const cleanMapTitle =
    candidate.mapSectionTitle === 'Showroom Google Map · আমাদের শোরুম লোকেশন'
      ? def.mapSectionTitle
      : candidate.mapSectionTitle ?? def.mapSectionTitle;

  const cleanSocialTitle =
    candidate.footer?.socialTitle === 'FOLLOW US · আমাদের সোশ্যাল মিডিয়া'
      ? def.footer?.socialTitle
      : candidate.footer?.socialTitle ?? def.footer?.socialTitle;

  const cleanQuickActions = mergedQuickActions?.map((qa) => {
    const fallbackQa = defQuickById.get(qa.id);
    if (
      qa.subtitle === 'বাজেট অনুযায়ী ল্যাপটপ খুঁজুন' ||
      qa.subtitle === 'সরাসরি মতামত ও অভিযোগ' ||
      qa.subtitle === 'ওয়ারেন্টি ও সার্ভিসিং সাপোর্ট'
    ) {
      return { ...qa, subtitle: fallbackQa?.subtitle ?? qa.subtitle };
    }
    return qa;
  });

  return {
    ...def,
    ...candidate,
    productsSectionTitle: cleanProductsTitle,
    mapSectionTitle: cleanMapTitle,
    topCategoryBar: mergedTopCategoryBar,
    slides: mergedSlides,
    heroAutoSlide: candidate.heroAutoSlide ?? def.heroAutoSlide ?? true,
    heroIntervalMs: candidate.heroIntervalMs ?? def.heroIntervalMs ?? 5500,
    promoLeft: {
      ...def.promoLeft,
      ...(candidate.promoLeft ?? {}),
      imageUrl: candidate.promoLeft?.imageUrl || def.promoLeft.imageUrl,
    },
    promoRight: {
      ...def.promoRight,
      ...(candidate.promoRight ?? {}),
      imageUrl: candidate.promoRight?.imageUrl || def.promoRight.imageUrl,
    },
    quickActions: cleanQuickActions,
    festivalBanner: {
      ...def.festivalBanner,
      ...(candidate.festivalBanner ?? {}),
      imageUrl: candidate.festivalBanner?.imageUrl || def.festivalBanner.imageUrl,
    },
    featuredCategoryAutoSlide:
      candidate.featuredCategoryAutoSlide ?? def.featuredCategoryAutoSlide ?? true,
    featuredCategoryIntervalMs:
      candidate.featuredCategoryIntervalMs ?? def.featuredCategoryIntervalMs ?? 3000,
    featuredCategories:
      Array.isArray(candidate.featuredCategories) && candidate.featuredCategories.length > 0
        ? candidate.featuredCategories.some((c) => c.coreCategory === 'Accessories' || c.id === 'Accessories')
          ? candidate.featuredCategories
          : [
              ...candidate.featuredCategories,
              { id: 'Accessories', label: 'Accessories', iconKey: 'laptop-acc', coreCategory: 'Accessories', visible: true },
            ]
        : def.featuredCategories,
    storeBanner: { ...def.storeBanner, ...(candidate.storeBanner ?? {}) },
    featuredProductIds: Array.isArray(candidate.featuredProductIds)
      ? candidate.featuredProductIds.filter(Boolean)
      : def.featuredProductIds,
    featuredProductBadges: {
      ...(def.featuredProductBadges ?? {}),
      ...(candidate.featuredProductBadges ?? {}),
    },
    footer: {
      ...(def.footer ?? {}),
      ...(candidate.footer ?? {}),
      socialTitle: cleanSocialTitle,
    },
    whatsapp: {
      ...(def.whatsapp ?? {}),
      ...(candidate.whatsapp ?? {}),
      quickTopics: Array.isArray(candidate.whatsapp?.quickTopics)
        ? candidate.whatsapp.quickTopics
        : def.whatsapp?.quickTopics,
    },
    blogSectionTitle:
      typeof candidate.blogSectionTitle === 'string' && candidate.blogSectionTitle.trim()
        ? candidate.blogSectionTitle
        : def.blogSectionTitle ?? 'Tech Guides & Store Blog',
    blogPosts: Array.isArray(candidate.blogPosts)
      ? candidate.blogPosts
      : def.blogPosts ?? [],
    trustHighlights: Array.isArray(candidate.trustHighlights)
      ? candidate.trustHighlights
      : def.trustHighlights ?? createDefaultTrustHighlights(),
    featuredBrandOrder: Array.isArray(candidate.featuredBrandOrder)
      ? candidate.featuredBrandOrder
      : def.featuredBrandOrder ?? [],
    shopByBrandTitle:
      typeof candidate.shopByBrandTitle === 'string' &&
      candidate.shopByBrandTitle.trim() &&
      candidate.shopByBrandTitle.trim() !== 'Shop by Brand'
        ? candidate.shopByBrandTitle
        : def.shopByBrandTitle ?? 'Top Brands',
    shopByBrandSubtitle:
      typeof candidate.shopByBrandSubtitle === 'string'
        ? candidate.shopByBrandSubtitle
        : def.shopByBrandSubtitle ?? '',
    topBrandLogos: Array.isArray(candidate.topBrandLogos)
      ? candidate.topBrandLogos
      : def.topBrandLogos ?? createDefaultTopBrandLogos(),
    budgetSectionTitle:
      typeof candidate.budgetSectionTitle === 'string' &&
      candidate.budgetSectionTitle.trim()
        ? candidate.budgetSectionTitle
        : def.budgetSectionTitle ?? 'Your Budget',
    budgetCardCtaText:
      typeof candidate.budgetCardCtaText === 'string' &&
      candidate.budgetCardCtaText.trim()
        ? candidate.budgetCardCtaText
        : def.budgetCardCtaText ?? 'View laptops',
    budgetAutoSync:
      typeof candidate.budgetAutoSync === 'boolean'
        ? candidate.budgetAutoSync
        : def.budgetAutoSync ?? true,
    budgetTiers: Array.isArray(candidate.budgetTiers)
      ? candidate.budgetTiers
      : def.budgetTiers ?? createDefaultBudgetTiers(),
    happyCustomersTitle:
      typeof candidate.happyCustomersTitle === 'string' && candidate.happyCustomersTitle.trim()
        ? candidate.happyCustomersTitle
        : def.happyCustomersTitle ?? 'Happy Customers',
    happyCustomersFacebookLabel:
      typeof candidate.happyCustomersFacebookLabel === 'string' &&
      candidate.happyCustomersFacebookLabel.trim()
        ? candidate.happyCustomersFacebookLabel
        : def.happyCustomersFacebookLabel ?? 'See all on Facebook',
    happyCustomersFacebookUrl:
      typeof candidate.happyCustomersFacebookUrl === 'string'
        ? candidate.happyCustomersFacebookUrl
        : def.happyCustomersFacebookUrl ?? def.footer?.facebookUrl,
    customerPhotos:
      Array.isArray(candidate.customerPhotos) && candidate.customerPhotos.length > 0
        ? candidate.customerPhotos
        : def.customerPhotos ?? [],
    locationsSectionTitle:
      typeof candidate.locationsSectionTitle === 'string' &&
      candidate.locationsSectionTitle.trim()
        ? candidate.locationsSectionTitle
        : def.locationsSectionTitle ?? 'Our Locations',
    locations:
      Array.isArray(candidate.locations) && candidate.locations.length > 0
        ? candidate.locations
        : def.locations ?? [],
    warrantyPopupConfig: {
      ...createDefaultWarrantyPopupConfig(),
      ...(def.warrantyPopupConfig ?? {}),
      ...(candidate.warrantyPopupConfig ?? {}),
    },
    servicingCenter: {
      ...createDefaultServicingCenterConfig(),
      ...(def.servicingCenter ?? {}),
      ...(candidate.servicingCenter ?? {}),
      heroSlides: Array.isArray(candidate.servicingCenter?.heroSlides)
        ? candidate.servicingCenter!.heroSlides
        : def.servicingCenter?.heroSlides ?? createDefaultServicingCenterConfig().heroSlides,
      brands: Array.isArray(candidate.servicingCenter?.brands)
        ? candidate.servicingCenter!.brands
        : def.servicingCenter?.brands ?? createDefaultServicingCenterConfig().brands,
      steps: Array.isArray(candidate.servicingCenter?.steps)
        ? candidate.servicingCenter!.steps
        : def.servicingCenter?.steps ?? createDefaultServicingCenterConfig().steps,
      featuredServices: Array.isArray(candidate.servicingCenter?.featuredServices)
        ? candidate.servicingCenter!.featuredServices
        : def.servicingCenter?.featuredServices ??
          createDefaultServicingCenterConfig().featuredServices,
    },
    sectionVisibility: {
      ...(def.sectionVisibility ?? {}),
      ...(candidate.sectionVisibility ?? {}),
    },
  };
}

function mergeSiteSeo(candidate?: Partial<SiteSeoConfig>): SiteSeoConfig {
  const def = createDefaultSiteSeoConfig();
  if (!candidate) return def;
  return { ...def, ...candidate };
}

function mergePaymentConfig(
  candidate?: Partial<PaymentConfig> | null,
  legacy?: Partial<ShopSettings> | null
): PaymentConfig {
  const base = createDefaultPaymentConfig(legacy ?? undefined);
  if (!candidate || typeof candidate !== 'object') return base;
  return {
    methods: {
      cod: typeof candidate.methods?.cod === 'boolean' ? candidate.methods.cod : base.methods.cod,
      bKash: typeof candidate.methods?.bKash === 'boolean' ? candidate.methods.bKash : base.methods.bKash,
      nagad: typeof candidate.methods?.nagad === 'boolean' ? candidate.methods.nagad : base.methods.nagad,
      rocket: typeof candidate.methods?.rocket === 'boolean' ? candidate.methods.rocket : base.methods.rocket,
      card: typeof candidate.methods?.card === 'boolean' ? candidate.methods.card : base.methods.card,
    },
    accounts: {
      bKash: {
        ...base.accounts.bKash,
        ...(candidate.accounts?.bKash ?? {}),
        accountType: candidate.accounts?.bKash?.accountType === 'Merchant' ? 'Merchant' : 'Personal',
      },
      Nagad: {
        ...base.accounts.Nagad,
        ...(candidate.accounts?.Nagad ?? {}),
        accountType: candidate.accounts?.Nagad?.accountType === 'Merchant' ? 'Merchant' : 'Personal',
      },
      Rocket: {
        ...base.accounts.Rocket,
        ...(candidate.accounts?.Rocket ?? {}),
        accountType: candidate.accounts?.Rocket?.accountType === 'Merchant' ? 'Merchant' : 'Personal',
      },
    },
    advancePayment: {
      enabled: Boolean(candidate.advancePayment?.enabled),
      type: candidate.advancePayment?.type === 'percent' ? 'percent' : 'fixed',
      value: Math.max(
        0,
        Number.isFinite(Number(candidate.advancePayment?.value))
          ? Number(candidate.advancePayment?.value)
          : base.advancePayment.value
      ),
    },
    gatewayConnected:
      typeof candidate.gatewayConnected === 'boolean'
        ? candidate.gatewayConnected
        : Boolean(candidate.methods?.card ?? base.gatewayConnected),
  };
}

function mergeShopSettingsWithPayment(
  base: ShopSettings,
  incoming?: Partial<ShopSettings> | null
): ShopSettings {
  const combined = incoming ? { ...base, ...incoming } : { ...base };
  const mergedPay = mergePaymentConfig(incoming?.paymentConfig ?? base.paymentConfig, combined);
  return {
    ...combined,
    bkashNumber: mergedPay.accounts.bKash.accountNumber || combined.bkashNumber,
    bkashType: mergedPay.accounts.bKash.accountType || combined.bkashType || 'Personal',
    nagadNumber: mergedPay.accounts.Nagad.accountNumber || combined.nagadNumber,
    nagadType: mergedPay.accounts.Nagad.accountType || combined.nagadType || 'Personal',
    rocketNumber: mergedPay.accounts.Rocket.accountNumber || combined.rocketNumber,
    paymentConfig: mergedPay,
  };
}

function purgeLegacyCustomerSecretsFromStorage() {
  try {
    localStorage.removeItem(CUSTOMER_ACCOUNTS_KEY);
    localStorage.removeItem(LEGACY_CUSTOMER_SESSION_KEY);
    localStorage.removeItem(LEGACY_ORDERS_KEY);
  } catch {
    // ignore storage errors
  }
}

function sanitizePublicStoreState(source: StoreState): StoreState {
  const { adminPin: _pin, allowedAdminEmails: _emails, ...publicSettings } = source.settings;
  return {
    ...source,
    sales: [],
    customers: [],
    duePayments: [],
    purchases: [],
    suppliers: [],
    supplierPayments: [],
    expenses: [],
    customerOrders: [],
    stockRequests: [],
    reviews: (source.reviews ?? []).filter((r) => r.status === 'approved'),
    questions: (source.questions ?? []).filter((q) => q.status === 'approved'),
    settings: publicSettings,
  };
}

function loadInitialState(): StoreState {
  purgeLegacyCustomerSecretsFromStorage();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      const initial: StoreState = {
        ...seed,
        sales: [],
        customers: [],
        duePayments: [],
        purchases: [],
        suppliers: [],
        supplierPayments: [],
        expenses: [],
        customerOrders: [],
        stockRequests: [],
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizePublicStoreState(initial)));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    const seed = createSeedData();
    const products = Array.isArray(parsed.products)
      ? normalizeProducts(parsed.products)
      : seed.products;
    const coupons =
      Array.isArray(parsed.coupons) && parsed.coupons.length > 0
        ? parsed.coupons
        : createDefaultCoupons();
    const combos =
      Array.isArray(parsed.combos)
        ? parsed.combos
        : createDefaultCombos();
    const brands =
      Array.isArray(parsed.brands) && parsed.brands.length > 0
        ? parsed.brands
        : createDefaultBrands();
    const reviews = Array.isArray(parsed.reviews)
      ? parsed.reviews.filter((r) => r.status === 'approved')
      : [];
    const questions = Array.isArray(parsed.questions)
      ? parsed.questions.filter((q) => q.status === 'approved')
      : [];
    return {
      products,
      sales: [],
      customers: [],
      duePayments: [],
      purchases: [],
      suppliers: [],
      supplierPayments: [],
      expenses: [],
      customerOrders: [],
      stockRequests: [],
      combos,
      coupons,
      brands,
      reviews,
      questions,
      settings: parsed.settings
        ? mergeShopSettingsWithPayment(
            {
              ...seed.settings,
              orderSoundEnabled:
                typeof parsed.settings.orderSoundEnabled === 'boolean'
                  ? parsed.settings.orderSoundEnabled
                  : localStorage.getItem(ORDER_SOUND_ENABLED_KEY) !== '0',
              allowedAdminEmails:
                Array.isArray(parsed.settings.allowedAdminEmails) &&
                parsed.settings.allowedAdminEmails.length > 0
                  ? parsed.settings.allowedAdminEmails
                  : [PRIMARY_ADMIN_EMAIL],
            },
            parsed.settings
          )
        : {
            ...seed.settings,
            orderSoundEnabled: localStorage.getItem(ORDER_SOUND_ENABLED_KEY) !== '0',
          },
      homePage: mergeHomePage(parsed.homePage),
      siteSeo: mergeSiteSeo(parsed.siteSeo),
    };
  } catch {
    return {
      ...createSeedData(),
      sales: [],
      customers: [],
      duePayments: [],
      purchases: [],
      suppliers: [],
      supplierPayments: [],
      expenses: [],
      customerOrders: [],
      stockRequests: [],
    };
  }
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || generateId('doc');
}

function isFirestoreNotFoundError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message) : '';
  return code === 'not-found' || msg.includes('No document to update');
}

async function upsertFirestoreDoc(
  ref: DocumentReference,
  createData: Record<string, unknown>,
  updateData: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(ref, updateData);
  } catch (err) {
    if (isFirestoreNotFoundError(err)) {
      await setDoc(ref, createData);
      return;
    }
    throw err;
  }
}

async function updateOrCreatePendingThenUpdate(
  ref: DocumentReference,
  pendingCreateData: Record<string, unknown>,
  updateData: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(ref, updateData);
  } catch (err) {
    if (isFirestoreNotFoundError(err)) {
      await setDoc(ref, pendingCreateData);
      await updateDoc(ref, updateData);
      return;
    }
    throw err;
  }
}

function buildFirestoreProductPayload(product: Product, isCreate: boolean): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(product.id),
    productCode: product.productCode?.trim() ? product.productCode.trim().slice(0, 64) : undefined,
    name: (product.name.trim() || 'Product').slice(0, 240),
    category: product.category,
    subCategory: product.subCategory?.slice(0, 120),
    brand: (product.brand.trim() || 'Brand').slice(0, 120),
    model: product.model?.slice(0, 120),
    condition: product.condition ?? 'Brand New',
    display: product.display?.slice(0, 200),
    displayResolution: product.displayResolution?.slice(0, 120),
    displaySize: product.displaySize?.slice(0, 120),
    ram: product.ram?.slice(0, 160),
    ssd: product.ssd?.slice(0, 160),
    hdd: product.hdd?.slice(0, 160),
    processor: product.processor?.slice(0, 200),
    graphics: product.graphics?.slice(0, 200),
    keyboardTouchpad: product.keyboardTouchpad?.slice(0, 200),
    cameraAudio: product.cameraAudio?.slice(0, 200),
    portsSlots: product.portsSlots?.slice(0, 300),
    networkConnectivity: product.networkConnectivity?.slice(0, 200),
    security: product.security?.slice(0, 200),
    operatingSystem: product.operatingSystem?.slice(0, 120),
    batteryPower: product.batteryPower?.slice(0, 200),
    physicalSpecs: product.physicalSpecs?.slice(0, 200),
    buyingPrice: Math.max(0, Number(product.buyingPrice) || 0),
    sellingPrice: Math.max(0, Number(product.sellingPrice) || 0),
    discount: Math.max(0, Number(product.discount) || 0),
    stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
    isActive: product.isActive !== false,
    warrantyPeriod: (product.warrantyPeriod || 'No Warranty').slice(0, 160),
    serialNumber: '',
    description: (product.description ?? '').slice(0, 5000),
    notes: product.notes?.slice(0, 2000),
    imageUrl: product.imageUrl && !product.imageUrl.startsWith('data:')
      ? product.imageUrl.slice(0, 2000)
      : product.imageUrl && product.imageUrl.length <= 2000
      ? product.imageUrl
      : undefined,
    galleryImages: Array.isArray(product.galleryImages)
      ? product.galleryImages.filter((u) => u && u.length <= 2000).slice(0, 10)
      : undefined,
    videoUrl: product.videoUrl?.trim() ? product.videoUrl.trim().slice(0, 2000) : undefined,
    seoTitle: product.seoTitle?.slice(0, 200),
    seoDescription: product.seoDescription?.slice(0, 500),
    seoKeywords: product.seoKeywords?.slice(0, 500),
    seoSlug: product.seoSlug?.slice(0, 200),
    ogImageUrl: product.ogImageUrl?.slice(0, 2000),
    questions: Array.isArray(product.questions) ? product.questions.slice(0, 100) : undefined,
    reviews: Array.isArray(product.reviews) ? product.reviews.slice(0, 100) : undefined,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreBrandPayload(brand: BrandItem, isCreate: boolean): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(brand.id),
    name: (brand.name.trim() || 'Brand').slice(0, 120),
    origin: brand.origin?.trim() ? brand.origin.trim().slice(0, 120) : undefined,
    active: brand.active !== false,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreComboPayload(combo: ComboOffer, isCreate: boolean): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(combo.id),
    title: (combo.title.trim() || 'Combo Offer').slice(0, 240),
    laptopProductId: sanitizeDocId(combo.laptopProductId),
    accessoryItems: (combo.accessoryItems ?? []).slice(0, 10).map((it) => ({
      productId: sanitizeDocId(it.productId),
      quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
    })),
    comboPrice: Math.max(0, Math.round(Number(combo.comboPrice) || 0)),
    badge: combo.badge?.trim() ? combo.badge.trim().slice(0, 80) : undefined,
    description: combo.description?.trim() ? combo.description.trim().slice(0, 500) : undefined,
    active: combo.active !== false,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreCouponPayload(coupon: Coupon, isCreate: boolean): Record<string, unknown> {
  const cid = sanitizeDocId(coupon.id || coupon.code.toUpperCase());
  const code = (coupon.code || cid).trim().toUpperCase().slice(0, 64);
  const discountType = coupon.discountType === 'percent' ? 'percent' : 'fixed';
  const rawVal = Math.max(1, Number(coupon.discountValue) || 1);
  return stripUndefinedDeep({
    id: cid,
    code: code.length >= 2 ? code : cid,
    discountType,
    discountValue: discountType === 'percent' ? Math.min(100, rawVal) : rawVal,
    minOrderAmount:
      typeof coupon.minOrderAmount === 'number' && coupon.minOrderAmount >= 0
        ? coupon.minOrderAmount
        : undefined,
    maxDiscount:
      typeof coupon.maxDiscount === 'number' && coupon.maxDiscount >= 0
        ? coupon.maxDiscount
        : undefined,
    expiresAt: coupon.expiresAt?.trim() ? coupon.expiresAt.trim().slice(0, 64) : undefined,
    active: coupon.active !== false,
    description: coupon.description?.trim() ? coupon.description.trim().slice(0, 300) : undefined,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreCustomerPayload(
  customer: Customer,
  isCreate: boolean
): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(customer.id),
    name: (customer.name.trim() || 'Customer').slice(0, 160),
    phone: (customer.phone.trim() || 'N/A').slice(0, 40),
    address: customer.address?.trim() ? customer.address.trim().slice(0, 500) : undefined,
    totalPurchases: Math.max(0, Number(customer.totalPurchases) || 0),
    totalDue: Math.max(0, Number(customer.totalDue) || 0),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreDuePaymentPayload(
  payment: DuePayment,
  isCreate: boolean
): Record<string, unknown> {
  const safeMethod =
    payment.paymentMethod === 'bKash' ||
    payment.paymentMethod === 'Nagad' ||
    payment.paymentMethod === 'Rocket' ||
    payment.paymentMethod === 'Card'
      ? payment.paymentMethod
      : 'Cash';
  return stripUndefinedDeep({
    id: sanitizeDocId(payment.id),
    customerId: sanitizeDocId(payment.customerId),
    amount: Math.max(1, Number(payment.amount) || 1),
    paymentMethod: safeMethod,
    date: (payment.date || new Date().toISOString()).slice(0, 64),
    note: payment.note?.trim() ? payment.note.trim().slice(0, 500) : undefined,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreSupplierPayload(
  supplier: Supplier,
  isCreate: boolean
): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(supplier.id),
    name: (supplier.name.trim() || 'Supplier').slice(0, 160),
    phone: (supplier.phone.trim() || 'N/A').slice(0, 40),
    address: supplier.address?.trim() ? supplier.address.trim().slice(0, 500) : undefined,
    notes: supplier.notes?.trim() ? supplier.notes.trim().slice(0, 1000) : undefined,
    totalPurchased: Math.max(0, Math.round(Number(supplier.totalPurchased) || 0)),
    totalPaid: Math.max(0, Math.round(Number(supplier.totalPaid) || 0)),
    totalDue: Math.max(0, Math.round(Number(supplier.totalDue) || 0)),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestorePurchasePayload(pur: Purchase, isCreate: boolean): Record<string, unknown> {
  const safeDate = (pur.date || new Date().toISOString()).slice(0, 64);
  return stripUndefinedDeep({
    id: sanitizeDocId(pur.id),
    supplierId: pur.supplierId ? sanitizeDocId(pur.supplierId) : undefined,
    productId: sanitizeDocId(pur.productId),
    productName: (pur.productName?.trim() || 'Product').slice(0, 240),
    supplierName: (pur.supplierName?.trim() || 'Supplier').slice(0, 160),
    supplierPhone: pur.supplierPhone?.trim() ? pur.supplierPhone.trim().slice(0, 40) : undefined,
    quantity: Math.max(1, Math.floor(Number(pur.quantity) || 1)),
    unitCost: Math.max(0, Number(pur.unitCost) || 0),
    items:
      Array.isArray(pur.items) && pur.items.length > 0
        ? pur.items.slice(0, 50).map((it) => ({
            productId: sanitizeDocId(it.productId),
            productName: (it.productName || 'Product').slice(0, 240),
            quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
            unitCost: Math.max(0, Number(it.unitCost) || 0),
            lineTotal: Math.max(0, Number(it.lineTotal) || 0),
          }))
        : undefined,
    totalCost: Math.max(0, Number(pur.totalCost) || 0),
    paidAmount:
      typeof pur.paidAmount === 'number' && pur.paidAmount >= 0 ? pur.paidAmount : undefined,
    dueAmount: typeof pur.dueAmount === 'number' && pur.dueAmount >= 0 ? pur.dueAmount : undefined,
    paymentMethod: pur.paymentMethod,
    date: safeDate,
    notes: pur.notes?.trim() ? pur.notes.trim().slice(0, 1000) : undefined,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreSupplierPaymentPayload(
  spay: SupplierPayment,
  isCreate: boolean
): Record<string, unknown> {
  const safeMethod =
    spay.paymentMethod === 'bKash' ||
    spay.paymentMethod === 'Nagad' ||
    spay.paymentMethod === 'Rocket' ||
    spay.paymentMethod === 'Card'
      ? spay.paymentMethod
      : 'Cash';
  return stripUndefinedDeep({
    id: sanitizeDocId(spay.id),
    supplierId: sanitizeDocId(spay.supplierId),
    supplierName: (spay.supplierName?.trim() || 'Supplier').slice(0, 160),
    purchaseId: spay.purchaseId ? sanitizeDocId(spay.purchaseId) : undefined,
    amount: Math.max(1, Number(spay.amount) || 1),
    paymentMethod: safeMethod,
    date: (spay.date || new Date().toISOString()).slice(0, 64),
    note: spay.note?.trim() ? spay.note.trim().slice(0, 500) : undefined,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreExpensePayload(exp: Expense, isCreate: boolean): Record<string, unknown> {
  const rawDate = (exp.date || '').trim();
  const safeDate =
    rawDate.length >= 8 ? rawDate.slice(0, 64) : toLocalDateKey(new Date().toISOString());
  const safeMethod =
    exp.paymentMethod === 'bKash' ||
    exp.paymentMethod === 'Nagad' ||
    exp.paymentMethod === 'Rocket' ||
    exp.paymentMethod === 'Card'
      ? exp.paymentMethod
      : 'Cash';
  return stripUndefinedDeep({
    id: sanitizeDocId(exp.id),
    date: safeDate,
    category: EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : 'Other',
    amount: Math.max(0, Math.round(Number(exp.amount) || 0)),
    paymentMethod: safeMethod,
    note: exp.note?.trim() ? exp.note.trim().slice(0, 500) : undefined,
    createdBy: exp.createdBy,
    updatedBy: exp.updatedBy,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreSalePayload(sale: Sale, isCreate: boolean): Record<string, unknown> {
  return stripUndefinedDeep({
    id: sanitizeDocId(sale.id),
    invoiceNumber: (sale.invoiceNumber || 'INV').slice(0, 64),
    date: (sale.date || new Date().toISOString()).slice(0, 64),
    customerId: sale.customerId ? sanitizeDocId(sale.customerId) : undefined,
    customerName: (sale.customerName || 'Walk-in Customer').slice(0, 160),
    customerPhone: (sale.customerPhone || 'N/A').slice(0, 40),
    items: (sale.items ?? []).slice(0, 100),
    subtotal: Math.max(0, Number(sale.subtotal) || 0),
    discount: Math.max(0, Number(sale.discount) || 0),
    deliveryCharge:
      typeof sale.deliveryCharge === 'number' && sale.deliveryCharge >= 0
        ? sale.deliveryCharge
        : undefined,
    total: Math.max(0, Number(sale.total) || 0),
    paidAmount: Math.max(0, Number(sale.paidAmount) || 0),
    dueAmount: Math.max(0, Number(sale.dueAmount) || 0),
    profit: Number(sale.profit) || 0,
    paymentType: sale.paymentType,
    transactionId: sale.transactionId?.trim() ? sale.transactionId.trim().slice(0, 120) : undefined,
    senderPhone: sale.senderPhone?.trim() ? sale.senderPhone.trim().slice(0, 40) : undefined,
    notes: sale.notes?.trim() ? sale.notes.trim().slice(0, 1000) : undefined,
    createdBy: sale.createdBy,
    updatedBy: sale.updatedBy,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreOrderCreatePayload(order: CustomerOrder): Record<string, unknown> {
  const oid = sanitizeDocId(order.id);
  const rawPhone = (order.customerPhone || '').trim();
  const validPhone = rawPhone.length >= 6 ? rawPhone : (rawPhone || '0100000000').padEnd(6, '0');
  return stripUndefinedDeep({
    id: oid,
    orderNumber: (order.orderNumber || oid).slice(0, 64),
    customerAccountId: order.customerAccountId?.slice(0, 128),
    customerName: (order.customerName.trim() || 'Customer').slice(0, 160),
    customerPhone: validPhone.slice(0, 40),
    customerEmail: order.customerEmail?.trim() ? order.customerEmail.trim().slice(0, 200) : undefined,
    address: order.address?.trim() ? order.address.trim().slice(0, 500) : undefined,
    customerIp: sanitizeIpAddress(order.customerIp),
    paymentMethod: order.paymentMethod || 'Cash',
    transactionId: order.transactionId?.trim() ? order.transactionId.trim().slice(0, 120) : undefined,
    senderPhone: order.senderPhone?.trim() ? order.senderPhone.trim().slice(0, 40) : undefined,
    couponCode: order.couponCode?.trim() ? order.couponCode.trim().slice(0, 64) : undefined,
    discount: typeof order.discount === 'number' && order.discount >= 0 ? order.discount : undefined,
    notes: order.notes?.trim() ? order.notes.trim().slice(0, 1000) : undefined,
    items: (order.items ?? []).slice(0, 50),
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    deliveryCharge: Math.max(0, Number(order.deliveryCharge) || 0),
    total: Math.max(0, Number(order.total) || 0),
    status: 'Pending' as const,
    paymentStatus: 'Pending' as const,
    paymentAmount:
      typeof order.paymentAmount === 'number' && order.paymentAmount >= 0
        ? order.paymentAmount
        : Math.max(0, Number(order.total) || 0),
    advanceAmount:
      typeof order.advanceAmount === 'number' && order.advanceAmount >= 0
        ? order.advanceAmount
        : undefined,
    remainingDue:
      typeof order.remainingDue === 'number' && order.remainingDue >= 0
        ? order.remainingDue
        : undefined,
    isPaid: false,
    ...(typeof order.stockDeducted === 'boolean' ? { stockDeducted: order.stockDeducted } : {}),
    date: (order.date || new Date().toISOString()).slice(0, 64),
    createdBy: {
      name: (order.customerName.trim() || 'Customer').slice(0, 160),
      role: 'customer' as const,
      phone: validPhone.slice(0, 40),
      at: (order.date || new Date().toISOString()).slice(0, 64),
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreOrderSyncPayload(
  order: CustomerOrder,
  isCreate: boolean
): Record<string, unknown> {
  const oid = sanitizeDocId(order.id);
  const rawPhone = (order.customerPhone || '').trim();
  const validPhone = rawPhone.length >= 6 ? rawPhone : (rawPhone || '0100000000').padEnd(6, '0');
  return stripUndefinedDeep({
    id: oid,
    orderNumber: (order.orderNumber || oid).slice(0, 64),
    customerUid: order.customerUid ? sanitizeDocId(order.customerUid) : undefined,
    customerAccountId: order.customerAccountId?.slice(0, 128),
    customerName: (order.customerName.trim() || 'Customer').slice(0, 160),
    customerPhone: validPhone.slice(0, 40),
    customerEmail: order.customerEmail?.trim() ? order.customerEmail.trim().slice(0, 200) : undefined,
    address: order.address?.trim() ? order.address.trim().slice(0, 500) : undefined,
    customerIp: sanitizeIpAddress(order.customerIp),
    paymentMethod: order.paymentMethod || 'Cash',
    paymentStatus: order.paymentStatus || 'Pending',
    paymentAmount:
      typeof order.paymentAmount === 'number' && order.paymentAmount >= 0
        ? order.paymentAmount
        : Math.max(0, Number(order.total) || 0),
    advanceAmount:
      typeof order.advanceAmount === 'number' && order.advanceAmount >= 0
        ? order.advanceAmount
        : undefined,
    remainingDue:
      typeof order.remainingDue === 'number' && order.remainingDue >= 0
        ? order.remainingDue
        : undefined,
    isPaid: Boolean(order.isPaid),
    paymentVerifiedAt: order.paymentVerifiedAt?.slice(0, 64),
    paymentRejectedAt: order.paymentRejectedAt?.slice(0, 64),
    paymentVerifiedBy: order.paymentVerifiedBy?.slice(0, 160),
    transactionId: order.transactionId?.trim() ? order.transactionId.trim().slice(0, 120) : undefined,
    senderPhone: order.senderPhone?.trim() ? order.senderPhone.trim().slice(0, 40) : undefined,
    couponCode: order.couponCode?.trim() ? order.couponCode.trim().slice(0, 64) : undefined,
    discount: typeof order.discount === 'number' && order.discount >= 0 ? order.discount : undefined,
    notes: order.notes?.trim() ? order.notes.trim().slice(0, 1000) : undefined,
    items: (order.items ?? []).slice(0, 50),
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    deliveryCharge: Math.max(0, Number(order.deliveryCharge) || 0),
    total: Math.max(0, Number(order.total) || 0),
    status: order.status || 'Pending',
    date: (order.date || new Date().toISOString()).slice(0, 64),
    processedAt: order.processedAt?.slice(0, 64),
    deliveredAt: order.deliveredAt?.slice(0, 64),
    phoneConfirmed: typeof order.phoneConfirmed === 'boolean' ? order.phoneConfirmed : undefined,
    phoneConfirmedAt: order.phoneConfirmedAt?.slice(0, 64),
    courierName: order.courierName?.trim() ? order.courierName.trim().slice(0, 120) : undefined,
    saleId: order.saleId ? order.saleId.slice(0, 128) : undefined,
    invoiceNumber: order.invoiceNumber?.slice(0, 64),
    ...(typeof order.stockDeducted === 'boolean' ? { stockDeducted: order.stockDeducted } : {}),
    createdBy: order.createdBy,
    updatedBy: order.updatedBy,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

function buildFirestoreOrderUpdateOnlyPayload(order: CustomerOrder): Record<string, unknown> {
  return stripUndefinedDeep({
    status: order.status || 'Pending',
    processedAt: order.processedAt?.slice(0, 64),
    deliveredAt: order.deliveredAt?.slice(0, 64),
    phoneConfirmed: typeof order.phoneConfirmed === 'boolean' ? order.phoneConfirmed : undefined,
    phoneConfirmedAt: order.phoneConfirmedAt?.slice(0, 64),
    courierName: order.courierName?.trim() ? order.courierName.trim().slice(0, 120) : undefined,
    saleId: order.saleId ? order.saleId.slice(0, 128) : undefined,
    invoiceNumber: order.invoiceNumber?.slice(0, 64),
    paymentMethod: order.paymentMethod || 'Cash',
    paymentStatus: order.paymentStatus || 'Pending',
    paymentAmount:
      typeof order.paymentAmount === 'number' && order.paymentAmount >= 0
        ? order.paymentAmount
        : Math.max(0, Number(order.total) || 0),
    advanceAmount:
      typeof order.advanceAmount === 'number' && order.advanceAmount >= 0
        ? order.advanceAmount
        : undefined,
    remainingDue:
      typeof order.remainingDue === 'number' && order.remainingDue >= 0
        ? order.remainingDue
        : undefined,
    isPaid: Boolean(order.isPaid),
    paymentVerifiedAt: order.paymentVerifiedAt?.slice(0, 64),
    paymentRejectedAt: order.paymentRejectedAt?.slice(0, 64),
    paymentVerifiedBy: order.paymentVerifiedBy?.slice(0, 160),
    transactionId: order.transactionId?.trim() ? order.transactionId.trim().slice(0, 120) : undefined,
    senderPhone: order.senderPhone?.trim() ? order.senderPhone.trim().slice(0, 40) : undefined,
    deliveryCharge: Math.max(0, Number(order.deliveryCharge) || 0),
    total: Math.max(0, Number(order.total) || 0),
    discount: typeof order.discount === 'number' && order.discount >= 0 ? order.discount : undefined,
    notes: order.notes?.trim() ? order.notes.trim().slice(0, 1000) : undefined,
    ...(typeof order.stockDeducted === 'boolean' ? { stockDeducted: order.stockDeducted } : {}),
    updatedBy: order.updatedBy,
    updatedAt: serverTimestamp(),
  });
}

async function ensureAndUpdateOrder(
  oid: string,
  updateFields: Record<string, unknown>,
  fallbackOrder?: CustomerOrder
): Promise<void> {
  const orderRef = doc(db, 'orders', oid);
  try {
    await updateDoc(orderRef, updateFields);
  } catch (err) {
    if (isFirestoreNotFoundError(err) && fallbackOrder && fallbackOrder.items.length > 0) {
      await setDoc(orderRef, buildFirestoreOrderCreatePayload(fallbackOrder));
      await updateDoc(orderRef, updateFields);
      return;
    }
    throw err;
  }
}

function buildPublicShopPayload(settings: ShopSettings) {
  const normalizedPay = mergePaymentConfig(settings.paymentConfig, settings);
  return stripUndefinedDeep({
    shopName: settings.shopName,
    address: settings.address,
    phone: settings.phone,
    whatsappNumber: settings.whatsappNumber,
    defaultDeliveryCharge: settings.defaultDeliveryCharge ?? 100,
    insideDhakaDeliveryCharge:
      settings.insideDhakaDeliveryCharge ?? settings.defaultDeliveryCharge ?? 100,
    outsideDhakaDeliveryCharge: settings.outsideDhakaDeliveryCharge ?? 150,
    bkashNumber: normalizedPay.accounts.bKash.accountNumber || settings.bkashNumber,
    bkashType: normalizedPay.accounts.bKash.accountType || settings.bkashType,
    nagadNumber: normalizedPay.accounts.Nagad.accountNumber || settings.nagadNumber,
    nagadType: normalizedPay.accounts.Nagad.accountType || settings.nagadType,
    rocketNumber: normalizedPay.accounts.Rocket.accountNumber || settings.rocketNumber,
    paymentConfig: normalizedPay,
    logoUrl: settings.logoUrl,
    googlePlaceId: settings.googlePlaceId,
    googleMapVerified: settings.googleMapVerified,
    googleMapVerifiedAt: settings.googleMapVerifiedAt,
  });
}

function buildServerShopMetaPayload(settings: ShopSettings) {
  return stripUndefinedDeep({
    ...buildPublicShopPayload(settings),
    lowStockLimit: settings.lowStockLimit ?? 3,
    warrantyNote: (settings.warrantyNote ?? '').slice(0, 1500),
    orderSoundEnabled: settings.orderSoundEnabled ?? true,
  });
}

function computeCouponDiscount(coupon: Coupon, subtotal: number): number {
  if (subtotal <= 0) return 0;
  if (coupon.discountType === 'fixed') {
    return Math.min(subtotal, Math.max(0, Math.round(coupon.discountValue)));
  }
  const pct = Math.min(100, Math.max(0, coupon.discountValue));
  let disc = Math.round((subtotal * pct) / 100);
  if (coupon.maxDiscount && coupon.maxDiscount > 0) {
    disc = Math.min(disc, Math.round(coupon.maxDiscount));
  }
  return Math.min(subtotal, disc);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoreState>(loadInitialState);
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [sessionRestoreReady, setSessionRestoreReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [customerProfileLoading, setCustomerProfileLoading] = useState(false);
  const [restockedNotification, setRestockedNotification] =
    useState<RestockedNotification | null>(null);
  const autoSeededRef = useRef(false);
  const tabIdRef = useRef(generateId('tab'));
  const skipNextBroadcastRef = useRef(false);
  const initialProductTouches = useMemo(() => loadPersistedProductTouches(), []);
  const locallyTouchedProductsRef = useRef<Map<string, number>>(initialProductTouches.touched);
  const locallyDeletedProductsRef = useRef<Set<string>>(initialProductTouches.deleted);
  const lastLocalMutationAtRef = useRef(0);
  const lastProductsMutationAtRef = useRef(0);
  const serverProductsUpdatedAtRef = useRef(0);
  const cloudHandledOrderStockIdsRef = useRef<Set<string>>(new Set());
  const markProductTouched = useCallback((productId: string) => {
    const nowMs = Date.now();
    lastLocalMutationAtRef.current = nowMs;
    lastProductsMutationAtRef.current = nowMs;
    locallyTouchedProductsRef.current.set(productId, nowMs);
    locallyDeletedProductsRef.current.delete(productId);
    savePersistedProductTouches(
      locallyTouchedProductsRef.current,
      locallyDeletedProductsRef.current
    );
  }, []);
  const markProductDeleted = useCallback((productId: string) => {
    const nowMs = Date.now();
    lastLocalMutationAtRef.current = nowMs;
    lastProductsMutationAtRef.current = nowMs;
    locallyTouchedProductsRef.current.delete(productId);
    locallyDeletedProductsRef.current.add(productId);
    savePersistedProductTouches(
      locallyTouchedProductsRef.current,
      locallyDeletedProductsRef.current
    );
  }, []);
  const locallyTouchedConfigRef = useRef<Map<ConfigTouchKey, number>>(
    loadPersistedConfigTouches()
  );
  const markConfigTouched = useCallback((key: ConfigTouchKey) => {
    const nowMs = Date.now();
    lastLocalMutationAtRef.current = nowMs;
    locallyTouchedConfigRef.current.set(key, nowMs);
    savePersistedConfigTouches(locallyTouchedConfigRef.current);
  }, []);
  const clearConfigTouched = useCallback((key: ConfigTouchKey) => {
    if (locallyTouchedConfigRef.current.delete(key)) {
      savePersistedConfigTouches(locallyTouchedConfigRef.current);
    }
  }, []);
  const clientReservedByProdRef = useRef<Map<string, number>>(new Map());
  const localPreDeductedOrderQtyRef = useRef<Map<string, Map<string, number>>>(new Map());
  const cloudPreDeductedOrderQtyRef = useRef<Map<string, Map<string, number>>>(new Map());
  const hasInitialOrdersSnapRef = useRef(false);
  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const staffTokenRef = useRef<string | null>(null);
  const ownerPinTokenRef = useRef<string | null>(null);
  const bootRestoreDoneRef = useRef(false);
  const ownerHydratedRef = useRef(false);
  const lastOwnerWriteAtRef = useRef(0);
  const firebasePulledRef = useRef(false);
  const prevFirebaseUidRef = useRef<string | null>(null);
  const productsRef = useRef<Product[]>(state.products);
  productsRef.current = state.products;
  const homePageRef = useRef<HomePageConfig | undefined>(state.homePage);
  homePageRef.current = state.homePage;
  const siteSeoRef = useRef<SiteSeoConfig | undefined>(state.siteSeo);
  siteSeoRef.current = state.siteSeo;
  const settingsRef = useRef<ShopSettings>(state.settings);
  settingsRef.current = state.settings;
  const customerOrdersRef = useRef<CustomerOrder[]>(state.customerOrders ?? []);
  customerOrdersRef.current = state.customerOrders ?? [];
  const customersRef = useRef<Customer[]>(state.customers);
  customersRef.current = state.customers;
  const salesRef = useRef<Sale[]>(state.sales);
  salesRef.current = state.sales;
  const duePaymentsRef = useRef<DuePayment[]>(state.duePayments);
  duePaymentsRef.current = state.duePayments;
  const purchasesRef = useRef<Purchase[]>(state.purchases);
  purchasesRef.current = state.purchases;
  const suppliersRef = useRef<Supplier[]>(state.suppliers ?? []);
  suppliersRef.current = state.suppliers ?? [];
  const supplierPaymentsRef = useRef<SupplierPayment[]>(state.supplierPayments ?? []);
  supplierPaymentsRef.current = state.supplierPayments ?? [];
  const expensesRef = useRef<Expense[]>(state.expenses ?? []);
  expensesRef.current = state.expenses ?? [];
  const stockRequestsRef = useRef<StockRequest[]>(state.stockRequests ?? []);
  stockRequestsRef.current = state.stockRequests ?? [];
  const reviewsRef = useRef<ReviewRecord[]>(state.reviews ?? []);
  reviewsRef.current = state.reviews ?? [];
  const questionsRef = useRef<QuestionRecord[]>(state.questions ?? []);
  questionsRef.current = state.questions ?? [];
  const brandsRef = useRef<BrandItem[]>(state.brands ?? []);
  brandsRef.current = state.brands ?? [];
  const combosRef = useRef<ComboOffer[]>(state.combos ?? []);
  combosRef.current = state.combos ?? [];
  const couponsRef = useRef<Coupon[]>(state.coupons ?? []);
  couponsRef.current = state.coupons ?? [];

  type LedgerCollectionKey =
    | 'customerOrders'
    | 'sales'
    | 'customers'
    | 'duePayments'
    | 'purchases'
    | 'suppliers'
    | 'supplierPayments'
    | 'expenses'
    | 'stockRequests'
    | 'reviews'
    | 'questions'
    | 'coupons';
  const touchedLedgerIdsRef = useRef<Map<LedgerCollectionKey, Map<string, number>>>(new Map());
  const deletedLedgerIdsRef = useRef<Map<LedgerCollectionKey, Set<string>>>(new Map());
  const pendingOwnerPatchRef = useRef<Record<string, unknown>>({});
  const pendingOwnerPatchTsRef = useRef<Map<string, number>>(new Map());

  const markLedgerTouched = useCallback((col: LedgerCollectionKey, id: string) => {
    if (!id) return;
    const nowMs = Date.now();
    lastLocalMutationAtRef.current = nowMs;
    let map = touchedLedgerIdsRef.current.get(col);
    if (!map) {
      map = new Map();
      touchedLedgerIdsRef.current.set(col, map);
    }
    map.set(id, nowMs);
    const delSet = deletedLedgerIdsRef.current.get(col);
    if (delSet) delSet.delete(id);
  }, []);

  const markLedgerDeleted = useCallback((col: LedgerCollectionKey, id: string) => {
    if (!id) return;
    const nowMs = Date.now();
    lastLocalMutationAtRef.current = nowMs;
    let set = deletedLedgerIdsRef.current.get(col);
    if (!set) {
      set = new Set();
      deletedLedgerIdsRef.current.set(col, set);
    }
    set.add(id);
    touchedLedgerIdsRef.current.get(col)?.delete(id);
  }, []);

  const mergeLedgerNonDestructive = useCallback(
    <T extends { id: string; updatedAt?: string }>(
      col: LedgerCollectionKey,
      prevList: T[],
      incomingList: T[],
      options?: { sortByDate?: (a: T, b: T) => number; preserveAllPrev?: boolean }
    ): T[] => {
      const delSet = deletedLedgerIdsRef.current.get(col);
      const touchMap = touchedLedgerIdsRef.current.get(col);
      const nowMs = Date.now();
      const filteredIncoming = incomingList.filter((item) => item?.id && !delSet?.has(item.id));
      const filteredPrev = prevList.filter((item) => item?.id && !delSet?.has(item.id));

      if (filteredIncoming.length === 0 && filteredPrev.length > 0) {
        return options?.sortByDate ? [...filteredPrev].sort(options.sortByDate) : filteredPrev;
      }

      const prevById = new Map<string, T>();
      for (const item of filteredPrev) {
        prevById.set(item.id, item);
      }
      const incomingIds = new Set<string>();
      const merged: T[] = [];

      for (const inc of filteredIncoming) {
        incomingIds.add(inc.id);
        const prevItem = prevById.get(inc.id);
        const touchedAt = touchMap?.get(inc.id);
        if (prevItem && touchedAt !== undefined && nowMs - touchedAt < 30000) {
          const prevMs = prevItem.updatedAt ? new Date(prevItem.updatedAt).getTime() || 0 : 0;
          const incMs = inc.updatedAt ? new Date(inc.updatedAt).getTime() || 0 : 0;
          if (nowMs - touchedAt < 6000 || prevMs > incMs + 500) {
            merged.push(prevItem);
            continue;
          }
        }
        merged.push(inc);
      }

      for (const prevItem of filteredPrev) {
        if (incomingIds.has(prevItem.id)) continue;
        const touchedAt = touchMap?.get(prevItem.id);
        if (options?.preserveAllPrev || (touchedAt !== undefined && nowMs - touchedAt < 180000)) {
          merged.push(prevItem);
        }
      }

      if (options?.sortByDate) {
        merged.sort(options.sortByDate);
      }
      return merged;
    },
    []
  );

  const mergeIncomingProductsNonDestructive = useCallback(
    (prevProducts: Product[], incomingProducts: Product[], forceReplace = false): Product[] => {
      const deletedSet = locallyDeletedProductsRef.current;
      const nowMs = Date.now();
      const prevById = new Map(prevProducts.map((p) => [p.id, p]));
      const filteredIncoming = incomingProducts.filter((p) => p && p.id && !deletedSet.has(p.id));
      const incomingById = new Map(filteredIncoming.map((p) => [p.id, p]));
      const merged: Product[] = [];

      for (const inc of filteredIncoming) {
        const prevItem = prevById.get(inc.id);
        const touchedAt = locallyTouchedProductsRef.current.get(inc.id);
        if (prevItem && touchedAt !== undefined && nowMs - touchedAt < 30000) {
          const prevMs = new Date(prevItem.updatedAt || 0).getTime() || 0;
          const incMs = new Date(inc.updatedAt || 0).getTime() || 0;
          if (nowMs - touchedAt < 4000 || prevMs > incMs + 500) {
            merged.push(prevItem);
            continue;
          }
        }
        merged.push(inc);
      }

      if (!forceReplace) {
        for (const prevItem of prevProducts) {
          if (incomingById.has(prevItem.id) || deletedSet.has(prevItem.id)) continue;
          const touchedAt = locallyTouchedProductsRef.current.get(prevItem.id);
          if (touchedAt !== undefined && nowMs - touchedAt < 120000) {
            merged.push(prevItem);
          }
        }
      }

      merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return normalizeProducts(merged);
    },
    []
  );
  const [ownerSessionUnlocked, setOwnerSessionUnlocked] = useState<boolean>(false);
  const ownerSessionUnlockedRef = useRef(ownerSessionUnlocked);
  ownerSessionUnlockedRef.current = ownerSessionUnlocked;
  const [staffUser, setStaffUser] = useState<StaffAccountPublic | null>(null);
  const staffUserRef = useRef(staffUser);
  staffUserRef.current = staffUser;

  const [readOrderIdsList, setReadOrderIdsList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(ORDER_NOTIF_READ_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string').slice(-200)
        : [];
    } catch {
      return [];
    }
  });

  const [lastBackupDate, setLastBackupDate] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_DATE_KEY);
    } catch {
      return null;
    }
  });
  const [dismissedReminderDate, setDismissedReminderDate] = useState<string | null>(
    () => {
      try {
        return localStorage.getItem(BACKUP_REMINDER_DISMISSED_KEY);
      } catch {
        return null;
      }
    }
  );

  const isFirebaseAdmin = Boolean(
    !staffUser &&
      firebaseUser &&
      firebaseUser.emailVerified &&
      isEmailAllowedAdmin(firebaseUser.email, state.settings.allowedAdminEmails)
  );
  const isFirebaseAdminRef = useRef(isFirebaseAdmin);
  isFirebaseAdminRef.current = isFirebaseAdmin;

  const accountRole: StaffUserRole = !staffUser
    ? 'Owner'
    : normalizeStaffUserRole(staffUser.accountRole, staffUser.allowedTabs);
  const accountRoleRef = useRef<StaffUserRole>(accountRole);
  accountRoleRef.current = accountRole;

  const isReadOnly = isRoleReadOnly(accountRole);
  const isEditorOnly = accountRole === 'Editor';
  const isSalesStaffOnly = accountRole === 'Sales Staff';

  const adminRole: AdminRole = !staffUser || accountRole === 'Owner' ? 'owner' : 'staff';

  const staffAllowedTabs = useMemo<NavTab[]>(() => {
    if (!staffUser) return ALL_MANAGEABLE_PERMISSION_TABS;
    return enforceRoleAllowedTabs(accountRole, staffUser.allowedTabs);
  }, [staffUser, accountRole]);
  const staffAllowedTabsRef = useRef<NavTab[]>(staffAllowedTabs);
  staffAllowedTabsRef.current = staffAllowedTabs;

  const staffHasTab = useCallback(
    (tab: NavTab): boolean => {
      if (!staffUser || accountRole === 'Owner') return true;
      if (tab === 'staff-accounts') return false;
      return staffAllowedTabs.includes(tab);
    },
    [staffUser, accountRole, staffAllowedTabs]
  );

  const canViewFinancials = useMemo(() => {
    if (!staffUser) return true;
    return canRoleViewFinancials(accountRole, staffAllowedTabs);
  }, [staffUser, accountRole, staffAllowedTabs]);
  const canViewFinancialsRef = useRef(canViewFinancials);
  canViewFinancialsRef.current = canViewFinancials;

  const getOwnerAuthHeader = useCallback(async (): Promise<string | null> => {
    if (isFirebaseAdminRef.current && auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    if (staffUserRef.current && staffTokenRef.current && accountRoleRef.current === 'Owner') {
      return staffTokenRef.current;
    }
    if (ownerSessionUnlockedRef.current && ownerPinTokenRef.current) {
      return ownerPinTokenRef.current;
    }
    return null;
  }, []);

  const getApiAuthHeader = useCallback(async (): Promise<string | null> => {
    if (staffUserRef.current && staffTokenRef.current) {
      return staffTokenRef.current;
    }
    return getOwnerAuthHeader();
  }, [getOwnerAuthHeader]);

  const currentActor: AuditActor = useMemo(() => {
    const now = new Date().toISOString();
    if (staffUser) {
      return {
        id: staffUser.id,
        name: staffUser.name,
        role: accountRole === 'Owner' ? 'owner' : 'staff',
        accountRole,
        phone: staffUser.phone,
        at: now,
      };
    }
    return {
      ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
      name:
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email?.split('@')[0] ||
        'Owner',
      role: 'owner',
      accountRole: 'Owner',
      ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
      at: now,
    };
  }, [staffUser, accountRole, firebaseUser]);

  const orderSoundEnabled = state.settings.orderSoundEnabled ?? true;
  const orderSoundEnabledRef = useRef(orderSoundEnabled);
  orderSoundEnabledRef.current = orderSoundEnabled;

  const todayKey = toLocalDateKey(new Date().toISOString());
  const backupNeededToday = lastBackupDate !== todayKey;
  const backupReminderDismissedToday = dismissedReminderDate === todayKey;

  const dismissBackupReminderToday = useCallback(() => {
    const today = toLocalDateKey(new Date().toISOString());
    setDismissedReminderDate(today);
    try {
      localStorage.setItem(BACKUP_REMINDER_DISMISSED_KEY, today);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart.slice(0, 100)));
    } catch {
      // ignore cart storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      // Never write customer PII, orders, or admin ledgers into shared browser storage
      const persistPayload = sanitizePublicStoreState(state);
      const serialized = JSON.stringify(persistPayload);
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch {
        const trimmed = stripLargeInlineDataUris(persistPayload);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      }
      if (!skipNextBroadcastRef.current && typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('best_laptop_bd_sync');
        ch.postMessage({ sender: tabIdRef.current, state: persistPayload });
        ch.close();
      }
    } catch (err) {
      console.error('Failed to persist store to localStorage:', err);
    } finally {
      skipNextBroadcastRef.current = false;
    }
  }, [state]);

  // Cross-tab synchronization for public storefront data and active admin order notifications
  useEffect(() => {
    const applyExternalState = (incoming: Partial<StoreState> | null | undefined) => {
      if (!incoming || !Array.isArray(incoming.products)) return;
      if (Date.now() - lastLocalMutationAtRef.current < 1500) return;
      skipNextBroadcastRef.current = true;
      const nowMs = Date.now();
      setState((prev) => {
        const isConfigProtected = (k: ConfigTouchKey) => {
          const t = locallyTouchedConfigRef.current.get(k);
          return t !== undefined && nowMs - t < 5000;
        };
        return {
          ...prev,
          products: mergeIncomingProductsNonDestructive(
            prev.products,
            incoming.products ?? prev.products
          ),
          combos:
            Array.isArray(incoming.combos) && !isConfigProtected('combos')
              ? incoming.combos
              : prev.combos,
          brands:
            Array.isArray(incoming.brands) && !isConfigProtected('brands')
              ? incoming.brands
              : prev.brands,
          homePage:
            incoming.homePage && !isConfigProtected('homePage')
              ? mergeHomePage(incoming.homePage)
              : prev.homePage,
          siteSeo:
            incoming.siteSeo && !isConfigProtected('siteSeo')
              ? mergeSiteSeo(incoming.siteSeo)
              : prev.siteSeo,
        };
      });
    };

    const mergeIncomingOrder = (incomingOrder: CustomerOrder | undefined, notifyIfNew: boolean) => {
      if (!incomingOrder || !incomingOrder.id) return;
      if (customerProfile) return;
      const canReceiveAdminOrders =
        isFirebaseAdminRef.current ||
        ownerSessionUnlockedRef.current ||
        Boolean(staffUserRef.current);
      if (!canReceiveAdminOrders) return;

      const isNewSeen = !seenOrderIdsRef.current.has(incomingOrder.id);
      if (isNewSeen) {
        seenOrderIdsRef.current.add(incomingOrder.id);
      }

      setState((prev) => {
        const list = prev.customerOrders ?? [];
        const exists = list.some((o) => o.id === incomingOrder.id);
        const nextOrders = exists
          ? list.map((o) => (o.id === incomingOrder.id ? { ...o, ...incomingOrder } : o))
          : [incomingOrder, ...list];
        nextOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        return {
          ...prev,
          customerOrders: nextOrders,
        };
      });

      if (notifyIfNew && isNewSeen && incomingOrder.status === 'Pending') {
        triggerNewOrderAlertRef.current(incomingOrder);
      }
    };

    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('best_laptop_bd_sync');
      ch.onmessage = (
        ev: MessageEvent<{
          sender?: string;
          type?: 'new-order' | 'order-updated';
          order?: CustomerOrder;
          state?: StoreState;
        }>
      ) => {
        if (!ev.data || ev.data.sender === tabIdRef.current) return;
        if (ev.data.type === 'new-order' && ev.data.order) {
          mergeIncomingOrder(ev.data.order, true);
          return;
        }
        if (ev.data.type === 'order-updated' && ev.data.order) {
          mergeIncomingOrder(ev.data.order, false);
          return;
        }
        applyExternalState(ev.data.state);
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as Partial<StoreState>;
        applyExternalState(parsed);
      } catch {
        // ignore invalid json
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      ch?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, [customerProfile]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (
      text: string,
      type: ToastMessage['type'] = 'success',
      options?: { orderId?: string; actionLabel?: string; durationMs?: number }
    ) => {
      const id = generateId('toast');
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          type,
          text,
          orderId: options?.orderId,
          actionLabel: options?.actionLabel,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, options?.durationMs ?? 3600);
    },
    []
  );

  const persistReadOrderIds = useCallback((nextList: string[]) => {
    const capped = nextList.slice(-200);
    try {
      localStorage.setItem(ORDER_NOTIF_READ_KEY, JSON.stringify(capped));
    } catch {
      // ignore storage errors
    }
    return capped;
  }, []);

  const markOrderNotificationRead = useCallback(
    (orderId: string) => {
      if (!orderId) return;
      setReadOrderIdsList((prev) => {
        if (prev.includes(orderId)) return prev;
        return persistReadOrderIds([...prev, orderId]);
      });
    },
    [persistReadOrderIds]
  );

  const markAllOrderNotificationsRead = useCallback(() => {
    const pendingIds = (state.customerOrders ?? [])
      .filter((o) => o.status === 'Pending')
      .map((o) => o.id);
    if (pendingIds.length === 0) return;
    setReadOrderIdsList((prev) => {
      const set = new Set(prev);
      let changed = false;
      for (const id of pendingIds) {
        if (!set.has(id)) {
          set.add(id);
          changed = true;
        }
      }
      if (!changed) return prev;
      return persistReadOrderIds(Array.from(set));
    });
  }, [state.customerOrders, persistReadOrderIds]);

  const readOrderIdsSet = useMemo(() => new Set(readOrderIdsList), [readOrderIdsList]);

  const orderNotifications = useMemo<OrderNotificationItem[]>(() => {
    const pending = (state.customerOrders ?? [])
      .filter((o) => o.status === 'Pending')
      .slice(0, 30);
    return pending.map((o) => ({
      id: o.id,
      orderId: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      total: o.total,
      itemCount: (o.items ?? []).reduce((s, it) => s + (it.quantity || 1), 0),
      date: o.date,
      read: readOrderIdsSet.has(o.id),
    }));
  }, [state.customerOrders, readOrderIdsSet]);

  const unreadOrderCount = useMemo(
    () => orderNotifications.filter((n) => !n.read).length,
    [orderNotifications]
  );

  const triggerNewOrderAlert = useCallback(
    (order: CustomerOrder) => {
      if (orderSoundEnabledRef.current) {
        playOrderNotificationSound();
      }
      notify(
        `New order #${order.orderNumber}, ${order.customerName}, ${formatBDT(order.total)}`,
        'info',
        {
          orderId: order.id,
          actionLabel: 'View Orders',
          durationMs: 7000,
        }
      );
    },
    [notify]
  );
  const triggerNewOrderAlertRef = useRef(triggerNewOrderAlert);
  triggerNewOrderAlertRef.current = triggerNewOrderAlert;

  // Prime Web Audio context for admin sessions on first user interaction
  useEffect(() => {
    if (!isFirebaseAdmin && !ownerSessionUnlocked && !staffUser) return;
    const unlockAudio = () => {
      primeOrderNotificationAudio();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [isFirebaseAdmin, ownerSessionUnlocked, staffUser]);

  const applySanitizedStaffWorkspace = useCallback(
    (
      workspace: {
        products?: Product[];
        customerOrders?: CustomerOrder[];
        sales?: Sale[];
        customers?: Customer[];
        duePayments?: DuePayment[];
        purchases?: Purchase[];
        suppliers?: Supplier[];
        supplierPayments?: SupplierPayment[];
        expenses?: Expense[];
        combos?: ComboOffer[];
        coupons?: Coupon[];
        brands?: BrandItem[];
        reviews?: ReviewRecord[];
        questions?: QuestionRecord[];
        stockRequests?: StockRequest[];
        homePage?: HomePageConfig;
        siteSeo?: SiteSeoConfig;
        shopMeta?: Partial<ShopSettings>;
      },
      staffOverride?: StaffAccountPublic | null
    ) => {
      const effectiveRole = staffOverride
        ? normalizeStaffUserRole(staffOverride.accountRole, staffOverride.allowedTabs)
        : accountRoleRef.current;
      const effectiveTabs = enforceRoleAllowedTabs(
        effectiveRole,
        staffOverride?.allowedTabs ?? staffAllowedTabsRef.current
      );
      const canFinance = canRoleViewFinancials(effectiveRole, effectiveTabs);
      const canCustDue =
        effectiveRole !== 'Cashier' &&
        effectiveRole !== 'Sales Staff' &&
        effectiveRole !== 'Editor' &&
        hasAnyCustomerDueTab(effectiveTabs);

      setState((prev) => {
        const nowMs = Date.now();
        const isCfgRecentlyTouched = (k: ConfigTouchKey) => {
          const t = locallyTouchedConfigRef.current.get(k);
          return t !== undefined && nowMs - t < 5000;
        };
        const mergedProducts = Array.isArray(workspace.products)
          ? mergeIncomingProductsNonDestructive(prev.products, workspace.products).map((p) =>
              canFinance
                ? p
                : {
                    ...p,
                    buyingPrice: 0,
                    notes: undefined,
                  }
            )
          : prev.products
              .filter((p) => !locallyDeletedProductsRef.current.has(p.id))
              .map((p) => (canFinance ? p : { ...p, buyingPrice: 0, notes: undefined }));

        return {
          ...prev,
          products: mergedProducts,
          customerOrders: Array.isArray(workspace.customerOrders)
            ? workspace.customerOrders.map((o) => ({
                ...o,
                items: (o.items ?? []).map((it) =>
                  canFinance ? it : { ...it, buyingPrice: 0 }
                ),
              }))
            : prev.customerOrders,
          sales: Array.isArray(workspace.sales)
            ? workspace.sales.map((s) => ({
                ...s,
                profit: canFinance ? s.profit : 0,
                items: (s.items ?? []).map((it) =>
                  canFinance ? it : { ...it, buyingPrice: 0 }
                ),
              }))
            : prev.sales,
          customers: Array.isArray(workspace.customers)
            ? workspace.customers.map((c) => ({
                ...c,
                totalPurchases: canCustDue ? c.totalPurchases : 0,
                totalDue: canCustDue ? c.totalDue : 0,
                createdAt: c.createdAt || new Date().toISOString(),
                updatedAt: c.updatedAt || new Date().toISOString(),
              }))
            : prev.customers,
          duePayments: Array.isArray(workspace.duePayments)
            ? workspace.duePayments
            : canCustDue
            ? prev.duePayments
            : [],
          purchases: Array.isArray(workspace.purchases)
            ? workspace.purchases
            : effectiveTabs.includes('purchases')
            ? prev.purchases
            : [],
          suppliers: Array.isArray(workspace.suppliers)
            ? workspace.suppliers
            : effectiveTabs.includes('purchases')
            ? prev.suppliers
            : [],
          supplierPayments: Array.isArray(workspace.supplierPayments)
            ? workspace.supplierPayments
            : effectiveTabs.includes('purchases')
            ? prev.supplierPayments
            : [],
          expenses: Array.isArray(workspace.expenses)
            ? workspace.expenses
            : canFinance
            ? prev.expenses
            : [],
          combos:
            Array.isArray(workspace.combos) && !isCfgRecentlyTouched('combos')
              ? workspace.combos
              : prev.combos,
          coupons:
            Array.isArray(workspace.coupons) && !isCfgRecentlyTouched('coupons')
              ? workspace.coupons
              : prev.coupons,
          brands:
            Array.isArray(workspace.brands) && !isCfgRecentlyTouched('brands')
              ? workspace.brands
              : prev.brands,
          reviews: Array.isArray(workspace.reviews) ? workspace.reviews : prev.reviews,
          questions: Array.isArray(workspace.questions) ? workspace.questions : prev.questions,
          stockRequests: Array.isArray(workspace.stockRequests)
            ? workspace.stockRequests
            : prev.stockRequests,
          homePage:
            workspace.homePage && !isCfgRecentlyTouched('homePage')
              ? mergeHomePage(workspace.homePage)
              : prev.homePage,
          siteSeo:
            workspace.siteSeo && !isCfgRecentlyTouched('siteSeo')
              ? mergeSiteSeo(workspace.siteSeo)
              : prev.siteSeo,
          settings:
            workspace.shopMeta && !isCfgRecentlyTouched('publicShop')
              ? mergeShopSettingsWithPayment(prev.settings, {
                  ...workspace.shopMeta,
                  adminPin: undefined,
                  allowedAdminEmails: undefined,
                })
              : prev.settings,
        };
      });
    },
    [mergeIncomingProductsNonDestructive]
  );

  const applyServerMetadata = useCallback(
    (meta?: { deletedProductIds?: unknown; moduleUpdatedAt?: unknown }) => {
      if (!meta) return;
      let prodChanged = false;
      if (Array.isArray(meta.deletedProductIds)) {
        for (const id of meta.deletedProductIds) {
          if (typeof id === 'string' && id.trim() && !locallyDeletedProductsRef.current.has(id.trim())) {
            locallyDeletedProductsRef.current.add(id.trim());
            locallyTouchedProductsRef.current.delete(id.trim());
            prodChanged = true;
          }
        }
      }
      if (prodChanged) {
        savePersistedProductTouches(
          locallyTouchedProductsRef.current,
          locallyDeletedProductsRef.current
        );
      }
      if (meta.moduleUpdatedAt && typeof meta.moduleUpdatedAt === 'object') {
        let cfgChanged = false;
        const modObj = meta.moduleUpdatedAt as Record<string, unknown>;
        for (const k of ALL_CONFIG_TOUCH_KEYS) {
          const val = modObj[k];
          if (typeof val === 'number' && Number.isFinite(val)) {
            const cur = locallyTouchedConfigRef.current.get(k) ?? 0;
            if (val > cur) {
              locallyTouchedConfigRef.current.set(k, val);
              cfgChanged = true;
            }
          }
        }
        if (typeof modObj.products === 'number' && Number.isFinite(modObj.products)) {
          serverProductsUpdatedAtRef.current = Math.max(
            serverProductsUpdatedAtRef.current,
            modObj.products
          );
        }
        if (cfgChanged) {
          savePersistedConfigTouches(locallyTouchedConfigRef.current);
        }
      }
    },
    []
  );

  const clearLocalStaffState = useCallback(() => {
    if (!staffTokenRef.current && !staffUserRef.current) {
      return;
    }
    staffTokenRef.current = null;
    staffUserRef.current = null;
    setStaffUser(null);
    hasInitialOrdersSnapRef.current = false;
    seenOrderIdsRef.current.clear();
    setState((prev) => ({
      ...prev,
      sales: [],
      customers: [],
      duePayments: [],
      purchases: [],
      suppliers: [],
      supplierPayments: [],
      expenses: [],
      customerOrders: [],
      stockRequests: [],
    }));
  }, []);

  const staffSignOut = useCallback(() => {
    clearLocalStaffState();
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'BestLaptopBD' },
    }).catch(() => undefined);
  }, [clearLocalStaffState]);

  const applyFullOwnerWorkspaceSnapshot = useCallback(
    (workspace: {
      syncedAt?: string | null;
      products?: Product[];
      customerOrders?: CustomerOrder[];
      mirroredOrders?: CustomerOrder[];
      sales?: Sale[];
      customers?: Customer[];
      duePayments?: DuePayment[];
      purchases?: Purchase[];
      suppliers?: Supplier[];
      supplierPayments?: SupplierPayment[];
      expenses?: Expense[];
      combos?: ComboOffer[];
      coupons?: Coupon[];
      brands?: BrandItem[];
      reviews?: ReviewRecord[];
      questions?: QuestionRecord[];
      stockRequests?: StockRequest[];
      homePage?: HomePageConfig;
      siteSeo?: SiteSeoConfig;
      shopMeta?: Partial<ShopSettings>;
      deletedProductIds?: string[];
      moduleUpdatedAt?: Record<string, number>;
    }) => {
      const localCfgBefore = new Map(locallyTouchedConfigRef.current);
      applyServerMetadata(workspace);
      const deletedSet = locallyDeletedProductsRef.current;

      const combinedOrdersMap = new Map<string, CustomerOrder>();
      for (const ord of workspace.customerOrders ?? []) {
        if (ord?.id) combinedOrdersMap.set(ord.id, ord);
      }
      for (const ord of workspace.mirroredOrders ?? []) {
        if (ord?.id && !combinedOrdersMap.has(ord.id)) {
          combinedOrdersMap.set(ord.id, ord);
        }
      }
      const combinedOrders = Array.from(combinedOrdersMap.values()).sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      for (const ord of combinedOrders) {
        seenOrderIdsRef.current.add(ord.id);
      }
      hasInitialOrdersSnapRef.current = true;

      if (!workspace.syncedAt && combinedOrders.length === 0) {
        return;
      }

      const nowMs = Date.now();
      const canApplyCfg = (k: ConfigTouchKey) => {
        const localTs = localCfgBefore.get(k) ?? 0;
        if (!localTs) return true;
        const srvTs = workspace.moduleUpdatedAt?.[k] ?? 0;
        if (srvTs > localTs + 500) return true;
        return nowMs - localTs > 60000;
      };

      const sortByDateDesc = <T extends { date: string }>(a: T, b: T) =>
        new Date(b.date).getTime() - new Date(a.date).getTime();
      const sortByUpdatedDesc = <T extends { updatedAt?: string }>(a: T, b: T) =>
        new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();

      setState((prev) => {
        const nextProductsRaw = Array.isArray(workspace.products)
          ? mergeIncomingProductsNonDestructive(prev.products, workspace.products)
          : prev.products.filter((p) => !deletedSet.has(p.id));
        const nextOrders = mergeLedgerNonDestructive(
          'customerOrders',
          prev.customerOrders ?? [],
          combinedOrders,
          { sortByDate: sortByDateDesc, preserveAllPrev: true }
        );
        const nextSales = Array.isArray(workspace.sales)
          ? mergeLedgerNonDestructive('sales', prev.sales, workspace.sales, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.sales;
        const nextCustomers = Array.isArray(workspace.customers)
          ? mergeLedgerNonDestructive('customers', prev.customers, workspace.customers, {
              preserveAllPrev: true,
            })
          : prev.customers;
        const nextDuePayments = Array.isArray(workspace.duePayments)
          ? mergeLedgerNonDestructive('duePayments', prev.duePayments, workspace.duePayments, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.duePayments;
        const nextPurchases = Array.isArray(workspace.purchases)
          ? mergeLedgerNonDestructive('purchases', prev.purchases, workspace.purchases, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.purchases;
        const nextSuppliers = Array.isArray(workspace.suppliers)
          ? mergeLedgerNonDestructive('suppliers', prev.suppliers ?? [], workspace.suppliers, {
              sortByDate: sortByUpdatedDesc,
              preserveAllPrev: true,
            })
          : prev.suppliers;
        const nextSupplierPayments = Array.isArray(workspace.supplierPayments)
          ? mergeLedgerNonDestructive(
              'supplierPayments',
              prev.supplierPayments ?? [],
              workspace.supplierPayments,
              { sortByDate: sortByDateDesc, preserveAllPrev: true }
            )
          : prev.supplierPayments;
        const nextExpenses = Array.isArray(workspace.expenses)
          ? mergeLedgerNonDestructive('expenses', prev.expenses ?? [], workspace.expenses, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.expenses;
        const nextReviews = Array.isArray(workspace.reviews)
          ? mergeLedgerNonDestructive('reviews', prev.reviews ?? [], workspace.reviews, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.reviews;
        const nextQuestions = Array.isArray(workspace.questions)
          ? mergeLedgerNonDestructive('questions', prev.questions ?? [], workspace.questions, {
              sortByDate: sortByDateDesc,
              preserveAllPrev: true,
            })
          : prev.questions;
        const nextStockRequests = Array.isArray(workspace.stockRequests)
          ? mergeLedgerNonDestructive(
              'stockRequests',
              prev.stockRequests ?? [],
              workspace.stockRequests,
              { sortByDate: sortByDateDesc, preserveAllPrev: true }
            )
          : prev.stockRequests;

        productsRef.current = nextProductsRaw;
        customerOrdersRef.current = nextOrders;
        salesRef.current = nextSales;
        customersRef.current = nextCustomers;
        duePaymentsRef.current = nextDuePayments;
        purchasesRef.current = nextPurchases;
        suppliersRef.current = nextSuppliers ?? [];
        supplierPaymentsRef.current = nextSupplierPayments ?? [];
        expensesRef.current = nextExpenses ?? [];
        reviewsRef.current = nextReviews ?? [];
        questionsRef.current = nextQuestions ?? [];
        stockRequestsRef.current = nextStockRequests ?? [];

        return {
          ...prev,
          products: nextProductsRaw,
          customerOrders: nextOrders,
          sales: nextSales,
          customers: nextCustomers,
          duePayments: nextDuePayments,
          purchases: nextPurchases,
          suppliers: nextSuppliers,
          supplierPayments: nextSupplierPayments,
          expenses: nextExpenses,
          combos:
            Array.isArray(workspace.combos) && canApplyCfg('combos')
              ? workspace.combos
              : prev.combos,
          coupons:
            Array.isArray(workspace.coupons) && canApplyCfg('coupons')
              ? workspace.coupons
              : prev.coupons,
          brands:
            Array.isArray(workspace.brands) && canApplyCfg('brands')
              ? workspace.brands
              : prev.brands,
          reviews: nextReviews,
          questions: nextQuestions,
          stockRequests: nextStockRequests,
          homePage:
            workspace.homePage && canApplyCfg('homePage')
              ? mergeHomePage(workspace.homePage)
              : prev.homePage,
          siteSeo:
            workspace.siteSeo && canApplyCfg('siteSeo')
              ? mergeSiteSeo(workspace.siteSeo)
              : prev.siteSeo,
          settings:
            workspace.shopMeta && canApplyCfg('publicShop')
              ? mergeShopSettingsWithPayment(prev.settings, workspace.shopMeta)
              : prev.settings,
        };
      });
    },
    [applyServerMetadata, mergeIncomingProductsNonDestructive, mergeLedgerNonDestructive]
  );

  const applyPublicStorefrontSnapshot = useCallback(
    (storefront?: {
      syncedAt?: string | null;
      products?: Product[];
      combos?: ComboOffer[];
      coupons?: Coupon[];
      brands?: BrandItem[];
      reviews?: ReviewRecord[];
      questions?: QuestionRecord[];
      homePage?: HomePageConfig;
      siteSeo?: SiteSeoConfig;
      shopMeta?: Partial<ShopSettings>;
      deletedProductIds?: string[];
      moduleUpdatedAt?: Record<string, number>;
    } | null) => {
      if (!storefront) return;
      const localCfgBefore = new Map(locallyTouchedConfigRef.current);
      applyServerMetadata(storefront);
      if (!storefront.syncedAt) return;
      const deletedSet = locallyDeletedProductsRef.current;
      const nowMs = Date.now();
      const canApplyCfg = (k: ConfigTouchKey) => {
        const localTs = localCfgBefore.get(k) ?? 0;
        if (!localTs) return true;
        const srvTs = storefront.moduleUpdatedAt?.[k] ?? 0;
        if (srvTs > localTs + 500) return true;
        return nowMs - localTs > 60000;
      };

      setState((prev) => {
        const nextProductsRaw = Array.isArray(storefront.products)
          ? mergeIncomingProductsNonDestructive(
              prev.products,
              storefront.products.map((p) => ({
                ...p,
                buyingPrice: 0,
                notes: undefined,
                serialNumber: '',
              }))
            )
          : prev.products.filter((p) => !deletedSet.has(p.id));
        const {
          adminPin: _pin,
          allowedAdminEmails: _emails,
          lowStockLimit: _low,
          warrantyNote: _wn,
          orderSoundEnabled: _ose,
          ...safeShopMeta
        } = storefront.shopMeta ?? {};
        return {
          ...prev,
          products: nextProductsRaw,
          combos:
            Array.isArray(storefront.combos) && canApplyCfg('combos')
              ? storefront.combos
              : prev.combos,
          coupons:
            Array.isArray(storefront.coupons) && canApplyCfg('coupons')
              ? storefront.coupons
              : prev.coupons,
          brands:
            Array.isArray(storefront.brands) && canApplyCfg('brands')
              ? storefront.brands
              : prev.brands,
          reviews: Array.isArray(storefront.reviews)
            ? [
                ...storefront.reviews.filter((r) => r.status === 'approved'),
                ...(prev.reviews ?? []).filter(
                  (r) =>
                    r.status === 'pending' &&
                    !storefront.reviews!.some((srv) => srv.id === r.id)
                ),
              ]
            : prev.reviews,
          questions: Array.isArray(storefront.questions)
            ? [
                ...storefront.questions.filter((q) => q.status === 'approved'),
                ...(prev.questions ?? []).filter(
                  (q) =>
                    q.status === 'pending' &&
                    !storefront.questions!.some((srv) => srv.id === q.id)
                ),
              ]
            : prev.questions,
          homePage:
            storefront.homePage && canApplyCfg('homePage')
              ? mergeHomePage(storefront.homePage)
              : prev.homePage,
          siteSeo:
            storefront.siteSeo && canApplyCfg('siteSeo')
              ? mergeSiteSeo(storefront.siteSeo)
              : prev.siteSeo,
          settings:
            storefront.shopMeta && canApplyCfg('publicShop')
              ? mergeShopSettingsWithPayment(prev.settings, safeShopMeta)
              : prev.settings,
        };
      });
    },
    [applyServerMetadata, mergeIncomingProductsNonDestructive]
  );

  const mergeOwnerMirrorSnapshot = useCallback(
    (payload: {
      customerOrders?: CustomerOrder[];
      sales?: Sale[];
      customers?: Customer[];
      duePayments?: DuePayment[];
      purchases?: Purchase[];
      suppliers?: Supplier[];
      supplierPayments?: SupplierPayment[];
      expenses?: Expense[];
    }) => {
      const incomingOrders = Array.isArray(payload.customerOrders) ? payload.customerOrders : [];
      const newlyArrivedPending: CustomerOrder[] = [];

      if (!hasInitialOrdersSnapRef.current) {
        for (const ord of incomingOrders) {
          seenOrderIdsRef.current.add(ord.id);
        }
        hasInitialOrdersSnapRef.current = true;
      } else {
        for (const ord of incomingOrders) {
          if (!seenOrderIdsRef.current.has(ord.id)) {
            seenOrderIdsRef.current.add(ord.id);
            if (ord.status === 'Pending') {
              newlyArrivedPending.push(ord);
            }
          }
        }
      }

      const mergeById = <T extends { id: string }>(
        existing: T[] | undefined,
        incoming: T[] | undefined,
        skipExisting: boolean,
        sortFn?: (a: T, b: T) => number
      ): T[] => {
        const map = new Map<string, T>();
        for (const item of existing ?? []) {
          if (item?.id) map.set(item.id, item);
        }
        for (const item of incoming ?? []) {
          if (!item?.id) continue;
          if (skipExisting && map.has(item.id)) continue;
          map.set(item.id, item);
        }
        const merged = Array.from(map.values());
        return sortFn ? merged.sort(sortFn) : merged;
      };

      const sortByDateDesc = <T extends { date: string }>(a: T, b: T) =>
        new Date(b.date).getTime() - new Date(a.date).getTime();

      setState((prev) => {
        const prevOrders = prev.customerOrders ?? [];
        const mergedOrderMap = new Map<string, CustomerOrder>();
        for (const existing of prevOrders) {
          mergedOrderMap.set(existing.id, existing);
        }
        let ordersChanged = false;
        for (const remoteOrd of incomingOrders) {
          const prevOrd = mergedOrderMap.get(remoteOrd.id);
          const touchedAt = touchedLedgerIdsRef.current.get('customerOrders')?.get(remoteOrd.id);
          if (prevOrd && touchedAt !== undefined && Date.now() - touchedAt < 15000) {
            continue;
          }
          const nextMerged = prevOrd
            ? {
                ...prevOrd,
                ...remoteOrd,
                ...(prevOrd.customerIp && !remoteOrd.customerIp
                  ? { customerIp: prevOrd.customerIp }
                  : {}),
              }
            : remoteOrd;
          if (!prevOrd || JSON.stringify(prevOrd) !== JSON.stringify(nextMerged)) {
            ordersChanged = true;
          }
          mergedOrderMap.set(remoteOrd.id, nextMerged);
        }
        const nextOrders = ordersChanged
          ? Array.from(mergedOrderMap.values()).sort(sortByDateDesc)
          : prevOrders;

        const recentlyWritten = Date.now() - lastOwnerWriteAtRef.current < 8000;
        const nextSales = mergeById(prev.sales, payload.sales, recentlyWritten, sortByDateDesc);
        const nextCustomers = mergeById(prev.customers, payload.customers, recentlyWritten);
        const nextDuePayments = mergeById(
          prev.duePayments,
          payload.duePayments,
          recentlyWritten,
          sortByDateDesc
        );
        const nextPurchases = mergeById(
          prev.purchases,
          payload.purchases,
          recentlyWritten,
          sortByDateDesc
        );
        const nextSuppliers = mergeById(prev.suppliers, payload.suppliers, recentlyWritten);
        const nextSupplierPayments = mergeById(
          prev.supplierPayments,
          payload.supplierPayments,
          recentlyWritten,
          sortByDateDesc
        );
        const nextExpenses = mergeById(
          prev.expenses,
          payload.expenses,
          recentlyWritten,
          sortByDateDesc
        );

        const salesChanged =
          nextSales.length !== prev.sales.length ||
          (payload.sales?.length ?? 0) > 0 && JSON.stringify(nextSales) !== JSON.stringify(prev.sales);
        const customersChanged =
          nextCustomers.length !== prev.customers.length ||
          (payload.customers?.length ?? 0) > 0 &&
            JSON.stringify(nextCustomers) !== JSON.stringify(prev.customers);
        const dueChanged =
          nextDuePayments.length !== prev.duePayments.length ||
          (payload.duePayments?.length ?? 0) > 0 &&
            JSON.stringify(nextDuePayments) !== JSON.stringify(prev.duePayments);
        const purchasesChanged =
          nextPurchases.length !== prev.purchases.length ||
          (payload.purchases?.length ?? 0) > 0 &&
            JSON.stringify(nextPurchases) !== JSON.stringify(prev.purchases);
        const suppliersChanged =
          nextSuppliers.length !== (prev.suppliers ?? []).length ||
          (payload.suppliers?.length ?? 0) > 0 &&
            JSON.stringify(nextSuppliers) !== JSON.stringify(prev.suppliers ?? []);
        const supplierPaymentsChanged =
          nextSupplierPayments.length !== (prev.supplierPayments ?? []).length ||
          (payload.supplierPayments?.length ?? 0) > 0 &&
            JSON.stringify(nextSupplierPayments) !== JSON.stringify(prev.supplierPayments ?? []);
        const expensesChanged =
          nextExpenses.length !== (prev.expenses ?? []).length ||
          (payload.expenses?.length ?? 0) > 0 &&
            JSON.stringify(nextExpenses) !== JSON.stringify(prev.expenses ?? []);

        if (
          !ordersChanged &&
          !salesChanged &&
          !customersChanged &&
          !dueChanged &&
          !purchasesChanged &&
          !suppliersChanged &&
          !supplierPaymentsChanged &&
          !expensesChanged
        ) {
          return prev;
        }

        return {
          ...prev,
          customerOrders: ordersChanged ? nextOrders : prevOrders,
          sales: salesChanged ? nextSales : prev.sales,
          customers: customersChanged ? nextCustomers : prev.customers,
          duePayments: dueChanged ? nextDuePayments : prev.duePayments,
          purchases: purchasesChanged ? nextPurchases : prev.purchases,
          suppliers: suppliersChanged ? nextSuppliers : prev.suppliers,
          supplierPayments: supplierPaymentsChanged ? nextSupplierPayments : prev.supplierPayments,
          expenses: expensesChanged ? nextExpenses : prev.expenses,
        };
      });

      for (const ord of newlyArrivedPending) {
        triggerNewOrderAlertRef.current(ord);
      }
    },
    []
  );

  const clearLocalOwnerPinState = useCallback(() => {
    ownerPinTokenRef.current = null;
    ownerSessionUnlockedRef.current = false;
    setOwnerSessionUnlocked(false);
    try {
      sessionStorage.removeItem(ADMIN_UNLOCK_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const ownerPinLock = useCallback(() => {
    try {
      sessionStorage.setItem(ADMIN_LOCKED_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    clearLocalOwnerPinState();
    ownerHydratedRef.current = false;
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'BestLaptopBD' },
    }).catch(() => undefined);
  }, [clearLocalOwnerPinState]);

  const syncOwnerWorkspacePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (staffUserRef.current) return;
      if (!isFirebaseAdminRef.current && !ownerSessionUnlockedRef.current) {
        return;
      }
      const nowMs = Date.now();
      lastOwnerWriteAtRef.current = nowMs;
      lastLocalMutationAtRef.current = nowMs;
      const modTimestamps = Object.fromEntries(locallyTouchedConfigRef.current.entries());
      if (Array.isArray(patch.products)) {
        lastProductsMutationAtRef.current = nowMs;
        modTimestamps.products = nowMs;
      }

      // Queue patch locally first so failed/offline writes are automatically retried by runOwnerMirrorSync
      for (const [k, v] of Object.entries(patch)) {
        pendingOwnerPatchRef.current[k] = v;
        pendingOwnerPatchTsRef.current.set(k, nowMs);
      }

      const patchKeys = Object.keys(patch);
      const serialized = JSON.stringify({
        mode: 'patch',
        clientHydrated: true,
        deletedProductIds: Array.from(locallyDeletedProductsRef.current),
        moduleUpdatedAt: modTimestamps,
        ...patch,
      });

      const sendPatch = async (token: string | null, didRefresh = false): Promise<void> => {
        if (!token && !ownerSessionUnlockedRef.current) return;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        try {
          const res = await fetch('/api/owner/workspace-sync', {
            method: 'POST',
            credentials: 'include',
            keepalive: serialized.length < 60_000,
            headers,
            body: serialized,
          });
          if (res.status === 401 && !didRefresh && isFirebaseAdminRef.current && auth.currentUser) {
            const freshToken = await auth.currentUser.getIdToken(true).catch(() => null);
            if (freshToken) {
              await sendPatch(freshToken, true);
              return;
            }
          }
          if (res.ok) {
            for (const k of patchKeys) {
              const queuedTs = pendingOwnerPatchTsRef.current.get(k) ?? 0;
              if (queuedTs <= nowMs) {
                delete pendingOwnerPatchRef.current[k];
                pendingOwnerPatchTsRef.current.delete(k);
              }
            }
          }
        } catch {
          // Leave queued in pendingOwnerPatchRef for automatic retry
        }
      };

      if (!isFirebaseAdminRef.current && ownerPinTokenRef.current) {
        void sendPatch(ownerPinTokenRef.current);
      } else {
        void getOwnerAuthHeader()
          .then((token) => sendPatch(token))
          .catch(() => undefined);
      }
    },
    [getOwnerAuthHeader]
  );

  const ownerPinUnlock = useCallback(
    async (
      rawPin: string
    ): Promise<{ ok: boolean; error?: string; notConfigured?: boolean }> => {
      const pin = rawPin.trim();
      if (!pin) {
        return { ok: false, error: 'Owner PIN is required.' };
      }
      try {
        const res = await fetch('/api/owner/verify-pin', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BestLaptopBD',
          },
          body: JSON.stringify({ pin }),
        });
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        if ((res.status === 404 || res.status === 405) && !isJson) {
          return {
            ok: false,
            error:
              'Owner PIN server API is unavailable on this static host. Open the live server URL to sign in as Owner.',
          };
        }
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          token?: string;
          notConfigured?: boolean;
          error?: string;
        };

        if (res.ok && data.ok && data.token) {
          clearLocalStaffState();
          ownerPinTokenRef.current = data.token;
          ownerSessionUnlockedRef.current = true;
          setOwnerSessionUnlocked(true);
          try {
            sessionStorage.removeItem(ADMIN_LOCKED_STORAGE_KEY);
            sessionStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, '1');
          } catch {
            // ignore storage errors
          }
          // Pull full persisted owner workspace + mirrored orders immediately
          try {
            const pullRes = await fetch('/api/owner/workspace-pull', {
              credentials: 'include',
              headers: {
                Authorization: `Bearer ${data.token}`,
                'X-Requested-With': 'BestLaptopBD',
              },
            });
            const pullJson = (await pullRes.json().catch(() => ({}))) as {
              ok?: boolean;
              workspace?: Parameters<typeof applyFullOwnerWorkspaceSnapshot>[0];
            };
            if (pullRes.ok && pullJson.ok && pullJson.workspace) {
              applyFullOwnerWorkspaceSnapshot(pullJson.workspace);
            }
          } catch {
            // Fallback to orders-mirror poll
          }
          ownerHydratedRef.current = true;
          return { ok: true };
        }

        if (res.status === 428 || data.notConfigured) {
          return {
            ok: false,
            notConfigured: true,
            error: data.error || 'Owner PIN is not set up on the server yet. Please set a new Owner PIN first.',
          };
        }

        return {
          ok: false,
          error:
            data.error || 'Incorrect PIN. Only the shop owner can access with Owner PIN.',
        };
      } catch {
        return { ok: false, error: 'Network error verifying PIN.' };
      }
    },
    [clearLocalStaffState, applyFullOwnerWorkspaceSnapshot]
  );

  const ownerSetupPin = useCallback(
    async (rawPin: string): Promise<{ ok: boolean; error?: string }> => {
      const pin = rawPin.trim();
      if (pin.length < 4) {
        return { ok: false, error: 'Owner PIN must be at least 4 characters.' };
      }
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken().catch(() => null);
          if (idToken) {
            headers.Authorization = `Bearer ${idToken}`;
          }
        }
        const res = await fetch('/api/owner/setup-pin', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ pin }),
        });
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        if ((res.status === 404 || res.status === 405) && !isJson) {
          return {
            ok: false,
            error:
              'Owner PIN server API is unavailable on this static host. Open the live server URL to set up Owner PIN.',
          };
        }
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          token?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token) {
          return { ok: false, error: data.error || 'Could not configure Owner PIN.' };
        }
        clearLocalStaffState();
        ownerPinTokenRef.current = data.token;
        ownerSessionUnlockedRef.current = true;
        setOwnerSessionUnlocked(true);
        ownerHydratedRef.current = true;
        try {
          sessionStorage.removeItem(ADMIN_LOCKED_STORAGE_KEY);
          sessionStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, '1');
        } catch {
          // ignore storage errors
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error setting up Owner PIN.' };
      }
    },
    [clearLocalStaffState]
  );

  const unlockOwnerWithFirebase = useCallback((): { ok: boolean; error?: string } => {
    const user = auth.currentUser;
    if (!user) {
      return { ok: false, error: 'Please sign in with an authorized admin account first.' };
    }
    if (!isEmailAllowedAdmin(user.email, state.settings.allowedAdminEmails)) {
      return {
        ok: false,
        error: `Access denied: ${user.email || 'this account'} is not an authorized admin email.`,
      };
    }
    if (!user.emailVerified) {
      return {
        ok: false,
        error: 'Please verify your email address before accessing the Admin Panel.',
      };
    }
    clearLocalStaffState();
    ownerSessionUnlockedRef.current = true;
    setOwnerSessionUnlocked(true);
    ownerHydratedRef.current = true;
    try {
      sessionStorage.removeItem(ADMIN_LOCKED_STORAGE_KEY);
      sessionStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    return { ok: true };
  }, [clearLocalStaffState, state.settings.allowedAdminEmails]);

  // Restore active Owner PIN or Staff HttpOnly cookie session + public storefront on initial page load
  useEffect(() => {
    let active = true;
    const restoreSessionOnBoot = async () => {
      try {
        const res = await fetch('/api/auth/restore', {
          credentials: 'include',
          headers: { 'X-Requested-With': 'BestLaptopBD' },
        });
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          mode?: 'staff' | 'owner' | 'public';
          token?: string;
          staff?: StaffAccountPublic;
          workspace?: Record<string, unknown>;
          storefront?: Parameters<typeof applyPublicStorefrontSnapshot>[0];
        };
        if (!active || !res.ok || !json.ok) return;

        if (json.mode === 'staff' && json.staff && json.workspace) {
          clearLocalOwnerPinState();
          staffTokenRef.current = json.token ?? null;
          staffUserRef.current = json.staff;
          staffAllowedTabsRef.current = json.staff.allowedTabs ?? DEFAULT_MANAGED_TABS;
          setStaffUser(json.staff);
          const orders = (json.workspace.customerOrders as CustomerOrder[] | undefined) ?? [];
          seenOrderIdsRef.current.clear();
          for (const ord of orders) {
            seenOrderIdsRef.current.add(ord.id);
          }
          hasInitialOrdersSnapRef.current = true;
          applyServerMetadata(
            json.workspace as { deletedProductIds?: unknown; moduleUpdatedAt?: unknown }
          );
          applySanitizedStaffWorkspace(
            json.workspace as Parameters<typeof applySanitizedStaffWorkspace>[0],
            json.staff
          );
          return;
        }

        if (json.mode === 'owner' && json.workspace) {
          clearLocalStaffState();
          ownerPinTokenRef.current = json.token ?? null;
          ownerSessionUnlockedRef.current = true;
          setOwnerSessionUnlocked(true);
          try {
            sessionStorage.removeItem(ADMIN_LOCKED_STORAGE_KEY);
            sessionStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, '1');
          } catch {
            // ignore storage errors
          }
          applyFullOwnerWorkspaceSnapshot(
            json.workspace as Parameters<typeof applyFullOwnerWorkspaceSnapshot>[0]
          );
          ownerHydratedRef.current = true;
          return;
        }

        if (ownerSessionUnlockedRef.current && !auth.currentUser) {
          clearLocalOwnerPinState();
        }
        if (json.storefront) {
          applyPublicStorefrontSnapshot(json.storefront);
        }
      } catch {
        // Offline / server temporarily unreachable: keep localStorage catalog
      } finally {
        bootRestoreDoneRef.current = true;
        if (active) {
          setSessionRestoreReady(true);
        }
      }
    };
    void restoreSessionOnBoot();
    return () => {
      active = false;
    };
  }, [
    applyFullOwnerWorkspaceSnapshot,
    applyPublicStorefrontSnapshot,
    applySanitizedStaffWorkspace,
    applyServerMetadata,
    clearLocalOwnerPinState,
    clearLocalStaffState,
  ]);

  // Live Owner PIN-session order polling when not signed in with Firebase Auth
  useEffect(() => {
    if (!ownerSessionUnlocked || isFirebaseAdmin || staffUser) {
      return;
    }
    let cancelled = false;
    const pollOwnerMirror = async () => {
      if (cancelled) return;
      const pollStartedAt = Date.now();
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (ownerPinTokenRef.current) {
        headers.Authorization = `Bearer ${ownerPinTokenRef.current}`;
      }
      try {
        const res = await fetch('/api/owner/orders-mirror', {
          credentials: 'include',
          headers,
        });
        if (res.status === 401 || res.status === 403) {
          if (!cancelled) {
            ownerPinTokenRef.current = null;
          }
          return;
        }
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          customerOrders?: CustomerOrder[];
          sales?: Sale[];
          customers?: Customer[];
          duePayments?: DuePayment[];
          purchases?: Purchase[];
          suppliers?: Supplier[];
          supplierPayments?: SupplierPayment[];
          expenses?: Expense[];
        };
        if (!cancelled && res.ok && json.ok && lastLocalMutationAtRef.current <= pollStartedAt) {
          mergeOwnerMirrorSnapshot(json);
        }
      } catch {
        // Ignore transient offline polls
      }
    };

    void pollOwnerMirror();
    const timer = window.setInterval(pollOwnerMirror, 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [ownerSessionUnlocked, isFirebaseAdmin, staffUser, mergeOwnerMirrorSnapshot]);

  const mirrorStaffWorkspacePatch = useCallback(
    (mod: string, payload: Record<string, unknown>) => {
      if (!staffUserRef.current) return;
      lastLocalMutationAtRef.current = Date.now();
      const enrichedPayload =
        mod === 'products'
          ? {
              ...payload,
              deletedProductIds: Array.from(locallyDeletedProductsRef.current),
            }
          : payload;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (staffTokenRef.current) {
        headers.Authorization = `Bearer ${staffTokenRef.current}`;
      }
      void fetch('/api/staff/workspace-mutate', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers,
        body: JSON.stringify({ module: mod, payload: enrichedPayload }),
      })
        .then(async (res) => {
          if (res.status === 401) {
            staffSignOut();
            notify('Session ended. Please log in again.', 'error');
            return;
          }
          if (res.status === 403) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            notify(errJson.error || 'Access denied by server role policy.', 'error');
          }
        })
        .catch(() => undefined);
    },
    [staffSignOut, notify]
  );

  const staffSignIn = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{ ok: boolean; staff?: StaffAccountPublic; error?: string }> => {
      try {
        const cleanId = identifier.trim();
        const res = await fetch('/api/staff/login', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BestLaptopBD',
          },
          body: JSON.stringify({ identifier: cleanId, phone: cleanId, password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          token?: string;
          staff?: StaffAccountPublic;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token || !data.staff) {
          return { ok: false, error: data.error || 'Account login failed.' };
        }

        // Disconnect any active Firebase Owner or Owner PIN local state so managed account isolation is absolute
        clearLocalOwnerPinState();
        if (auth.currentUser) {
          await signOut(auth).catch(() => undefined);
        }

        staffTokenRef.current = data.token;
        staffUserRef.current = data.staff;
        staffAllowedTabsRef.current = data.staff.allowedTabs ?? DEFAULT_MANAGED_TABS;
        setStaffUser(data.staff);
        hasInitialOrdersSnapRef.current = false;
        seenOrderIdsRef.current.clear();

        // Load permission-scoped workspace
        const wsRes = await fetch('/api/staff/workspace', {
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${data.token}`,
            'X-Requested-With': 'BestLaptopBD',
          },
        });
        const wsJson = (await wsRes.json().catch(() => ({}))) as {
          ok?: boolean;
          staff?: StaffAccountPublic;
          workspace?: Record<string, unknown>;
        };
        let resolvedStaff: StaffAccountPublic = data.staff;
        if (wsRes.ok && wsJson.ok && wsJson.workspace) {
          const latestStaff = wsJson.staff ?? data.staff;
          resolvedStaff = latestStaff;
          if (wsJson.staff) {
            staffUserRef.current = wsJson.staff;
            staffAllowedTabsRef.current = wsJson.staff.allowedTabs ?? DEFAULT_MANAGED_TABS;
            setStaffUser(wsJson.staff);
          }
          const orders = (wsJson.workspace.customerOrders as CustomerOrder[] | undefined) ?? [];
          for (const ord of orders) {
            seenOrderIdsRef.current.add(ord.id);
          }
          hasInitialOrdersSnapRef.current = true;
          applyServerMetadata(
            wsJson.workspace as { deletedProductIds?: unknown; moduleUpdatedAt?: unknown }
          );
          applySanitizedStaffWorkspace(
            wsJson.workspace as Parameters<typeof applySanitizedStaffWorkspace>[0],
            latestStaff
          );
        } else {
          applySanitizedStaffWorkspace({}, data.staff);
        }
        return { ok: true, staff: resolvedStaff };
      } catch {
        return { ok: false, error: 'Network error while signing in.' };
      }
    },
    [applySanitizedStaffWorkspace, applyServerMetadata, clearLocalOwnerPinState]
  );

  // Live Staff workspace poll (keeps orders/stock/permissions fresh and enforces live deactivation or permission changes)
  const staffUserId = staffUser?.id ?? null;
  useEffect(() => {
    if (!staffUserId) return;
    let cancelled = false;
    const pollWorkspace = async () => {
      if (cancelled) return;
      const pollStartedAt = Date.now();
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (staffTokenRef.current) {
        headers.Authorization = `Bearer ${staffTokenRef.current}`;
      }
      try {
        const res = await fetch('/api/staff/workspace', {
          credentials: 'include',
          headers,
        });
        if (res.status === 401 || res.status === 403) {
          if (!cancelled) {
            staffSignOut();
            notify('Your session has ended or permissions were revoked. Please contact the Owner.', 'error');
          }
          return;
        }
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          staff?: StaffAccountPublic;
          workspace?: Record<string, unknown>;
        };
        if (!cancelled && res.ok && json.ok && json.workspace) {
          if (lastLocalMutationAtRef.current > pollStartedAt) {
            return;
          }
          let activeStaff = staffUserRef.current;
          if (json.staff) {
            const prevJson = JSON.stringify(staffUserRef.current);
            const nextJson = JSON.stringify(json.staff);
            if (prevJson !== nextJson) {
              staffUserRef.current = json.staff;
              staffAllowedTabsRef.current = json.staff.allowedTabs ?? DEFAULT_MANAGED_TABS;
              setStaffUser(json.staff);
            }
            activeStaff = json.staff;
          }
          const orders = (json.workspace.customerOrders as CustomerOrder[] | undefined) ?? [];
          for (const ord of orders) {
            if (!seenOrderIdsRef.current.has(ord.id)) {
              seenOrderIdsRef.current.add(ord.id);
              if (hasInitialOrdersSnapRef.current && ord.status === 'Pending') {
                triggerNewOrderAlertRef.current(ord);
              }
            }
          }
          hasInitialOrdersSnapRef.current = true;
          applySanitizedStaffWorkspace(
            json.workspace as Parameters<typeof applySanitizedStaffWorkspace>[0],
            activeStaff
          );
        }
      } catch {
        // Ignore transient offline polls
      }
    };

    const timer = window.setInterval(pollWorkspace, 7000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [staffUserId, applySanitizedStaffWorkspace, staffSignOut, notify]);

  // Auth listener: isolate/wipe private data only when an authenticated Firebase user signs out or changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const prevUid = prevFirebaseUidRef.current;
      prevFirebaseUidRef.current = user?.uid ?? null;
      setFirebaseUser(user);
      if (!user) {
        setCustomerProfile(null);
        setCustomerProfileLoading(false);
        firebasePulledRef.current = false;
        if (!ownerSessionUnlockedRef.current) {
          ownerHydratedRef.current = false;
        }
        if (prevUid !== null) {
          hasInitialOrdersSnapRef.current = false;
          seenOrderIdsRef.current.clear();
          setState((prev) => ({
            ...prev,
            sales: [],
            customers: [],
            duePayments: [],
            purchases: [],
            suppliers: [],
            supplierPayments: [],
            expenses: [],
            customerOrders: [],
            stockRequests: [],
          }));
          setRestockedNotification(null);
        }
      } else if (
        !staffUserRef.current &&
        !ownerSessionUnlockedRef.current &&
        user.emailVerified &&
        isEmailAllowedAdmin(user.email)
      ) {
        // Restore verified Firebase Owner Admin unlock in the same batch as authReady
        let explicitlyLocked = false;
        let wasUnlocked = false;
        try {
          explicitlyLocked = sessionStorage.getItem(ADMIN_LOCKED_STORAGE_KEY) === '1';
          wasUnlocked = sessionStorage.getItem(ADMIN_UNLOCK_STORAGE_KEY) === '1';
        } catch {
          explicitlyLocked = false;
          wasUnlocked = false;
        }
        if (!explicitlyLocked) {
          const basePrefix = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '').toLowerCase();
          const rawPath =
            typeof window !== 'undefined'
              ? (window.location.pathname.replace(/\/+$/, '') || '/').toLowerCase()
              : '/';
          const cleanPath =
            basePrefix && (rawPath === basePrefix || rawPath.startsWith(`${basePrefix}/`))
              ? rawPath.slice(basePrefix.length) || '/'
              : rawPath;
          const searchTab =
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase() || ''
              : '';
          const nonAdminTabs = new Set([
            'storefront',
            'category-page',
            'product-detail',
            'servicing-center',
            'cart',
            'checkout',
          ]);
          const onAdminRoute =
            cleanPath === '/adminpanel' ||
            cleanPath === '/admin' ||
            cleanPath.startsWith('/adminpanel/') ||
            cleanPath.startsWith('/admin/') ||
            Boolean(searchTab && !nonAdminTabs.has(searchTab));

          if (wasUnlocked || onAdminRoute) {
            ownerSessionUnlockedRef.current = true;
            setOwnerSessionUnlocked(true);
            ownerHydratedRef.current = true;
            try {
              sessionStorage.setItem(ADMIN_UNLOCK_STORAGE_KEY, '1');
            } catch {
              // ignore storage errors
            }
          }
        }
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public Firestore listeners (products + storefront config)
  useEffect(() => {
    if (!authReady) return;
    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        if (!snap.empty) {
          const remoteList: Product[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as Product),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });

          setState((prev) => {
            const prevById = new Map(prev.products.map((p) => [p.id, p]));
            const remoteById = new Map(remoteList.map((p) => [p.id, p]));
            const merged: Product[] = [];

            for (const remote of remoteList) {
              if (locallyDeletedProductsRef.current.has(remote.id)) {
                continue;
              }
              const local = prevById.get(remote.id);
              const touchedAt = locallyTouchedProductsRef.current.get(remote.id);
              if (local && touchedAt !== undefined) {
                const remoteUpdatedMs = new Date(remote.updatedAt).getTime();
                if (
                  !isFirebaseAdminRef.current ||
                  snap.metadata.hasPendingWrites ||
                  remoteUpdatedMs < touchedAt - 2000
                ) {
                  merged.push(local);
                  continue;
                } else {
                  locallyTouchedProductsRef.current.delete(remote.id);
                }
              }

              const reservedLocalQty = !isFirebaseAdminRef.current
                ? clientReservedByProdRef.current.get(remote.id) ?? 0
                : 0;

              // Preserve local compressed WebP image if Firestore omitted oversized data: URI
              // Strip buyingPrice & private notes when signed in without finance/purchase permission
              const isStaffWithoutFinance =
                Boolean(staffUserRef.current) && !canViewFinancialsRef.current;
              const mergedItem: Product = {
                ...remote,
                buyingPrice: isStaffWithoutFinance
                  ? 0
                  : Math.max(0, Number(remote.buyingPrice) || 0),
                notes: isStaffWithoutFinance ? undefined : remote.notes,
                stock: Math.max(0, remote.stock - reservedLocalQty),
                imageUrl: remote.imageUrl || local?.imageUrl,
                galleryImages:
                  Array.isArray(remote.galleryImages) && remote.galleryImages.length > 0
                    ? remote.galleryImages
                    : local?.galleryImages,
              };
              merged.push(mergedItem);
            }

            // Preserve locally created / server-synced products not yet present in Firestore snapshot
            for (const local of prev.products) {
              if (
                !remoteById.has(local.id) &&
                !locallyDeletedProductsRef.current.has(local.id) &&
                (locallyTouchedProductsRef.current.has(local.id) || !isFirebaseAdminRef.current)
              ) {
                merged.push(local);
              }
            }

            merged.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );

            return {
              ...prev,
              products: normalizeProducts(merged),
            };
          });
          setCloudSynced(true);
        } else if (!snap.metadata.fromCache) {
          setCloudSynced(true);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
    );

    const unsubConfig = onSnapshot(
      collection(db, 'storeConfig'),
      (snap) => {
        if (!snap.empty) {
          setState((prev) => {
            let nextHome = prev.homePage;
            let nextSeo = prev.siteSeo;
            let nextSettings = prev.settings;
            for (const d of snap.docs) {
              const data = d.data() as {
                docType?: string;
                payload?: Record<string, unknown>;
                updatedAt?: unknown;
              };
              const remoteIso = tsToIso(data.updatedAt, '');
              const remoteMs = remoteIso ? new Date(remoteIso).getTime() : 0;

              if (d.id === 'homePage' && data.payload) {
                const touchedAt = locallyTouchedConfigRef.current.get('homePage');
                if (
                  touchedAt !== undefined &&
                  (snap.metadata.hasPendingWrites ||
                    (!isFirebaseAdminRef.current && (remoteMs === 0 || remoteMs <= touchedAt + 2000)) ||
                    (isFirebaseAdminRef.current && remoteMs > 0 && remoteMs < touchedAt - 2000))
                ) {
                  continue;
                }
                if (touchedAt !== undefined) {
                  clearConfigTouched('homePage');
                }
                nextHome = mergeHomePage(data.payload as Partial<HomePageConfig>);
              } else if (d.id === 'siteSeo' && data.payload) {
                const touchedAt = locallyTouchedConfigRef.current.get('siteSeo');
                if (
                  touchedAt !== undefined &&
                  (snap.metadata.hasPendingWrites ||
                    (!isFirebaseAdminRef.current && (remoteMs === 0 || remoteMs <= touchedAt + 2000)) ||
                    (isFirebaseAdminRef.current && remoteMs > 0 && remoteMs < touchedAt - 2000))
                ) {
                  continue;
                }
                if (touchedAt !== undefined) {
                  clearConfigTouched('siteSeo');
                }
                nextSeo = mergeSiteSeo(data.payload as Partial<SiteSeoConfig>);
              } else if (d.id === 'publicShop' && data.payload) {
                const touchedAt = locallyTouchedConfigRef.current.get('publicShop');
                if (
                  touchedAt !== undefined &&
                  (snap.metadata.hasPendingWrites ||
                    (!isFirebaseAdminRef.current && (remoteMs === 0 || remoteMs <= touchedAt + 2000)) ||
                    (isFirebaseAdminRef.current && remoteMs > 0 && remoteMs < touchedAt - 2000))
                ) {
                  continue;
                }
                if (touchedAt !== undefined) {
                  clearConfigTouched('publicShop');
                }
                nextSettings = mergeShopSettingsWithPayment(
                  nextSettings,
                  data.payload as Partial<ShopSettings>
                );
              }
            }
            return {
              ...prev,
              homePage: nextHome,
              siteSeo: nextSeo,
              settings: nextSettings,
            };
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'storeConfig');
      }
    );

    const unsubBrands = onSnapshot(
      collection(db, 'brands'),
      (snap) => {
        if (!snap.empty) {
          const list: BrandItem[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as BrandItem),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          list.sort((a, b) => a.name.localeCompare(b.name));
          const touchedAt = locallyTouchedConfigRef.current.get('brands');
          const remoteMaxMs = list.reduce(
            (mx, b) => Math.max(mx, new Date(b.updatedAt).getTime() || 0),
            0
          );
          if (
            touchedAt !== undefined &&
            (snap.metadata.hasPendingWrites ||
              (!isFirebaseAdminRef.current && (remoteMaxMs === 0 || remoteMaxMs <= touchedAt + 2000)) ||
              (isFirebaseAdminRef.current && remoteMaxMs > 0 && remoteMaxMs < touchedAt - 2000))
          ) {
            return;
          }
          if (touchedAt !== undefined) clearConfigTouched('brands');
          setState((prev) => ({ ...prev, brands: list }));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'brands');
      }
    );

    const unsubCombos = onSnapshot(
      collection(db, 'combos'),
      (snap) => {
        if (!snap.empty) {
          const list: ComboOffer[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as ComboOffer),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          list.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          const touchedAt = locallyTouchedConfigRef.current.get('combos');
          const remoteMaxMs = list.reduce(
            (mx, c) => Math.max(mx, new Date(c.updatedAt).getTime() || 0),
            0
          );
          if (
            touchedAt !== undefined &&
            (snap.metadata.hasPendingWrites ||
              (!isFirebaseAdminRef.current && (remoteMaxMs === 0 || remoteMaxMs <= touchedAt + 2000)) ||
              (isFirebaseAdminRef.current && remoteMaxMs > 0 && remoteMaxMs < touchedAt - 2000))
          ) {
            return;
          }
          if (touchedAt !== undefined) clearConfigTouched('combos');
          setState((prev) => ({ ...prev, combos: list }));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'combos');
      }
    );

    return () => {
      unsubProducts();
      unsubConfig();
      unsubBrands();
      unsubCombos();
    };
  }, [authReady, clearConfigTouched]);

  // Split Reviews listener: public sees only approved reviews; admins see all reviews for moderation
  useEffect(() => {
    if (!authReady) return;
    const reviewsSource = isFirebaseAdmin
      ? collection(db, 'reviews')
      : query(collection(db, 'reviews'), where('status', '==', 'approved'));

    const unsubReviews = onSnapshot(
      reviewsSource,
      (snap) => {
        const list: ReviewRecord[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as ReviewRecord),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setState((prev) => ({
          ...prev,
          reviews: isFirebaseAdmin
            ? list
            : [
                ...list,
                ...(prev.reviews ?? []).filter(
                  (r) => r.status === 'pending' && !list.some((remote) => remote.id === r.id)
                ),
              ],
        }));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'reviews');
      }
    );

    return () => unsubReviews();
  }, [authReady, isFirebaseAdmin]);

  // Split Questions listener: public sees only approved questions; admins see all questions for moderation
  useEffect(() => {
    if (!authReady) return;
    const questionsSource = isFirebaseAdmin
      ? collection(db, 'questions')
      : query(collection(db, 'questions'), where('status', '==', 'approved'));

    const unsubQuestions = onSnapshot(
      questionsSource,
      (snap) => {
        const list: QuestionRecord[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as QuestionRecord),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setState((prev) => ({
          ...prev,
          questions: isFirebaseAdmin
            ? list
            : [
                ...list,
                ...(prev.questions ?? []).filter(
                  (q) => q.status === 'pending' && !list.some((remote) => remote.id === q.id)
                ),
              ],
        }));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'questions');
      }
    );

    return () => unsubQuestions();
  }, [authReady, isFirebaseAdmin]);

  // Sync local state to Firestore when cloud database is initially empty
  const syncLocalDataToCloud = useCallback(async () => {
    if (!auth.currentUser || !isEmailAllowedAdmin(auth.currentUser.email, state.settings.allowedAdminEmails)) {
      return;
    }

    try {
      const uid = sanitizeDocId(auth.currentUser.uid);
      const email = auth.currentUser.email || PRIMARY_ADMIN_EMAIL;
      await upsertFirestoreDoc(
        doc(db, 'admins', uid),
        {
          uid,
          email,
          role: 'admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {
          uid,
          email,
          role: 'admin',
          updatedAt: serverTimestamp(),
        }
      );

      const tasks: Array<() => Promise<void>> = [];

      for (const p of state.products) {
        const pid = sanitizeDocId(p.id);
        const normP = { ...p, id: pid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(normP, true),
            buildFirestoreProductPayload(normP, false)
          )
        );
      }

      const couponsToSeed =
        state.coupons && state.coupons.length > 0 ? state.coupons : createDefaultCoupons();
      for (const c of couponsToSeed) {
        const cid = sanitizeDocId(c.code.toUpperCase());
        const normC = { ...c, id: cid, code: cid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'coupons', cid),
            buildFirestoreCouponPayload(normC, true),
            buildFirestoreCouponPayload(normC, false)
          )
        );
      }

      const brandsToSeed =
        state.brands && state.brands.length > 0 ? state.brands : createDefaultBrands();
      for (const b of brandsToSeed) {
        const bid = sanitizeDocId(b.id);
        const normB = { ...b, id: bid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'brands', bid),
            buildFirestoreBrandPayload(normB, true),
            buildFirestoreBrandPayload(normB, false)
          )
        );
      }

      const combosToSeed =
        state.combos && state.combos.length > 0 ? state.combos : createDefaultCombos();
      for (const combo of combosToSeed) {
        const cid = sanitizeDocId(combo.id);
        const normCombo = { ...combo, id: cid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'combos', cid),
            buildFirestoreComboPayload(normCombo, true),
            buildFirestoreComboPayload(normCombo, false)
          )
        );
      }

      for (const sup of state.suppliers ?? []) {
        const sid = sanitizeDocId(sup.id);
        const normSup = { ...sup, id: sid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'suppliers', sid),
            buildFirestoreSupplierPayload(normSup, true),
            buildFirestoreSupplierPayload(normSup, false)
          )
        );
      }

      for (const pur of state.purchases ?? []) {
        const purId = sanitizeDocId(pur.id);
        const normPur = { ...pur, id: purId };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'purchases', purId),
            buildFirestorePurchasePayload(normPur, true),
            buildFirestorePurchasePayload(normPur, false)
          )
        );
      }

      for (const spay of state.supplierPayments ?? []) {
        const spId = sanitizeDocId(spay.id);
        const normSpay = { ...spay, id: spId };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'supplierPayments', spId),
            buildFirestoreSupplierPaymentPayload(normSpay, true),
            buildFirestoreSupplierPaymentPayload(normSpay, false)
          )
        );
      }

      for (const exp of state.expenses ?? []) {
        const expId = sanitizeDocId(exp.id);
        const normExp = { ...exp, id: expId };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'expenses', expId),
            buildFirestoreExpensePayload(normExp, true),
            buildFirestoreExpensePayload(normExp, false)
          )
        );
      }

      for (const cust of state.customers ?? []) {
        const cid = sanitizeDocId(cust.id);
        const normCust = { ...cust, id: cid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'customers', cid),
            buildFirestoreCustomerPayload(normCust, true),
            buildFirestoreCustomerPayload(normCust, false)
          )
        );
      }

      for (const pay of state.duePayments ?? []) {
        const payId = sanitizeDocId(pay.id);
        const normPay = { ...pay, id: payId };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'duePayments', payId),
            buildFirestoreDuePaymentPayload(normPay, true),
            buildFirestoreDuePaymentPayload(normPay, false)
          )
        );
      }

      for (const sale of state.sales ?? []) {
        if (!Array.isArray(sale.items) || sale.items.length === 0) continue;
        const sid = sanitizeDocId(sale.id);
        const normSale = { ...sale, id: sid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'sales', sid),
            buildFirestoreSalePayload(normSale, true),
            buildFirestoreSalePayload(normSale, false)
          )
        );
      }

      for (const ord of state.customerOrders ?? []) {
        if (!Array.isArray(ord.items) || ord.items.length === 0) continue;
        const oid = sanitizeDocId(ord.id);
        const normOrd = { ...ord, id: oid };
        tasks.push(() =>
          upsertFirestoreDoc(
            doc(db, 'orders', oid),
            buildFirestoreOrderSyncPayload(normOrd, true),
            buildFirestoreOrderUpdateOnlyPayload(normOrd)
          )
        );
      }

      const CHUNK_SIZE = 20;
      for (let i = 0; i < tasks.length; i += CHUNK_SIZE) {
        const slice = tasks.slice(i, i + CHUNK_SIZE);
        await Promise.all(slice.map((fn) => fn()));
      }

      const configBatch = writeBatch(db);
      configBatch.set(doc(db, 'storeConfig', 'homePage'), {
        docType: 'homePage',
        payload: stripUndefinedDeep(state.homePage ?? createDefaultHomePageConfig()),
        updatedAt: serverTimestamp(),
      });
      configBatch.set(doc(db, 'storeConfig', 'siteSeo'), {
        docType: 'siteSeo',
        payload: stripUndefinedDeep(state.siteSeo ?? createDefaultSiteSeoConfig()),
        updatedAt: serverTimestamp(),
      });
      configBatch.set(doc(db, 'storeConfig', 'publicShop'), {
        docType: 'publicShop',
        payload: buildPublicShopPayload(state.settings),
        updatedAt: serverTimestamp(),
      });
      configBatch.set(doc(db, 'adminConfig', 'settings'), {
        allowedAdminEmails:
          Array.isArray(state.settings.allowedAdminEmails) &&
          state.settings.allowedAdminEmails.length > 0
            ? state.settings.allowedAdminEmails.slice(0, 20)
            : [PRIMARY_ADMIN_EMAIL],
        lowStockLimit: state.settings.lowStockLimit ?? 3,
        warrantyNote: (state.settings.warrantyNote ?? '').slice(0, 1500),
        orderSoundEnabled: state.settings.orderSoundEnabled ?? true,
        updatedAt: serverTimestamp(),
      });
      await configBatch.commit();

      setCloudSynced(true);
      notify('Cloud database synced with Firestore!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch-sync');
    }
  }, [state, notify]);

  // Admin-only Firestore listeners & initial cloud bootstrap
  useEffect(() => {
    if (!authReady || !isFirebaseAdmin || !firebaseUser) return;

    const ensureAdminAndSeed = async () => {
      if (autoSeededRef.current) return;
      autoSeededRef.current = true;
      try {
        const uid = sanitizeDocId(firebaseUser.uid);
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: firebaseUser.email || PRIMARY_ADMIN_EMAIL,
            role: 'admin',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const prodSnap = await getDocs(collection(db, 'products'));
        if (prodSnap.empty) {
          await syncLocalDataToCloud();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'admins');
      }
    };

    void ensureAdminAndSeed();

    const sortByDateDesc = <T extends { date: string }>(a: T, b: T) =>
      new Date(b.date).getTime() - new Date(a.date).getTime();

    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        if (!snap.metadata.fromCache || !snap.empty) {
          setCloudSynced(true);
        }
        const list: CustomerOrder[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as CustomerOrder),
            id: d.id,
            ...(data.updatedAt ? { updatedAt: tsToIso(data.updatedAt) } : {}),
            ...(data.createdAt ? { createdAt: tsToIso(data.createdAt) } : {}),
          } as CustomerOrder;
        });
        list.sort(sortByDateDesc);

        if (!hasInitialOrdersSnapRef.current) {
          hasInitialOrdersSnapRef.current = true;
          for (const ord of list) {
            seenOrderIdsRef.current.add(ord.id);
          }
        } else {
          const newlyAddedPending: CustomerOrder[] = [];
          for (const change of snap.docChanges()) {
            if (change.type === 'added' && !seenOrderIdsRef.current.has(change.doc.id)) {
              seenOrderIdsRef.current.add(change.doc.id);
              const data = change.doc.data() as Record<string, unknown>;
              const ord: CustomerOrder = {
                ...(data as unknown as CustomerOrder),
                id: change.doc.id,
              };
              if (ord.status === 'Pending') {
                newlyAddedPending.push(ord);
              }
            }
          }
          for (const ord of list) {
            seenOrderIdsRef.current.add(ord.id);
          }
          for (const ord of newlyAddedPending) {
            triggerNewOrderAlertRef.current(ord);
          }
        }

        if (snap.empty && customerOrdersRef.current.length > 0) return;
        setState((prev) => {
          const merged = mergeLedgerNonDestructive(
            'customerOrders',
            prev.customerOrders ?? [],
            list,
            { sortByDate: sortByDateDesc }
          );
          customerOrdersRef.current = merged;
          return {
            ...prev,
            customerOrders: merged,
          };
        });
      },
      (err) => {
        console.error('Firestore orders listener error:', err);
        notify('অর্ডার সিঙ্ক করতে সাময়িক সমস্যা হচ্ছে। ইন্টারনেট সংযোগ চেক করুন।', 'error');
      }
    );

    const unsubCoupons = onSnapshot(
      collection(db, 'coupons'),
      (snap) => {
        const list: Coupon[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as Coupon),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        list.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        if (snap.empty && couponsRef.current.length > 0) return;
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('coupons', prev.coupons ?? [], list, {
            sortByDate: (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          });
          couponsRef.current = merged;
          return {
            ...prev,
            coupons: merged,
          };
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'coupons');
      }
    );

    const unsubSales = onSnapshot(
      collection(db, 'sales'),
      (snap) => {
        if (snap.empty) return;
        const list: Sale[] = snap.docs.map((d) => ({
          ...(d.data() as unknown as Sale),
          id: d.id,
        }));
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('sales', prev.sales, list, {
            sortByDate: sortByDateDesc,
          });
          salesRef.current = merged;
          return { ...prev, sales: merged };
        });
      },
      (err) => {
        console.error('Firestore sales listener error:', err);
      }
    );

    const unsubCustomers = onSnapshot(
      collection(db, 'customers'),
      (snap) => {
        if (snap.empty) return;
        const list: Customer[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as Customer),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('customers', prev.customers, list);
          customersRef.current = merged;
          return { ...prev, customers: merged };
        });
      },
      (err) => {
        console.error('Firestore customers listener error:', err);
      }
    );

    const unsubDue = onSnapshot(
      collection(db, 'duePayments'),
      (snap) => {
        if (snap.empty) return;
        const list: DuePayment[] = snap.docs.map((d) => ({
          ...(d.data() as unknown as DuePayment),
          id: d.id,
        }));
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('duePayments', prev.duePayments, list, {
            sortByDate: sortByDateDesc,
          });
          duePaymentsRef.current = merged;
          return { ...prev, duePayments: merged };
        });
      },
      (err) => {
        console.error('Firestore duePayments listener error:', err);
      }
    );

    const unsubPurchases = onSnapshot(
      collection(db, 'purchases'),
      (snap) => {
        if (snap.empty) return;
        const list: Purchase[] = snap.docs.map((d) => ({
          ...(d.data() as unknown as Purchase),
          id: d.id,
        }));
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('purchases', prev.purchases, list, {
            sortByDate: sortByDateDesc,
          });
          purchasesRef.current = merged;
          return { ...prev, purchases: merged };
        });
      },
      (err) => {
        console.error('Firestore purchases listener error:', err);
      }
    );

    const unsubSuppliers = onSnapshot(
      collection(db, 'suppliers'),
      (snap) => {
        if (snap.empty && suppliersRef.current.length > 0) return;
        const list: Supplier[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as Supplier),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('suppliers', prev.suppliers ?? [], list);
          merged.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
          suppliersRef.current = merged;
          return { ...prev, suppliers: merged };
        });
      },
      (err) => {
        console.error('Firestore suppliers listener error:', err);
      }
    );

    const unsubSupplierPayments = onSnapshot(
      collection(db, 'supplierPayments'),
      (snap) => {
        if (snap.empty) return;
        const list: SupplierPayment[] = snap.docs.map((d) => ({
          ...(d.data() as unknown as SupplierPayment),
          id: d.id,
        }));
        setState((prev) => {
          const merged = mergeLedgerNonDestructive(
            'supplierPayments',
            prev.supplierPayments ?? [],
            list,
            { sortByDate: sortByDateDesc }
          );
          supplierPaymentsRef.current = merged;
          return { ...prev, supplierPayments: merged };
        });
      },
      (err) => {
        console.error('Firestore supplierPayments listener error:', err);
      }
    );

    const unsubStockRequests = onSnapshot(
      collection(db, 'stockRequests'),
      (snap) => {
        if (snap.empty && stockRequestsRef.current.length > 0) return;
        const list: StockRequest[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as StockRequest),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        setState((prev) => {
          const merged = mergeLedgerNonDestructive(
            'stockRequests',
            prev.stockRequests ?? [],
            list,
            { sortByDate: sortByDateDesc }
          );
          stockRequestsRef.current = merged;
          return { ...prev, stockRequests: merged };
        });
      },
      (err) => {
        console.error('Firestore stockRequests listener error:', err);
      }
    );

    const unsubExpenses = onSnapshot(
      collection(db, 'expenses'),
      (snap) => {
        if (snap.empty && expensesRef.current.length > 0) return;
        const list: Expense[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as Expense),
            id: d.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        setState((prev) => {
          const merged = mergeLedgerNonDestructive('expenses', prev.expenses ?? [], list, {
            sortByDate: sortByDateDesc,
          });
          expensesRef.current = merged;
          return { ...prev, expenses: merged };
        });
      },
      (err) => {
        console.error('Firestore expenses listener error:', err);
      }
    );

    const unsubAdminCfg = onSnapshot(
      doc(db, 'adminConfig', 'settings'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as {
            allowedAdminEmails?: string[];
            lowStockLimit?: number;
            warrantyNote?: string;
            orderSoundEnabled?: boolean;
          };
          if (typeof data.orderSoundEnabled === 'boolean') {
            try {
              localStorage.setItem(ORDER_SOUND_ENABLED_KEY, data.orderSoundEnabled ? '1' : '0');
            } catch {
              // ignore storage errors
            }
          }
          setState((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              allowedAdminEmails: data.allowedAdminEmails ?? prev.settings.allowedAdminEmails,
              lowStockLimit: data.lowStockLimit ?? prev.settings.lowStockLimit,
              warrantyNote: data.warrantyNote ?? prev.settings.warrantyNote,
              orderSoundEnabled:
                typeof data.orderSoundEnabled === 'boolean'
                  ? data.orderSoundEnabled
                  : prev.settings.orderSoundEnabled,
            },
          }));
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'adminConfig/settings')
    );

    return () => {
      hasInitialOrdersSnapRef.current = false;
      seenOrderIdsRef.current.clear();
      unsubOrders();
      unsubCoupons();
      unsubSales();
      unsubCustomers();
      unsubDue();
      unsubPurchases();
      unsubSuppliers();
      unsubSupplierPayments();
      unsubStockRequests();
      unsubExpenses();
      unsubAdminCfg();
    };
  }, [authReady, isFirebaseAdmin, firebaseUser, syncLocalDataToCloud, mergeLedgerNonDestructive]);

  // Owner workspace mirror sync, Staff pending mutation ingestion, and public storefront order ingestion
  const ownerSyncSnapshotRef = useRef({
    products: state.products,
    customerOrders: state.customerOrders ?? [],
    sales: state.sales,
    customers: state.customers,
    duePayments: state.duePayments,
    purchases: state.purchases,
    suppliers: state.suppliers ?? [],
    supplierPayments: state.supplierPayments ?? [],
    expenses: state.expenses ?? [],
    combos: state.combos ?? [],
    coupons: state.coupons ?? [],
    brands: state.brands ?? [],
    reviews: state.reviews ?? [],
    questions: state.questions ?? [],
    stockRequests: state.stockRequests ?? [],
    homePage: state.homePage,
    siteSeo: state.siteSeo,
    settings: state.settings,
  });
  ownerSyncSnapshotRef.current = {
    products: state.products,
    customerOrders: state.customerOrders ?? [],
    sales: state.sales,
    customers: state.customers,
    duePayments: state.duePayments,
    purchases: state.purchases,
    suppliers: state.suppliers ?? [],
    supplierPayments: state.supplierPayments ?? [],
    expenses: state.expenses ?? [],
    combos: state.combos ?? [],
    coupons: state.coupons ?? [],
    brands: state.brands ?? [],
    reviews: state.reviews ?? [],
    questions: state.questions ?? [],
    stockRequests: state.stockRequests ?? [],
    homePage: state.homePage,
    siteSeo: state.siteSeo,
    settings: state.settings,
  };
  const ownerSyncInFlightRef = useRef(false);

  useEffect(() => {
    if (!authReady || staffUser || !isFirebaseAdmin || !firebaseUser || !auth.currentUser) return;
    if (firebasePulledRef.current) return;
    let active = true;
    const pullBeforeSync = async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (!token || !active) return;
        const res = await fetch('/api/owner/workspace-pull', {
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Requested-With': 'BestLaptopBD',
          },
        });
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          workspace?: Parameters<typeof applyFullOwnerWorkspaceSnapshot>[0] & {
            pendingOps?: Array<unknown>;
          };
        };
        if (active && res.ok && json.ok && json.workspace) {
          const ws = json.workspace;
          const localCfgBefore = new Map(locallyTouchedConfigRef.current);
          applyServerMetadata(ws);
          if (ws.syncedAt) {
            const deletedSet = locallyDeletedProductsRef.current;
            const currentSnap = ownerSyncSnapshotRef.current;
            const serverProducts = (ws.products ?? []).filter(
              (p) => p && p.id && !deletedSet.has(p.id)
            );
            const localProdsById = new Map(currentSnap.products.map((p) => [p.id, p]));
            const missingInLocal = serverProducts.filter((sp) => !localProdsById.has(sp.id));

            for (const sp of missingInLocal) {
              markProductTouched(sp.id);
              if (isFirebaseAdminRef.current && auth.currentUser) {
                const pid = sanitizeDocId(sp.id);
                void upsertFirestoreDoc(
                  doc(db, 'products', pid),
                  buildFirestoreProductPayload({ ...sp, id: pid }, true),
                  buildFirestoreProductPayload({ ...sp, id: pid }, false)
                ).catch(() => undefined);
              }
            }

            applyFullOwnerWorkspaceSnapshot({
              ...ws,
              products: mergeIncomingProductsNonDestructive(currentSnap.products, serverProducts),
              homePage:
                ws.homePage &&
                (!localCfgBefore.get('homePage') ||
                  (ws.moduleUpdatedAt?.homePage ?? 0) > (localCfgBefore.get('homePage') ?? 0) + 500 ||
                  Date.now() - (localCfgBefore.get('homePage') ?? 0) > 60000)
                  ? ws.homePage
                  : undefined,
              siteSeo:
                ws.siteSeo &&
                (!localCfgBefore.get('siteSeo') ||
                  (ws.moduleUpdatedAt?.siteSeo ?? 0) > (localCfgBefore.get('siteSeo') ?? 0) + 500 ||
                  Date.now() - (localCfgBefore.get('siteSeo') ?? 0) > 60000)
                  ? ws.siteSeo
                  : undefined,
            });
          }
        }
      } catch {
        // Proceed cleanly even if pull fails transiently
      } finally {
        if (active) {
          firebasePulledRef.current = true;
          ownerHydratedRef.current = true;
        }
      }
    };
    void pullBeforeSync();
    return () => {
      active = false;
    };
  }, [
    authReady,
    staffUser,
    isFirebaseAdmin,
    firebaseUser,
    applyFullOwnerWorkspaceSnapshot,
    applyServerMetadata,
    markProductTouched,
    mergeIncomingProductsNonDestructive,
  ]);

  useEffect(() => {
    if (!authReady || staffUser) return;
    const hasFirebaseOwner = isFirebaseAdmin && firebaseUser && auth.currentUser;
    const hasPinOwner = ownerSessionUnlocked;
    if (!hasFirebaseOwner && !hasPinOwner) return;

    const runOwnerMirrorSync = async () => {
      if (ownerSyncInFlightRef.current) return;
      if (!bootRestoreDoneRef.current || !ownerHydratedRef.current) return;
      let authToken = await getOwnerAuthHeader();
      if (!authToken && !hasPinOwner) return;
      ownerSyncInFlightRef.current = true;
      try {
        const makeHeaders = (tok: string | null) => {
          const h: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BestLaptopBD',
          };
          if (tok) h.Authorization = `Bearer ${tok}`;
          return h;
        };

        // 1) Flush any previously failed/queued patch mutations first (small, targeted payload)
        const pendingKeys = Object.keys(pendingOwnerPatchRef.current);
        if (pendingKeys.length > 0) {
          const snapshotTs = new Map<string, number>();
          const patchPayload: Record<string, unknown> = {
            mode: 'patch',
            clientHydrated: true,
            deletedProductIds: Array.from(locallyDeletedProductsRef.current),
            moduleUpdatedAt: {
              ...Object.fromEntries(locallyTouchedConfigRef.current.entries()),
              ...(lastProductsMutationAtRef.current > 0
                ? { products: lastProductsMutationAtRef.current }
                : {}),
            },
          };
          for (const k of pendingKeys) {
            patchPayload[k] = pendingOwnerPatchRef.current[k];
            snapshotTs.set(k, pendingOwnerPatchTsRef.current.get(k) ?? 0);
          }
          let patchRes = await fetch('/api/owner/workspace-sync', {
            method: 'POST',
            credentials: 'include',
            headers: makeHeaders(authToken),
            body: JSON.stringify(patchPayload),
          });
          if (patchRes.status === 401 && hasFirebaseOwner && auth.currentUser) {
            authToken = await auth.currentUser.getIdToken(true).catch(() => null);
            if (authToken) {
              patchRes = await fetch('/api/owner/workspace-sync', {
                method: 'POST',
                credentials: 'include',
                headers: makeHeaders(authToken),
                body: JSON.stringify(patchPayload),
              });
            }
          }
          if (patchRes.ok) {
            for (const k of pendingKeys) {
              const curTs = pendingOwnerPatchTsRef.current.get(k) ?? 0;
              if (curTs <= (snapshotTs.get(k) ?? 0)) {
                delete pendingOwnerPatchRef.current[k];
                pendingOwnerPatchTsRef.current.delete(k);
              }
            }
          }
        }

        const snap = ownerSyncSnapshotRef.current;
        const fullBody = JSON.stringify({
          mode: 'full',
          clientHydrated: ownerHydratedRef.current,
          deletedProductIds: Array.from(locallyDeletedProductsRef.current),
          moduleUpdatedAt: {
            ...Object.fromEntries(locallyTouchedConfigRef.current.entries()),
            ...(lastProductsMutationAtRef.current > 0
              ? { products: lastProductsMutationAtRef.current }
              : {}),
          },
          products: snap.products,
          customerOrders: snap.customerOrders,
          sales: snap.sales.slice(0, 2000),
          customers: snap.customers,
          duePayments: snap.duePayments.slice(0, 2000),
          purchases: snap.purchases.slice(0, 2000),
          suppliers: snap.suppliers,
          supplierPayments: snap.supplierPayments.slice(0, 2000),
          expenses: snap.expenses.slice(0, 2000),
          combos: snap.combos,
          coupons: snap.coupons,
          brands: snap.brands,
          reviews: snap.reviews.slice(0, 300),
          questions: snap.questions.slice(0, 300),
          stockRequests: snap.stockRequests.slice(0, 200),
          homePage: snap.homePage,
          siteSeo: snap.siteSeo,
          shopMeta: buildServerShopMetaPayload(snap.settings),
        });
        let res = await fetch('/api/owner/workspace-sync', {
          method: 'POST',
          credentials: 'include',
          headers: makeHeaders(authToken),
          body: fullBody,
        });
        if (res.status === 401 && hasFirebaseOwner && auth.currentUser) {
          authToken = await auth.currentUser.getIdToken(true).catch(() => null);
          if (authToken) {
            res = await fetch('/api/owner/workspace-sync', {
              method: 'POST',
              credentials: 'include',
              headers: makeHeaders(authToken),
              body: fullBody,
            });
          }
        }
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          pendingOps?: Array<{
            opId: string;
            type:
              | 'sale_created'
              | 'order_updated'
              | 'order_stock_adjusted'
              | 'order_delivered'
              | 'workspace_patch';
            sale?: Sale;
            order?: CustomerOrder;
            orderId?: string;
            productStockUpdates?: Array<{ productId: string; newStock: number }>;
            upsertedCustomer?: Customer;
            module?: string;
            payload?: Record<string, unknown>;
          }>;
          mirroredOrders?: CustomerOrder[];
        };
        const ops = Array.isArray(data.pendingOps) ? data.pendingOps : [];
        const mirroredOrders = Array.isArray(data.mirroredOrders) ? data.mirroredOrders : [];
        if (ops.length === 0 && mirroredOrders.length === 0) return;

        const ackedIds: string[] = [];
        const ackedPublicOrderIds: string[] = [];

        if (isFirebaseAdminRef.current && auth.currentUser) {
          for (const ord of mirroredOrders) {
            const oid = sanitizeDocId(ord.id);
            const alreadyKnown = ownerSyncSnapshotRef.current.customerOrders.some(
              (existing) => existing.id === ord.id || existing.id === oid
            );
            if (alreadyKnown) {
              ackedPublicOrderIds.push(ord.id);
              continue;
            }
            if (!Array.isArray(ord.items) || ord.items.length === 0) {
              ackedPublicOrderIds.push(ord.id);
              continue;
            }
            try {
              const orderRef = doc(db, 'orders', oid);
              const existingSnap = await getDoc(orderRef);
              if (!existingSnap.exists()) {
                await setDoc(orderRef, buildFirestoreOrderCreatePayload({ ...ord, id: oid }));
              }
              ackedPublicOrderIds.push(ord.id);
              if (!seenOrderIdsRef.current.has(oid)) {
                seenOrderIdsRef.current.add(oid);
                triggerNewOrderAlertRef.current({ ...ord, id: oid, status: 'Pending' });
              }
            } catch {
              // Keep unacked public order ID for next sync retry
            }
          }
        }

        for (const op of ops) {
          try {
            if (op.type === 'workspace_patch' && op.module && op.payload) {
              const p = op.payload;
              setState((prev) => ({
                ...prev,
                ...(Array.isArray(p.products)
                  ? { products: normalizeProducts(p.products as Product[]) }
                  : {}),
                ...(Array.isArray(p.expenses) ? { expenses: p.expenses as Expense[] } : {}),
                ...(Array.isArray(p.purchases) ? { purchases: p.purchases as Purchase[] } : {}),
                ...(Array.isArray(p.suppliers) ? { suppliers: p.suppliers as Supplier[] } : {}),
                ...(Array.isArray(p.supplierPayments)
                  ? { supplierPayments: p.supplierPayments as SupplierPayment[] }
                  : {}),
                ...(Array.isArray(p.customers) ? { customers: p.customers as Customer[] } : {}),
                ...(Array.isArray(p.duePayments)
                  ? { duePayments: p.duePayments as DuePayment[] }
                  : {}),
                ...(Array.isArray(p.combos) ? { combos: p.combos as ComboOffer[] } : {}),
                ...(Array.isArray(p.coupons) ? { coupons: p.coupons as Coupon[] } : {}),
                ...(Array.isArray(p.brands) ? { brands: p.brands as BrandItem[] } : {}),
                ...(Array.isArray(p.reviews) ? { reviews: p.reviews as ReviewRecord[] } : {}),
                ...(Array.isArray(p.questions) ? { questions: p.questions as QuestionRecord[] } : {}),
                ...(Array.isArray(p.stockRequests)
                  ? { stockRequests: p.stockRequests as StockRequest[] }
                  : {}),
                ...(p.homePage && typeof p.homePage === 'object'
                  ? { homePage: mergeHomePage(p.homePage as Partial<HomePageConfig>) }
                  : {}),
                ...(p.siteSeo && typeof p.siteSeo === 'object'
                  ? { siteSeo: mergeSiteSeo(p.siteSeo as Partial<SiteSeoConfig>) }
                  : {}),
                ...(p.shopMeta && typeof p.shopMeta === 'object'
                  ? {
                      settings: mergeShopSettingsWithPayment(
                        prev.settings,
                        p.shopMeta as Partial<ShopSettings>
                      ),
                    }
                  : {}),
              }));

              if (isFirebaseAdminRef.current && auth.currentUser) {
                if (Array.isArray(p.products)) {
                  const nextProdList = normalizeProducts(p.products as Product[]);
                  for (const prod of nextProdList) {
                    const pid = sanitizeDocId(prod.id);
                    await upsertFirestoreDoc(
                      doc(db, 'products', pid),
                      buildFirestoreProductPayload(prod, true),
                      buildFirestoreProductPayload(prod, false)
                    );
                  }
                }
                if (Array.isArray(p.expenses)) {
                  for (const exp of p.expenses as Expense[]) {
                    const eid = sanitizeDocId(exp.id);
                    await upsertFirestoreDoc(
                      doc(db, 'expenses', eid),
                      buildFirestoreExpensePayload(exp, true),
                      buildFirestoreExpensePayload(exp, false)
                    );
                  }
                }
                if (Array.isArray(p.customers)) {
                  for (const cust of p.customers as Customer[]) {
                    const cid = sanitizeDocId(cust.id);
                    await upsertFirestoreDoc(
                      doc(db, 'customers', cid),
                      buildFirestoreCustomerPayload(cust, true),
                      buildFirestoreCustomerPayload(cust, false)
                    );
                  }
                }
                if (Array.isArray(p.suppliers)) {
                  for (const sup of p.suppliers as Supplier[]) {
                    const sid = sanitizeDocId(sup.id);
                    await upsertFirestoreDoc(
                      doc(db, 'suppliers', sid),
                      buildFirestoreSupplierPayload(sup, true),
                      buildFirestoreSupplierPayload(sup, false)
                    );
                  }
                }
                if (Array.isArray(p.purchases)) {
                  for (const pur of p.purchases as Purchase[]) {
                    const purId = sanitizeDocId(pur.id);
                    await upsertFirestoreDoc(
                      doc(db, 'purchases', purId),
                      buildFirestorePurchasePayload(pur, true),
                      buildFirestorePurchasePayload(pur, false)
                    );
                  }
                }
                if (Array.isArray(p.supplierPayments)) {
                  for (const spay of p.supplierPayments as SupplierPayment[]) {
                    const spId = sanitizeDocId(spay.id);
                    await upsertFirestoreDoc(
                      doc(db, 'supplierPayments', spId),
                      buildFirestoreSupplierPaymentPayload(spay, true),
                      buildFirestoreSupplierPaymentPayload(spay, false)
                    );
                  }
                }
                if (Array.isArray(p.brands)) {
                  for (const br of p.brands as BrandItem[]) {
                    const bid = sanitizeDocId(br.id);
                    await upsertFirestoreDoc(
                      doc(db, 'brands', bid),
                      buildFirestoreBrandPayload(br, true),
                      buildFirestoreBrandPayload(br, false)
                    );
                  }
                }
                if (Array.isArray(p.combos)) {
                  for (const combo of p.combos as ComboOffer[]) {
                    const cid = sanitizeDocId(combo.id);
                    await upsertFirestoreDoc(
                      doc(db, 'combos', cid),
                      buildFirestoreComboPayload(combo, true),
                      buildFirestoreComboPayload(combo, false)
                    );
                  }
                }
                if (Array.isArray(p.coupons)) {
                  for (const cpn of p.coupons as Coupon[]) {
                    const cid = sanitizeDocId(cpn.id || cpn.code.toUpperCase());
                    await upsertFirestoreDoc(
                      doc(db, 'coupons', cid),
                      buildFirestoreCouponPayload(cpn, true),
                      buildFirestoreCouponPayload(cpn, false)
                    );
                  }
                }
                if (p.homePage && typeof p.homePage === 'object') {
                  await setDoc(doc(db, 'storeConfig', 'homePage'), {
                    docType: 'homePage',
                    payload: stripUndefinedDeep(p.homePage),
                    updatedAt: serverTimestamp(),
                  });
                }
                if (p.siteSeo && typeof p.siteSeo === 'object') {
                  await setDoc(doc(db, 'storeConfig', 'siteSeo'), {
                    docType: 'siteSeo',
                    payload: stripUndefinedDeep(p.siteSeo),
                    updatedAt: serverTimestamp(),
                  });
                }
                if (p.shopMeta && typeof p.shopMeta === 'object') {
                  const meta = p.shopMeta as Partial<ShopSettings>;
                  const mergedShop = { ...ownerSyncSnapshotRef.current.settings, ...meta };
                  await setDoc(doc(db, 'storeConfig', 'publicShop'), {
                    docType: 'publicShop',
                    payload: buildPublicShopPayload(mergedShop),
                    updatedAt: serverTimestamp(),
                  });
                  await setDoc(doc(db, 'adminConfig', 'settings'), {
                    allowedAdminEmails:
                      Array.isArray(mergedShop.allowedAdminEmails) &&
                      mergedShop.allowedAdminEmails.length > 0
                        ? mergedShop.allowedAdminEmails.slice(0, 20)
                        : [PRIMARY_ADMIN_EMAIL],
                    lowStockLimit: mergedShop.lowStockLimit ?? 3,
                    warrantyNote: (mergedShop.warrantyNote ?? '').slice(0, 1500),
                    orderSoundEnabled: mergedShop.orderSoundEnabled ?? true,
                    updatedAt: serverTimestamp(),
                  });
                }
              }
              ackedIds.push(op.opId);
            } else if (isFirebaseAdminRef.current && auth.currentUser) {
              if (op.type === 'order_stock_adjusted' && op.orderId) {
                if (!cloudHandledOrderStockIdsRef.current.has(op.orderId)) {
                  const updatesMap = new Map(
                    (op.productStockUpdates ?? []).map((ps) => [ps.productId, ps.newStock])
                  );
                  if (updatesMap.size > 0) {
                    const nowIso = new Date().toISOString();
                    updatesMap.forEach((_newStock, prodId) => markProductTouched(prodId));
                    const updatedForFirestore: Product[] = [];
                    const nextProducts = productsRef.current.map((p) => {
                      if (!updatesMap.has(p.id)) return p;
                      const updatedP = { ...p, stock: updatesMap.get(p.id)!, updatedAt: nowIso };
                      updatedForFirestore.push(updatedP);
                      return updatedP;
                    });
                    productsRef.current = nextProducts;
                    setState((prev) => ({
                      ...prev,
                      products: prev.products.map((p) =>
                        updatesMap.has(p.id)
                          ? { ...p, stock: updatesMap.get(p.id)!, updatedAt: nowIso }
                          : p
                      ),
                    }));
                    for (const updatedP of updatedForFirestore) {
                      const pid = sanitizeDocId(updatedP.id);
                      await upsertFirestoreDoc(
                        doc(db, 'products', pid),
                        buildFirestoreProductPayload(updatedP, true),
                        buildFirestoreProductPayload(updatedP, false)
                      );
                    }
                  }
                }
                ackedIds.push(op.opId);
              } else if (op.type === 'order_updated' && op.order) {
                const oid = sanitizeDocId(op.order.id);
                await ensureAndUpdateOrder(
                  oid,
                  stripUndefinedDeep({
                    status: op.order.status,
                    stockDeducted: op.order.stockDeducted,
                    processedAt: op.order.processedAt,
                    phoneConfirmed: op.order.phoneConfirmed,
                    phoneConfirmedAt: op.order.phoneConfirmedAt,
                    courierName: op.order.courierName,
                    paymentMethod: op.order.paymentMethod,
                    transactionId: op.order.transactionId,
                    senderPhone: op.order.senderPhone,
                    paymentStatus: op.order.paymentStatus,
                    isPaid: op.order.isPaid,
                    paymentVerifiedAt: op.order.paymentVerifiedAt,
                    paymentRejectedAt: op.order.paymentRejectedAt,
                    paymentVerifiedBy: op.order.paymentVerifiedBy,
                    notes: op.order.notes,
                    updatedBy: op.order.updatedBy,
                    updatedAt: serverTimestamp(),
                  }),
                  op.order
                );
                if (Array.isArray(op.productStockUpdates) && op.productStockUpdates.length > 0) {
                  const updatesMap = new Map(
                    op.productStockUpdates.map((ps) => [ps.productId, ps.newStock])
                  );
                  const nowIso = new Date().toISOString();
                  updatesMap.forEach((_newStock, prodId) => markProductTouched(prodId));
                  const updatedForFirestore: Product[] = [];
                  const nextProducts = productsRef.current.map((p) => {
                    if (!updatesMap.has(p.id)) return p;
                    const updatedP = { ...p, stock: updatesMap.get(p.id)!, updatedAt: nowIso };
                    updatedForFirestore.push(updatedP);
                    return updatedP;
                  });
                  productsRef.current = nextProducts;
                  setState((prev) => ({
                    ...prev,
                    products: prev.products.map((p) =>
                      updatesMap.has(p.id)
                        ? { ...p, stock: updatesMap.get(p.id)!, updatedAt: nowIso }
                        : p
                    ),
                  }));
                  for (const updatedP of updatedForFirestore) {
                    const pid = sanitizeDocId(updatedP.id);
                    await upsertFirestoreDoc(
                      doc(db, 'products', pid),
                      buildFirestoreProductPayload(updatedP, true),
                      buildFirestoreProductPayload(updatedP, false)
                    );
                  }
                }
                ackedIds.push(op.opId);
              } else if (op.type === 'order_delivered' && op.order && op.sale) {
                const oid = sanitizeDocId(op.order.id);
                const sid = sanitizeDocId(op.sale.id);
                await ensureAndUpdateOrder(
                  oid,
                  stripUndefinedDeep({
                    status: 'Delivered',
                    deliveredAt: op.order.deliveredAt,
                    processedAt: op.order.processedAt,
                    isPaid: op.order.isPaid,
                    paymentStatus: op.order.paymentStatus,
                    saleId: sid,
                    invoiceNumber: op.sale.invoiceNumber,
                    updatedBy: op.order.updatedBy,
                    updatedAt: serverTimestamp(),
                  }),
                  op.order
                );
                await upsertFirestoreDoc(
                  doc(db, 'sales', sid),
                  buildFirestoreSalePayload({ ...op.sale, id: sid }, true),
                  buildFirestoreSalePayload({ ...op.sale, id: sid }, false)
                );
                if (op.upsertedCustomer) {
                  const cid = sanitizeDocId(op.upsertedCustomer.id);
                  await upsertFirestoreDoc(
                    doc(db, 'customers', cid),
                    buildFirestoreCustomerPayload({ ...op.upsertedCustomer, id: cid }, true),
                    buildFirestoreCustomerPayload({ ...op.upsertedCustomer, id: cid }, false)
                  );
                }
                for (const ps of op.productStockUpdates ?? []) {
                  const targetProd = ownerSyncSnapshotRef.current.products.find(
                    (p) => p.id === ps.productId
                  );
                  if (targetProd) {
                    const updatedP = {
                      ...targetProd,
                      stock: ps.newStock,
                      updatedAt: new Date().toISOString(),
                    };
                    const pid = sanitizeDocId(ps.productId);
                    await upsertFirestoreDoc(
                      doc(db, 'products', pid),
                      buildFirestoreProductPayload(updatedP, true),
                      buildFirestoreProductPayload(updatedP, false)
                    );
                  }
                }
                ackedIds.push(op.opId);
              } else if (op.type === 'sale_created' && op.sale) {
                const sid = sanitizeDocId(op.sale.id);
                await upsertFirestoreDoc(
                  doc(db, 'sales', sid),
                  buildFirestoreSalePayload({ ...op.sale, id: sid }, true),
                  buildFirestoreSalePayload({ ...op.sale, id: sid }, false)
                );
                if (op.upsertedCustomer) {
                  const cid = sanitizeDocId(op.upsertedCustomer.id);
                  await upsertFirestoreDoc(
                    doc(db, 'customers', cid),
                    buildFirestoreCustomerPayload({ ...op.upsertedCustomer, id: cid }, true),
                    buildFirestoreCustomerPayload({ ...op.upsertedCustomer, id: cid }, false)
                  );
                }
                for (const ps of op.productStockUpdates ?? []) {
                  const targetProd = ownerSyncSnapshotRef.current.products.find(
                    (p) => p.id === ps.productId
                  );
                  if (targetProd) {
                    const updatedP = {
                      ...targetProd,
                      stock: ps.newStock,
                      updatedAt: new Date().toISOString(),
                    };
                    const pid = sanitizeDocId(ps.productId);
                    await upsertFirestoreDoc(
                      doc(db, 'products', pid),
                      buildFirestoreProductPayload(updatedP, true),
                      buildFirestoreProductPayload(updatedP, false)
                    );
                  }
                }
                ackedIds.push(op.opId);
              }
            }
          } catch {
            // Keep unacked ops for next sync retry
          }
        }

        if (ackedIds.length > 0 || ackedPublicOrderIds.length > 0) {
          const ackHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BestLaptopBD',
          };
          if (authToken) {
            ackHeaders.Authorization = `Bearer ${authToken}`;
          }
          await fetch('/api/owner/workspace-sync/ack', {
            method: 'POST',
            credentials: 'include',
            headers: ackHeaders,
            body: JSON.stringify({
              opIds: ackedIds,
              publicOrderIds: ackedPublicOrderIds,
            }),
          });
        }
      } catch {
        // Ignore transient sync failures
      } finally {
        ownerSyncInFlightRef.current = false;
      }
    };

    const initialTimer = window.setTimeout(runOwnerMirrorSync, 1200);
    const interval = window.setInterval(runOwnerMirrorSync, 8000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [
    authReady,
    isFirebaseAdmin,
    firebaseUser,
    ownerSessionUnlocked,
    staffUser,
    getOwnerAuthHeader,
    state.products.length,
    state.customerOrders?.length,
    state.sales.length,
    state.customers.length,
    state.duePayments.length,
    state.purchases.length,
    state.suppliers?.length,
    state.supplierPayments?.length,
    state.expenses?.length,
    state.stockRequests?.length,
  ]);

  // Customer-only private listeners (own profile doc + own UID-scoped orders only)
  useEffect(() => {
    if (!authReady || !firebaseUser || isFirebaseAdmin || ownerSessionUnlocked || staffUser) {
      if (!ownerSessionUnlocked && !staffUser) {
        setCustomerProfile(null);
        setCustomerProfileLoading(false);
      }
      return;
    }

    const uid = sanitizeDocId(firebaseUser.uid);
    setCustomerProfileLoading(true);

    // Immediately clear any previous session orders/ledgers before loading this UID's orders
    setState((prev) => ({
      ...prev,
      sales: [],
      customers: [],
      duePayments: [],
      purchases: [],
      suppliers: [],
      supplierPayments: [],
      expenses: [],
      customerOrders: [],
      stockRequests: [],
    }));
    setRestockedNotification(null);

    const profileRef = doc(db, 'customerProfiles', uid);
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          setCustomerProfile({
            uid: snap.id,
            name: String(data.name || firebaseUser.displayName || 'Customer'),
            username: typeof data.username === 'string' ? data.username : undefined,
            phone: String(data.phone || ''),
            email: String(data.email || firebaseUser.email || ''),
            address: typeof data.address === 'string' ? data.address : undefined,
            role: 'customer',
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          });
          setCustomerProfileLoading(false);
        } else {
          const fallbackName =
            firebaseUser.displayName?.trim() ||
            firebaseUser.email?.split('@')[0] ||
            'Customer';
          const fallbackEmail = (firebaseUser.email || '').trim().toLowerCase();
          if (fallbackEmail) {
            const initialDoc = stripUndefinedDeep({
              uid,
              name: fallbackName.slice(0, 160),
              phone: (firebaseUser.phoneNumber || '').slice(0, 40),
              email: fallbackEmail.slice(0, 200),
              role: 'customer' as const,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            void setDoc(profileRef, initialDoc).catch((err) => {
              setCustomerProfileLoading(false);
              handleFirestoreError(err, OperationType.CREATE, `customerProfiles/${uid}`);
            });
          } else {
            setCustomerProfile(null);
            setCustomerProfileLoading(false);
          }
        }
      },
      (err) => {
        setCustomerProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, `customerProfiles/${uid}`);
      }
    );

    const customerOrdersQuery = query(
      collection(db, 'orders'),
      where('customerUid', '==', uid),
      limit(50)
    );
    const unsubCustomerOrders = onSnapshot(
      customerOrdersQuery,
      (snap) => {
        const list: CustomerOrder[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as CustomerOrder),
            id: d.id,
          };
        });
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        for (const ord of list) {
          updateLocalMyOrderStatus(ord.orderNumber, ord.status, {
            courierName: ord.courierName,
            processedAt: ord.processedAt,
            deliveredAt: ord.deliveredAt,
          });
        }
        setState((prev) => ({
          ...prev,
          customerOrders: list,
        }));
      },
      (err) => {
        console.error('Firestore customer orders listener error:', err);
      }
    );

    return () => {
      unsubProfile();
      unsubCustomerOrders();
    };
  }, [authReady, firebaseUser, isFirebaseAdmin, ownerSessionUnlocked, staffUser]);

  // --- Firebase Auth Actions ---
  const adminSignInEmail = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; needsVerification?: boolean }> => {
      const normalized = email.trim().toLowerCase();
      if (!isEmailAllowedAdmin(normalized, state.settings.allowedAdminEmails)) {
        return {
          ok: false,
          error: 'Access denied: this email address is not on the admin allowlist.',
        };
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, normalized, password);
        if (!isEmailAllowedAdmin(cred.user.email, state.settings.allowedAdminEmails)) {
          await signOut(auth);
          return { ok: false, error: 'Unauthorized email account.' };
        }
        if (!cred.user.emailVerified) {
          return {
            ok: false,
            needsVerification: true,
            error: 'Please verify your email address before accessing the Admin Panel.',
          };
        }
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/operation-not-allowed')) {
          return {
            ok: false,
            error:
              'Email/Password login is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). You can enable it there or use Google Sign-In below.',
          };
        }
        if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
          return { ok: false, error: 'Invalid admin email or password.' };
        }
        return { ok: false, error: msg };
      }
    },
    [state.settings.allowedAdminEmails]
  );

  const adminRegisterEmail = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; verificationSent?: boolean }> => {
      const normalized = email.trim().toLowerCase();
      if (!isEmailAllowedAdmin(normalized, state.settings.allowedAdminEmails)) {
        return {
          ok: false,
          error: 'Registration blocked: only authorized admin emails can create an admin account.',
        };
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, normalized, password);
        await sendEmailVerification(cred.user);
        return { ok: true, verificationSent: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/operation-not-allowed')) {
          return {
            ok: false,
            error:
              'Email/Password sign-up is not enabled in Firebase Console yet. Enable Email/Password under Authentication → Sign-in method or sign in with Google below.',
          };
        }
        if (msg.includes('auth/email-already-in-use')) {
          return { ok: false, error: 'An account with this email already exists. Please sign in.' };
        }
        return { ok: false, error: msg };
      }
    },
    [state.settings.allowedAdminEmails]
  );

  const adminSignInGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isEmailAllowedAdmin(cred.user.email, state.settings.allowedAdminEmails)) {
        await signOut(auth);
        return {
          ok: false,
          error: `Access denied: ${cred.user.email || 'this account'} is not an authorized admin email.`,
        };
      }
      if (!cred.user.emailVerified) {
        await signOut(auth);
        return {
          ok: false,
          error: 'Access denied: your Google email address must be verified.',
        };
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        return {
          ok: false,
          error: `Domain "${host}" is not authorized in Firebase yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
        };
      }
      if (msg.includes('auth/popup-blocked')) {
        return {
          ok: false,
          error: 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        };
      }
      if (msg.includes('auth/popup-closed-by-user') || msg.includes('auth/cancelled-popup-request')) {
        return { ok: false, error: 'Sign-in cancelled. Please try again.' };
      }
      return { ok: false, error: msg };
    }
  }, [state.settings.allowedAdminEmails]);

  const adminSendVerification = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'No signed-in user.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }, []);

  const adminResetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const normalized = email.trim().toLowerCase();
      if (!normalized) {
        return { ok: false, error: 'Please enter your admin email first.' };
      }
      if (!isEmailAllowedAdmin(normalized, state.settings.allowedAdminEmails)) {
        return {
          ok: false,
          error: 'Password reset is restricted to authorized admin emails.',
        };
      }
      try {
        await sendPasswordResetEmail(auth, normalized);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/user-not-found')) {
          return {
            ok: false,
            error: 'No account exists yet for this email. Switch to "First-Time Setup" tab to create your password.',
          };
        }
        return { ok: false, error: msg };
      }
    },
    [state.settings.allowedAdminEmails]
  );

  const adminReloadUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    setFirebaseUser(auth.currentUser);
    return Boolean(auth.currentUser.emailVerified);
  }, []);

  const adminSignOut = useCallback(async () => {
    autoSeededRef.current = false;
    firebasePulledRef.current = false;
    ownerHydratedRef.current = false;
    setCloudSynced(false);
    clearLocalStaffState();
    clearLocalOwnerPinState();
    try {
      sessionStorage.removeItem(ADMIN_LOCKED_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'BestLaptopBD' },
    }).catch(() => undefined);
    await signOut(auth);
  }, [clearLocalStaffState, clearLocalOwnerPinState]);

  // --- Customer Firebase Auth Actions (Strictly Isolated per UID) ---
  const customerSignInEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, error: 'সঠিক ইমেইল ঠিকানা দিন।' };
      }
      if (isEmailAllowedAdmin(normalized, state.settings.allowedAdminEmails)) {
        return {
          ok: false,
          error: 'এটি অ্যাডমিন ইমেইল। অ্যাডমিন প্যানেল থেকে লগইন করুন অথবা কাস্টমার ইমেইল ব্যবহার করুন।',
        };
      }
      try {
        await signInWithEmailAndPassword(auth, normalized, password);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/operation-not-allowed')) {
          return {
            ok: false,
            error:
              'Firebase Console থেকে Email/Password সাইন-ইন চালু করা হয়নি (Authentication → Sign-in method → Email/Password Enable করুন) অথবা Google দিয়ে লগইন করুন।',
          };
        }
        if (
          msg.includes('auth/invalid-credential') ||
          msg.includes('auth/wrong-password') ||
          msg.includes('auth/user-not-found')
        ) {
          return { ok: false, error: 'ভুল ইমেইল অথবা পাসওয়ার্ড। আবার চেষ্টা করুন।' };
        }
        if (msg.includes('auth/too-many-requests')) {
          return { ok: false, error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' };
        }
        return { ok: false, error: msg };
      }
    },
    [state.settings.allowedAdminEmails]
  );

  const customerRegisterEmail = useCallback(
    async (input: {
      name: string;
      phone: string;
      email: string;
      address?: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const normalizedEmail = input.email.trim().toLowerCase();
      const cleanName = input.name.trim();
      const cleanPhone = input.phone.trim();
      const cleanAddress = input.address?.trim();

      if (!cleanName || !cleanPhone) {
        return { ok: false, error: 'আপনার নাম এবং মোবাইল নম্বর দিন।' };
      }
      if (!normalizedEmail || !normalizedEmail.includes('@')) {
        return { ok: false, error: 'সঠিক Gmail / Email ঠিকানা দিন।' };
      }
      if (isEmailAllowedAdmin(normalizedEmail, state.settings.allowedAdminEmails)) {
        return {
          ok: false,
          error: 'এই ইমেইলটি অ্যাডমিন অ্যাকাউন্টের জন্য সংরক্ষিত। অন্য ইমেইল ব্যবহার করুন।',
        };
      }
      const strength = evaluatePasswordStrength(input.password);
      if (!strength.isStrong) {
        return {
          ok: false,
          error:
            'পাসওয়ার্ড শক্তিশালী হতে হবে: কমপক্ষে ৮ অক্ষর, বড় হাতের অক্ষর (A-Z), ছোট হাতের অক্ষর (a-z), সংখ্যা (123) ও বিশেষ চিহ্ন (@#$) থাকতে হবে।',
        };
      }

      try {
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
        const uid = sanitizeDocId(cred.user.uid);
        const profilePayload = stripUndefinedDeep({
          uid,
          name: cleanName.slice(0, 160),
          phone: cleanPhone.slice(0, 40),
          email: normalizedEmail.slice(0, 200),
          address: cleanAddress ? cleanAddress.slice(0, 500) : undefined,
          role: 'customer' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'customerProfiles', uid), profilePayload);
        const nowIso = new Date().toISOString();
        setCustomerProfile({
          uid,
          name: cleanName.slice(0, 160),
          phone: cleanPhone.slice(0, 40),
          email: normalizedEmail.slice(0, 200),
          address: cleanAddress ? cleanAddress.slice(0, 500) : undefined,
          role: 'customer',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/operation-not-allowed')) {
          return {
            ok: false,
            error:
              'Firebase Console এ Email/Password সাইন-ইন চালু করা নেই (Authentication → Sign-in method → Email/Password Enable করুন)।',
          };
        }
        if (msg.includes('auth/email-already-in-use')) {
          return {
            ok: false,
            error: 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। Login ট্যাব থেকে লগইন করুন।',
          };
        }
        if (msg.includes('auth/weak-password')) {
          return { ok: false, error: 'পাসওয়ার্ডটি আরও শক্তিশালী করুন।' };
        }
        return { ok: false, error: msg };
      }
    },
    [state.settings.allowedAdminEmails]
  );

  const customerSignInGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isEmailAllowedAdmin(cred.user.email, state.settings.allowedAdminEmails)) {
        return {
          ok: true,
        };
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/popup-closed-by-user')) {
        return { ok: false, error: 'গুগল সাইন-ইন পপআপ বন্ধ করা হয়েছে।' };
      }
      return { ok: false, error: msg };
    }
  }, [state.settings.allowedAdminEmails]);

  const customerResetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, error: 'পাসওয়ার্ড রিসেট করতে সঠিক ইমেইল দিন।' };
      }
      try {
        await sendPasswordResetEmail(auth, normalized);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/user-not-found')) {
          return { ok: false, error: 'এই ইমেইলে কোনো কাস্টমার অ্যাকাউন্ট পাওয়া যায়নি।' };
        }
        return { ok: false, error: msg };
      }
    },
    []
  );

  const customerUpdatePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        return { ok: false, error: 'অনুগ্রহ করে আগে লগইন করুন।' };
      }
      const strength = evaluatePasswordStrength(newPassword);
      if (!strength.isStrong) {
        return {
          ok: false,
          error:
            'নতুন পাসওয়ার্ড শক্তিশালী হতে হবে (৮ অক্ষর, A-Z, a-z, 123 ও @#$ সহ)।',
        };
      }
      try {
        const cred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, cred);
        await updatePassword(user, newPassword);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('auth/wrong-password') ||
          msg.includes('auth/invalid-credential')
        ) {
          return { ok: false, error: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।' };
        }
        return { ok: false, error: msg };
      }
    },
    []
  );

  const customerSaveProfile = useCallback(
    async (updates: {
      name?: string;
      phone?: string;
      address?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!auth.currentUser) {
        return { ok: false, error: 'অনুগ্রহ করে আগে লগইন করুন।' };
      }
      const uid = sanitizeDocId(auth.currentUser.uid);
      const nextName = (updates.name ?? customerProfile?.name ?? 'Customer').trim();
      const nextPhone = (updates.phone ?? customerProfile?.phone ?? '').trim();
      const nextAddress =
        updates.address !== undefined ? updates.address.trim() : customerProfile?.address;
      if (!nextName) {
        return { ok: false, error: 'আপনার নাম খালি রাখা যাবে না।' };
      }
      try {
        const ref = doc(db, 'customerProfiles', uid);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(
            ref,
            stripUndefinedDeep({
              name: nextName.slice(0, 160),
              phone: nextPhone.slice(0, 40),
              address: nextAddress ? nextAddress.slice(0, 500) : undefined,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await setDoc(
            ref,
            stripUndefinedDeep({
              uid,
              name: nextName.slice(0, 160),
              phone: nextPhone.slice(0, 40),
              email: (auth.currentUser.email || '').trim().toLowerCase().slice(0, 200),
              address: nextAddress ? nextAddress.slice(0, 500) : undefined,
              role: 'customer' as const,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `customerProfiles/${uid}`);
        return { ok: false, error: 'প্রোফাইল সেভ করা যায়নি।' };
      }
    },
    [customerProfile]
  );

  const customerCheckUsername = useCallback(
    async (
      rawUsername: string
    ): Promise<{
      clean: string;
      state: 'empty' | 'invalid' | 'reserved' | 'taken' | 'available';
      message: string;
    }> => {
      const clean = sanitizeCustomerUsername(rawUsername);
      if (!clean) {
        return { clean, state: 'empty', message: '' };
      }
      if (clean.length < 3 || clean.length > 20) {
        return {
          clean,
          state: 'invalid',
          message: 'কমপক্ষে ৩ থেকে ২০ অক্ষরের ইউজারনেম দিন।',
        };
      }
      if (RESERVED_USERNAMES.has(clean)) {
        return {
          clean,
          state: 'reserved',
          message: `@${clean} সংরক্ষিত নাম, অনুগ্রহ করে অন্য ইউজারনেম দিন।`,
        };
      }
      try {
        const snap = await getDoc(doc(db, 'usernames', clean));
        if (snap.exists()) {
          const data = snap.data() as { uid?: string };
          if (auth.currentUser && data.uid === sanitizeDocId(auth.currentUser.uid)) {
            return {
              clean,
              state: 'available',
              message: `@${clean} আপনার বর্তমান ইউজারনেম`,
            };
          }
          return {
            clean,
            state: 'taken',
            message: `@${clean} অন্য একাউন্টে ব্যবহৃত হচ্ছে, অন্য একটি ইউজারনেম দিন।`,
          };
        }
        return {
          clean,
          state: 'available',
          message: `@${clean} ব্যবহার করা যাবে (Available)`,
        };
      } catch {
        return {
          clean,
          state: 'invalid',
          message: 'ইউজারনেম যাচাই করা যায়নি। আবার চেষ্টা করুন।',
        };
      }
    },
    []
  );

  const customerClaimUsername = useCallback(
    async (
      rawUsername: string
    ): Promise<{ ok: boolean; error?: string; username?: string }> => {
      if (!auth.currentUser) {
        return { ok: false, error: 'অনুগ্রহ করে আগে লগইন করুন।' };
      }
      const uid = sanitizeDocId(auth.currentUser.uid);
      const clean = sanitizeCustomerUsername(rawUsername);
      if (clean.length < 3 || clean.length > 20) {
        return {
          ok: false,
          error: 'ইউজারনেম ৩ থেকে ২০ অক্ষরের মধ্যে হতে হবে (শুধু ইংরেজি অক্ষর, সংখ্যা ও _ )।',
        };
      }
      if (RESERVED_USERNAMES.has(clean)) {
        return { ok: false, error: 'এই ইউজারনেমটি সংরক্ষিত। অন্য একটি দিন।' };
      }
      try {
        const usernameRef = doc(db, 'usernames', clean);
        const existingSnap = await getDoc(usernameRef);
        if (existingSnap.exists()) {
          const data = existingSnap.data() as { uid?: string };
          if (data.uid !== uid) {
            return {
              ok: false,
              error: `@${clean} আগে থেকেই অন্য একাউন্টে ব্যবহৃত হচ্ছে।`,
            };
          }
        }
        const batch = writeBatch(db);
        const previousUsername = customerProfile?.username
          ? sanitizeCustomerUsername(customerProfile.username)
          : '';
        if (previousUsername && previousUsername !== clean) {
          batch.delete(doc(db, 'usernames', previousUsername));
        }
        batch.set(usernameRef, {
          username: clean,
          uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'customerProfiles', uid), {
          username: clean,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return { ok: true, username: clean };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `usernames/${clean}`);
        return { ok: false, error: 'ইউজারনেম সেভ করা যায়নি।' };
      }
    },
    [customerProfile?.username]
  );

  const customerSignOut = useCallback(async () => {
    setCustomerProfile(null);
    setState((prev) => ({
      ...prev,
      sales: [],
      customers: [],
      duePayments: [],
      purchases: [],
      expenses: [],
      customerOrders: [],
    }));
    await signOut(auth);
  }, []);

  // Helper: apply signed stock deltas (negative = deduct, positive = restore) across state & Firestore
  const applyComboStockAdjustments = useCallback(
    (deltasByProductId: Map<string, number>) => {
      if (deltasByProductId.size === 0) return;
      const now = new Date().toISOString();

      for (const [pid, delta] of deltasByProductId.entries()) {
        if (delta === 0) continue;
        markProductTouched(pid);
        if (!isFirebaseAdminRef.current) {
          const prevRes = clientReservedByProdRef.current.get(pid) ?? 0;
          const nextRes = Math.max(0, prevRes - delta);
          if (nextRes > 0) {
            clientReservedByProdRef.current.set(pid, nextRes);
          } else {
            clientReservedByProdRef.current.delete(pid);
          }
        }
      }

      const updatedProductsMap = new Map<string, Product>();
      const nextProducts = productsRef.current.map((p) => {
        const delta = deltasByProductId.get(p.id);
        if (!delta) return p;
        const nextProd: Product = {
          ...p,
          stock: Math.max(0, p.stock + delta),
          updatedAt: now,
        };
        updatedProductsMap.set(p.id, nextProd);
        return nextProd;
      });
      productsRef.current = nextProducts;

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const delta = deltasByProductId.get(p.id);
          if (!delta) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock + delta),
            updatedAt: now,
          };
        }),
      }));

      if (isFirebaseAdmin) {
        updatedProductsMap.forEach((nextProd, prodId) => {
          const pid = sanitizeDocId(prodId);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(nextProd, true),
            buildFirestoreProductPayload(nextProd, false)
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `products/${pid}`));
        });
      }
      if ((isFirebaseAdmin || ownerSessionUnlockedRef.current) && !staffUserRef.current) {
        syncOwnerWorkspacePatch({ products: nextProducts });
      }
    },
    [isFirebaseAdmin, markProductTouched, syncOwnerWorkspacePatch]
  );

  // --- Cart Operations ---
  const addToCart = useCallback(
    (product: Product) => {
      if (product.stock <= 0) {
        notify(`"${product.name}" is out of stock.`, 'error');
        return;
      }

      setCart((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) {
            notify(`Max available stock reached (${product.stock} pcs).`, 'error');
            return prev;
          }
          notify(`Updated "${product.name}" qty in bill (${existing.quantity + 1})`);
          return prev.map((item) =>
            item.productId === product.id
              ? { ...item, quantity: item.quantity + 1 }
              : item
          );
        }
        notify(`Added "${product.name}" to POS bill`);
        return [
          ...prev,
          {
            productId: product.id,
            quantity: 1,
            unitPrice: getEffectiveProductPrice(product),
          },
        ];
      });
    },
    [notify]
  );

  const addComboToCart = useCallback(
    (comboId: string, qty = 1): boolean => {
      const combo = (state.combos ?? []).find((c) => c.id === comboId && c.active);
      if (!combo) {
        notify('Selected combo offer is currently unavailable.', 'error');
        return false;
      }
      const safeQty = Math.max(1, Math.floor(qty));
      const laptop = state.products.find(
        (p) => p.id === combo.laptopProductId && p.isActive !== false
      );
      if (!laptop) {
        notify('The laptop included in this combo is unavailable.', 'error');
        return false;
      }

      const componentList: Array<{ product: Product; qtyPerCombo: number }> = [
        { product: laptop, qtyPerCombo: 1 },
      ];
      for (const acc of combo.accessoryItems) {
        const accProd = state.products.find(
          (p) => p.id === acc.productId && p.isActive !== false
        );
        if (!accProd) {
          notify('One of the accessories in this combo is unavailable.', 'error');
          return false;
        }
        const existingComp = componentList.find((c) => c.product.id === accProd.id);
        if (existingComp) {
          existingComp.qtyPerCombo += Math.max(1, Math.floor(acc.quantity));
        } else {
          componentList.push({
            product: accProd,
            qtyPerCombo: Math.max(1, Math.floor(acc.quantity)),
          });
        }
      }

      const regularCartQtyMap = new Map<string, number>();
      for (const ci of cart) {
        if (!ci.stockDeductedOnCart) {
          regularCartQtyMap.set(
            ci.productId,
            (regularCartQtyMap.get(ci.productId) ?? 0) + ci.quantity
          );
        }
      }

      for (const comp of componentList) {
        const alreadyInSingleCart = regularCartQtyMap.get(comp.product.id) ?? 0;
        const avail = Math.max(0, comp.product.stock - alreadyInSingleCart);
        const needed = comp.qtyPerCombo * safeQty;
        if (avail < needed) {
          notify(
            `Insufficient stock for "${comp.product.name}" in this combo (Available: ${avail}).`,
            'error'
          );
          return false;
        }
      }

      const stockDeltas = new Map<string, number>();
      const comboDetails: CartComboItemDetail[] = [];
      for (const comp of componentList) {
        const totalNeeded = comp.qtyPerCombo * safeQty;
        stockDeltas.set(comp.product.id, -totalNeeded);
        comboDetails.push({
          productId: comp.product.id,
          productName: comp.product.name,
          brand: comp.product.brand,
          quantity: comp.qtyPerCombo,
          regularUnitPrice: getEffectiveProductPrice(comp.product),
        });
      }

      applyComboStockAdjustments(stockDeltas);

      const cartKey = `combo::${combo.id}`;
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === cartKey);
        if (existing) {
          return prev.map((item) =>
            item.productId === cartKey
              ? {
                  ...item,
                  quantity: item.quantity + safeQty,
                  unitPrice: combo.comboPrice,
                  comboTitle: combo.title,
                  comboItems: comboDetails,
                  stockDeductedOnCart: true,
                }
              : item
          );
        }
        return [
          ...prev,
          {
            productId: cartKey,
            quantity: safeQty,
            unitPrice: combo.comboPrice,
            comboId: combo.id,
            comboTitle: combo.title,
            comboItems: comboDetails,
            stockDeductedOnCart: true,
          },
        ];
      });

      notify(`Added combo "${combo.title}" to cart & reserved stock!`);
      return true;
    },
    [state.combos, state.products, cart, applyComboStockAdjustments, notify]
  );

  const updateCartQty = useCallback(
    (productId: string, delta: number) => {
      if (delta === 0) return;
      const targetItem = cart.find((item) => item.productId === productId);
      if (!targetItem) return;

      if (
        targetItem.stockDeductedOnCart &&
        targetItem.comboItems &&
        targetItem.comboItems.length > 0
      ) {
        const nextQty = targetItem.quantity + delta;
        if (delta > 0) {
          const regularCartQtyMap = new Map<string, number>();
          for (const ci of cart) {
            if (!ci.stockDeductedOnCart) {
              regularCartQtyMap.set(
                ci.productId,
                (regularCartQtyMap.get(ci.productId) ?? 0) + ci.quantity
              );
            }
          }
          for (const comp of targetItem.comboItems) {
            const prod = state.products.find((p) => p.id === comp.productId);
            const alreadyInSingleCart = regularCartQtyMap.get(comp.productId) ?? 0;
            const avail = Math.max(0, (prod?.stock ?? 0) - alreadyInSingleCart);
            const needed = comp.quantity * delta;
            if (!prod || avail < needed) {
              notify(
                `Only ${avail} pcs remaining for "${comp.productName}" in this combo.`,
                'error'
              );
              return;
            }
          }
          const deltas = new Map<string, number>();
          for (const comp of targetItem.comboItems) {
            deltas.set(comp.productId, -(comp.quantity * delta));
          }
          applyComboStockAdjustments(deltas);
        } else {
          const actualRestoreUnits = Math.min(targetItem.quantity, Math.abs(delta));
          const deltas = new Map<string, number>();
          for (const comp of targetItem.comboItems) {
            deltas.set(comp.productId, comp.quantity * actualRestoreUnits);
          }
          applyComboStockAdjustments(deltas);
        }

        setCart((prev) =>
          prev
            .map((item) => {
              if (item.productId !== productId) return item;
              if (nextQty <= 0) return null;
              return { ...item, quantity: nextQty };
            })
            .filter((x): x is CartItem => x !== null)
        );
        return;
      }

      const product = state.products.find((p) => p.id === productId);
      const maxStock = product?.stock ?? 0;

      setCart((prev) =>
        prev
          .map((item) => {
            if (item.productId !== productId) return item;
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            if (nextQty > maxStock) {
              notify(`Only ${maxStock} pcs available in stock.`, 'error');
              return item;
            }
            return { ...item, quantity: nextQty };
          })
          .filter((x): x is CartItem => x !== null)
      );
    },
    [cart, state.products, applyComboStockAdjustments, notify]
  );

  const updateCartPrice = useCallback((productId: string, newPrice: number) => {
    if (!Number.isFinite(newPrice) || newPrice < 0) return;
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, unitPrice: Math.round(newPrice) } : item
      )
    );
  }, []);

  const removeFromCart = useCallback(
    (productId: string) => {
      const targetItem = cart.find((item) => item.productId === productId);
      if (
        targetItem?.stockDeductedOnCart &&
        targetItem.comboItems &&
        targetItem.comboItems.length > 0
      ) {
        const deltas = new Map<string, number>();
        for (const comp of targetItem.comboItems) {
          deltas.set(
            comp.productId,
            (deltas.get(comp.productId) ?? 0) + comp.quantity * targetItem.quantity
          );
        }
        applyComboStockAdjustments(deltas);
      }
      setCart((prev) => prev.filter((item) => item.productId !== productId));
    },
    [cart, applyComboStockAdjustments]
  );

  const clearCart = useCallback(
    (keepReservedStock?: boolean | unknown) => {
      if (keepReservedStock !== true) {
        const deltas = new Map<string, number>();
        for (const item of cart) {
          if (item.stockDeductedOnCart && item.comboItems && item.comboItems.length > 0) {
            for (const comp of item.comboItems) {
              deltas.set(
                comp.productId,
                (deltas.get(comp.productId) ?? 0) + comp.quantity * item.quantity
              );
            }
          }
        }
        if (deltas.size > 0) {
          applyComboStockAdjustments(deltas);
        }
      }
      setCart([]);
    },
    [cart, applyComboStockAdjustments]
  );

  // --- Product Operations (Firestore synced when Admin) ---
  const addProduct = useCallback(
    (
      input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
      options?: { featureOnHome?: boolean }
    ): Product => {
      if (accountRoleRef.current === 'Viewer') {
        notify('Viewer role has read-only access and cannot add products.', 'error');
        return {
          ...input,
          buyingPrice: 0,
          id: 'denied',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      if (accountRoleRef.current === 'Editor') {
        notify('Editor role can only edit product photos and descriptions, not add products.', 'error');
        return {
          ...input,
          buyingPrice: 0,
          id: 'denied',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('products')) {
        notify('Permission required to add products.', 'error');
        return {
          ...input,
          buyingPrice: 0,
          id: 'denied',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      const now = new Date().toISOString();
      const assignedCode =
        input.productCode?.trim() || getNextProductCode(productsRef.current);
      const newProduct: Product = {
        ...input,
        productCode: assignedCode,
        id: generateId('prod'),
        createdAt: now,
        updatedAt: now,
      };
      const nextProductsList = [newProduct, ...productsRef.current];
      productsRef.current = nextProductsList;
      markProductTouched(newProduct.id);

      const shouldFeature = options?.featureOnHome !== false;
      const baseHome = homePageRef.current ?? createDefaultHomePageConfig();
      const existingFeatured = baseHome.featuredProductIds ?? [];
      const subSync = syncSubCategoryIntoFeatured(
        baseHome.featuredCategories,
        newProduct.subCategory
      );
      const homeChanged = shouldFeature || subSync.changed;
      if (homeChanged) {
        markConfigTouched('homePage');
      }
      const nextHome: HomePageConfig = {
        ...baseHome,
        featuredCategories: subSync.list,
        featuredProductIds: shouldFeature
          ? [newProduct.id, ...existingFeatured.filter((fid) => fid !== newProduct.id)]
          : existingFeatured,
      };
      if (homeChanged) {
        homePageRef.current = nextHome;
      }

      setState((prev) => {
        const curHome = prev.homePage ?? createDefaultHomePageConfig();
        const curIds = curHome.featuredProductIds ?? [];
        const prevSubSync = syncSubCategoryIntoFeatured(
          curHome.featuredCategories,
          newProduct.subCategory
        );
        return {
          ...prev,
          products: [newProduct, ...prev.products],
          homePage:
            shouldFeature || prevSubSync.changed
              ? {
                  ...curHome,
                  featuredCategories: prevSubSync.list,
                  featuredProductIds: shouldFeature
                    ? [newProduct.id, ...curIds.filter((fid) => fid !== newProduct.id)]
                    : curIds,
                }
              : prev.homePage,
        };
      });

      if (isFirebaseAdmin) {
        const pid = sanitizeDocId(newProduct.id);
        void setDoc(doc(db, 'products', pid), buildFirestoreProductPayload(newProduct, true)).catch(
          (err) => handleFirestoreError(err, OperationType.CREATE, `products/${pid}`)
        );
        if (homeChanged) {
          void setDoc(doc(db, 'storeConfig', 'homePage'), {
            docType: 'homePage',
            payload: stripUndefinedDeep(nextHome),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
          );
        }
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(homeChanged ? { homePage: nextHome } : {}),
        });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('products', { products: nextProductsList });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(homeChanged ? { homePage: nextHome } : {}),
        });
      }
      notify(`Added "${newProduct.name}" (${assignedCode}) to inventory`);
      return newProduct;
    },
    [
      isFirebaseAdmin,
      markProductTouched,
      markConfigTouched,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  const updateProduct = useCallback(
    (id: string, updates: Partial<Omit<Product, 'id' | 'createdAt'>>) => {
      if (accountRoleRef.current === 'Viewer') {
        notify('Viewer role has read-only access and cannot edit products.', 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('products')) {
        notify('Permission required to edit products.', 'error');
        return;
      }
      let safeUpdates: Partial<Omit<Product, 'id' | 'createdAt'>> = updates;
      if (accountRoleRef.current === 'Editor') {
        const editorOnly: Partial<Omit<Product, 'id' | 'createdAt'>> = {};
        if ('description' in updates) editorOnly.description = updates.description;
        if ('seoTitle' in updates) editorOnly.seoTitle = updates.seoTitle;
        if ('imageUrl' in updates) editorOnly.imageUrl = updates.imageUrl;
        if ('galleryImages' in updates) editorOnly.galleryImages = updates.galleryImages;
        if ('videoUrl' in updates) editorOnly.videoUrl = updates.videoUrl;
        if (Object.keys(editorOnly).length === 0) {
          notify('Editor role can only edit product photos, gallery, video & descriptions.', 'error');
          return;
        }
        safeUpdates = editorOnly;
      }
      const now = new Date().toISOString();
      markProductTouched(id);
      const current = productsRef.current.find((p) => p.id === id);
      const prevStock = current?.stock ?? 0;
      const merged: Product | undefined = current
        ? { ...current, ...safeUpdates, updatedAt: now }
        : undefined;

      const curHome = homePageRef.current ?? createDefaultHomePageConfig();
      const subSync = syncSubCategoryIntoFeatured(
        curHome.featuredCategories,
        safeUpdates.subCategory
      );
      let nextHomeForFirestore: HomePageConfig | undefined;
      if (subSync.changed) {
        markConfigTouched('homePage');
        nextHomeForFirestore = {
          ...curHome,
          featuredCategories: subSync.list,
        };
        homePageRef.current = nextHomeForFirestore;
      }

      const nextProductsList = productsRef.current.map((p) =>
        p.id === id ? { ...p, ...safeUpdates, updatedAt: now } : p
      );
      productsRef.current = nextProductsList;

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === id ? { ...p, ...safeUpdates, updatedAt: now } : p
        ),
        homePage: nextHomeForFirestore ?? prev.homePage,
      }));

      if (isFirebaseAdmin) {
        if (merged) {
          const pid = sanitizeDocId(id);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(merged, true),
            buildFirestoreProductPayload(merged, false)
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `products/${pid}`));
        }
        if (nextHomeForFirestore) {
          void setDoc(doc(db, 'storeConfig', 'homePage'), {
            docType: 'homePage',
            payload: stripUndefinedDeep(nextHomeForFirestore),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
          );
        }
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(nextHomeForFirestore ? { homePage: nextHomeForFirestore } : {}),
        });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('products', { products: nextProductsList });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(nextHomeForFirestore ? { homePage: nextHomeForFirestore } : {}),
        });
      }

      if (merged && prevStock <= 0 && merged.stock > 0) {
        const pendingReqs = (state.stockRequests ?? []).filter(
          (r) => r.productId === id && r.status === 'Pending'
        );
        if (pendingReqs.length > 0) {
          setRestockedNotification({
            productId: merged.id,
            productName: merged.name,
            newStock: merged.stock,
            sellingPrice: getEffectiveProductPrice(merged),
            requestIds: pendingReqs.map((r) => r.id),
          });
          notify(
            `"${merged.name}" is back in stock! ${pendingReqs.length} customer request${pendingReqs.length > 1 ? 's' : ''} ready to notify.`,
            'info'
          );
          return;
        }
      }

      notify('Product details updated');
    },
    [
      isFirebaseAdmin,
      state.stockRequests,
      markProductTouched,
      markConfigTouched,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  const dismissRestockedNotification = useCallback(() => {
    setRestockedNotification(null);
  }, []);

  const addStockRequest = useCallback(
    (input: {
      productId: string;
      customerName: string;
      customerPhone: string;
    }): { ok: true; request: StockRequest } | { ok: false; error: string } => {
      const cleanName = input.customerName.trim().slice(0, 160);
      const cleanPhone = normalizeBDPhone(input.customerPhone);
      if (!cleanName) {
        return { ok: false, error: 'Please enter your name.' };
      }
      if (!isValidBDPhone(cleanPhone)) {
        return {
          ok: false,
          error: 'Enter a valid Bangladeshi phone number (01XXXXXXXXX, 11 digits).',
        };
      }
      const product = state.products.find((p) => p.id === input.productId);
      if (!product) {
        return { ok: false, error: 'Selected product was not found.' };
      }
      const now = new Date().toISOString();
      const reqId = sanitizeDocId(generateId('sreq'));
      const pid = sanitizeDocId(product.id);
      const newRequest: StockRequest = {
        id: reqId,
        productId: pid,
        productName: product.name.trim().slice(0, 240),
        customerName: cleanName,
        customerPhone: cleanPhone,
        status: 'Pending',
        date: now,
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        stockRequests: [newRequest, ...(prev.stockRequests ?? [])],
      }));

      void setDoc(
        doc(db, 'stockRequests', reqId),
        stripUndefinedDeep({
          id: reqId,
          productId: pid,
          productName: newRequest.productName,
          customerName: newRequest.customerName,
          customerPhone: newRequest.customerPhone,
          status: 'Pending',
          date: now,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `stockRequests/${reqId}`));

      void fetch('/api/public/feedback-mirror', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        },
        body: JSON.stringify({ kind: 'stock-request', item: newRequest }),
      }).catch(() => undefined);

      notify('Notification request saved! We will contact you when back in stock.');
      return { ok: true, request: newRequest };
    },
    [state.products, notify]
  );

  const markStockRequestNotified = useCallback(
    (requestId: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('stock-requests')) {
        notify('Permission required to update stock requests.', 'error');
        return;
      }
      const existingReq = stockRequestsRef.current.find((r) => r.id === requestId);
      const now = new Date().toISOString();
      markLedgerTouched('stockRequests', requestId);
      const nextRequests = stockRequestsRef.current.map((r) =>
        r.id === requestId ? { ...r, status: 'Notified' as const, notifiedAt: now, updatedAt: now } : r
      );
      stockRequestsRef.current = nextRequests;
      setState((prev) => ({
        ...prev,
        stockRequests: (prev.stockRequests ?? []).map((r) =>
          r.id === requestId ? { ...r, status: 'Notified', notifiedAt: now, updatedAt: now } : r
        ),
      }));

      if (isFirebaseAdmin && existingReq) {
        const rid = sanitizeDocId(requestId);
        const cleanPhone = normalizeBDPhone(existingReq.customerPhone);
        const updatePayload = {
          status: 'Notified',
          notifiedAt: now,
          updatedAt: serverTimestamp(),
        };
        if (isValidBDPhone(cleanPhone)) {
          void updateOrCreatePendingThenUpdate(
            doc(db, 'stockRequests', rid),
            {
              id: rid,
              productId: sanitizeDocId(existingReq.productId),
              productName: (existingReq.productName || 'Product').slice(0, 240),
              customerName: (existingReq.customerName || 'Customer').slice(0, 160),
              customerPhone: cleanPhone,
              status: 'Pending',
              date: (existingReq.date || now).slice(0, 64),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            updatePayload
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `stockRequests/${rid}`));
        } else {
          void updateDoc(doc(db, 'stockRequests', rid), updatePayload).catch((err) => {
            if (!isFirestoreNotFoundError(err)) {
              handleFirestoreError(err, OperationType.UPDATE, `stockRequests/${rid}`);
            }
          });
        }
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('stock-requests', { stockRequests: nextRequests });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ stockRequests: nextRequests });
      }

      notify('Marked stock request as notified');
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteStockRequest = useCallback(
    (requestId: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('stock-requests')) {
        notify('Permission required to remove stock requests.', 'error');
        return;
      }
      markLedgerDeleted('stockRequests', requestId);
      const nextRequests = stockRequestsRef.current.filter((r) => r.id !== requestId);
      stockRequestsRef.current = nextRequests;
      setState((prev) => ({
        ...prev,
        stockRequests: (prev.stockRequests ?? []).filter((r) => r.id !== requestId),
      }));
      if (isFirebaseAdmin) {
        const rid = sanitizeDocId(requestId);
        void deleteDoc(doc(db, 'stockRequests', rid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `stockRequests/${rid}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('stock-requests', { stockRequests: nextRequests });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ stockRequests: nextRequests });
      }
      notify('Stock request removed', 'info');
    },
    [isFirebaseAdmin, markLedgerDeleted, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  // --- Operating Expenses CRUD ---
  const addExpense = useCallback(
    (input: {
      date: string;
      category: ExpenseCategory;
      amount: number;
      paymentMethod: Exclude<PaymentType, 'Due'>;
      note?: string;
    }): { ok: true; expense: Expense } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('expenses')) {
        notify('Permission required to manage expenses.', 'error');
        return { ok: false, error: 'Expenses permission required.' };
      }
      const cleanDate = (input.date || toLocalDateKey(new Date().toISOString())).trim().slice(0, 64);
      const amount = Math.round(Number(input.amount) || 0);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: 'Enter a valid expense amount greater than ৳0.' };
      }
      const category = EXPENSE_CATEGORIES.includes(input.category)
        ? input.category
        : 'Other';
      const paymentMethod: Exclude<PaymentType, 'Due'> =
        input.paymentMethod === 'bKash' ||
        input.paymentMethod === 'Nagad' ||
        input.paymentMethod === 'Rocket' ||
        input.paymentMethod === 'Card'
          ? input.paymentMethod
          : 'Cash';
      const now = new Date().toISOString();
      const expId = sanitizeDocId(generateId('exp'));
      const actor: AuditActor = { ...currentActor, at: now };
      const newExpense: Expense = {
        id: expId,
        date: cleanDate,
        category,
        amount,
        paymentMethod,
        note: input.note?.trim() ? input.note.trim().slice(0, 500) : undefined,
        createdBy: actor,
        updatedBy: actor,
        createdAt: now,
        updatedAt: now,
      };
      markLedgerTouched('expenses', expId);
      const nextExpenses = [newExpense, ...expensesRef.current].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      expensesRef.current = nextExpenses;

      setState((prev) => ({
        ...prev,
        expenses: [newExpense, ...(prev.expenses ?? [])].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        ),
      }));

      if (isFirebaseAdmin) {
        void setDoc(
          doc(db, 'expenses', expId),
          buildFirestoreExpensePayload(newExpense, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `expenses/${expId}`));
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('expenses', { expenses: nextExpenses });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ expenses: nextExpenses.slice(0, 2000) });
      }

      notify(`Expense recorded: ${category} (${formatBDT(amount)})`);
      return { ok: true, expense: newExpense };
    },
    [isFirebaseAdmin, currentActor, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateExpense = useCallback(
    (
      id: string,
      updates: Partial<Pick<Expense, 'date' | 'category' | 'amount' | 'paymentMethod' | 'note'>>
    ): { ok: true } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('expenses')) {
        notify('Permission required to update expenses.', 'error');
        return { ok: false, error: 'Expenses permission required.' };
      }
      const existing = expensesRef.current.find((e) => e.id === id);
      if (!existing) {
        return { ok: false, error: 'Expense record was not found.' };
      }
      const amount =
        updates.amount !== undefined
          ? Math.round(Number(updates.amount) || 0)
          : existing.amount;
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: 'Expense amount must be greater than ৳0.' };
      }
      const now = new Date().toISOString();
      const actor: AuditActor = { ...currentActor, at: now };
      const nextNote =
        updates.note !== undefined
          ? updates.note.trim()
            ? updates.note.trim().slice(0, 500)
            : undefined
          : existing.note;

      const updated: Expense = {
        ...existing,
        date: (updates.date ?? existing.date).trim().slice(0, 64),
        category:
          updates.category && EXPENSE_CATEGORIES.includes(updates.category)
            ? updates.category
            : existing.category,
        amount,
        paymentMethod:
          updates.paymentMethod === 'Cash' ||
          updates.paymentMethod === 'bKash' ||
          updates.paymentMethod === 'Nagad' ||
          updates.paymentMethod === 'Rocket' ||
          updates.paymentMethod === 'Card'
            ? updates.paymentMethod
            : existing.paymentMethod,
        note: nextNote,
        updatedBy: actor,
        updatedAt: now,
      };
      markLedgerTouched('expenses', id);
      const nextExpenses = expensesRef.current
        .map((e) => (e.id === id ? updated : e))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      expensesRef.current = nextExpenses;

      setState((prev) => ({
        ...prev,
        expenses: (prev.expenses ?? [])
          .map((e) => (e.id === id ? updated : e))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
      }));

      if (isFirebaseAdmin) {
        const expId = sanitizeDocId(id);
        void upsertFirestoreDoc(
          doc(db, 'expenses', expId),
          buildFirestoreExpensePayload(updated, true),
          {
            date: updated.date,
            category: updated.category,
            amount: updated.amount,
            paymentMethod: updated.paymentMethod,
            note: updated.note ? updated.note : deleteField(),
            updatedBy: stripUndefinedDeep(actor),
            updatedAt: serverTimestamp(),
          }
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `expenses/${expId}`));
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('expenses', { expenses: nextExpenses });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ expenses: nextExpenses.slice(0, 2000) });
      }

      notify('Expense entry updated');
      return { ok: true };
    },
    [isFirebaseAdmin, currentActor, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('expenses')) {
        notify('Permission required to delete expenses.', 'error');
        return;
      }
      markLedgerDeleted('expenses', id);
      const nextExpenses = expensesRef.current.filter((e) => e.id !== id);
      expensesRef.current = nextExpenses;
      setState((prev) => ({
        ...prev,
        expenses: (prev.expenses ?? []).filter((e) => e.id !== id),
      }));
      if (isFirebaseAdmin) {
        const expId = sanitizeDocId(id);
        void deleteDoc(doc(db, 'expenses', expId)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `expenses/${expId}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('expenses', { expenses: nextExpenses });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ expenses: nextExpenses.slice(0, 2000) });
      }
      notify('Expense entry deleted', 'info');
    },
    [isFirebaseAdmin, markLedgerDeleted, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const addToCartWithQty = useCallback(
    (product: Product, qty: number) => {
      if (product.stock <= 0) {
        notify(`"${product.name}" is out of stock.`, 'error');
        return;
      }
      const safeQty = Math.max(1, Math.min(product.stock, Math.floor(qty)));
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + safeQty);
          notify(`Updated "${product.name}" qty in cart (${nextQty})`);
          return prev.map((item) =>
            item.productId === product.id ? { ...item, quantity: nextQty } : item
          );
        }
        notify(`Added ${safeQty}x "${product.name}" to cart`);
        return [
          ...prev,
          {
            productId: product.id,
            quantity: safeQty,
            unitPrice: getEffectiveProductPrice(product),
          },
        ];
      });
    },
    [notify]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      if (accountRoleRef.current === 'Viewer' || accountRoleRef.current === 'Editor') {
        notify(`${accountRoleRef.current} role cannot delete products.`, 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('products')) {
        notify('Permission required to delete products.', 'error');
        return;
      }
      markProductDeleted(id);
      const curHome = homePageRef.current ?? createDefaultHomePageConfig();
      const hadFeatured =
        (curHome.featuredProductIds ?? []).includes(id) ||
        Boolean(curHome.featuredProductBadges?.[id]);
      const nextBadges = { ...(curHome.featuredProductBadges ?? {}) };
      delete nextBadges[id];
      const nextHome: HomePageConfig = {
        ...curHome,
        featuredProductIds: (curHome.featuredProductIds ?? []).filter((fid) => fid !== id),
        featuredProductBadges: nextBadges,
      };
      if (hadFeatured) {
        markConfigTouched('homePage');
        homePageRef.current = nextHome;
      }
      const nextProductsList = productsRef.current.filter((p) => p.id !== id);
      productsRef.current = nextProductsList;

      setState((prev) => {
        const prevHome = prev.homePage;
        let updatedHome = prevHome;
        if (prevHome) {
          const pBadges = { ...(prevHome.featuredProductBadges ?? {}) };
          delete pBadges[id];
          updatedHome = {
            ...prevHome,
            featuredProductIds: (prevHome.featuredProductIds ?? []).filter((fid) => fid !== id),
            featuredProductBadges: pBadges,
          };
        }
        return {
          ...prev,
          products: prev.products.filter((p) => p.id !== id),
          homePage: updatedHome,
        };
      });
      setCart((prev) => prev.filter((item) => item.productId !== id));
      if (isFirebaseAdmin) {
        const pid = sanitizeDocId(id);
        void deleteDoc(doc(db, 'products', pid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `products/${pid}`)
        );
        if (hadFeatured) {
          void setDoc(doc(db, 'storeConfig', 'homePage'), {
            docType: 'homePage',
            payload: stripUndefinedDeep(nextHome),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
          );
        }
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(hadFeatured ? { homePage: nextHome } : {}),
        });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('products', { products: nextProductsList });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          products: nextProductsList,
          ...(hadFeatured ? { homePage: nextHome } : {}),
        });
      }
      notify('Product removed from inventory', 'info');
    },
    [
      isFirebaseAdmin,
      markProductDeleted,
      markConfigTouched,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  const addProductQuestion = useCallback(
    (
      productId: string,
      author: string,
      question: string
    ): { ok: boolean; error?: string } => {
      const cleanAuthor = author.trim().slice(0, 120);
      const cleanQuestion = question.trim().slice(0, 1000);
      if (cleanAuthor.length < 2) {
        return { ok: false, error: 'Please enter your name (at least 2 characters).' };
      }
      if (cleanQuestion.length < 10) {
        return { ok: false, error: 'Please write a detailed question (at least 10 characters).' };
      }
      if (/(https?:\/\/|www\.)/i.test(cleanQuestion)) {
        return { ok: false, error: 'Links and URLs are not allowed in questions.' };
      }

      const now = new Date().toISOString();
      const targetProd = state.products.find((p) => p.id === productId);
      const qid = sanitizeDocId(generateId('q'));
      const pid = sanitizeDocId(productId);

      const record: QuestionRecord = {
        id: qid,
        productId: pid,
        productName: (targetProd?.name || 'Product').slice(0, 240),
        author: cleanAuthor,
        question: cleanQuestion,
        status: 'pending',
        date: now,
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        questions: [record, ...(prev.questions ?? [])],
      }));

      void setDoc(doc(db, 'questions', qid), {
        id: qid,
        productId: pid,
        productName: record.productName,
        author: record.author,
        question: record.question,
        status: 'pending',
        date: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `questions/${qid}`));

      void fetch('/api/public/feedback-mirror', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        },
        body: JSON.stringify({ kind: 'question', item: record }),
      }).catch(() => undefined);

      notify('Thank you! Your question has been submitted for admin approval.');
      return { ok: true };
    },
    [state.products, notify]
  );

  const replyToQuestion = useCallback(
    (questionId: string, answer: string, options?: { approve?: boolean }) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('questions')) {
        notify('Permission required to reply to questions.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const cleanAnswer = answer.trim().slice(0, 2000);
      const existing = questionsRef.current.find((q) => q.id === questionId);
      markLedgerTouched('questions', questionId);
      const nextQuestions = questionsRef.current.map((q) => {
        if (q.id !== questionId) return q;
        return {
          ...q,
          answer: cleanAnswer || undefined,
          answeredAt: cleanAnswer ? now : undefined,
          status: options?.approve ? ('approved' as const) : q.status,
          updatedAt: now,
        };
      });
      questionsRef.current = nextQuestions;
      setState((prev) => ({
        ...prev,
        questions: (prev.questions ?? []).map((q) => {
          if (q.id !== questionId) return q;
          return {
            ...q,
            answer: cleanAnswer || undefined,
            answeredAt: cleanAnswer ? now : undefined,
            status: options?.approve ? 'approved' : q.status,
            updatedAt: now,
          };
        }),
      }));

      if (isFirebaseAdmin && existing) {
        const qid = sanitizeDocId(questionId);
        const payload: Record<string, unknown> = {
          answer: cleanAnswer ? cleanAnswer : deleteField(),
          answeredAt: cleanAnswer ? now : deleteField(),
          updatedAt: serverTimestamp(),
        };
        if (options?.approve) {
          payload.status = 'approved';
        }
        const cleanAuthor =
          existing.author.trim().length >= 2 ? existing.author.trim().slice(0, 120) : 'Customer';
        const cleanQ =
          existing.question.trim().length >= 10
            ? existing.question.trim().slice(0, 1000)
            : existing.question.trim().padEnd(10, '.');
        void updateOrCreatePendingThenUpdate(
          doc(db, 'questions', qid),
          {
            id: qid,
            productId: sanitizeDocId(existing.productId),
            productName: (existing.productName || 'Product').slice(0, 240),
            author: cleanAuthor,
            question: cleanQ,
            status: 'pending',
            date: (existing.date || now).slice(0, 64),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          payload
        ).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `questions/${qid}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('questions', { questions: nextQuestions });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ questions: nextQuestions.slice(0, 300) });
      }

      notify(
        options?.approve
          ? 'Reply saved and question approved'
          : cleanAnswer
          ? 'Reply saved'
          : 'Reply cleared'
      );
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const moderateQuestion = useCallback(
    (questionId: string, status: QuestionStatus) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('questions')) {
        notify('Permission required to moderate questions.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = questionsRef.current.find((q) => q.id === questionId);
      markLedgerTouched('questions', questionId);
      const nextQuestions = questionsRef.current.map((q) =>
        q.id === questionId ? { ...q, status, updatedAt: now } : q
      );
      questionsRef.current = nextQuestions;
      setState((prev) => ({
        ...prev,
        questions: (prev.questions ?? []).map((q) =>
          q.id === questionId ? { ...q, status, updatedAt: now } : q
        ),
      }));
      if (isFirebaseAdmin && existing) {
        const qid = sanitizeDocId(questionId);
        const cleanAuthor =
          existing.author.trim().length >= 2 ? existing.author.trim().slice(0, 120) : 'Customer';
        const cleanQ =
          existing.question.trim().length >= 10
            ? existing.question.trim().slice(0, 1000)
            : existing.question.trim().padEnd(10, '.');
        void updateOrCreatePendingThenUpdate(
          doc(db, 'questions', qid),
          {
            id: qid,
            productId: sanitizeDocId(existing.productId),
            productName: (existing.productName || 'Product').slice(0, 240),
            author: cleanAuthor,
            question: cleanQ,
            status: 'pending',
            date: (existing.date || now).slice(0, 64),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            status,
            updatedAt: serverTimestamp(),
          }
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `questions/${qid}`));
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('questions', { questions: nextQuestions });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ questions: nextQuestions.slice(0, 300) });
      }
      notify(
        status === 'approved'
          ? 'Question approved for public view'
          : status === 'hidden'
          ? 'Question hidden from storefront'
          : 'Question marked as pending'
      );
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteQuestion = useCallback(
    (questionId: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('questions')) {
        notify('Permission required to delete questions.', 'error');
        return;
      }
      markLedgerDeleted('questions', questionId);
      const nextQuestions = questionsRef.current.filter((q) => q.id !== questionId);
      questionsRef.current = nextQuestions;
      setState((prev) => ({
        ...prev,
        questions: (prev.questions ?? []).filter((q) => q.id !== questionId),
      }));
      if (isFirebaseAdmin) {
        const qid = sanitizeDocId(questionId);
        void deleteDoc(doc(db, 'questions', qid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `questions/${qid}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('questions', { questions: nextQuestions });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ questions: nextQuestions.slice(0, 300) });
      }
      notify('Question deleted', 'info');
    },
    [isFirebaseAdmin, markLedgerDeleted, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const addProductReview = useCallback(
    (productId: string, author: string, rating: number, comment: string) => {
      const now = new Date().toISOString();
      const targetProd = state.products.find((p) => p.id === productId);
      const rid = sanitizeDocId(generateId('rev'));
      const pid = sanitizeDocId(productId);
      const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
      const cleanAuthor = (author.trim() || 'Customer').slice(0, 120);
      const cleanComment = comment.trim().slice(0, 2000);
      if (!cleanComment) return;

      const record: ReviewRecord = {
        id: rid,
        productId: pid,
        productName: (targetProd?.name || 'Product').slice(0, 240),
        author: cleanAuthor,
        rating: safeRating,
        comment: cleanComment,
        status: 'pending',
        date: now,
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        reviews: [record, ...(prev.reviews ?? [])],
      }));

      void setDoc(doc(db, 'reviews', rid), {
        id: rid,
        productId: pid,
        productName: record.productName,
        author: record.author,
        rating: record.rating,
        comment: record.comment,
        status: 'pending',
        date: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `reviews/${rid}`));

      void fetch('/api/public/feedback-mirror', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        },
        body: JSON.stringify({ kind: 'review', item: record }),
      }).catch(() => undefined);

      notify('Thank you! Your review has been submitted for admin approval.');
    },
    [state.products, notify]
  );

  const moderateReview = useCallback(
    (reviewId: string, status: ReviewStatus) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('reviews')) {
        notify('Permission required to moderate reviews.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = reviewsRef.current.find((r) => r.id === reviewId);
      markLedgerTouched('reviews', reviewId);
      const nextReviews = reviewsRef.current.map((r) =>
        r.id === reviewId ? { ...r, status, updatedAt: now } : r
      );
      reviewsRef.current = nextReviews;
      setState((prev) => ({
        ...prev,
        reviews: (prev.reviews ?? []).map((r) =>
          r.id === reviewId ? { ...r, status, updatedAt: now } : r
        ),
      }));
      if (isFirebaseAdmin && existing) {
        const rid = sanitizeDocId(reviewId);
        void updateOrCreatePendingThenUpdate(
          doc(db, 'reviews', rid),
          {
            id: rid,
            productId: sanitizeDocId(existing.productId),
            productName: (existing.productName || 'Product').slice(0, 240),
            author: (existing.author.trim() || 'Customer').slice(0, 120),
            rating: Math.min(5, Math.max(1, Math.round(existing.rating || 5))),
            comment: (existing.comment.trim() || 'Good product').slice(0, 2000),
            status: 'pending',
            date: (existing.date || now).slice(0, 64),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            status,
            updatedAt: serverTimestamp(),
          }
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `reviews/${rid}`));
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('reviews', { reviews: nextReviews });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ reviews: nextReviews.slice(0, 300) });
      }
      notify(`Review marked as ${status}`);
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteReview = useCallback(
    (reviewId: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('reviews')) {
        notify('Permission required to delete reviews.', 'error');
        return;
      }
      markLedgerDeleted('reviews', reviewId);
      const nextReviews = reviewsRef.current.filter((r) => r.id !== reviewId);
      reviewsRef.current = nextReviews;
      setState((prev) => ({
        ...prev,
        reviews: (prev.reviews ?? []).filter((r) => r.id !== reviewId),
      }));
      if (isFirebaseAdmin) {
        const rid = sanitizeDocId(reviewId);
        void deleteDoc(doc(db, 'reviews', rid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `reviews/${rid}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('reviews', { reviews: nextReviews });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ reviews: nextReviews.slice(0, 300) });
      }
      notify('Review deleted', 'info');
    },
    [isFirebaseAdmin, markLedgerDeleted, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  // --- Brands CRUD ---
  const addBrand = useCallback(
    (input: { name: string; origin?: string; active?: boolean }): BrandItem => {
      const now = new Date().toISOString();
      const cleanName = input.name.trim().slice(0, 120);
      if (!cleanName) {
        notify('Brand name is required.', 'error');
        return {
          id: '',
          name: '',
          active: false,
          createdAt: now,
          updatedAt: now,
        };
      }
      const bid = sanitizeDocId(
        `brand_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`
      );
      const brand: BrandItem = {
        id: bid,
        name: cleanName,
        origin: input.origin?.trim().slice(0, 120) || undefined,
        active: input.active ?? true,
        createdAt: now,
        updatedAt: now,
      };
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('categories-brands')) {
        notify('Permission required to add brands.', 'error');
        return brand;
      }
      markConfigTouched('brands');
      const nextBrands = [brand, ...brandsRef.current];
      brandsRef.current = nextBrands;
      setState((prev) => ({
        ...prev,
        brands: [brand, ...(prev.brands ?? [])],
      }));
      if (isFirebaseAdmin) {
        void setDoc(
          doc(db, 'brands', bid),
          stripUndefinedDeep({
            id: bid,
            name: brand.name,
            origin: brand.origin,
            active: brand.active,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `brands/${bid}`));
        syncOwnerWorkspacePatch({ brands: nextBrands });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('categories-brands', { brands: nextBrands });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ brands: nextBrands });
      }
      notify(`Brand "${brand.name}" added`);
      return brand;
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateBrand = useCallback(
    (id: string, updates: Partial<Omit<BrandItem, 'id' | 'createdAt'>>) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('categories-brands')) {
        notify('Permission required to edit brands.', 'error');
        return;
      }
      const cleanName = updates.name !== undefined ? updates.name.trim().slice(0, 120) : undefined;
      if (updates.name !== undefined && !cleanName) {
        notify('Brand name cannot be empty.', 'error');
        return;
      }
      const normalizedUpdates: Partial<Omit<BrandItem, 'id' | 'createdAt'>> = {
        ...updates,
        ...(cleanName !== undefined ? { name: cleanName } : {}),
        ...(updates.origin !== undefined
          ? { origin: updates.origin.trim().slice(0, 120) || undefined }
          : {}),
      };
      const now = new Date().toISOString();
      const existing = brandsRef.current.find((b) => b.id === id);
      const merged = existing ? { ...existing, ...normalizedUpdates, updatedAt: now } : undefined;
      markConfigTouched('brands');
      const nextBrands = brandsRef.current.map((b) => (b.id === id && merged ? merged : b));
      brandsRef.current = nextBrands;
      setState((prev) => ({
        ...prev,
        brands: (prev.brands ?? []).map((b) => (b.id === id && merged ? merged : b)),
      }));
      if (isFirebaseAdmin && merged) {
        const bid = sanitizeDocId(id);
        const normBrand = { ...merged, id: bid };
        void upsertFirestoreDoc(
          doc(db, 'brands', bid),
          buildFirestoreBrandPayload(normBrand, true),
          buildFirestoreBrandPayload(normBrand, false)
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `brands/${bid}`));
        syncOwnerWorkspacePatch({ brands: nextBrands });
      } else if (staffUserRef.current && merged) {
        mirrorStaffWorkspacePatch('categories-brands', { brands: nextBrands });
      } else if (ownerSessionUnlockedRef.current && merged) {
        syncOwnerWorkspacePatch({ brands: nextBrands });
      }
      notify('Brand updated');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteBrand = useCallback(
    (id: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('categories-brands')) {
        notify('Permission required to delete brands.', 'error');
        return;
      }
      markConfigTouched('brands');
      const nextBrands = brandsRef.current.filter((b) => b.id !== id);
      brandsRef.current = nextBrands;
      setState((prev) => ({
        ...prev,
        brands: (prev.brands ?? []).filter((b) => b.id !== id),
      }));
      if (isFirebaseAdmin) {
        const bid = sanitizeDocId(id);
        void deleteDoc(doc(db, 'brands', bid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `brands/${bid}`)
        );
        syncOwnerWorkspacePatch({ brands: nextBrands });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('categories-brands', { brands: nextBrands });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ brands: nextBrands });
      }
      notify('Brand removed', 'info');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  // --- Combo Offers CRUD ---
  const addCombo = useCallback(
    (input: Omit<ComboOffer, 'id' | 'createdAt' | 'updatedAt'>): ComboOffer => {
      const now = new Date().toISOString();
      const cid = sanitizeDocId(generateId('combo'));
      const newCombo: ComboOffer = {
        ...input,
        id: cid,
        title: input.title.trim().slice(0, 240),
        laptopProductId: sanitizeDocId(input.laptopProductId),
        accessoryItems: (input.accessoryItems ?? []).slice(0, 10).map((it) => ({
          productId: sanitizeDocId(it.productId),
          quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
        })),
        comboPrice: Math.max(0, Math.round(Number(input.comboPrice) || 0)),
        badge: input.badge?.trim() ? input.badge.trim().slice(0, 80) : undefined,
        description: input.description?.trim()
          ? input.description.trim().slice(0, 500)
          : undefined,
        active: input.active !== false,
        createdAt: now,
        updatedAt: now,
      };
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('combos')) {
        notify('Permission required to create combo offers.', 'error');
        return newCombo;
      }
      markConfigTouched('combos');
      const nextCombos = [newCombo, ...combosRef.current];
      combosRef.current = nextCombos;
      setState((prev) => ({
        ...prev,
        combos: [newCombo, ...(prev.combos ?? [])],
      }));
      if (isFirebaseAdmin) {
        void setDoc(
          doc(db, 'combos', cid),
          buildFirestoreComboPayload(newCombo, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `combos/${cid}`));
        syncOwnerWorkspacePatch({ combos: nextCombos });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('combos', { combos: nextCombos });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ combos: nextCombos });
      }
      notify(`Combo offer "${newCombo.title}" created`);
      return newCombo;
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateCombo = useCallback(
    (id: string, updates: Partial<Omit<ComboOffer, 'id' | 'createdAt'>>) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('combos')) {
        notify('Permission required to edit combo offers.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = combosRef.current.find((c) => c.id === id);
      const merged: ComboOffer | undefined = existing
        ? {
            ...existing,
            ...updates,
            title: (updates.title ?? existing.title).trim().slice(0, 240),
            laptopProductId: sanitizeDocId(updates.laptopProductId ?? existing.laptopProductId),
            accessoryItems: (updates.accessoryItems ?? existing.accessoryItems)
              .slice(0, 10)
              .map((it) => ({
                productId: sanitizeDocId(it.productId),
                quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
              })),
            comboPrice: Math.max(
              0,
              Math.round(Number(updates.comboPrice ?? existing.comboPrice) || 0)
            ),
            badge:
              updates.badge !== undefined
                ? updates.badge.trim().slice(0, 80) || undefined
                : existing.badge,
            description:
              updates.description !== undefined
                ? updates.description.trim().slice(0, 500) || undefined
                : existing.description,
            updatedAt: now,
          }
        : undefined;
      markConfigTouched('combos');
      const nextCombos = combosRef.current.map((c) => (c.id === id && merged ? merged : c));
      combosRef.current = nextCombos;

      setState((prev) => ({
        ...prev,
        combos: (prev.combos ?? []).map((c) => (c.id === id && merged ? merged : c)),
      }));

      if (isFirebaseAdmin && merged) {
        const cid = sanitizeDocId(id);
        const normCombo = { ...merged, id: cid };
        void upsertFirestoreDoc(
          doc(db, 'combos', cid),
          buildFirestoreComboPayload(normCombo, true),
          buildFirestoreComboPayload(normCombo, false)
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `combos/${cid}`));
        syncOwnerWorkspacePatch({ combos: nextCombos });
      } else if (staffUserRef.current && merged) {
        mirrorStaffWorkspacePatch('combos', { combos: nextCombos });
      } else if (ownerSessionUnlockedRef.current && merged) {
        syncOwnerWorkspacePatch({ combos: nextCombos });
      }
      notify('Combo offer updated');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteCombo = useCallback(
    (id: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('combos')) {
        notify('Permission required to delete combo offers.', 'error');
        return;
      }
      markConfigTouched('combos');
      const nextCombos = combosRef.current.filter((c) => c.id !== id);
      combosRef.current = nextCombos;
      setState((prev) => ({
        ...prev,
        combos: (prev.combos ?? []).filter((c) => c.id !== id),
      }));
      if (isFirebaseAdmin) {
        const cid = sanitizeDocId(id);
        void deleteDoc(doc(db, 'combos', cid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `combos/${cid}`)
        );
        syncOwnerWorkspacePatch({ combos: nextCombos });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('combos', { combos: nextCombos });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ combos: nextCombos });
      }
      notify('Combo offer deleted', 'info');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  // --- Sales & POS ---
  const createSale = useCallback(
    (input: CreateSaleInput): { ok: true; sale: Sale } | { ok: false; error: string } => {
      if (
        accountRoleRef.current === 'Viewer' ||
        accountRoleRef.current === 'Editor' ||
        accountRoleRef.current === 'Sales Staff' ||
        (staffUserRef.current && !staffAllowedTabsRef.current.includes('pos'))
      ) {
        return { ok: false, error: 'Your role does not have Sales permission.' };
      }
      if (input.items.length === 0) {
        return { ok: false, error: 'Add at least one product to the bill.' };
      }

      const expandedInputItems: Array<{
        productId: string;
        quantity: number;
        unitSell: number;
        stockAlreadyDeducted: boolean;
      }> = [];

      for (const item of input.items) {
        if (item.comboItems && item.comboItems.length > 0) {
          const comboQty = Math.max(1, Math.floor(item.quantity));
          const targetTotal = Math.max(0, Math.round((item.customPrice ?? 0) * comboQty));
          const regPerCombo = item.comboItems.reduce(
            (s, c) => s + Math.max(0, c.regularUnitPrice) * Math.max(1, c.quantity),
            0
          );
          let allocated = 0;
          for (let idx = 0; idx < item.comboItems.length; idx += 1) {
            const ci = item.comboItems[idx];
            const qty = Math.max(1, Math.floor(ci.quantity)) * comboQty;
            const prod = productsRef.current.find((p) => p.id === ci.productId);
            if (!prod) continue;
            const isLast = idx === item.comboItems.length - 1;
            let unitSell =
              regPerCombo > 0
                ? Math.round((targetTotal * (ci.regularUnitPrice * ci.quantity)) / (regPerCombo * qty))
                : Math.round(targetTotal / qty);
            if (isLast) {
              const remainder = Math.max(0, targetTotal - allocated);
              unitSell = Math.round(remainder / qty);
            } else {
              allocated += unitSell * qty;
            }
            expandedInputItems.push({
              productId: ci.productId,
              quantity: qty,
              unitSell,
              stockAlreadyDeducted: Boolean(item.stockDeductedOnCart),
            });
          }
        } else {
          const prod = productsRef.current.find((p) => p.id === item.productId);
          if (!prod) {
            return { ok: false, error: 'One of the selected products no longer exists.' };
          }
          if (item.quantity <= 0) {
            return { ok: false, error: `Invalid quantity for ${prod.name}.` };
          }
          expandedInputItems.push({
            productId: prod.id,
            quantity: item.quantity,
            unitSell: item.customPrice ?? getEffectiveProductPrice(prod),
            stockAlreadyDeducted: Boolean(item.stockDeductedOnCart),
          });
        }
      }

      const unDeductedByProd = new Map<string, number>();
      for (const ex of expandedInputItems) {
        if (!ex.stockAlreadyDeducted) {
          unDeductedByProd.set(
            ex.productId,
            (unDeductedByProd.get(ex.productId) ?? 0) + ex.quantity
          );
        }
      }

      for (const [prodId, neededQty] of unDeductedByProd.entries()) {
        const prod = productsRef.current.find((p) => p.id === prodId);
        if (!prod) {
          return { ok: false, error: 'One of the selected products no longer exists.' };
        }
        if (neededQty > prod.stock) {
          return {
            ok: false,
            error: `Insufficient stock for ${prod.name} (Available: ${prod.stock}).`,
          };
        }
      }

      const saleItems: SaleItem[] = expandedInputItems.map((item) => {
        const prod = productsRef.current.find((p) => p.id === item.productId)!;
        return {
          productId: prod.id,
          productCode: prod.productCode,
          productName: prod.name,
          brand: prod.brand,
          warrantyPeriod: prod.warrantyPeriod,
          quantity: item.quantity,
          buyingPrice: prod.buyingPrice,
          sellingPrice: item.unitSell,
          lineTotal: item.unitSell * item.quantity,
        };
      });

      const subtotal = saleItems.reduce((sum, i) => sum + i.lineTotal, 0);
      const discount = Math.min(subtotal, Math.max(0, Math.round(input.discount || 0)));
      const deliveryCharge = Math.max(0, Math.round(input.deliveryCharge ?? 0));
      const total = Math.max(0, subtotal - discount + deliveryCharge);

      const grossProfit = saleItems.reduce(
        (sum, i) => sum + (i.sellingPrice - i.buyingPrice) * i.quantity,
        0
      );
      const profit = grossProfit - discount;

      let paidAmount = total;
      let dueAmount = 0;
      if (input.paymentType === 'Due') {
        const paidNow = Math.max(0, Math.round(input.paidNow ?? 0));
        paidAmount = Math.min(total, paidNow);
        dueAmount = total - paidAmount;
      }

      if (dueAmount > 0 && !input.customerName.trim() && !input.customerPhone.trim()) {
        return {
          ok: false,
          error: 'Customer name or phone is required for Due sales (বাকি বিক্রয়).',
        };
      }

      const now = new Date().toISOString();
      const trimmedName = input.customerName.trim() || 'Walk-in Customer';
      const trimmedPhone = input.customerPhone.trim();

      let resolvedCustomerId = input.customerId;
      let updatedCustomers = [...customersRef.current];
      let changedCustomer: Customer | undefined;

      const normalizedInputPhone = trimmedPhone.replace(/\D/g, '');
      if (!resolvedCustomerId && normalizedInputPhone.length >= 6) {
        const match = updatedCustomers.find(
          (c) => c.phone.replace(/\D/g, '') === normalizedInputPhone
        );
        if (match) resolvedCustomerId = match.id;
      }

      if (resolvedCustomerId) {
        updatedCustomers = updatedCustomers.map((c) => {
          if (c.id !== resolvedCustomerId) return c;
          changedCustomer = {
            ...c,
            name: input.customerName.trim() ? input.customerName.trim() : c.name,
            phone: trimmedPhone || c.phone,
            totalPurchases: c.totalPurchases + total,
            totalDue: c.totalDue + dueAmount,
            updatedAt: now,
          };
          return changedCustomer;
        });
      } else if (input.customerName.trim() || trimmedPhone || dueAmount > 0) {
        const newCust: Customer = {
          id: generateId('cust'),
          name: trimmedName,
          phone: trimmedPhone || 'N/A',
          totalPurchases: total,
          totalDue: dueAmount,
          createdAt: now,
          updatedAt: now,
        };
        resolvedCustomerId = newCust.id;
        changedCustomer = newCust;
        updatedCustomers = [newCust, ...updatedCustomers];
      }

      const actorSnap: AuditActor = staffUser
        ? {
            id: staffUser.id,
            name: staffUser.name,
            role: accountRole === 'Owner' ? 'owner' : 'staff',
            accountRole,
            phone: staffUser.phone,
            at: now,
          }
        : {
            ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
            name:
              firebaseUser?.displayName?.trim() ||
              firebaseUser?.email?.split('@')[0] ||
              'Owner',
            role: 'owner',
            accountRole: 'Owner',
            ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
            at: now,
          };

      const isStaffMode = Boolean(staffUserRef.current);
      const hideFin = isStaffMode && !canViewFinancialsRef.current;

      const newSale: Sale = {
        id: generateId('sale'),
        invoiceNumber: generateInvoiceNumber(salesRef.current.length),
        date: now,
        customerId: resolvedCustomerId,
        customerName: trimmedName,
        customerPhone: trimmedPhone || 'N/A',
        items: hideFin
          ? saleItems.map((it) => ({ ...it, buyingPrice: 0 }))
          : saleItems,
        subtotal,
        discount,
        deliveryCharge,
        total,
        paidAmount,
        dueAmount,
        profit: hideFin ? 0 : profit,
        paymentType: input.paymentType,
        transactionId: input.transactionId?.trim() || undefined,
        senderPhone: input.senderPhone?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        createdBy: actorSnap,
        updatedBy: actorSnap,
      };

      const affectedProductIds = new Set<string>(unDeductedByProd.keys());
      for (const prodId of affectedProductIds) {
        markProductTouched(prodId);
      }

      const nextProductsMap = new Map<string, Product>();
      const nextProducts = productsRef.current.map((p) => {
        const soldQty = unDeductedByProd.get(p.id);
        if (!soldQty) return p;
        const nextProd = { ...p, stock: Math.max(0, p.stock - soldQty), updatedAt: now };
        nextProductsMap.set(p.id, nextProd);
        return nextProd;
      });
      const nextSalesList = [newSale, ...salesRef.current];
      markLedgerTouched('sales', newSale.id);
      if (changedCustomer) markLedgerTouched('customers', changedCustomer.id);
      productsRef.current = nextProducts;
      salesRef.current = nextSalesList;
      customersRef.current = updatedCustomers;

      setState((prev) => ({
        ...prev,
        products: nextProducts,
        sales: [newSale, ...prev.sales],
        customers: updatedCustomers,
      }));

      if (isFirebaseAdmin) {
        const sid = sanitizeDocId(newSale.id);
        void setDoc(
          doc(db, 'sales', sid),
          buildFirestoreSalePayload({ ...newSale, id: sid }, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `sales/${sid}`));

        nextProductsMap.forEach((nextProd, prodId) => {
          const pid = sanitizeDocId(prodId);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(nextProd, true),
            buildFirestoreProductPayload(nextProd, false)
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `products/${pid}`));
        });

        if (changedCustomer) {
          const cid = sanitizeDocId(changedCustomer.id);
          void upsertFirestoreDoc(
            doc(db, 'customers', cid),
            buildFirestoreCustomerPayload({ ...changedCustomer, id: cid }, true),
            buildFirestoreCustomerPayload({ ...changedCustomer, id: cid }, false)
          ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `customers/${cid}`));
        }
        syncOwnerWorkspacePatch({
          products: nextProducts,
          sales: nextSalesList.slice(0, 2000),
          customers: updatedCustomers,
        });
      } else if (isStaffMode) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          headers.Authorization = `Bearer ${staffTokenRef.current}`;
        }
        void fetch('/api/staff/sales', {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            customerId: resolvedCustomerId,
            customerName: trimmedName,
            customerPhone: trimmedPhone || 'N/A',
            items: expandedInputItems.map((ex) => ({
              productId: ex.productId,
              quantity: ex.quantity,
              unitPrice: ex.unitSell,
            })),
            discount,
            deliveryCharge,
            paidAmount,
            paymentType: input.paymentType,
            transactionId: input.transactionId?.trim() || undefined,
            senderPhone: input.senderPhone?.trim() || undefined,
            notes: input.notes?.trim() || undefined,
          }),
        })
          .then(async (res) => {
            if (res.status === 401) {
              staffSignOut();
              notify('Session ended. Please log in again.', 'error');
              return;
            }
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              sale?: Sale;
              products?: Product[];
              customers?: Customer[];
              error?: string;
            };
            if (res.status === 403) {
              if (/deactivated|revoked|expired/i.test(json.error || '')) {
                staffSignOut();
              }
              notify(json.error || 'Your role is not allowed to create POS invoices.', 'error');
              return;
            }
            if (!res.ok || !json.ok) {
              notify(json.error || 'Failed to finalize invoice on server.', 'error');
              return;
            }
            applySanitizedStaffWorkspace({
              products: json.products,
              customers: json.customers,
            });
            if (json.sale) {
              const showFin = canViewFinancialsRef.current;
              setState((prev) => ({
                ...prev,
                sales: [
                  showFin
                    ? json.sale!
                    : {
                        ...json.sale!,
                        profit: 0,
                        items: json.sale!.items.map((it) => ({ ...it, buyingPrice: 0 })),
                      },
                  ...prev.sales.filter((s) => s.id !== newSale.id && s.id !== json.sale!.id),
                ],
              }));
            }
          })
          .catch(() => {
            // Keep optimistic local invoice if offline
          });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          products: nextProducts,
          sales: nextSalesList.slice(0, 2000),
          customers: updatedCustomers,
        });
      }

      setCart([]);
      notify(`Invoice ${newSale.invoiceNumber} completed!`);
      return { ok: true, sale: newSale };
    },
    [
      isFirebaseAdmin,
      staffUser,
      accountRole,
      firebaseUser,
      markProductTouched,
      staffSignOut,
      applySanitizedStaffWorkspace,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  // --- Suppliers & Stock-In Purchases ---
  const persistSupplierDoc = useCallback(
    (supplier: Supplier, isCreate: boolean) => {
      if (!isFirebaseAdmin) return;
      const sid = sanitizeDocId(supplier.id);
      const normSup = { ...supplier, id: sid };
      void upsertFirestoreDoc(
        doc(db, 'suppliers', sid),
        buildFirestoreSupplierPayload(normSup, true),
        buildFirestoreSupplierPayload(normSup, false)
      ).catch((err) =>
        handleFirestoreError(
          err,
          isCreate ? OperationType.CREATE : OperationType.UPDATE,
          `suppliers/${sid}`
        )
      );
    },
    [isFirebaseAdmin]
  );

  const findSupplierMatch = useCallback(
    (supplierId?: string, supplierName?: string, supplierPhone?: string): Supplier | undefined => {
      const list = state.suppliers ?? [];
      if (supplierId) {
        const byId = list.find((s) => s.id === supplierId);
        if (byId) return byId;
      }
      const normPhone = (supplierPhone || '').replace(/\D/g, '');
      if (normPhone.length >= 6) {
        const byPhone = list.find((s) => s.phone.replace(/\D/g, '') === normPhone);
        if (byPhone) return byPhone;
      }
      const normName = (supplierName || '').trim().toLowerCase();
      if (normName) {
        return list.find((s) => s.name.trim().toLowerCase() === normName);
      }
      return undefined;
    },
    [state.suppliers]
  );

  const addSupplier = useCallback(
    (input: { name: string; phone: string; address?: string; notes?: string }): Supplier => {
      const now = new Date().toISOString();
      const existing = findSupplierMatch(undefined, input.name, input.phone);
      if (existing) {
        const updated: Supplier = {
          ...existing,
          name: input.name.trim() || existing.name,
          phone: input.phone.trim() || existing.phone,
          address: input.address?.trim() || existing.address,
          notes: input.notes?.trim() || existing.notes,
          updatedAt: now,
        };
        markLedgerTouched('suppliers', existing.id);
        const nextSuppliers = suppliersRef.current.map((s) =>
          s.id === existing.id ? updated : s
        );
        suppliersRef.current = nextSuppliers;
        setState((prev) => ({
          ...prev,
          suppliers: (prev.suppliers ?? []).map((s) => (s.id === existing.id ? updated : s)),
        }));
        persistSupplierDoc(updated, false);
        if (staffUserRef.current && staffAllowedTabsRef.current.includes('purchases')) {
          mirrorStaffWorkspacePatch('purchases', { suppliers: nextSuppliers });
        } else if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current)) {
          syncOwnerWorkspacePatch({ suppliers: nextSuppliers });
        }
        notify(`Supplier "${updated.name}" updated`);
        return updated;
      }

      const newSupplier: Supplier = {
        id: generateId('sup'),
        name: input.name.trim(),
        phone: input.phone.trim() || 'N/A',
        address: input.address?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        totalPurchased: 0,
        totalPaid: 0,
        totalDue: 0,
        createdAt: now,
        updatedAt: now,
      };
      markLedgerTouched('suppliers', newSupplier.id);
      const nextSuppliers = [newSupplier, ...suppliersRef.current];
      suppliersRef.current = nextSuppliers;
      setState((prev) => ({
        ...prev,
        suppliers: [newSupplier, ...(prev.suppliers ?? [])],
      }));
      persistSupplierDoc(newSupplier, true);
      if (staffUserRef.current && staffAllowedTabsRef.current.includes('purchases')) {
        mirrorStaffWorkspacePatch('purchases', { suppliers: nextSuppliers });
      } else if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current)) {
        syncOwnerWorkspacePatch({ suppliers: nextSuppliers });
      }
      notify(`Supplier "${newSupplier.name}" added`);
      return newSupplier;
    },
    [isFirebaseAdmin, findSupplierMatch, markLedgerTouched, persistSupplierDoc, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateSupplier = useCallback(
    (id: string, updates: Partial<Pick<Supplier, 'name' | 'phone' | 'address' | 'notes'>>) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('purchases')) {
        notify('Permission required to edit suppliers.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = suppliersRef.current.find((s) => s.id === id);
      if (!existing) return;
      const merged: Supplier = {
        ...existing,
        ...updates,
        name: (updates.name ?? existing.name).trim() || existing.name,
        phone: (updates.phone ?? existing.phone).trim() || 'N/A',
        address: updates.address !== undefined ? updates.address.trim() || undefined : existing.address,
        notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
        updatedAt: now,
      };
      markLedgerTouched('suppliers', id);
      const nextSuppliers = suppliersRef.current.map((s) => (s.id === id ? merged : s));
      suppliersRef.current = nextSuppliers;
      setState((prev) => ({
        ...prev,
        suppliers: (prev.suppliers ?? []).map((s) => (s.id === id ? merged : s)),
      }));
      persistSupplierDoc(merged, false);
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('purchases', { suppliers: nextSuppliers });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ suppliers: nextSuppliers });
      }
      notify(`Supplier "${merged.name}" updated`);
    },
    [isFirebaseAdmin, markLedgerTouched, persistSupplierDoc, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteSupplier = useCallback(
    (id: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('purchases')) {
        notify('Permission required to delete suppliers.', 'error');
        return;
      }
      const existing = suppliersRef.current.find((s) => s.id === id);
      markLedgerDeleted('suppliers', id);
      const nextSuppliers = suppliersRef.current.filter((s) => s.id !== id);
      suppliersRef.current = nextSuppliers;
      setState((prev) => ({
        ...prev,
        suppliers: (prev.suppliers ?? []).filter((s) => s.id !== id),
      }));
      if (isFirebaseAdmin) {
        const sid = sanitizeDocId(id);
        void deleteDoc(doc(db, 'suppliers', sid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `suppliers/${sid}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('purchases', { suppliers: nextSuppliers });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ suppliers: nextSuppliers });
      }
      notify(`Supplier "${existing?.name || id}" removed`, 'info');
    },
    [isFirebaseAdmin, markLedgerDeleted, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const recordSupplierPayment = useCallback(
    (input: {
      supplierId: string;
      amount: number;
      paymentMethod: Exclude<PaymentType, 'Due'>;
      date?: string;
      note?: string;
      purchaseId?: string;
    }): { ok: true; payment: SupplierPayment } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('purchases')) {
        return { ok: false, error: 'Permission required for Purchases & Suppliers.' };
      }
      const supplier = suppliersRef.current.find((s) => s.id === input.supplierId);
      if (!supplier) {
        return { ok: false, error: 'Supplier not found.' };
      }
      const roundedAmount = Math.round(Number(input.amount) || 0);
      if (roundedAmount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than 0.' };
      }
      if (roundedAmount > supplier.totalDue) {
        return {
          ok: false,
          error: `Amount exceeds current supplier due balance (৳${supplier.totalDue.toLocaleString('en-IN')}).`,
        };
      }

      const now = new Date().toISOString();
      const payDate = input.date ? new Date(input.date).toISOString() : now;
      const payment: SupplierPayment = {
        id: generateId('spay'),
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseId: input.purchaseId,
        amount: roundedAmount,
        paymentMethod: input.paymentMethod,
        date: payDate,
        note: input.note?.trim() || undefined,
      };
      const updatedSupplier: Supplier = {
        ...supplier,
        totalPaid: Math.max(0, supplier.totalPaid + roundedAmount),
        totalDue: Math.max(0, supplier.totalDue - roundedAmount),
        updatedAt: now,
      };
      markLedgerTouched('suppliers', supplier.id);
      markLedgerTouched('supplierPayments', payment.id);
      const nextSuppliers = suppliersRef.current.map((s) =>
        s.id === supplier.id ? updatedSupplier : s
      );
      const nextSupplierPayments = [payment, ...supplierPaymentsRef.current];
      suppliersRef.current = nextSuppliers;
      supplierPaymentsRef.current = nextSupplierPayments;

      setState((prev) => ({
        ...prev,
        suppliers: (prev.suppliers ?? []).map((s) => (s.id === supplier.id ? updatedSupplier : s)),
        supplierPayments: [payment, ...(prev.supplierPayments ?? [])],
      }));

      if (isFirebaseAdmin) {
        const payId = sanitizeDocId(payment.id);
        void setDoc(
          doc(db, 'supplierPayments', payId),
          stripUndefinedDeep({
            id: payId,
            supplierId: sanitizeDocId(supplier.id),
            supplierName: supplier.name.slice(0, 160),
            purchaseId: payment.purchaseId ? sanitizeDocId(payment.purchaseId) : undefined,
            amount: payment.amount,
            paymentMethod: payment.paymentMethod,
            date: payment.date,
            note: payment.note?.slice(0, 500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `supplierPayments/${payId}`)
        );
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('purchases', {
          suppliers: nextSuppliers,
          supplierPayments: nextSupplierPayments,
        });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          suppliers: nextSuppliers,
          supplierPayments: nextSupplierPayments.slice(0, 2000),
        });
      }

      persistSupplierDoc(updatedSupplier, false);
      notify(`Paid ৳${roundedAmount.toLocaleString('en-IN')} to ${supplier.name}`);
      return { ok: true, payment };
    },
    [
      isFirebaseAdmin,
      markLedgerTouched,
      persistSupplierDoc,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  const addMultiPurchase = useCallback(
    (
      input: AddMultiPurchaseInput
    ): { ok: true; purchase: Purchase } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('purchases')) {
        return { ok: false, error: 'Permission required for Purchases & Suppliers.' };
      }
      if (!input.supplierName.trim() && !input.supplierId) {
        return { ok: false, error: 'Please select or enter a supplier.' };
      }
      if (!Array.isArray(input.items) || input.items.length === 0) {
        return { ok: false, error: 'Add at least one product to stock in.' };
      }

      const lineItems: PurchaseLineItem[] = [];

      for (const rawItem of input.items) {
        const prod = productsRef.current.find((p) => p.id === rawItem.productId);
        if (!prod) {
          return { ok: false, error: 'One of the selected products was not found.' };
        }
        const qty = Math.floor(Number(rawItem.quantity) || 0);
        const unitCost = Math.max(0, Math.round(Number(rawItem.unitCost) || 0));
        if (qty <= 0) {
          return { ok: false, error: `Quantity for "${prod.name}" must be at least 1.` };
        }

        lineItems.push({
          productId: prod.id,
          productName: prod.name,
          quantity: qty,
          unitCost,
          lineTotal: Math.round(qty * unitCost),
        });
      }

      const now = new Date().toISOString();
      const purchaseDate = input.date ? new Date(input.date).toISOString() : now;
      const totalCost = lineItems.reduce((s, it) => s + it.lineTotal, 0);
      const totalQty = lineItems.reduce((s, it) => s + it.quantity, 0);
      const rawPaid =
        input.paymentMethod === 'Due'
          ? 0
          : Math.min(totalCost, Math.max(0, Math.round(Number(input.paidAmount) || 0)));
      const dueAmount = Math.max(0, totalCost - rawPaid);

      const matchedSupplier = findSupplierMatch(
        input.supplierId,
        input.supplierName,
        input.supplierPhone
      );
      const isNewSupplier = !matchedSupplier;
      const resolvedSupplier: Supplier = matchedSupplier
        ? {
            ...matchedSupplier,
            phone: input.supplierPhone?.trim() || matchedSupplier.phone,
            totalPurchased: matchedSupplier.totalPurchased + totalCost,
            totalPaid: matchedSupplier.totalPaid + rawPaid,
            totalDue: matchedSupplier.totalDue + dueAmount,
            updatedAt: now,
          }
        : {
            id: generateId('sup'),
            name: input.supplierName.trim(),
            phone: input.supplierPhone?.trim() || 'N/A',
            totalPurchased: totalCost,
            totalPaid: rawPaid,
            totalDue: dueAmount,
            createdAt: now,
            updatedAt: now,
          };

      const firstItem = lineItems[0];
      const summaryProductName =
        lineItems.length === 1
          ? firstItem.productName.slice(0, 240)
          : `${firstItem.productName} (+${lineItems.length - 1} more)`.slice(0, 240);

      const newPurchase: Purchase = {
        id: generateId('pur'),
        supplierId: resolvedSupplier.id,
        productId: firstItem.productId,
        productName: summaryProductName,
        supplierName: resolvedSupplier.name,
        supplierPhone:
          resolvedSupplier.phone !== 'N/A' ? resolvedSupplier.phone : undefined,
        quantity: totalQty,
        unitCost: firstItem.unitCost,
        items: lineItems,
        totalCost,
        paidAmount: rawPaid,
        dueAmount,
        paymentMethod: input.paymentMethod,
        date: purchaseDate,
        notes: input.notes?.trim() || undefined,
      };

      const qtyAndCostByProd = new Map<string, { addQty: number; lastCost: number }>();
      for (const it of lineItems) {
        const cur = qtyAndCostByProd.get(it.productId);
        qtyAndCostByProd.set(it.productId, {
          addQty: (cur?.addQty ?? 0) + it.quantity,
          lastCost: it.unitCost,
        });
      }

      const updatedProductsMap = new Map<string, Product>();
      const prevProductsSnap = productsRef.current;
      const nextProductsAll = prevProductsSnap.map((p) => {
        const delta = qtyAndCostByProd.get(p.id);
        if (!delta) return p;
        const updatedProd: Product = {
          ...p,
          stock: p.stock + delta.addQty,
          buyingPrice: input.updateBuyingPrice ? delta.lastCost : p.buyingPrice,
          updatedAt: now,
        };
        updatedProductsMap.set(p.id, updatedProd);
        markProductTouched(p.id);
        return updatedProd;
      });
      productsRef.current = nextProductsAll;

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => updatedProductsMap.get(p.id) ?? p),
        purchases: [newPurchase, ...prev.purchases],
        suppliers: isNewSupplier
          ? [resolvedSupplier, ...(prev.suppliers ?? [])]
          : (prev.suppliers ?? []).map((s) =>
              s.id === resolvedSupplier.id ? resolvedSupplier : s
            ),
      }));

      if (isFirebaseAdmin) {
        const purId = sanitizeDocId(newPurchase.id);
        void setDoc(
          doc(db, 'purchases', purId),
          buildFirestorePurchasePayload({ ...newPurchase, id: purId }, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `purchases/${purId}`));

        updatedProductsMap.forEach((updatedProd, prodId) => {
          const pid = sanitizeDocId(prodId);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(updatedProd, true),
            buildFirestoreProductPayload(updatedProd, false)
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `products/${pid}`));
        });
      }

      persistSupplierDoc(resolvedSupplier, isNewSupplier);

      const nextPurchasesAll = [newPurchase, ...purchasesRef.current];
      const nextSuppliersAll = isNewSupplier
        ? [resolvedSupplier, ...suppliersRef.current]
        : suppliersRef.current.map((s) =>
            s.id === resolvedSupplier.id ? resolvedSupplier : s
          );
      markLedgerTouched('purchases', newPurchase.id);
      markLedgerTouched('suppliers', resolvedSupplier.id);
      purchasesRef.current = nextPurchasesAll;
      suppliersRef.current = nextSuppliersAll;
      if (staffUserRef.current && staffAllowedTabsRef.current.includes('purchases')) {
        mirrorStaffWorkspacePatch('purchases', {
          purchases: nextPurchasesAll,
          suppliers: nextSuppliersAll,
          products: nextProductsAll,
        });
      } else if ((isFirebaseAdmin || ownerSessionUnlockedRef.current) && !staffUserRef.current) {
        syncOwnerWorkspacePatch({
          purchases: nextPurchasesAll.slice(0, 2000),
          suppliers: nextSuppliersAll,
          products: nextProductsAll,
        });
      }

      for (const it of lineItems) {
        const prevProd = prevProductsSnap.find((p) => p.id === it.productId);
        const updatedProd = updatedProductsMap.get(it.productId);
        if (prevProd && prevProd.stock <= 0 && updatedProd && updatedProd.stock > 0) {
          const pendingReqs = (state.stockRequests ?? []).filter(
            (r) => r.productId === prevProd.id && r.status === 'Pending'
          );
          if (pendingReqs.length > 0) {
            setRestockedNotification({
              productId: prevProd.id,
              productName: prevProd.name,
              newStock: updatedProd.stock,
              sellingPrice: getEffectiveProductPrice(updatedProd),
              requestIds: pendingReqs.map((r) => r.id),
            });
            notify(
              `Stocked in +${totalQty} pcs! ${pendingReqs.length} customer request${pendingReqs.length > 1 ? 's' : ''} ready to notify.`,
              'info'
            );
            return { ok: true, purchase: newPurchase };
          }
        }
      }

      notify(
        `Added +${totalQty} pcs stock from ${resolvedSupplier.name} (৳${totalCost.toLocaleString('en-IN')})`
      );
      return { ok: true, purchase: newPurchase };
    },
    [
      state.purchases,
      state.suppliers,
      state.stockRequests,
      findSupplierMatch,
      isFirebaseAdmin,
      markProductTouched,
      persistSupplierDoc,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  const addPurchase = useCallback(
    (input: AddPurchaseInput): { ok: true } | { ok: false; error: string } => {
      const totalCost = Math.round(input.quantity * input.unitCost);
      const res = addMultiPurchase({
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        supplierPhone: input.supplierPhone,
        items: [
          {
            productId: input.productId,
            quantity: input.quantity,
            unitCost: input.unitCost,
          },
        ],
        updateBuyingPrice: input.updateBuyingPrice,
        paidAmount: input.paidAmount ?? totalCost,
        paymentMethod: input.paymentMethod ?? 'Cash',
        date: input.date,
        notes: input.notes,
      });
      return res.ok ? { ok: true } : res;
    },
    [addMultiPurchase]
  );

  const addNewProductToStock = useCallback(
    (
      input: AddNewProductToStockInput
    ): { ok: true; product: Product; purchase: Purchase } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('purchases')) {
        return { ok: false, error: 'Permission required for Purchases & Suppliers.' };
      }
      const {
        product: prodInput,
        supplierId,
        supplierName,
        supplierPhone,
        paidAmount,
        paymentMethod,
        date,
        notes,
        featureOnHome,
      } = input;
      if (!prodInput.name.trim()) {
        return { ok: false, error: 'Product name is required.' };
      }
      if (!prodInput.brand.trim()) {
        return { ok: false, error: 'Brand is required.' };
      }
      const qty = Math.floor(Number(prodInput.stock) || 0);
      if (qty <= 0) {
        return { ok: false, error: 'Initial stock quantity must be at least 1.' };
      }
      const unitCost = Math.max(0, Math.round(Number(prodInput.buyingPrice) || 0));
      const sellingPrice = Math.max(0, Math.round(Number(prodInput.sellingPrice) || 0));
      if (!supplierName.trim() && !supplierId) {
        return { ok: false, error: 'Supplier name is required.' };
      }

      const now = new Date().toISOString();
      const purchaseDate = date ? new Date(date).toISOString() : now;
      const totalCost = Math.round(qty * unitCost);
      const method = paymentMethod ?? 'Cash';
      const resolvedPaid =
        method === 'Due'
          ? 0
          : paidAmount !== undefined
          ? Math.min(totalCost, Math.max(0, Math.round(paidAmount)))
          : totalCost;
      const resolvedDue = Math.max(0, totalCost - resolvedPaid);

      const matchedSupplier = findSupplierMatch(supplierId, supplierName, supplierPhone);
      const isNewSupplier = !matchedSupplier;
      const resolvedSupplier: Supplier = matchedSupplier
        ? {
            ...matchedSupplier,
            phone: supplierPhone?.trim() || matchedSupplier.phone,
            totalPurchased: matchedSupplier.totalPurchased + totalCost,
            totalPaid: matchedSupplier.totalPaid + resolvedPaid,
            totalDue: matchedSupplier.totalDue + resolvedDue,
            updatedAt: now,
          }
        : {
            id: generateId('sup'),
            name: supplierName.trim(),
            phone: supplierPhone?.trim() || 'N/A',
            totalPurchased: totalCost,
            totalPaid: resolvedPaid,
            totalDue: resolvedDue,
            createdAt: now,
            updatedAt: now,
          };

      const productCode = prodInput.productCode?.trim() || getNextProductCode(productsRef.current);
      const newProduct: Product = {
        ...prodInput,
        name: prodInput.name.trim(),
        brand: prodInput.brand.trim(),
        productCode,
        buyingPrice: unitCost,
        sellingPrice,
        stock: qty,
        id: generateId('prod'),
        createdAt: now,
        updatedAt: now,
      };
      productsRef.current = [newProduct, ...productsRef.current];

      const newPurchase: Purchase = {
        id: generateId('pur'),
        supplierId: resolvedSupplier.id,
        productId: newProduct.id,
        productName: newProduct.name,
        supplierName: resolvedSupplier.name,
        supplierPhone: resolvedSupplier.phone !== 'N/A' ? resolvedSupplier.phone : undefined,
        quantity: qty,
        unitCost,
        items: [
          {
            productId: newProduct.id,
            productName: newProduct.name,
            quantity: qty,
            unitCost,
            lineTotal: totalCost,
          },
        ],
        totalCost,
        paidAmount: resolvedPaid,
        dueAmount: resolvedDue,
        paymentMethod: method,
        date: purchaseDate,
        notes: notes?.trim() || 'Initial Stock Entry',
      };

      markProductTouched(newProduct.id);

      const shouldFeature = featureOnHome !== false;
      const baseHome = homePageRef.current ?? createDefaultHomePageConfig();
      const existingFeatured = baseHome.featuredProductIds ?? [];
      const subSync = syncSubCategoryIntoFeatured(
        baseHome.featuredCategories,
        newProduct.subCategory
      );
      const homeChanged = shouldFeature || subSync.changed;
      if (homeChanged) {
        markConfigTouched('homePage');
      }
      const nextHome: HomePageConfig = {
        ...baseHome,
        featuredCategories: subSync.list,
        featuredProductIds: shouldFeature
          ? [newProduct.id, ...existingFeatured.filter((fid) => fid !== newProduct.id)]
          : existingFeatured,
      };
      if (homeChanged) {
        homePageRef.current = nextHome;
      }

      setState((prev) => {
        const curHome = prev.homePage ?? createDefaultHomePageConfig();
        const curIds = curHome.featuredProductIds ?? [];
        const prevSubSync = syncSubCategoryIntoFeatured(
          curHome.featuredCategories,
          newProduct.subCategory
        );
        return {
          ...prev,
          products: [newProduct, ...prev.products],
          purchases: [newPurchase, ...prev.purchases],
          suppliers: isNewSupplier
            ? [resolvedSupplier, ...(prev.suppliers ?? [])]
            : (prev.suppliers ?? []).map((s) =>
                s.id === resolvedSupplier.id ? resolvedSupplier : s
              ),
          homePage:
            shouldFeature || prevSubSync.changed
              ? {
                  ...curHome,
                  featuredCategories: prevSubSync.list,
                  featuredProductIds: shouldFeature
                    ? [newProduct.id, ...curIds.filter((fid) => fid !== newProduct.id)]
                    : curIds,
                }
              : prev.homePage,
        };
      });

      if (isFirebaseAdmin) {
        const pid = sanitizeDocId(newProduct.id);
        void setDoc(doc(db, 'products', pid), buildFirestoreProductPayload(newProduct, true)).catch(
          (err) => handleFirestoreError(err, OperationType.CREATE, `products/${pid}`)
        );

        const purId = sanitizeDocId(newPurchase.id);
        void setDoc(
          doc(db, 'purchases', purId),
          buildFirestorePurchasePayload({ ...newPurchase, id: purId }, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `purchases/${purId}`));

        if (homeChanged) {
          void setDoc(doc(db, 'storeConfig', 'homePage'), {
            docType: 'homePage',
            payload: stripUndefinedDeep(nextHome),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
          );
        }
      }

      persistSupplierDoc(resolvedSupplier, isNewSupplier);

      const nextSuppliersAll = isNewSupplier
        ? [resolvedSupplier, ...suppliersRef.current]
        : suppliersRef.current.map((s) =>
            s.id === resolvedSupplier.id ? resolvedSupplier : s
          );
      const nextPurchasesAll = [newPurchase, ...purchasesRef.current];
      markLedgerTouched('purchases', newPurchase.id);
      markLedgerTouched('suppliers', resolvedSupplier.id);
      suppliersRef.current = nextSuppliersAll;
      purchasesRef.current = nextPurchasesAll;
      if (staffUserRef.current && staffAllowedTabsRef.current.includes('purchases')) {
        mirrorStaffWorkspacePatch('purchases', {
          products: productsRef.current,
          purchases: nextPurchasesAll,
          suppliers: nextSuppliersAll,
          ...(homeChanged ? { homePage: nextHome } : {}),
        });
      } else if ((isFirebaseAdmin || ownerSessionUnlockedRef.current) && !staffUserRef.current) {
        syncOwnerWorkspacePatch({
          products: productsRef.current,
          purchases: nextPurchasesAll.slice(0, 2000),
          suppliers: nextSuppliersAll,
          ...(homeChanged ? { homePage: nextHome } : {}),
        });
      }

      notify(`Added "${newProduct.name}" (${newProduct.productCode}, +${qty} pcs) to Stock & Storefront!`);
      return { ok: true, product: newProduct, purchase: newPurchase };
    },
    [
      isFirebaseAdmin,
      state.purchases,
      state.suppliers,
      markProductTouched,
      markConfigTouched,
      findSupplierMatch,
      persistSupplierDoc,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  // --- Customers & Due ---
  const addCustomer = useCallback(
    (input: { name: string; phone: string; address?: string }): Customer => {
      const now = new Date().toISOString();
      const normalized = input.phone.replace(/\D/g, '');
      const existing =
        normalized.length >= 6
          ? customersRef.current.find((c) => c.phone.replace(/\D/g, '') === normalized)
          : undefined;
      if (existing) {
        const updated: Customer = {
          ...existing,
          name: input.name.trim() || existing.name,
          phone: input.phone.trim() || existing.phone,
          address: input.address?.trim() || existing.address,
          updatedAt: now,
        };
        markLedgerTouched('customers', existing.id);
        const nextCustomers = customersRef.current.map((c) => (c.id === existing.id ? updated : c));
        customersRef.current = nextCustomers;
        setState((prev) => ({
          ...prev,
          customers: prev.customers.map((c) => (c.id === existing.id ? updated : c)),
        }));
        if (isFirebaseAdmin) {
          const cid = sanitizeDocId(updated.id);
          const normCust = { ...updated, id: cid };
          void upsertFirestoreDoc(
            doc(db, 'customers', cid),
            buildFirestoreCustomerPayload(normCust, true),
            buildFirestoreCustomerPayload(normCust, false)
          ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `customers/${cid}`));
        }
        if (staffUserRef.current && staffAllowedTabsRef.current.includes('customers')) {
          mirrorStaffWorkspacePatch('customers', { customers: nextCustomers });
        } else if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current)) {
          syncOwnerWorkspacePatch({ customers: nextCustomers });
        }
        notify(`Customer "${updated.name}" updated by phone number`);
        return updated;
      }

      const customer: Customer = {
        id: generateId('cust'),
        name: input.name.trim(),
        phone: input.phone.trim(),
        address: input.address?.trim() || undefined,
        totalPurchases: 0,
        totalDue: 0,
        createdAt: now,
        updatedAt: now,
      };
      markLedgerTouched('customers', customer.id);
      const nextCustomers = [customer, ...customersRef.current];
      customersRef.current = nextCustomers;
      setState((prev) => ({
        ...prev,
        customers: [customer, ...prev.customers],
      }));
      if (isFirebaseAdmin) {
        const cid = sanitizeDocId(customer.id);
        void setDoc(
          doc(db, 'customers', cid),
          buildFirestoreCustomerPayload({ ...customer, id: cid }, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `customers/${cid}`));
      }
      if (staffUserRef.current && staffAllowedTabsRef.current.includes('customers')) {
        mirrorStaffWorkspacePatch('customers', { customers: nextCustomers });
      } else if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current)) {
        syncOwnerWorkspacePatch({ customers: nextCustomers });
      }
      notify(`Customer "${customer.name}" added`);
      return customer;
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateCustomer = useCallback(
    (id: string, updates: Partial<Pick<Customer, 'name' | 'phone' | 'address'>>) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('customers')) {
        notify('Permission required to edit customers.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = customersRef.current.find((c) => c.id === id);
      const merged = existing ? { ...existing, ...updates, updatedAt: now } : undefined;
      if (merged) {
        markLedgerTouched('customers', id);
      }
      const nextCustomers = customersRef.current.map((c) =>
        c.id === id ? { ...c, ...updates, updatedAt: now } : c
      );
      customersRef.current = nextCustomers;
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === id ? { ...c, ...updates, updatedAt: now } : c
        ),
      }));
      if (isFirebaseAdmin && merged) {
        const cid = sanitizeDocId(id);
        const normCust = { ...merged, id: cid };
        void upsertFirestoreDoc(
          doc(db, 'customers', cid),
          buildFirestoreCustomerPayload(normCust, true),
          buildFirestoreCustomerPayload(normCust, false)
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `customers/${cid}`));
      }
      if (staffUserRef.current && merged) {
        mirrorStaffWorkspacePatch('customers', { customers: nextCustomers });
      } else if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current) && merged) {
        syncOwnerWorkspacePatch({ customers: nextCustomers });
      }
      notify('Customer details updated');
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const recordDuePayment = useCallback(
    (input: {
      customerId: string;
      amount: number;
      paymentMethod: Exclude<PaymentType, 'Due'>;
      note?: string;
    }): { ok: true } | { ok: false; error: string } => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('customers')) {
        return { ok: false, error: 'Permission required to collect customer due.' };
      }
      const customer = customersRef.current.find((c) => c.id === input.customerId);
      if (!customer) {
        return { ok: false, error: 'Customer not found.' };
      }
      if (input.amount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than 0.' };
      }
      if (input.amount > customer.totalDue) {
        return {
          ok: false,
          error: `Amount exceeds current due balance (৳${customer.totalDue.toLocaleString('en-IN')}).`,
        };
      }

      const now = new Date().toISOString();
      const payment: DuePayment = {
        id: generateId('pay'),
        customerId: customer.id,
        amount: Math.round(input.amount),
        paymentMethod: input.paymentMethod,
        date: now,
        note: input.note?.trim() || undefined,
      };
      const updatedCustomer: Customer = {
        ...customer,
        totalDue: Math.max(0, customer.totalDue - payment.amount),
        updatedAt: now,
      };
      markLedgerTouched('customers', customer.id);
      markLedgerTouched('duePayments', payment.id);
      const nextCustomers = customersRef.current.map((c) =>
        c.id === customer.id ? updatedCustomer : c
      );
      const nextDuePayments = [payment, ...duePaymentsRef.current];
      customersRef.current = nextCustomers;
      duePaymentsRef.current = nextDuePayments;

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === customer.id ? updatedCustomer : c)),
        duePayments: [payment, ...prev.duePayments],
      }));

      if (isFirebaseAdmin) {
        const payId = sanitizeDocId(payment.id);
        void setDoc(
          doc(db, 'duePayments', payId),
          buildFirestoreDuePaymentPayload({ ...payment, id: payId, customerId: sanitizeDocId(customer.id) }, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `duePayments/${payId}`));

        const cid = sanitizeDocId(customer.id);
        const normCust = { ...updatedCustomer, id: cid };
        void upsertFirestoreDoc(
          doc(db, 'customers', cid),
          buildFirestoreCustomerPayload(normCust, true),
          buildFirestoreCustomerPayload(normCust, false)
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `customers/${cid}`));
      }
      if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('customers', {
          customers: nextCustomers,
          duePayments: nextDuePayments,
        });
      } else if (isFirebaseAdmin || ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({
          customers: nextCustomers,
          duePayments: nextDuePayments.slice(0, 2000),
        });
      }

      notify(`Recorded ৳${payment.amount.toLocaleString('en-IN')} payment from ${customer.name}`);
      return { ok: true };
    },
    [isFirebaseAdmin, markLedgerTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  // --- Coupons CRUD & Dynamic Checkout Validation ---
  const addCoupon = useCallback(
    (input: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>): Coupon => {
      const now = new Date().toISOString();
      const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const cid = sanitizeDocId(code || generateId('CPN'));
      const newCoupon: Coupon = {
        ...input,
        id: cid,
        code: cid,
        createdAt: now,
        updatedAt: now,
      };
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('coupons')) {
        notify('Permission required to manage coupons.', 'error');
        return newCoupon;
      }
      markConfigTouched('coupons');
      const nextCoupons = [
        newCoupon,
        ...couponsRef.current.filter((c) => c.id !== cid),
      ];
      couponsRef.current = nextCoupons;

      setState((prev) => {
        const filtered = (prev.coupons ?? []).filter((c) => c.id !== cid);
        return {
          ...prev,
          coupons: [newCoupon, ...filtered],
        };
      });

      if (isFirebaseAdmin) {
        void setDoc(
          doc(db, 'coupons', cid),
          buildFirestoreCouponPayload(newCoupon, true)
        ).catch((err) => handleFirestoreError(err, OperationType.CREATE, `coupons/${cid}`));
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('coupons', { coupons: nextCoupons });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      }

      notify(`Coupon "${cid}" saved!`);
      return newCoupon;
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updateCoupon = useCallback(
    (id: string, updates: Partial<Omit<Coupon, 'id' | 'createdAt'>>) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('coupons')) {
        notify('Permission required to edit coupons.', 'error');
        return;
      }
      const now = new Date().toISOString();
      const existing = couponsRef.current.find((c) => c.id === id);
      const merged = existing
        ? {
            ...existing,
            ...updates,
            code: (updates.code ?? existing.code).trim().toUpperCase(),
            updatedAt: now,
          }
        : undefined;
      markConfigTouched('coupons');
      const nextCoupons = couponsRef.current.map((c) =>
        c.id === id && merged ? merged : c
      );
      couponsRef.current = nextCoupons;

      setState((prev) => ({
        ...prev,
        coupons: (prev.coupons ?? []).map((c) => (c.id === id && merged ? merged : c)),
      }));

      if (isFirebaseAdmin && merged) {
        const cid = sanitizeDocId(id);
        const normCoupon = { ...merged, id: cid };
        void upsertFirestoreDoc(
          doc(db, 'coupons', cid),
          buildFirestoreCouponPayload(normCoupon, true),
          buildFirestoreCouponPayload(normCoupon, false)
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `coupons/${cid}`));
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      } else if (staffUserRef.current && merged) {
        mirrorStaffWorkspacePatch('coupons', { coupons: nextCoupons });
      } else if (ownerSessionUnlockedRef.current && merged) {
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      }

      notify('Coupon updated');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const deleteCoupon = useCallback(
    (id: string) => {
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('coupons')) {
        notify('Permission required to delete coupons.', 'error');
        return;
      }
      markConfigTouched('coupons');
      const nextCoupons = couponsRef.current.filter((c) => c.id !== id);
      couponsRef.current = nextCoupons;
      setState((prev) => ({
        ...prev,
        coupons: (prev.coupons ?? []).filter((c) => c.id !== id),
      }));
      if (isFirebaseAdmin) {
        const cid = sanitizeDocId(id);
        void deleteDoc(doc(db, 'coupons', cid)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `coupons/${cid}`)
        );
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('coupons', { coupons: nextCoupons });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ coupons: nextCoupons });
      }
      notify('Coupon deleted', 'info');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const validateCouponCode = useCallback(
    async (
      rawCode: string,
      subtotal: number
    ): Promise<{ ok: true; coupon: Coupon; discount: number } | { ok: false; error: string }> => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized || !/^[A-Z0-9_-]{2,64}$/.test(normalized)) {
        return { ok: false, error: 'Please enter a valid coupon/voucher code.' };
      }

      let found: Coupon | undefined;
      try {
        const snap = await getDoc(doc(db, 'coupons', normalized));
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          found = {
            ...(data as unknown as Coupon),
            id: snap.id,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        }
      } catch (err) {
        console.warn('Firestore coupon lookup failed, checking local coupons:', err);
      }

      if (!found) {
        found = (state.coupons ?? []).find(
          (c) => c.code.trim().toUpperCase() === normalized
        );
      }

      if (!found) {
        return { ok: false, error: 'Invalid coupon or gift voucher code.' };
      }
      if (!found.active) {
        return { ok: false, error: 'This coupon code is currently inactive.' };
      }
      if (found.expiresAt) {
        const expDate = new Date(found.expiresAt);
        expDate.setHours(23, 59, 59, 999);
        if (!Number.isNaN(expDate.getTime()) && Date.now() > expDate.getTime()) {
          return { ok: false, error: 'This coupon code has expired.' };
        }
      }
      if (found.minOrderAmount && subtotal < found.minOrderAmount) {
        return {
          ok: false,
          error: `Minimum order of ৳${found.minOrderAmount.toLocaleString('en-IN')} required for "${found.code}".`,
        };
      }

      const discount = computeCouponDiscount(found, subtotal);
      return { ok: true, coupon: found, discount };
    },
    [state.coupons]
  );

  // --- Settings, Home Page, SEO ---
  const updateSettings = useCallback(
    (updates: Partial<ShopSettings>, options?: { silent?: boolean }) => {
      if (
        accountRoleRef.current !== 'Owner' ||
        (staffUserRef.current && !staffAllowedTabsRef.current.includes('settings'))
      ) {
        notify('Only the Owner role can modify Shop Settings.', 'error');
        return;
      }
      lastOwnerWriteAtRef.current = Date.now();
      const curSettings = settingsRef.current;
      const merged: ShopSettings = {
        ...curSettings,
        ...updates,
        warrantyNote: (updates.warrantyNote ?? curSettings.warrantyNote ?? '').slice(0, 1500),
        allowedAdminEmails:
          Array.isArray(updates.allowedAdminEmails) && updates.allowedAdminEmails.length > 0
            ? updates.allowedAdminEmails.slice(0, 20)
            : curSettings.allowedAdminEmails,
      };
      if (typeof merged.orderSoundEnabled === 'boolean') {
        try {
          localStorage.setItem(ORDER_SOUND_ENABLED_KEY, merged.orderSoundEnabled ? '1' : '0');
        } catch {
          // ignore storage errors
        }
      }
      markConfigTouched('publicShop');
      settingsRef.current = merged;
      setState((prev) => ({
        ...prev,
        settings: merged,
      }));
      if (isFirebaseAdmin) {
        void setDoc(doc(db, 'storeConfig', 'publicShop'), {
          docType: 'publicShop',
          payload: buildPublicShopPayload(merged),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'storeConfig/publicShop')
        );

        void setDoc(doc(db, 'adminConfig', 'settings'), {
          allowedAdminEmails:
            merged.allowedAdminEmails && merged.allowedAdminEmails.length > 0
              ? merged.allowedAdminEmails.slice(0, 20)
              : [PRIMARY_ADMIN_EMAIL],
          lowStockLimit: merged.lowStockLimit ?? 3,
          warrantyNote: (merged.warrantyNote ?? '').slice(0, 1500),
          orderSoundEnabled: merged.orderSoundEnabled ?? true,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'adminConfig/settings')
        );
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('settings', { shopMeta: buildServerShopMetaPayload(merged) });
      }
      const changingOwnerPin =
        updates.adminPin !== undefined && updates.adminPin.trim().length >= 4;
      if (!staffUserRef.current && (isFirebaseAdmin || ownerSessionUnlockedRef.current || updates.adminPin !== undefined)) {
        void getOwnerAuthHeader()
          .then(async (token) => {
            if (!token && !ownerSessionUnlockedRef.current) {
              if (changingOwnerPin && !options?.silent) {
                notify('Sign in as Owner first to update your Owner PIN.', 'error');
              }
              return;
            }
            const headers: Record<string, string> = {
              'Content-Type': 'application/json',
              'X-Requested-With': 'BestLaptopBD',
            };
            if (token) {
              headers.Authorization = `Bearer ${token}`;
            }
            const res = await fetch('/api/owner/workspace-sync', {
              method: 'POST',
              credentials: 'include',
              keepalive: true,
              headers,
              body: JSON.stringify({
                mode: 'patch',
                clientHydrated: true,
                moduleUpdatedAt: Object.fromEntries(locallyTouchedConfigRef.current.entries()),
                shopMeta: buildServerShopMetaPayload(merged),
                ...(changingOwnerPin ? { ownerPin: updates.adminPin!.trim() } : {}),
              }),
            });
            if (changingOwnerPin && !res.ok && !options?.silent) {
              const errJson = (await res.json().catch(() => ({}))) as { error?: string };
              notify(
                errJson.error || 'Could not update Owner PIN on the server.',
                'error'
              );
            }
          })
          .catch(() => {
            if (changingOwnerPin && !options?.silent) {
              notify('Network error updating Owner PIN on the server.', 'error');
            }
          });
      }
      if (!options?.silent) {
        notify(changingOwnerPin ? 'Shop settings & Owner PIN saved' : 'Shop settings saved');
      }
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, getOwnerAuthHeader, notify]
  );

  const setOrderSoundEnabled = useCallback(
    (enabled: boolean) => {
      if (accountRoleRef.current === 'Viewer') {
        notify('Viewer role cannot modify sound settings.', 'error');
        return;
      }
      if (enabled) {
        primeOrderNotificationAudio();
      }
      try {
        localStorage.setItem(ORDER_SOUND_ENABLED_KEY, enabled ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      markConfigTouched('publicShop');
      const nextSettings: ShopSettings = {
        ...settingsRef.current,
        orderSoundEnabled: enabled,
      };
      settingsRef.current = nextSettings;
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          orderSoundEnabled: enabled,
        },
      }));
      if (isFirebaseAdmin) {
        void setDoc(
          doc(db, 'adminConfig', 'settings'),
          {
            allowedAdminEmails:
              Array.isArray(nextSettings.allowedAdminEmails) &&
              nextSettings.allowedAdminEmails.length > 0
                ? nextSettings.allowedAdminEmails.slice(0, 20)
                : [PRIMARY_ADMIN_EMAIL],
            lowStockLimit: nextSettings.lowStockLimit ?? 3,
            warrantyNote: (nextSettings.warrantyNote ?? '').slice(0, 1500),
            orderSoundEnabled: enabled,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'adminConfig/settings')
        );
        syncOwnerWorkspacePatch({ shopMeta: buildServerShopMetaPayload(nextSettings) });
      } else if (!staffUserRef.current && ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ shopMeta: buildServerShopMetaPayload(nextSettings) });
      }
      notify(
        enabled ? 'Order notification sound turned ON' : 'Order notification sound muted',
        'info'
      );
    },
    [isFirebaseAdmin, markConfigTouched, syncOwnerWorkspacePatch, notify]
  );

  const updateHomePage = useCallback(
    (updates: Partial<HomePageConfig>, options?: { silent?: boolean }) => {
      if (accountRoleRef.current === 'Viewer') {
        notify('Viewer role has read-only access.', 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('homepage-editor')) {
        notify('Permission required to edit Home Page.', 'error');
        return;
      }
      let scopedUpdates = updates;
      if (accountRoleRef.current === 'Editor') {
        const editorUpdates: Partial<HomePageConfig> = {};
        if ('slides' in updates) editorUpdates.slides = updates.slides;
        if ('heroAutoSlide' in updates) editorUpdates.heroAutoSlide = updates.heroAutoSlide;
        if ('heroIntervalMs' in updates) editorUpdates.heroIntervalMs = updates.heroIntervalMs;
        if ('promoLeft' in updates) editorUpdates.promoLeft = updates.promoLeft;
        if ('promoRight' in updates) editorUpdates.promoRight = updates.promoRight;
        if ('marqueeText' in updates) editorUpdates.marqueeText = updates.marqueeText;
        if ('festivalBanner' in updates) editorUpdates.festivalBanner = updates.festivalBanner;
        if ('storeBanner' in updates) editorUpdates.storeBanner = updates.storeBanner;
        if ('blogSectionTitle' in updates) editorUpdates.blogSectionTitle = updates.blogSectionTitle;
        if ('blogPosts' in updates) editorUpdates.blogPosts = updates.blogPosts;
        if (updates.sectionVisibility) {
          const curVis =
            homePageRef.current?.sectionVisibility ??
            createDefaultHomePageConfig().sectionVisibility;
          editorUpdates.sectionVisibility = {
            ...curVis,
            ...(updates.sectionVisibility.hero !== undefined ? { hero: updates.sectionVisibility.hero } : {}),
            ...(updates.sectionVisibility.marquee !== undefined ? { marquee: updates.sectionVisibility.marquee } : {}),
            ...(updates.sectionVisibility.festivalBanner !== undefined ? { festivalBanner: updates.sectionVisibility.festivalBanner } : {}),
            ...(updates.sectionVisibility.storeBanner !== undefined ? { storeBanner: updates.sectionVisibility.storeBanner } : {}),
            ...(updates.sectionVisibility.blog !== undefined ? { blog: updates.sectionVisibility.blog } : {}),
          };
        }
        if (Object.keys(editorUpdates).length === 0) {
          notify('Editor role can only edit banners, marquee & blog posts.', 'error');
          return;
        }
        scopedUpdates = editorUpdates;
      }
      const merged = mergeHomePage({ ...(homePageRef.current ?? {}), ...scopedUpdates });
      markConfigTouched('homePage');
      homePageRef.current = merged;
      setState((prev) => ({
        ...prev,
        homePage: merged,
      }));
      if (isFirebaseAdmin) {
        void setDoc(doc(db, 'storeConfig', 'homePage'), {
          docType: 'homePage',
          payload: stripUndefinedDeep(merged),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
        );
        syncOwnerWorkspacePatch({ homePage: merged });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('homepage-editor', { homePage: merged });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ homePage: merged });
      }
      if (!options?.silent) {
        notify('Home Page updated successfully!');
      }
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const resetHomePage = useCallback(() => {
    if (accountRoleRef.current === 'Viewer' || accountRoleRef.current === 'Editor') {
      notify(`${accountRoleRef.current} role cannot reset the Home Page layout.`, 'error');
      return;
    }
    if (staffUserRef.current && !staffAllowedTabsRef.current.includes('homepage-editor')) {
      notify('Permission required to reset Home Page.', 'error');
      return;
    }
    const def = createDefaultHomePageConfig();
    markConfigTouched('homePage');
    homePageRef.current = def;
    setState((prev) => ({
      ...prev,
      homePage: def,
    }));
    if (isFirebaseAdmin) {
      void setDoc(doc(db, 'storeConfig', 'homePage'), {
        docType: 'homePage',
        payload: stripUndefinedDeep(def),
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'storeConfig/homePage')
      );
      syncOwnerWorkspacePatch({ homePage: def });
    } else if (staffUserRef.current) {
      mirrorStaffWorkspacePatch('homepage-editor', { homePage: def });
    } else if (ownerSessionUnlockedRef.current) {
      syncOwnerWorkspacePatch({ homePage: def });
    }
    notify('Home Page reset to default layout', 'info');
  }, [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]);

  const updateSiteSeo = useCallback(
    (updates: Partial<SiteSeoConfig>) => {
      if (accountRoleRef.current === 'Viewer') {
        notify('Viewer role has read-only access.', 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('seo')) {
        notify('Permission required to edit SEO settings.', 'error');
        return;
      }
      const merged = mergeSiteSeo({ ...(siteSeoRef.current ?? {}), ...updates });
      markConfigTouched('siteSeo');
      siteSeoRef.current = merged;
      setState((prev) => ({
        ...prev,
        siteSeo: merged,
      }));
      if (isFirebaseAdmin) {
        void setDoc(doc(db, 'storeConfig', 'siteSeo'), {
          docType: 'siteSeo',
          payload: stripUndefinedDeep(merged),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'storeConfig/siteSeo')
        );
        syncOwnerWorkspacePatch({ siteSeo: merged });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('seo', { siteSeo: merged });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ siteSeo: merged });
      }
      notify('Site SEO settings saved!');
    },
    [isFirebaseAdmin, markConfigTouched, mirrorStaffWorkspacePatch, syncOwnerWorkspacePatch, notify]
  );

  const updatePaymentConfig = useCallback(
    (updates: Partial<PaymentConfig>) => {
      if (accountRoleRef.current !== 'Owner' && accountRoleRef.current !== 'Manager') {
        notify('Only Owner or Manager roles can update payment settings.', 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('payments')) {
        notify('Permission required to edit payment settings.', 'error');
        return;
      }
      lastOwnerWriteAtRef.current = Date.now();
      const curSettings = settingsRef.current;
      const baseCfg = mergePaymentConfig(curSettings.paymentConfig, curSettings);
      const nextCfg = mergePaymentConfig(
        {
          methods: { ...baseCfg.methods, ...(updates.methods ?? {}) },
          accounts: {
            bKash: { ...baseCfg.accounts.bKash, ...(updates.accounts?.bKash ?? {}) },
            Nagad: { ...baseCfg.accounts.Nagad, ...(updates.accounts?.Nagad ?? {}) },
            Rocket: { ...baseCfg.accounts.Rocket, ...(updates.accounts?.Rocket ?? {}) },
          },
          advancePayment: {
            ...baseCfg.advancePayment,
            ...(updates.advancePayment ?? {}),
          },
          gatewayConnected:
            typeof updates.gatewayConnected === 'boolean'
              ? updates.gatewayConnected
              : Boolean(updates.methods?.card ?? baseCfg.methods.card),
        },
        curSettings
      );

      const mergedSettings = mergeShopSettingsWithPayment(curSettings, {
        paymentConfig: nextCfg,
        bkashNumber: nextCfg.accounts.bKash.accountNumber.trim() || undefined,
        bkashType: nextCfg.accounts.bKash.accountType,
        nagadNumber: nextCfg.accounts.Nagad.accountNumber.trim() || undefined,
        nagadType: nextCfg.accounts.Nagad.accountType,
        rocketNumber: nextCfg.accounts.Rocket.accountNumber.trim() || undefined,
      });

      markConfigTouched('publicShop');
      settingsRef.current = mergedSettings;
      setState((prev) => ({
        ...prev,
        settings: mergedSettings,
      }));

      if (isFirebaseAdmin) {
        void setDoc(doc(db, 'storeConfig', 'publicShop'), {
          docType: 'publicShop',
          payload: buildPublicShopPayload(mergedSettings),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, 'storeConfig/publicShop')
        );
        syncOwnerWorkspacePatch({ shopMeta: buildServerShopMetaPayload(mergedSettings) });
      } else if (staffUserRef.current) {
        mirrorStaffWorkspacePatch('payments', {
          paymentConfig: nextCfg,
          shopMeta: buildServerShopMetaPayload(mergedSettings),
        });
      } else if (ownerSessionUnlockedRef.current) {
        syncOwnerWorkspacePatch({ shopMeta: buildServerShopMetaPayload(mergedSettings) });
      }
      notify('Payment settings saved!');
    },
    [
      isFirebaseAdmin,
      markConfigTouched,
      mirrorStaffWorkspacePatch,
      syncOwnerWorkspacePatch,
      notify,
    ]
  );

  // --- Orders (Customer Create + Admin Update/Deliver) ---
  const prepareCustomerOrder = useCallback(
    (input: PlaceCustomerOrderInput) => {
      const safeNum = (val: unknown, fallback = 0): number => {
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
      };
      const now = new Date().toISOString();
      const orderId = sanitizeDocId(generateId('ord'));
      const preDeductedMap = new Map<string, number>();
      const curProducts = productsRef.current;
      const curOrders = customerOrdersRef.current;
      const curCustomers = customersRef.current;

      const items: CustomerOrderItem[] = [];
      for (const it of input.items) {
        const rawQty = Math.max(1, Math.floor(Number(it.quantity) || 1));
        const safeUnit = safeNum(it.unitPrice, 0);
        if (it.comboItems && it.comboItems.length > 0) {
          const comboQty = rawQty;
          const comboTotal = safeNum(safeUnit * comboQty, 0);
          const regPerCombo = it.comboItems.reduce(
            (s, c) => s + safeNum(c.regularUnitPrice, 0) * Math.max(1, Math.floor(Number(c.quantity) || 1)),
            0
          );
          let allocated = 0;
          it.comboItems.forEach((ci, idx) => {
            const qty = Math.max(1, Math.floor(Number(ci.quantity) || 1)) * comboQty;
            const prod = curProducts.find((p) => p.id === ci.productId);
            const isLast = idx === it.comboItems!.length - 1;
            const regUnit = safeNum(ci.regularUnitPrice, 0) * Math.max(1, Math.floor(Number(ci.quantity) || 1));
            let unitPrice =
              regPerCombo > 0 && qty > 0
                ? Math.round((comboTotal * regUnit) / (regPerCombo * qty))
                : qty > 0
                ? Math.round(comboTotal / qty)
                : 0;
            if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = 0;
            if (isLast) {
              const remainder = Math.max(0, comboTotal - allocated);
              unitPrice = qty > 0 ? Math.round(remainder / qty) : 0;
            } else {
              allocated += unitPrice * qty;
            }
            const lineTotal = safeNum(unitPrice * qty, 0);
            items.push({
              productId: String(ci.productId || 'prod').slice(0, 128),
              productName: String(prod?.name || ci.productName || 'Product').slice(0, 240),
              brand: String(prod?.brand || ci.brand || 'Brand').slice(0, 120),
              quantity: qty,
              unitPrice,
              buyingPrice: safeNum(prod?.buyingPrice, Math.round(unitPrice * 0.85)),
              lineTotal,
            });
            if (it.stockDeductedOnCart) {
              preDeductedMap.set(ci.productId, (preDeductedMap.get(ci.productId) ?? 0) + qty);
              if (!isFirebaseAdminRef.current) {
                const prevRes = clientReservedByProdRef.current.get(ci.productId) ?? 0;
                const nextRes = Math.max(0, prevRes - qty);
                if (nextRes > 0) clientReservedByProdRef.current.set(ci.productId, nextRes);
                else clientReservedByProdRef.current.delete(ci.productId);
              }
            }
          });
        } else {
          const prod = curProducts.find((p) => p.id === it.productId);
          items.push({
            productId: String(it.productId || 'prod').slice(0, 128),
            productName: String(prod?.name || 'Product').slice(0, 240),
            brand: String(prod?.brand || 'Brand').slice(0, 120),
            quantity: rawQty,
            unitPrice: safeUnit,
            buyingPrice: safeNum(prod?.buyingPrice, Math.round(safeUnit * 0.85)),
            lineTotal: safeNum(safeUnit * rawQty, 0),
          });
        }
      }

      const cappedItems = items.slice(0, 50);

      // Compute remaining quantities not yet deducted during combo cart add and deduct immediately!
      const totalOrderedByProd = new Map<string, number>();
      for (const item of cappedItems) {
        totalOrderedByProd.set(
          item.productId,
          (totalOrderedByProd.get(item.productId) ?? 0) + item.quantity
        );
      }
      const immediateDeductByProd = new Map<string, number>();
      for (const [pid, orderedQty] of totalOrderedByProd.entries()) {
        const alreadyPreDeducted = preDeductedMap.get(pid) ?? 0;
        const rem = Math.max(0, orderedQty - alreadyPreDeducted);
        if (rem > 0) {
          immediateDeductByProd.set(pid, rem);
          markProductTouched(pid);
        } else if (alreadyPreDeducted > 0) {
          markProductTouched(pid);
        }
      }
      cloudPreDeductedOrderQtyRef.current.delete(orderId);
      localPreDeductedOrderQtyRef.current.delete(orderId);

      const deductedProductsMap = new Map<string, Product>();
      const nextProductsList = curProducts.map((p) => {
        const subQty = immediateDeductByProd.get(p.id);
        if (!subQty) return p;
        const nextProd: Product = {
          ...p,
          stock: Math.max(0, p.stock - subQty),
          updatedAt: now,
        };
        deductedProductsMap.set(p.id, nextProd);
        return nextProd;
      });
      productsRef.current = nextProductsList;

      const subtotal = cappedItems.reduce((s, i) => s + safeNum(i.lineTotal, 0), 0);
      const discount = Math.min(subtotal, safeNum(input.discount, 0));
      const deliveryCharge = safeNum(
        input.deliveryCharge ?? settingsRef.current.defaultDeliveryCharge,
        0
      );
      const total = Math.max(0, subtotal - discount + deliveryCharge);
      const allowedPayments: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
      const resolvedPaymentMethod: PaymentType =
        input.paymentMethod && allowedPayments.includes(input.paymentMethod)
          ? input.paymentMethod
          : 'Cash';
      const resolvedAdvance =
        typeof input.advanceAmount === 'number' && Number.isFinite(input.advanceAmount) && input.advanceAmount > 0
          ? Math.min(total, Math.round(input.advanceAmount))
          : 0;
      const resolvedPaymentAmount =
        typeof input.paymentAmount === 'number' && Number.isFinite(input.paymentAmount) && input.paymentAmount >= 0
          ? Math.min(total, Math.round(input.paymentAmount))
          : resolvedPaymentMethod === 'Cash' && resolvedAdvance > 0
          ? resolvedAdvance
          : total;
      const resolvedRemainingDue =
        typeof input.remainingDue === 'number' && Number.isFinite(input.remainingDue) && input.remainingDue >= 0
          ? Math.min(total, Math.round(input.remainingDue))
          : resolvedPaymentMethod === 'Cash'
          ? Math.max(0, total - resolvedAdvance)
          : 0;
      const currentCount = curOrders.length;
      const resolvedUid = auth.currentUser ? sanitizeDocId(auth.currentUser.uid) : undefined;
      const orderNumber = isFirebaseAdminRef.current
        ? `ORD-${String(currentCount + 1).padStart(4, '0')}`
        : `ORD-${Date.now().toString().slice(-6)}`;
      const cleanName = (input.customerName.trim() || 'Customer').slice(0, 160);
      const rawPhone = input.customerPhone.trim();
      const validPhone = (rawPhone.length >= 6 ? rawPhone : (rawPhone || '0100000000').padEnd(6, '0')).slice(0, 40);
      const newOrder: CustomerOrder = {
        id: orderId,
        orderNumber,
        customerUid: resolvedUid,
        customerAccountId: resolvedUid ?? input.customerAccountId?.slice(0, 128),
        customerName: cleanName,
        customerPhone: validPhone,
        customerEmail: input.customerEmail?.trim().slice(0, 200) || undefined,
        address: input.address?.trim().slice(0, 500) || undefined,
        customerIp: sanitizeIpAddress(input.customerIp),
        paymentMethod: resolvedPaymentMethod,
        transactionId: input.transactionId?.trim().slice(0, 120) || undefined,
        senderPhone: input.senderPhone?.trim().slice(0, 40) || undefined,
        paymentStatus: 'Pending',
        paymentAmount: resolvedPaymentAmount,
        ...(resolvedAdvance > 0 ? { advanceAmount: resolvedAdvance } : {}),
        ...(resolvedRemainingDue > 0 || resolvedAdvance > 0
          ? { remainingDue: resolvedRemainingDue }
          : {}),
        isPaid: false,
        stockDeducted: true,
        couponCode: input.couponCode?.trim().slice(0, 64) || undefined,
        discount: discount > 0 ? discount : undefined,
        notes: input.notes?.trim().slice(0, 1000) || undefined,
        items: cappedItems,
        subtotal,
        deliveryCharge,
        total,
        status: 'Pending',
        date: now,
        createdBy: {
          ...(resolvedUid ? { uid: resolvedUid } : {}),
          name: cleanName,
          role: 'customer',
          phone: validPhone,
          at: now,
        },
      };

      const normalizedPhone = validPhone.replace(/\D/g, '');
      let nextCustomersList = curCustomers;
      if (isFirebaseAdminRef.current && normalizedPhone.length >= 6) {
        const match = nextCustomersList.find(
          (c) => c.phone.replace(/\D/g, '') === normalizedPhone
        );
        if (match) {
          nextCustomersList = nextCustomersList.map((c) =>
            c.id === match.id
              ? {
                  ...c,
                  name: cleanName || c.name,
                  address: input.address?.trim() || c.address,
                  updatedAt: now,
                }
              : c
          );
        } else {
          nextCustomersList = [
            {
              id: generateId('cust'),
              name: cleanName || 'Online Customer',
              phone: validPhone,
              address: input.address?.trim() || undefined,
              totalPurchases: 0,
              totalDue: 0,
              createdAt: now,
              updatedAt: now,
            },
            ...nextCustomersList,
          ];
        }
        customersRef.current = nextCustomersList;
      }

      const nextOrdersList = [newOrder, ...curOrders];
      customerOrdersRef.current = nextOrdersList;

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const subQty = immediateDeductByProd.get(p.id);
          if (!subQty) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - subQty),
            updatedAt: now,
          };
        }),
        customers: isFirebaseAdminRef.current ? nextCustomersList : prev.customers,
        customerOrders: [newOrder, ...(prev.customerOrders ?? [])],
      }));

      // Strictly matches firestore.rules isValidOrder + allow create constraints
      const firestoreOrderPayload = stripUndefinedDeep({
        id: orderId,
        orderNumber: newOrder.orderNumber,
        customerUid: resolvedUid,
        customerAccountId: newOrder.customerAccountId?.slice(0, 128),
        customerName: cleanName,
        customerPhone: validPhone,
        customerEmail: newOrder.customerEmail?.slice(0, 200),
        address: newOrder.address?.slice(0, 500),
        customerIp: sanitizeIpAddress(newOrder.customerIp),
        paymentMethod: newOrder.paymentMethod,
        transactionId: newOrder.transactionId?.slice(0, 120),
        senderPhone: newOrder.senderPhone?.slice(0, 40),
        paymentStatus: 'Pending' as const,
        paymentAmount: newOrder.paymentAmount,
        advanceAmount: newOrder.advanceAmount,
        remainingDue: newOrder.remainingDue,
        isPaid: false,
        stockDeducted: true,
        couponCode: newOrder.couponCode?.slice(0, 64),
        discount: newOrder.discount,
        notes: newOrder.notes?.slice(0, 1000),
        items: newOrder.items,
        subtotal: newOrder.subtotal,
        deliveryCharge: newOrder.deliveryCharge,
        total: newOrder.total,
        status: 'Pending' as const,
        date: newOrder.date,
        createdBy: {
          ...(resolvedUid ? { uid: resolvedUid } : {}),
          name: cleanName,
          role: 'customer' as const,
          phone: validPhone,
          at: now,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const rollback = () => {
        productsRef.current = curProducts;
        customerOrdersRef.current = curOrders;
        customersRef.current = curCustomers;
        setState((prev) => ({
          ...prev,
          products: curProducts,
          customers: curCustomers,
          customerOrders: curOrders,
        }));
      };

      const finalizeSideEffects = () => {
        // Persist customer's own order receipt for Homepage "My Orders" history across all days
        saveLocalMyOrder(newOrder);

        // Prevent duplicate alert from same-tab echo, and alert immediately if admin/staff active in this tab
        seenOrderIdsRef.current.add(orderId);
        if (
          isFirebaseAdminRef.current ||
          ownerSessionUnlockedRef.current ||
          Boolean(staffUserRef.current)
        ) {
          triggerNewOrderAlertRef.current(newOrder);
        }

        // Broadcast instant order event to any open Admin / Staff tabs in the browser
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const ch = new BroadcastChannel('best_laptop_bd_sync');
            ch.postMessage({ sender: tabIdRef.current, type: 'new-order', order: newOrder });
            ch.close();
          } catch {
            // ignore BroadcastChannel errors
          }
        }

        if (isFirebaseAdminRef.current) {
          cloudHandledOrderStockIdsRef.current.add(orderId);
          deductedProductsMap.forEach((nextProd, prodId) => {
            const pid = sanitizeDocId(prodId);
            void upsertFirestoreDoc(
              doc(db, 'products', pid),
              buildFirestoreProductPayload(nextProd, true),
              buildFirestoreProductPayload(nextProd, false)
            ).catch((err) => console.error(`Failed to update product stock ${pid}:`, err));
          });
          syncOwnerWorkspacePatch({
            products: nextProductsList,
            customerOrders: nextOrdersList,
            customers: nextCustomersList,
          });
        } else if (ownerSessionUnlockedRef.current && !staffUserRef.current) {
          syncOwnerWorkspacePatch({
            products: nextProductsList,
            customerOrders: nextOrdersList,
          });
        }

        // Non-blocking Telegram notification via server-side endpoint (skips silently if not configured)
        void fetch('/api/orders/telegram-notify', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: newOrder.id,
            orderNumber: newOrder.orderNumber,
            customerName: newOrder.customerName,
            customerPhone: validPhone,
            address: newOrder.address,
            paymentMethod: newOrder.paymentMethod,
            total: newOrder.total,
            items: newOrder.items.map((it) => ({
              productName: it.productName,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineTotal: it.lineTotal,
            })),
          }),
        }).catch(() => undefined);
      };

      const mirrorOrderToServer = async (): Promise<boolean> => {
        if (isFirebaseAdminRef.current) return false;
        try {
          const res = await fetch('/api/orders/mirror', {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: newOrder.id,
              orderNumber: newOrder.orderNumber,
              customerName: newOrder.customerName,
              customerPhone: validPhone,
              customerEmail: newOrder.customerEmail,
              address: newOrder.address,
              customerIp: sanitizeIpAddress(newOrder.customerIp),
              paymentMethod: newOrder.paymentMethod,
              transactionId: newOrder.transactionId,
              senderPhone: newOrder.senderPhone,
              paymentAmount: newOrder.paymentAmount,
              advanceAmount: newOrder.advanceAmount,
              remainingDue: newOrder.remainingDue,
              couponCode: newOrder.couponCode,
              discount: newOrder.discount,
              notes: newOrder.notes,
              items: newOrder.items.map((it) => ({
                productId: it.productId,
                productName: it.productName,
                brand: it.brand,
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                lineTotal: it.lineTotal,
              })),
              subtotal: newOrder.subtotal,
              deliveryCharge: newOrder.deliveryCharge,
              total: newOrder.total,
              date: newOrder.date,
            }),
          });
          return res.ok;
        } catch {
          return false;
        }
      };

      const writeOrderToFirestore = async (): Promise<{ ok: boolean; error?: string }> => {
        if (newOrder.items.length === 0) {
          return { ok: false, error: 'কার্টে কোনো পণ্য নেই।' };
        }
        try {
          await setDoc(doc(db, 'orders', orderId), firestoreOrderPayload);
          return { ok: true };
        } catch (firstErr) {
          const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          const isTransient =
            firstMsg.includes('unavailable') ||
            firstMsg.includes('deadline-exceeded') ||
            firstMsg.includes('offline') ||
            firstMsg.includes('network');
          if (isTransient) {
            await new Promise((resolve) => setTimeout(resolve, 650));
            try {
              await setDoc(doc(db, 'orders', orderId), firestoreOrderPayload);
              return { ok: true };
            } catch (retryErr) {
              console.error('Firestore order create retry failed:', retryErr);
              return {
                ok: false,
                error: retryErr instanceof Error ? retryErr.message : String(retryErr),
              };
            }
          }
          console.error('Firestore order create failed:', firstErr);
          return { ok: false, error: firstMsg };
        }
      };

      return {
        newOrder,
        rollback,
        finalizeSideEffects,
        writeOrderToFirestore,
        mirrorOrderToServer,
      };
    },
    [markProductTouched, syncOwnerWorkspacePatch]
  );

  const placeCustomerOrder = useCallback(
    (input: PlaceCustomerOrderInput): CustomerOrder => {
      const prepared = prepareCustomerOrder(input);
      prepared.finalizeSideEffects();
      void prepared.writeOrderToFirestore().then((res) => {
        if (!res.ok) {
          notify('অর্ডার ক্লাউডে সেভ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
        }
      });
      if (!isFirebaseAdminRef.current) {
        void prepared.mirrorOrderToServer();
      }
      return prepared.newOrder;
    },
    [prepareCustomerOrder, notify]
  );

  const placeCustomerOrderAsync = useCallback(
    async (
      input: PlaceCustomerOrderInput
    ): Promise<
      | { ok: true; order: CustomerOrder; firestoreSaved: boolean; mirrorSaved: boolean }
      | { ok: false; error: string }
    > => {
      if (!input.items || input.items.length === 0) {
        return { ok: false, error: 'কার্টে কোনো পণ্য নেই।' };
      }
      const capturedIp =
        sanitizeIpAddress(input.customerIp) ?? (await resolveCustomerPublicIp());
      const prepared = prepareCustomerOrder({
        ...input,
        customerIp: capturedIp,
      });
      const [firestoreRes, mirrorOk] = await Promise.all([
        prepared.writeOrderToFirestore(),
        prepared.mirrorOrderToServer(),
      ]);

      if (!firestoreRes.ok && !mirrorOk) {
        prepared.rollback();
        return {
          ok: false,
          error:
            'অর্ডার সার্ভারে সেভ করা যায়নি। আপনার ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।',
        };
      }

      prepared.finalizeSideEffects();
      return {
        ok: true,
        order: prepared.newOrder,
        firestoreSaved: firestoreRes.ok,
        mirrorSaved: mirrorOk,
      };
    },
    [prepareCustomerOrder]
  );

  const deliverCustomerOrder = useCallback(
    (
      orderId: string,
      options?: DeliverOrderOptions
    ): { ok: true; sale: Sale } | { ok: false; error: string } => {
      if (
        accountRoleRef.current === 'Viewer' ||
        accountRoleRef.current === 'Editor' ||
        accountRoleRef.current === 'Sales Staff'
      ) {
        return {
          ok: false,
          error:
            accountRoleRef.current === 'Sales Staff'
              ? 'Sales Staff can view orders and change order status only.'
              : `${accountRoleRef.current} role cannot deliver or settle customer orders.`,
        };
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('orders')) {
        return { ok: false, error: 'Orders permission required.' };
      }
      const orders = customerOrdersRef.current;
      const curProducts = productsRef.current;
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        return { ok: false, error: 'Order not found.' };
      }
      const deterministicSaleId = `sale_ord_${sanitizeDocId(order.id)}`;
      const orderNumNeedle = order.orderNumber?.trim();
      const existingOrderSale = salesRef.current.find(
        (s) =>
          (order.saleId && s.id === order.saleId) ||
          s.id === deterministicSaleId ||
          (order.invoiceNumber && s.invoiceNumber === order.invoiceNumber) ||
          (orderNumNeedle && orderNumNeedle.length >= 4 && Boolean(s.notes?.includes(orderNumNeedle)))
      );
      if (existingOrderSale) {
        if (order.status !== 'Delivered' || order.saleId !== existingOrderSale.id) {
          const syncedOrder: CustomerOrder = {
            ...order,
            status: 'Delivered',
            saleId: existingOrderSale.id,
            invoiceNumber: existingOrderSale.invoiceNumber,
          };
          customerOrdersRef.current = orders.map((o) => (o.id === orderId ? syncedOrder : o));
          setState((prev) => ({
            ...prev,
            customerOrders: (prev.customerOrders ?? []).map((o) =>
              o.id === orderId ? syncedOrder : o
            ),
          }));
        }
        return { ok: true, sale: existingOrderSale };
      }
      if (order.status === 'Delivered') {
        return { ok: false, error: 'This order was already delivered.' };
      }
      if (order.status === 'Cancelled') {
        return { ok: false, error: 'Cannot deliver a cancelled order.' };
      }

      const remainingToDeductByProd = new Map<string, number>();
      if (order.stockDeducted !== true) {
        const cloudPreMap = cloudPreDeductedOrderQtyRef.current.get(orderId);
        const localPreMap = !isFirebaseAdmin
          ? localPreDeductedOrderQtyRef.current.get(orderId)
          : undefined;

        const totalOrderedByProd = new Map<string, number>();
        for (const item of order.items) {
          totalOrderedByProd.set(
            item.productId,
            (totalOrderedByProd.get(item.productId) ?? 0) + item.quantity
          );
        }

        for (const [pid, orderedQty] of totalOrderedByProd.entries()) {
          const preQty = (cloudPreMap?.get(pid) ?? 0) + (localPreMap?.get(pid) ?? 0);
          const rem = Math.max(0, orderedQty - preQty);
          if (rem > 0) remainingToDeductByProd.set(pid, rem);
        }

        for (const [pid, remQty] of remainingToDeductByProd.entries()) {
          const prod = curProducts.find((p) => p.id === pid);
          if (prod && remQty > prod.stock) {
            return {
              ok: false,
              error: `Insufficient stock for ${prod.name} (Available: ${prod.stock}, Remaining needed: ${remQty}).`,
            };
          }
        }
      }

      const saleItems: SaleItem[] = order.items.map((item) => {
        const prod = curProducts.find((p) => p.id === item.productId);
        const unitBuy = prod?.buyingPrice ?? item.buyingPrice;
        return {
          productId: item.productId,
          productCode: prod?.productCode,
          productName: prod?.name || item.productName,
          brand: prod?.brand || item.brand,
          warrantyPeriod: prod?.warrantyPeriod || 'Standard Warranty',
          quantity: item.quantity,
          buyingPrice: unitBuy,
          sellingPrice: item.unitPrice,
          lineTotal: item.unitPrice * item.quantity,
        };
      });

      const subtotal = saleItems.reduce((sum, i) => sum + i.lineTotal, 0);
      const discount = Math.min(subtotal, Math.max(0, Math.round(options?.discount ?? order.discount ?? 0)));
      const deliveryCharge = Math.max(
        0,
        Math.round(options?.deliveryCharge ?? order.deliveryCharge ?? 0)
      );
      const total = Math.max(0, subtotal - discount + deliveryCharge);
      const grossProfit = saleItems.reduce(
        (sum, i) => sum + (i.sellingPrice - i.buyingPrice) * i.quantity,
        0
      );
      const profit = grossProfit - discount;

      const paymentType = options?.paymentType ?? order.paymentMethod ?? 'Cash';
      let paidAmount = total;
      let dueAmount = 0;
      if (paymentType === 'Due') {
        const baselinePaid =
          order.paymentMethod === 'Cash' && (order.advanceAmount ?? 0) > 0
            ? order.advanceAmount ?? 0
            : 0;
        const paidNow = Math.max(baselinePaid, Math.round(options?.paidNow ?? baselinePaid));
        paidAmount = Math.min(total, paidNow);
        dueAmount = total - paidAmount;
      }

      const now = new Date().toISOString();
      const trimmedName = order.customerName.trim() || 'Online Customer';
      const trimmedPhone = order.customerPhone.trim();
      const normalizedInputPhone = trimmedPhone.replace(/\D/g, '');

      let updatedCustomers = [...customersRef.current];
      let resolvedCustomerId: string | undefined;
      let changedCustomer: Customer | undefined;
      if (normalizedInputPhone.length >= 6) {
        const match = updatedCustomers.find(
          (c) => c.phone.replace(/\D/g, '') === normalizedInputPhone
        );
        if (match) resolvedCustomerId = match.id;
      }

      if (resolvedCustomerId) {
        updatedCustomers = updatedCustomers.map((c) => {
          if (c.id !== resolvedCustomerId) return c;
          changedCustomer = {
            ...c,
            name: trimmedName || c.name,
            phone: trimmedPhone || c.phone,
            address: order.address || c.address,
            totalPurchases: c.totalPurchases + total,
            totalDue: c.totalDue + dueAmount,
            updatedAt: now,
          };
          return changedCustomer;
        });
      } else {
        const newCust: Customer = {
          id: generateId('cust'),
          name: trimmedName,
          phone: trimmedPhone || 'N/A',
          address: order.address,
          totalPurchases: total,
          totalDue: dueAmount,
          createdAt: now,
          updatedAt: now,
        };
        resolvedCustomerId = newCust.id;
        changedCustomer = newCust;
        updatedCustomers = [newCust, ...updatedCustomers];
      }

      const resolvedTransactionId =
        options?.transactionId?.trim() || order.transactionId?.trim() || undefined;
      const resolvedSenderPhone =
        options?.senderPhone?.trim() || order.senderPhone?.trim() || undefined;

      const deliverActor: AuditActor = staffUser
        ? {
            id: staffUser.id,
            name: staffUser.name,
            role: accountRole === 'Owner' ? 'owner' : 'staff',
            accountRole,
            phone: staffUser.phone,
            at: now,
          }
        : {
            ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
            name:
              firebaseUser?.displayName?.trim() ||
              firebaseUser?.email?.split('@')[0] ||
              'Owner',
            role: 'owner',
            accountRole: 'Owner',
            ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
            at: now,
          };
      const isStaffMode = Boolean(staffUser && staffTokenRef.current);
      const hideFin = isStaffMode && !canViewFinancialsRef.current;

      const newSale: Sale = {
        id: deterministicSaleId,
        invoiceNumber: order.invoiceNumber?.trim() || generateInvoiceNumber(salesRef.current.length),
        date: now,
        customerId: resolvedCustomerId,
        customerName: trimmedName,
        customerPhone: trimmedPhone || 'N/A',
        items: hideFin
          ? saleItems.map((it) => ({ ...it, buyingPrice: 0 }))
          : saleItems,
        subtotal,
        discount,
        deliveryCharge,
        total,
        paidAmount,
        dueAmount,
        profit: hideFin ? 0 : profit,
        paymentType,
        transactionId: resolvedTransactionId,
        senderPhone: resolvedSenderPhone,
        notes:
          options?.notes?.trim() ||
          `Auto-processed from Online Order ${order.orderNumber}${
            order.address ? ` (${order.address})` : ''
          }`,
        createdBy: deliverActor,
        updatedBy: deliverActor,
      };

      const affectedOrderProdIds = new Set<string>(remainingToDeductByProd.keys());
      for (const prodId of affectedOrderProdIds) {
        markProductTouched(prodId);
      }
      cloudPreDeductedOrderQtyRef.current.delete(orderId);
      localPreDeductedOrderQtyRef.current.delete(orderId);

      const updatedOrderProductsMap = new Map<string, Product>();
      const nextProducts = curProducts.map((p) => {
        const soldQty = remainingToDeductByProd.get(p.id);
        if (!soldQty) return p;
        const nextProd = { ...p, stock: Math.max(0, p.stock - soldQty), updatedAt: now };
        updatedOrderProductsMap.set(p.id, nextProd);
        return nextProd;
      });
      productsRef.current = nextProducts;

      const deliveredOrder: CustomerOrder = {
        ...order,
        status: 'Delivered',
        stockDeducted: true,
        deliveredAt: now,
        processedAt: order.processedAt ?? now,
        paymentMethod: paymentType,
        transactionId: resolvedTransactionId,
        senderPhone: resolvedSenderPhone,
        isPaid: dueAmount === 0,
        paymentStatus: dueAmount === 0 ? 'Verified' : order.paymentStatus ?? 'Pending',
        deliveryCharge,
        discount,
        total,
        saleId: newSale.id,
        invoiceNumber: newSale.invoiceNumber,
        updatedBy: deliverActor,
      };

      const nextOrdersList = orders.map((o) => (o.id === orderId ? deliveredOrder : o));
      const nextSalesList = [newSale, ...salesRef.current];
      salesRef.current = nextSalesList;
      customersRef.current = updatedCustomers;
      customerOrdersRef.current = nextOrdersList;

      setState((prev) => ({
        ...prev,
        products: nextProducts,
        sales: [newSale, ...prev.sales],
        customers: updatedCustomers,
        customerOrders: (prev.customerOrders ?? []).map((o) =>
          o.id === orderId ? deliveredOrder : o
        ),
      }));

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel('best_laptop_bd_sync');
          ch.postMessage({ sender: tabIdRef.current, type: 'order-updated', order: deliveredOrder });
          ch.close();
        } catch {
          // ignore
        }
      }

      if (isStaffMode) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          headers.Authorization = `Bearer ${staffTokenRef.current}`;
        }
        void fetch(`/api/staff/orders/${encodeURIComponent(orderId)}/deliver`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            paymentType,
            transactionId: resolvedTransactionId,
            senderPhone: resolvedSenderPhone,
            deliveryCharge,
            discount,
            paidNow: paidAmount,
            notes: options?.notes?.trim(),
            saleId: newSale.id,
            invoiceNumber: newSale.invoiceNumber,
          }),
        })
          .then(async (res) => {
            if (res.status === 401) {
              staffSignOut();
              notify('Session ended. Please log in again.', 'error');
              return;
            }
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              order?: CustomerOrder;
              sale?: Sale;
              products?: Product[];
              customers?: Customer[];
              error?: string;
            };
            if (res.status === 403) {
              if (/deactivated|revoked|expired/i.test(json.error || '')) {
                staffSignOut();
              }
              notify(json.error || 'Your role is not allowed to deliver or invoice orders.', 'error');
              return;
            }
            if (!res.ok || !json.ok) {
              notify(json.error || 'Failed to finalize order delivery on server.', 'error');
              return;
            }
            applySanitizedStaffWorkspace({
              products: json.products,
              customers: json.customers,
            });
            const showFin = canViewFinancialsRef.current;
            setState((prev) => ({
              ...prev,
              customerOrders: json.order
                ? (prev.customerOrders ?? []).map((o) => (o.id === orderId ? json.order! : o))
                : prev.customerOrders,
              sales: json.sale
                ? [
                    showFin
                      ? json.sale
                      : {
                          ...json.sale,
                          profit: 0,
                          items: json.sale.items.map((it) => ({ ...it, buyingPrice: 0 })),
                        },
                    ...prev.sales.filter((s) => s.id !== newSale.id && s.id !== json.sale!.id),
                  ]
                : prev.sales,
            }));
          })
          .catch(() => undefined);
      } else if (isFirebaseAdmin) {
        const oid = sanitizeDocId(orderId);
        markLedgerTouched('customerOrders', orderId);
        markLedgerTouched('sales', newSale.id);
        void ensureAndUpdateOrder(
          oid,
          stripUndefinedDeep({
            status: 'Delivered',
            stockDeducted: true,
            deliveredAt: now,
            processedAt: order.processedAt ?? now,
            paymentMethod: paymentType,
            transactionId: resolvedTransactionId,
            senderPhone: resolvedSenderPhone,
            isPaid: dueAmount === 0,
            paymentStatus: dueAmount === 0 ? 'Verified' : order.paymentStatus ?? 'Pending',
            deliveryCharge,
            discount,
            total,
            saleId: newSale.id,
            invoiceNumber: newSale.invoiceNumber,
            updatedBy: deliverActor,
            updatedAt: serverTimestamp(),
          }),
          order
        ).catch((err) => {
          console.error(`Failed to persist delivered order ${oid}:`, err);
          notify('অর্ডার ডেলিভারি ক্লাউডে সেভ করতে সমস্যা হয়েছে। ইন্টারনেট চেক করে আবার চেষ্টা করুন।', 'error');
        });

        const sid = sanitizeDocId(newSale.id);
        void setDoc(
          doc(db, 'sales', sid),
          buildFirestoreSalePayload({ ...newSale, id: sid }, true)
        ).catch((err) => {
          console.error(`Failed to persist sale ${sid}:`, err);
          notify('ইনভয়েস ক্লাউডে সেভ করতে সমস্যা হয়েছে।', 'error');
        });

        updatedOrderProductsMap.forEach((nextProd, prodId) => {
          const pid = sanitizeDocId(prodId);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(nextProd, true),
            buildFirestoreProductPayload(nextProd, false)
          ).catch((err) => console.error(`Failed to update product stock ${pid}:`, err));
        });

        if (changedCustomer) {
          const cid = sanitizeDocId(changedCustomer.id);
          markLedgerTouched('customers', changedCustomer.id);
          void upsertFirestoreDoc(
            doc(db, 'customers', cid),
            buildFirestoreCustomerPayload({ ...changedCustomer, id: cid }, true),
            buildFirestoreCustomerPayload({ ...changedCustomer, id: cid }, false)
          ).catch((err) => console.error(`Failed to update customer ${cid}:`, err));
        }
        syncOwnerWorkspacePatch({
          products: nextProducts,
          sales: nextSalesList.slice(0, 2000),
          customers: updatedCustomers,
          customerOrders: nextOrdersList,
        });
      } else if (ownerSessionUnlockedRef.current) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (ownerPinTokenRef.current) {
          headers.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        void fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/deliver`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            paymentType,
            transactionId: resolvedTransactionId,
            senderPhone: resolvedSenderPhone,
            deliveryCharge,
            discount,
            paidNow: paidAmount,
            notes: options?.notes?.trim(),
            saleId: newSale.id,
            invoiceNumber: newSale.invoiceNumber,
          }),
        })
          .then(async (res) => {
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              order?: CustomerOrder;
              sale?: Sale;
            };
            if (res.ok && json.ok && json.sale) {
              setState((prev) => ({
                ...prev,
                customerOrders: json.order
                  ? (prev.customerOrders ?? []).map((o) => (o.id === orderId ? json.order! : o))
                  : prev.customerOrders,
                sales: [
                  json.sale!,
                  ...prev.sales.filter(
                    (s) => s.id !== newSale.id && s.id !== json.sale!.id
                  ),
                ],
              }));
            }
          })
          .catch(() => undefined);
      }

      if (order.customerPhone) {
        const waHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          waHeaders.Authorization = `Bearer ${staffTokenRef.current}`;
        } else if (ownerPinTokenRef.current) {
          waHeaders.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        const productSummary = order.items
          .map((it) => `${it.productName} × ${it.quantity}`)
          .join(', ');
        void (async () => {
          if (!waHeaders.Authorization && isFirebaseAdminRef.current && auth.currentUser) {
            const idToken = await auth.currentUser.getIdToken().catch(() => '');
            if (idToken) waHeaders.Authorization = `Bearer ${idToken}`;
          }
          await fetch('/api/orders/whatsapp-notify', {
            method: 'POST',
            credentials: 'include',
            keepalive: true,
            headers: waHeaders,
            body: JSON.stringify({
              orderNumber: order.orderNumber,
              customerName: order.customerName,
              customerPhone: order.customerPhone,
              productSummary,
              total: newSale.total,
              status: 'Delivered',
              courierName: order.courierName,
            }),
          });
        })().catch(() => undefined);
      }

      markOrderNotificationRead(orderId);
      notify(
        isStaffMode
          ? `Order ${order.orderNumber} delivered! Stock updated & Invoice ${newSale.invoiceNumber} created.`
          : `Order ${order.orderNumber} delivered! Stock finalized & Invoice ${newSale.invoiceNumber} added to Account Ledger.`
      );
      return { ok: true, sale: newSale };
    },
    [
      isFirebaseAdmin,
      staffUser,
      accountRole,
      firebaseUser,
      markProductTouched,
      markLedgerTouched,
      staffSignOut,
      applySanitizedStaffWorkspace,
      syncOwnerWorkspacePatch,
      notify,
      markOrderNotificationRead,
    ]
  );

  const updateOrderStatus = useCallback(
    (
      orderId: string,
      status: OrderStatus,
      meta?: { phoneConfirmed?: boolean; phoneConfirmedAt?: string; courierName?: string }
    ): { ok: true; sale?: Sale } | { ok: false; error: string } => {
      if (accountRoleRef.current === 'Viewer' || accountRoleRef.current === 'Editor') {
        const msg = `${accountRoleRef.current} role cannot change order status.`;
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('orders')) {
        const msg = 'Orders permission required.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
      if (status === 'Delivered') {
        return deliverCustomerOrder(orderId);
      }
      const now = new Date().toISOString();
      const target = customerOrdersRef.current.find((o) => o.id === orderId);
      const isAdminActor = isFirebaseAdminRef.current || accountRoleRef.current === 'Owner';
      if (
        meta?.courierName !== undefined &&
        target?.courierName &&
        target.courierName.trim() !== meta.courierName.trim().slice(0, 120) &&
        !isAdminActor
      ) {
        const msg = 'Only Admin can change the courier service after selection.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
      const nextProcessedAt =
        status === 'Processing' || status === 'Out for Delivery'
          ? target?.processedAt ?? now
          : target?.processedAt;

      const statusActor: AuditActor = staffUser
        ? {
            id: staffUser.id,
            name: staffUser.name,
            role: accountRole === 'Owner' ? 'owner' : 'staff',
            accountRole,
            phone: staffUser.phone,
            at: now,
          }
        : {
            ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
            name:
              firebaseUser?.displayName?.trim() ||
              firebaseUser?.email?.split('@')[0] ||
              'Owner',
            role: 'owner',
            accountRole: 'Owner',
            ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
            at: now,
          };

      const stockDeltas = new Map<string, number>();
      let nextStockDeducted = target?.stockDeducted;
      if (status === 'Cancelled' && target && target.status !== 'Cancelled' && target.status !== 'Delivered') {
        if (target.stockDeducted === true) {
          for (const item of target.items) {
            stockDeltas.set(item.productId, (stockDeltas.get(item.productId) ?? 0) + item.quantity);
          }
          nextStockDeducted = false;
        } else {
          const legacyPreMap = isFirebaseAdmin
            ? cloudPreDeductedOrderQtyRef.current.get(orderId)
            : localPreDeductedOrderQtyRef.current.get(orderId);
          if (legacyPreMap && legacyPreMap.size > 0) {
            legacyPreMap.forEach((qty, pid) => {
              stockDeltas.set(pid, (stockDeltas.get(pid) ?? 0) + qty);
            });
          }
          nextStockDeducted = false;
        }
        cloudPreDeductedOrderQtyRef.current.delete(orderId);
        localPreDeductedOrderQtyRef.current.delete(orderId);
      } else if (target && target.status === 'Cancelled' && status !== 'Cancelled' && target.stockDeducted !== true) {
        for (const item of target.items) {
          stockDeltas.set(item.productId, (stockDeltas.get(item.productId) ?? 0) - item.quantity);
        }
        nextStockDeducted = true;
      }

      const changedProductsMap = new Map<string, Product>();
      let nextProductsList = productsRef.current;
      if (stockDeltas.size > 0) {
        stockDeltas.forEach((delta, pid) => {
          if (delta !== 0) markProductTouched(pid);
        });
        nextProductsList = productsRef.current.map((p) => {
          const delta = stockDeltas.get(p.id);
          if (!delta) return p;
          const updatedP: Product = {
            ...p,
            stock: Math.max(0, p.stock + delta),
            updatedAt: now,
          };
          changedProductsMap.set(p.id, updatedP);
          return updatedP;
        });
        productsRef.current = nextProductsList;
      }

      const updatedOrder: CustomerOrder | undefined = target
        ? {
            ...target,
            status,
            ...(nextStockDeducted !== undefined ? { stockDeducted: nextStockDeducted } : {}),
            ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
            ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
            ...(meta?.courierName !== undefined
              ? { courierName: meta.courierName.trim().slice(0, 120) || undefined }
              : {}),
            processedAt: nextProcessedAt,
            updatedBy: statusActor,
          }
        : undefined;

      const nextOrdersList = customerOrdersRef.current.map((o) =>
        o.id === orderId && updatedOrder ? updatedOrder : o
      );
      customerOrdersRef.current = nextOrdersList;
      markLedgerTouched('customerOrders', orderId);

      setState((prev) => ({
        ...prev,
        ...(stockDeltas.size > 0
          ? {
              products: prev.products.map((p) => {
                const delta = stockDeltas.get(p.id);
                if (!delta) return p;
                return {
                  ...p,
                  stock: Math.max(0, p.stock + delta),
                  updatedAt: now,
                };
              }),
            }
          : {}),
        customerOrders: (prev.customerOrders ?? []).map((o) =>
          o.id === orderId
            ? {
                ...o,
                status,
                ...(nextStockDeducted !== undefined ? { stockDeducted: nextStockDeducted } : {}),
                ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
                ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
                ...(meta?.courierName !== undefined
                  ? { courierName: meta.courierName.trim().slice(0, 120) || undefined }
                  : {}),
                processedAt: nextProcessedAt,
                updatedBy: statusActor,
              }
            : o
        ),
      }));

      if (updatedOrder && updatedOrder.customerPhone && status !== 'Pending') {
        const waHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          waHeaders.Authorization = `Bearer ${staffTokenRef.current}`;
        } else if (ownerPinTokenRef.current) {
          waHeaders.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        const productSummary = updatedOrder.items
          .map((it) => `${it.productName} × ${it.quantity}`)
          .join(', ');
        void (async () => {
          if (!waHeaders.Authorization && isFirebaseAdminRef.current && auth.currentUser) {
            const idToken = await auth.currentUser.getIdToken().catch(() => '');
            if (idToken) waHeaders.Authorization = `Bearer ${idToken}`;
          }
          await fetch('/api/orders/whatsapp-notify', {
            method: 'POST',
            credentials: 'include',
            keepalive: true,
            headers: waHeaders,
            body: JSON.stringify({
              orderNumber: updatedOrder.orderNumber,
              customerName: updatedOrder.customerName,
              customerPhone: updatedOrder.customerPhone,
              productSummary,
              total: updatedOrder.total,
              status: updatedOrder.status,
              courierName: updatedOrder.courierName,
            }),
          });
        })().catch(() => undefined);
      }

      if (updatedOrder && typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel('best_laptop_bd_sync');
          ch.postMessage({ sender: tabIdRef.current, type: 'order-updated', order: updatedOrder });
          ch.close();
        } catch {
          // ignore
        }
      }

      if (staffUser) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          headers.Authorization = `Bearer ${staffTokenRef.current}`;
        }
        void fetch(`/api/staff/orders/${encodeURIComponent(orderId)}/status`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            status,
            ...(meta?.courierName !== undefined
              ? { courierName: meta.courierName.trim().slice(0, 120) }
              : {}),
          }),
        })
          .then(async (res) => {
            if (res.status === 401) {
              staffSignOut();
              notify('Session ended. Please log in again.', 'error');
              return;
            }
            if (res.status === 403) {
              const errJson = (await res.json().catch(() => ({}))) as { error?: string };
              if (/deactivated|revoked|expired/i.test(errJson.error || '')) {
                staffSignOut();
              }
              notify(errJson.error || 'Your role is not allowed to change order status.', 'error');
              return;
            }
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              order?: CustomerOrder;
              products?: Product[];
            };
            if (res.ok && json.ok) {
              if (Array.isArray(json.products)) {
                applySanitizedStaffWorkspace({ products: json.products });
              }
              if (json.order) {
                setState((prev) => ({
                  ...prev,
                  customerOrders: (prev.customerOrders ?? []).map((o) =>
                    o.id === orderId ? json.order! : o
                  ),
                }));
              }
            }
          })
          .catch(() => undefined);
      } else if (isFirebaseAdmin) {
        const oid = sanitizeDocId(orderId);
        void ensureAndUpdateOrder(
          oid,
          stripUndefinedDeep({
            status,
            ...(nextStockDeducted !== undefined ? { stockDeducted: nextStockDeducted } : {}),
            ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
            ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
            ...(meta?.courierName !== undefined
              ? { courierName: meta.courierName.trim().slice(0, 120) || undefined }
              : {}),
            processedAt: nextProcessedAt,
            updatedBy: statusActor,
            updatedAt: serverTimestamp(),
          }),
          target
        ).catch((err) => {
          console.error(`Failed to persist order update ${oid}:`, err);
          notify('অর্ডার আপডেট ক্লাউডে সেভ হয়নি। ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।', 'error');
        });

        changedProductsMap.forEach((nextProd, prodId) => {
          const pid = sanitizeDocId(prodId);
          void upsertFirestoreDoc(
            doc(db, 'products', pid),
            buildFirestoreProductPayload(nextProd, true),
            buildFirestoreProductPayload(nextProd, false)
          ).catch((err) => console.error(`Failed to update product stock ${pid}:`, err));
        });
        syncOwnerWorkspacePatch({
          ...(changedProductsMap.size > 0 ? { products: nextProductsList } : {}),
          customerOrders: nextOrdersList,
        });
      } else if (ownerSessionUnlockedRef.current) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (ownerPinTokenRef.current) {
          headers.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        void fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/status`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            status,
            ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
            ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
            ...(meta?.courierName !== undefined
              ? { courierName: meta.courierName.trim().slice(0, 120) }
              : {}),
          }),
        })
          .then(async (res) => {
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              order?: CustomerOrder;
              products?: Product[];
            };
            if (res.ok && json.ok) {
              if (Array.isArray(json.products)) {
                setState((prev) => {
                  const mergedProds = mergeIncomingProductsNonDestructive(
                    prev.products,
                    json.products!
                  );
                  productsRef.current = mergedProds;
                  return {
                    ...prev,
                    products: mergedProds,
                    customerOrders: json.order
                      ? (prev.customerOrders ?? []).map((o) =>
                          o.id === orderId ? json.order! : o
                        )
                      : prev.customerOrders,
                  };
                });
              } else if (json.order) {
                setState((prev) => ({
                  ...prev,
                  customerOrders: (prev.customerOrders ?? []).map((o) =>
                    o.id === orderId ? json.order! : o
                  ),
                }));
              }
            }
          })
          .catch(() => undefined);
      }

      if (status === 'Cancelled') {
        markOrderNotificationRead(orderId);
      }
      notify(`Order status updated to ${status}`, 'info');
      return { ok: true };
    },
    [
      deliverCustomerOrder,
      isFirebaseAdmin,
      staffUser,
      accountRole,
      firebaseUser,
      markProductTouched,
      markLedgerTouched,
      staffSignOut,
      applySanitizedStaffWorkspace,
      mergeIncomingProductsNonDestructive,
      syncOwnerWorkspacePatch,
      notify,
      markOrderNotificationRead,
    ]
  );

  const updateOrderDetails = useCallback(
    (orderId: string, updates: UpdateOrderDetailsInput) => {
      if (
        accountRoleRef.current === 'Viewer' ||
        accountRoleRef.current === 'Editor' ||
        accountRoleRef.current === 'Sales Staff'
      ) {
        notify(
          accountRoleRef.current === 'Sales Staff'
            ? 'Sales Staff can view orders and change order status only.'
            : `${accountRoleRef.current} role cannot modify order payment details.`,
          'error'
        );
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('orders')) {
        notify('Orders permission required.', 'error');
        return;
      }
      const target = customerOrdersRef.current.find((o) => o.id === orderId);
      if (!target) return;

      const now = new Date().toISOString();
      const detailsActor: AuditActor = staffUser
        ? {
            id: staffUser.id,
            name: staffUser.name,
            role: accountRole === 'Owner' ? 'owner' : 'staff',
            accountRole,
            phone: staffUser.phone,
            at: now,
          }
        : {
            ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
            name:
              firebaseUser?.displayName?.trim() ||
              firebaseUser?.email?.split('@')[0] ||
              'Owner',
            role: 'owner',
            accountRole: 'Owner',
            ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
            at: now,
          };

      const itemsSubtotal = target.items.reduce((s, it) => s + it.lineTotal, 0);
      const baseSubtotal = target.subtotal ?? itemsSubtotal;
      const nextDelivery =
        updates.deliveryCharge !== undefined
          ? Math.max(0, Math.round(updates.deliveryCharge))
          : target.deliveryCharge ?? 0;
      const nextDiscount =
        updates.discount !== undefined
          ? Math.min(baseSubtotal, Math.max(0, Math.round(updates.discount)))
          : target.discount ?? 0;
      const nextTotal = Math.max(0, baseSubtotal - nextDiscount + nextDelivery);
      const nextPaymentMethod = updates.paymentMethod ?? target.paymentMethod ?? 'Cash';
      const nextTransactionId =
        updates.transactionId !== undefined
          ? updates.transactionId.trim().slice(0, 120)
          : target.transactionId;
      const nextSenderPhone =
        updates.senderPhone !== undefined
          ? updates.senderPhone.trim().slice(0, 40)
          : target.senderPhone;
      const nextNotes =
        updates.notes !== undefined ? updates.notes.trim().slice(0, 1000) : target.notes;

      const updatedOrder: CustomerOrder = {
        ...target,
        paymentMethod: nextPaymentMethod,
        transactionId: nextTransactionId || undefined,
        senderPhone: nextSenderPhone || undefined,
        deliveryCharge: nextDelivery,
        discount: nextDiscount > 0 ? nextDiscount : undefined,
        total: nextTotal,
        notes: nextNotes || undefined,
        updatedBy: detailsActor,
      };
      const nextOrdersList = customerOrdersRef.current.map((o) =>
        o.id === orderId ? updatedOrder : o
      );
      customerOrdersRef.current = nextOrdersList;

      setState((prev) => ({
        ...prev,
        customerOrders: (prev.customerOrders ?? []).map((o) =>
          o.id === orderId ? updatedOrder : o
        ),
      }));

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel('best_laptop_bd_sync');
          ch.postMessage({ sender: tabIdRef.current, type: 'order-updated', order: updatedOrder });
          ch.close();
        } catch {
          // ignore
        }
      }

      if (staffUser) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          headers.Authorization = `Bearer ${staffTokenRef.current}`;
        }
        void fetch(`/api/staff/orders/${encodeURIComponent(orderId)}/details`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            paymentMethod: nextPaymentMethod,
            transactionId: nextTransactionId || '',
            senderPhone: nextSenderPhone || '',
            deliveryCharge: nextDelivery,
            discount: nextDiscount,
            notes: nextNotes || '',
          }),
        })
          .then(async (res) => {
            if (res.status === 401) {
              staffSignOut();
              notify('Session ended. Please log in again.', 'error');
              return;
            }
            if (res.status === 403) {
              const errJson = (await res.json().catch(() => ({}))) as { error?: string };
              if (/deactivated|revoked|expired/i.test(errJson.error || '')) {
                staffSignOut();
              }
              notify(errJson.error || 'Your role is not allowed to edit order payment details.', 'error');
            }
          })
          .catch(() => undefined);
      } else if (isFirebaseAdmin) {
        const oid = sanitizeDocId(orderId);
        void ensureAndUpdateOrder(
          oid,
          stripUndefinedDeep({
            paymentMethod: nextPaymentMethod,
            transactionId: nextTransactionId || '',
            senderPhone: nextSenderPhone || '',
            deliveryCharge: nextDelivery,
            discount: nextDiscount,
            total: nextTotal,
            notes: nextNotes || '',
            updatedBy: detailsActor,
            updatedAt: serverTimestamp(),
          }),
          target
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `orders/${oid}`));
        syncOwnerWorkspacePatch({ customerOrders: nextOrdersList });
      } else if (ownerSessionUnlockedRef.current) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (ownerPinTokenRef.current) {
          headers.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        void fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/details`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({
            paymentMethod: nextPaymentMethod,
            transactionId: nextTransactionId || '',
            senderPhone: nextSenderPhone || '',
            deliveryCharge: nextDelivery,
            discount: nextDiscount,
            notes: nextNotes || '',
          }),
        }).catch(() => undefined);
      }

      notify('Order details saved');
    },
    [isFirebaseAdmin, staffUser, accountRole, firebaseUser, staffSignOut, syncOwnerWorkspacePatch, notify]
  );

  const handleOrderPaymentVerification = useCallback(
    (orderId: string, nextStatus: 'Verified' | 'Rejected') => {
      if (accountRoleRef.current !== 'Owner' && accountRoleRef.current !== 'Manager') {
        notify('Only Owner and Manager roles can verify or reject payments.', 'error');
        return;
      }
      if (staffUserRef.current && !staffAllowedTabsRef.current.includes('payments')) {
        notify('Payments permission required.', 'error');
        return;
      }
      const target = customerOrdersRef.current.find((o) => o.id === orderId);
      if (!target) {
        notify('Order not found.', 'error');
        return;
      }

      const now = new Date().toISOString();
      const actor: AuditActor = staffUser
        ? {
            id: staffUser.id,
            name: staffUser.name,
            role: accountRole === 'Owner' ? 'owner' : 'staff',
            accountRole,
            phone: staffUser.phone,
            at: now,
          }
        : {
            ...(firebaseUser?.uid ? { uid: sanitizeDocId(firebaseUser.uid) } : {}),
            name:
              firebaseUser?.displayName?.trim() ||
              firebaseUser?.email?.split('@')[0] ||
              'Owner',
            role: 'owner',
            accountRole: 'Owner',
            ...(firebaseUser?.email ? { email: firebaseUser.email } : {}),
            at: now,
          };

      const isVerified = nextStatus === 'Verified';
      const updatedOrder: CustomerOrder = {
        ...target,
        paymentStatus: nextStatus,
        isPaid: isVerified,
        paymentVerifiedAt: isVerified ? now : undefined,
        paymentRejectedAt: isVerified ? undefined : now,
        paymentVerifiedBy: actor.name,
        updatedBy: actor,
      };
      const nextOrdersList = customerOrdersRef.current.map((o) =>
        o.id === orderId ? updatedOrder : o
      );
      customerOrdersRef.current = nextOrdersList;

      setState((prev) => ({
        ...prev,
        customerOrders: (prev.customerOrders ?? []).map((o) =>
          o.id === orderId ? updatedOrder : o
        ),
        sales:
          isVerified && target.saleId
            ? prev.sales.map((s) =>
                s.id === target.saleId && s.dueAmount > 0
                  ? { ...s, paidAmount: s.total, dueAmount: 0, updatedBy: actor }
                  : s
              )
            : prev.sales,
      }));

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel('best_laptop_bd_sync');
          ch.postMessage({ sender: tabIdRef.current, type: 'order-updated', order: updatedOrder });
          ch.close();
        } catch {
          // ignore
        }
      }

      if (staffUser) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (staffTokenRef.current) {
          headers.Authorization = `Bearer ${staffTokenRef.current}`;
        }
        void fetch(`/api/staff/orders/${encodeURIComponent(orderId)}/payment-status`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({ paymentStatus: nextStatus }),
        })
          .then(async (res) => {
            if (res.status === 401) {
              staffSignOut();
              notify('Session ended. Please log in again.', 'error');
              return;
            }
            if (res.status === 403) {
              const errJson = (await res.json().catch(() => ({}))) as { error?: string };
              notify(errJson.error || 'Only Owner and Manager roles can verify or reject payments.', 'error');
            }
          })
          .catch(() => undefined);
      } else if (isFirebaseAdmin) {
        const oid = sanitizeDocId(orderId);
        void ensureAndUpdateOrder(
          oid,
          stripUndefinedDeep({
            paymentStatus: nextStatus,
            isPaid: isVerified,
            paymentVerifiedAt: isVerified ? now : deleteField(),
            paymentRejectedAt: isVerified ? deleteField() : now,
            paymentVerifiedBy: actor.name,
            updatedBy: actor,
            updatedAt: serverTimestamp(),
          }),
          target
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `orders/${oid}`));
        syncOwnerWorkspacePatch({ customerOrders: nextOrdersList });
      } else if (ownerSessionUnlockedRef.current) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BestLaptopBD',
        };
        if (ownerPinTokenRef.current) {
          headers.Authorization = `Bearer ${ownerPinTokenRef.current}`;
        }
        void fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/payment-status`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers,
          body: JSON.stringify({ paymentStatus: nextStatus }),
        }).catch(() => undefined);
      }

      if (isVerified) {
        markOrderNotificationRead(orderId);
        notify(`Payment verified for #${target.orderNumber} — order marked as paid.`, 'success');
      } else {
        notify(
          `Payment rejected for #${target.orderNumber}. Please contact ${target.customerName} (${target.customerPhone}).`,
          'error',
          { durationMs: 7000 }
        );
      }
    },
    [
      isFirebaseAdmin,
      staffUser,
      accountRole,
      firebaseUser,
      staffSignOut,
      syncOwnerWorkspacePatch,
      markOrderNotificationRead,
      notify,
    ]
  );

  const verifyOrderPayment = useCallback(
    (orderId: string) => handleOrderPaymentVerification(orderId, 'Verified'),
    [handleOrderPaymentVerification]
  );

  const rejectOrderPayment = useCallback(
    (orderId: string) => handleOrderPaymentVerification(orderId, 'Rejected'),
    [handleOrderPaymentVerification]
  );

  // --- Backup & Restore ---
  const exportBackup = useCallback(() => {
    if (staffUserRef.current) {
      notify('Owner permission required to export store backup.', 'error');
      return;
    }
    const dateStamp = toLocalDateKey(new Date().toISOString());
    const payload = {
      app: 'Best Laptop BD Store Management',
      exportedAt: new Date().toISOString(),
      version: 3,
      data: state,
    };
    downloadJsonFile(payload, `best-laptop-bd-backup-${dateStamp}.json`);
    setLastBackupDate(dateStamp);
    try {
      localStorage.setItem(LAST_BACKUP_DATE_KEY, dateStamp);
    } catch {
      // ignore storage errors
    }
    notify(`Backup JSON exported (${dateStamp})`);
  }, [state, notify]);

  const importBackup = useCallback(
    (rawJson: string): { ok: true } | { ok: false; error: string } => {
      if (staffUserRef.current) {
        return { ok: false, error: 'Owner permission required to import backup.' };
      }
      try {
        const parsed = JSON.parse(rawJson);
        const candidate: Partial<StoreState> = parsed?.data ? parsed.data : parsed;
        if (
          !candidate ||
          !Array.isArray(candidate.products) ||
          !Array.isArray(candidate.sales) ||
          !Array.isArray(candidate.customers) ||
          !Array.isArray(candidate.purchases) ||
          !candidate.settings
        ) {
          return {
            ok: false,
            error: 'Invalid backup JSON format. Please choose a valid Best Laptop BD backup file.',
          };
        }

        const normalizedProds = normalizeProducts(candidate.products);

        const restored: StoreState = {
          products: normalizedProds,
          sales: candidate.sales,
          customers: candidate.customers,
          duePayments: Array.isArray(candidate.duePayments) ? candidate.duePayments : [],
          purchases: candidate.purchases,
          suppliers: Array.isArray(candidate.suppliers) ? candidate.suppliers : [],
          supplierPayments: Array.isArray(candidate.supplierPayments)
            ? candidate.supplierPayments
            : [],
          customerOrders: Array.isArray(candidate.customerOrders)
            ? candidate.customerOrders
            : [],
          combos: Array.isArray(candidate.combos)
            ? candidate.combos
            : createDefaultCombos(),
          coupons: Array.isArray(candidate.coupons)
            ? candidate.coupons
            : createDefaultCoupons(),
          brands: Array.isArray(candidate.brands)
            ? candidate.brands
            : createDefaultBrands(),
          reviews: Array.isArray(candidate.reviews) ? candidate.reviews : [],
          questions: Array.isArray(candidate.questions) ? candidate.questions : [],
          stockRequests: Array.isArray(candidate.stockRequests) ? candidate.stockRequests : [],
          expenses: Array.isArray(candidate.expenses) ? candidate.expenses : [],
          settings: {
            ...createSeedData().settings,
            ...candidate.settings,
          },
          homePage: mergeHomePage(candidate.homePage),
          siteSeo: mergeSiteSeo(candidate.siteSeo),
        };

        for (const key of ALL_CONFIG_TOUCH_KEYS) {
          markConfigTouched(key);
        }
        productsRef.current = restored.products;
        homePageRef.current = restored.homePage;
        siteSeoRef.current = restored.siteSeo;
        settingsRef.current = restored.settings;
        customerOrdersRef.current = restored.customerOrders ?? [];
        customersRef.current = restored.customers;
        salesRef.current = restored.sales;
        duePaymentsRef.current = restored.duePayments;
        purchasesRef.current = restored.purchases;
        suppliersRef.current = restored.suppliers ?? [];
        supplierPaymentsRef.current = restored.supplierPayments ?? [];
        expensesRef.current = restored.expenses ?? [];
        stockRequestsRef.current = restored.stockRequests ?? [];
        reviewsRef.current = restored.reviews ?? [];
        questionsRef.current = restored.questions ?? [];
        brandsRef.current = restored.brands ?? [];
        combosRef.current = restored.combos ?? [];
        couponsRef.current = restored.coupons ?? [];
        setState(restored);
        if ((isFirebaseAdmin || ownerSessionUnlockedRef.current) && !staffUserRef.current) {
          syncOwnerWorkspacePatch({
            products: restored.products,
            sales: restored.sales.slice(0, 2000),
            customers: restored.customers,
            duePayments: restored.duePayments.slice(0, 2000),
            purchases: restored.purchases.slice(0, 2000),
            suppliers: restored.suppliers ?? [],
            supplierPayments: (restored.supplierPayments ?? []).slice(0, 2000),
            customerOrders: restored.customerOrders ?? [],
            combos: restored.combos ?? [],
            coupons: restored.coupons ?? [],
            brands: restored.brands ?? [],
            reviews: (restored.reviews ?? []).slice(0, 300),
            questions: (restored.questions ?? []).slice(0, 300),
            stockRequests: (restored.stockRequests ?? []).slice(0, 200),
            expenses: (restored.expenses ?? []).slice(0, 2000),
            homePage: restored.homePage,
            siteSeo: restored.siteSeo,
            shopMeta: buildServerShopMetaPayload(restored.settings),
          });
        }
        notify('Backup restored successfully!');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON file.' };
      }
    },
    [isFirebaseAdmin, markConfigTouched, syncOwnerWorkspacePatch, notify]
  );

  const resetToSampleData = useCallback(() => {
    if (staffUserRef.current) {
      notify('Owner permission required.', 'error');
      return;
    }
    const fresh = createSeedData();
    setState({ ...fresh, expenses: [], customerOrders: [] });
    clientReservedByProdRef.current.clear();
    localPreDeductedOrderQtyRef.current.clear();
    cloudPreDeductedOrderQtyRef.current.clear();
    setCart([]);
    notify('Store reset to sample products & demo records', 'info');
  }, [notify]);

  return (
    <StoreContext.Provider
      value={{
        state,
        cart,
        addToCart,
        addToCartWithQty,
        addComboToCart,
        updateCartQty,
        updateCartPrice,
        removeFromCart,
        clearCart,
        toasts,
        dismissToast,
        notify,
        orderNotifications,
        unreadOrderCount,
        orderSoundEnabled,
        setOrderSoundEnabled,
        markOrderNotificationRead,
        markAllOrderNotificationsRead,
        addProduct,
        updateProduct,
        deleteProduct,
        addCombo,
        updateCombo,
        deleteCombo,
        addProductQuestion,
        replyToQuestion,
        moderateQuestion,
        deleteQuestion,
        addProductReview,
        moderateReview,
        deleteReview,
        addBrand,
        updateBrand,
        deleteBrand,
        addStockRequest,
        markStockRequestNotified,
        deleteStockRequest,
        restockedNotification,
        dismissRestockedNotification,
        createSale,
        placeCustomerOrder,
        placeCustomerOrderAsync,
        updateOrderStatus,
        updateOrderDetails,
        deliverCustomerOrder,
        addPurchase,
        addMultiPurchase,
        addNewProductToStock,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        recordSupplierPayment,
        addExpense,
        updateExpense,
        deleteExpense,
        addCustomer,
        updateCustomer,
        recordDuePayment,
        addCoupon,
        updateCoupon,
        deleteCoupon,
        validateCouponCode,
        updateSettings,
        updatePaymentConfig,
        verifyOrderPayment,
        rejectOrderPayment,
        updateHomePage,
        resetHomePage,
        updateSiteSeo,
        exportBackup,
        importBackup,
        resetToSampleData,
        lastBackupDate,
        backupNeededToday,
        backupReminderDismissedToday,
        dismissBackupReminderToday,
        firebaseUser,
        authReady,
        isFirebaseAdmin,
        cloudSynced,
        ownerSessionUnlocked,
        sessionRestoreReady,
        ownerPinUnlock,
        ownerSetupPin,
        unlockOwnerWithFirebase,
        ownerPinLock,
        customerProfile,
        customerProfileLoading,
        customerSignInEmail,
        customerRegisterEmail,
        customerSignInGoogle,
        customerResetPassword,
        customerUpdatePassword,
        customerSaveProfile,
        customerCheckUsername,
        customerClaimUsername,
        customerSignOut,
        adminSignInEmail,
        adminRegisterEmail,
        adminSignInGoogle,
        adminSendVerification,
        adminResetPassword,
        adminReloadUser,
        adminSignOut,
        syncLocalDataToCloud,
        adminRole,
        accountRole,
        isReadOnly,
        isEditorOnly,
        isSalesStaffOnly,
        staffUser,
        staffAllowedTabs,
        staffHasTab,
        canViewFinancials,
        getOwnerAuthHeader,
        getApiAuthHeader,
        staffSignIn,
        staffSignOut,
        currentActor,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
