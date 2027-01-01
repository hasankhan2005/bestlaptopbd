import {
  CustomRoleBadgeTone,
  NavTab,
  STAFF_USER_ROLES,
  StaffAccountPublic,
  StaffUserRole,
} from '../types/store';

export const BASE_ROLES_FOR_CUSTOM: Exclude<StaffUserRole, 'Owner'>[] = [
  'Manager',
  'Cashier',
  'Sales Staff',
  'Editor',
  'Viewer',
];

export const CUSTOM_ROLE_BADGE_TONES: Record<
  CustomRoleBadgeTone,
  { label: string; badgeClass: string; panelBorderClass: string; swatchClass: string }
> = {
  indigo: {
    label: 'Indigo',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    panelBorderClass: 'border-indigo-200 bg-indigo-50/60 text-indigo-950',
    swatchClass: 'bg-indigo-600',
  },
  emerald: {
    label: 'Emerald',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    panelBorderClass: 'border-emerald-200 bg-emerald-50/60 text-emerald-950',
    swatchClass: 'bg-emerald-600',
  },
  amber: {
    label: 'Amber',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    panelBorderClass: 'border-amber-200 bg-amber-50/60 text-amber-950',
    swatchClass: 'bg-amber-500',
  },
  rose: {
    label: 'Rose',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    panelBorderClass: 'border-rose-200 bg-rose-50/60 text-rose-950',
    swatchClass: 'bg-rose-600',
  },
  cyan: {
    label: 'Cyan',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    panelBorderClass: 'border-cyan-200 bg-cyan-50/60 text-cyan-950',
    swatchClass: 'bg-cyan-600',
  },
  violet: {
    label: 'Violet',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    panelBorderClass: 'border-violet-200 bg-violet-50/60 text-violet-950',
    swatchClass: 'bg-violet-600',
  },
};

export function getDisplayRoleName(
  staff?: Pick<StaffAccountPublic, 'accountRole' | 'customRoleName'> | null
): string {
  if (!staff) return 'Owner';
  const custom = typeof staff.customRoleName === 'string' ? staff.customRoleName.trim() : '';
  return custom || staff.accountRole;
}

export interface ManageablePermissionOption {
  id: NavTab;
  label: string;
  group: 'Operations & Finance' | 'Catalog & Inventory' | 'Storefront, Marketing & Settings';
  description: string;
  sensitive?: boolean;
}

export const MANAGEABLE_PERMISSION_OPTIONS: ManageablePermissionOption[] = [
  // Operations & Finance
  {
    id: 'dashboard',
    label: 'Dashboard',
    group: 'Operations & Finance',
    description: 'Overview KPIs, daily sales charts, profit & low-stock alerts',
    sensitive: true,
  },
  {
    id: 'orders',
    label: 'Customer Orders',
    group: 'Operations & Finance',
    description: 'View storefront orders, update status & mark delivered',
  },
  {
    id: 'pos',
    label: 'Sales',
    group: 'Operations & Finance',
    description: 'View all completed sales, payments & invoices',
  },
  {
    id: 'customers',
    label: 'Customers & Due',
    group: 'Operations & Finance',
    description: 'Customer directory, purchase history & due collection',
    sensitive: true,
  },
  {
    id: 'customer-ips',
    label: 'Customer IP Logs',
    group: 'Operations & Finance',
    description: 'Serial table of customer names, phones, addresses & order IP addresses',
    sensitive: true,
  },
  {
    id: 'account-ledger',
    label: 'Account Ledger',
    group: 'Operations & Finance',
    description: 'Revenue, received cash, expenses & net profit overview',
    sensitive: true,
  },
  {
    id: 'reports',
    label: 'Reports & Accounts',
    group: 'Operations & Finance',
    description: 'Sales invoices, best brands, dead stock & top customers',
    sensitive: true,
  },
  {
    id: 'expenses',
    label: 'Expenses',
    group: 'Operations & Finance',
    description: 'Record shop rent, salary, electricity & daily operating costs',
    sensitive: true,
  },
  {
    id: 'daily-closing',
    label: 'Daily Closing Report',
    group: 'Operations & Finance',
    description: "Today's sales, cash, bKash/Nagad, expenses & PDF closing",
    sensitive: true,
  },
  {
    id: 'payments',
    label: 'Payments',
    group: 'Operations & Finance',
    description: 'Payment methods, mobile wallets, COD advance, transactions, verification & gateway (Owner & Manager)',
    sensitive: true,
  },

  // Catalog & Inventory
  {
    id: 'products',
    label: 'Products',
    group: 'Catalog & Inventory',
    description: 'View & manage laptops, accessories, pricing & stock',
  },
  {
    id: 'categories-brands',
    label: 'Categories & Brands',
    group: 'Catalog & Inventory',
    description: 'Manage top category links, featured tiles & brands',
  },
  {
    id: 'combos',
    label: 'Combo Offers',
    group: 'Catalog & Inventory',
    description: 'Create & manage laptop + accessory bundle offers',
  },
  {
    id: 'purchases',
    label: 'Suppliers & Purchases',
    group: 'Catalog & Inventory',
    description: 'Manage suppliers, stock-in purchases & supplier due payments',
    sensitive: true,
  },
  {
    id: 'stock-requests',
    label: 'Stock Requests',
    group: 'Catalog & Inventory',
    description: 'Customer restock request alerts & WhatsApp notifications',
  },

  // Storefront, Marketing & Settings
  {
    id: 'coupons',
    label: 'Coupons',
    group: 'Storefront, Marketing & Settings',
    description: 'Create & control promotional discount coupon codes',
  },
  {
    id: 'reviews',
    label: 'Reviews',
    group: 'Storefront, Marketing & Settings',
    description: 'Approve, reject or moderate customer product reviews',
  },
  {
    id: 'questions',
    label: 'Questions & Answers',
    group: 'Storefront, Marketing & Settings',
    description: 'Answer, approve or hide customer product Q&A',
  },
  {
    id: 'homepage-editor',
    label: 'Home Page Editor',
    group: 'Storefront, Marketing & Settings',
    description: 'Edit hero slides, promos, banners, blog & footer',
  },
  {
    id: 'seo',
    label: 'SEO & Marketing',
    group: 'Storefront, Marketing & Settings',
    description: 'Meta titles, AI SEO, OpenGraph, Sitemap, Schema, Tracking & Redirects (Owner & Manager)',
    sensitive: true,
  },
  {
    id: 'social-inbox',
    label: 'Social & WhatsApp Inbox',
    group: 'Storefront, Marketing & Settings',
    description: 'Reply to WhatsApp, Facebook, Instagram, YouTube, TikTok & Telegram messages in one place',
  },
  {
    id: 'staff-accounts',
    label: 'Users & Roles',
    group: 'Storefront, Marketing & Settings',
    description: 'Owner only: create users, assign roles & manage access',
    sensitive: true,
  },
  {
    id: 'settings',
    label: 'Settings',
    group: 'Storefront, Marketing & Settings',
    description: 'Shop profile, delivery charges, notifications, cloud sync & backup',
    sensitive: true,
  },
];

export const ALL_MANAGEABLE_PERMISSION_TABS: NavTab[] = MANAGEABLE_PERMISSION_OPTIONS.map(
  (o) => o.id
);

export const DEFAULT_MANAGED_TABS: NavTab[] = ['pos', 'orders'];

export const FINANCE_SENSITIVE_TABS: ReadonlySet<NavTab> = new Set<NavTab>([
  'dashboard',
  'account-ledger',
  'payments',
  'reports',
  'daily-closing',
  'purchases',
  'expenses',
]);

export const CUSTOMER_DUE_SENSITIVE_TABS: ReadonlySet<NavTab> = new Set<NavTab>([
  'dashboard',
  'account-ledger',
  'customers',
  'reports',
  'daily-closing',
]);

const MANAGEABLE_SET = new Set<NavTab>(ALL_MANAGEABLE_PERMISSION_TABS);

export interface StaffRoleDefinition {
  role: StaffUserRole;
  label: string;
  tagline: string;
  canSummary: string;
  cannotSummary: string;
  badgeClass: string;
  dotClass: string;
  panelBorderClass: string;
  defaultTabs: NavTab[];
  allowedMaxTabs: NavTab[];
  canViewFinancials: boolean;
  readOnly: boolean;
}

const MANAGER_TABS: NavTab[] = [
  'dashboard',
  'orders',
  'payments',
  'products',
  'categories-brands',
  'combos',
  'stock-requests',
  'purchases',
  'customers',
  'account-ledger',
  'reports',
  'daily-closing',
  'expenses',
  'coupons',
  'reviews',
  'questions',
  'seo',
  'social-inbox',
];

const CASHIER_TABS: NavTab[] = ['pos', 'orders'];
const SALES_STAFF_TABS: NavTab[] = ['orders'];
const EDITOR_TABS: NavTab[] = ['products', 'homepage-editor'];
const VIEWER_TABS: NavTab[] = ['dashboard', 'reports'];

export const STAFF_ROLE_DEFINITIONS: Record<StaffUserRole, StaffRoleDefinition> = {
  Owner: {
    role: 'Owner',
    label: 'Owner',
    tagline: 'Full shop & system control',
    canSummary: 'Full access to everything including Users & Roles, profit, suppliers, and shop settings.',
    cannotSummary: 'No restrictions.',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    dotClass: 'bg-purple-600',
    panelBorderClass: 'border-purple-200 bg-purple-50/70 text-purple-950',
    defaultTabs: [...ALL_MANAGEABLE_PERMISSION_TABS],
    allowedMaxTabs: [...ALL_MANAGEABLE_PERMISSION_TABS],
    canViewFinancials: true,
    readOnly: false,
  },
  Manager: {
    role: 'Manager',
    label: 'Manager',
    tagline: 'Operations, stock & reports',
    canSummary: 'Manage products, stock, orders, purchases and reports; can see purchase price and profit.',
    cannotSummary: 'Cannot create/edit Users & Roles or change Shop Settings.',
    badgeClass: 'bg-blue-100 text-[#3749BB] border-blue-200',
    dotClass: 'bg-[#3749BB]',
    panelBorderClass: 'border-blue-200 bg-blue-50/70 text-slate-900',
    defaultTabs: [...MANAGER_TABS],
    allowedMaxTabs: [...MANAGER_TABS],
    canViewFinancials: true,
    readOnly: false,
  },
  Cashier: {
    role: 'Cashier',
    label: 'Cashier',
    tagline: 'Sales & customer orders',
    canSummary: 'View sales records, process and deliver customer orders, and print customer invoices.',
    cannotSummary: 'Cannot see purchase price, profit, suppliers, ledger, reports, or settings.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
    panelBorderClass: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
    defaultTabs: [...CASHIER_TABS],
    allowedMaxTabs: [...CASHIER_TABS],
    canViewFinancials: false,
    readOnly: false,
  },
  'Sales Staff': {
    role: 'Sales Staff',
    label: 'Sales Staff',
    tagline: 'Order tracking & status updates',
    canSummary: 'View customer orders and update order status (Pending, Processing, Out for Delivery, Cancelled).',
    cannotSummary: 'Cannot access Sales, deliver/settle invoices, edit payments, or view prices, profit, suppliers, or settings.',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-600',
    panelBorderClass: 'border-amber-200 bg-amber-50/70 text-amber-950',
    defaultTabs: [...SALES_STAFF_TABS],
    allowedMaxTabs: [...SALES_STAFF_TABS],
    canViewFinancials: false,
    readOnly: false,
  },
  Editor: {
    role: 'Editor',
    label: 'Editor',
    tagline: 'Photos, descriptions, banners & blog',
    canSummary: 'Edit product photos, sample gallery, video & descriptions, plus storefront banners and blog posts.',
    cannotSummary: 'Cannot change product price/stock, buying price, orders, sales, reports, staff, or settings.',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    dotClass: 'bg-cyan-600',
    panelBorderClass: 'border-cyan-200 bg-cyan-50/70 text-cyan-950',
    defaultTabs: [...EDITOR_TABS],
    allowedMaxTabs: [...EDITOR_TABS],
    canViewFinancials: false,
    readOnly: false,
  },
  Viewer: {
    role: 'Viewer',
    label: 'Viewer',
    tagline: 'Read-only analytics',
    canSummary: 'Read-only access to Dashboard overview and Reports & Accounts.',
    cannotSummary: 'Cannot add, edit, delete, process orders, change settings, or modify anything.',
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
    dotClass: 'bg-slate-600',
    panelBorderClass: 'border-slate-300 bg-slate-100/80 text-slate-900',
    defaultTabs: [...VIEWER_TABS],
    allowedMaxTabs: [...VIEWER_TABS],
    canViewFinancials: true,
    readOnly: true,
  },
};

export function isValidStaffUserRole(raw: unknown): raw is StaffUserRole {
  return typeof raw === 'string' && (STAFF_USER_ROLES as readonly string[]).includes(raw.trim());
}

export function normalizeStaffUserRole(raw: unknown, fallbackTabs?: readonly NavTab[]): StaffUserRole {
  if (isValidStaffUserRole(raw)) {
    return raw.trim() as StaffUserRole;
  }
  if (Array.isArray(fallbackTabs)) {
    if (fallbackTabs.includes('staff-accounts') && fallbackTabs.includes('settings')) {
      return 'Owner';
    }
    if (hasAnyFinanceTab(fallbackTabs)) {
      return 'Manager';
    }
    if (fallbackTabs.includes('homepage-editor') && !fallbackTabs.includes('pos') && !fallbackTabs.includes('orders')) {
      return 'Editor';
    }
    if (fallbackTabs.length === 1 && fallbackTabs[0] === 'orders') {
      return 'Sales Staff';
    }
  }
  return 'Cashier';
}

export function sanitizeAllowedTabs(raw: unknown, fallbackToDefault = true): NavTab[] {
  if (!Array.isArray(raw)) {
    return fallbackToDefault ? [...DEFAULT_MANAGED_TABS] : [];
  }
  const unique: NavTab[] = [];
  const seen = new Set<NavTab>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const tab = item.trim() as NavTab;
      if (MANAGEABLE_SET.has(tab) && !seen.has(tab)) {
        seen.add(tab);
        unique.push(tab);
      }
    }
  }
  return unique;
}

export function enforceRoleAllowedTabs(role: StaffUserRole, rawTabs?: unknown): NavTab[] {
  const def = STAFF_ROLE_DEFINITIONS[role];
  if (role === 'Owner') {
    if (rawTabs === undefined) return [...def.defaultTabs];
    const sanitized = sanitizeAllowedTabs(rawTabs, false);
    return sanitized.length > 0 ? sanitized : [...def.defaultTabs];
  }
  const allowedMaxSet = new Set<NavTab>(def.allowedMaxTabs);
  if (rawTabs === undefined) {
    return [...def.defaultTabs];
  }
  const sanitized = sanitizeAllowedTabs(rawTabs, false).filter((t) => allowedMaxSet.has(t));
  // Fixed-scope operational roles keep their role's core capabilities even if a partial payload was sent
  if (role === 'Cashier' || role === 'Sales Staff' || role === 'Editor' || role === 'Viewer') {
    return sanitized.length > 0 ? sanitized : [...def.defaultTabs];
  }
  return sanitized;
}

export function hasAnyFinanceTab(tabs: readonly NavTab[]): boolean {
  return tabs.some((t) => FINANCE_SENSITIVE_TABS.has(t));
}

export function hasAnyCustomerDueTab(tabs: readonly NavTab[]): boolean {
  return tabs.some((t) => CUSTOMER_DUE_SENSITIVE_TABS.has(t));
}

export function canRoleViewFinancials(role: StaffUserRole, tabs: readonly NavTab[]): boolean {
  const def = STAFF_ROLE_DEFINITIONS[role];
  if (!def.canViewFinancials) return false;
  if (role === 'Owner' || role === 'Viewer') return true;
  return hasAnyFinanceTab(tabs);
}

export function isRoleReadOnly(role?: StaffUserRole | null): boolean {
  return role === 'Viewer';
}

export function getDefaultLandingTab(allowedTabs: readonly NavTab[]): NavTab {
  if (allowedTabs.includes('dashboard')) return 'dashboard';
  if (allowedTabs.includes('orders')) return 'orders';
  if (allowedTabs.includes('pos')) return 'pos';
  if (allowedTabs.includes('products')) return 'products';
  if (allowedTabs.length > 0) return allowedTabs[0];
  return 'storefront';
}
