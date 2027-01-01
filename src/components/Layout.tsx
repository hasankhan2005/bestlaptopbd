import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  Gift,
  Globe,
  HelpCircle,
  Home,
  Info,
  KeyRound,
  Landmark,
  Laptop,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Minus,
  Mouse,
  Package,
  PackageCheck,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  User,
  UserCog,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  AdminRole,
  NavTab,
  PaymentType,
  ProductCategory,
  Sale,
  StaffAccountPublic,
  StaffUserRole,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import { createDefaultPaymentConfig, createDefaultTopCategoryBar } from '../data/seedData';
import {
  buildBackInStockWhatsAppUrl,
  formatBDT,
  formatDateTime,
  getEffectiveProductPrice,
} from '../utils/format';
import { CustomerAccountModal } from './CustomerAccountModal';
import { DataExportModal } from './DataExportModal';
import { AdminAiAssistantPanel } from './AdminAiAssistantPanel';
import { searchCatalogProducts } from '../utils/searchMatch';
import { STAFF_ROLE_DEFINITIONS } from '../utils/accountPermissions';
import { OptimizedImage } from './OptimizedImage';
import { HardwareIllustration } from './HardwareIllustration';
import {
  getLocalMyOrders,
  mergeLocalAndCloudMyOrders,
  subscribeMyOrdersChange,
} from '../utils/myOrdersHistory';

export interface AccountInvitePrefill {
  name: string;
  email: string;
  phone: string;
  accountRole?: StaffUserRole;
  customRoleName?: string;
}

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  selectedCategory: 'All' | ProductCategory;
  onSelectCategory: (cat: 'All' | ProductCategory) => void;
  featuredTag: string;
  onSelectFeaturedTag: (tag: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  adminUnlocked: boolean;
  onUnlockAdmin: (
    navigateToDashboard?: boolean,
    role?: AdminRole,
    staff?: StaffAccountPublic
  ) => void;
  onLockAdmin: () => void;
  onSignOutAdmin?: () => void;
  customerCartOpen: boolean;
  onSetCustomerCartOpen: (open: boolean) => void;
  adminModalTrigger?: number;
  customerAccountModalTrigger?: number;
  invitePrefill?: AccountInvitePrefill | null;
  onConsumeInvitePrefill?: () => void;
  onOrderPlacedInvoice?: (sale: Sale) => void;
  categoryLabel?: string;
  onOpenCategoryPage?: (opts: {
    label: string;
    coreCategory?: 'All' | ProductCategory;
    featuredTag?: string;
    featuredTags?: string[];
    searchKeyword?: string;
  }) => void;
  onOpenProduct?: (productId: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface CustomerDrawerSubItem {
  label: string;
  coreCategory?: ProductCategory;
  featuredTag?: string;
  searchKeyword?: string;
}

interface CustomerDrawerCategory {
  label: string;
  subItems: CustomerDrawerSubItem[];
}

const TOP_CATEGORY_BAR_ITEMS = createDefaultTopCategoryBar();

const CUSTOMER_DRAWER_CATEGORIES: CustomerDrawerCategory[] = [
  {
    label: 'Appliance',
    subItems: [
      { label: 'AC', featuredTag: 'AC' },
      { label: 'Air Fryer', featuredTag: 'Air Fryer' },
      { label: 'Fridge', featuredTag: 'Fridge' },
      { label: 'TV', featuredTag: 'TV' },
    ],
  },
  {
    label: 'Desktop',
    subItems: [
      { label: 'All Desktop & PC', coreCategory: 'Desktop & Components' },
      { label: 'Gaming PC', coreCategory: 'Desktop & Components' },
      { label: 'Brand PC', coreCategory: 'Desktop & Components' },
    ],
  },
  {
    label: 'Laptop',
    subItems: [
      { label: 'All Laptops', coreCategory: 'Laptops' },
      { label: 'ASUS Laptop', coreCategory: 'Laptops', searchKeyword: 'ASUS' },
      { label: 'Lenovo Laptop', coreCategory: 'Laptops', searchKeyword: 'Lenovo' },
      { label: 'HP Laptop', coreCategory: 'Laptops', searchKeyword: 'HP' },
      { label: 'Dell Laptop', coreCategory: 'Laptops', searchKeyword: 'Dell' },
    ],
  },
  {
    label: 'Component',
    subItems: [
      { label: 'Processor & Motherboard', coreCategory: 'Desktop & Components' },
      { label: 'NVMe SSD & Storage', coreCategory: 'Storage' },
      { label: 'RAM & Power Supply', coreCategory: 'Desktop & Components' },
    ],
  },
  {
    label: 'Monitor',
    subItems: [
      { label: 'All Monitors', coreCategory: 'Desktop & Components', searchKeyword: 'Monitor' },
      { label: 'TV & Smart Display', featuredTag: 'TV' },
    ],
  },
  {
    label: 'Power',
    subItems: [
      { label: 'Portable Power Station', featuredTag: 'Portable Power Station' },
      { label: 'UPS & Power Backup', coreCategory: 'Other' },
    ],
  },
  {
    label: 'Phone',
    subItems: [
      { label: 'Mobile Phone', featuredTag: 'Mobile Phone' },
      { label: 'Mobile Accessories', featuredTag: 'Mobile Accessories' },
    ],
  },
  {
    label: 'Tablet',
    subItems: [{ label: 'Tablet PC', featuredTag: 'Tablet PC' }],
  },
  {
    label: 'Office Equipment',
    subItems: [
      { label: 'Printer & Scanner', coreCategory: 'Other' },
      { label: 'Office Accessories', coreCategory: 'Computer Accessories' },
    ],
  },
  {
    label: 'Camera',
    subItems: [
      { label: 'Wifi Camera', featuredTag: 'Wifi Camera' },
      { label: 'Gimbal', featuredTag: 'Gimbal' },
      { label: 'Drone', featuredTag: 'Drone' },
    ],
  },
  {
    label: 'Security',
    subItems: [
      { label: 'Wifi & IP Camera', featuredTag: 'Wifi Camera' },
      { label: 'CCTV Accessories', coreCategory: 'Other' },
    ],
  },
  {
    label: 'Networking',
    subItems: [{ label: 'Wi-Fi Router & Mesh', coreCategory: 'Networking' }],
  },
  {
    label: 'Software',
    subItems: [{ label: 'OS & Productivity', coreCategory: 'Other' }],
  },
  {
    label: 'Server & Storage',
    subItems: [
      { label: 'NVMe & SATA SSD', coreCategory: 'Storage' },
      { label: 'Portable Power & Storage', coreCategory: 'Storage' },
    ],
  },
  {
    label: 'Accessories',
    subItems: [
      { label: 'All Accessories', coreCategory: 'Accessories' },
      { label: 'Chargers & Adapters', coreCategory: 'Accessories', searchKeyword: 'Charger' },
      { label: 'Laptop Batteries', coreCategory: 'Accessories', searchKeyword: 'Battery' },
      { label: 'RAM & Memory', coreCategory: 'Accessories', searchKeyword: 'RAM' },
      { label: 'NVMe & SATA SSD', coreCategory: 'Accessories', searchKeyword: 'SSD' },
      { label: 'Laptop Bags', coreCategory: 'Accessories', searchKeyword: 'Bag' },
      { label: 'Mouse & Peripherals', coreCategory: 'Accessories', searchKeyword: 'Mouse' },
    ],
  },
  {
    label: 'Gadget',
    subItems: [
      { label: 'Smart Watch', featuredTag: 'Smart Watch' },
      { label: 'Earbuds', featuredTag: 'Earbuds' },
      { label: 'Drone', featuredTag: 'Drone' },
      { label: 'Gimbal', featuredTag: 'Gimbal' },
      { label: 'Torch Light', featuredTag: 'Torch Light' },
    ],
  },
  {
    label: 'Gaming',
    subItems: [
      { label: 'Gaming Laptops', coreCategory: 'Laptops' },
      { label: 'Gaming Mouse & Keyboard', coreCategory: 'Computer Accessories' },
    ],
  },
  {
    label: 'Lifestyle',
    subItems: [
      { label: 'Trimmer', featuredTag: 'Trimmer' },
      { label: 'Blood Pressure Monitor', featuredTag: 'Blood Pressure Monitor' },
      { label: 'Torch Light', featuredTag: 'Torch Light' },
      { label: 'Air Fryer', featuredTag: 'Air Fryer' },
    ],
  },
];

type AdminNavGroupId =
  | 'main'
  | 'products-stock'
  | 'customers'
  | 'accounts'
  | 'marketing'
  | 'system';

type AdminNavGroupTitle =
  | 'Main'
  | 'Products & Stock'
  | 'Customers'
  | 'Accounts'
  | 'Marketing & Website'
  | 'System';

interface AdminNavMeta extends NavItem {
  groupId: AdminNavGroupId;
  group: AdminNavGroupTitle;
  description: string;
}

interface AdminNavGroupTheme {
  circleClass: string;
  openHeaderClass: string;
  openTextClass: string;
  activeItemClass: string;
  activeIconClass: string;
}

const ADMIN_NAV_GROUP_THEMES: Record<AdminNavGroupId, AdminNavGroupTheme> = {
  main: {
    circleClass: 'bg-blue-600 text-white',
    openHeaderClass: 'bg-blue-50/80 text-blue-950',
    openTextClass: 'text-blue-950',
    activeItemClass: 'bg-blue-50 text-blue-800 rounded-lg font-semibold ring-1 ring-inset ring-blue-200/70',
    activeIconClass: 'text-blue-600',
  },
  'products-stock': {
    circleClass: 'bg-teal-600 text-white',
    openHeaderClass: 'bg-teal-50/80 text-teal-950',
    openTextClass: 'text-teal-950',
    activeItemClass: 'bg-teal-50 text-teal-800 rounded-lg font-semibold ring-1 ring-inset ring-teal-200/70',
    activeIconClass: 'text-teal-600',
  },
  customers: {
    circleClass: 'bg-[#EF4A23] text-white',
    openHeaderClass: 'bg-orange-50/80 text-orange-950',
    openTextClass: 'text-orange-950',
    activeItemClass: 'bg-orange-50 text-[#c93814] rounded-lg font-semibold ring-1 ring-inset ring-orange-200/70',
    activeIconClass: 'text-[#EF4A23]',
  },
  accounts: {
    circleClass: 'bg-emerald-600 text-white',
    openHeaderClass: 'bg-emerald-50/80 text-emerald-950',
    openTextClass: 'text-emerald-950',
    activeItemClass: 'bg-emerald-50 text-emerald-800 rounded-lg font-semibold ring-1 ring-inset ring-emerald-200/70',
    activeIconClass: 'text-emerald-600',
  },
  marketing: {
    circleClass: 'bg-pink-600 text-white',
    openHeaderClass: 'bg-pink-50/80 text-pink-950',
    openTextClass: 'text-pink-950',
    activeItemClass: 'bg-pink-50 text-pink-800 rounded-lg font-semibold ring-1 ring-inset ring-pink-200/70',
    activeIconClass: 'text-pink-600',
  },
  system: {
    circleClass: 'bg-slate-700 text-white',
    openHeaderClass: 'bg-slate-100/90 text-slate-900',
    openTextClass: 'text-slate-900',
    activeItemClass: 'bg-slate-100 text-slate-900 rounded-lg font-semibold ring-1 ring-inset ring-slate-200/90',
    activeIconClass: 'text-slate-700',
  },
};

const ADMIN_NAV_GROUPS: {
  id: AdminNavGroupId;
  title: AdminNavGroupTitle;
  icon: React.ComponentType<{ className?: string }>;
  items: AdminNavMeta[];
}[] = [
  {
    id: 'main',
    title: 'Main',
    icon: LayoutDashboard,
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        groupId: 'main',
        group: 'Main',
        description: 'Daily orders, sales, profit & low-stock alerts',
      },
      {
        id: 'pos',
        label: 'Sales',
        icon: ShoppingCart,
        groupId: 'main',
        group: 'Main',
        description: 'All completed sales, payment records & invoice view',
      },
      {
        id: 'orders',
        label: 'Customer Orders',
        icon: ClipboardList,
        groupId: 'main',
        group: 'Main',
        description: 'Process storefront orders, payment verification & delivery',
      },
    ],
  },
  {
    id: 'products-stock',
    title: 'Products & Stock',
    icon: Package,
    items: [
      {
        id: 'products',
        label: 'Products',
        icon: Package,
        groupId: 'products-stock',
        group: 'Products & Stock',
        description: 'Manage laptops, accessories, pricing & specifications',
      },
      {
        id: 'categories-brands',
        label: 'Categories & Brands',
        icon: Layers,
        groupId: 'products-stock',
        group: 'Products & Stock',
        description: 'Top category bar links, featured tiles & official brands',
      },
      {
        id: 'combos',
        label: 'Combo Offers',
        icon: Gift,
        groupId: 'products-stock',
        group: 'Products & Stock',
        description: 'Bundle laptops with accessories at discounted combo prices',
      },
      {
        id: 'stock-requests',
        label: 'Stock Requests',
        icon: Bell,
        groupId: 'products-stock',
        group: 'Products & Stock',
        description: 'Customer restock notifications & WhatsApp alerts',
      },
      {
        id: 'purchases',
        label: 'Suppliers & Purchases',
        icon: PackagePlus,
        groupId: 'products-stock',
        group: 'Products & Stock',
        description: 'Suppliers, stock-in purchases, due payments & statements',
      },
    ],
  },
  {
    id: 'customers',
    title: 'Customers',
    icon: Users,
    items: [
      {
        id: 'customers',
        label: 'Customers & Due',
        icon: Users,
        groupId: 'customers',
        group: 'Customers',
        description: 'Customer directory, order history & due collection',
      },
      {
        id: 'customer-ips',
        label: 'Customer IP Logs',
        icon: Globe,
        groupId: 'customers',
        group: 'Customers',
        description: 'Customer names, phones, addresses & order IP addresses',
      },
      {
        id: 'reviews',
        label: 'Reviews',
        icon: Star,
        groupId: 'customers',
        group: 'Customers',
        description: 'Approve or moderate customer product reviews',
      },
      {
        id: 'questions',
        label: 'Questions & Answers',
        icon: HelpCircle,
        groupId: 'customers',
        group: 'Customers',
        description: 'Reply, approve, hide or delete product questions',
      },
    ],
  },
  {
    id: 'accounts',
    title: 'Accounts',
    icon: Landmark,
    items: [
      {
        id: 'account-ledger',
        label: 'Account Ledger',
        icon: Landmark,
        groupId: 'accounts',
        group: 'Accounts',
        description: 'Revenue, received cash, net profit & due overview',
      },
      {
        id: 'payments',
        label: 'Payments',
        icon: Wallet,
        groupId: 'accounts',
        group: 'Accounts',
        description: 'Checkout methods, bKash/Nagad/Rocket accounts, COD advance & verification',
      },
      {
        id: 'expenses',
        label: 'Expenses',
        icon: Receipt,
        groupId: 'accounts',
        group: 'Accounts',
        description: 'Shop rent, salary, electricity & daily operating expenses',
      },
      {
        id: 'reports',
        label: 'Reports & Accounts',
        icon: BarChart3,
        groupId: 'accounts',
        group: 'Accounts',
        description: 'Invoices, profit statements & financial summaries',
      },
      {
        id: 'daily-closing',
        label: 'Daily Closing Report',
        icon: FileCheck2,
        groupId: 'accounts',
        group: 'Accounts',
        description: "Today's sales, cash, bKash/Nagad, expenses & net PDF closing",
      },
    ],
  },
  {
    id: 'marketing',
    title: 'Marketing & Website',
    icon: Megaphone,
    items: [
      {
        id: 'coupons',
        label: 'Coupons',
        icon: Tag,
        groupId: 'marketing',
        group: 'Marketing & Website',
        description: 'Promo discount codes and validity controls',
      },
      {
        id: 'homepage-editor',
        label: 'Home Page Editor',
        icon: LayoutTemplate,
        groupId: 'marketing',
        group: 'Marketing & Website',
        description: 'Hero slides, promos, banners, featured grid & footer',
      },
      {
        id: 'seo',
        label: 'SEO & Marketing',
        icon: Search,
        groupId: 'marketing',
        group: 'Marketing & Website',
        description: 'Meta tags, AI Suggest, Open Graph, Sitemap & Robots, Schema, Tracking & Redirects',
      },
      {
        id: 'social-inbox',
        label: 'Social & WhatsApp Inbox',
        icon: MessageCircle,
        groupId: 'marketing',
        group: 'Marketing & Website',
        description: 'Incoming WhatsApp, Facebook, Instagram & social messages — chat & reply here',
      },
    ],
  },
  {
    id: 'system',
    title: 'System',
    icon: Settings,
    items: [
      {
        id: 'staff-accounts',
        label: 'Users & Roles',
        icon: UserCog,
        groupId: 'system',
        group: 'System',
        description: 'Add users, assign roles (Owner, Manager, Cashier, Sales Staff, Editor, Viewer) & manage permissions',
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: Settings,
        groupId: 'system',
        group: 'System',
        description: 'Shop profile, delivery charges, Admin PIN, Cloud sync & backup',
      },
    ],
  },
];

const ALL_ADMIN_META: AdminNavMeta[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

function findAdminGroupForTab(tabId: NavTab): AdminNavGroupId {
  const matched = ALL_ADMIN_META.find((m) => m.id === tabId);
  return matched?.groupId ?? 'main';
}

const MOBILE_QUICK_ADMIN_TABS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'pos', label: 'Sales', icon: ShoppingCart },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'stock-requests', label: 'Requests', icon: Bell },
  { id: 'account-ledger', label: 'Ledger', icon: Landmark },
];

export function Layout({
  activeTab,
  onTabChange,
  selectedCategory,
  onSelectCategory,
  featuredTag,
  onSelectFeaturedTag,
  searchQuery,
  onSearchChange,
  adminUnlocked,
  onUnlockAdmin,
  onLockAdmin,
  onSignOutAdmin,
  customerCartOpen,
  onSetCustomerCartOpen,
  adminModalTrigger = 0,
  customerAccountModalTrigger = 0,
  invitePrefill = null,
  onConsumeInvitePrefill,
  onOrderPlacedInvoice,
  categoryLabel = '',
  onOpenCategoryPage,
  onOpenProduct,
  children,
}: LayoutProps) {
  const {
    state,
    cart,
    firebaseUser,
    isFirebaseAdmin,
    adminRole,
    accountRole,
    isReadOnly,
    staffUser,
    staffHasTab,
    canViewFinancials,
    staffSignIn,
    ownerPinUnlock,
    ownerSetupPin,
    adminSignInGoogle,
    adminSignInEmail,
    unlockOwnerWithFirebase,
    updateCartQty,
    removeFromCart,
    clearCart,
    placeCustomerOrderAsync,
    exportBackup,
    backupNeededToday,
    backupReminderDismissedToday,
    dismissBackupReminderToday,
    toasts,
    dismissToast,
    notify,
    orderNotifications,
    unreadOrderCount,
    orderSoundEnabled,
    setOrderSoundEnabled,
    markOrderNotificationRead,
    markAllOrderNotificationsRead,
    customerProfile,
    restockedNotification,
    dismissRestockedNotification,
    markStockRequestNotified,
  } = useStore();
  const isStaff = adminRole === 'staff';
  const hasStaffAccount = Boolean(staffUser);
  const roleMeta = STAFF_ROLE_DEFINITIONS[accountRole] ?? STAFF_ROLE_DEFINITIONS.Viewer;
  const {
    products,
    customers,
    suppliers = [],
    customerOrders = [],
    reviews = [],
    questions = [],
    stockRequests = [],
    settings,
  } = state;

  // Customer 3-line category drawer
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);

  // Customer Login & Profile modal
  const [customerAccountOpen, setCustomerAccountOpen] = useState(false);
  const [customerAccountInitialTab, setCustomerAccountInitialTab] = useState<'account' | 'orders'>('account');
  const [localMyOrdersCount, setLocalMyOrdersCount] = useState<number>(() => getLocalMyOrders().length);

  useEffect(() => {
    return subscribeMyOrdersChange(() => {
      setLocalMyOrdersCount(getLocalMyOrders().length);
    });
  }, []);

  // Private Admin + Accounts Ledger drawer & Owner/Account login modal
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [loginMode, setLoginMode] = useState<'owner' | 'staff'>('owner');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [ownerPinNeedsSetup, setOwnerPinNeedsSetup] = useState(false);
  const [ownerPinBackendOffline, setOwnerPinBackendOffline] = useState(false);
  const [pinStatusRetryCount, setPinStatusRetryCount] = useState(0);
  const [ownerPinSubmitting, setOwnerPinSubmitting] = useState(false);
  const [pinError, setPinError] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [cloudEmailMode, setCloudEmailMode] = useState(false);
  const [cloudEmailInput, setCloudEmailInput] = useState('');
  const [cloudPasswordInput, setCloudPasswordInput] = useState('');
  const [cloudShowPassword, setCloudShowPassword] = useState(false);
  const [cloudSigningIn, setCloudSigningIn] = useState(false);
  const [staffPhoneInput, setStaffPhoneInput] = useState('');
  const [staffPasswordInput, setStaffPasswordInput] = useState('');
  const [staffShowPassword, setStaffShowPassword] = useState(false);
  const [staffLoginError, setStaffLoginError] = useState('');
  const [staffSigningIn, setStaffSigningIn] = useState(false);

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [logoBroken, setLogoBroken] = useState(false);

  // Admin workspace sidebar collapse & quick jump search
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('best_laptop_bd_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [adminMenuSearch, setAdminMenuSearch] = useState('');
  const [openMenuGroup, setOpenMenuGroup] = useState<AdminNavGroupId | null>(() =>
    findAdminGroupForTab(activeTab)
  );
  const [orderBellOpen, setOrderBellOpen] = useState(false);
  const orderBellRef = useRef<HTMLDivElement | null>(null);
  const [searchSuggestionsOpen, setSearchSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchRef = useRef<HTMLDivElement | null>(null);

  const searchSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchCatalogProducts(state.products, searchQuery, 7);
  }, [state.products, searchQuery]);

  useEffect(() => {
    setActiveSuggestionIdx(-1);
  }, [searchQuery]);

  useEffect(() => {
    if (!searchSuggestionsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setSearchSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [searchSuggestionsOpen]);

  useEffect(() => {
    if (!orderBellOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (orderBellRef.current && !orderBellRef.current.contains(e.target as Node)) {
        setOrderBellOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOrderBellOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [orderBellOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('best_laptop_bd_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    setLogoBroken(false);
  }, [settings.logoUrl]);

  // Customer Cart order request form
  const [orderName, setOrderName] = useState('');
  const [orderPhone, setOrderPhone] = useState('');
  const [orderAddress, setOrderAddress] = useState('');
  const [orderPaymentMethod, setOrderPaymentMethod] = useState<PaymentType>('Cash');
  const [orderTransactionId, setOrderTransactionId] = useState('');
  const [orderSenderPhone, setOrderSenderPhone] = useState('');

  useEffect(() => {
    if (customerCartOpen && customerProfile) {
      setOrderName((prev) => prev || customerProfile.name);
      setOrderPhone((prev) => prev || customerProfile.phone);
      setOrderAddress((prev) => prev || customerProfile.address || '');
    } else if (!customerProfile) {
      setOrderName('');
      setOrderPhone('');
      setOrderAddress('');
    }
  }, [customerCartOpen, customerProfile]);

  useEffect(() => {
    if (adminModalTrigger > 0) {
      if (adminUnlocked) {
        setAdminDrawerOpen(true);
      } else {
        setPinInput('');
        setPinConfirmInput('');
        setPinError('');
        setShowPin(false);
        if (invitePrefill) {
          setLoginMode('staff');
          setStaffPhoneInput(invitePrefill.email || invitePrefill.phone || '');
        } else {
          setLoginMode('owner');
          setStaffPhoneInput('');
        }
        setStaffPasswordInput('');
        setStaffShowPassword(false);
        setStaffLoginError('');
        setCloudEmailMode(false);
        setCloudPasswordInput('');
        setCloudShowPassword(false);
        setPinModalOpen(true);
      }
    }
  }, [adminModalTrigger, adminUnlocked, invitePrefill]);

  useEffect(() => {
    if (invitePrefill) {
      setLoginMode('staff');
      setStaffPhoneInput(invitePrefill.email || invitePrefill.phone || '');
      setStaffPasswordInput('');
      setStaffLoginError('');
      setPinModalOpen(true);
    }
  }, [invitePrefill]);

  useEffect(() => {
    if (!pinModalOpen || adminUnlocked) return;
    let active = true;
    setOwnerPinBackendOffline(false);
    void fetch('/api/owner/pin-status')
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          if (active && (res.status === 404 || res.status === 405 || !ct.includes('application/json'))) {
            setOwnerPinBackendOffline(true);
          }
          return null;
        }
        return (await res.json()) as { configured?: boolean };
      })
      .then((json) => {
        if (!active || !json) return;
        setOwnerPinNeedsSetup(json.configured === false);
        setOwnerPinBackendOffline(false);
      })
      .catch(() => {
        if (active) setOwnerPinBackendOffline(true);
      });
    return () => {
      active = false;
    };
  }, [pinModalOpen, adminUnlocked, pinStatusRetryCount]);

  useEffect(() => {
    if (customerAccountModalTrigger > 0) {
      setCustomerAccountInitialTab('orders');
      setCustomerAccountOpen(true);
    }
  }, [customerAccountModalTrigger]);

  const cartQtyCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const cartDeliveryCharge = cart.length > 0 ? settings.defaultDeliveryCharge ?? 0 : 0;
  const cartGrandTotal = cartSubtotal + cartDeliveryCharge;

  const ordersSummary = useMemo(() => {
    const activeOrders = customerOrders.filter(
      (o) =>
        o.status === 'Pending' ||
        o.status === 'Processing' ||
        o.status === 'Out for Delivery'
    );
    const deliveredOrders = customerOrders.filter(
      (o) => o.status === 'Delivered'
    );
    return {
      activeOrders,
      activeCount: activeOrders.length,
      activeTotal: activeOrders.reduce((sum, o) => sum + o.total, 0),
      deliveredCount: deliveredOrders.length,
      deliveredTotal: deliveredOrders.reduce((sum, o) => sum + o.total, 0),
    };
  }, [customerOrders]);

  const pendingReviewsCount = useMemo(
    () => reviews.filter((r) => r.status === 'pending').length,
    [reviews]
  );

  const pendingQuestionsCount = useMemo(
    () => questions.filter((q) => q.status === 'pending').length,
    [questions]
  );

  const openStockRequestsCount = useMemo(
    () => stockRequests.filter((r) => r.status === 'Pending').length,
    [stockRequests]
  );

  const pendingOrdersCount = useMemo(
    () => customerOrders.filter((o) => o.status === 'Pending').length,
    [customerOrders]
  );

  const customerOrdersRedBadgeCount = useMemo(
    () => Math.max(unreadOrderCount, pendingOrdersCount),
    [unreadOrderCount, pendingOrdersCount]
  );

  const activeRestockModalRequests = useMemo(() => {
    if (!restockedNotification) return [];
    const idSet = new Set(restockedNotification.requestIds);
    return stockRequests.filter(
      (r) =>
        idSet.has(r.id) ||
        (r.productId === restockedNotification.productId && r.status === 'Pending')
    );
  }, [restockedNotification, stockRequests]);

  const dueCustomersCount = useMemo(
    () => customers.filter((c) => c.totalDue > 0).length,
    [customers]
  );

  const dueSuppliersCount = useMemo(
    () => suppliers.filter((s) => s.totalDue > 0).length,
    [suppliers]
  );

  const pendingPaymentVerificationsCount = useMemo(
    () =>
      customerOrders.filter(
        (o) =>
          o.status !== 'Cancelled' &&
          (!o.paymentStatus || o.paymentStatus === 'Pending') &&
          !o.isPaid
      ).length,
    [customerOrders]
  );

  const getRedAlertBadge = (tabId: NavTab): number | undefined => {
    if (tabId === 'orders' && customerOrdersRedBadgeCount > 0) {
      return customerOrdersRedBadgeCount;
    }
    if (tabId === 'stock-requests' && openStockRequestsCount > 0) {
      return openStockRequestsCount;
    }
    return undefined;
  };

  const getAdminNavBadge = (tabId: NavTab): number | undefined => {
    if (tabId === 'orders' && customerOrdersRedBadgeCount > 0) {
      return customerOrdersRedBadgeCount;
    }
    if (tabId === 'stock-requests' && openStockRequestsCount > 0) {
      return openStockRequestsCount;
    }
    if (tabId === 'payments' && pendingPaymentVerificationsCount > 0) {
      return pendingPaymentVerificationsCount;
    }
    if (tabId === 'customers' && dueCustomersCount > 0) {
      return dueCustomersCount;
    }
    if (tabId === 'purchases' && dueSuppliersCount > 0) {
      return dueSuppliersCount;
    }
    if (tabId === 'reviews' && pendingReviewsCount > 0) {
      return pendingReviewsCount;
    }
    if (tabId === 'questions' && pendingQuestionsCount > 0) {
      return pendingQuestionsCount;
    }
    return undefined;
  };

  const canUseAdminTab = useMemo(
    () => (tabId: NavTab) =>
      !isStaff || (tabId !== 'staff-accounts' && staffHasTab(tabId)),
    [isStaff, staffHasTab]
  );

  const visibleAdminNavGroups = useMemo(() => {
    if (!isStaff) return ADMIN_NAV_GROUPS;
    return ADMIN_NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => canUseAdminTab(item.id)),
    })).filter((g) => g.items.length > 0);
  }, [isStaff, canUseAdminTab]);

  const filteredAdminNavGroups = useMemo(() => {
    const q = adminMenuSearch.trim().toLowerCase();
    if (!q) return visibleAdminNavGroups;
    return visibleAdminNavGroups
      .map((g) => {
        const groupMatches = g.title.toLowerCase().includes(q);
        return {
          ...g,
          items: groupMatches
            ? g.items
            : g.items.filter(
                (item) =>
                  item.label.toLowerCase().includes(q) ||
                  item.description.toLowerCase().includes(q)
              ),
        };
      })
      .filter((g) => g.items.length > 0);
  }, [visibleAdminNavGroups, adminMenuSearch]);

  useEffect(() => {
    const activeGroup = visibleAdminNavGroups.find((g) =>
      g.items.some((item) => item.id === activeTab)
    );
    if (activeGroup) {
      setOpenMenuGroup(activeGroup.id);
    } else if (visibleAdminNavGroups.length > 0) {
      setOpenMenuGroup((prev) =>
        prev && visibleAdminNavGroups.some((g) => g.id === prev)
          ? prev
          : visibleAdminNavGroups[0].id
      );
    }
  }, [activeTab, visibleAdminNavGroups]);

  const visibleMobileQuickAdminTabs = useMemo(
    () =>
      isStaff
        ? MOBILE_QUICK_ADMIN_TABS.filter((item) => canUseAdminTab(item.id))
        : MOBILE_QUICK_ADMIN_TABS,
    [isStaff, canUseAdminTab]
  );

  const handleOpenAdminAccess = () => {
    if (adminUnlocked) {
      setAdminDrawerOpen(true);
    } else {
      setPinInput('');
      setPinConfirmInput('');
      setPinError('');
      setShowPin(false);
      if (invitePrefill) {
        setLoginMode('staff');
        setStaffPhoneInput(invitePrefill.email || invitePrefill.phone || '');
      } else {
        setLoginMode('owner');
        setStaffPhoneInput('');
      }
      setStaffPasswordInput('');
      setStaffShowPassword(false);
      setStaffLoginError('');
      setCloudEmailMode(false);
      setCloudPasswordInput('');
      setCloudShowPassword(false);
      setPinModalOpen(true);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPinSubmitting) return;
    setPinError('');
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter your Pin Number.');
      return;
    }

    setOwnerPinSubmitting(true);
    try {
      if (ownerPinNeedsSetup) {
        if (trimmedPin.length < 4 || trimmedPin.length > 64) {
          setPinError('Owner PIN must be between 4 and 64 characters.');
          return;
        }
        if (pinConfirmInput.trim() !== trimmedPin) {
          setPinError('PINs do not match. Please enter the same PIN in both fields.');
          return;
        }
        const setupRes = await ownerSetupPin(trimmedPin);
        if (!setupRes.ok) {
          setPinError(setupRes.error || 'Could not save Owner PIN.');
          return;
        }
        setOwnerPinNeedsSetup(false);
        onUnlockAdmin(!isAdminView, 'owner');
        setPinModalOpen(false);
        setPinInput('');
        setPinConfirmInput('');
        setPinError('');
        setAdminDrawerOpen(false);
        onConsumeInvitePrefill?.();
        notify('Owner PIN created & Admin Panel unlocked.', 'success');
        return;
      }

      const res = await ownerPinUnlock(trimmedPin);
      if (res.ok) {
        onUnlockAdmin(!isAdminView, 'owner');
        setPinModalOpen(false);
        setPinInput('');
        setPinConfirmInput('');
        setPinError('');
        setAdminDrawerOpen(false);
        onConsumeInvitePrefill?.();
        notify('Owner Admin Panel unlocked.', 'success');
      } else if (res.notConfigured) {
        setOwnerPinNeedsSetup(true);
        setPinConfirmInput('');
        setPinError('No Owner PIN is set yet. Please confirm a new 4+ character PIN to create it.');
      } else {
        setPinError(res.error || 'Incorrect Pin Number.');
      }
    } finally {
      setOwnerPinSubmitting(false);
    }
  };

  const finishFirebaseOwnerUnlock = (successMsg: string) => {
    const unlockRes = unlockOwnerWithFirebase();
    if (!unlockRes.ok) {
      setPinError(unlockRes.error || 'Could not unlock Admin Panel.');
      return false;
    }
    onUnlockAdmin(!isAdminView, 'owner');
    setPinModalOpen(false);
    setPinInput('');
    setPinConfirmInput('');
    setPinError('');
    setCloudEmailMode(false);
    setCloudPasswordInput('');
    setAdminDrawerOpen(false);
    onConsumeInvitePrefill?.();
    notify(successMsg, 'success');
    return true;
  };

  const handleContinueVerifiedFirebaseOwner = () => {
    setPinError('');
    finishFirebaseOwnerUnlock('Owner Admin Panel unlocked.');
  };

  const handleOwnerGoogleSignIn = async () => {
    if (cloudSigningIn) return;
    setPinError('');
    setCloudSigningIn(true);
    try {
      const res = await adminSignInGoogle();
      if (!res.ok) {
        setPinError(res.error || 'Google sign-in failed.');
        return;
      }
      finishFirebaseOwnerUnlock('Signed in with Google & Admin Panel unlocked.');
    } finally {
      setCloudSigningIn(false);
    }
  };

  const handleOwnerCloudEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cloudSigningIn) return;
    setPinError('');
    const email = cloudEmailInput.trim();
    if (!email || !cloudPasswordInput) {
      setPinError('Please enter both your admin email and password.');
      return;
    }
    setCloudSigningIn(true);
    try {
      const res = await adminSignInEmail(email, cloudPasswordInput);
      if (!res.ok) {
        setPinError(res.error || 'Admin email sign-in failed.');
        return;
      }
      finishFirebaseOwnerUnlock('Signed in & Admin Panel unlocked.');
    } finally {
      setCloudSigningIn(false);
    }
  };

  const handleStaffLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffLoginError('');
    setStaffSigningIn(true);
    try {
      const res = await staffSignIn(staffPhoneInput.trim(), staffPasswordInput);
      if (!res.ok) {
        setStaffLoginError(res.error || 'Account sign-in failed.');
        return;
      }
      onUnlockAdmin(!isAdminView, 'staff', res.staff);
      setPinModalOpen(false);
      setStaffPhoneInput('');
      setStaffPasswordInput('');
      setStaffLoginError('');
      setAdminDrawerOpen(false);
      onConsumeInvitePrefill?.();
      notify(
        res.staff
          ? `Signed in as ${res.staff.name} (${res.staff.customRoleName || res.staff.accountRole}).`
          : 'Signed in to your account.',
        'success'
      );
    } catch (err) {
      setStaffLoginError(
        err instanceof Error ? err.message : 'Account sign-in failed.'
      );
    } finally {
      setStaffSigningIn(false);
    }
  };

  const handleSelectTab = (tab: NavTab) => {
    onTabChange(tab);
    setAdminDrawerOpen(false);
    setCustomerDrawerOpen(false);
  };

  const handleHeaderSearch = (value: string, autoNavigate = false) => {
    onSearchChange(value);
    setSearchSuggestionsOpen(value.trim().length > 0);
    if (
      autoNavigate &&
      activeTab !== 'storefront' &&
      activeTab !== 'category-page' &&
      activeTab !== 'products'
    ) {
      onTabChange('storefront');
    }
  };

  const handleSelectSuggestion = (productId: string) => {
    setSearchSuggestionsOpen(false);
    setMobileSearchOpen(false);
    setActiveSuggestionIdx(-1);
    if (onOpenProduct) {
      onOpenProduct(productId);
    } else {
      const picked = state.products.find((p) => p.id === productId);
      if (picked) {
        onSearchChange(picked.name);
        onTabChange('storefront');
      }
    }
  };

  const renderSearchSuggestionsDropdown = () => {
    if (!searchSuggestionsOpen || !searchQuery.trim() || isAdminView) return null;
    return (
      <div
        role="listbox"
        aria-label="Search suggestions"
        className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
      >
        {searchSuggestions.length === 0 ? (
          <div className="px-4 py-3 text-xs text-slate-500">
            No matching products for &ldquo;{searchQuery.trim()}&rdquo;
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {searchSuggestions.map((prod, idx) => {
              const effPrice = getEffectiveProductPrice(prod);
              const hasDisc = effPrice < prod.sellingPrice;
              const isHighlighted = idx === activeSuggestionIdx;
              return (
                <button
                  key={prod.id}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectSuggestion(prod.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-[#3749BB]/10' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                    {prod.imageUrl ? (
                      <OptimizedImage
                        src={prod.imageUrl}
                        alt={prod.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <HardwareIllustration
                        category={prod.category}
                        brand={prod.brand}
                        className="w-8 h-8"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-1">
                      {prod.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {prod.productCode ? `${prod.productCode} • ` : ''}
                      {prod.brand} &bull; {prod.stock > 0 ? `${prod.stock} in stock` : 'Out of stock'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs sm:text-sm font-bold text-[#EF4A23]">
                      {formatBDT(effPrice)}
                    </p>
                    {hasDisc && (
                      <p className="text-[10px] text-slate-400 line-through">
                        {formatBDT(prod.sellingPrice)}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {searchSuggestions.length > 0 && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setSearchSuggestionsOpen(false);
              setMobileSearchOpen(false);
              if (activeTab !== 'storefront' && activeTab !== 'category-page') {
                onTabChange('storefront');
              }
            }}
            className="w-full px-3 py-2 text-[11px] font-bold text-[#3749BB] bg-slate-50 border-t border-slate-200 hover:bg-slate-100 text-center cursor-pointer"
          >
            View all results for &ldquo;{searchQuery.trim()}&rdquo;
          </button>
        )}
      </div>
    );
  };

  const handleCategoryClick = (cat: 'All' | ProductCategory, label?: string) => {
    if (cat !== 'All' && onOpenCategoryPage) {
      onOpenCategoryPage({
        label: label || cat,
        coreCategory: cat,
      });
      return;
    }
    onSearchChange('');
    onSelectFeaturedTag('');
    onSelectCategory(cat);
    if (activeTab !== 'storefront') {
      onTabChange('storefront');
    }
  };

  const handleCustomerSubPick = (sub: CustomerDrawerSubItem) => {
    if (onOpenCategoryPage) {
      onOpenCategoryPage({
        label: sub.label,
        coreCategory: sub.coreCategory ?? (sub.featuredTag ? 'All' : 'All'),
        featuredTag: sub.featuredTag,
        searchKeyword: sub.searchKeyword,
      });
      setCustomerDrawerOpen(false);
      return;
    }
    if (sub.searchKeyword) {
      onSearchChange(sub.searchKeyword);
    } else {
      onSearchChange('');
    }
    if (sub.featuredTag) {
      onSelectCategory('All');
      onSelectFeaturedTag(sub.featuredTag);
    } else if (sub.coreCategory) {
      onSelectFeaturedTag('');
      onSelectCategory(sub.coreCategory);
    } else {
      onSelectFeaturedTag('');
      onSelectCategory('All');
    }
    onTabChange('storefront');
    setCustomerDrawerOpen(false);
  };

  const handleSubmitCustomerOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!orderName.trim() || !orderPhone.trim()) {
      notify('আপনার নাম এবং মোবাইল নম্বর দিন।', 'error');
      return;
    }
    if (orderPhone.trim().length < 6) {
      notify('সঠিক মোবাইল নম্বর দিন (কমপক্ষে ৬ অক্ষর)।', 'error');
      return;
    }
    const payCfg = settings.paymentConfig ?? createDefaultPaymentConfig(settings);
    const enabledQuickMethods: PaymentType[] = [
      ...(payCfg.methods.cod ? (['Cash'] as PaymentType[]) : []),
      ...(payCfg.methods.bKash ? (['bKash'] as PaymentType[]) : []),
      ...(payCfg.methods.nagad ? (['Nagad'] as PaymentType[]) : []),
      ...(payCfg.methods.rocket ? (['Rocket'] as PaymentType[]) : []),
    ];
    const effectiveMethod: PaymentType = enabledQuickMethods.includes(orderPaymentMethod)
      ? orderPaymentMethod
      : enabledQuickMethods[0] ?? 'Cash';
    const orderGrandTotal = Math.max(0, cartSubtotal + cartDeliveryCharge);
    const codAdvanceAmount =
      effectiveMethod === 'Cash' && payCfg.advancePayment.enabled
        ? payCfg.advancePayment.type === 'percent'
          ? Math.min(
              orderGrandTotal,
              Math.round((orderGrandTotal * Math.min(100, Math.max(0, payCfg.advancePayment.value))) / 100)
            )
          : Math.min(orderGrandTotal, Math.max(0, Math.round(payCfg.advancePayment.value)))
        : 0;
    const codRemainingDue =
      effectiveMethod === 'Cash' ? Math.max(0, orderGrandTotal - codAdvanceAmount) : 0;

    const orderResult = await placeCustomerOrderAsync({
      customerUid: customerProfile?.uid,
      customerAccountId: customerProfile?.uid,
      customerName: orderName.trim(),
      customerPhone: orderPhone.trim(),
      customerEmail: customerProfile?.email || undefined,
      address: orderAddress.trim() || undefined,
      paymentMethod: effectiveMethod,
      transactionId:
        effectiveMethod === 'bKash' ||
        effectiveMethod === 'Nagad' ||
        effectiveMethod === 'Rocket' ||
        codAdvanceAmount > 0
          ? orderTransactionId.trim() || undefined
          : undefined,
      senderPhone:
        effectiveMethod === 'bKash' ||
        effectiveMethod === 'Nagad' ||
        effectiveMethod === 'Rocket' ||
        codAdvanceAmount > 0
          ? orderSenderPhone.trim() || undefined
          : undefined,
      paymentAmount: effectiveMethod === 'Cash' && codAdvanceAmount > 0 ? codAdvanceAmount : orderGrandTotal,
      ...(codAdvanceAmount > 0 ? { advanceAmount: codAdvanceAmount, remainingDue: codRemainingDue } : {}),
      deliveryCharge: cartDeliveryCharge,
      items: cart,
    });
    if (!orderResult.ok) {
      notify(orderResult.error, 'error');
      return;
    }
    const createdOrder = orderResult.order;
    void fetch('/api/orders/whatsapp-notify', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: createdOrder.id,
        orderNumber: createdOrder.orderNumber,
        customerName: createdOrder.customerName,
        customerPhone: createdOrder.customerPhone,
        address: createdOrder.address,
        paymentMethod: createdOrder.paymentMethod,
        transactionId: createdOrder.transactionId,
        productSummary: createdOrder.items
          .map((it) => `${it.productName} × ${it.quantity}`)
          .join(', '),
        total: createdOrder.total,
        status: 'Pending',
      }),
    }).catch(() => undefined);

    notify(
      `ধন্যবাদ ${orderName.trim()}! অর্ডার #${createdOrder.orderNumber} (${formatBDT(createdOrder.total)}) সফলভাবে গ্রহণ করা হয়েছে।`,
      'success'
    );
    clearCart(true);
    setOrderName('');
    setOrderPhone('');
    setOrderAddress('');
    setOrderPaymentMethod('Cash');
    setOrderTransactionId('');
    setOrderSenderPhone('');
    onSetCustomerCartOpen(false);

    if (onOrderPlacedInvoice) {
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
            productCode: prod?.productCode,
            productName: item.productName,
            brand: item.brand,
            warrantyPeriod: prod?.warrantyPeriod || 'Standard Warranty',
            quantity: item.quantity,
            buyingPrice: item.buyingPrice,
            sellingPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          };
        }),
        subtotal: createdOrder.subtotal ?? cartSubtotal,
        discount: 0,
        deliveryCharge: createdOrder.deliveryCharge ?? cartDeliveryCharge,
        total: createdOrder.total,
        paidAmount:
          (createdOrder.paymentMethod || 'Cash') === 'Due' ? 0 : createdOrder.total,
        dueAmount:
          (createdOrder.paymentMethod || 'Cash') === 'Due' ? createdOrder.total : 0,
        profit: createdOrder.items.reduce(
          (sum, i) => sum + (i.unitPrice - i.buyingPrice) * i.quantity,
          0
        ),
        paymentType: createdOrder.paymentMethod || 'Cash',
        transactionId: createdOrder.transactionId,
        senderPhone: createdOrder.senderPhone,
        notes: createdOrder.address ? `Delivery Address: ${createdOrder.address}` : undefined,
      };
      onOrderPlacedInvoice(invoiceSale);
    }
  };

  const isAdminView =
    activeTab !== 'storefront' &&
    activeTab !== 'category-page' &&
    activeTab !== 'product-detail' &&
    activeTab !== 'servicing-center' &&
    activeTab !== 'cart' &&
    activeTab !== 'checkout';

  const effectiveSidebarCollapsed = sidebarCollapsed;

  const appBaseUrl = import.meta.env.BASE_URL || '/';
  const storefrontNewTabHref = appBaseUrl;

  const customerFirstName = customerProfile
    ? customerProfile.username
      ? `@${customerProfile.username}`
      : customerProfile.name.split(' ')[0]
    : '';

  return (
    <div
      className={`min-h-screen ${
        activeTab === 'dashboard' && adminUnlocked
          ? 'bg-[var(--dashboard-bg)]'
          : 'bg-[#F4F6FA]'
      } text-slate-900 flex flex-col overflow-x-clip`}
    >
      {/* Top Deep Navy Header + White Secondary Category Strip */}
      <header className="no-print sticky top-0 z-30 bg-[#081621] text-white shadow-sm border-b border-white/[0.06]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 lg:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Mobile Drawer Trigger + Brand Logo & Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isAdminView && adminUnlocked) {
                  setAdminDrawerOpen(true);
                } else {
                  setCustomerDrawerOpen(true);
                }
              }}
              className="lg:hidden p-1.5 sm:p-2 -ml-1 rounded-lg text-slate-200 hover:bg-white/10 min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer transition-colors"
              aria-label={
                isAdminView && adminUnlocked
                  ? 'Open admin navigation menu'
                  : 'Open product categories menu'
              }
            >
              <Menu className="w-5 h-5" />
            </button>

            {isAdminView && adminUnlocked ? (
              <a
                href={storefrontNewTabHref}
                target="_blank"
                rel="noopener noreferrer"
                title="Open Home Page in New Tab"
                className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap min-w-0 group"
              >
                {settings.logoUrl && !logoBroken ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.shopName}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoBroken(true)}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white object-contain p-0.5 shrink-0 ring-1 ring-white/15"
                  />
                ) : (
                  <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#EF4A23] group-hover:bg-[#d83e19] transition-colors text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Laptop className="w-4 h-4 sm:w-5 sm:h-5" />
                  </span>
                )}
                <span className="font-extrabold text-sm sm:text-xl tracking-tight text-white truncate max-w-[125px] sm:max-w-none">
                  {settings.shopName}
                </span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onSelectFeaturedTag('');
                  onSelectCategory('All');
                  handleSelectTab('storefront');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap min-w-0 group"
              >
                {settings.logoUrl && !logoBroken ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.shopName}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoBroken(true)}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white object-contain p-0.5 shrink-0 ring-1 ring-white/15"
                  />
                ) : (
                  <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#EF4A23] group-hover:bg-[#d83e19] transition-colors text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Laptop className="w-4 h-4 sm:w-5 sm:h-5" />
                  </span>
                )}
                <span className="font-extrabold text-sm sm:text-xl tracking-tight text-white truncate max-w-[125px] sm:max-w-none">
                  {settings.shopName}
                </span>
              </button>
            )}
          </div>

          {/* Center: Wide White Search Input with Typo-Tolerant Live Suggestions (Storefront mode) */}
          {!(isAdminView && adminUnlocked) && (
            <div className="hidden lg:flex flex-1 max-w-xl mx-3" ref={desktopSearchRef}>
              <div className="relative w-full">
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    if (searchQuery.trim()) setSearchSuggestionsOpen(true);
                  }}
                  onChange={(e) => handleHeaderSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && searchSuggestions.length > 0) {
                      e.preventDefault();
                      setSearchSuggestionsOpen(true);
                      setActiveSuggestionIdx((prev) =>
                        prev < searchSuggestions.length - 1 ? prev + 1 : 0
                      );
                    } else if (e.key === 'ArrowUp' && searchSuggestions.length > 0) {
                      e.preventDefault();
                      setActiveSuggestionIdx((prev) =>
                        prev > 0 ? prev - 1 : searchSuggestions.length - 1
                      );
                    } else if (e.key === 'Enter') {
                      if (
                        searchSuggestionsOpen &&
                        activeSuggestionIdx >= 0 &&
                        searchSuggestions[activeSuggestionIdx]
                      ) {
                        e.preventDefault();
                        handleSelectSuggestion(searchSuggestions[activeSuggestionIdx].id);
                      } else {
                        setSearchSuggestionsOpen(false);
                        handleHeaderSearch(searchQuery, true);
                      }
                    } else if (e.key === 'Escape') {
                      if (searchSuggestionsOpen) {
                        setSearchSuggestionsOpen(false);
                      } else if (searchQuery) {
                        onSearchChange('');
                      }
                    }
                  }}
                  placeholder="Search laptops, SSD, router, product ID, ল্যাপটপ..."
                  aria-label="Search products"
                  className="w-full pl-4 pr-16 py-2 text-sm bg-white text-slate-900 placeholder:text-slate-500 border border-transparent rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-[#EF4A23]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      setSearchSuggestionsOpen(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-9 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <Search className="w-4 h-4 text-slate-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                {renderSearchSuggestionsDropdown()}
              </div>
            </div>
          )}

          {/* Right: Offers, Winter Fest (Storefront only), Search, Dark/Light, Account, Cart/POS, Admin */}
          <div className="flex items-center gap-1.5 sm:gap-3.5 lg:gap-4 shrink-0">
            {!isAdminView && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onSelectFeaturedTag('');
                    onSelectCategory('All');
                    handleSelectTab('storefront');
                    window.setTimeout(() => {
                      document
                        .getElementById('storefront-catalog-section')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }}
                  className="hidden lg:flex items-center gap-2 text-left hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <Gift className="w-5 h-5 text-[#EF4A23] shrink-0" />
                  <div className="leading-tight">
                    <p className="text-[13px] font-semibold text-white">Offers</p>
                    <p className="text-[11px] text-slate-400">Latest Offers</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onSelectFeaturedTag('');
                    onSelectCategory('Laptops');
                    handleSelectTab('storefront');
                    window.setTimeout(() => {
                      document
                        .getElementById('storefront-catalog-section')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }}
                  className="hidden xl:flex items-center gap-2 text-left hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <Zap className="w-5 h-5 text-[#EF4A23] shrink-0" />
                  <div className="leading-tight">
                    <p className="text-[13px] font-semibold text-white">Winter Fest</p>
                    <p className="text-[11px] text-slate-400">Special Deals</p>
                  </div>
                </button>
              </>
            )}

            {isAdminView && adminUnlocked && (
              <a
                href={storefrontNewTabHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Open Home Page in a New Tab"
              >
                <Home className="w-3.5 h-3.5 text-emerald-300" />
                <span>Home Page</span>
                <ExternalLink className="w-3 h-3 text-emerald-300" />
              </a>
            )}

            {/* Mobile Toggle Search (Storefront mode only) */}
            {!(isAdminView && adminUnlocked) && (
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer"
                aria-label="Toggle search"
              >
                <Search className="w-5 h-5" />
              </button>
            )}

            {/* Admin New Order Bell Notifications */}
            {adminUnlocked && canUseAdminTab('orders') && (
              <div ref={orderBellRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setOrderBellOpen((v) => !v)}
                  aria-label={`Order notifications (${unreadOrderCount} unread)`}
                  aria-expanded={orderBellOpen}
                  title="New Order Notifications"
                  className="relative inline-flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 rounded-[4px] border border-white/15 bg-white/10 hover:bg-white/20 text-white min-w-[36px] min-h-[36px] sm:min-h-[34px] transition-colors cursor-pointer"
                >
                  <Bell
                    className={`w-4 h-4 shrink-0 ${
                      unreadOrderCount > 0 ? 'text-amber-300' : 'text-slate-200'
                    }`}
                  />
                  {unreadOrderCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4A23] text-white text-[10px] font-bold font-mono-num flex items-center justify-center ring-2 ring-[#081621]">
                      {unreadOrderCount > 99 ? '99+' : unreadOrderCount}
                    </span>
                  )}
                </button>

                {orderBellOpen && (
                  <div className="absolute right-0 mt-2 w-[315px] sm:w-[360px] max-w-[calc(100vw-1rem)] rounded-xl bg-white text-slate-900 border border-slate-200 shadow-2xl z-50 overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Bell className="w-4 h-4 text-[#EF4A23] shrink-0" />
                        <span className="text-xs font-bold truncate">
                          Order Notifications
                        </span>
                        {unreadOrderCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#EF4A23] text-white text-[10px] font-bold font-mono-num">
                            {unreadOrderCount} unread
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setOrderSoundEnabled(!orderSoundEnabled)}
                          title={orderSoundEnabled ? 'Mute order alert sound' : 'Turn on order alert sound'}
                          aria-label={orderSoundEnabled ? 'Mute order alert sound' : 'Turn on order alert sound'}
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {orderSoundEnabled ? (
                            <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                        {unreadOrderCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllOrderNotificationsRead}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-[#3749BB] hover:bg-blue-50 cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                      {orderNotifications.filter((n) => !n.read).length === 0 ? (
                        <div className="px-4 py-8 text-center space-y-1.5">
                          <Bell className="w-7 h-7 text-slate-300 mx-auto" />
                          <p className="text-xs font-semibold text-slate-700">
                            No unread order notifications
                          </p>
                          <p className="text-[11px] text-slate-500">
                            New website orders will appear here in real time.
                          </p>
                        </div>
                      ) : (
                        orderNotifications
                          .filter((n) => !n.read)
                          .map((notif) => (
                            <div
                              key={notif.id}
                              onClick={() => {
                                markOrderNotificationRead(notif.orderId);
                                setOrderBellOpen(false);
                                handleSelectTab('orders');
                              }}
                              className="px-3.5 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start justify-between gap-2.5"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 truncate">
                                    #{notif.orderNumber} · {notif.customerName}
                                  </span>
                                  <span className="text-xs font-bold font-mono-num text-[#EF4A23] shrink-0">
                                    {formatBDT(notif.total)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                  <span className="truncate font-mono-num">
                                    {notif.customerPhone} · {notif.itemCount}{' '}
                                    {notif.itemCount === 1 ? 'item' : 'items'}
                                  </span>
                                  <span className="shrink-0">
                                    {formatDateTime(notif.date)}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markOrderNotificationRead(notif.orderId);
                                }}
                                title="Mark as read"
                                aria-label={`Mark order #${notif.orderNumber} as read`}
                                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 shrink-0 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                      )}
                    </div>

                    <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Active Orders: <strong className="font-mono-num">{ordersSummary.activeCount}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderBellOpen(false);
                          handleSelectTab('orders');
                        }}
                        className="text-xs font-bold text-[#3749BB] hover:underline cursor-pointer"
                      >
                        Open Orders Menu →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Customer Order History Button (Storefront mode only — works for guests & logged-in customers) */}
            {!(isAdminView && adminUnlocked) && (() => {
              const cloudOwn = customerProfile
                ? customerOrders.filter((o) => o.customerUid === customerProfile.uid)
                : [];
              const mergedCount =
                cloudOwn.length > 0
                  ? mergeLocalAndCloudMyOrders(getLocalMyOrders(), cloudOwn).length
                  : localMyOrdersCount;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerAccountInitialTab('orders');
                    setCustomerAccountOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-left px-2 py-1.5 rounded hover:bg-white/5 transition-colors cursor-pointer shrink-0 relative"
                  aria-label="My Orders History"
                  title="My Orders / অর্ডার হিস্ট্রি"
                >
                  <ClipboardList className="w-5 h-5 shrink-0 text-[#EF4A23]" />
                  <div className="hidden sm:block leading-tight">
                    <p className="text-[13px] font-semibold text-white">
                      My Orders
                      {mergedCount > 0 && (
                        <span className="ml-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4A23] text-white text-[10px] font-bold font-mono-num">
                          {mergedCount}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">অর্ডার হিস্ট্রি</p>
                  </div>
                  {mergedCount > 0 && (
                    <span className="sm:hidden absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4A23] text-white text-[9px] font-bold font-mono-num flex items-center justify-center">
                      {mergedCount}
                    </span>
                  )}
                </button>
              );
            })()}

            {/* Customer Account Login / Profile (Storefront mode only) */}
            {!(isAdminView && adminUnlocked) && (
              <button
                type="button"
                onClick={() => {
                  setCustomerAccountInitialTab('account');
                  setCustomerAccountOpen(true);
                }}
                className="inline-flex items-center gap-2 text-left px-1.5 py-1 rounded hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                aria-label="Customer Login and Account"
                title="Customer Login / Account"
              >
                <User className="w-5 h-5 shrink-0 text-[#EF4A23]" />
                <div className="hidden sm:block leading-tight">
                  <p className="text-[13px] font-semibold text-white">Account</p>
                  <p className="text-[11px] text-slate-400 truncate max-w-[100px]">
                    {customerFirstName || 'Register or Login'}
                  </p>
                </div>
              </button>
            )}

            {/* Blue Action Button (Cart on Storefront / POS Bill inside Admin) */}
            {(!(isAdminView && adminUnlocked) || canUseAdminTab('pos')) && (
              <button
                type="button"
                onClick={() => {
                  if (adminUnlocked && isAdminView) {
                    handleSelectTab('pos');
                  } else {
                    handleSelectTab('cart');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-4 sm:py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-semibold rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>
                  {adminUnlocked && isAdminView ? (
                    'Sales'
                  ) : (
                    <>
                      <span className="sm:hidden">Cart</span>
                      <span className="hidden sm:inline">Order Cart</span>
                    </>
                  )}
                </span>
                <span className="px-1.5 py-0.5 text-[11px] font-mono-num bg-black/25 rounded">
                  {cartQtyCount}
                </span>
              </button>
            )}

            {/* Mobile Admin Menu Toggle (shown strictly inside Admin Workspace) */}
            {isAdminView && (
              <button
                type="button"
                onClick={handleOpenAdminAccess}
                className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[4px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-white/15 text-white hover:bg-white/25"
                aria-label="Admin Navigation Menu"
                title="Open Admin Navigation Menu"
              >
                <Menu className="w-4 h-4 shrink-0 text-emerald-400" />
                <span className="hidden sm:inline">Admin Menu</span>
              </button>
            )}
          </div>
        </div>

        {/* White Horizontal Category Menu Strip on Desktop */}
        {!isAdminView && state.homePage?.sectionVisibility?.topCategoryBar !== false && (
          <nav
            aria-label="Product categories"
            className="hidden lg:block bg-white text-slate-800 border-b border-slate-200/90"
          >
            <div className="max-w-[1440px] mx-auto px-6 h-10 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
              {(state.homePage?.topCategoryBar && state.homePage.topCategoryBar.length > 0
                ? state.homePage.topCategoryBar
                : TOP_CATEGORY_BAR_ITEMS
              )
                .filter((item) => item.visible !== false)
                .map((item) => {
                  const isActive =
                    activeTab === 'category-page' &&
                    categoryLabel === item.label;

                  return (
                    <button
                      key={item.id || item.label}
                      type="button"
                      onClick={() => {
                        if (onOpenCategoryPage) {
                          onOpenCategoryPage({
                            label: item.label,
                            coreCategory: item.coreCategory ?? 'All',
                            featuredTag: item.featuredTag,
                            featuredTags: item.featuredTags,
                            searchKeyword: item.searchKeyword,
                          });
                          return;
                        }
                        onSearchChange(item.searchKeyword ?? '');
                        if (item.featuredTag) {
                          onSelectCategory('All');
                          onSelectFeaturedTag(item.featuredTag);
                        } else if (item.coreCategory) {
                          onSelectFeaturedTag('');
                          onSelectCategory(item.coreCategory);
                        }
                        onTabChange('category-page');
                      }}
                      className={`relative text-[13px] font-semibold whitespace-nowrap shrink-0 h-10 flex items-center transition-colors cursor-pointer ${
                        isActive
                          ? 'text-[#EF4A23]'
                          : 'text-slate-700 hover:text-[#EF4A23]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#EF4A23] rounded-t" />
                      )}
                    </button>
                  );
                })}
            </div>
          </nav>
        )}

        {/* Mobile Expandable Search Row (Storefront mode only) */}
        {mobileSearchOpen && !(isAdminView && adminUnlocked) && (
          <div className="lg:hidden px-3 pb-2.5 border-t border-slate-800 pt-2" ref={mobileSearchRef}>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onFocus={() => {
                  if (searchQuery.trim()) setSearchSuggestionsOpen(true);
                }}
                onChange={(e) => handleHeaderSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (
                      searchSuggestionsOpen &&
                      activeSuggestionIdx >= 0 &&
                      searchSuggestions[activeSuggestionIdx]
                    ) {
                      e.preventDefault();
                      handleSelectSuggestion(searchSuggestions[activeSuggestionIdx].id);
                    } else {
                      setSearchSuggestionsOpen(false);
                      handleHeaderSearch(searchQuery, true);
                    }
                  } else if (e.key === 'Escape') {
                    if (searchSuggestionsOpen) setSearchSuggestionsOpen(false);
                    else if (searchQuery) onSearchChange('');
                    else setMobileSearchOpen(false);
                  }
                }}
                placeholder="Search laptops, SSD, router, product ID, ল্যাপটপ..."
                aria-label="Search products"
                className="w-full pl-9 pr-9 py-2 text-sm bg-white text-slate-900 placeholder:text-slate-500 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-[#EF4A23]"
              />
              {(searchQuery || mobileSearchOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery) {
                      onSearchChange('');
                      setSearchSuggestionsOpen(false);
                    } else {
                      setMobileSearchOpen(false);
                    }
                  }}
                  aria-label={searchQuery ? 'Clear search' : 'Close search'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {renderSearchSuggestionsDropdown()}
            </div>
          </div>
        )}

      </header>

      {/* 1. CUSTOMER 3-LINE CATEGORY DRAWER */}
      {customerDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-[1px]"
          onClick={() => setCustomerDrawerOpen(false)}
        >
          <aside
            className="w-80 max-w-[85vw] h-full bg-white border-r border-slate-200 flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 bg-[#081621] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {settings.logoUrl && !logoBroken ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.shopName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoBroken(true)}
                    className="w-7 h-7 rounded-md bg-white object-contain p-0.5 shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-md bg-[#EF4A23] text-white flex items-center justify-center shrink-0">
                    <Laptop className="w-4 h-4" />
                  </span>
                )}
                <span className="font-bold text-sm truncate">
                  {settings.shopName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCustomerDrawerOpen(false)}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                aria-label="Close categories menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {CUSTOMER_DRAWER_CATEGORIES.map((item) => {
                const isExpanded = expandedCat === item.label;
                return (
                  <div key={item.label}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCat((prev) =>
                          prev === item.label ? null : item.label
                        )
                      }
                      className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="text-[15px] font-medium text-slate-900">
                        {item.label}
                      </span>
                      {isExpanded ? (
                        <Minus className="w-4 h-4 text-[#EF4A23] shrink-0" />
                      ) : (
                        <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="bg-slate-50 border-t border-slate-100 px-5 py-2 space-y-1">
                        {item.subItems.map((sub) => (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() => handleCustomerSubPick(sub)}
                            className="w-full py-1.5 text-left text-xs font-medium text-slate-700 hover:text-[#EF4A23] transition-colors cursor-pointer"
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* 2. PRIVATE ADMIN SIDE MENU DRAWER (Mobile / Slide-Over) */}
      {adminDrawerOpen && adminUnlocked && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
          onClick={() => setAdminDrawerOpen(false)}
        >
          <aside
            aria-label="Admin menu drawer"
            className="w-[330px] max-w-[90vw] h-full bg-white border-l border-slate-200 flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Drawer Header */}
            <div className="h-14 px-4 bg-[#081621] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[#3749BB] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm truncate block">
                      {hasStaffAccount ? staffUser?.name || 'User' : 'Owner Admin'}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${roleMeta.badgeClass}`}
                    >
                      {accountRole}
                    </span>
                  </div>
                  {hasStaffAccount && (staffUser?.phone || staffUser?.email) && (
                    <span className="text-[10px] text-slate-300 font-mono-num block truncate">
                      {staffUser.phone || staffUser.email}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdminDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                aria-label="Close admin panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Menu Search Box at Top */}
            <div className="p-3 border-b border-slate-200 bg-slate-50/70 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={adminMenuSearch}
                  onChange={(e) => setAdminMenuSearch(e.target.value)}
                  placeholder="Search menu..."
                  aria-label="Search admin menu"
                  className="w-full min-h-[44px] pl-9 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
                {adminMenuSearch && (
                  <button
                    type="button"
                    onClick={() => setAdminMenuSearch('')}
                    aria-label="Clear menu search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable 6 Collapsible Accordion Groups */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredAdminNavGroups.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    No menu item matches "{adminMenuSearch.trim()}"
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdminMenuSearch('')}
                    className="px-3 py-1.5 rounded-lg bg-[#3749BB] text-white text-xs font-semibold cursor-pointer"
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                <nav aria-label="Admin drawer groups" className="space-y-1.5">
                  {filteredAdminNavGroups.map((group) => {
                    const GroupIcon = group.icon;
                    const theme = ADMIN_NAV_GROUP_THEMES[group.id];
                    const isSearching = adminMenuSearch.trim().length > 0;
                    const isOpen = isSearching || openMenuGroup === group.id;
                    const groupRedCount = group.items.reduce(
                      (sum, item) => sum + (getRedAlertBadge(item.id) ?? 0),
                      0
                    );

                    return (
                      <div
                        key={group.id}
                        className="rounded-xl border border-slate-200/80 overflow-hidden bg-white"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => {
                            if (isSearching) return;
                            setOpenMenuGroup((prev) =>
                              prev === group.id ? null : group.id
                            );
                          }}
                          className={`w-full min-h-[46px] px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            isOpen
                              ? `${theme.openHeaderClass}`
                              : 'bg-white hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-xs ${theme.circleClass}`}
                            >
                              <GroupIcon className="w-3.5 h-3.5" />
                            </span>
                            <span
                              className={`text-[13px] font-bold truncate ${
                                isOpen ? theme.openTextClass : 'text-slate-800'
                              }`}
                            >
                              {group.title}
                            </span>
                          </span>

                          <span className="flex items-center gap-1.5 shrink-0">
                            {!isOpen && groupRedCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
                                {groupRedCount}
                              </span>
                            )}
                            {!isOpen && (
                              <span className="text-[11px] font-semibold font-mono-num text-slate-400">
                                {group.items.length}
                              </span>
                            )}
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="p-1.5 border-t border-slate-100 bg-white space-y-0.5">
                            {group.items.map((item) => {
                              const Icon = item.icon;
                              const isActive = activeTab === item.id;
                              const redCount = getRedAlertBadge(item.id);
                              const secondaryBadge =
                                redCount === undefined
                                  ? getAdminNavBadge(item.id)
                                  : undefined;

                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleSelectTab(item.id)}
                                  className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                                    isActive
                                      ? theme.activeItemClass
                                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                                  }`}
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <Icon
                                      className={`w-4 h-4 shrink-0 ${
                                        isActive
                                          ? theme.activeIconClass
                                          : 'text-slate-400'
                                      }`}
                                    />
                                    <span className="text-[13px] truncate">
                                      {item.label}
                                    </span>
                                  </span>

                                  {redCount !== undefined ? (
                                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center shrink-0">
                                      {redCount}
                                    </span>
                                  ) : secondaryBadge !== undefined ? (
                                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold font-mono-num shrink-0">
                                      {secondaryBadge}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              )}
            </div>

            {/* Compact Fixed Bottom Action Row */}
            <div className="p-2.5 border-t border-slate-200 bg-slate-50 shrink-0">
              <div
                className={`grid gap-1.5 ${
                  canViewFinancials ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                <a
                  href={storefrontNewTabHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setAdminDrawerOpen(false)}
                  title="Open Home Page in New Tab"
                  className="min-h-[44px] px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Home className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Open Home</span>
                </a>

                {canViewFinancials && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminDrawerOpen(false);
                      setExportModalOpen(true);
                    }}
                    title="Export Data (PDF / Excel)"
                    className="min-h-[44px] px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-[#EF4A23]" />
                    <span className="truncate">Export Data</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onLockAdmin();
                    setAdminDrawerOpen(false);
                    notify(
                      hasStaffAccount
                        ? 'Signed out of account session.'
                        : 'Admin Panel locked.',
                      'info'
                    );
                  }}
                  title={hasStaffAccount ? 'Sign Out' : 'Lock Admin Panel'}
                  className="min-h-[44px] px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  {hasStaffAccount ? (
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {hasStaffAccount ? 'Sign Out' : 'Lock'}
                  </span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* 3. CUSTOMER ORDER CART DRAWER */}
      {customerCartOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
          onClick={() => onSetCustomerCartOpen(false)}
        >
          <aside
            className="w-96 max-w-[92vw] h-full bg-white border-l border-slate-200 flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 bg-[#081621] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#EF4A23]" />
                <span className="font-bold text-sm">
                  Order Cart ({cartQtyCount})
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSetCustomerCartOpen(false)}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                aria-label="Close order cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {cart.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <ShoppingCart className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Your cart is empty
                  </p>
                  <p className="text-xs text-slate-500">
                    Open any product and click Buy Now to add it to your cart.
                  </p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {cart.map((item) => {
                      const prod = products.find((p) => p.id === item.productId);
                      const isCombo = Boolean(item.comboItems && item.comboItems.length > 0);
                      return (
                        <div key={item.productId} className="p-3 space-y-2 bg-white">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              {isCombo && (
                                <span className="inline-block px-1.5 py-0.5 bg-[#EF4A23]/10 text-[#EF4A23] text-[10px] font-bold uppercase tracking-wider rounded">
                                  Combo Offer
                                </span>
                              )}
                              <p className="text-xs font-bold text-slate-900 leading-snug">
                                {isCombo ? item.comboTitle || 'Combo Bundle' : prod?.name || 'Product'}
                              </p>
                              {isCombo && item.comboItems && (
                                <ul className="space-y-0.5 text-[11px] text-slate-500">
                                  {item.comboItems.map((ci) => (
                                    <li key={ci.productId} className="truncate">
                                      • {ci.quantity}× {ci.productName}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.productId)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.productId, -1)}
                                className="px-2 py-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-bold font-mono-num">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.productId, 1)}
                                className="px-2 py-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <span className="text-sm font-bold text-[#EF4A23] font-mono-num">
                              {formatBDT(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-mono-num font-semibold">
                        {formatBDT(cartSubtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Delivery Charge</span>
                      <span className="font-mono-num font-semibold">
                        {formatBDT(cartDeliveryCharge)}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Total
                      </span>
                      <span className="text-lg font-extrabold text-[#EF4A23] font-mono-num">
                        {formatBDT(cartGrandTotal)}
                      </span>
                    </div>
                  </div>

                  {!customerProfile && (
                    <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs">
                      <span className="text-blue-900">
                        Already have an account?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSetCustomerCartOpen(false);
                          setCustomerAccountOpen(true);
                        }}
                        className="font-bold text-[#3749BB] hover:underline cursor-pointer"
                      >
                        Login
                      </button>
                    </div>
                  )}

                  <form
                    id="customer-order-checkout-form"
                    onSubmit={handleSubmitCustomerOrder}
                    className="space-y-3 pt-2 border-t border-slate-200"
                  >
                    <p className="text-xs font-bold text-slate-900">
                      Customer Delivery Details
                    </p>
                    <input
                      type="text"
                      required
                      value={orderName}
                      onChange={(e) => setOrderName(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="tel"
                      required
                      value={orderPhone}
                      onChange={(e) => setOrderPhone(e.target.value)}
                      placeholder="Mobile Number (01XXXXXXXXX) *"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <textarea
                      rows={2}
                      value={orderAddress}
                      onChange={(e) => setOrderAddress(e.target.value)}
                      placeholder="Delivery Address (optional)"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {(() => {
                      const payCfg =
                        settings.paymentConfig ?? createDefaultPaymentConfig(settings);
                      const quickMethods: PaymentType[] = [
                        ...(payCfg.methods.cod ? (['Cash'] as PaymentType[]) : []),
                        ...(payCfg.methods.bKash ? (['bKash'] as PaymentType[]) : []),
                        ...(payCfg.methods.nagad ? (['Nagad'] as PaymentType[]) : []),
                        ...(payCfg.methods.rocket ? (['Rocket'] as PaymentType[]) : []),
                      ];
                      const activeMethod = quickMethods.includes(orderPaymentMethod)
                        ? orderPaymentMethod
                        : quickMethods[0] ?? 'Cash';
                      const walletAcc =
                        activeMethod === 'bKash' ||
                        activeMethod === 'Nagad' ||
                        activeMethod === 'Rocket'
                          ? payCfg.accounts[activeMethod]
                          : null;
                      const drawerTotal = Math.max(0, cartSubtotal + cartDeliveryCharge);
                      const drawerAdvance =
                        activeMethod === 'Cash' && payCfg.advancePayment.enabled
                          ? payCfg.advancePayment.type === 'percent'
                            ? Math.min(
                                drawerTotal,
                                Math.round(
                                  (drawerTotal *
                                    Math.min(100, Math.max(0, payCfg.advancePayment.value))) /
                                    100
                                )
                              )
                            : Math.min(
                                drawerTotal,
                                Math.max(0, Math.round(payCfg.advancePayment.value))
                              )
                          : 0;
                      const drawerDue = Math.max(0, drawerTotal - drawerAdvance);

                      return (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Payment Method
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {quickMethods.map((method) => (
                                <button
                                  key={method}
                                  type="button"
                                  onClick={() => setOrderPaymentMethod(method)}
                                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                    activeMethod === method
                                      ? 'bg-[#081621] text-white border-[#081621]'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {method === 'Cash' ? 'COD' : method}
                                </button>
                              ))}
                            </div>
                          </div>

                          {walletAcc && (
                            <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 space-y-2">
                              <p className="text-[11px] font-bold text-slate-800">
                                {activeMethod} ({walletAcc.accountType}):{' '}
                                <span className="font-mono-num text-[#3749BB]">
                                  {walletAcc.accountNumber || settings.phone}
                                </span>
                              </p>
                              {walletAcc.instructions && (
                                <p className="text-[11px] text-slate-600">
                                  {walletAcc.instructions}
                                </p>
                              )}
                              <input
                                type="text"
                                value={orderTransactionId}
                                onChange={(e) => setOrderTransactionId(e.target.value)}
                                placeholder={`${activeMethod} Transaction ID (TrxID)`}
                                className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                              />
                              <input
                                type="tel"
                                value={orderSenderPhone}
                                onChange={(e) => setOrderSenderPhone(e.target.value)}
                                placeholder={`Sender ${activeMethod} Number (optional)`}
                                className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                              />
                            </div>
                          )}

                          {activeMethod === 'Cash' && drawerAdvance > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2 text-[11px]">
                              <div className="flex justify-between font-bold text-amber-900">
                                <span>Advance Required:</span>
                                <span className="font-mono-num">{formatBDT(drawerAdvance)}</span>
                              </div>
                              <div className="flex justify-between text-slate-700">
                                <span>Remaining Due on Delivery:</span>
                                <span className="font-mono-num font-bold text-[#EF4A23]">
                                  {formatBDT(drawerDue)}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={orderTransactionId}
                                onChange={(e) => setOrderTransactionId(e.target.value)}
                                placeholder="Advance TrxID (optional)"
                                className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-amber-200 rounded-md"
                              />
                            </div>
                          )}
                        </>
                      );
                    })()}

                    <button
                      type="submit"
                      className="w-full py-2.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      Confirm Order
                    </button>
                  </form>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* 4. CUSTOMER LOGIN / ACCOUNT & MY ORDERS MODAL */}
      <CustomerAccountModal
        open={customerAccountOpen}
        onClose={() => setCustomerAccountOpen(false)}
        initialTab={customerAccountInitialTab}
      />

      {/* 5. OWNER PIN MODAL (and direct invited account login when ?account= link is used) */}
      {pinModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#081621]/75 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            setPinModalOpen(false);
            onConsumeInvitePrefill?.();
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl max-w-[400px] w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 bg-[#081621] text-white flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EF4A23]/15 border border-[#EF4A23]/30 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5 text-[#EF4A23]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold tracking-tight truncate">
                    {invitePrefill && loginMode === 'staff'
                      ? 'Account Sign In'
                      : ownerPinBackendOffline
                      ? 'Owner Sign In'
                      : ownerPinNeedsSetup
                      ? 'Set Up Owner PIN'
                      : 'Owner PIN'}
                  </h4>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {settings.shopName || 'Best Laptop BD'}
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                    {invitePrefill && loginMode === 'staff'
                      ? 'Assigned Access'
                      : ownerPinBackendOffline
                      ? 'Admin Panel'
                      : ownerPinNeedsSetup
                      ? 'First-Time Admin Setup'
                      : 'Admin Panel'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinModalOpen(false);
                  onConsumeInvitePrefill?.();
                }}
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Close sign in modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {invitePrefill && loginMode === 'staff' ? (
              <form onSubmit={handleStaffLoginSubmit} className="p-6 space-y-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Signing in to{' '}
                      <strong className="font-bold text-slate-900">{invitePrefill.name}</strong>
                    </span>
                    {(invitePrefill.customRoleName || invitePrefill.accountRole) && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                          (invitePrefill.accountRole &&
                            STAFF_ROLE_DEFINITIONS[invitePrefill.accountRole]?.badgeClass) ||
                          'bg-blue-50 text-[#3749BB] border-blue-200'
                        }`}
                      >
                        {invitePrefill.customRoleName || invitePrefill.accountRole}
                      </span>
                    )}
                  </div>
                  {(invitePrefill.email || invitePrefill.phone) && (
                    <span className="block text-[11px] text-slate-500 font-mono-num">
                      {invitePrefill.email || invitePrefill.phone}
                    </span>
                  )}
                </div>

                {adminUnlocked && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      You are currently signed in to another session. Sign in below to switch to{' '}
                      <strong>{invitePrefill.name}</strong>.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number or Gmail
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={staffPhoneInput}
                      onChange={(e) => {
                        setStaffPhoneInput(e.target.value);
                        if (staffLoginError) setStaffLoginError('');
                      }}
                      placeholder="01XXXXXXXXX or example@gmail.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={staffShowPassword ? 'text' : 'password'}
                      autoFocus
                      required
                      value={staffPasswordInput}
                      onChange={(e) => {
                        setStaffPasswordInput(e.target.value);
                        if (staffLoginError) setStaffLoginError('');
                      }}
                      placeholder="Enter account password"
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setStaffShowPassword((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {staffShowPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {staffLoginError && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{staffLoginError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPinModalOpen(false);
                      onConsumeInvitePrefill?.();
                    }}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={staffSigningIn}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
                  >
                    {staffSigningIn ? 'Signing In...' : 'Sign In'}
                  </button>
                </div>
              </form>
            ) : ownerPinBackendOffline ? (
              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with your authorized Owner Google account or Admin email to open the dashboard, orders, products, Users &amp; Roles, and shop settings.
                </p>

                {isFirebaseAdmin && (
                  <button
                    type="button"
                    onClick={handleContinueVerifiedFirebaseOwner}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      Continue as {firebaseUser?.email || 'Owner'}
                    </span>
                  </button>
                )}

                {!cloudEmailMode ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleOwnerGoogleSignIn}
                      disabled={cloudSigningIn}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 shrink-0" />
                      <span>{cloudSigningIn ? 'Signing In...' : 'Continue with Google (Owner)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCloudEmailMode(true);
                        setPinError('');
                      }}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>Sign in with Admin Email &amp; Password</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleOwnerCloudEmailSignIn} className="space-y-3">
                    <div>
                      <label
                        htmlFor="owner-cloud-email-input"
                        className="block text-xs font-semibold text-slate-800 mb-1.5"
                      >
                        Admin Email
                      </label>
                      <input
                        id="owner-cloud-email-input"
                        type="email"
                        autoFocus
                        required
                        autoComplete="email"
                        value={cloudEmailInput}
                        onChange={(e) => {
                          setCloudEmailInput(e.target.value);
                          if (pinError) setPinError('');
                        }}
                        placeholder="owner@gmail.com"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="owner-cloud-password-input"
                        className="block text-xs font-semibold text-slate-800 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="owner-cloud-password-input"
                          type={cloudShowPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={cloudPasswordInput}
                          onChange={(e) => {
                            setCloudPasswordInput(e.target.value);
                            if (pinError) setPinError('');
                          }}
                          placeholder="Enter admin password"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setCloudShowPassword((v) => !v)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label="Toggle password visibility"
                        >
                          {cloudShowPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCloudEmailMode(false);
                          setPinError('');
                        }}
                        className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={cloudSigningIn}
                        className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
                      >
                        {cloudSigningIn ? 'Signing In...' : 'Sign In'}
                      </button>
                    </div>
                  </form>
                )}

                {pinError && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{pinError}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPinError('');
                      setPinStatusRetryCount((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-[#3749BB] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check Owner PIN server</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPinModalOpen(false);
                      setPinConfirmInput('');
                      setCloudEmailMode(false);
                      onConsumeInvitePrefill?.();
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleVerifyPin} className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {ownerPinNeedsSetup
                    ? isFirebaseAdmin
                      ? 'Create a 4–64 character Owner PIN to protect your Admin Panel, orders, products, and shop settings.'
                      : 'Sign in with your verified Owner Google account below first to set up an Owner PIN. Other accounts are automatically blocked.'
                    : 'Enter your Owner PIN to access dashboard, orders, products, Users & Roles, and shop settings.'}
                </p>

                {(!ownerPinNeedsSetup || isFirebaseAdmin) && (
                  <>
                <div>
                  <label
                    htmlFor="owner-pin-number-input"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    {ownerPinNeedsSetup ? 'New Owner PIN (4+ characters)' : 'Pin Number'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="owner-pin-number-input"
                      type={showPin ? 'text' : 'password'}
                      autoFocus
                      required
                      minLength={ownerPinNeedsSetup ? 4 : undefined}
                      maxLength={64}
                      enterKeyHint={ownerPinNeedsSetup ? 'next' : 'go'}
                      autoComplete={ownerPinNeedsSetup ? 'new-password' : 'current-password'}
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        if (pinError) setPinError('');
                      }}
                      placeholder={ownerPinNeedsSetup ? 'Create a secure PIN' : 'Enter Pin Number'}
                      className="w-full min-h-[46px] pl-10 pr-12 py-2.5 text-base font-mono-num tracking-[0.16em] placeholder:tracking-normal placeholder:font-sans text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Toggle Pin Number visibility"
                    >
                      {showPin ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {ownerPinNeedsSetup && (
                  <div>
                    <label
                      htmlFor="owner-pin-confirm-input"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Confirm Owner PIN
                    </label>
                    <div className="relative">
                      <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="owner-pin-confirm-input"
                        type={showPin ? 'text' : 'password'}
                        required
                        minLength={4}
                        maxLength={64}
                        enterKeyHint="go"
                        autoComplete="new-password"
                        value={pinConfirmInput}
                        onChange={(e) => {
                          setPinConfirmInput(e.target.value);
                          if (pinError) setPinError('');
                        }}
                        placeholder="Re-enter your new PIN"
                        className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-base font-mono-num tracking-[0.16em] placeholder:tracking-normal placeholder:font-sans text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {pinError && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{pinError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPinModalOpen(false);
                      setPinConfirmInput('');
                      onConsumeInvitePrefill?.();
                    }}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={ownerPinSubmitting}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
                  >
                    {ownerPinSubmitting
                      ? ownerPinNeedsSetup
                        ? 'Saving...'
                        : 'Unlocking...'
                      : ownerPinNeedsSetup
                      ? 'Save & Unlock'
                      : 'Unlock'}
                  </button>
                </div>
                  </>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  {isFirebaseAdmin ? (
                    <button
                      type="button"
                      onClick={handleContinueVerifiedFirebaseOwner}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#047857] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        Continue as {firebaseUser?.email || 'Owner'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOwnerGoogleSignIn}
                      disabled={cloudSigningIn}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <User className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>
                        {cloudSigningIn ? 'Signing In...' : 'Or sign in with Google (Owner)'}
                      </span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Main Workspace: Persistent Admin Sidebar + Workspace Header + Viewport (Admin) OR Storefront Viewport */}
      {isAdminView && adminUnlocked ? (
        <div className="admin-workspace flex-1 w-full max-w-[1600px] mx-auto flex items-stretch min-h-0">
          {/* Desktop Persistent Accordion Side Menu */}
          <aside
            aria-label="Admin panel navigation"
            className={`no-print hidden lg:flex flex-col shrink-0 bg-white border-r border-slate-200 transition-[width] duration-200 ${
              effectiveSidebarCollapsed ? 'w-[72px]' : 'w-[264px]'
            }`}
          >
            {/* Sidebar Header + Collapse Toggle */}
            <div className="px-3.5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2 bg-slate-50/60">
              {!effectiveSidebarCollapsed && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-bold text-slate-900 truncate">
                      {hasStaffAccount ? staffUser?.name || 'User' : 'Owner Workspace'}
                    </p>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 max-w-[110px] truncate ${roleMeta.badgeClass}`}
                      title={
                        hasStaffAccount
                          ? staffUser?.customRoleName || accountRole
                          : accountRole
                      }
                    >
                      {hasStaffAccount
                        ? staffUser?.customRoleName || accountRole
                        : accountRole}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {hasStaffAccount
                      ? staffUser?.phone || staffUser?.email || roleMeta.tagline
                      : firebaseUser?.email || 'Local Store Mode'}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className={`p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer ${
                  effectiveSidebarCollapsed ? 'mx-auto' : ''
                }`}
                title={
                  effectiveSidebarCollapsed ? 'Expand Admin Sidebar' : 'Collapse Admin Sidebar'
                }
                aria-label={
                  effectiveSidebarCollapsed ? 'Expand Admin Sidebar' : 'Collapse Admin Sidebar'
                }
              >
                {effectiveSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Menu Search Box at Top */}
            {!effectiveSidebarCollapsed && (
              <div className="px-2.5 pt-2.5 pb-2 border-b border-slate-100 bg-slate-50/50">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={adminMenuSearch}
                    onChange={(e) => setAdminMenuSearch(e.target.value)}
                    placeholder="Search menu..."
                    aria-label="Search sidebar menu"
                    className="w-full min-h-[40px] pl-8 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                  {adminMenuSearch && (
                    <button
                      type="button"
                      onClick={() => setAdminMenuSearch('')}
                      aria-label="Clear sidebar search"
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Accordion Navigation Links */}
            <nav className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {effectiveSidebarCollapsed ? (
                visibleAdminNavGroups.map((group) => (
                  <div key={group.id} className="space-y-1 pb-2 border-b border-slate-100 last:border-b-0">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      const redCount = getRedAlertBadge(item.id);
                      const theme = ADMIN_NAV_GROUP_THEMES[group.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectTab(item.id)}
                          title={item.label}
                          className={`relative w-full min-h-[44px] flex items-center justify-center px-2 py-2 rounded-lg transition-colors cursor-pointer ${
                            active
                              ? theme.activeItemClass
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? theme.activeIconClass : 'text-slate-400'
                            }`}
                          />
                          {redCount !== undefined && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              ) : filteredAdminNavGroups.length === 0 ? (
                <div className="py-6 px-3 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    No matching menu item
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdminMenuSearch('')}
                    className="px-2.5 py-1 rounded-md bg-[#3749BB] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {filteredAdminNavGroups.map((group) => {
                      const GroupIcon = group.icon;
                      const theme = ADMIN_NAV_GROUP_THEMES[group.id];
                      const isSearching = adminMenuSearch.trim().length > 0;
                      const isOpen = isSearching || openMenuGroup === group.id;
                      const groupRedCount = group.items.reduce(
                        (sum, item) => sum + (getRedAlertBadge(item.id) ?? 0),
                        0
                      );

                      return (
                        <div
                          key={group.id}
                          className="pb-1.5 border-b border-slate-100 last:border-b-0"
                        >
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => {
                              if (isSearching) return;
                              setOpenMenuGroup((prev) =>
                                prev === group.id ? null : group.id
                              );
                            }}
                            className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                              isOpen
                                ? theme.openHeaderClass
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${theme.circleClass}`}
                              >
                                <GroupIcon className="w-3.5 h-3.5" />
                              </span>
                              <span
                                className={`text-xs font-bold truncate ${
                                  isOpen ? theme.openTextClass : 'text-slate-800'
                                }`}
                              >
                                {group.title}
                              </span>
                            </span>

                            <span className="flex items-center gap-1.5 shrink-0">
                              {!isOpen && groupRedCount > 0 && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
                                  {groupRedCount}
                                </span>
                              )}
                              {!isOpen && (
                                <span className="text-[11px] font-semibold font-mono-num text-slate-400">
                                  {group.items.length}
                                </span>
                              )}
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                            </span>
                          </button>

                          {isOpen && (
                            <div className="py-1 border-t border-slate-100 bg-white space-y-0.5">
                              {group.items.map((item) => {
                                const Icon = item.icon;
                                const active = activeTab === item.id;
                                const redCount = getRedAlertBadge(item.id);
                                const secondaryBadge =
                                  redCount === undefined
                                    ? getAdminNavBadge(item.id)
                                    : undefined;

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleSelectTab(item.id)}
                                    title={item.description}
                                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                                      active
                                        ? theme.activeItemClass
                                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <Icon
                                        className={`w-4 h-4 shrink-0 ${
                                          active ? theme.activeIconClass : 'text-slate-400'
                                        }`}
                                      />
                                      <span className="truncate">{item.label}</span>
                                    </span>

                                    {redCount !== undefined ? (
                                      <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center shrink-0">
                                        {redCount}
                                      </span>
                                    ) : secondaryBadge !== undefined ? (
                                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold font-mono-num shrink-0">
                                        {secondaryBadge}
                                      </span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </nav>

            {/* Compact Fixed Sidebar Footer Actions */}
            <div className="p-2 border-t border-slate-200 bg-slate-50/90 shrink-0">
              {!effectiveSidebarCollapsed ? (
                <div className="space-y-1.5">
                  <div
                    className={`grid gap-1.5 ${
                      canViewFinancials ? 'grid-cols-3' : 'grid-cols-2'
                    }`}
                  >
                    <a
                      href={storefrontNewTabHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open Home Page in New Tab"
                      className="min-h-[44px] px-1.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <Home className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Home</span>
                    </a>
                    {canViewFinancials && (
                      <button
                        type="button"
                        onClick={() => setExportModalOpen(true)}
                        title="Export Data (PDF / Excel)"
                        className="min-h-[44px] px-1.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-[#EF4A23]" />
                        <span className="truncate">Export</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onLockAdmin();
                        setAdminDrawerOpen(false);
                        notify(
                          hasStaffAccount
                            ? 'Signed out of account session.'
                            : 'Admin Panel locked.',
                          'info'
                        );
                      }}
                      title={hasStaffAccount ? 'Sign Out' : 'Lock Admin Panel'}
                      className="min-h-[44px] px-1.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {hasStaffAccount ? (
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {hasStaffAccount ? 'Sign Out' : 'Lock'}
                      </span>
                    </button>
                  </div>
                  {!hasStaffAccount && isFirebaseAdmin && onSignOutAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdminDrawerOpen(false);
                        onSignOutAdmin();
                        notify('Signed out of Cloud Sync account.', 'info');
                      }}
                      className="w-full py-1.5 px-2 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      title="Sign out of Cloud Sync"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out Cloud Sync</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <a
                    href={storefrontNewTabHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] p-2 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center cursor-pointer"
                    title="Open Home Page in New Tab"
                    aria-label="Open Home Page in New Tab"
                  >
                    <Home className="w-4 h-4" />
                  </a>
                  {canViewFinancials && (
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      className="w-full min-h-[44px] p-2 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-[#EF4A23] flex items-center justify-center cursor-pointer"
                      title="Export Data (PDF / Excel)"
                      aria-label="Export Data (PDF / Excel)"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onLockAdmin();
                      setAdminDrawerOpen(false);
                      notify(
                        hasStaffAccount
                          ? 'Signed out of account session.'
                          : 'Admin Panel locked.',
                        'info'
                      );
                    }}
                    className="w-full min-h-[44px] p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                    title={hasStaffAccount ? 'Sign out of session' : 'Lock Admin Panel'}
                    aria-label={hasStaffAccount ? 'Sign out of session' : 'Lock Admin Panel'}
                  >
                    {hasStaffAccount ? (
                      <LogOut className="w-4 h-4" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Main Admin Workspace Column */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Mobile & Tablet Quick-Access Admin Bar */}
            <div className="no-print lg:hidden bg-white text-slate-700 border-b border-slate-200">
              <div className="px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-xs font-medium">
                <div className="flex items-center gap-1.5 shrink-0">
                  {visibleMobileQuickAdminTabs.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const badgeCount = getAdminNavBadge(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#081621] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                        {badgeCount && (
                          <span className="px-1.5 rounded-full bg-[#EF4A23] text-white text-[10px] font-bold font-mono-num">
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleOpenAdminAccess}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-50 text-[#3749BB] border border-blue-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Menu className="w-3.5 h-3.5" />
                    <span>All Menus</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Admin Workspace Header Bar (Desktop) */}
            {(() => {
              const activeMeta = ALL_ADMIN_META.find((m) => m.id === activeTab);
              const ActiveIcon = activeMeta?.icon ?? LayoutDashboard;
              return (
                <div className="no-print hidden lg:flex items-center justify-between gap-4 px-8 py-4 bg-white/90 backdrop-blur-sm border-b border-slate-200/90">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#3749BB] flex items-center justify-center shrink-0">
                      <ActiveIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h1 className="text-[17px] font-bold text-slate-900 truncate">
                          {activeMeta?.label ?? 'Admin Panel'}
                        </h1>
                        {activeMeta?.group && (
                          <span className="text-[11px] font-medium text-slate-400">
                            · {activeMeta.group}
                          </span>
                        )}
                      </div>
                      {activeMeta?.description && (
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {activeMeta.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${roleMeta.badgeClass}`}
                    >
                      {hasStaffAccount
                        ? staffUser?.customRoleName || accountRole
                        : accountRole}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiAssistantOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI Assistant</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 lg:py-7 pb-24 lg:pb-12">
              {isReadOnly && (
                <div className="no-print mb-4 bg-slate-100 border border-slate-300 rounded-xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
                  <Eye className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>
                    <strong>Read-Only Viewer Mode:</strong> You can inspect Dashboard and Reports, but editing or deleting records is disabled.
                  </span>
                </div>
              )}
              {!isStaff && backupNeededToday && !backupReminderDismissedToday && (
                <div className="no-print mb-5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-2.5 text-amber-900">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                    <div className="text-xs sm:text-sm">
                      <span className="font-bold">Daily Backup Reminder:</span>{' '}
                      <span>
                        Today&apos;s JSON backup has not been exported yet. Download a backup to keep your store data safe.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={exportBackup}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Today&apos;s Backup</span>
                    </button>
                    <button
                      type="button"
                      onClick={dismissBackupReminderToday}
                      className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer"
                    >
                      Dismiss Today
                    </button>
                  </div>
                </div>
              )}
              {children}
            </main>

            {/* Floating Admin AI Assistant Trigger (available on every Admin Panel option) */}
            <button
              type="button"
              onClick={() => setAiAssistantOpen(true)}
              className="no-print fixed bottom-18 right-4 lg:bottom-6 lg:right-6 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-sm font-medium shadow-lg transition-colors cursor-pointer"
              aria-label="Open Admin AI Assistant"
              title="Admin AI Assistant"
            >
              <Bot className="w-4 h-4" />
              <span>AI Assistant</span>
            </button>
          </div>
        </div>
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-20 lg:pb-10">
          {children}
        </main>
      )}

      {/* Mobile Bottom Tab Bar (Admin Workspace quick bar vs Storefront navigation) */}
      {isAdminView && adminUnlocked ? (
        <nav
          className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-[54px] bg-[#081621]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-5 text-[11px] text-slate-300"
          aria-label="Mobile admin navigation"
        >
          {visibleMobileQuickAdminTabs.slice(0, 3).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-[#EF4A23] font-semibold' : 'text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
          <a
            href={storefrontNewTabHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-0.5 text-emerald-300 hover:text-emerald-200 cursor-pointer"
            title="Open Home Page in New Tab"
          >
            <ExternalLink className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Home Tab</span>
          </a>
          <button
            type="button"
            onClick={handleOpenAdminAccess}
            className="flex flex-col items-center justify-center gap-0.5 text-slate-300 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Menus</span>
          </button>
        </nav>
      ) : (
        <nav
          className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-[52px] bg-[#081621]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-5 text-[11px] text-slate-300"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            onClick={() => handleCategoryClick('All')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'storefront' &&
              selectedCategory === 'All' &&
              !featuredTag
                ? 'text-[#EF4A23] font-semibold'
                : 'text-slate-300'
            }`}
          >
            <Home className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Home</span>
          </button>

          <button
            type="button"
            onClick={() => handleCategoryClick('Laptops', 'Laptop')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              (activeTab === 'storefront' || activeTab === 'category-page') &&
              selectedCategory === 'Laptops'
                ? 'text-[#EF4A23] font-semibold'
                : 'text-slate-300'
            }`}
          >
            <Laptop className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Laptops</span>
          </button>

          <button
            type="button"
            onClick={() => handleCategoryClick('Accessories', 'Accessories')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              (activeTab === 'storefront' || activeTab === 'category-page') &&
              selectedCategory === 'Accessories'
                ? 'text-[#EF4A23] font-semibold'
                : 'text-slate-300'
            }`}
          >
            <Mouse className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Accessories</span>
          </button>

          <button
            type="button"
            onClick={() => onSetCustomerCartOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              customerCartOpen ? 'text-[#EF4A23] font-semibold' : 'text-slate-300'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="truncate max-w-full px-1">Cart ({cartQtyCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomerAccountInitialTab(localMyOrdersCount > 0 && !customerProfile ? 'orders' : 'account');
              setCustomerAccountOpen(true);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              customerAccountOpen || customerProfile
                ? 'text-[#EF4A23] font-semibold'
                : 'text-slate-300'
            }`}
          >
            <User className="w-4 h-4" />
            <span className="truncate max-w-full px-1">
              {customerFirstName || (localMyOrdersCount > 0 ? `Orders (${localMyOrdersCount})` : 'Account')}
            </span>
          </button>
        </nav>
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="no-print fixed bottom-16 lg:bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
          role="status"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start gap-2.5 px-4 py-3 rounded-lg border shadow-md bg-white text-sm ${
                toast.type === 'error'
                  ? 'border-red-200 text-red-800'
                  : toast.type === 'info'
                  ? 'border-blue-200 text-blue-900'
                  : 'border-emerald-200 text-emerald-900'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : toast.type === 'info' ? (
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <p className="leading-snug font-medium">{toast.text}</p>
                {adminUnlocked && toast.orderId && (
                  <button
                    type="button"
                    onClick={() => {
                      markOrderNotificationRead(toast.orderId!);
                      dismissToast(toast.id);
                      handleSelectTab('orders');
                    }}
                    className="text-xs font-bold text-[#3749BB] hover:underline cursor-pointer"
                  >
                    {toast.actionLabel || 'View Order'} →
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {/* Unified Data Export Modal (Finance-Permitted Only) */}
      {adminUnlocked && canViewFinancials && (
        <DataExportModal
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          activeTab={activeTab}
        />
      )}

      {/* Global Context-Aware Admin AI Assistant Drawer */}
      {adminUnlocked && (
        <AdminAiAssistantPanel
          open={aiAssistantOpen}
          onClose={() => setAiAssistantOpen(false)}
          activeTab={activeTab}
          activeTabLabel={
            ALL_ADMIN_META.find((m) => m.id === activeTab)?.label ?? 'Admin Panel'
          }
          canViewFinancials={canViewFinancials}
          canUseTab={canUseAdminTab}
          onNavigate={(tab) => {
            handleSelectTab(tab);
            setAiAssistantOpen(false);
          }}
        />
      )}

      {/* Back-in-Stock Customer Notification Modal for Admin (0 -> > 0 stock) */}
      {adminUnlocked && restockedNotification && activeRestockModalRequests.length > 0 && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={dismissRestockedNotification}
        >
          <div
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 bg-[#081621] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <PackageCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Product Back in Stock — Notify Customers
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {restockedNotification.productName} ({restockedNotification.newStock} pcs ·{' '}
                    {formatBDT(restockedNotification.sellingPrice)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissRestockedNotification}
                className="p-1 text-slate-300 hover:text-white rounded cursor-pointer"
                aria-label="Close restock alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              <p className="text-xs text-slate-600">
                You updated stock from <span className="font-bold">0</span> to{' '}
                <span className="font-bold text-emerald-700">{restockedNotification.newStock}</span>.
                The customer{activeRestockModalRequests.length > 1 ? 's' : ''} below requested a restock alert:
              </p>

              <div className="space-y-2.5">
                {activeRestockModalRequests.map((req) => {
                  const waHref = buildBackInStockWhatsAppUrl({
                    customerName: req.customerName,
                    customerPhone: req.customerPhone,
                    productName: restockedNotification.productName,
                    price: restockedNotification.sellingPrice,
                    stock: restockedNotification.newStock,
                    shopName: settings.shopName,
                  });
                  return (
                    <div
                      key={req.id}
                      className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {req.customerName}
                          </p>
                          <p className="text-xs font-mono-num font-bold text-[#3749BB]">
                            {req.customerPhone}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Requested: {formatDateTime(req.date)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            req.status === 'Notified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Contact on WhatsApp</span>
                        </a>
                        {req.status === 'Pending' ? (
                          <button
                            type="button"
                            onClick={() => markStockRequestNotified(req.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark as notified</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Notified</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  dismissRestockedNotification();
                  handleSelectTab('stock-requests');
                }}
                className="text-xs font-bold text-[#3749BB] hover:underline cursor-pointer"
              >
                View All Stock Requests →
              </button>
              <button
                type="button"
                onClick={dismissRestockedNotification}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
