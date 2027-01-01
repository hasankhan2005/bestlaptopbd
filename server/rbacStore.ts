import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AuditActor,
  BrandItem,
  ComboOffer,
  Coupon,
  Customer,
  CustomerOrder,
  CustomRoleBadgeTone,
  CustomRoleDefinition,
  DuePayment,
  Expense,
  HomePageConfig,
  NavTab,
  OrderStatus,
  PaymentConfig,
  PaymentType,
  PaymentVerificationStatus,
  Product,
  Purchase,
  QuestionRecord,
  ReviewRecord,
  Sale,
  SaleItem,
  SiteSeoConfig,
  SocialAiAutoReplyConfig,
  SocialAiLanguage,
  SocialAiTone,
  SocialChannelId,
  SocialChannelLinks,
  SocialChannelPublicStatus,
  SocialConversation,
  SocialConversationStatus,
  SocialInboxMessage,
  SocialMessageDelivery,
  SocialMessageDirection,
  StaffAccountPublic,
  StaffUserRole,
  StockRequest,
  Supplier,
  SupplierPayment,
} from '../src/types/store.ts';
import { ensureSequentialProductCodes } from '../src/utils/productId.ts';
import {
  CUSTOMER_DUE_SENSITIVE_TABS,
  DEFAULT_MANAGED_TABS,
  canRoleViewFinancials,
  enforceRoleAllowedTabs,
  hasAnyCustomerDueTab,
  isRoleReadOnly,
  isValidStaffUserRole,
  normalizeStaffUserRole,
  sanitizeAllowedTabs,
} from '../src/utils/accountPermissions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_DIR = path.resolve(__dirname, '..', '.data');
const STORE_FILE = path.join(STORE_DIR, 'rbac-store.json');

export interface StaffAccountRecord {
  id: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  email: string;
  role: 'staff';
  accountRole: StaffUserRole;
  customRoleId?: string;
  customRoleName?: string;
  active: boolean;
  allowedTabs: NavTab[];
  inviteCode: string;
  passwordSalt: string;
  passwordHash: string;
  tokenVersion: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface StaffSessionClaims {
  sid: string;
  name: string;
  phone: string;
  role: 'staff';
  tv: number;
  iat: number;
  exp: number;
}

export interface StaffProductView {
  id: string;
  productCode?: string;
  name: string;
  category: Product['category'];
  subCategory?: string;
  brand: string;
  model?: string;
  condition?: Product['condition'];
  display?: string;
  displayResolution?: string;
  displaySize?: string;
  ram?: string;
  ssd?: string;
  hdd?: string;
  processor?: string;
  graphics?: string;
  sellingPrice: number;
  discount?: number;
  stock: number;
  isActive?: boolean;
  warrantyPeriod: string;
  description: string;
  imageUrl?: string;
  galleryImages?: string[];
  videoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffOrderItemView {
  productId: string;
  productName: string;
  brand: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface StaffOrderView {
  id: string;
  orderNumber: string;
  customerAccountId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address?: string;
  paymentMethod?: PaymentType;
  paymentStatus?: PaymentVerificationStatus;
  paymentAmount?: number;
  advanceAmount?: number;
  remainingDue?: number;
  isPaid?: boolean;
  paymentVerifiedAt?: string;
  paymentRejectedAt?: string;
  paymentVerifiedBy?: string;
  transactionId?: string;
  senderPhone?: string;
  couponCode?: string;
  discount?: number;
  notes?: string;
  items: StaffOrderItemView[];
  subtotal?: number;
  deliveryCharge?: number;
  total: number;
  status: OrderStatus;
  date: string;
  processedAt?: string;
  deliveredAt?: string;
  customerIp?: string;
  phoneConfirmed?: boolean;
  phoneConfirmedAt?: string;
  courierName?: string;
  saleId?: string;
  invoiceNumber?: string;
  stockDeducted?: boolean;
  createdBy?: AuditActor;
  updatedBy?: AuditActor;
}

export interface StaffSaleItemView {
  productId: string;
  productName: string;
  brand: string;
  warrantyPeriod: string;
  quantity: number;
  sellingPrice: number;
  lineTotal: number;
}

export interface StaffSaleView {
  id: string;
  invoiceNumber: string;
  date: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  items: StaffSaleItemView[];
  subtotal: number;
  discount: number;
  deliveryCharge?: number;
  total: number;
  paidAmount: number;
  dueAmount: number;
  paymentType: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  notes?: string;
  createdBy?: AuditActor;
  updatedBy?: AuditActor;
}

export interface StaffCustomerView {
  id: string;
  name: string;
  phone: string;
  address?: string;
}

export type PendingSyncOp =
  | {
      opId: string;
      type: 'sale_created';
      at: string;
      sale: Sale;
      productStockUpdates: Array<{ productId: string; newStock: number }>;
      upsertedCustomer?: Customer;
    }
  | {
      opId: string;
      type: 'order_updated';
      at: string;
      order: CustomerOrder;
      productStockUpdates?: Array<{ productId: string; newStock: number }>;
    }
  | {
      opId: string;
      type: 'order_stock_adjusted';
      at: string;
      orderId: string;
      productStockUpdates: Array<{ productId: string; newStock: number }>;
    }
  | {
      opId: string;
      type: 'order_delivered';
      at: string;
      order: CustomerOrder;
      sale: Sale;
      productStockUpdates: Array<{ productId: string; newStock: number }>;
      upsertedCustomer?: Customer;
    }
  | {
      opId: string;
      type: 'workspace_patch';
      at: string;
      module: string;
      payload: Record<string, unknown>;
    };

export interface PersistedTelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
  updatedAt: string | null;
}

export interface PersistedPaymentGatewayConfig {
  provider: string;
  storeId: string;
  storePassword: string;
  enabled: boolean;
  updatedAt: string | null;
}

interface ServerWorkspaceMirror {
  products: Product[];
  customerOrders: CustomerOrder[];
  sales: Sale[];
  customers: Customer[];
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
  deletedProductIds?: string[];
  moduleUpdatedAt?: Record<string, number>;
  shopMeta: {
    shopName: string;
    address: string;
    phone: string;
    whatsappNumber?: string;
    defaultDeliveryCharge?: number;
    insideDhakaDeliveryCharge?: number;
    outsideDhakaDeliveryCharge?: number;
    bkashType?: 'Personal' | 'Merchant' | 'Agent';
    nagadType?: 'Personal' | 'Merchant' | 'Agent';
    rocketNumber?: string;
    paymentConfig?: PaymentConfig;
    lowStockLimit: number;
    warrantyNote: string;
    logoUrl?: string;
    bkashNumber?: string;
    nagadNumber?: string;
    googlePlaceId?: string;
    googleMapVerified?: boolean;
    googleMapVerifiedAt?: string;
    orderSoundEnabled?: boolean;
  };
  syncedAt: string | null;
}

interface PersistedSocialChannelsConfig {
  links: SocialChannelLinks;
  whatsappPhoneNumberId?: string;
  whatsappAccessToken?: string;
  whatsappAlertsEnabled?: boolean;
  metaPageId?: string;
  metaIgAccountId?: string;
  metaPageAccessToken?: string;
  metaWebhookVerifyToken?: string;
  metaAppSecret?: string;
  updatedAt: string | null;
}

interface PersistedRbacData {
  staffAccounts: StaffAccountRecord[];
  customRoles?: CustomRoleDefinition[];
  workspace: ServerWorkspaceMirror;
  pendingOps: PendingSyncOp[];
  pendingPublicOrderIds: string[];
  ownerPinSalt?: string;
  ownerPinHash?: string;
  sessionSecret?: string;
  telegramConfig?: PersistedTelegramConfig;
  paymentGatewayConfig?: PersistedPaymentGatewayConfig;
  socialInbox?: SocialConversation[];
  socialChannelsConfig?: PersistedSocialChannelsConfig;
  socialAiConfig?: SocialAiAutoReplyConfig;
}

const STAFF_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const OWNER_PIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

const EMPTY_WORKSPACE: ServerWorkspaceMirror = {
  products: [],
  customerOrders: [],
  sales: [],
  customers: [],
  duePayments: [],
  purchases: [],
  suppliers: [],
  supplierPayments: [],
  expenses: [],
  combos: [],
  coupons: [],
  brands: [],
  reviews: [],
  questions: [],
  stockRequests: [],
  shopMeta: {
    shopName: 'Best Laptop BD',
    address: 'Multiplan Center, New Elephant Road, Dhaka 1205',
    phone: '+880 1711-000000',
    lowStockLimit: 3,
    warrantyNote: 'Official warranty void if sticker removed or physically damaged.',
  },
  syncedAt: null,
};

function generateInviteCode(): string {
  return crypto.randomBytes(12).toString('base64url');
}

function normalizeStaffAccountRecord(raw: StaffAccountRecord): StaffAccountRecord {
  const sanitizedTabs = sanitizeAllowedTabs(raw.allowedTabs, true);
  const accountRole = normalizeStaffUserRole(raw.accountRole, sanitizedTabs);
  return {
    ...raw,
    email: typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '',
    accountRole,
    allowedTabs: enforceRoleAllowedTabs(accountRole, sanitizedTabs),
    inviteCode:
      typeof raw.inviteCode === 'string' && raw.inviteCode.trim().length >= 8
        ? raw.inviteCode.trim()
        : generateInviteCode(),
  };
}

function ensureStoreLoaded(): PersistedRbacData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<PersistedRbacData>;
      return {
        staffAccounts: Array.isArray(parsed.staffAccounts)
          ? parsed.staffAccounts.map(normalizeStaffAccountRecord)
          : [],
        customRoles: Array.isArray(parsed.customRoles)
          ? parsed.customRoles.filter(
              (r): r is CustomRoleDefinition =>
                Boolean(r) &&
                typeof r.id === 'string' &&
                typeof r.name === 'string' &&
                r.name.trim().length >= 2 &&
                ['Manager', 'Cashier', 'Sales Staff', 'Editor', 'Viewer'].includes(
                  String(r.baseRole)
                )
            )
          : [],
        workspace: parsed.workspace
          ? {
              ...EMPTY_WORKSPACE,
              ...parsed.workspace,
              products: Array.isArray(parsed.workspace.products)
                ? ensureSequentialProductCodes(parsed.workspace.products)
                : [],
              customerOrders: Array.isArray(parsed.workspace.customerOrders)
                ? parsed.workspace.customerOrders
                : [],
              sales: Array.isArray(parsed.workspace.sales) ? parsed.workspace.sales : [],
              customers: Array.isArray(parsed.workspace.customers) ? parsed.workspace.customers : [],
              duePayments: Array.isArray(parsed.workspace.duePayments)
                ? parsed.workspace.duePayments
                : [],
              purchases: Array.isArray(parsed.workspace.purchases) ? parsed.workspace.purchases : [],
              suppliers: Array.isArray(parsed.workspace.suppliers) ? parsed.workspace.suppliers : [],
              supplierPayments: Array.isArray(parsed.workspace.supplierPayments)
                ? parsed.workspace.supplierPayments
                : [],
              expenses: Array.isArray(parsed.workspace.expenses) ? parsed.workspace.expenses : [],
              combos: Array.isArray(parsed.workspace.combos) ? parsed.workspace.combos : [],
              coupons: Array.isArray(parsed.workspace.coupons) ? parsed.workspace.coupons : [],
              brands: Array.isArray(parsed.workspace.brands) ? parsed.workspace.brands : [],
              reviews: Array.isArray(parsed.workspace.reviews) ? parsed.workspace.reviews : [],
              questions: Array.isArray(parsed.workspace.questions) ? parsed.workspace.questions : [],
              stockRequests: Array.isArray(parsed.workspace.stockRequests)
                ? parsed.workspace.stockRequests
                : [],
            }
          : { ...EMPTY_WORKSPACE },
        pendingOps: Array.isArray(parsed.pendingOps) ? parsed.pendingOps : [],
        pendingPublicOrderIds: Array.isArray(parsed.pendingPublicOrderIds)
          ? parsed.pendingPublicOrderIds.filter((id): id is string => typeof id === 'string')
          : [],
        ownerPinSalt: typeof parsed.ownerPinSalt === 'string' ? parsed.ownerPinSalt : undefined,
        ownerPinHash: typeof parsed.ownerPinHash === 'string' ? parsed.ownerPinHash : undefined,
        sessionSecret:
          typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
            ? parsed.sessionSecret
            : undefined,
        telegramConfig:
          parsed.telegramConfig && typeof parsed.telegramConfig === 'object'
            ? {
                botToken:
                  typeof parsed.telegramConfig.botToken === 'string'
                    ? parsed.telegramConfig.botToken
                    : '',
                chatId:
                  typeof parsed.telegramConfig.chatId === 'string'
                    ? parsed.telegramConfig.chatId
                    : '',
                enabled: Boolean(parsed.telegramConfig.enabled),
                updatedAt:
                  typeof parsed.telegramConfig.updatedAt === 'string'
                    ? parsed.telegramConfig.updatedAt
                    : null,
              }
            : undefined,
        paymentGatewayConfig:
          parsed.paymentGatewayConfig && typeof parsed.paymentGatewayConfig === 'object'
            ? {
                provider:
                  typeof parsed.paymentGatewayConfig.provider === 'string'
                    ? parsed.paymentGatewayConfig.provider
                    : 'SSLCommerz',
                storeId:
                  typeof parsed.paymentGatewayConfig.storeId === 'string'
                    ? parsed.paymentGatewayConfig.storeId
                    : '',
                storePassword:
                  typeof parsed.paymentGatewayConfig.storePassword === 'string'
                    ? parsed.paymentGatewayConfig.storePassword
                    : '',
                enabled: false,
                updatedAt:
                  typeof parsed.paymentGatewayConfig.updatedAt === 'string'
                    ? parsed.paymentGatewayConfig.updatedAt
                    : null,
              }
            : undefined,
        socialInbox: Array.isArray(parsed.socialInbox)
          ? parsed.socialInbox.slice(0, 500)
          : [],
        socialChannelsConfig:
          parsed.socialChannelsConfig && typeof parsed.socialChannelsConfig === 'object'
            ? {
                links:
                  parsed.socialChannelsConfig.links &&
                  typeof parsed.socialChannelsConfig.links === 'object'
                    ? parsed.socialChannelsConfig.links
                    : {},
                whatsappPhoneNumberId:
                  typeof parsed.socialChannelsConfig.whatsappPhoneNumberId === 'string'
                    ? parsed.socialChannelsConfig.whatsappPhoneNumberId
                    : '',
                whatsappAccessToken:
                  typeof parsed.socialChannelsConfig.whatsappAccessToken === 'string'
                    ? parsed.socialChannelsConfig.whatsappAccessToken
                    : '',
                metaPageId:
                  typeof parsed.socialChannelsConfig.metaPageId === 'string'
                    ? parsed.socialChannelsConfig.metaPageId
                    : '',
                metaIgAccountId:
                  typeof parsed.socialChannelsConfig.metaIgAccountId === 'string'
                    ? parsed.socialChannelsConfig.metaIgAccountId
                    : '',
                metaPageAccessToken:
                  typeof parsed.socialChannelsConfig.metaPageAccessToken === 'string'
                    ? parsed.socialChannelsConfig.metaPageAccessToken
                    : '',
                metaWebhookVerifyToken:
                  typeof parsed.socialChannelsConfig.metaWebhookVerifyToken === 'string'
                    ? parsed.socialChannelsConfig.metaWebhookVerifyToken
                    : '',
                metaAppSecret:
                  typeof parsed.socialChannelsConfig.metaAppSecret === 'string'
                    ? parsed.socialChannelsConfig.metaAppSecret
                    : '',
                updatedAt:
                  typeof parsed.socialChannelsConfig.updatedAt === 'string'
                    ? parsed.socialChannelsConfig.updatedAt
                    : null,
              }
            : undefined,
        socialAiConfig:
          parsed.socialAiConfig && typeof parsed.socialAiConfig === 'object'
            ? {
                enabled: Boolean(parsed.socialAiConfig.enabled),
                channels:
                  parsed.socialAiConfig.channels &&
                  typeof parsed.socialAiConfig.channels === 'object'
                    ? parsed.socialAiConfig.channels
                    : {
                        whatsapp: true,
                        facebook: true,
                        instagram: true,
                        website: true,
                        telegram: true,
                      },
                replyLanguage:
                  parsed.socialAiConfig.replyLanguage === 'bangla' ||
                  parsed.socialAiConfig.replyLanguage === 'english' ||
                  parsed.socialAiConfig.replyLanguage === 'auto'
                    ? parsed.socialAiConfig.replyLanguage
                    : 'auto',
                tone:
                  parsed.socialAiConfig.tone === 'professional' ||
                  parsed.socialAiConfig.tone === 'concise' ||
                  parsed.socialAiConfig.tone === 'friendly'
                    ? parsed.socialAiConfig.tone
                    : 'friendly',
                shopKnowledge:
                  typeof parsed.socialAiConfig.shopKnowledge === 'string'
                    ? parsed.socialAiConfig.shopKnowledge.slice(0, 3000)
                    : '',
                updatedAt:
                  typeof parsed.socialAiConfig.updatedAt === 'string'
                    ? parsed.socialAiConfig.updatedAt
                    : null,
              }
            : undefined,
      };
    }
  } catch {
    // Fall back to fresh empty store if corrupted
  }
  return {
    staffAccounts: [],
    workspace: { ...EMPTY_WORKSPACE },
    pendingOps: [],
    pendingPublicOrderIds: [],
  };
}

const rbacState: PersistedRbacData = ensureStoreLoaded();

const ENV_SIGNING_KEY = (
  process.env.STAFF_SESSION_SECRET ||
  process.env.SESSION_SECRET ||
  ''
).trim();

if (!ENV_SIGNING_KEY && !rbacState.sessionSecret) {
  rbacState.sessionSecret = crypto.randomBytes(32).toString('hex');
}

const TOKEN_SIGNING_KEY = ENV_SIGNING_KEY || rbacState.sessionSecret!;

function persistStore(): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(rbacState, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist RBAC store:', err instanceof Error ? err.message : err);
  }
}

if (!ENV_SIGNING_KEY && !fs.existsSync(STORE_FILE)) {
  persistStore();
}

export function getPersistedTelegramConfig(): PersistedTelegramConfig | null {
  return rbacState.telegramConfig ? { ...rbacState.telegramConfig } : null;
}

export function savePersistedTelegramConfig(cfg: PersistedTelegramConfig): void {
  rbacState.telegramConfig = {
    botToken: cfg.botToken.trim(),
    chatId: cfg.chatId.trim(),
    enabled: Boolean(cfg.enabled),
    updatedAt: cfg.updatedAt ?? new Date().toISOString(),
  };
  persistStore();
}

function maskSecretValue(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 4) return '*'.repeat(trimmed.length);
  return `${trimmed.slice(0, 3)}${'*'.repeat(Math.max(4, trimmed.length - 5))}${trimmed.slice(-2)}`;
}

export function getPaymentGatewayPublicStatus() {
  const cfg = rbacState.paymentGatewayConfig;
  const storeId = cfg?.storeId?.trim() || '';
  const storePassword = cfg?.storePassword?.trim() || '';
  return {
    ok: true as const,
    configured: Boolean(storeId && storePassword),
    enabled: false as const,
    provider: cfg?.provider || 'SSLCommerz',
    storeIdMasked: maskSecretValue(storeId),
    hasStorePassword: Boolean(storePassword),
    updatedAt: cfg?.updatedAt ?? null,
  };
}

export function savePersistedPaymentGatewayConfig(cfg: {
  provider?: string;
  storeId?: string;
  storePassword?: string;
}): ReturnType<typeof getPaymentGatewayPublicStatus> {
  const prev = rbacState.paymentGatewayConfig;
  const nextProvider =
    typeof cfg.provider === 'string' && cfg.provider.trim()
      ? cfg.provider.trim().slice(0, 80)
      : prev?.provider || 'SSLCommerz';
  const nextStoreId =
    typeof cfg.storeId === 'string' && cfg.storeId.trim()
      ? cfg.storeId.trim().slice(0, 200)
      : prev?.storeId || '';
  const nextStorePassword =
    typeof cfg.storePassword === 'string' && cfg.storePassword.trim()
      ? cfg.storePassword.trim().slice(0, 240)
      : prev?.storePassword || '';

  rbacState.paymentGatewayConfig = {
    provider: nextProvider,
    storeId: nextStoreId,
    storePassword: nextStorePassword,
    enabled: false,
    updatedAt: new Date().toISOString(),
  };
  persistStore();
  return getPaymentGatewayPublicStatus();
}

export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits;
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, storedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function signStaffToken(staff: StaffAccountRecord): string {
  const now = Date.now();
  const claims: StaffSessionClaims = {
    sid: staff.id,
    name: staff.name,
    phone: staff.phone,
    role: 'staff',
    tv: staff.tokenVersion,
    iat: now,
    exp: now + STAFF_TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `stf.${payloadB64}.${sig}`;
}

export function isStaffTokenFormat(token: string): boolean {
  return token.startsWith('stf.');
}

export function isOwnerPinTokenFormat(token: string): boolean {
  return token.startsWith('own.');
}

interface OwnerPinTokenClaims {
  role: 'owner';
  mode: 'pin';
  iat: number;
  exp: number;
}

function signOwnerPinToken(): string {
  const now = Date.now();
  const claims: OwnerPinTokenClaims = {
    role: 'owner',
    mode: 'pin',
    iat: now,
    exp: now + OWNER_PIN_TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `own.${payloadB64}.${sig}`;
}

export function verifyOwnerPinToken(
  token: string
): { ok: true; claims: OwnerPinTokenClaims } | { ok: false; status: number; error: string } {
  if (!token || !token.startsWith('own.')) {
    return { ok: false, status: 401, error: 'Owner session token is missing or invalid.' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed owner session token.' };
  }
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SIGNING_KEY)
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return { ok: false, status: 401, error: 'Invalid owner session signature.' };
  }
  if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
    return { ok: false, status: 401, error: 'Owner session signature mismatch.' };
  }

  let claims: OwnerPinTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as OwnerPinTokenClaims;
  } catch {
    return { ok: false, status: 401, error: 'Corrupt owner session claims.' };
  }

  if (!claims || claims.role !== 'owner' || claims.mode !== 'pin' || typeof claims.exp !== 'number') {
    return { ok: false, status: 401, error: 'Invalid owner token claims.' };
  }
  if (claims.exp <= Date.now()) {
    return { ok: false, status: 401, error: 'Owner PIN session expired. Please unlock again.' };
  }

  return { ok: true, claims };
}

export function setOwnerPinSecret(rawPin: string): void {
  const clean = typeof rawPin === 'string' ? rawPin.trim() : '';
  if (clean.length < 4 || clean.length > 64) return;
  const { salt, hash } = hashPassword(clean);
  rbacState.ownerPinSalt = salt;
  rbacState.ownerPinHash = hash;
  persistStore();
}

export function isServerOwnerPinConfigured(): boolean {
  const envPin = (process.env.OWNER_ADMIN_PIN || '').trim();
  if (envPin.length >= 4) return true;
  return Boolean(rbacState.ownerPinSalt && rbacState.ownerPinHash);
}

export function claimInitialOwnerPin(
  rawPin: string
): { ok: true; token: string } | { ok: false; status: number; error: string } {
  if (isServerOwnerPinConfigured()) {
    return {
      ok: false,
      status: 409,
      error: 'Owner PIN is already configured. Please enter your existing PIN.',
    };
  }
  const cleanPin = typeof rawPin === 'string' ? rawPin.trim() : '';
  if (cleanPin.length < 4 || cleanPin.length > 64) {
    return {
      ok: false,
      status: 400,
      error: 'Owner PIN must be between 4 and 64 characters.',
    };
  }
  const { salt, hash } = hashPassword(cleanPin);
  rbacState.ownerPinSalt = salt;
  rbacState.ownerPinHash = hash;
  persistStore();
  return { ok: true, token: signOwnerPinToken() };
}

const ownerPinAttemptWindow = new Map<string, { count: number; resetAt: number }>();

export function verifyOwnerPin(
  rawPin: string,
  ip: string
):
  | { ok: true; token: string }
  | { ok: false; status: number; error: string; notConfigured?: boolean } {
  const envPin = (process.env.OWNER_ADMIN_PIN || '').trim();
  const hasStoredHash = Boolean(rbacState.ownerPinSalt && rbacState.ownerPinHash);
  if (!envPin && !hasStoredHash) {
    return {
      ok: false,
      status: 428,
      notConfigured: true,
      error: 'Server Owner PIN is not configured yet.',
    };
  }

  const cleanPin = typeof rawPin === 'string' ? rawPin.trim() : '';
  const rateKey = `owner:${ip || 'unknown'}`;
  const now = Date.now();
  const attempt = ownerPinAttemptWindow.get(rateKey);
  if (attempt && attempt.resetAt > now && attempt.count >= 10) {
    return {
      ok: false,
      status: 429,
      error: 'Too many failed PIN attempts. Please wait 5 minutes before trying again.',
    };
  }

  let matched = false;
  if (envPin) {
    const a = crypto.createHash('sha256').update(cleanPin).digest();
    const b = crypto.createHash('sha256').update(envPin).digest();
    matched = cleanPin.length > 0 && crypto.timingSafeEqual(a, b);
  } else if (rbacState.ownerPinSalt && rbacState.ownerPinHash) {
    matched = verifyPassword(cleanPin, rbacState.ownerPinSalt, rbacState.ownerPinHash);
  }

  if (!matched) {
    const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
    ownerPinAttemptWindow.set(rateKey, { count: nextCount, resetAt: now + 5 * 60_000 });
    return { ok: false, status: 401, error: 'Incorrect Owner PIN.' };
  }

  ownerPinAttemptWindow.delete(rateKey);
  return { ok: true, token: signOwnerPinToken() };
}

export function verifyStaffToken(
  token: string
): { ok: true; staff: StaffAccountRecord; claims: StaffSessionClaims } | { ok: false; status: number; error: string } {
  if (!token || !token.startsWith('stf.')) {
    return { ok: false, status: 401, error: 'Staff session token is missing or invalid.' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed staff session token.' };
  }
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SIGNING_KEY)
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return { ok: false, status: 401, error: 'Invalid session signature.' };
  }
  if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
    return { ok: false, status: 401, error: 'Session signature mismatch.' };
  }

  let claims: StaffSessionClaims;
  try {
    claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as StaffSessionClaims;
  } catch {
    return { ok: false, status: 401, error: 'Corrupt staff session claims.' };
  }

  if (!claims || claims.role !== 'staff' || !claims.sid || typeof claims.exp !== 'number') {
    return { ok: false, status: 401, error: 'Invalid staff token claims.' };
  }
  if (claims.exp <= Date.now()) {
    return { ok: false, status: 401, error: 'Staff session expired. Please sign in again.' };
  }

  const staff = rbacState.staffAccounts.find((s) => s.id === claims.sid);
  if (!staff) {
    return { ok: false, status: 401, error: 'Staff account no longer exists.' };
  }
  if (!staff.active) {
    return { ok: false, status: 403, error: 'Your staff account has been deactivated by the Owner.' };
  }
  if (staff.tokenVersion !== claims.tv) {
    return { ok: false, status: 401, error: 'Staff session was invalidated. Please sign in again.' };
  }

  return { ok: true, staff, claims };
}

export function toPublicStaff(rec: StaffAccountRecord): StaffAccountPublic {
  const accountRole = normalizeStaffUserRole(rec.accountRole, rec.allowedTabs);
  return {
    id: rec.id,
    name: rec.name,
    phone: rec.phone,
    email: rec.email || '',
    role: 'staff',
    accountRole,
    ...(rec.customRoleId ? { customRoleId: rec.customRoleId } : {}),
    ...(rec.customRoleName ? { customRoleName: rec.customRoleName } : {}),
    isReadOnly: isRoleReadOnly(accountRole),
    active: rec.active,
    allowedTabs: enforceRoleAllowedTabs(accountRole, rec.allowedTabs),
    inviteCode: rec.inviteCode,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    ...(rec.lastLoginAt ? { lastLoginAt: rec.lastLoginAt } : {}),
  };
}

export function staffHasTab(staff: StaffAccountRecord, tab: NavTab): boolean {
  const role = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  return enforceRoleAllowedTabs(role, staff.allowedTabs).includes(tab);
}

export function listStaffAccounts(): StaffAccountPublic[] {
  return rbacState.staffAccounts
    .map(toPublicStaff)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

const VALID_CUSTOM_BASE_ROLES = new Set<Exclude<StaffUserRole, 'Owner'>>([
  'Manager',
  'Cashier',
  'Sales Staff',
  'Editor',
  'Viewer',
]);
const VALID_BADGE_TONES = new Set<CustomRoleBadgeTone>([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'cyan',
  'violet',
]);
const SYSTEM_ROLE_NAMES_LOWER = new Set([
  'owner',
  'manager',
  'cashier',
  'sales staff',
  'editor',
  'viewer',
]);

function normalizeCustomBaseRole(raw: unknown): Exclude<StaffUserRole, 'Owner'> | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim() as Exclude<StaffUserRole, 'Owner'>;
  return VALID_CUSTOM_BASE_ROLES.has(trimmed) ? trimmed : null;
}

function normalizeBadgeTone(raw: unknown): CustomRoleBadgeTone {
  if (typeof raw === 'string' && VALID_BADGE_TONES.has(raw as CustomRoleBadgeTone)) {
    return raw as CustomRoleBadgeTone;
  }
  return 'indigo';
}

export function listCustomRoles(): CustomRoleDefinition[] {
  return (rbacState.customRoles ?? [])
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function findCustomRole(roleId?: string): CustomRoleDefinition | undefined {
  if (!roleId) return undefined;
  return (rbacState.customRoles ?? []).find((r) => r.id === roleId);
}

export function createCustomRole(input: {
  name: string;
  description?: string;
  baseRole: unknown;
  allowedTabs?: unknown;
  badgeTone?: unknown;
}): { ok: true; role: CustomRoleDefinition } | { ok: false; status?: number; error: string } {
  const name = input.name.trim().slice(0, 60);
  const description = (input.description ?? '').trim().slice(0, 180);
  if (name.length < 2) {
    return { ok: false, status: 400, error: 'Role name must be at least 2 characters.' };
  }
  if (SYSTEM_ROLE_NAMES_LOWER.has(name.toLowerCase())) {
    return { ok: false, status: 400, error: 'Choose a new name different from default system roles.' };
  }
  const existingDup = (rbacState.customRoles ?? []).find(
    (r) => r.name.toLowerCase() === name.toLowerCase()
  );
  if (existingDup) {
    return { ok: false, status: 400, error: 'A custom role with this name already exists.' };
  }
  const baseRole = normalizeCustomBaseRole(input.baseRole);
  if (!baseRole) {
    return { ok: false, status: 400, error: 'Select a valid base access level.' };
  }
  const allowedTabs = enforceRoleAllowedTabs(baseRole, input.allowedTabs).filter(
    (t) => t !== 'staff-accounts' && t !== 'settings'
  );
  if (allowedTabs.length === 0) {
    return { ok: false, status: 400, error: 'Select at least one allowed module for this role.' };
  }

  const now = new Date().toISOString();
  const created: CustomRoleDefinition = {
    id: `role_${crypto.randomBytes(6).toString('hex')}`,
    name,
    description,
    baseRole,
    allowedTabs,
    badgeTone: normalizeBadgeTone(input.badgeTone),
    createdAt: now,
    updatedAt: now,
  };
  if (!Array.isArray(rbacState.customRoles)) {
    rbacState.customRoles = [];
  }
  rbacState.customRoles.unshift(created);
  persistStore();
  return { ok: true, role: created };
}

export function updateCustomRole(
  roleId: string,
  updates: {
    name?: string;
    description?: string;
    baseRole?: unknown;
    allowedTabs?: unknown;
    badgeTone?: unknown;
  }
): { ok: true; role: CustomRoleDefinition } | { ok: false; status?: number; error: string } {
  const list = rbacState.customRoles ?? [];
  const role = list.find((r) => r.id === roleId);
  if (!role) {
    return { ok: false, status: 404, error: 'Custom role not found.' };
  }
  const nextName =
    typeof updates.name === 'string' ? updates.name.trim().slice(0, 60) : role.name;
  const nextDesc =
    typeof updates.description === 'string'
      ? updates.description.trim().slice(0, 180)
      : role.description;
  if (nextName.length < 2) {
    return { ok: false, status: 400, error: 'Role name must be at least 2 characters.' };
  }
  if (SYSTEM_ROLE_NAMES_LOWER.has(nextName.toLowerCase())) {
    return { ok: false, status: 400, error: 'Choose a name different from default system roles.' };
  }
  const dup = list.find(
    (r) => r.id !== roleId && r.name.toLowerCase() === nextName.toLowerCase()
  );
  if (dup) {
    return { ok: false, status: 400, error: 'Another custom role already uses this name.' };
  }
  const nextBaseRole =
    updates.baseRole !== undefined
      ? normalizeCustomBaseRole(updates.baseRole)
      : role.baseRole;
  if (!nextBaseRole) {
    return { ok: false, status: 400, error: 'Select a valid base access level.' };
  }
  const nextAllowedTabs = enforceRoleAllowedTabs(
    nextBaseRole,
    updates.allowedTabs !== undefined ? updates.allowedTabs : role.allowedTabs
  ).filter((t) => t !== 'staff-accounts' && t !== 'settings');
  if (nextAllowedTabs.length === 0) {
    return { ok: false, status: 400, error: 'Select at least one allowed module for this role.' };
  }

  role.name = nextName;
  role.description = nextDesc;
  role.baseRole = nextBaseRole;
  role.allowedTabs = nextAllowedTabs;
  if (updates.badgeTone !== undefined) {
    role.badgeTone = normalizeBadgeTone(updates.badgeTone);
  }
  role.updatedAt = new Date().toISOString();

  // Sync linked users cleanly so role name/tabs/ceiling update live
  for (const staff of rbacState.staffAccounts) {
    if (staff.customRoleId === role.id) {
      staff.customRoleName = role.name;
      staff.accountRole = role.baseRole;
      staff.allowedTabs = [...role.allowedTabs];
      staff.updatedAt = role.updatedAt;
    }
  }
  persistStore();
  return { ok: true, role };
}

export function deleteCustomRole(
  roleId: string
): { ok: true } | { ok: false; status?: number; error: string } {
  const list = rbacState.customRoles ?? [];
  const idx = list.findIndex((r) => r.id === roleId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Custom role not found.' };
  }
  const assignedCount = rbacState.staffAccounts.filter((s) => s.customRoleId === roleId).length;
  if (assignedCount > 0) {
    return {
      ok: false,
      status: 409,
      error: `Cannot delete this role while ${assignedCount} user${assignedCount === 1 ? ' is' : 's are'} assigned to it. Reassign them first.`,
    };
  }
  list.splice(idx, 1);
  persistStore();
  return { ok: true };
}

function isValidAccountEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function createStaffAccount(input: {
  name: string;
  phone: string;
  email?: string;
  password: string;
  accountRole?: unknown;
  customRoleId?: unknown;
  active?: unknown;
  allowedTabs?: unknown;
}): { ok: true; staff: StaffAccountPublic } | { ok: false; error: string } {
  const name = input.name.trim().slice(0, 120);
  const phone = input.phone.trim().slice(0, 40);
  const normalizedPhone = normalizePhoneDigits(phone);
  const email = (input.email ?? '').trim().toLowerCase().slice(0, 160);
  const password = input.password;

  if (name.length < 2) {
    return { ok: false, error: 'Full Name must be at least 2 characters.' };
  }
  if (normalizedPhone.length < 6 || normalizedPhone.length > 15) {
    return { ok: false, error: 'Enter a valid phone number (e.g. 017XXXXXXXX).' };
  }
  if (email && !isValidAccountEmail(email)) {
    return { ok: false, error: 'Enter a valid Gmail / email address or leave it blank.' };
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return { ok: false, error: 'Password must be between 6 and 128 characters.' };
  }

  const dupPhone = rbacState.staffAccounts.find(
    (s) => s.normalizedPhone === normalizedPhone
  );
  if (dupPhone) {
    return { ok: false, error: 'An account with this phone number already exists.' };
  }
  if (email) {
    const dupEmail = rbacState.staffAccounts.find(
      (s) => s.email && s.email.toLowerCase() === email
    );
    if (dupEmail) {
      return { ok: false, error: 'An account with this Gmail / email already exists.' };
    }
  }

  const rawCustomRoleId =
    typeof input.customRoleId === 'string' ? input.customRoleId.trim() : '';
  const customRole = rawCustomRoleId ? findCustomRole(rawCustomRoleId) : undefined;
  if (rawCustomRoleId && !customRole) {
    return { ok: false, error: 'Selected custom role was not found.' };
  }
  const accountRole: StaffUserRole = customRole
    ? customRole.baseRole
    : isValidStaffUserRole(input.accountRole)
    ? input.accountRole
    : 'Cashier';
  const active = typeof input.active === 'boolean' ? input.active : true;
  const allowedTabs = customRole
    ? enforceRoleAllowedTabs(customRole.baseRole, input.allowedTabs ?? customRole.allowedTabs)
    : enforceRoleAllowedTabs(accountRole, input.allowedTabs);

  const now = new Date().toISOString();
  const { salt, hash } = hashPassword(password);
  const rec: StaffAccountRecord = {
    id: `stf_${crypto.randomBytes(8).toString('hex')}`,
    name,
    phone,
    normalizedPhone,
    email,
    role: 'staff',
    accountRole,
    ...(customRole ? { customRoleId: customRole.id, customRoleName: customRole.name } : {}),
    active,
    allowedTabs,
    inviteCode: generateInviteCode(),
    passwordSalt: salt,
    passwordHash: hash,
    tokenVersion: 1,
    createdAt: now,
    updatedAt: now,
  };

  rbacState.staffAccounts.unshift(rec);
  persistStore();
  return { ok: true, staff: toPublicStaff(rec) };
}

export function updateStaffUser(
  staffId: string,
  updates: {
    name?: string;
    phone?: string;
    email?: string;
    accountRole?: unknown;
    customRoleId?: unknown;
    active?: boolean;
    allowedTabs?: unknown;
    password?: string;
  }
): { ok: true; staff: StaffAccountPublic } | { ok: false; status?: number; error: string } {
  const staff = rbacState.staffAccounts.find((s) => s.id === staffId);
  if (!staff) {
    return { ok: false, status: 404, error: 'User account not found.' };
  }

  const nextName =
    typeof updates.name === 'string' ? updates.name.trim().slice(0, 120) : staff.name;
  const nextPhone =
    typeof updates.phone === 'string' ? updates.phone.trim().slice(0, 40) : staff.phone;
  const nextNormalizedPhone = normalizePhoneDigits(nextPhone);
  const nextEmail =
    typeof updates.email === 'string'
      ? updates.email.trim().toLowerCase().slice(0, 160)
      : staff.email;

  if (nextName.length < 2) {
    return { ok: false, status: 400, error: 'Full Name must be at least 2 characters.' };
  }
  if (nextNormalizedPhone.length < 6 || nextNormalizedPhone.length > 15) {
    return { ok: false, status: 400, error: 'Enter a valid phone number.' };
  }
  if (nextEmail && !isValidAccountEmail(nextEmail)) {
    return { ok: false, status: 400, error: 'Enter a valid Gmail / email address or leave it blank.' };
  }

  const dupPhone = rbacState.staffAccounts.find(
    (s) => s.id !== staffId && s.normalizedPhone === nextNormalizedPhone
  );
  if (dupPhone) {
    return { ok: false, status: 400, error: 'Another user already uses this phone number.' };
  }
  if (nextEmail) {
    const dupEmail = rbacState.staffAccounts.find(
      (s) => s.id !== staffId && s.email && s.email.toLowerCase() === nextEmail
    );
    if (dupEmail) {
      return { ok: false, status: 400, error: 'Another user already uses this email.' };
    }
  }

  const prevRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  const hasCustomRolePatch = updates.customRoleId !== undefined;
  const rawPatchCustomRoleId =
    hasCustomRolePatch && typeof updates.customRoleId === 'string'
      ? updates.customRoleId.trim()
      : '';
  const nextCustomRole = rawPatchCustomRoleId ? findCustomRole(rawPatchCustomRoleId) : undefined;
  if (rawPatchCustomRoleId && !nextCustomRole) {
    return { ok: false, status: 400, error: 'Selected custom role was not found.' };
  }

  let nextRole: StaffUserRole = prevRole;
  if (nextCustomRole) {
    nextRole = nextCustomRole.baseRole;
  } else if (updates.accountRole !== undefined) {
    if (!isValidStaffUserRole(updates.accountRole)) {
      return { ok: false, status: 400, error: 'Invalid user role selected.' };
    }
    nextRole = updates.accountRole;
  }

  let nextAllowedTabs: NavTab[];
  if (nextCustomRole) {
    nextAllowedTabs = enforceRoleAllowedTabs(
      nextCustomRole.baseRole,
      updates.allowedTabs !== undefined ? updates.allowedTabs : nextCustomRole.allowedTabs
    );
  } else if (updates.allowedTabs !== undefined) {
    nextAllowedTabs = enforceRoleAllowedTabs(nextRole, updates.allowedTabs);
  } else if (nextRole !== prevRole) {
    nextAllowedTabs = enforceRoleAllowedTabs(nextRole);
  } else {
    nextAllowedTabs = enforceRoleAllowedTabs(nextRole, staff.allowedTabs);
  }

  const nextActive = typeof updates.active === 'boolean' ? updates.active : staff.active;
  let shouldRotateToken = !nextActive || nextRole !== prevRole;

  if (typeof updates.password === 'string' && updates.password.length > 0) {
    if (updates.password.length < 6 || updates.password.length > 128) {
      return { ok: false, status: 400, error: 'Password must be between 6 and 128 characters.' };
    }
    const { salt, hash } = hashPassword(updates.password);
    staff.passwordSalt = salt;
    staff.passwordHash = hash;
    shouldRotateToken = true;
  }

  staff.name = nextName;
  staff.phone = nextPhone;
  staff.normalizedPhone = nextNormalizedPhone;
  staff.email = nextEmail;
  staff.accountRole = nextRole;
  if (hasCustomRolePatch) {
    if (nextCustomRole) {
      staff.customRoleId = nextCustomRole.id;
      staff.customRoleName = nextCustomRole.name;
    } else {
      delete staff.customRoleId;
      delete staff.customRoleName;
    }
  } else if (updates.accountRole !== undefined && nextRole !== prevRole) {
    delete staff.customRoleId;
    delete staff.customRoleName;
  }
  staff.active = nextActive;
  staff.allowedTabs = nextAllowedTabs;
  if (shouldRotateToken) {
    staff.tokenVersion += 1;
  }
  staff.updatedAt = new Date().toISOString();
  persistStore();
  return { ok: true, staff: toPublicStaff(staff) };
}

export function updateStaffPermissions(
  staffId: string,
  allowedTabsRaw: unknown
): { ok: true; staff: StaffAccountPublic } | { ok: false; error: string } {
  const staff = rbacState.staffAccounts.find((s) => s.id === staffId);
  if (!staff) {
    return { ok: false, error: 'Account not found.' };
  }
  if (!Array.isArray(allowedTabsRaw)) {
    return { ok: false, error: 'Permissions array is required.' };
  }
  const role = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  staff.allowedTabs = enforceRoleAllowedTabs(role, allowedTabsRaw);
  staff.updatedAt = new Date().toISOString();
  persistStore();
  return { ok: true, staff: toPublicStaff(staff) };
}

export function regenerateStaffInviteLink(
  staffId: string
): { ok: true; staff: StaffAccountPublic } | { ok: false; error: string } {
  const staff = rbacState.staffAccounts.find((s) => s.id === staffId);
  if (!staff) {
    return { ok: false, error: 'Account not found.' };
  }
  staff.inviteCode = generateInviteCode();
  staff.updatedAt = new Date().toISOString();
  persistStore();
  return { ok: true, staff: toPublicStaff(staff) };
}

export function deleteStaffAccount(
  staffId: string
): { ok: true } | { ok: false; error: string } {
  const idx = rbacState.staffAccounts.findIndex((s) => s.id === staffId);
  if (idx < 0) {
    return { ok: false, error: 'Account not found.' };
  }
  rbacState.staffAccounts.splice(idx, 1);
  persistStore();
  return { ok: true };
}

export function getStaffInvitePreview(inviteCode: string):
  | {
      ok: true;
      invite: {
        name: string;
        email: string;
        phone: string;
        accountRole: StaffUserRole;
        customRoleName?: string;
      };
    }
  | { ok: false; status: number; error: string } {
  let raw = typeof inviteCode === 'string' ? inviteCode.trim() : '';
  try {
    raw = decodeURIComponent(raw).trim();
  } catch {
    // keep raw trimmed value
  }
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(raw)) {
    return { ok: false, status: 400, error: 'Invalid account link.' };
  }
  const staff = rbacState.staffAccounts.find((s) => s.inviteCode === raw);
  if (!staff) {
    return {
      ok: false,
      status: 404,
      error: 'This account link is invalid or expired. Generate a new link from Users & Roles.',
    };
  }
  if (!staff.active) {
    return { ok: false, status: 403, error: 'This account has been deactivated by the Owner.' };
  }
  const accountRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  return {
    ok: true,
    invite: {
      name: staff.name,
      email: staff.email || '',
      phone: staff.phone,
      accountRole,
      ...(staff.customRoleName ? { customRoleName: staff.customRoleName } : {}),
    },
  };
}

export function setStaffActiveStatus(
  staffId: string,
  active: boolean
): { ok: true; staff: StaffAccountPublic } | { ok: false; error: string } {
  const staff = rbacState.staffAccounts.find((s) => s.id === staffId);
  if (!staff) {
    return { ok: false, error: 'Account not found.' };
  }
  staff.active = active;
  if (!active) {
    staff.tokenVersion += 1;
  }
  staff.updatedAt = new Date().toISOString();
  persistStore();
  return { ok: true, staff: toPublicStaff(staff) };
}

export function resetStaffPassword(
  staffId: string,
  newPassword: string
): { ok: true; staff: StaffAccountPublic } | { ok: false; error: string } {
  const staff = rbacState.staffAccounts.find((s) => s.id === staffId);
  if (!staff) {
    return { ok: false, error: 'Account not found.' };
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }
  const { salt, hash } = hashPassword(newPassword);
  staff.passwordSalt = salt;
  staff.passwordHash = hash;
  staff.tokenVersion += 1;
  staff.updatedAt = new Date().toISOString();
  persistStore();
  return { ok: true, staff: toPublicStaff(staff) };
}

const loginAttemptWindow = new Map<string, { count: number; resetAt: number }>();

export function authenticateStaffLogin(
  identifier: string,
  password: string,
  ip: string
):
  | { ok: true; token: string; staff: StaffAccountPublic }
  | { ok: false; status: number; error: string } {
  const cleanId = identifier.trim();
  const isEmailLookup = cleanId.includes('@');
  const cleanEmail = cleanId.toLowerCase();
  const normalizedPhone = normalizePhoneDigits(cleanId);
  const rateKey = `${ip}:${isEmailLookup ? cleanEmail : normalizedPhone || 'none'}`;
  const now = Date.now();
  const attempt = loginAttemptWindow.get(rateKey);
  if (attempt && attempt.resetAt > now && attempt.count >= 10) {
    return {
      ok: false,
      status: 429,
      error: 'Too many failed login attempts. Please wait 5 minutes before trying again.',
    };
  }

  const staff = isEmailLookup
    ? rbacState.staffAccounts.find((s) => s.email && s.email.toLowerCase() === cleanEmail)
    : rbacState.staffAccounts.find((s) => s.normalizedPhone === normalizedPhone);
  if (!staff || !verifyPassword(password, staff.passwordSalt, staff.passwordHash)) {
    const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
    loginAttemptWindow.set(rateKey, { count: nextCount, resetAt: now + 5 * 60_000 });
    return { ok: false, status: 401, error: 'Invalid phone/Gmail or password.' };
  }

  if (!staff.active) {
    return {
      ok: false,
      status: 403,
      error: 'This account is deactivated. Contact the Owner.',
    };
  }

  loginAttemptWindow.delete(rateKey);
  staff.lastLoginAt = new Date().toISOString();
  persistStore();
  const token = signStaffToken(staff);
  return { ok: true, token, staff: toPublicStaff(staff) };
}

// Strict Staff Sanitization Views (NEVER include buyingPrice, profit, supplier, purchasePrice)
export function sanitizeProductForStaff(p: Product): StaffProductView {
  return {
    id: p.id,
    ...(p.productCode ? { productCode: p.productCode } : {}),
    name: p.name,
    category: p.category,
    ...(p.subCategory ? { subCategory: p.subCategory } : {}),
    brand: p.brand,
    ...(p.model ? { model: p.model } : {}),
    ...(p.condition ? { condition: p.condition } : {}),
    ...(p.display ? { display: p.display } : {}),
    ...(p.displayResolution ? { displayResolution: p.displayResolution } : {}),
    ...(p.displaySize ? { displaySize: p.displaySize } : {}),
    ...(p.ram ? { ram: p.ram } : {}),
    ...(p.ssd ? { ssd: p.ssd } : {}),
    ...(p.hdd ? { hdd: p.hdd } : {}),
    ...(p.processor ? { processor: p.processor } : {}),
    ...(p.graphics ? { graphics: p.graphics } : {}),
    sellingPrice: Math.max(0, Number(p.sellingPrice) || 0),
    ...(p.discount !== undefined ? { discount: p.discount } : {}),
    stock: Math.max(0, Number(p.stock) || 0),
    ...(p.isActive !== undefined ? { isActive: p.isActive } : {}),
    warrantyPeriod: p.warrantyPeriod || 'Standard Warranty',
    description: p.description || '',
    ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
    ...(p.galleryImages ? { galleryImages: p.galleryImages } : {}),
    ...(p.videoUrl ? { videoUrl: p.videoUrl } : {}),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function sanitizeOrderForStaff(o: CustomerOrder): StaffOrderView {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    ...(o.customerAccountId ? { customerAccountId: o.customerAccountId } : {}),
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    ...(o.customerEmail ? { customerEmail: o.customerEmail } : {}),
    ...(o.address ? { address: o.address } : {}),
    ...(o.paymentMethod ? { paymentMethod: o.paymentMethod } : {}),
    ...(o.paymentStatus ? { paymentStatus: o.paymentStatus } : {}),
    ...(o.paymentAmount !== undefined ? { paymentAmount: o.paymentAmount } : {}),
    ...(o.advanceAmount !== undefined ? { advanceAmount: o.advanceAmount } : {}),
    ...(o.remainingDue !== undefined ? { remainingDue: o.remainingDue } : {}),
    ...(o.isPaid !== undefined ? { isPaid: o.isPaid } : {}),
    ...(o.paymentVerifiedAt ? { paymentVerifiedAt: o.paymentVerifiedAt } : {}),
    ...(o.paymentRejectedAt ? { paymentRejectedAt: o.paymentRejectedAt } : {}),
    ...(o.paymentVerifiedBy ? { paymentVerifiedBy: o.paymentVerifiedBy } : {}),
    ...(o.transactionId ? { transactionId: o.transactionId } : {}),
    ...(o.senderPhone ? { senderPhone: o.senderPhone } : {}),
    ...(o.couponCode ? { couponCode: o.couponCode } : {}),
    ...(o.discount !== undefined ? { discount: o.discount } : {}),
    ...(o.notes ? { notes: o.notes } : {}),
    items: (o.items ?? []).map((it) => ({
      productId: it.productId,
      productName: it.productName,
      brand: it.brand,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
    })),
    ...(o.subtotal !== undefined ? { subtotal: o.subtotal } : {}),
    ...(o.deliveryCharge !== undefined ? { deliveryCharge: o.deliveryCharge } : {}),
    total: o.total,
    status: o.status,
    date: o.date,
    ...(o.processedAt ? { processedAt: o.processedAt } : {}),
    ...(o.deliveredAt ? { deliveredAt: o.deliveredAt } : {}),
    ...(o.phoneConfirmed !== undefined ? { phoneConfirmed: o.phoneConfirmed } : {}),
    ...(o.phoneConfirmedAt ? { phoneConfirmedAt: o.phoneConfirmedAt } : {}),
    ...(o.courierName ? { courierName: o.courierName } : {}),
    ...(o.saleId ? { saleId: o.saleId } : {}),
    ...(o.invoiceNumber ? { invoiceNumber: o.invoiceNumber } : {}),
    ...(o.stockDeducted !== undefined ? { stockDeducted: o.stockDeducted } : {}),
    ...(o.createdBy ? { createdBy: o.createdBy } : {}),
    ...(o.updatedBy ? { updatedBy: o.updatedBy } : {}),
  };
}

export function sanitizeSaleForStaff(s: Sale): StaffSaleView {
  return {
    id: s.id,
    invoiceNumber: s.invoiceNumber,
    date: s.date,
    ...(s.customerId ? { customerId: s.customerId } : {}),
    customerName: s.customerName,
    customerPhone: s.customerPhone,
    items: (s.items ?? []).map((it) => ({
      productId: it.productId,
      productName: it.productName,
      brand: it.brand,
      warrantyPeriod: it.warrantyPeriod,
      quantity: it.quantity,
      sellingPrice: it.sellingPrice,
      lineTotal: it.lineTotal,
    })),
    subtotal: s.subtotal,
    discount: s.discount,
    ...(s.deliveryCharge !== undefined ? { deliveryCharge: s.deliveryCharge } : {}),
    total: s.total,
    paidAmount: s.paidAmount,
    dueAmount: s.dueAmount,
    paymentType: s.paymentType,
    ...(s.transactionId ? { transactionId: s.transactionId } : {}),
    ...(s.senderPhone ? { senderPhone: s.senderPhone } : {}),
    ...(s.notes ? { notes: s.notes } : {}),
    ...(s.createdBy ? { createdBy: s.createdBy } : {}),
    ...(s.updatedBy ? { updatedBy: s.updatedBy } : {}),
  };
}

export function sanitizeCustomerForStaff(c: Customer): StaffCustomerView {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    ...(c.address ? { address: c.address } : {}),
  };
}

export function seedFallbackProductsIfEmpty(catalogProducts: Product[]): void {
  if (rbacState.workspace.products.length === 0 && catalogProducts.length > 0) {
    rbacState.workspace.products = ensureSequentialProductCodes(
      catalogProducts.map((p) => ({
        ...p,
        buyingPrice: Math.max(0, Number(p.buyingPrice) || 0),
      }))
    );
  }
}

export function getStaffWorkspaceSnapshot(staff?: StaffAccountRecord) {
  const role = staff
    ? normalizeStaffUserRole(staff.accountRole, staff.allowedTabs)
    : 'Cashier';

  if (role === 'Owner') {
    return {
      products: rbacState.workspace.products,
      customerOrders: rbacState.workspace.customerOrders,
      sales: rbacState.workspace.sales,
      customers: rbacState.workspace.customers,
      duePayments: rbacState.workspace.duePayments ?? [],
      expenses: rbacState.workspace.expenses ?? [],
      purchases: rbacState.workspace.purchases ?? [],
      suppliers: rbacState.workspace.suppliers ?? [],
      supplierPayments: rbacState.workspace.supplierPayments ?? [],
      combos: rbacState.workspace.combos ?? [],
      coupons: rbacState.workspace.coupons ?? [],
      brands: rbacState.workspace.brands ?? [],
      reviews: rbacState.workspace.reviews ?? [],
      questions: rbacState.workspace.questions ?? [],
      stockRequests: rbacState.workspace.stockRequests ?? [],
      homePage: rbacState.workspace.homePage,
      siteSeo: rbacState.workspace.siteSeo,
      shopMeta: rbacState.workspace.shopMeta,
      syncedAt: rbacState.workspace.syncedAt,
    };
  }

  const effectiveTabs = staff
    ? enforceRoleAllowedTabs(role, staff.allowedTabs)
    : DEFAULT_MANAGED_TABS;
  const allowed = new Set<NavTab>(effectiveTabs);
  const canFinance = canRoleViewFinancials(role, effectiveTabs);
  const canCustomerDue = role !== 'Cashier' && role !== 'Sales Staff' && role !== 'Editor' && Array.from(CUSTOMER_DUE_SENSITIVE_TABS).some((t) => allowed.has(t));
  const canProducts =
    allowed.has('products') ||
    allowed.has('pos') ||
    allowed.has('purchases') ||
    allowed.has('combos') ||
    allowed.has('dashboard') ||
    allowed.has('reports');
  const canOrders =
    allowed.has('orders') ||
    allowed.has('dashboard') ||
    allowed.has('account-ledger') ||
    allowed.has('customers') ||
    allowed.has('reports');
  const canSales = allowed.has('pos') || allowed.has('orders') || canFinance;

  return {
    products: !canProducts
      ? []
      : canFinance || allowed.has('purchases')
      ? rbacState.workspace.products
      : rbacState.workspace.products.map(sanitizeProductForStaff),
    customerOrders: !canOrders
      ? []
      : canFinance
      ? rbacState.workspace.customerOrders
      : rbacState.workspace.customerOrders.map(sanitizeOrderForStaff),
    sales: !canSales
      ? []
      : canFinance
      ? rbacState.workspace.sales
      : rbacState.workspace.sales.map(sanitizeSaleForStaff),
    customers: canCustomerDue
      ? rbacState.workspace.customers
      : allowed.has('pos')
      ? rbacState.workspace.customers.map(sanitizeCustomerForStaff)
      : [],
    duePayments: canCustomerDue ? rbacState.workspace.duePayments ?? [] : [],
    expenses:
      canFinance &&
      (allowed.has('expenses') ||
        allowed.has('daily-closing') ||
        allowed.has('reports') ||
        allowed.has('account-ledger') ||
        allowed.has('dashboard'))
        ? rbacState.workspace.expenses ?? []
        : [],
    purchases:
      canFinance &&
      (allowed.has('purchases') ||
        allowed.has('account-ledger') ||
        allowed.has('reports') ||
        allowed.has('dashboard'))
        ? rbacState.workspace.purchases ?? []
        : [],
    suppliers:
      canFinance && (allowed.has('purchases') || allowed.has('dashboard'))
        ? rbacState.workspace.suppliers ?? []
        : [],
    supplierPayments:
      canFinance && allowed.has('purchases')
        ? rbacState.workspace.supplierPayments ?? []
        : [],
    combos:
      allowed.has('combos') || allowed.has('pos') || allowed.has('dashboard')
        ? rbacState.workspace.combos ?? []
        : [],
    coupons:
      allowed.has('coupons') || allowed.has('pos') ? rbacState.workspace.coupons ?? [] : [],
    brands:
      allowed.has('categories-brands') || allowed.has('products') || allowed.has('purchases') || allowed.has('reports')
        ? rbacState.workspace.brands ?? []
        : [],
    reviews:
      allowed.has('reviews') || allowed.has('dashboard') ? rbacState.workspace.reviews ?? [] : [],
    questions:
      allowed.has('questions') || allowed.has('dashboard')
        ? rbacState.workspace.questions ?? []
        : [],
    stockRequests:
      allowed.has('stock-requests') || allowed.has('dashboard')
        ? rbacState.workspace.stockRequests ?? []
        : [],
    homePage:
      allowed.has('homepage-editor') || allowed.has('categories-brands')
        ? rbacState.workspace.homePage
        : undefined,
    siteSeo: allowed.has('seo') ? rbacState.workspace.siteSeo : undefined,
    shopMeta: rbacState.workspace.shopMeta,
    syncedAt: rbacState.workspace.syncedAt,
  };
}

export function getOwnerMirrorSnapshot() {
  return {
    customerOrders: rbacState.workspace.customerOrders,
    sales: rbacState.workspace.sales,
    customers: rbacState.workspace.customers,
    duePayments: rbacState.workspace.duePayments ?? [],
    purchases: rbacState.workspace.purchases ?? [],
    suppliers: rbacState.workspace.suppliers ?? [],
    supplierPayments: rbacState.workspace.supplierPayments ?? [],
    expenses: rbacState.workspace.expenses ?? [],
    ...(rbacState.workspace.syncedAt
      ? {
          shopMeta: rbacState.workspace.shopMeta,
          homePage: rbacState.workspace.homePage,
          siteSeo: rbacState.workspace.siteSeo,
        }
      : {}),
    syncedAt: rbacState.workspace.syncedAt,
  };
}

export function getFullOwnerWorkspaceSnapshot() {
  const pendingPublicSet = new Set(rbacState.pendingPublicOrderIds);
  const mirroredOrders = rbacState.workspace.customerOrders.filter((o) =>
    pendingPublicSet.has(o.id)
  );
  return {
    products: rbacState.workspace.products,
    customerOrders: rbacState.workspace.customerOrders,
    sales: rbacState.workspace.sales,
    customers: rbacState.workspace.customers,
    duePayments: rbacState.workspace.duePayments ?? [],
    purchases: rbacState.workspace.purchases ?? [],
    suppliers: rbacState.workspace.suppliers ?? [],
    supplierPayments: rbacState.workspace.supplierPayments ?? [],
    expenses: rbacState.workspace.expenses ?? [],
    combos: rbacState.workspace.combos ?? [],
    coupons: rbacState.workspace.coupons ?? [],
    brands: rbacState.workspace.brands ?? [],
    reviews: rbacState.workspace.reviews ?? [],
    questions: rbacState.workspace.questions ?? [],
    stockRequests: rbacState.workspace.stockRequests ?? [],
    homePage: rbacState.workspace.homePage,
    siteSeo: rbacState.workspace.siteSeo,
    shopMeta: rbacState.workspace.shopMeta,
    deletedProductIds: rbacState.workspace.deletedProductIds ?? [],
    moduleUpdatedAt: rbacState.workspace.moduleUpdatedAt ?? {},
    syncedAt: rbacState.workspace.syncedAt,
    pendingOps: rbacState.pendingOps,
    mirroredOrders,
  };
}

export function getPublicStorefrontSnapshot() {
  if (!rbacState.workspace.syncedAt) {
    return null;
  }
  const {
    lowStockLimit: _lsl,
    warrantyNote: _wn,
    orderSoundEnabled: _ose,
    ...publicShopMeta
  } = rbacState.workspace.shopMeta;
  return {
    products: rbacState.workspace.products.map((p) => ({
      ...p,
      buyingPrice: 0,
      notes: undefined,
      serialNumber: '',
    })),
    brands: rbacState.workspace.brands ?? [],
    combos: rbacState.workspace.combos ?? [],
    coupons: rbacState.workspace.coupons ?? [],
    reviews: (rbacState.workspace.reviews ?? []).filter((r) => r.status === 'approved'),
    questions: (rbacState.workspace.questions ?? []).filter((q) => q.status === 'approved'),
    homePage: rbacState.workspace.homePage,
    siteSeo: rbacState.workspace.siteSeo,
    shopMeta: publicShopMeta,
    deletedProductIds: rbacState.workspace.deletedProductIds ?? [],
    moduleUpdatedAt: rbacState.workspace.moduleUpdatedAt ?? {},
    syncedAt: rbacState.workspace.syncedAt,
  };
}

function hasAnyServerWorkspaceLedgers(): boolean {
  const ws = rbacState.workspace;
  return Boolean(
    ws.sales.length > 0 ||
      ws.customers.length > 0 ||
      (ws.duePayments?.length ?? 0) > 0 ||
      (ws.purchases?.length ?? 0) > 0 ||
      (ws.suppliers?.length ?? 0) > 0 ||
      (ws.supplierPayments?.length ?? 0) > 0 ||
      (ws.expenses?.length ?? 0) > 0 ||
      ws.customerOrders.length > 0 ||
      (ws.stockRequests?.length ?? 0) > 0 ||
      (ws.reviews?.length ?? 0) > 0 ||
      (ws.questions?.length ?? 0) > 0
  );
}

function mergeLedgerRecordsById<T extends { id: string; updatedAt?: string }>(
  existing: T[] | undefined,
  incoming: T[] | undefined,
  isPatch: boolean,
  cap?: number
): T[] {
  const prev = Array.isArray(existing) ? existing : [];
  const next = Array.isArray(incoming) ? incoming : [];
  if (isPatch) {
    return cap ? next.slice(0, cap) : next;
  }
  if (next.length === 0 && prev.length > 0) {
    return cap ? prev.slice(0, cap) : prev;
  }
  const map = new Map<string, T>();
  for (const item of prev) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of next) {
    if (!item?.id) continue;
    const prevItem = map.get(item.id);
    if (!prevItem) {
      map.set(item.id, item);
      continue;
    }
    const incMs = item.updatedAt ? new Date(item.updatedAt).getTime() || 0 : 0;
    const prevMs = prevItem.updatedAt ? new Date(prevItem.updatedAt).getTime() || 0 : 0;
    if (incMs === 0 || prevMs === 0 || incMs >= prevMs) {
      map.set(item.id, item);
    }
  }
  const merged = Array.from(map.values());
  return cap ? merged.slice(0, cap) : merged;
}

export function syncOwnerWorkspaceSnapshot(input: {
  mode?: 'full' | 'patch';
  clientHydrated?: boolean;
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
  shopMeta?: Partial<ServerWorkspaceMirror['shopMeta']>;
  deletedProductIds?: string[];
  moduleUpdatedAt?: Record<string, number>;
  ownerPin?: string;
}): { pendingOps: PendingSyncOp[]; mirroredOrders: CustomerOrder[]; skippedEmptyOverwrite?: boolean } {
  if (typeof input.ownerPin === 'string') {
    const cleanPin = input.ownerPin.trim();
    if (cleanPin.length >= 4 && cleanPin.length <= 64) {
      const { salt, hash } = hashPassword(cleanPin);
      rbacState.ownerPinSalt = salt;
      rbacState.ownerPinHash = hash;
      ownerPinAttemptWindow.clear();
    }
  }

  const isPatch = input.mode === 'patch';
  const incomingLedgersAllEmpty =
    (input.sales?.length ?? 0) === 0 &&
    (input.customers?.length ?? 0) === 0 &&
    (input.duePayments?.length ?? 0) === 0 &&
    (input.purchases?.length ?? 0) === 0 &&
    (input.suppliers?.length ?? 0) === 0 &&
    (input.supplierPayments?.length ?? 0) === 0 &&
    (input.expenses?.length ?? 0) === 0 &&
    (input.customerOrders?.length ?? 0) === 0 &&
    (input.stockRequests?.length ?? 0) === 0 &&
    (input.reviews?.length ?? 0) === 0 &&
    (input.questions?.length ?? 0) === 0;

  if (
    !isPatch &&
    rbacState.workspace.syncedAt !== null &&
    (input.clientHydrated === false || (incomingLedgersAllEmpty && hasAnyServerWorkspaceLedgers()))
  ) {
    const pendingPublicSet = new Set(rbacState.pendingPublicOrderIds);
    const mirroredOrders = rbacState.workspace.customerOrders.filter((o) =>
      pendingPublicSet.has(o.id)
    );
    persistStore();
    return {
      pendingOps: rbacState.pendingOps,
      mirroredOrders,
      skippedEmptyOverwrite: true,
    };
  }

  // Pending ops that haven't been acked by Owner yet stay authoritative over incoming mirror for touched IDs
  const pendingOrderIds = new Set<string>();
  const pendingSaleIds = new Set<string>();
  const pendingProductStock = new Map<string, number>();

  for (const op of rbacState.pendingOps) {
    if (op.type === 'order_updated') {
      pendingOrderIds.add(op.order.id);
      if (Array.isArray(op.productStockUpdates)) {
        op.productStockUpdates.forEach((ps) => pendingProductStock.set(ps.productId, ps.newStock));
      }
    } else if (op.type === 'order_stock_adjusted') {
      pendingOrderIds.add(op.orderId);
      op.productStockUpdates.forEach((ps) => pendingProductStock.set(ps.productId, ps.newStock));
    } else if (op.type === 'order_delivered') {
      pendingOrderIds.add(op.order.id);
      pendingSaleIds.add(op.sale.id);
      op.productStockUpdates.forEach((ps) => pendingProductStock.set(ps.productId, ps.newStock));
    } else if (op.type === 'sale_created') {
      pendingSaleIds.add(op.sale.id);
      op.productStockUpdates.forEach((ps) => pendingProductStock.set(ps.productId, ps.newStock));
    }
  }

  const nowMs = Date.now();
  const prevTimestamps = rbacState.workspace.moduleUpdatedAt ?? {};
  const nextTimestamps: Record<string, number> = {
    ...prevTimestamps,
    ...(input.moduleUpdatedAt ?? {}),
  };

  const mergedDeletedIds = Array.from(
    new Set([
      ...(rbacState.workspace.deletedProductIds ?? []),
      ...(Array.isArray(input.deletedProductIds) ? input.deletedProductIds : []),
    ])
  )
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    .slice(-500);
  if (mergedDeletedIds.length > 0 || Array.isArray(input.deletedProductIds)) {
    rbacState.workspace.deletedProductIds = mergedDeletedIds;
  }
  const deletedSet = new Set(rbacState.workspace.deletedProductIds ?? []);

  if (Array.isArray(input.products)) {
    const incomingFiltered = input.products.filter((p) => p && p.id && !deletedSet.has(p.id));
    const serverProductsTs = prevTimestamps.products ?? 0;
    const incomingProductsTs =
      typeof input.moduleUpdatedAt?.products === 'number' ? input.moduleUpdatedAt.products : 0;

    let resolvedProducts: Product[];
    if (!isPatch && serverProductsTs > 0 && serverProductsTs > incomingProductsTs + 1500) {
      // Protect newer server-side mutations (e.g., public order stock deduction, staff edit) from stale full syncs
      const serverById = new Map(
        rbacState.workspace.products.filter((p) => !deletedSet.has(p.id)).map((p) => [p.id, p])
      );
      const mergedMap = new Map<string, Product>(serverById);
      for (const inc of incomingFiltered) {
        const srv = serverById.get(inc.id);
        if (!srv) {
          mergedMap.set(inc.id, inc);
        } else {
          const incMs = new Date(inc.updatedAt || 0).getTime() || 0;
          const srvMs = new Date(srv.updatedAt || 0).getTime() || 0;
          if (incMs > srvMs + 500) {
            mergedMap.set(inc.id, inc);
          }
        }
      }
      resolvedProducts = Array.from(mergedMap.values());
    } else {
      resolvedProducts = incomingFiltered;
    }

    rbacState.workspace.products = ensureSequentialProductCodes(
      resolvedProducts.map((p) => ({
        ...p,
        stock: pendingProductStock.has(p.id) ? pendingProductStock.get(p.id)! : p.stock,
      }))
    );
    if (isPatch) {
      nextTimestamps.products = Math.max(nextTimestamps.products ?? 0, nowMs);
    } else {
      nextTimestamps.products = Math.max(serverProductsTs, incomingProductsTs || nowMs);
    }
  } else if (deletedSet.size > 0) {
    rbacState.workspace.products = rbacState.workspace.products.filter(
      (p) => !deletedSet.has(p.id)
    );
  }

  let mirroredOrders: CustomerOrder[] = [];
  if (Array.isArray(input.customerOrders)) {
    const incomingIds = new Set(input.customerOrders.map((o) => o.id));
    const pendingPublicSet = new Set(rbacState.pendingPublicOrderIds);
    const existingPendingOrders = new Map(
      rbacState.workspace.customerOrders
        .filter((o) => pendingOrderIds.has(o.id))
        .map((o) => [o.id, o])
    );

    // Preserve newly mirrored public orders until Owner ingests them into Firestore
    mirroredOrders = rbacState.workspace.customerOrders.filter(
      (o) => pendingPublicSet.has(o.id) && !incomingIds.has(o.id) && !pendingOrderIds.has(o.id)
    );
    rbacState.pendingPublicOrderIds = rbacState.pendingPublicOrderIds.filter(
      (id) => !incomingIds.has(id)
    );

    const existingOrderMap = new Map(rbacState.workspace.customerOrders.map((o) => [o.id, o]));
    if (!isPatch && input.customerOrders.length === 0 && rbacState.workspace.customerOrders.length > 0) {
      // Preserve existing orders on empty full sync
    } else {
      const preservedRemoteOnly = !isPatch
        ? rbacState.workspace.customerOrders.filter(
            (o) => !incomingIds.has(o.id) && !pendingPublicSet.has(o.id) && !pendingOrderIds.has(o.id)
          )
        : [];
      rbacState.workspace.customerOrders = [
        ...mirroredOrders,
        ...input.customerOrders.map((o) => {
          const pendingOrd = existingPendingOrders.get(o.id);
          if (pendingOrd) return pendingOrd;
          const prevOrd = existingOrderMap.get(o.id);
          if (!prevOrd) return o;
          return {
            ...o,
            ...(prevOrd.stockDeducted && o.stockDeducted === undefined
              ? { stockDeducted: true }
              : {}),
            ...(prevOrd.customerIp && !o.customerIp
              ? { customerIp: prevOrd.customerIp }
              : {}),
            ...(prevOrd.phoneConfirmed && o.phoneConfirmed === undefined
              ? {
                  phoneConfirmed: true,
                  ...(prevOrd.phoneConfirmedAt && !o.phoneConfirmedAt
                    ? { phoneConfirmedAt: prevOrd.phoneConfirmedAt }
                    : {}),
                }
              : {}),
          };
        }),
        ...preservedRemoteOnly,
      ];
    }
  } else {
    const pendingPublicSet = new Set(rbacState.pendingPublicOrderIds);
    mirroredOrders = rbacState.workspace.customerOrders.filter((o) => pendingPublicSet.has(o.id));
  }

  if (Array.isArray(input.sales)) {
    const existingPendingSales = rbacState.workspace.sales.filter((s) => pendingSaleIds.has(s.id));
    const incomingIds = new Set(input.sales.map((s) => s.id));
    const mergedSales = mergeLedgerRecordsById(
      rbacState.workspace.sales,
      input.sales,
      isPatch,
      2000
    );
    rbacState.workspace.sales = [
      ...existingPendingSales.filter((s) => !incomingIds.has(s.id)),
      ...mergedSales.filter((s) => !existingPendingSales.some((ps) => ps.id === s.id) || incomingIds.has(s.id)),
    ].slice(0, 2000);
  }
  if (Array.isArray(input.customers)) {
    rbacState.workspace.customers = mergeLedgerRecordsById(
      rbacState.workspace.customers,
      input.customers,
      isPatch
    );
  }
  if (Array.isArray(input.duePayments)) {
    rbacState.workspace.duePayments = mergeLedgerRecordsById(
      rbacState.workspace.duePayments,
      input.duePayments,
      isPatch,
      2000
    );
  }
  if (Array.isArray(input.purchases)) {
    rbacState.workspace.purchases = mergeLedgerRecordsById(
      rbacState.workspace.purchases,
      input.purchases,
      isPatch,
      2000
    );
  }
  if (Array.isArray(input.suppliers)) {
    rbacState.workspace.suppliers = mergeLedgerRecordsById(
      rbacState.workspace.suppliers,
      input.suppliers,
      isPatch
    );
  }
  if (Array.isArray(input.supplierPayments)) {
    rbacState.workspace.supplierPayments = mergeLedgerRecordsById(
      rbacState.workspace.supplierPayments,
      input.supplierPayments,
      isPatch,
      2000
    );
  }
  if (Array.isArray(input.expenses)) {
    rbacState.workspace.expenses = mergeLedgerRecordsById(
      rbacState.workspace.expenses,
      input.expenses,
      isPatch,
      2000
    );
  }

  const shouldAcceptConfigModule = (key: string): boolean => {
    if (isPatch) return true;
    const srvTs = prevTimestamps[key] ?? 0;
    const incTs = typeof input.moduleUpdatedAt?.[key] === 'number' ? input.moduleUpdatedAt[key] : 0;
    return !(srvTs > 0 && srvTs > incTs + 1500);
  };

  if (Array.isArray(input.combos) && shouldAcceptConfigModule('combos')) {
    rbacState.workspace.combos = input.combos;
    nextTimestamps.combos = isPatch
      ? Math.max(nextTimestamps.combos ?? 0, nowMs)
      : Math.max(prevTimestamps.combos ?? 0, input.moduleUpdatedAt?.combos ?? nowMs);
  }
  if (Array.isArray(input.coupons) && shouldAcceptConfigModule('coupons')) {
    rbacState.workspace.coupons = input.coupons;
    nextTimestamps.coupons = isPatch
      ? Math.max(nextTimestamps.coupons ?? 0, nowMs)
      : Math.max(prevTimestamps.coupons ?? 0, input.moduleUpdatedAt?.coupons ?? nowMs);
  }
  if (Array.isArray(input.brands) && shouldAcceptConfigModule('brands')) {
    rbacState.workspace.brands = input.brands;
    nextTimestamps.brands = isPatch
      ? Math.max(nextTimestamps.brands ?? 0, nowMs)
      : Math.max(prevTimestamps.brands ?? 0, input.moduleUpdatedAt?.brands ?? nowMs);
  }
  if (Array.isArray(input.reviews)) {
    rbacState.workspace.reviews = mergeLedgerRecordsById(
      rbacState.workspace.reviews,
      input.reviews,
      isPatch,
      400
    );
  }
  if (Array.isArray(input.questions)) {
    rbacState.workspace.questions = mergeLedgerRecordsById(
      rbacState.workspace.questions,
      input.questions,
      isPatch,
      400
    );
  }
  if (Array.isArray(input.stockRequests)) {
    rbacState.workspace.stockRequests = mergeLedgerRecordsById(
      rbacState.workspace.stockRequests,
      input.stockRequests,
      isPatch,
      300
    );
  }
  if (input.homePage && shouldAcceptConfigModule('homePage')) {
    rbacState.workspace.homePage = input.homePage;
    nextTimestamps.homePage = isPatch
      ? Math.max(nextTimestamps.homePage ?? 0, nowMs)
      : Math.max(prevTimestamps.homePage ?? 0, input.moduleUpdatedAt?.homePage ?? nowMs);
  }
  if (input.siteSeo && shouldAcceptConfigModule('siteSeo')) {
    rbacState.workspace.siteSeo = input.siteSeo;
    nextTimestamps.siteSeo = isPatch
      ? Math.max(nextTimestamps.siteSeo ?? 0, nowMs)
      : Math.max(prevTimestamps.siteSeo ?? 0, input.moduleUpdatedAt?.siteSeo ?? nowMs);
  }
  if (input.shopMeta && shouldAcceptConfigModule('publicShop')) {
    rbacState.workspace.shopMeta = {
      ...rbacState.workspace.shopMeta,
      ...input.shopMeta,
    };
    nextTimestamps.publicShop = isPatch
      ? Math.max(nextTimestamps.publicShop ?? 0, nowMs)
      : Math.max(prevTimestamps.publicShop ?? 0, input.moduleUpdatedAt?.publicShop ?? nowMs);
  }
  rbacState.workspace.moduleUpdatedAt = nextTimestamps;
  rbacState.workspace.syncedAt = new Date().toISOString();
  persistStore();
  return { pendingOps: rbacState.pendingOps, mirroredOrders };
}

export function staffRecordWorkspacePatch(
  module: string,
  payload: Record<string, unknown>,
  staff?: StaffAccountRecord
): { ok: true } | { ok: false; status: number; error: string } {
  const safeModule = module.trim().slice(0, 64);
  const role: StaffUserRole = staff
    ? normalizeStaffUserRole(staff.accountRole, staff.allowedTabs)
    : 'Manager';
  const staffTabs = staff
    ? enforceRoleAllowedTabs(role, staff.allowedTabs)
    : DEFAULT_MANAGED_TABS;

  if (role === 'Viewer') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Viewer role is read-only and cannot modify data.',
    };
  }
  if (role === 'Sales Staff') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Sales Staff can view orders and change order status only.',
    };
  }
  if (role === 'Cashier') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Cashier role can only perform POS billing and order processing.',
    };
  }
  if (role === 'Manager' && safeModule === 'settings') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Managers cannot modify Shop Settings.',
    };
  }
  if (role === 'Editor' && safeModule !== 'products' && safeModule !== 'homepage-editor') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Editor can only edit product photos, descriptions, banners and blog.',
    };
  }
  if (safeModule === 'seo' && role !== 'Owner' && role !== 'Manager') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Only Owner and Manager roles can access SEO & Marketing.',
    };
  }
  if (safeModule === 'payments' && role !== 'Owner' && role !== 'Manager') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Only Owner and Manager roles can access Payments.',
    };
  }

  const canFinance = canRoleViewFinancials(role, staffTabs);
  const canCustomerDue = hasAnyCustomerDueTab(staffTabs);

  let mergedPayload: Record<string, unknown> = payload;

  if (safeModule === 'products' && Array.isArray(payload.products)) {
    const existingById = new Map(rbacState.workspace.products.map((p) => [p.id, p]));
    if (role === 'Editor') {
      const incoming = payload.products as Product[];
      if (existingById.size > 0) {
        const incomingById = new Map(incoming.map((p) => [p.id, p]));
        for (const p of incoming) {
          if (!existingById.has(p.id)) {
            return {
              ok: false,
              status: 403,
              error: 'Access denied: Editor cannot add new products — only edit existing product photos & descriptions.',
            };
          }
        }
        if (incomingById.size < existingById.size) {
          return {
            ok: false,
            status: 403,
            error: 'Access denied: Editor cannot delete products.',
          };
        }
      }
      const editorProducts = rbacState.workspace.products.map((prev) => {
        const nextItem = incoming.find((p) => p.id === prev.id);
        if (!nextItem) return prev;
        return {
          ...prev,
          description:
            typeof nextItem.description === 'string'
              ? nextItem.description
              : prev.description,
          seoTitle:
            typeof nextItem.seoTitle === 'string'
              ? nextItem.seoTitle.trim() || undefined
              : prev.seoTitle,
          imageUrl:
            typeof nextItem.imageUrl === 'string'
              ? nextItem.imageUrl.trim() || undefined
              : undefined,
          galleryImages: Array.isArray(nextItem.galleryImages)
            ? nextItem.galleryImages
                .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
                .slice(0, 6)
            : undefined,
          videoUrl:
            typeof nextItem.videoUrl === 'string'
              ? nextItem.videoUrl.trim() || undefined
              : undefined,
          updatedAt: new Date().toISOString(),
        };
      });
      rbacState.workspace.products = editorProducts;
      mergedPayload = { products: editorProducts };
    } else {
      const incomingDeleted = Array.isArray(payload.deletedProductIds)
        ? payload.deletedProductIds.filter(
            (x): x is string => typeof x === 'string' && x.trim().length > 0
          )
        : [];
      const mergedDeletedIds = Array.from(
        new Set([...(rbacState.workspace.deletedProductIds ?? []), ...incomingDeleted])
      ).slice(-500);
      rbacState.workspace.deletedProductIds = mergedDeletedIds;
      const deletedSet = new Set(mergedDeletedIds);

      const normalized = ensureSequentialProductCodes(
        (payload.products as Product[]).filter((p) => p && p.id && !deletedSet.has(p.id))
      ).map((p) => {
        if (canFinance) return p;
        const prev = existingById.get(p.id);
        return {
          ...p,
          buyingPrice: prev ? prev.buyingPrice : 0,
          notes: prev ? prev.notes : undefined,
        };
      });
      rbacState.workspace.products = normalized;
      mergedPayload = {
        ...payload,
        products: normalized,
        deletedProductIds: mergedDeletedIds,
      };
    }
  } else if (safeModule === 'expenses' && Array.isArray(payload.expenses)) {
    rbacState.workspace.expenses = payload.expenses as Expense[];
  } else if (safeModule === 'purchases') {
    if (Array.isArray(payload.purchases)) rbacState.workspace.purchases = payload.purchases as Purchase[];
    if (Array.isArray(payload.suppliers)) rbacState.workspace.suppliers = payload.suppliers as Supplier[];
    if (Array.isArray(payload.supplierPayments)) {
      rbacState.workspace.supplierPayments = payload.supplierPayments as SupplierPayment[];
    }
    if (Array.isArray(payload.products)) {
      rbacState.workspace.products = ensureSequentialProductCodes(payload.products as Product[]);
    }
  } else if (safeModule === 'customers') {
    if (Array.isArray(payload.customers)) {
      const existingCustMap = new Map(rbacState.workspace.customers.map((c) => [c.id, c]));
      const nextCustomers = (payload.customers as Customer[]).map((c) => {
        if (canCustomerDue) return c;
        const prev = existingCustMap.get(c.id);
        return {
          ...c,
          totalPurchases: prev ? prev.totalPurchases : 0,
          totalDue: prev ? prev.totalDue : 0,
        };
      });
      rbacState.workspace.customers = nextCustomers;
      mergedPayload = { ...payload, customers: nextCustomers };
    }
    if (Array.isArray(payload.duePayments) && canCustomerDue) {
      rbacState.workspace.duePayments = payload.duePayments as DuePayment[];
    }
  } else if (safeModule === 'combos' && Array.isArray(payload.combos)) {
    rbacState.workspace.combos = payload.combos as ComboOffer[];
  } else if (safeModule === 'coupons' && Array.isArray(payload.coupons)) {
    rbacState.workspace.coupons = payload.coupons as Coupon[];
  } else if (safeModule === 'categories-brands') {
    if (Array.isArray(payload.brands)) rbacState.workspace.brands = payload.brands as BrandItem[];
    if (payload.homePage && typeof payload.homePage === 'object') {
      rbacState.workspace.homePage = payload.homePage as HomePageConfig;
    }
  } else if (safeModule === 'reviews' && Array.isArray(payload.reviews)) {
    rbacState.workspace.reviews = payload.reviews as ReviewRecord[];
  } else if (safeModule === 'questions' && Array.isArray(payload.questions)) {
    rbacState.workspace.questions = payload.questions as QuestionRecord[];
  } else if (safeModule === 'stock-requests' && Array.isArray(payload.stockRequests)) {
    rbacState.workspace.stockRequests = payload.stockRequests as StockRequest[];
  } else if (safeModule === 'homepage-editor' && payload.homePage && typeof payload.homePage === 'object') {
    const incomingHome = payload.homePage as HomePageConfig;
    if (role === 'Editor' && rbacState.workspace.homePage) {
      const prevHome = rbacState.workspace.homePage;
      const mergedEditorHome: HomePageConfig = {
        ...prevHome,
        slides: Array.isArray(incomingHome.slides) && incomingHome.slides.length > 0 ? incomingHome.slides : prevHome.slides,
        heroAutoSlide: incomingHome.heroAutoSlide ?? prevHome.heroAutoSlide,
        heroIntervalMs: incomingHome.heroIntervalMs ?? prevHome.heroIntervalMs,
        promoLeft: incomingHome.promoLeft ?? prevHome.promoLeft,
        promoRight: incomingHome.promoRight ?? prevHome.promoRight,
        marqueeText: typeof incomingHome.marqueeText === 'string' ? incomingHome.marqueeText : prevHome.marqueeText,
        trustHighlights: Array.isArray(incomingHome.trustHighlights) ? incomingHome.trustHighlights : prevHome.trustHighlights,
        budgetSectionTitle: typeof incomingHome.budgetSectionTitle === 'string' ? incomingHome.budgetSectionTitle : prevHome.budgetSectionTitle,
        budgetCardCtaText: typeof incomingHome.budgetCardCtaText === 'string' ? incomingHome.budgetCardCtaText : prevHome.budgetCardCtaText,
        budgetAutoSync: typeof incomingHome.budgetAutoSync === 'boolean' ? incomingHome.budgetAutoSync : prevHome.budgetAutoSync,
        budgetTiers: Array.isArray(incomingHome.budgetTiers) ? incomingHome.budgetTiers : prevHome.budgetTiers,
        shopByBrandTitle: typeof incomingHome.shopByBrandTitle === 'string' ? incomingHome.shopByBrandTitle : prevHome.shopByBrandTitle,
        shopByBrandSubtitle: typeof incomingHome.shopByBrandSubtitle === 'string' ? incomingHome.shopByBrandSubtitle : prevHome.shopByBrandSubtitle,
        topBrandLogos: Array.isArray(incomingHome.topBrandLogos) ? incomingHome.topBrandLogos : prevHome.topBrandLogos,
        featuredBrandOrder: Array.isArray(incomingHome.featuredBrandOrder) ? incomingHome.featuredBrandOrder : prevHome.featuredBrandOrder,
        warrantyPopupConfig: incomingHome.warrantyPopupConfig ?? prevHome.warrantyPopupConfig,
        festivalBanner: incomingHome.festivalBanner ?? prevHome.festivalBanner,
        storeBanner: incomingHome.storeBanner ?? prevHome.storeBanner,
        blogSectionTitle: typeof incomingHome.blogSectionTitle === 'string' ? incomingHome.blogSectionTitle : prevHome.blogSectionTitle,
        blogPosts: Array.isArray(incomingHome.blogPosts) ? incomingHome.blogPosts : prevHome.blogPosts,
        sectionVisibility: {
          ...(prevHome.sectionVisibility ?? {}),
          ...(incomingHome.sectionVisibility?.hero !== undefined ? { hero: incomingHome.sectionVisibility.hero } : {}),
          ...(incomingHome.sectionVisibility?.trustStrip !== undefined ? { trustStrip: incomingHome.sectionVisibility.trustStrip } : {}),
          ...(incomingHome.sectionVisibility?.marquee !== undefined ? { marquee: incomingHome.sectionVisibility.marquee } : {}),
          ...(incomingHome.sectionVisibility?.shopByBrand !== undefined ? { shopByBrand: incomingHome.sectionVisibility.shopByBrand } : {}),
          ...(incomingHome.sectionVisibility?.budgetSection !== undefined ? { budgetSection: incomingHome.sectionVisibility.budgetSection } : {}),
          ...(incomingHome.sectionVisibility?.warrantyPopup !== undefined ? { warrantyPopup: incomingHome.sectionVisibility.warrantyPopup } : {}),
          ...(incomingHome.sectionVisibility?.festivalBanner !== undefined ? { festivalBanner: incomingHome.sectionVisibility.festivalBanner } : {}),
          ...(incomingHome.sectionVisibility?.storeBanner !== undefined ? { storeBanner: incomingHome.sectionVisibility.storeBanner } : {}),
          ...(incomingHome.sectionVisibility?.blog !== undefined ? { blog: incomingHome.sectionVisibility.blog } : {}),
        },
      };
      rbacState.workspace.homePage = mergedEditorHome;
      mergedPayload = { homePage: mergedEditorHome };
    } else {
      rbacState.workspace.homePage = incomingHome;
    }
  } else if (safeModule === 'seo' && payload.siteSeo && typeof payload.siteSeo === 'object') {
    rbacState.workspace.siteSeo = payload.siteSeo as SiteSeoConfig;
  } else if (safeModule === 'payments' && payload.paymentConfig && typeof payload.paymentConfig === 'object') {
    const incomingPaymentCfg = payload.paymentConfig as PaymentConfig;
    const sanitizedCfg: PaymentConfig = {
      ...incomingPaymentCfg,
      methods: {
        ...incomingPaymentCfg.methods,
        card: Boolean(incomingPaymentCfg.methods?.card),
      },
      gatewayConnected: Boolean(incomingPaymentCfg.gatewayConnected ?? incomingPaymentCfg.methods?.card),
    };
    rbacState.workspace.shopMeta = {
      ...rbacState.workspace.shopMeta,
      paymentConfig: sanitizedCfg,
      bkashNumber: sanitizedCfg.accounts?.bKash?.accountNumber?.trim() || undefined,
      bkashType: sanitizedCfg.accounts?.bKash?.accountType || 'Personal',
      nagadNumber: sanitizedCfg.accounts?.Nagad?.accountNumber?.trim() || undefined,
      nagadType: sanitizedCfg.accounts?.Nagad?.accountType || 'Personal',
      rocketNumber: sanitizedCfg.accounts?.Rocket?.accountNumber?.trim() || undefined,
    };
    mergedPayload = {
      shopMeta: rbacState.workspace.shopMeta,
      paymentConfig: sanitizedCfg,
    };
  } else if (safeModule === 'settings' && payload.shopMeta && typeof payload.shopMeta === 'object') {
    rbacState.workspace.shopMeta = {
      ...rbacState.workspace.shopMeta,
      ...(payload.shopMeta as Partial<ServerWorkspaceMirror['shopMeta']>),
    };
  }

  rbacState.workspace.moduleUpdatedAt = {
    ...(rbacState.workspace.moduleUpdatedAt ?? {}),
    [safeModule === 'categories-brands'
      ? 'brands'
      : safeModule === 'homepage-editor'
      ? 'homePage'
      : safeModule === 'seo'
      ? 'siteSeo'
      : safeModule === 'settings' || safeModule === 'payments'
      ? 'publicShop'
      : safeModule]: Date.now(),
  };
  rbacState.workspace.syncedAt = new Date().toISOString();

  rbacState.pendingOps.push({
    opId: `op_${crypto.randomBytes(8).toString('hex')}`,
    type: 'workspace_patch',
    at: new Date().toISOString(),
    module: safeModule,
    payload: mergedPayload,
  });
  persistStore();
  return { ok: true };
}

export function recordPublicFeedbackInMirror(
  kind: 'review' | 'question' | 'stock-request',
  item: ReviewRecord | QuestionRecord | StockRequest
): void {
  if (kind === 'review') {
    const rev = item as ReviewRecord;
    const list = rbacState.workspace.reviews ?? [];
    if (!list.some((r) => r.id === rev.id)) {
      rbacState.workspace.reviews = [rev, ...list].slice(0, 400);
      persistStore();
    }
  } else if (kind === 'question') {
    const q = item as QuestionRecord;
    const list = rbacState.workspace.questions ?? [];
    if (!list.some((x) => x.id === q.id)) {
      rbacState.workspace.questions = [q, ...list].slice(0, 400);
      persistStore();
    }
  } else if (kind === 'stock-request') {
    const sr = item as StockRequest;
    const list = rbacState.workspace.stockRequests ?? [];
    if (!list.some((x) => x.id === sr.id)) {
      rbacState.workspace.stockRequests = [sr, ...list].slice(0, 300);
      persistStore();
    }
  }
}

export function ackPendingOps(opIds: string[], publicOrderIds?: string[]): void {
  let changed = false;
  if (Array.isArray(opIds) && opIds.length > 0) {
    const ackSet = new Set(opIds);
    rbacState.pendingOps = rbacState.pendingOps.filter((op) => !ackSet.has(op.opId));
    changed = true;
  }
  if (Array.isArray(publicOrderIds) && publicOrderIds.length > 0) {
    const orderAckSet = new Set(publicOrderIds);
    rbacState.pendingPublicOrderIds = rbacState.pendingPublicOrderIds.filter(
      (id) => !orderAckSet.has(id)
    );
    changed = true;
  }
  if (changed) persistStore();
}

export function recordPublicCustomerOrderInMirror(order: CustomerOrder): {
  order: CustomerOrder;
  productStockUpdates: Array<{ productId: string; newStock: number }>;
} {
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    const existing = rbacState.workspace.customerOrders[idx];
    const preserved: CustomerOrder = {
      ...order,
      status: existing.status,
      ...(existing.stockDeducted ? { stockDeducted: true } : {}),
    };
    rbacState.workspace.customerOrders[idx] = preserved;
    persistStore();
    return { order: preserved, productStockUpdates: [] };
  }

  const nowIso = new Date().toISOString();
  const qtyByProd = new Map<string, number>();
  for (const it of order.items ?? []) {
    if (!it?.productId) continue;
    const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
    qtyByProd.set(it.productId, (qtyByProd.get(it.productId) ?? 0) + qty);
  }

  const productStockUpdates: Array<{ productId: string; newStock: number }> = [];
  for (const [prodId, qty] of qtyByProd.entries()) {
    const pIdx = rbacState.workspace.products.findIndex((p) => p.id === prodId);
    if (pIdx >= 0) {
      const prod = rbacState.workspace.products[pIdx];
      const nextStock = Math.max(0, prod.stock - qty);
      rbacState.workspace.products[pIdx] = {
        ...prod,
        stock: nextStock,
        updatedAt: nowIso,
      };
      productStockUpdates.push({ productId: prodId, newStock: nextStock });
    }
  }

  const storedOrder: CustomerOrder = {
    ...order,
    stockDeducted: true,
  };
  rbacState.workspace.customerOrders.unshift(storedOrder);
  if (!rbacState.pendingPublicOrderIds.includes(order.id)) {
    rbacState.pendingPublicOrderIds.push(order.id);
  }
  if (productStockUpdates.length > 0) {
    rbacState.workspace.moduleUpdatedAt = {
      ...(rbacState.workspace.moduleUpdatedAt ?? {}),
      products: Date.now(),
    };
    rbacState.pendingOps.push({
      opId: `op_${crypto.randomBytes(8).toString('hex')}`,
      type: 'order_stock_adjusted',
      at: nowIso,
      orderId: storedOrder.id,
      productStockUpdates,
    });
  }
  persistStore();
  return { order: storedOrder, productStockUpdates };
}

function makeStaffActor(staff: StaffAccountRecord): AuditActor {
  const accountRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  return {
    id: staff.id,
    name: staff.name,
    role: accountRole === 'Owner' ? 'owner' : 'staff',
    accountRole,
    phone: staff.phone,
    at: new Date().toISOString(),
  };
}

function makeOwnerActor(): AuditActor {
  return {
    name: 'Owner',
    role: 'owner',
    at: new Date().toISOString(),
  };
}

function buildNextInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const count = rbacState.workspace.sales.length + 1;
  return `INV-${year}-${String(count).padStart(4, '0')}`;
}

function applyOrderStatusStockTransition(
  existing: CustomerOrder,
  nextStatus: OrderStatus,
  nowIso: string
): {
  nextStockDeducted: boolean | undefined;
  productStockUpdates: Array<{ productId: string; newStock: number }>;
} {
  const productStockUpdates: Array<{ productId: string; newStock: number }> = [];
  let nextStockDeducted = existing.stockDeducted;

  const qtyByProd = new Map<string, number>();
  for (const it of existing.items ?? []) {
    if (!it?.productId) continue;
    const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
    qtyByProd.set(it.productId, (qtyByProd.get(it.productId) ?? 0) + qty);
  }

  if (nextStatus === 'Cancelled' && existing.status !== 'Cancelled') {
    if (existing.stockDeducted === true) {
      for (const [prodId, qty] of qtyByProd.entries()) {
        const pIdx = rbacState.workspace.products.findIndex((p) => p.id === prodId);
        if (pIdx >= 0) {
          const prod = rbacState.workspace.products[pIdx];
          const nextStock = Math.max(0, prod.stock + qty);
          rbacState.workspace.products[pIdx] = {
            ...prod,
            stock: nextStock,
            updatedAt: nowIso,
          };
          productStockUpdates.push({ productId: prodId, newStock: nextStock });
        }
      }
      nextStockDeducted = false;
    }
  } else if (existing.status === 'Cancelled' && nextStatus !== 'Cancelled') {
    if (existing.stockDeducted !== true) {
      for (const [prodId, qty] of qtyByProd.entries()) {
        const pIdx = rbacState.workspace.products.findIndex((p) => p.id === prodId);
        if (pIdx >= 0) {
          const prod = rbacState.workspace.products[pIdx];
          const nextStock = Math.max(0, prod.stock - qty);
          rbacState.workspace.products[pIdx] = {
            ...prod,
            stock: nextStock,
            updatedAt: nowIso,
          };
          productStockUpdates.push({ productId: prodId, newStock: nextStock });
        }
      }
      nextStockDeducted = true;
    }
  }

  if (productStockUpdates.length > 0) {
    rbacState.workspace.moduleUpdatedAt = {
      ...(rbacState.workspace.moduleUpdatedAt ?? {}),
      products: Date.now(),
    };
  }
  return { nextStockDeducted, productStockUpdates };
}

export function staffUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
  staff: StaffAccountRecord,
  meta?: { phoneConfirmed?: boolean; phoneConfirmedAt?: string; courierName?: string }
):
  | { ok: true; order: StaffOrderView; products?: StaffProductView[] }
  | { ok: false; status: number; error: string } {
  const allowed: OrderStatus[] = ['Pending', 'Processing', 'Out for Delivery', 'Cancelled'];
  if (!allowed.includes(status)) {
    return {
      ok: false,
      status: 400,
      error: 'Use the delivery endpoint to complete Delivered status.',
    };
  }
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const existing = rbacState.workspace.customerOrders[idx];
  if (existing.status === 'Delivered') {
    return { ok: false, status: 400, error: 'Delivered order status cannot be changed.' };
  }
  if (
    meta?.courierName !== undefined &&
    existing.courierName &&
    existing.courierName.trim() !== meta.courierName.trim().slice(0, 120)
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Only Admin can change the courier service after selection.',
    };
  }

  const nowIso = new Date().toISOString();
  const { nextStockDeducted, productStockUpdates } = applyOrderStatusStockTransition(
    existing,
    status,
    nowIso
  );
  const updated: CustomerOrder = {
    ...existing,
    status,
    ...(nextStockDeducted !== undefined ? { stockDeducted: nextStockDeducted } : {}),
    ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
    ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
    ...(meta?.courierName !== undefined && !existing.courierName
      ? { courierName: meta.courierName.trim().slice(0, 120) || undefined }
      : {}),
    processedAt:
      status === 'Processing' && !existing.processedAt ? nowIso : existing.processedAt,
    updatedBy: makeStaffActor(staff),
  };

  rbacState.workspace.customerOrders[idx] = updated;
  rbacState.pendingOps.push({
    opId: `op_${crypto.randomBytes(8).toString('hex')}`,
    type: 'order_updated',
    at: nowIso,
    order: updated,
    ...(productStockUpdates.length > 0 ? { productStockUpdates } : {}),
  });
  persistStore();

  return {
    ok: true,
    order: sanitizeOrderForStaff(updated),
    ...(productStockUpdates.length > 0
      ? { products: rbacState.workspace.products.map(sanitizeProductForStaff) }
      : {}),
  };
}

export function staffUpdateOrderDetails(
  orderId: string,
  updates: {
    paymentMethod?: PaymentType;
    transactionId?: string;
    senderPhone?: string;
    deliveryCharge?: number;
    discount?: number;
    notes?: string;
  },
  staff: StaffAccountRecord
): { ok: true; order: StaffOrderView } | { ok: false; status: number; error: string } {
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const existing = rbacState.workspace.customerOrders[idx];
  const nowIso = new Date().toISOString();
  const baseSubtotal =
    existing.subtotal ?? existing.items.reduce((sum, it) => sum + it.lineTotal, 0);
  const nextDelivery =
    typeof updates.deliveryCharge === 'number' && Number.isFinite(updates.deliveryCharge)
      ? Math.max(0, Math.round(updates.deliveryCharge))
      : existing.deliveryCharge ?? 0;
  const nextDiscount =
    typeof updates.discount === 'number' && Number.isFinite(updates.discount)
      ? Math.min(baseSubtotal, Math.max(0, Math.round(updates.discount)))
      : existing.discount ?? 0;
  const nextTotal = Math.max(0, baseSubtotal - nextDiscount + nextDelivery);
  const updated: CustomerOrder = {
    ...existing,
    ...(updates.paymentMethod !== undefined ? { paymentMethod: updates.paymentMethod } : {}),
    ...(updates.transactionId !== undefined
      ? { transactionId: updates.transactionId.trim().slice(0, 120) || undefined }
      : {}),
    ...(updates.senderPhone !== undefined
      ? { senderPhone: updates.senderPhone.trim().slice(0, 40) || undefined }
      : {}),
    deliveryCharge: nextDelivery,
    discount: nextDiscount > 0 ? nextDiscount : undefined,
    total: nextTotal,
    ...(updates.notes !== undefined
      ? { notes: updates.notes.trim().slice(0, 1000) || undefined }
      : {}),
    updatedBy: makeStaffActor(staff),
  };

  rbacState.workspace.customerOrders[idx] = updated;
  rbacState.pendingOps.push({
    opId: `op_${crypto.randomBytes(8).toString('hex')}`,
    type: 'order_updated',
    at: nowIso,
    order: updated,
  });
  persistStore();

  return { ok: true, order: sanitizeOrderForStaff(updated) };
}

export function ownerUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
  meta?: { phoneConfirmed?: boolean; phoneConfirmedAt?: string; courierName?: string }
):
  | { ok: true; order: CustomerOrder; products?: Product[] }
  | { ok: false; status: number; error: string } {
  const allowed: OrderStatus[] = ['Pending', 'Processing', 'Out for Delivery', 'Cancelled'];
  if (!allowed.includes(status)) {
    return {
      ok: false,
      status: 400,
      error: 'Use the delivery endpoint to complete Delivered status.',
    };
  }
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const existing = rbacState.workspace.customerOrders[idx];
  if (existing.status === 'Delivered') {
    return { ok: false, status: 400, error: 'Delivered order status cannot be changed.' };
  }

  const nowIso = new Date().toISOString();
  const { nextStockDeducted, productStockUpdates } = applyOrderStatusStockTransition(
    existing,
    status,
    nowIso
  );
  const updated: CustomerOrder = {
    ...existing,
    status,
    ...(nextStockDeducted !== undefined ? { stockDeducted: nextStockDeducted } : {}),
    ...(meta?.phoneConfirmed !== undefined ? { phoneConfirmed: meta.phoneConfirmed } : {}),
    ...(meta?.phoneConfirmedAt ? { phoneConfirmedAt: meta.phoneConfirmedAt } : {}),
    ...(meta?.courierName !== undefined
      ? { courierName: meta.courierName.trim().slice(0, 120) || undefined }
      : {}),
    processedAt:
      status === 'Processing' && !existing.processedAt ? nowIso : existing.processedAt,
    updatedBy: makeOwnerActor(),
  };

  rbacState.workspace.customerOrders[idx] = updated;
  persistStore();
  return {
    ok: true,
    order: updated,
    ...(productStockUpdates.length > 0 ? { products: rbacState.workspace.products } : {}),
  };
}

export function ownerUpdateOrderDetails(
  orderId: string,
  updates: {
    paymentMethod?: PaymentType;
    transactionId?: string;
    senderPhone?: string;
    deliveryCharge?: number;
    discount?: number;
    notes?: string;
  }
): { ok: true; order: CustomerOrder } | { ok: false; status: number; error: string } {
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const existing = rbacState.workspace.customerOrders[idx];
  const baseSubtotal =
    existing.subtotal ?? existing.items.reduce((sum, it) => sum + it.lineTotal, 0);
  const nextDelivery =
    typeof updates.deliveryCharge === 'number' && Number.isFinite(updates.deliveryCharge)
      ? Math.max(0, Math.round(updates.deliveryCharge))
      : existing.deliveryCharge ?? 0;
  const nextDiscount =
    typeof updates.discount === 'number' && Number.isFinite(updates.discount)
      ? Math.min(baseSubtotal, Math.max(0, Math.round(updates.discount)))
      : existing.discount ?? 0;
  const nextTotal = Math.max(0, baseSubtotal - nextDiscount + nextDelivery);
  const updated: CustomerOrder = {
    ...existing,
    ...(updates.paymentMethod !== undefined ? { paymentMethod: updates.paymentMethod } : {}),
    ...(updates.transactionId !== undefined
      ? { transactionId: updates.transactionId.trim().slice(0, 120) || undefined }
      : {}),
    ...(updates.senderPhone !== undefined
      ? { senderPhone: updates.senderPhone.trim().slice(0, 40) || undefined }
      : {}),
    deliveryCharge: nextDelivery,
    discount: nextDiscount > 0 ? nextDiscount : undefined,
    total: nextTotal,
    ...(updates.notes !== undefined
      ? { notes: updates.notes.trim().slice(0, 1000) || undefined }
      : {}),
    updatedBy: makeOwnerActor(),
  };

  rbacState.workspace.customerOrders[idx] = updated;
  persistStore();
  return { ok: true, order: updated };
}

function applyPaymentVerificationToOrder(
  existing: CustomerOrder,
  paymentStatus: 'Verified' | 'Rejected',
  actor: AuditActor
): CustomerOrder {
  const nowIso = new Date().toISOString();
  if (paymentStatus === 'Verified') {
    return {
      ...existing,
      paymentStatus: 'Verified',
      isPaid: true,
      paymentVerifiedAt: nowIso,
      paymentRejectedAt: undefined,
      paymentVerifiedBy: actor.name,
      updatedBy: actor,
    };
  }
  return {
    ...existing,
    paymentStatus: 'Rejected',
    isPaid: false,
    paymentRejectedAt: nowIso,
    paymentVerifiedAt: undefined,
    paymentVerifiedBy: actor.name,
    updatedBy: actor,
  };
}

export function staffUpdateOrderPaymentStatus(
  orderId: string,
  paymentStatus: 'Verified' | 'Rejected',
  staff: StaffAccountRecord
): { ok: true; order: StaffOrderView } | { ok: false; status: number; error: string } {
  const role = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
  if (role !== 'Owner' && role !== 'Manager') {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Only Owner and Manager roles can verify or reject payments.',
    };
  }
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const actor = makeStaffActor(staff);
  const updated = applyPaymentVerificationToOrder(
    rbacState.workspace.customerOrders[idx],
    paymentStatus,
    actor
  );
  rbacState.workspace.customerOrders[idx] = updated;
  rbacState.pendingOps.push({
    opId: `op_${crypto.randomBytes(8).toString('hex')}`,
    type: 'order_updated',
    at: new Date().toISOString(),
    order: updated,
  });
  persistStore();
  return { ok: true, order: sanitizeOrderForStaff(updated) };
}

export function ownerUpdateOrderPaymentStatus(
  orderId: string,
  paymentStatus: 'Verified' | 'Rejected'
): { ok: true; order: CustomerOrder } | { ok: false; status: number; error: string } {
  const idx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const updated = applyPaymentVerificationToOrder(
    rbacState.workspace.customerOrders[idx],
    paymentStatus,
    makeOwnerActor()
  );
  rbacState.workspace.customerOrders[idx] = updated;
  persistStore();
  return { ok: true, order: updated };
}

export function staffCreatePosSale(
  input: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    items: Array<{
      productId: string;
      quantity: number;
      unitPrice?: number;
    }>;
    discount: number;
    deliveryCharge?: number;
    paidAmount: number;
    paymentType: PaymentType;
    transactionId?: string;
    senderPhone?: string;
    notes?: string;
  },
  staff: StaffAccountRecord
): { ok: true; sale: StaffSaleView; products: StaffProductView[]; customers: StaffCustomerView[] } | { ok: false; status: number; error: string } {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, status: 400, error: 'Add at least one item to complete the sale.' };
  }
  const customerName = (input.customerName || '').trim().slice(0, 160) || 'Walk-in Customer';
  const customerPhone = (input.customerPhone || '').trim().slice(0, 40) || 'N/A';

  const qtyByProduct = new Map<string, number>();
  for (const line of input.items) {
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 0));
    qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) || 0) + qty);
  }

  for (const [prodId, neededQty] of qtyByProduct.entries()) {
    const prod = rbacState.workspace.products.find((p) => p.id === prodId);
    if (!prod) {
      return { ok: false, status: 404, error: 'Selected product not found in inventory.' };
    }
    if (prod.stock < neededQty) {
      return {
        ok: false,
        status: 400,
        error: `Insufficient stock for ${prod.name}. Available: ${prod.stock}, requested: ${neededQty}.`,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const saleId = `sale_${crypto.randomBytes(8).toString('hex')}`;
  const invoiceNumber = buildNextInvoiceNumber();

  // Resolve customer
  let customer = input.customerId
    ? rbacState.workspace.customers.find((c) => c.id === input.customerId)
    : undefined;
  if (!customer && customerPhone !== 'N/A') {
    customer = rbacState.workspace.customers.find((c) => c.phone.trim() === customerPhone);
  }

  const saleItems: SaleItem[] = [];
  for (const line of input.items) {
    const prod = rbacState.workspace.products.find((p) => p.id === line.productId)!;
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 0));
    const sellingPrice =
      typeof line.unitPrice === 'number' && line.unitPrice >= 0
        ? Math.round(line.unitPrice)
        : Math.max(0, Math.round((prod.sellingPrice || 0) - (prod.discount || 0)));

    saleItems.push({
      productId: prod.id,
      productName: prod.name,
      brand: prod.brand,
      warrantyPeriod: prod.warrantyPeriod,
      quantity: qty,
      buyingPrice: Math.max(0, Number(prod.buyingPrice) || 0),
      sellingPrice,
      lineTotal: sellingPrice * qty,
    });
  }

  const subtotal = saleItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(Number(input.discount) || 0)));
  const deliveryCharge = Math.max(0, Math.round(Number(input.deliveryCharge) || 0));
  const total = Math.max(0, subtotal - discount + deliveryCharge);
  const paidAmount =
    input.paymentType === 'Due'
      ? Math.max(0, Math.min(total, Math.round(Number(input.paidAmount) || 0)))
      : total;
  const dueAmount = Math.max(0, total - paidAmount);
  const grossProfit = saleItems.reduce(
    (sum, i) => sum + (i.sellingPrice - i.buyingPrice) * i.quantity,
    0
  );
  const profit = grossProfit - discount;

  let upsertedCustomer: Customer | undefined;
  if (customer) {
    upsertedCustomer = {
      ...customer,
      totalPurchases: customer.totalPurchases + total,
      totalDue: customer.totalDue + dueAmount,
      updatedAt: nowIso,
    };
    const cIdx = rbacState.workspace.customers.findIndex((c) => c.id === customer!.id);
    if (cIdx >= 0) rbacState.workspace.customers[cIdx] = upsertedCustomer;
  } else if (customerName !== 'Walk-in Customer') {
    upsertedCustomer = {
      id: `cust_${crypto.randomBytes(8).toString('hex')}`,
      name: customerName,
      phone: customerPhone,
      totalPurchases: total,
      totalDue: dueAmount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    rbacState.workspace.customers.unshift(upsertedCustomer);
  }

  const productStockUpdates: Array<{ productId: string; newStock: number }> = [];
  for (const [prodId, qty] of qtyByProduct.entries()) {
    const pIdx = rbacState.workspace.products.findIndex((p) => p.id === prodId);
    if (pIdx >= 0) {
      const prod = rbacState.workspace.products[pIdx];
      const nextStock = Math.max(0, prod.stock - qty);
      rbacState.workspace.products[pIdx] = {
        ...prod,
        stock: nextStock,
        updatedAt: nowIso,
      };
      productStockUpdates.push({ productId: prodId, newStock: nextStock });
    }
  }

  const actor = makeStaffActor(staff);
  const newSale: Sale = {
    id: saleId,
    invoiceNumber,
    date: nowIso,
    ...(upsertedCustomer ? { customerId: upsertedCustomer.id } : {}),
    customerName,
    customerPhone,
    items: saleItems,
    subtotal,
    discount,
    ...(deliveryCharge > 0 ? { deliveryCharge } : {}),
    total,
    paidAmount,
    dueAmount,
    profit,
    paymentType: input.paymentType,
    ...(input.transactionId ? { transactionId: input.transactionId.trim().slice(0, 120) } : {}),
    ...(input.senderPhone ? { senderPhone: input.senderPhone.trim().slice(0, 40) } : {}),
    ...(input.notes ? { notes: input.notes.trim().slice(0, 1000) } : {}),
    createdBy: actor,
    updatedBy: actor,
  };

  rbacState.workspace.sales.unshift(newSale);
  rbacState.pendingOps.push({
    opId: `op_${crypto.randomBytes(8).toString('hex')}`,
    type: 'sale_created',
    at: nowIso,
    sale: newSale,
    productStockUpdates,
    upsertedCustomer,
  });
  persistStore();

  return {
    ok: true,
    sale: sanitizeSaleForStaff(newSale),
    products: rbacState.workspace.products.map(sanitizeProductForStaff),
    customers: rbacState.workspace.customers.map(sanitizeCustomerForStaff),
  };
}

export interface ServerDeliverOrderOptions {
  paymentType?: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  deliveryCharge?: number;
  discount?: number;
  paidNow?: number;
  notes?: string;
  saleId?: string;
  invoiceNumber?: string;
}

function internalDeliverOrder(
  orderId: string,
  actor: AuditActor,
  recordPendingOp: boolean,
  options?: ServerDeliverOrderOptions
):
  | {
      ok: true;
      order: CustomerOrder;
      sale: Sale;
      products: Product[];
      customers: Customer[];
    }
  | { ok: false; status: number; error: string } {
  const oIdx = rbacState.workspace.customerOrders.findIndex((o) => o.id === orderId);
  if (oIdx < 0) {
    return { ok: false, status: 404, error: 'Order not found in workspace.' };
  }
  const order = rbacState.workspace.customerOrders[oIdx];
  const deterministicSaleId = `sale_ord_${order.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const orderNumNeedle = order.orderNumber?.trim();
  const existingLinkedSale = rbacState.workspace.sales.find(
    (s) =>
      (order.saleId && s.id === order.saleId) ||
      s.id === deterministicSaleId ||
      (order.invoiceNumber && s.invoiceNumber === order.invoiceNumber) ||
      (orderNumNeedle && orderNumNeedle.length >= 4 && Boolean(s.notes?.includes(orderNumNeedle)))
  );
  if (existingLinkedSale) {
    if (
      order.status !== 'Delivered' ||
      order.saleId !== existingLinkedSale.id ||
      order.invoiceNumber !== existingLinkedSale.invoiceNumber
    ) {
      rbacState.workspace.customerOrders[oIdx] = {
        ...order,
        status: 'Delivered',
        saleId: existingLinkedSale.id,
        invoiceNumber: existingLinkedSale.invoiceNumber,
        updatedBy: actor,
      };
      persistStore();
    }
    return {
      ok: true,
      order: rbacState.workspace.customerOrders[oIdx],
      sale: existingLinkedSale,
      products: rbacState.workspace.products,
      customers: rbacState.workspace.customers,
    };
  }
  if (order.status === 'Cancelled') {
    return { ok: false, status: 400, error: 'Cancelled order cannot be marked Delivered.' };
  }

  const alreadyDeductedOnOrder = order.stockDeducted === true;
  if (!alreadyDeductedOnOrder) {
    for (const item of order.items) {
      const prod = rbacState.workspace.products.find((p) => p.id === item.productId);
      if (!prod || prod.stock < item.quantity) {
        return {
          ok: false,
          status: 400,
          error: `Insufficient stock for ${item.productName}. Available: ${prod?.stock ?? 0}, required: ${item.quantity}.`,
        };
      }
    }
  }

  const nowIso = new Date().toISOString();
  const candidateSaleId =
    options?.saleId && /^[a-zA-Z0-9_-]{3,128}$/.test(options.saleId)
      ? options.saleId
      : deterministicSaleId;
  const saleId = candidateSaleId;
  const requestedInv = options?.invoiceNumber?.trim().slice(0, 64);
  const invAlreadyUsed = requestedInv
    ? rbacState.workspace.sales.some((s) => s.invoiceNumber === requestedInv)
    : false;
  const invoiceNumber =
    requestedInv && !invAlreadyUsed
      ? requestedInv
      : order.invoiceNumber?.trim() || buildNextInvoiceNumber();

  const saleItems: SaleItem[] = [];
  for (const item of order.items) {
    const prod = rbacState.workspace.products.find((p) => p.id === item.productId)!;
    const unitBuy = Math.max(0, Number(prod.buyingPrice ?? item.buyingPrice) || 0);
    saleItems.push({
      productId: item.productId,
      productName: item.productName,
      brand: item.brand,
      warrantyPeriod: prod.warrantyPeriod,
      quantity: item.quantity,
      buyingPrice: unitBuy,
      sellingPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    });
  }

  const subtotal = order.subtotal ?? saleItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const rawDiscount =
    typeof options?.discount === 'number' && Number.isFinite(options.discount)
      ? options.discount
      : order.discount ?? 0;
  const discount = Math.min(subtotal, Math.max(0, Math.round(rawDiscount)));
  const rawDelivery =
    typeof options?.deliveryCharge === 'number' && Number.isFinite(options.deliveryCharge)
      ? options.deliveryCharge
      : order.deliveryCharge ?? 0;
  const deliveryCharge = Math.max(0, Math.round(rawDelivery));
  const total = Math.max(0, subtotal - discount + deliveryCharge);
  const paymentType = options?.paymentType ?? order.paymentMethod ?? 'Cash';
  let paidAmount = total;
  let dueAmount = 0;
  if (paymentType === 'Due') {
    const paidNow =
      typeof options?.paidNow === 'number' && Number.isFinite(options.paidNow)
        ? Math.max(0, Math.round(options.paidNow))
        : 0;
    paidAmount = Math.min(total, paidNow);
    dueAmount = total - paidAmount;
  }
  const grossProfit = saleItems.reduce(
    (sum, i) => sum + (i.sellingPrice - i.buyingPrice) * i.quantity,
    0
  );
  const profit = grossProfit - discount;

  const existingCustIdx = rbacState.workspace.customers.findIndex(
    (c) => c.phone.trim() === order.customerPhone.trim()
  );
  let upsertedCustomer: Customer;
  if (existingCustIdx >= 0) {
    const prevCust = rbacState.workspace.customers[existingCustIdx];
    upsertedCustomer = {
      ...prevCust,
      name: order.customerName || prevCust.name,
      address: order.address || prevCust.address,
      totalPurchases: prevCust.totalPurchases + total,
      totalDue: prevCust.totalDue + dueAmount,
      updatedAt: nowIso,
    };
    rbacState.workspace.customers[existingCustIdx] = upsertedCustomer;
  } else {
    upsertedCustomer = {
      id: `cust_${crypto.randomBytes(8).toString('hex')}`,
      name: order.customerName,
      phone: order.customerPhone,
      ...(order.address ? { address: order.address } : {}),
      totalPurchases: total,
      totalDue: dueAmount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    rbacState.workspace.customers.unshift(upsertedCustomer);
  }

  const productStockUpdates: Array<{ productId: string; newStock: number }> = [];
  if (!alreadyDeductedOnOrder) {
    for (const item of order.items) {
      const pIdx = rbacState.workspace.products.findIndex((p) => p.id === item.productId);
      if (pIdx >= 0) {
        const prod = rbacState.workspace.products[pIdx];
        const nextStock = Math.max(0, prod.stock - item.quantity);
        rbacState.workspace.products[pIdx] = {
          ...prod,
          stock: nextStock,
          updatedAt: nowIso,
        };
        productStockUpdates.push({ productId: item.productId, newStock: nextStock });
      }
    }
  }

  const resolvedTransactionId =
    (options?.transactionId !== undefined ? options.transactionId : order.transactionId)
      ?.trim()
      .slice(0, 120) || undefined;
  const resolvedSenderPhone =
    (options?.senderPhone !== undefined ? options.senderPhone : order.senderPhone)
      ?.trim()
      .slice(0, 40) || undefined;
  const resolvedNotes =
    options?.notes?.trim().slice(0, 1000) ||
    order.notes ||
    `Online Order ${order.orderNumber}`;

  const newSale: Sale = {
    id: saleId,
    invoiceNumber,
    date: nowIso,
    customerId: upsertedCustomer.id,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: saleItems,
    subtotal,
    discount,
    ...(deliveryCharge > 0 ? { deliveryCharge } : {}),
    total,
    paidAmount,
    dueAmount,
    profit,
    paymentType,
    ...(resolvedTransactionId ? { transactionId: resolvedTransactionId } : {}),
    ...(resolvedSenderPhone ? { senderPhone: resolvedSenderPhone } : {}),
    notes: resolvedNotes,
    createdBy: actor,
    updatedBy: actor,
  };

  const updatedOrder: CustomerOrder = {
    ...order,
    status: 'Delivered',
    stockDeducted: true,
    processedAt: order.processedAt || nowIso,
    deliveredAt: nowIso,
    paymentMethod: paymentType,
    ...(resolvedTransactionId ? { transactionId: resolvedTransactionId } : {}),
    ...(resolvedSenderPhone ? { senderPhone: resolvedSenderPhone } : {}),
    deliveryCharge,
    ...(discount > 0 ? { discount } : {}),
    total,
    saleId,
    invoiceNumber,
    updatedBy: actor,
  };

  rbacState.workspace.sales.unshift(newSale);
  rbacState.workspace.customerOrders[oIdx] = updatedOrder;
  if (recordPendingOp) {
    rbacState.pendingOps.push({
      opId: `op_${crypto.randomBytes(8).toString('hex')}`,
      type: 'order_delivered',
      at: nowIso,
      order: updatedOrder,
      sale: newSale,
      productStockUpdates,
      upsertedCustomer,
    });
  }
  persistStore();

  return {
    ok: true,
    order: updatedOrder,
    sale: newSale,
    products: rbacState.workspace.products,
    customers: rbacState.workspace.customers,
  };
}

export function staffDeliverCustomerOrder(
  orderId: string,
  staff: StaffAccountRecord,
  options?: ServerDeliverOrderOptions
):
  | {
      ok: true;
      order: StaffOrderView;
      sale: StaffSaleView;
      products: StaffProductView[];
      customers: StaffCustomerView[];
    }
  | { ok: false; status: number; error: string } {
  const res = internalDeliverOrder(orderId, makeStaffActor(staff), true, options);
  if (!res.ok) return res;
  return {
    ok: true,
    order: sanitizeOrderForStaff(res.order),
    sale: sanitizeSaleForStaff(res.sale),
    products: res.products.map(sanitizeProductForStaff),
    customers: res.customers.map(sanitizeCustomerForStaff),
  };
}

export function ownerDeliverCustomerOrder(
  orderId: string,
  options?: ServerDeliverOrderOptions
) {
  return internalDeliverOrder(orderId, makeOwnerActor(), false, options);
}

export interface PublicOrderTrackingView {
  orderNumber: string;
  status: OrderStatus;
  courierName?: string;
  date: string;
  processedAt?: string;
  deliveredAt?: string;
  total: number;
  items: { productName: string; quantity: number }[];
}

export function getPublicOrderTrackingByNumber(orderNumber: string): PublicOrderTrackingView | null {
  const clean = orderNumber.trim().toUpperCase();
  if (!clean || clean.length < 3 || clean.length > 64) return null;
  const matched = rbacState.workspace.customerOrders.find(
    (o) =>
      o.orderNumber.trim().toUpperCase() === clean ||
      o.id.trim().toUpperCase() === clean
  );
  if (!matched) return null;
  return {
    orderNumber: matched.orderNumber,
    status: matched.status,
    ...(matched.courierName ? { courierName: matched.courierName } : {}),
    date: matched.date,
    ...(matched.processedAt ? { processedAt: matched.processedAt } : {}),
    ...(matched.deliveredAt ? { deliveredAt: matched.deliveredAt } : {}),
    total: matched.total,
    items: (matched.items ?? []).map((it) => ({
      productName: it.productName,
      quantity: it.quantity,
    })),
  };
}

// ---------- Social & WhatsApp Unified Inbox ----------

const VALID_SOCIAL_CHANNELS: ReadonlySet<SocialChannelId> = new Set<SocialChannelId>([
  'whatsapp',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'telegram',
  'website',
]);

const VALID_CONVERSATION_STATUSES: ReadonlySet<SocialConversationStatus> =
  new Set<SocialConversationStatus>(['open', 'resolved', 'archived']);

const MAX_SOCIAL_CONVERSATIONS = 500;
const MAX_MESSAGES_PER_CONVERSATION = 120;

function sanitizeSocialUrlInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 400);
  if (!trimmed) return '';
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ? trimmed : '';
}

function sanitizeSocialTextInput(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function defaultSocialAiConfig(): SocialAiAutoReplyConfig {
  return {
    enabled: false,
    channels: {
      whatsapp: true,
      facebook: true,
      instagram: true,
      website: true,
      telegram: true,
      youtube: false,
      tiktok: false,
    },
    replyLanguage: 'auto',
    tone: 'friendly',
    shopKnowledge: '',
    updatedAt: null,
  };
}

export function getSocialAiConfig(): SocialAiAutoReplyConfig {
  const saved = rbacState.socialAiConfig;
  if (!saved) return defaultSocialAiConfig();
  return {
    enabled: Boolean(saved.enabled),
    channels: {
      ...defaultSocialAiConfig().channels,
      ...(saved.channels ?? {}),
    },
    replyLanguage: saved.replyLanguage ?? 'auto',
    tone: saved.tone ?? 'friendly',
    shopKnowledge: typeof saved.shopKnowledge === 'string' ? saved.shopKnowledge : '',
    updatedAt: saved.updatedAt ?? null,
  };
}

export function saveSocialAiConfig(patch: {
  enabled?: boolean;
  channels?: Partial<Record<SocialChannelId, boolean>>;
  replyLanguage?: SocialAiLanguage;
  tone?: SocialAiTone;
  shopKnowledge?: string;
}): SocialAiAutoReplyConfig {
  const prev = getSocialAiConfig();
  const nextChannels: Partial<Record<SocialChannelId, boolean>> = { ...prev.channels };
  if (patch.channels && typeof patch.channels === 'object') {
    for (const ch of VALID_SOCIAL_CHANNELS) {
      if (typeof patch.channels[ch] === 'boolean') {
        nextChannels[ch] = patch.channels[ch];
      }
    }
  }
  const nextLang: SocialAiLanguage =
    patch.replyLanguage === 'bangla' ||
    patch.replyLanguage === 'english' ||
    patch.replyLanguage === 'auto'
      ? patch.replyLanguage
      : prev.replyLanguage;
  const nextTone: SocialAiTone =
    patch.tone === 'friendly' ||
    patch.tone === 'professional' ||
    patch.tone === 'concise'
      ? patch.tone
      : prev.tone;

  const updated: SocialAiAutoReplyConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : prev.enabled,
    channels: nextChannels,
    replyLanguage: nextLang,
    tone: nextTone,
    shopKnowledge:
      typeof patch.shopKnowledge === 'string'
        ? patch.shopKnowledge.trim().slice(0, 3000)
        : prev.shopKnowledge,
    updatedAt: new Date().toISOString(),
  };
  rbacState.socialAiConfig = updated;
  persistStore();
  return updated;
}

export function buildServerAiCatalogContext(): string {
  const meta = rbacState.workspace.shopMeta;
  const products = (rbacState.workspace.products ?? [])
    .filter((p) => p.isActive !== false)
    .slice(0, 60);
  const productLines = products.map((p) => {
    const price = Math.max(0, Math.round(Number(p.sellingPrice || 0) - Number(p.discount || 0)));
    const specs = [p.processor, p.ram, p.ssd].filter(Boolean).join(', ');
    return `- ${p.name} (${p.brand}${p.condition ? `, ${p.condition}` : ''}) | Price: ৳${price.toLocaleString('en-US')} | Stock: ${p.stock > 0 ? `${p.stock} available` : 'Out of stock'}${specs ? ` | Specs: ${specs}` : ''}${p.warrantyPeriod ? ` | Warranty: ${p.warrantyPeriod}` : ''}`;
  });
  return [
    `Shop Name: ${meta.shopName}`,
    meta.address ? `Address: ${meta.address}` : '',
    meta.phone ? `Phone / WhatsApp: ${meta.phone}` : '',
    meta.warrantyNote ? `Warranty Policy: ${meta.warrantyNote}` : '',
    productLines.length > 0
      ? `\nAvailable Store Catalog (use ONLY these real prices and stock):\n${productLines.join('\n')}`
      : '\nCatalog: No product list synced yet.',
  ]
    .filter(Boolean)
    .join('\n');
}

function ensureSocialArrays(): void {
  if (!Array.isArray(rbacState.socialInbox)) {
    rbacState.socialInbox = [];
  }
  if (!rbacState.socialChannelsConfig) {
    rbacState.socialChannelsConfig = {
      links: {},
      updatedAt: null,
    };
  }
}

export function normalizeSocialChannelId(raw: unknown): SocialChannelId | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase() as SocialChannelId;
  return VALID_SOCIAL_CHANNELS.has(val) ? val : null;
}

export function getSocialChannelRuntimeSecrets() {
  ensureSocialArrays();
  const cfg = rbacState.socialChannelsConfig!;
  const envWaToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const envWaPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const envMetaToken = (process.env.META_PAGE_ACCESS_TOKEN || '').trim();
  const envMetaPageId = (process.env.META_PAGE_ID || '').trim();
  const envMetaIgId = (process.env.META_IG_ACCOUNT_ID || '').trim();
  const envVerifyToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
  const envAppSecret = (process.env.META_APP_SECRET || '').trim();

  const runtimeWaToken = (cfg.whatsappAccessToken || '').trim();
  const runtimeWaPhoneId = (cfg.whatsappPhoneNumberId || '').trim();
  const runtimeMetaToken = (cfg.metaPageAccessToken || '').trim();
  const runtimeMetaPageId = (cfg.metaPageId || '').trim();
  const runtimeMetaIgId = (cfg.metaIgAccountId || '').trim();
  const runtimeVerifyToken = (cfg.metaWebhookVerifyToken || '').trim();
  const runtimeAppSecret = (cfg.metaAppSecret || '').trim();

  const waSource: 'env' | 'runtime' | 'none' =
    envWaToken && envWaPhoneId
      ? 'env'
      : runtimeWaToken && runtimeWaPhoneId
        ? 'runtime'
        : 'none';

  const metaSource: 'env' | 'runtime' | 'none' =
    envMetaToken
      ? 'env'
      : runtimeMetaToken
        ? 'runtime'
        : 'none';

  return {
    links: { ...(cfg.links ?? {}) },
    whatsappAccessToken: waSource === 'env' ? envWaToken : runtimeWaToken,
    whatsappPhoneNumberId: waSource === 'env' ? envWaPhoneId : runtimeWaPhoneId,
    whatsappAlertsEnabled: cfg.whatsappAlertsEnabled !== false,
    whatsappSource: waSource,
    metaPageAccessToken: metaSource === 'env' ? envMetaToken : runtimeMetaToken,
    metaPageId: envMetaPageId || runtimeMetaPageId,
    metaIgAccountId: envMetaIgId || runtimeMetaIgId,
    metaWebhookVerifyToken: envVerifyToken || runtimeVerifyToken,
    metaAppSecret: envAppSecret || runtimeAppSecret,
    metaSource,
    updatedAt: cfg.updatedAt ?? null,
  };
}

export function getSocialChannelPublicStatus(
  telegramConfigured: boolean,
  telegramEnabled: boolean,
  aiAvailable: boolean
): SocialChannelPublicStatus {
  const secrets = getSocialChannelRuntimeSecrets();
  return {
    links: { ...secrets.links },
    whatsappApi: {
      configured: Boolean(secrets.whatsappAccessToken && secrets.whatsappPhoneNumberId),
      phoneNumberIdMasked: maskSecretValue(secrets.whatsappPhoneNumberId),
      hasAccessToken: Boolean(secrets.whatsappAccessToken),
      source: secrets.whatsappSource,
    },
    metaApi: {
      configured: Boolean(secrets.metaPageAccessToken),
      pageIdMasked: maskSecretValue(secrets.metaPageId),
      igAccountIdMasked: maskSecretValue(secrets.metaIgAccountId),
      hasPageAccessToken: Boolean(secrets.metaPageAccessToken),
      hasVerifyToken: Boolean(secrets.metaWebhookVerifyToken),
      hasAppSecret: Boolean(secrets.metaAppSecret),
      source: secrets.metaSource,
    },
    telegramApi: {
      configured: telegramConfigured,
      enabled: telegramEnabled,
    },
    aiConfig: getSocialAiConfig(),
    aiAvailable,
    webhookPath: '/api/webhooks/meta',
    updatedAt: secrets.updatedAt,
  };
}

export function saveSocialChannelConfig(input: {
  links?: Partial<SocialChannelLinks>;
  whatsappPhoneNumberId?: string;
  whatsappAccessToken?: string;
  whatsappAlertsEnabled?: boolean;
  clearWhatsappApi?: boolean;
  metaPageId?: string;
  metaIgAccountId?: string;
  metaPageAccessToken?: string;
  metaWebhookVerifyToken?: string;
  metaAppSecret?: string;
  clearMetaApi?: boolean;
}): void {
  ensureSocialArrays();
  const prev = rbacState.socialChannelsConfig!;
  const nextLinks: SocialChannelLinks = { ...(prev.links ?? {}) };

  if (input.links && typeof input.links === 'object') {
    if ('whatsappNumber' in input.links) {
      nextLinks.whatsappNumber = sanitizeSocialTextInput(input.links.whatsappNumber, 40);
    }
    if ('facebookPageUrl' in input.links) {
      nextLinks.facebookPageUrl = sanitizeSocialUrlInput(input.links.facebookPageUrl);
    }
    if ('messengerUrl' in input.links) {
      nextLinks.messengerUrl = sanitizeSocialUrlInput(input.links.messengerUrl);
    }
    if ('instagramUrl' in input.links) {
      nextLinks.instagramUrl = sanitizeSocialUrlInput(input.links.instagramUrl);
    }
    if ('youtubeUrl' in input.links) {
      nextLinks.youtubeUrl = sanitizeSocialUrlInput(input.links.youtubeUrl);
    }
    if ('tiktokUrl' in input.links) {
      nextLinks.tiktokUrl = sanitizeSocialUrlInput(input.links.tiktokUrl);
    }
    if ('telegramUsername' in input.links) {
      nextLinks.telegramUsername = sanitizeSocialTextInput(input.links.telegramUsername, 80);
    }
  }

  rbacState.socialChannelsConfig = {
    links: nextLinks,
    whatsappPhoneNumberId: input.clearWhatsappApi
      ? ''
      : typeof input.whatsappPhoneNumberId === 'string' && input.whatsappPhoneNumberId.trim()
        ? input.whatsappPhoneNumberId.trim().slice(0, 120)
        : prev.whatsappPhoneNumberId || '',
    whatsappAccessToken: input.clearWhatsappApi
      ? ''
      : typeof input.whatsappAccessToken === 'string' && input.whatsappAccessToken.trim()
        ? input.whatsappAccessToken.trim().slice(0, 600)
        : prev.whatsappAccessToken || '',
    whatsappAlertsEnabled:
      input.clearWhatsappApi
        ? false
        : typeof input.whatsappAlertsEnabled === 'boolean'
          ? input.whatsappAlertsEnabled
          : prev.whatsappAlertsEnabled !== false,
    metaPageId: input.clearMetaApi
      ? ''
      : typeof input.metaPageId === 'string' && input.metaPageId.trim()
        ? input.metaPageId.trim().slice(0, 120)
        : prev.metaPageId || '',
    metaIgAccountId: input.clearMetaApi
      ? ''
      : typeof input.metaIgAccountId === 'string' && input.metaIgAccountId.trim()
        ? input.metaIgAccountId.trim().slice(0, 120)
        : prev.metaIgAccountId || '',
    metaPageAccessToken: input.clearMetaApi
      ? ''
      : typeof input.metaPageAccessToken === 'string' && input.metaPageAccessToken.trim()
        ? input.metaPageAccessToken.trim().slice(0, 600)
        : prev.metaPageAccessToken || '',
    metaWebhookVerifyToken: input.clearMetaApi
      ? ''
      : typeof input.metaWebhookVerifyToken === 'string' && input.metaWebhookVerifyToken.trim()
        ? input.metaWebhookVerifyToken.trim().slice(0, 200)
        : prev.metaWebhookVerifyToken || '',
    metaAppSecret: input.clearMetaApi
      ? ''
      : typeof input.metaAppSecret === 'string' && input.metaAppSecret.trim()
        ? input.metaAppSecret.trim().slice(0, 200)
        : prev.metaAppSecret || '',
    updatedAt: new Date().toISOString(),
  };
  persistStore();
}

export function getSocialInboxSnapshot(): {
  conversations: SocialConversation[];
  totalUnread: number;
} {
  ensureSocialArrays();
  const list = [...(rbacState.socialInbox ?? [])].sort((a, b) =>
    (b.lastMessageAt || '').localeCompare(a.lastMessageAt || '')
  );
  const totalUnread = list.reduce(
    (sum, c) => sum + (c.status !== 'archived' ? Number(c.unreadCount || 0) : 0),
    0
  );
  return { conversations: list, totalUnread };
}

export function getSocialConversationById(id: string): SocialConversation | null {
  ensureSocialArrays();
  const cleanId = id.trim();
  if (!cleanId) return null;
  return rbacState.socialInbox!.find((c) => c.id === cleanId) ?? null;
}

function normalizeHandleMatchKey(channel: SocialChannelId, handle: string, extId?: string): string {
  const cleanExt = (extId || '').trim();
  if (cleanExt) return `${channel}:ext:${cleanExt.toLowerCase()}`;
  const cleanHandle = (handle || '').trim();
  if (channel === 'whatsapp' || channel === 'website') {
    const digits = cleanHandle.replace(/\D/g, '');
    if (digits.length >= 8) return `${channel}:ph:${digits.slice(-10)}`;
  }
  return `${channel}:hd:${cleanHandle.toLowerCase().replace(/^@/, '')}`;
}

export function upsertSocialMessage(input: {
  channel: SocialChannelId;
  customerName: string;
  customerHandle: string;
  externalUserId?: string;
  source: 'webhook' | 'widget' | 'manual';
  direction: SocialMessageDirection;
  text: string;
  senderName: string;
  delivery: SocialMessageDelivery;
  externalId?: string;
  errorNote?: string;
}): SocialConversation {
  ensureSocialArrays();
  const now = new Date().toISOString();
  const cleanText = sanitizeSocialTextInput(input.text, 2000);
  const cleanName = sanitizeSocialTextInput(input.customerName, 120) || 'Customer';
  const cleanHandle = sanitizeSocialTextInput(input.customerHandle, 200);
  const cleanExt = sanitizeSocialTextInput(input.externalUserId, 160);
  const key = normalizeHandleMatchKey(input.channel, cleanHandle, cleanExt);

  const list = rbacState.socialInbox!;
  let conv = list.find(
    (c) => normalizeHandleMatchKey(c.channel, c.customerHandle, c.externalUserId) === key
  );

  // Deduplicate webhook retries by externalId
  if (conv && input.externalId) {
    if (conv.messages.some((m) => m.externalId && m.externalId === input.externalId)) {
      return conv;
    }
  }

  const msg: SocialInboxMessage = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    direction: input.direction,
    text: cleanText,
    senderName: sanitizeSocialTextInput(input.senderName, 120) || cleanName,
    timestamp: now,
    delivery: input.delivery,
    ...(input.externalId ? { externalId: input.externalId.slice(0, 160) } : {}),
    ...(input.errorNote ? { errorNote: input.errorNote.slice(0, 300) } : {}),
  };

  if (!conv) {
    conv = {
      id: `conv_${crypto.randomBytes(8).toString('hex')}`,
      channel: input.channel,
      customerName: cleanName,
      customerHandle: cleanHandle,
      ...(cleanExt ? { externalUserId: cleanExt } : {}),
      source: input.source,
      status: 'open',
      unreadCount: input.direction === 'incoming' ? 1 : 0,
      lastMessageText: cleanText.slice(0, 180),
      lastMessageAt: now,
      messages: [msg],
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(conv);
    if (list.length > MAX_SOCIAL_CONVERSATIONS) {
      rbacState.socialInbox = list
        .sort((a, b) => (b.lastMessageAt || '').localeCompare(a.lastMessageAt || ''))
        .slice(0, MAX_SOCIAL_CONVERSATIONS);
    }
  } else {
    if (cleanName && (conv.customerName === 'Customer' || conv.customerName === 'WhatsApp Visitor')) {
      conv.customerName = cleanName;
    }
    if (cleanExt && !conv.externalUserId) {
      conv.externalUserId = cleanExt;
    }
    if (cleanHandle && !conv.customerHandle) {
      conv.customerHandle = cleanHandle;
    }
    conv.messages.push(msg);
    if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
      conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
    }
    conv.lastMessageText = cleanText.slice(0, 180);
    conv.lastMessageAt = now;
    conv.updatedAt = now;
    if (input.direction === 'incoming') {
      conv.unreadCount = Number(conv.unreadCount || 0) + 1;
      if (conv.status === 'resolved' || conv.status === 'archived') {
        conv.status = 'open';
      }
    } else {
      conv.unreadCount = 0;
    }
  }

  persistStore();
  return conv;
}

export function appendSocialMessageToConversation(
  conversationId: string,
  input: {
    direction: SocialMessageDirection;
    text: string;
    senderName: string;
    delivery: SocialMessageDelivery;
    isAiGenerated?: boolean;
    externalId?: string;
    errorNote?: string;
  }
): SocialConversation | null {
  ensureSocialArrays();
  const conv = rbacState.socialInbox!.find((c) => c.id === conversationId.trim());
  if (!conv) return null;
  const now = new Date().toISOString();
  const cleanText = sanitizeSocialTextInput(input.text, 2000);
  if (!cleanText) return conv;

  const msg: SocialInboxMessage = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    direction: input.direction,
    text: cleanText,
    senderName: sanitizeSocialTextInput(input.senderName, 120) || 'Admin',
    timestamp: now,
    delivery: input.delivery,
    ...(input.isAiGenerated ? { isAiGenerated: true } : {}),
    ...(input.externalId ? { externalId: input.externalId.slice(0, 160) } : {}),
    ...(input.errorNote ? { errorNote: input.errorNote.slice(0, 300) } : {}),
  };

  conv.messages.push(msg);
  if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  conv.lastMessageText = cleanText.slice(0, 180);
  conv.lastMessageAt = now;
  conv.updatedAt = now;
  if (input.direction === 'outgoing') {
    conv.unreadCount = 0;
  } else {
    conv.unreadCount = Number(conv.unreadCount || 0) + 1;
  }
  persistStore();
  return conv;
}

export function updateSocialConversationMeta(
  conversationId: string,
  patch: {
    status?: SocialConversationStatus;
    markRead?: boolean;
    notes?: string;
    customerName?: string;
    customerHandle?: string;
  }
): SocialConversation | null {
  ensureSocialArrays();
  const conv = rbacState.socialInbox!.find((c) => c.id === conversationId.trim());
  if (!conv) return null;
  if (patch.status && VALID_CONVERSATION_STATUSES.has(patch.status)) {
    conv.status = patch.status;
  }
  if (patch.markRead === true) {
    conv.unreadCount = 0;
  } else if (patch.markRead === false) {
    conv.unreadCount = Math.max(1, conv.unreadCount || 0);
  }
  if (typeof patch.notes === 'string') {
    conv.notes = sanitizeSocialTextInput(patch.notes, 1000);
  }
  if (typeof patch.customerName === 'string' && patch.customerName.trim()) {
    conv.customerName = sanitizeSocialTextInput(patch.customerName, 120);
  }
  if (typeof patch.customerHandle === 'string' && patch.customerHandle.trim()) {
    conv.customerHandle = sanitizeSocialTextInput(patch.customerHandle, 200);
  }
  conv.updatedAt = new Date().toISOString();
  persistStore();
  return conv;
}

export function deleteSocialConversation(conversationId: string): boolean {
  ensureSocialArrays();
  const cleanId = conversationId.trim();
  const idx = rbacState.socialInbox!.findIndex((c) => c.id === cleanId);
  if (idx === -1) return false;
  rbacState.socialInbox!.splice(idx, 1);
  persistStore();
  return true;
}

