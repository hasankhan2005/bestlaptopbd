import { useCallback, Suspense, lazy, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Package,
  ShieldAlert,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext';
import { createDefaultSiteSeoConfig } from './data/seedData';
import { AccountInvitePrefill, Layout } from './components/Layout';
import { AccountLedgerSubTab } from './components/AccountLedgerView';
import { StorefrontView } from './components/StorefrontView';
import { CategoryPageView } from './components/CategoryPageView';
import { ProductDetailView } from './components/ProductDetailView';
import { ServicingCenterView } from './components/ServicingCenterView';
import { ShoppingCartView } from './components/ShoppingCartView';
import { CheckoutView } from './components/CheckoutView';
import { InvoiceModal } from './components/InvoiceModal';
import { AdminPageSkeleton } from './components/OptimizedImage';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  buildProductJsonLd,
  buildProductOgMetadata,
  buildProductShareUrl,
  findProductByUrlKey,
} from './utils/productShare';
import { getDefaultLandingTab } from './utils/accountPermissions';
import { AdminRole, NavTab, ProductCategory, Sale, StaffAccountPublic } from './types/store';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const AccountLedgerView = lazy(() =>
  import('./components/AccountLedgerView').then((m) => ({
    default: m.AccountLedgerView,
  }))
);
const ProductsView = lazy(() =>
  import('./components/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const PosView = lazy(() =>
  import('./components/PosView').then((m) => ({ default: m.PosView }))
);
const PurchasesView = lazy(() =>
  import('./components/PurchasesView').then((m) => ({ default: m.PurchasesView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const HomePageEditorView = lazy(() =>
  import('./components/HomePageEditorView').then((m) => ({
    default: m.HomePageEditorView,
  }))
);
const SeoPanelView = lazy(() =>
  import('./components/SeoPanelView').then((m) => ({ default: m.SeoPanelView }))
);
const SocialInboxView = lazy(() =>
  import('./components/SocialInboxView').then((m) => ({
    default: m.SocialInboxView,
  }))
);
const CouponsView = lazy(() =>
  import('./components/CouponsView').then((m) => ({ default: m.CouponsView }))
);
const CategoriesBrandsView = lazy(() =>
  import('./components/CategoriesBrandsView').then((m) => ({
    default: m.CategoriesBrandsView,
  }))
);
const ReviewsApprovalView = lazy(() =>
  import('./components/ReviewsApprovalView').then((m) => ({
    default: m.ReviewsApprovalView,
  }))
);
const QuestionsApprovalView = lazy(() =>
  import('./components/QuestionsApprovalView').then((m) => ({
    default: m.QuestionsApprovalView,
  }))
);
const CombosView = lazy(() =>
  import('./components/CombosView').then((m) => ({ default: m.CombosView }))
);
const StockRequestsView = lazy(() =>
  import('./components/StockRequestsView').then((m) => ({
    default: m.StockRequestsView,
  }))
);
const StaffAccountsView = lazy(() =>
  import('./components/StaffAccountsView').then((m) => ({
    default: m.StaffAccountsView,
  }))
);
const ExpensesView = lazy(() =>
  import('./components/ExpensesView').then((m) => ({
    default: m.ExpensesView,
  }))
);
const DailyClosingReportView = lazy(() =>
  import('./components/DailyClosingReportView').then((m) => ({
    default: m.DailyClosingReportView,
  }))
);
const PaymentsView = lazy(() =>
  import('./components/PaymentsView').then((m) => ({
    default: m.PaymentsView,
  }))
);

const ADMIN_ONLY_TABS: NavTab[] = [
  'dashboard',
  'account-ledger',
  'pos',
  'products',
  'orders',
  'payments',
  'categories-brands',
  'combos',
  'customers',
  'stock-requests',
  'reviews',
  'questions',
  'purchases',
  'expenses',
  'daily-closing',
  'coupons',
  'reports',
  'homepage-editor',
  'seo',
  'social-inbox',
  'settings',
  'staff-accounts',
];

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMetaTag(attr: 'name' | 'property', key: string) {
  const el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (el) el.remove();
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(payload: Record<string, unknown>) {
  let el = document.getElementById('app-jsonld') as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = 'app-jsonld';
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(payload);
}

function removeJsonLd() {
  const el = document.getElementById('app-jsonld');
  if (el) el.remove();
}

function removeElementById(id: string) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function extractGoogleVerificationToken(raw?: string): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  const match = val.match(/content\s*=\s*["']([^"']+)["']/i);
  if (match && match[1]) return match[1].trim();
  return val;
}

function upsertFavicon(href: string) {
  let el = document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = 'icon';
    document.head.appendChild(el);
  }
  el.href = href;
}

const APP_BASE_PREFIX = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

function stripAppBase(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (!APP_BASE_PREFIX) return clean;
  if (clean.toLowerCase() === APP_BASE_PREFIX.toLowerCase()) return '/';
  if (clean.toLowerCase().startsWith(`${APP_BASE_PREFIX.toLowerCase()}/`)) {
    return clean.slice(APP_BASE_PREFIX.length) || '/';
  }
  return clean;
}

function appRouteUrl(pathAndQuery: string): string {
  if (!APP_BASE_PREFIX) return pathAndQuery;
  if (pathAndQuery === '/') return `${APP_BASE_PREFIX}/`;
  if (pathAndQuery.startsWith('/?')) return `${APP_BASE_PREFIX}/${pathAndQuery.slice(1)}`;
  return `${APP_BASE_PREFIX}${pathAndQuery.startsWith('/') ? '' : '/'}${pathAndQuery}`;
}

function extractProductKeyFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryProduct = params.get('product')?.trim();
  if (queryProduct) return queryProduct;
  const match = stripAppBase(window.location.pathname).match(/^\/product\/([^/]+)\/?$/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return null;
}

function extractAdminTabFromLocation(): {
  isAdminUrl: boolean;
  requestedTab: NavTab | null;
} {
  if (typeof window === 'undefined') {
    return { isAdminUrl: false, requestedTab: null };
  }
  const params = new URLSearchParams(window.location.search);
  const tabParam = (params.get('tab') || '').trim().toLowerCase() as NavTab | 'admin' | '';
  if (tabParam === 'admin') {
    return { isAdminUrl: true, requestedTab: null };
  }
  if (tabParam && ADMIN_ONLY_TABS.includes(tabParam as NavTab)) {
    return { isAdminUrl: true, requestedTab: tabParam as NavTab };
  }
  const cleanPath = stripAppBase(window.location.pathname).toLowerCase() || '/';
  if (cleanPath === '/admin') {
    return { isAdminUrl: true, requestedTab: null };
  }
  const pathAliases: Record<string, NavTab> = {
    '/dashboard': 'dashboard',
    '/account-ledger': 'account-ledger',
    '/ledger': 'account-ledger',
    '/pos': 'pos',
    '/products': 'products',
    '/orders': 'orders',
    '/payments': 'payments',
    '/categories-brands': 'categories-brands',
    '/combos': 'combos',
    '/customers': 'customers',
    '/stock-requests': 'stock-requests',
    '/reviews': 'reviews',
    '/questions': 'questions',
    '/purchases': 'purchases',
    '/suppliers': 'purchases',
    '/expenses': 'expenses',
    '/daily-closing': 'daily-closing',
    '/closing-report': 'daily-closing',
    '/coupons': 'coupons',
    '/reports': 'reports',
    '/homepage-editor': 'homepage-editor',
    '/seo': 'seo',
    '/seo-marketing': 'seo',
    '/social-inbox': 'social-inbox',
    '/inbox': 'social-inbox',
    '/messages': 'social-inbox',
    '/settings': 'settings',
    '/staff-accounts': 'staff-accounts',
    '/users-roles': 'staff-accounts',
    '/users': 'staff-accounts',
    '/account-maneg': 'staff-accounts',
    '/account-manage': 'staff-accounts',
    '/staff': 'staff-accounts',
  };
  const stripped = cleanPath.startsWith('/admin/')
    ? cleanPath.slice('/admin'.length)
    : cleanPath;
  const matched = pathAliases[stripped];
  if (matched) {
    return { isAdminUrl: true, requestedTab: matched };
  }
  if (cleanPath.startsWith('/admin/')) {
    return { isAdminUrl: true, requestedTab: null };
  }
  return { isAdminUrl: false, requestedTab: null };
}

function isServicingCenterLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = stripAppBase(window.location.pathname).toLowerCase() || '/';
  if (cleanPath === '/servicing-center') return true;
  const params = new URLSearchParams(window.location.search);
  return (params.get('page') || '').trim().toLowerCase() === 'servicing-center';
}

const ADMIN_ACTIVE_TAB_KEY = 'best_laptop_bd_admin_active_tab_v1';

function readSavedAdminTab(): NavTab | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_ACTIVE_TAB_KEY) as NavTab | null;
    if (raw && ADMIN_ONLY_TABS.includes(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function StoreAppShell() {
  const {
    state,
    adminRole,
    staffUser,
    staffAllowedTabs,
    staffHasTab,
    staffSignOut,
    adminSignOut,
    ownerSessionUnlocked,
    sessionRestoreReady,
    ownerPinLock,
    notify,
  } = useStore();
  const initialUrlProductKey = extractProductKeyFromLocation();
  const initialMatchedProduct = initialUrlProductKey
    ? findProductByUrlKey(state.products, initialUrlProductKey)
    : undefined;
  const [initialAdminEntry] = useState(() => extractAdminTabFromLocation());
  const isAdminEntryUrl = initialAdminEntry.isAdminUrl;

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    const savedTab = readSavedAdminTab();
    if (initialAdminEntry.isAdminUrl) {
      return initialAdminEntry.requestedTab ?? savedTab ?? 'dashboard';
    }
    if (savedTab) {
      return savedTab;
    }
    if (isServicingCenterLocation()) return 'servicing-center';
    if (initialMatchedProduct) return 'product-detail';
    return 'storefront';
  });
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [featuredTag, setFeaturedTag] = useState<string>('');
  const [featuredTags, setFeaturedTags] = useState<string[]>([]);
  const [categoryPageLabel, setCategoryPageLabel] = useState<string>('Laptop');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() =>
    initialMatchedProduct ? initialMatchedProduct.id : null
  );
  const [pendingUrlProductKey, setPendingUrlProductKey] = useState<string | null>(() =>
    initialUrlProductKey && !initialMatchedProduct ? initialUrlProductKey : null
  );
  const [activeInvoice, setActiveInvoice] = useState<Sale | null>(null);
  const [autoDownloadInvoice, setAutoDownloadInvoice] = useState(false);
  const [invitePrefill, setInvitePrefill] = useState<AccountInvitePrefill | null>(null);
  const [trackingOrderNumber, setTrackingOrderNumber] = useState<string | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingData, setTrackingData] = useState<{
    orderNumber: string;
    status: 'Pending' | 'Processing' | 'Out for Delivery' | 'Delivered' | 'Cancelled';
    courierName?: string;
    date: string;
    processedAt?: string;
    deliveredAt?: string;
    total: number;
    items: Array<{ productName: string; quantity: number }>;
  } | null>(null);

  const adminUnlocked = Boolean(staffUser) || ownerSessionUnlocked;

  const [customerCartOpen, setCustomerCartOpen] = useState(false);
  const [adminModalTrigger, setAdminModalTrigger] = useState(0);
  const [customerAccountModalTrigger, setCustomerAccountModalTrigger] = useState(0);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const defaultStaffTab = getDefaultLandingTab(staffAllowedTabs);

  const canAccessAdminTab = useCallback(
    (tab: NavTab, role: AdminRole = adminRole) => {
      if (!ADMIN_ONLY_TABS.includes(tab)) return true;
      if (role === 'owner') return true;
      return tab !== 'staff-accounts' && staffHasTab(tab);
    },
    [adminRole, staffHasTab]
  );

  const isCurrentTabLockedToAdmin = useCallback(() => {
    if (!adminUnlocked) return false;
    return ADMIN_ONLY_TABS.includes(activeTab) || readSavedAdminTab() !== null;
  }, [adminUnlocked, activeTab]);

  // Resolve direct account login link (?account=<inviteCode>) without putting credentials in URL.
  // Always open the invited login modal even if Owner or another account is currently active so switching/testing works reliably.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('account') || '').trim();
    if (!code) return;
    let active = true;
    void fetch(`/api/staff/invite/${encodeURIComponent(code)}`)
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          invite?: AccountInvitePrefill;
          error?: string;
        } | null;
        return { ok: res.ok, json };
      })
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json?.ok && json.invite) {
          setInvitePrefill(json.invite);
        } else {
          notify(
            json?.error ||
              'This account login link is invalid or inactive. Generate a new link from Users & Roles.',
            'error'
          );
          const u = new URL(window.location.href);
          u.searchParams.delete('account');
          window.history.replaceState({}, '', u.pathname + (u.search || ''));
        }
      })
      .catch(() => {
        if (!active) return;
        notify('Could not verify this account login link. Please try again.', 'error');
      });
    return () => {
      active = false;
    };
  }, [notify]);

  // Resolve public order tracking link (?track=<orderNumber>) without exposing customer PII
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const readTrackParam = () => {
      const params = new URLSearchParams(window.location.search);
      const raw = (params.get('track') || '').trim().toUpperCase();
      setTrackingOrderNumber(raw || null);
    };
    readTrackParam();
    window.addEventListener('popstate', readTrackParam);
    return () => window.removeEventListener('popstate', readTrackParam);
  }, []);

  useEffect(() => {
    if (!trackingOrderNumber) {
      setTrackingData(null);
      setTrackingError(null);
      setTrackingLoading(false);
      return;
    }
    let active = true;
    setTrackingLoading(true);
    setTrackingError(null);

    const buildLocalFallback = () => {
      const matched = (state.customerOrders || []).find(
        (o) => o.orderNumber.toUpperCase() === trackingOrderNumber.toUpperCase()
      );
      if (!matched) return null;
      return {
        orderNumber: matched.orderNumber,
        status: matched.status,
        courierName: matched.courierName,
        date: matched.date,
        processedAt: matched.processedAt,
        deliveredAt: matched.deliveredAt,
        total: matched.total,
        items: matched.items.map((it) => ({
          productName: it.productName,
          quantity: it.quantity,
        })),
      };
    };

    void fetch(`/api/orders/track/${encodeURIComponent(trackingOrderNumber)}`)
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as {
          ok?: boolean;
          order?: {
            orderNumber: string;
            status: 'Pending' | 'Processing' | 'Out for Delivery' | 'Delivered' | 'Cancelled';
            courierName?: string;
            date: string;
            processedAt?: string;
            deliveredAt?: string;
            total: number;
            items: Array<{ productName: string; quantity: number }>;
          };
        };
        return json?.ok && json.order ? json.order : null;
      })
      .then((remote) => {
        if (!active) return;
        const resolved = remote || buildLocalFallback();
        if (resolved) {
          setTrackingData(resolved);
          setTrackingError(null);
        } else {
          setTrackingData(null);
          setTrackingError('Order not found. Please check your Order ID.');
        }
      })
      .catch(() => {
        if (!active) return;
        const fallback = buildLocalFallback();
        if (fallback) {
          setTrackingData(fallback);
          setTrackingError(null);
        } else {
          setTrackingData(null);
          setTrackingError('Unable to load tracking status right now.');
        }
      })
      .finally(() => {
        if (active) setTrackingLoading(false);
      });

    return () => {
      active = false;
    };
  }, [trackingOrderNumber, state.customerOrders]);

  const closeTrackingModal = useCallback(() => {
    setTrackingOrderNumber(null);
    setTrackingData(null);
    setTrackingError(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('track')) {
        url.searchParams.delete('track');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, []);

  // Resolve deep-linked product once Firestore products sync (for newly created products not in initial seed)
  useEffect(() => {
    if (!pendingUrlProductKey || isAdminEntryUrl) return;
    const matched = findProductByUrlKey(state.products, pendingUrlProductKey);
    if (matched) {
      setSelectedProductId(matched.id);
      setActiveTab('product-detail');
      setPendingUrlProductKey(null);
    }
  }, [pendingUrlProductKey, state.products, isAdminEntryUrl]);

  // Sync browser Back/Forward navigation with deep-linked product URLs and protected admin URLs
  useEffect(() => {
    const syncFromLocation = () => {
      const { isAdminUrl, requestedTab } = extractAdminTabFromLocation();

      if (!isAdminUrl && isCurrentTabLockedToAdmin()) {
        const saved = readSavedAdminTab();
        const keepTab: NavTab =
          ADMIN_ONLY_TABS.includes(activeTab) && canAccessAdminTab(activeTab, adminRole)
            ? activeTab
            : saved && canAccessAdminTab(saved, adminRole)
            ? saved
            : adminRole === 'staff'
            ? defaultStaffTab
            : 'dashboard';
        if (ADMIN_ONLY_TABS.includes(keepTab)) {
          setPendingUrlProductKey(null);
          setSelectedProductId(null);
          setActiveTab(keepTab);
          window.history.replaceState({}, '', appRouteUrl(`/?tab=${keepTab}`));
          notify('Admin Panel থেকে Home Page দেখতে নতুন ট্যাব (New Tab) ওপেন করুন।', 'info');
          return;
        }
      }

      const key = extractProductKeyFromLocation();
      if (key) {
        const matched = findProductByUrlKey(state.products, key);
        if (matched) {
          setSelectedProductId(matched.id);
          setActiveTab('product-detail');
          setPendingUrlProductKey(null);
        } else {
          setPendingUrlProductKey(key);
        }
        return;
      }

      if (isAdminUrl) {
        if (!adminUnlocked) {
          setActiveTab('storefront');
          setAdminModalTrigger((n) => n + 1);
          return;
        }
        if (requestedTab) {
          if (!canAccessAdminTab(requestedTab, adminRole)) {
            const fallback = adminRole === 'staff' ? defaultStaffTab : 'dashboard';
            setActiveTab(fallback);
            notify('Access restricted for your account.', 'error');
            window.history.replaceState(
              {},
              '',
              appRouteUrl(fallback === 'storefront' ? '/' : `/?tab=${fallback}`)
            );
          } else {
            setActiveTab(requestedTab);
          }
        } else {
          setActiveTab(adminRole === 'staff' ? defaultStaffTab : 'dashboard');
        }
        return;
      }

      if (isServicingCenterLocation()) {
        setPendingUrlProductKey(null);
        setSelectedProductId(null);
        setActiveTab('servicing-center');
        return;
      }

      setPendingUrlProductKey(null);
      setSelectedProductId(null);
      setActiveTab((prev) =>
        prev === 'product-detail' || prev === 'servicing-center' ? 'storefront' : prev
      );
    };

    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [
    state.products,
    adminUnlocked,
    adminRole,
    activeTab,
    defaultStaffTab,
    canAccessAdminTab,
    isCurrentTabLockedToAdmin,
    notify,
  ]);

  useEffect(() => {
    if (!sessionRestoreReady) return;
    if (typeof window !== 'undefined') {
      try {
        if (ADMIN_ONLY_TABS.includes(activeTab) && adminUnlocked) {
          sessionStorage.setItem(ADMIN_ACTIVE_TAB_KEY, activeTab);
          if (!extractAdminTabFromLocation().isAdminUrl) {
            window.history.replaceState({}, '', appRouteUrl(`/?tab=${activeTab}`));
          }
        } else if (!adminUnlocked) {
          sessionStorage.removeItem(ADMIN_ACTIVE_TAB_KEY);
        }
      } catch {
        // ignore storage errors
      }
    }
    if (!adminUnlocked && !isAdminEntryUrl && ADMIN_ONLY_TABS.includes(activeTab)) {
      setActiveTab('storefront');
    }
  }, [activeTab, adminUnlocked, isAdminEntryUrl, sessionRestoreReady]);

  useEffect(() => {
    if (!isAdminEntryUrl || !sessionRestoreReady) return;
    if (adminUnlocked) {
      const target = initialAdminEntry.requestedTab;
      if (target) {
        if (!canAccessAdminTab(target, adminRole)) {
          const fallback = adminRole === 'staff' ? defaultStaffTab : 'dashboard';
          setActiveTab(fallback);
          notify('Access restricted for your account.', 'error');
          window.history.replaceState(
            {},
            '',
            appRouteUrl(fallback === 'storefront' ? '/' : `/?tab=${fallback}`)
          );
        } else {
          setActiveTab(target);
        }
      } else {
        setActiveTab((prev) => {
          if (ADMIN_ONLY_TABS.includes(prev) && canAccessAdminTab(prev, adminRole)) {
            return prev;
          }
          return adminRole === 'staff' ? defaultStaffTab : 'dashboard';
        });
      }
    } else {
      setAdminModalTrigger((n) => n + 1);
    }
  }, [
    isAdminEntryUrl,
    sessionRestoreReady,
    adminUnlocked,
    adminRole,
    defaultStaffTab,
    initialAdminEntry.requestedTab,
    canAccessAdminTab,
    notify,
  ]);

  // Immediate guard if account permissions change live or session switches while a restricted tab was selected
  useEffect(() => {
    if (adminUnlocked && adminRole === 'staff' && ADMIN_ONLY_TABS.includes(activeTab)) {
      if (!canAccessAdminTab(activeTab, 'staff')) {
        const fallback = defaultStaffTab;
        setActiveTab(fallback);
        notify('Access updated: this option is not enabled for your account.', 'info');
        if (typeof window !== 'undefined') {
          window.history.replaceState(
            {},
            '',
            appRouteUrl(fallback === 'storefront' ? '/' : `/?tab=${fallback}`)
          );
        }
      }
    }
  }, [adminUnlocked, adminRole, activeTab, defaultStaffTab, canAccessAdminTab, notify]);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Enforce active 301 Redirect rules client-side for SPA path transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (ADMIN_ONLY_TABS.includes(activeTab) || isAdminEntryUrl) return;
    const rules = state.siteSeo?.redirects ?? [];
    if (rules.length === 0) return;

    const currentPath = stripAppBase(window.location.pathname).toLowerCase();
    const matched = rules.find((r) => {
      if (!r || !r.active || !r.fromPath || !r.toPath) return false;
      const fromNorm = (r.fromPath.trim().replace(/\/+$/, '') || '/').toLowerCase();
      const withSlash = fromNorm.startsWith('/') ? fromNorm : `/${fromNorm}`;
      return currentPath === withSlash;
    });

    if (matched) {
      const dest = matched.toPath.trim();
      const target = /^https?:\/\//i.test(dest)
        ? dest
        : appRouteUrl(dest.startsWith('/') ? dest : `/${dest}`);
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (target !== currentFull && stripAppBase(target).toLowerCase() !== currentPath) {
        window.location.replace(target);
      }
    }
  }, [activeTab, isAdminEntryUrl, state.siteSeo?.redirects]);

  // Dynamic Head SEO, Favicon & Schema.org JSON-LD sync
  useEffect(() => {
    const siteSeo = state.siteSeo ?? createDefaultSiteSeoConfig();
    const { shopName, phone, address, logoUrl } = state.settings;
    const displayShopName = siteSeo.siteName?.trim() || shopName || 'Best Laptop BD';
    const preferredFavicon = siteSeo.faviconUrl?.trim() || logoUrl?.trim();
    if (preferredFavicon) {
      upsertFavicon(preferredFavicon);
    }
    const baseUrl = window.location.origin + window.location.pathname;
    const origin = window.location.origin;
    const isAdminView = ADMIN_ONLY_TABS.includes(activeTab);
    const selectedProduct =
      activeTab === 'product-detail' && selectedProductId
        ? state.products.find((p) => p.id === selectedProductId)
        : undefined;

    if (selectedProduct) {
      const ogMeta = buildProductOgMetadata(
        origin,
        selectedProduct,
        state.products,
        displayShopName,
        siteSeo.ogImageUrl || '/assets/images/hero-desk-laptop.jpg'
      );
      const keywords =
        selectedProduct.seoKeywords?.trim() ||
        [selectedProduct.name, selectedProduct.brand, selectedProduct.category, displayShopName]
          .filter(Boolean)
          .join(', ');
      const canonical = ogMeta.shareUrl;
      const ogImg = ogMeta.imageUrl;

      document.title = ogMeta.title;
      upsertMetaTag('name', 'description', ogMeta.description);
      upsertMetaTag('name', 'keywords', keywords);
      upsertMetaTag(
        'name',
        'robots',
        siteSeo.robotsIndex ? 'index, follow' : 'noindex, nofollow'
      );
      upsertMetaTag('property', 'og:title', ogMeta.title);
      upsertMetaTag('property', 'og:description', ogMeta.description);
      upsertMetaTag('property', 'og:type', 'product');
      upsertMetaTag('property', 'og:site_name', displayShopName);
      upsertMetaTag('property', 'og:url', canonical);
      upsertMetaTag('property', 'product:price:amount', ogMeta.priceAmount);
      upsertMetaTag('property', 'product:price:currency', 'BDT');
      upsertMetaTag('property', 'product:availability', ogMeta.availability);
      upsertMetaTag('name', 'twitter:card', ogImg ? 'summary_large_image' : 'summary');
      upsertMetaTag('name', 'twitter:title', ogMeta.title);
      upsertMetaTag('name', 'twitter:description', ogMeta.description);
      if (ogImg) {
        upsertMetaTag('property', 'og:image', ogImg);
        upsertMetaTag('name', 'twitter:image', ogImg);
      } else {
        removeMetaTag('property', 'og:image');
        removeMetaTag('name', 'twitter:image');
      }
      upsertCanonical(canonical);

      if (siteSeo.enableProductSchema !== false) {
        const approvedReviews = (state.reviews ?? []).filter(
          (r) => r.productId === selectedProduct.id && r.status === 'approved'
        );
        const ratingSource =
          approvedReviews.length > 0
            ? approvedReviews.map((r) => r.rating)
            : (selectedProduct.reviews ?? []).map((r) => r.rating);
        const validRatings = ratingSource.filter(
          (n) => Number.isFinite(n) && n >= 1 && n <= 5
        );
        const ratingStats =
          validRatings.length > 0
            ? {
                ratingValue:
                  validRatings.reduce((sum, n) => sum + n, 0) / validRatings.length,
                reviewCount: validRatings.length,
              }
            : null;
        upsertJsonLd(
          buildProductJsonLd({
            origin,
            product: selectedProduct,
            allProducts: state.products,
            shopName: displayShopName,
            defaultOgImage:
              siteSeo.ogImageUrl || '/assets/images/hero-desk-laptop.jpg',
            sku:
              selectedProduct.productCode ||
              selectedProduct.model ||
              selectedProduct.id,
            ratingStats,
          })
        );
      } else {
        removeJsonLd();
      }
    } else {
      removeMetaTag('property', 'product:price:amount');
      removeMetaTag('property', 'product:price:currency');
      removeMetaTag('property', 'product:availability');

      const overrides = siteSeo.pageSeoOverrides ?? {};
      const catSlug = categoryPageLabel.trim().toLowerCase();
      const matchedPageOverride =
        !isAdminView && activeTab === 'storefront'
          ? overrides.home
          : !isAdminView && activeTab === 'category-page'
          ? Object.values(overrides).find((o) => {
              if (!o) return false;
              const oSlug = (o.slug ?? '').toLowerCase();
              const oLabel = (o.label ?? '').toLowerCase();
              return (
                (oSlug && (oSlug === catSlug || catSlug.includes(oSlug))) ||
                (oLabel && (oLabel === catSlug || oLabel.includes(catSlug)))
              );
            })
          : undefined;

      const defaultTitle =
        activeTab === 'servicing-center'
          ? `Servicing Center & Repair Support | ${displayShopName}`
          : activeTab === 'category-page' && categoryPageLabel
          ? `${categoryPageLabel} Price in Bangladesh | ${displayShopName}`
          : siteSeo.metaTitle || `${displayShopName} — Authentic Laptops & Computer Shop`;
      const title = matchedPageOverride?.metaTitle?.trim() || defaultTitle;
      const description =
        matchedPageOverride?.metaDescription?.trim() || siteSeo.metaDescription;
      const keywords = matchedPageOverride?.focusKeyword?.trim()
        ? `${matchedPageOverride.focusKeyword.trim()}, ${siteSeo.metaKeywords}`
        : siteSeo.metaKeywords;
      const ogTitle =
        matchedPageOverride?.metaTitle?.trim() ||
        siteSeo.ogTitle?.trim() ||
        title;
      const ogDescription =
        matchedPageOverride?.metaDescription?.trim() ||
        siteSeo.ogDescription?.trim() ||
        description;
      const ogImg = siteSeo.ogImageUrl || logoUrl || '';

      document.title = title;
      upsertMetaTag('name', 'description', description);
      upsertMetaTag('name', 'keywords', keywords);
      upsertMetaTag(
        'name',
        'robots',
        siteSeo.robotsIndex ? 'index, follow' : 'noindex, nofollow'
      );
      upsertMetaTag('property', 'og:title', ogTitle);
      upsertMetaTag('property', 'og:description', ogDescription);
      upsertMetaTag('property', 'og:type', 'website');
      upsertMetaTag('property', 'og:site_name', displayShopName);
      upsertMetaTag('property', 'og:locale', 'en_US');
      upsertMetaTag('property', 'og:url', baseUrl);
      upsertMetaTag('name', 'twitter:card', ogImg ? 'summary_large_image' : 'summary');
      upsertMetaTag('name', 'twitter:title', ogTitle);
      upsertMetaTag('name', 'twitter:description', ogDescription);
      if (ogImg) {
        upsertMetaTag('property', 'og:image', ogImg);
        upsertMetaTag('name', 'twitter:image', ogImg);
      } else {
        removeMetaTag('property', 'og:image');
        removeMetaTag('name', 'twitter:image');
      }
      upsertCanonical(baseUrl);

      if (siteSeo.enableLocalBusinessSchema !== false) {
        upsertJsonLd({
          '@context': 'https://schema.org',
          '@type': ['ComputerStore', 'LocalBusiness'],
          name: displayShopName,
          description,
          url: baseUrl,
          telephone: phone,
          openingHours: siteSeo.schemaOpeningHours?.trim() || 'Mo-Su 10:00-20:00',
          address: {
            '@type': 'PostalAddress',
            streetAddress: address,
            addressCountry: 'BD',
          },
        });
      } else {
        removeJsonLd();
      }
    }
  }, [activeTab, categoryPageLabel, selectedProductId, state.products, state.reviews, state.siteSeo, state.settings]);

  // Storefront-only GA4, Google Search Console verification & Facebook Pixel injection
  useEffect(() => {
    const isStorefrontView = !ADMIN_ONLY_TABS.includes(activeTab);
    if (!isStorefrontView) {
      removeElementById('ga4-gtag-src');
      removeElementById('fb-pixel-src');
      removeMetaTag('name', 'google-site-verification');
      return;
    }

    const siteSeo = state.siteSeo;
    if (!siteSeo) return;

    const gscToken = extractGoogleVerificationToken(siteSeo.googleSearchConsoleCode);
    if (gscToken) {
      upsertMetaTag('name', 'google-site-verification', gscToken);
    } else {
      removeMetaTag('name', 'google-site-verification');
    }

    const gaId = (siteSeo.googleAnalyticsId ?? '').trim();
    const validGa =
      Boolean(siteSeo.enableGa4) &&
      /^G-[A-Z0-9]{6,}$/i.test(gaId) &&
      gaId.toUpperCase() !== 'G-XXXXXXXXXX';

    if (validGa) {
      const existingScript = document.getElementById('ga4-gtag-src') as HTMLScriptElement | null;
      if (existingScript && existingScript.getAttribute('data-ga-id') !== gaId) {
        existingScript.remove();
      }
      if (!document.getElementById('ga4-gtag-src')) {
        const script = document.createElement('script');
        script.id = 'ga4-gtag-src';
        script.setAttribute('data-ga-id', gaId);
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
        document.head.appendChild(script);
      }
      const win = window as unknown as {
        dataLayer?: unknown[];
        gtag?: (...args: unknown[]) => void;
      };
      win.dataLayer = win.dataLayer || [];
      if (!win.gtag) {
        win.gtag = function gtag(...args: unknown[]) {
          win.dataLayer?.push(args);
        };
      }
      win.gtag('js', new Date());
      win.gtag('config', gaId);
    } else {
      removeElementById('ga4-gtag-src');
    }

    const pixelId = (siteSeo.facebookPixelId ?? '').trim();
    const validPixel =
      Boolean(siteSeo.enableFbPixel) &&
      /^\d{8,20}$/.test(pixelId) &&
      pixelId !== '123456789012345';

    if (validPixel) {
      const existingPixel = document.getElementById('fb-pixel-src') as HTMLScriptElement | null;
      if (existingPixel && existingPixel.getAttribute('data-pixel-id') !== pixelId) {
        existingPixel.remove();
      }
      if (!document.getElementById('fb-pixel-src')) {
        const inline = document.createElement('script');
        inline.id = 'fb-pixel-src';
        inline.setAttribute('data-pixel-id', pixelId);
        inline.textContent = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`;
        document.head.appendChild(inline);
      }
    } else {
      removeElementById('fb-pixel-src');
    }
  }, [activeTab, state.siteSeo]);

  const handleUnlockAdmin = (
    _navigateToDashboard = false,
    role: AdminRole = 'owner',
    loggedInStaff?: StaffAccountPublic
  ) => {
    if (role === 'staff') {
      ownerPinLock();
      const targetLanding = loggedInStaff
        ? getDefaultLandingTab(loggedInStaff.allowedTabs)
        : defaultStaffTab;
      const requested = initialAdminEntry.requestedTab;
      const canUseRequested = requested
        ? loggedInStaff
          ? requested !== 'staff-accounts' && loggedInStaff.allowedTabs.includes(requested)
          : canAccessAdminTab(requested, 'staff')
        : false;
      const nextTab = requested && canUseRequested ? requested : targetLanding;
      if (ADMIN_ONLY_TABS.includes(nextTab)) {
        try {
          sessionStorage.setItem(ADMIN_ACTIVE_TAB_KEY, nextTab);
        } catch {
          // ignore storage errors
        }
      }
      setActiveTab(nextTab);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {},
          '',
          appRouteUrl(nextTab === 'storefront' ? '/' : `/?tab=${nextTab}`)
        );
      }
      return;
    }

    const requested = initialAdminEntry.requestedTab;
    const nextTab: NavTab =
      requested && ADMIN_ONLY_TABS.includes(requested)
        ? requested
        : ADMIN_ONLY_TABS.includes(activeTab)
        ? activeTab
        : 'dashboard';
    try {
      sessionStorage.setItem(ADMIN_ACTIVE_TAB_KEY, nextTab);
    } catch {
      // ignore storage errors
    }
    setActiveTab(nextTab);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', appRouteUrl(`/?tab=${nextTab}`));
    }
  };

  const handleLockAdmin = () => {
    ownerPinLock();
    staffSignOut();
    try {
      sessionStorage.removeItem(ADMIN_ACTIVE_TAB_KEY);
    } catch {
      // ignore storage errors
    }
    if (ADMIN_ONLY_TABS.includes(activeTab)) {
      setActiveTab('storefront');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', appRouteUrl('/'));
      }
    }
  };

  const handleSignOutAdmin = () => {
    ownerPinLock();
    staffSignOut();
    try {
      sessionStorage.removeItem(ADMIN_ACTIVE_TAB_KEY);
    } catch {
      // ignore storage errors
    }
    void adminSignOut();
    if (ADMIN_ONLY_TABS.includes(activeTab)) {
      setActiveTab('storefront');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', appRouteUrl('/'));
      }
    }
  };

  const handleOpenAdminRequest = () => {
    if (adminUnlocked) {
      const defaultTab: NavTab = adminRole === 'staff' ? defaultStaffTab : 'dashboard';
      const resolvedTab =
        ADMIN_ONLY_TABS.includes(activeTab) && canAccessAdminTab(activeTab, adminRole)
          ? activeTab
          : defaultTab;
      if (ADMIN_ONLY_TABS.includes(resolvedTab)) {
        try {
          sessionStorage.setItem(ADMIN_ACTIVE_TAB_KEY, resolvedTab);
        } catch {
          // ignore storage errors
        }
      }
      setActiveTab(resolvedTab);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {},
          '',
          appRouteUrl(resolvedTab === 'storefront' ? '/' : `/?tab=${resolvedTab}`)
        );
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setAdminModalTrigger((n) => n + 1);
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'pos' && !adminUnlocked) {
      setCustomerCartOpen(true);
      return;
    }
    if (ADMIN_ONLY_TABS.includes(tab) && !adminUnlocked) {
      setAdminModalTrigger((n) => n + 1);
      setActiveTab('storefront');
      return;
    }
    if (isCurrentTabLockedToAdmin() && !ADMIN_ONLY_TABS.includes(tab)) {
      const keepTab: NavTab = ADMIN_ONLY_TABS.includes(activeTab)
        ? activeTab
        : readSavedAdminTab() ?? (adminRole === 'staff' ? defaultStaffTab : 'dashboard');
      if (typeof window !== 'undefined' && ADMIN_ONLY_TABS.includes(keepTab)) {
        window.history.replaceState({}, '', appRouteUrl(`/?tab=${keepTab}`));
      }
      notify('Admin Panel থেকে Home Page দেখতে নতুন ট্যাব (New Tab) ওপেন করুন।', 'info');
      return;
    }
    if (ADMIN_ONLY_TABS.includes(tab) && !canAccessAdminTab(tab, adminRole)) {
      notify('Access restricted for your account.', 'error');
      const fallbackTab: NavTab = adminRole === 'staff' ? defaultStaffTab : 'dashboard';
      setActiveTab(fallbackTab);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {},
          '',
          appRouteUrl(fallbackTab === 'storefront' ? '/' : `/?tab=${fallbackTab}`)
        );
      }
      return;
    }
    if (tab !== 'product-detail' && typeof window !== 'undefined') {
      setPendingUrlProductKey(null);
      if (ADMIN_ONLY_TABS.includes(tab)) {
        window.history.replaceState({}, '', appRouteUrl(`/?tab=${tab}`));
      } else if (tab === 'servicing-center') {
        if (!isServicingCenterLocation()) {
          window.history.pushState({}, '', appRouteUrl('/servicing-center'));
        }
      } else if (
        extractProductKeyFromLocation() ||
        extractAdminTabFromLocation().isAdminUrl ||
        isServicingCenterLocation()
      ) {
        window.history.pushState({}, '', appRouteUrl('/'));
      }
    }
    setActiveTab(tab);
  };

  const handleOpenProduct = (productId: string) => {
    if (isCurrentTabLockedToAdmin()) {
      notify('Admin Panel থেকে Home Page দেখতে নতুন ট্যাব (New Tab) ওপেন করুন।', 'info');
      return;
    }
    const product = state.products.find((p) => p.id === productId);
    setPendingUrlProductKey(null);
    setSelectedProductId(productId);
    setActiveTab('product-detail');
    if (typeof window !== 'undefined' && product) {
      const nextUrl = buildProductShareUrl(window.location.origin, product, state.products);
      const nextPathAndSearch = appRouteUrl(nextUrl.replace(window.location.origin, ''));
      if (window.location.pathname + window.location.search !== nextPathAndSearch) {
        window.history.pushState({ productId }, '', nextPathAndSearch);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToStorefront = (category?: 'All' | ProductCategory) => {
    if (isCurrentTabLockedToAdmin()) {
      notify('Admin Panel থেকে Home Page দেখতে নতুন ট্যাব (New Tab) ওপেন করুন।', 'info');
      return;
    }
    if (category) {
      setSelectedCategory(category);
      setFeaturedTag('');
    }
    setPendingUrlProductKey(null);
    setSelectedProductId(null);
    setActiveTab('storefront');
    if (
      typeof window !== 'undefined' &&
      (extractProductKeyFromLocation() || isServicingCenterLocation())
    ) {
      window.history.pushState({}, '', appRouteUrl('/'));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCategoryPage = (opts: {
    label: string;
    coreCategory?: 'All' | ProductCategory;
    featuredTag?: string;
    featuredTags?: string[];
    searchKeyword?: string;
  }) => {
    if (isCurrentTabLockedToAdmin()) {
      notify('Admin Panel থেকে Home Page দেখতে নতুন ট্যাব (New Tab) ওপেন করুন।', 'info');
      return;
    }
    setCategoryPageLabel(opts.label);
    setSearchQuery(opts.searchKeyword ?? '');
    if (opts.featuredTags && opts.featuredTags.length > 0) {
      setSelectedCategory('All');
      setFeaturedTag(opts.featuredTags[0]);
      setFeaturedTags(opts.featuredTags);
    } else if (opts.featuredTag) {
      setSelectedCategory('All');
      setFeaturedTag(opts.featuredTag);
      setFeaturedTags([]);
    } else {
      setFeaturedTag('');
      setFeaturedTags([]);
      setSelectedCategory(opts.coreCategory ?? 'All');
    }
    setPendingUrlProductKey(null);
    if (typeof window !== 'undefined' && extractProductKeyFromLocation()) {
      window.history.pushState({}, '', appRouteUrl('/'));
    }
    setActiveTab('category-page');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const effectiveTab: NavTab =
    ADMIN_ONLY_TABS.includes(activeTab) && !adminUnlocked
      ? 'storefront'
      : ADMIN_ONLY_TABS.includes(activeTab) && !canAccessAdminTab(activeTab, adminRole)
      ? defaultStaffTab
      : activeTab;

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Layout
        activeTab={effectiveTab}
        onTabChange={handleTabChange}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        featuredTag={featuredTag}
        onSelectFeaturedTag={setFeaturedTag}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        adminUnlocked={adminUnlocked}
        onUnlockAdmin={handleUnlockAdmin}
        onLockAdmin={handleLockAdmin}
        onSignOutAdmin={handleSignOutAdmin}
        customerCartOpen={customerCartOpen}
        onSetCustomerCartOpen={setCustomerCartOpen}
        adminModalTrigger={adminModalTrigger}
        customerAccountModalTrigger={customerAccountModalTrigger}
        invitePrefill={invitePrefill}
        onConsumeInvitePrefill={() => {
          setInvitePrefill(null);
          if (typeof window !== 'undefined' && window.location.search.includes('account=')) {
            const u = new URL(window.location.href);
            u.searchParams.delete('account');
            window.history.replaceState({}, '', u.pathname + (u.search || ''));
          }
        }}
        onOrderPlacedInvoice={(sale) => setActiveInvoice(sale)}
        categoryLabel={categoryPageLabel}
        onOpenCategoryPage={handleOpenCategoryPage}
        onOpenProduct={handleOpenProduct}
      >
        {effectiveTab === 'storefront' && isAdminEntryUrl && !adminUnlocked ? (
          <div className="min-h-[64vh] flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
              <div className="px-6 py-6 bg-[#081621] text-white border-b border-white/10 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#EF4A23]/15 border border-[#EF4A23]/30 text-[#EF4A23] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h1 className="text-xl font-bold tracking-tight text-white">
                    Owner PIN Access
                  </h1>
                  <p className="text-xs text-slate-300">
                    {state.settings.shopName || 'Best Laptop BD'}
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                    Admin Panel
                  </p>
                </div>
              </div>

              <div className="p-6 space-y-5 text-center">
                <p className="text-sm text-slate-600 leading-relaxed">
                  Enter your Owner PIN to open dashboard, orders, products, Users &amp; Roles, and shop settings.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAdminModalTrigger((n) => n + 1)}
                    className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-sm font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Enter Owner PIN</span>
                  </button>
                  <a
                    href={appRouteUrl('/')}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
                  >
                    <span>Back to Home</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        ) : (
          effectiveTab === 'storefront' && (
            <StorefrontView
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              featuredTag={featuredTag}
              onSelectFeaturedTag={setFeaturedTag}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onNavigate={handleTabChange}
              onOpenProduct={handleOpenProduct}
              onOpenAdminPanel={handleOpenAdminRequest}
              onOpenCategoryPage={handleOpenCategoryPage}
            />
          )
        )}
        {effectiveTab === 'category-page' && (
          <CategoryPageView
            categoryLabel={categoryPageLabel}
            selectedCategory={selectedCategory}
            featuredTag={featuredTag}
            featuredTags={featuredTags}
            searchQuery={searchQuery}
            onBackToHome={() => {
              setSearchQuery('');
              setFeaturedTag('');
              setFeaturedTags([]);
              handleBackToStorefront('All');
            }}
            onOpenProduct={handleOpenProduct}
            onNavigate={handleTabChange}
            onApplyPillFilter={handleOpenCategoryPage}
          />
        )}
        {effectiveTab === 'product-detail' && selectedProductId && (
          <ProductDetailView
            productId={selectedProductId}
            adminUnlocked={adminUnlocked}
            onSelectProduct={handleOpenProduct}
            onBackToStorefront={handleBackToStorefront}
            onNavigate={handleTabChange}
          />
        )}
        {effectiveTab === 'servicing-center' && (
          <ServicingCenterView onBackToHome={() => handleBackToStorefront('All')} />
        )}
        {effectiveTab === 'cart' && (
          <ShoppingCartView
            onBackToStorefront={handleBackToStorefront}
            onOpenProduct={handleOpenProduct}
            onConfirmOrder={() => {
              setActiveTab('checkout');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
        {effectiveTab === 'checkout' && (
          <CheckoutView
            onBackToStorefront={handleBackToStorefront}
            onGoToCart={() => {
              setActiveTab('cart');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenCustomerAccount={() =>
              setCustomerAccountModalTrigger((n) => n + 1)
            }
            onOrderPlacedInvoice={(sale, opts) => {
              setAutoDownloadInvoice(Boolean(opts?.autoDownload));
              setActiveInvoice(sale);
            }}
          />
        )}
        {ADMIN_ONLY_TABS.includes(effectiveTab) && adminUnlocked && (
          <div>
            <Suspense fallback={<AdminPageSkeleton />}>
              {!canAccessAdminTab(effectiveTab, adminRole) ? (
                <div className="max-w-md mx-auto my-8 bg-white border border-red-200 rounded-xl p-6 text-center space-y-3 shadow-sm">
                  <ShieldAlert className="w-9 h-9 text-red-500 mx-auto" />
                  <h2 className="text-base font-bold text-slate-900">
                    Access Restricted
                  </h2>
                  <p className="text-xs text-slate-500">
                    This option has not been enabled for your account. Contact the shop owner to grant access in Users &amp; Roles.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleTabChange(defaultStaffTab)}
                    className="px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    {defaultStaffTab === 'storefront' ? 'Return to Storefront' : 'Open Permitted Section'}
                  </button>
                </div>
              ) : (
                <>
                  {effectiveTab === 'dashboard' && canAccessAdminTab('dashboard', adminRole) && (
                    <DashboardView
                      onNavigate={handleTabChange}
                      onOpenInvoice={(sale) => setActiveInvoice(sale)}
                    />
                  )}
                  {((effectiveTab === 'orders' && canAccessAdminTab('orders', adminRole)) ||
                    (effectiveTab === 'account-ledger' &&
                      canAccessAdminTab('account-ledger', adminRole)) ||
                    (effectiveTab === 'customers' && canAccessAdminTab('customers', adminRole)) ||
                    (effectiveTab === 'reports' && canAccessAdminTab('reports', adminRole))) && (
                    <AccountLedgerView
                      activeSubTab={effectiveTab as AccountLedgerSubTab}
                      onSelectSubTab={handleTabChange}
                      onOpenInvoice={(sale) => setActiveInvoice(sale)}
                    />
                  )}
                  {effectiveTab === 'pos' && canAccessAdminTab('pos', adminRole) && (
                    <PosView onSaleCompleted={(sale) => setActiveInvoice(sale)} />
                  )}
                  {effectiveTab === 'products' && canAccessAdminTab('products', adminRole) && (
                    <ProductsView />
                  )}
                  {effectiveTab === 'categories-brands' &&
                    canAccessAdminTab('categories-brands', adminRole) && (
                      <CategoriesBrandsView />
                    )}
                  {effectiveTab === 'combos' && canAccessAdminTab('combos', adminRole) && (
                    <CombosView />
                  )}
                  {effectiveTab === 'stock-requests' &&
                    canAccessAdminTab('stock-requests', adminRole) && <StockRequestsView />}
                  {effectiveTab === 'reviews' && canAccessAdminTab('reviews', adminRole) && (
                    <ReviewsApprovalView />
                  )}
                  {effectiveTab === 'questions' &&
                    canAccessAdminTab('questions', adminRole) && <QuestionsApprovalView />}
                  {effectiveTab === 'purchases' &&
                    canAccessAdminTab('purchases', adminRole) && <PurchasesView />}
                  {effectiveTab === 'expenses' &&
                    canAccessAdminTab('expenses', adminRole) && <ExpensesView />}
                  {effectiveTab === 'daily-closing' &&
                    canAccessAdminTab('daily-closing', adminRole) && (
                      <DailyClosingReportView
                        onOpenInvoice={(sale) => setActiveInvoice(sale)}
                      />
                    )}
                  {effectiveTab === 'coupons' && canAccessAdminTab('coupons', adminRole) && (
                    <CouponsView />
                  )}
                  {effectiveTab === 'homepage-editor' &&
                    canAccessAdminTab('homepage-editor', adminRole) && <HomePageEditorView />}
                  {effectiveTab === 'seo' && canAccessAdminTab('seo', adminRole) && (
                    <SeoPanelView />
                  )}
                  {effectiveTab === 'social-inbox' &&
                    canAccessAdminTab('social-inbox', adminRole) && <SocialInboxView />}
                  {effectiveTab === 'payments' && canAccessAdminTab('payments', adminRole) && (
                    <PaymentsView onOpenOrdersTab={() => handleTabChange('orders')} />
                  )}
                  {effectiveTab === 'settings' && canAccessAdminTab('settings', adminRole) && (
                    <SettingsView />
                  )}
                  {effectiveTab === 'staff-accounts' && adminRole === 'owner' && (
                    <StaffAccountsView />
                  )}
                </>
              )}
            </Suspense>
          </div>
        )}
      </Layout>

      <InvoiceModal
        sale={activeInvoice}
        autoDownloadPdf={autoDownloadInvoice}
        onClose={() => {
          setActiveInvoice(null);
          setAutoDownloadInvoice(false);
        }}
      />

      {trackingOrderNumber && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={closeTrackingModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#3749BB]" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Order Tracking</h2>
                  <p className="text-xs font-mono-num text-slate-500">{trackingOrderNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeTrackingModal}
                aria-label="Close tracking modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {trackingLoading ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Loading order status...
                </div>
              ) : trackingError || !trackingData ? (
                <div className="py-6 text-center space-y-2">
                  <XCircle className="w-9 h-9 text-red-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    {trackingError || 'Order not found.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">Current Status</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                        trackingData.status === 'Delivered'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : trackingData.status === 'Cancelled'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : trackingData.status === 'Out for Delivery'
                          ? 'bg-purple-50 text-purple-700 border border-purple-200'
                          : trackingData.status === 'Processing'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {trackingData.status}
                    </span>
                  </div>

                  {trackingData.status === 'Cancelled' ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>This order has been cancelled.</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {(
                        [
                          { label: 'Pending', icon: Clock },
                          { label: 'Processing', icon: Package },
                          { label: 'Out for Delivery', icon: Truck },
                          { label: 'Delivered', icon: CheckCircle2 },
                        ] as const
                      ).map((step, idx) => {
                        const orderSteps = [
                          'Pending',
                          'Processing',
                          'Out for Delivery',
                          'Delivered',
                        ];
                        const currentIdx = orderSteps.indexOf(trackingData.status);
                        const done = currentIdx >= idx;
                        const Icon = step.icon;
                        return (
                          <div key={step.label} className="flex flex-col items-center text-center gap-1">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                                done
                                  ? 'bg-[#3749BB] border-[#3749BB] text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <span
                              className={`text-[10px] leading-tight font-semibold ${
                                done ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {trackingData.courierName && (
                    <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between text-xs">
                      <span className="text-purple-800 font-medium">Courier Service</span>
                      <span className="font-bold text-purple-900">
                        {trackingData.courierName}
                      </span>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {trackingData.items.map((item, idx) => (
                      <div
                        key={`${item.productName}-${idx}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-800 font-medium truncate">
                          {item.productName}
                        </span>
                        <span className="text-slate-500 font-mono-num shrink-0">
                          × {item.quantity}
                        </span>
                      </div>
                    ))}
                    <div className="px-3 py-2 flex items-center justify-between text-xs bg-slate-50 font-bold">
                      <span className="text-slate-700">Total</span>
                      <span className="text-[#EF4A23] font-mono-num">
                        ৳{Number(trackingData.total || 0).toLocaleString('en-BD')}
                      </span>
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={closeTrackingModal}
                className="w-full py-2.5 rounded-lg bg-[#3749BB] hover:bg-[#2d3da0] text-white text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StoreAppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
