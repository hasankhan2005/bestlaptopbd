import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  buildProductJsonLd,
  buildProductOgMetadata,
  buildUniqueProductSlug,
  findProductByUrlKey,
  type ProductJsonLdRatingStats,
  type ShareableProductLike,
} from './src/utils/productShare.ts';
import { ensureSequentialProductCodes } from './src/utils/productId.ts';
import {
  appendSocialMessageToConversation,
  buildServerAiCatalogContext,
  deleteSocialConversation,
  getSocialAiConfig,
  getSocialChannelPublicStatus,
  getSocialChannelRuntimeSecrets,
  getSocialConversationById,
  getSocialInboxSnapshot,
  normalizeSocialChannelId,
  saveSocialAiConfig,
  saveSocialChannelConfig,
  updateSocialConversationMeta,
  upsertSocialMessage,
  ackPendingOps,
  authenticateStaffLogin,
  claimInitialOwnerPin,
  createCustomRole,
  createStaffAccount,
  deleteCustomRole,
  deleteStaffAccount,
  getFullOwnerWorkspaceSnapshot,
  getOwnerMirrorSnapshot,
  getPaymentGatewayPublicStatus,
  getPersistedTelegramConfig,
  getPublicOrderTrackingByNumber,
  getPublicStorefrontSnapshot,
  getStaffInvitePreview,
  getStaffWorkspaceSnapshot,
  isOwnerPinTokenFormat,
  isServerOwnerPinConfigured,
  isStaffTokenFormat,
  listCustomRoles,
  listStaffAccounts,
  updateCustomRole,
  ownerDeliverCustomerOrder,
  ownerUpdateOrderDetails,
  ownerUpdateOrderPaymentStatus,
  ownerUpdateOrderStatus,
  recordPublicCustomerOrderInMirror,
  recordPublicFeedbackInMirror,
  regenerateStaffInviteLink,
  resetStaffPassword,
  savePersistedPaymentGatewayConfig,
  savePersistedTelegramConfig,
  seedFallbackProductsIfEmpty,
  setStaffActiveStatus,
  staffCreatePosSale,
  staffDeliverCustomerOrder,
  staffHasTab,
  staffRecordWorkspacePatch,
  staffUpdateOrderDetails,
  staffUpdateOrderPaymentStatus,
  staffUpdateOrderStatus,
  syncOwnerWorkspaceSnapshot,
  toPublicStaff,
  updateStaffPermissions,
  updateStaffUser,
  verifyOwnerPin,
  verifyOwnerPinToken,
  verifyStaffToken,
  type StaffAccountRecord,
} from './server/rbacStore.ts';
import { buildSocialDirectLaunchUrl } from './src/utils/socialInbox.ts';
import { normalizeStaffUserRole } from './src/utils/accountPermissions.ts';
import type {
  BrandItem,
  ComboOffer,
  Coupon,
  Customer,
  CustomerOrder,
  DuePayment,
  Expense,
  HomePageConfig,
  NavTab,
  OrderStatus,
  PaymentType,
  Product,
  Purchase,
  QuestionRecord,
  ReviewRecord,
  Sale,
  SiteSeoConfig,
  SocialAiLanguage,
  SocialAiTone,
  SocialChannelId,
  SocialChannelLinks,
  SocialConversation,
  SocialConversationStatus,
  StockRequest,
  Supplier,
  SupplierPayment,
} from './src/types/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const RUNNING_VIA_TSX =
  process.argv.some((a) => a.includes('tsx')) ||
  process.execArgv.some((a) => a.includes('tsx'));
const DIST_INDEX = path.resolve(__dirname, 'dist', 'index.html');
const IS_PROD =
  process.env.NODE_ENV === 'production' || (!RUNNING_VIA_TSX && fs.existsSync(DIST_INDEX));

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDoc {
  name: string;
  updateTime?: string;
  fields?: Record<string, FirestoreValue>;
}

interface ShareProduct extends ShareableProductLike {
  productCode?: string;
  isActive?: boolean;
  model?: string;
  reviews?: Array<{ rating?: number }>;
  updatedAt?: string;
  createdAt?: string;
}

const VIDEOS_UPLOAD_DIR = path.resolve(__dirname, '.data', 'uploads', 'videos');
const MAX_PRODUCT_VIDEO_BYTES = 15 * 1024 * 1024;
const IMAGES_UPLOAD_DIR = path.resolve(__dirname, '.data', 'uploads', 'images');
const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;

const OWNER_COOKIE_NAME = 'blbd_owner_session';
const STAFF_COOKIE_NAME = 'blbd_staff_session';
const SESSION_COOKIE_MAX_AGE_SEC = 12 * 60 * 60;

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function shouldUseSecureCookies(req: express.Request): boolean {
  const protoHeader = req.headers['x-forwarded-proto'];
  const rawProto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  const proto = (rawProto || req.protocol || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(
  res: express.Response,
  req: express.Request,
  name: string,
  value: string,
  maxAgeSec = SESSION_COOKIE_MAX_AGE_SEC
): void {
  const isHttps = shouldUseSecureCookies(req);
  res.cookie(name, value, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeSec * 1000,
    ...(isHttps ? { partitioned: true } : {}),
  });
}

function clearSessionCookie(res: express.Response, req: express.Request, name: string): void {
  const isHttps = shouldUseSecureCookies(req);
  res.clearCookie(name, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    ...(isHttps ? { partitioned: true } : {}),
  });
}

function isCookieCsrfValid(req: express.Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  if (typeof req.headers['x-requested-with'] === 'string' && req.headers['x-requested-with'].trim()) {
    return true;
  }
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || '';
  const expectedHost = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader)
    .split(',')[0]
    .trim()
    .toLowerCase();
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  const sourceUrl = originHeader || refererHeader;
  if (!sourceUrl || !expectedHost) return false;
  try {
    return new URL(sourceUrl).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function loadJsonFile<T>(relPath: string, fallback: T): T {
  try {
    const abs = path.resolve(__dirname, relPath);
    return JSON.parse(fs.readFileSync(abs, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

const firebaseConfig = loadJsonFile<FirebaseAppletConfig>('firebase-applet-config.json', {
  projectId: '',
  apiKey: '',
  firestoreDatabaseId: '(default)',
});

const PRIMARY_ADMIN_EMAIL = 'hasankhan052005@gmail.com';
const HAS_REAL_FIREBASE_PROJECT =
  Boolean(firebaseConfig.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id';

const adminApp = HAS_REAL_FIREBASE_PROJECT
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId })
  : null;

function isAllowedServerAdminEmail(email?: string): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

async function verifyAdminRequest(
  req: express.Request
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Owner sign-in token is required.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return { ok: false, status: 401, error: 'Owner sign-in token is missing.' };
  }
  if (isStaffTokenFormat(idToken)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: Owner permission required. Staff accounts cannot access restricted Owner endpoints.',
    };
  }
  if (!adminApp) {
    return { ok: false, status: 503, error: 'Firebase project is not configured on the server.' };
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.email_verified || !isAllowedServerAdminEmail(decoded.email)) {
      return { ok: false, status: 403, error: 'Only verified Owner accounts can access this resource.' };
    }
    return { ok: true, uid: decoded.uid, email: decoded.email || PRIMARY_ADMIN_EMAIL };
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired Owner authentication token. Please sign in again.' };
  }
}

function extractTokenFromReq(
  req: express.Request,
  cookieName?: string
): { token: string; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  if (cookieName) {
    const cookies = parseCookies(req.headers.cookie);
    const cookieVal = cookies[cookieName];
    if (cookieVal) return { token: cookieVal.trim(), viaCookie: true };
  }
  return { token: '', viaCookie: false };
}

function verifyStaffRequest(req: express.Request) {
  const { token, viaCookie } = extractTokenFromReq(req, STAFF_COOKIE_NAME);
  if (!token) {
    return { ok: false as const, status: 401, error: 'Staff sign-in token is required.' };
  }
  if (viaCookie && !isCookieCsrfValid(req)) {
    return { ok: false as const, status: 403, error: 'Invalid request origin.' };
  }
  return verifyStaffToken(token);
}

async function verifyOwnerAccess(
  req: express.Request
): Promise<
  | { ok: true; mode: 'firebase' | 'pin' | 'staff-owner'; uid?: string; email?: string; staff?: StaffAccountRecord }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (isStaffTokenFormat(bearer)) {
      const staffCheck = verifyStaffToken(bearer);
      if (!staffCheck.ok) return staffCheck;
      const role = normalizeStaffUserRole(staffCheck.staff.accountRole, staffCheck.staff.allowedTabs);
      if (role !== 'Owner') {
        return {
          ok: false,
          status: 403,
          error: 'Access denied: Owner role is required for this action.',
        };
      }
      return { ok: true, mode: 'staff-owner', staff: staffCheck.staff };
    }
    if (isOwnerPinTokenFormat(bearer)) {
      const pinCheck = verifyOwnerPinToken(bearer);
      if (!pinCheck.ok) return pinCheck;
      return { ok: true, mode: 'pin' };
    }
    const fbRes = await verifyAdminRequest(req);
    if (!fbRes.ok) return fbRes;
    return { ok: true, mode: 'firebase', uid: fbRes.uid, email: fbRes.email };
  }

  const cookies = parseCookies(req.headers.cookie);
  const ownerCookie = cookies[OWNER_COOKIE_NAME];
  if (ownerCookie) {
    if (!isCookieCsrfValid(req)) {
      return { ok: false, status: 403, error: 'Invalid request origin.' };
    }
    if (isOwnerPinTokenFormat(ownerCookie)) {
      const pinCheck = verifyOwnerPinToken(ownerCookie);
      if (!pinCheck.ok) return pinCheck;
      return { ok: true, mode: 'pin' };
    }
  }

  const staffCookie = cookies[STAFF_COOKIE_NAME];
  if (staffCookie) {
    if (!isCookieCsrfValid(req)) {
      return { ok: false, status: 403, error: 'Invalid request origin.' };
    }
    if (isStaffTokenFormat(staffCookie)) {
      const staffCheck = verifyStaffToken(staffCookie);
      if (!staffCheck.ok) return staffCheck;
      const role = normalizeStaffUserRole(staffCheck.staff.accountRole, staffCheck.staff.allowedTabs);
      if (role !== 'Owner') {
        return {
          ok: false,
          status: 403,
          error: 'Access denied: Owner role is required for this action.',
        };
      }
      return { ok: true, mode: 'staff-owner', staff: staffCheck.staff };
    }
  }

  return { ok: false, status: 401, error: 'Owner authentication token is required.' };
}

async function verifyOwnerOrTabStaff(
  req: express.Request,
  requiredTab: NavTab
): Promise<
  | { ok: true; actor: 'owner' | 'staff' }
  | { ok: false; status: number; error: string }
> {
  const bearerHeader = req.headers.authorization;
  if (bearerHeader && bearerHeader.startsWith('Bearer ')) {
    const token = bearerHeader.slice('Bearer '.length).trim();
    if (isStaffTokenFormat(token)) {
      const staffCheck = verifyStaffToken(token);
      if (!staffCheck.ok) return staffCheck;
      const staffRole = normalizeStaffUserRole(staffCheck.staff.accountRole, staffCheck.staff.allowedTabs);
      if (staffRole === 'Owner') {
        return { ok: true, actor: 'owner' };
      }
      if (!staffHasTab(staffCheck.staff, requiredTab)) {
        return {
          ok: false,
          status: 403,
          error: `Access denied: permission for "${requiredTab}" is required.`,
        };
      }
      return { ok: true, actor: 'staff' };
    }
    const ownerCheck = await verifyOwnerAccess(req);
    if (!ownerCheck.ok) return ownerCheck;
    return { ok: true, actor: 'owner' };
  }

  const cookies = parseCookies(req.headers.cookie);
  if (cookies[STAFF_COOKIE_NAME]) {
    if (!isCookieCsrfValid(req)) {
      return { ok: false, status: 403, error: 'Invalid request origin.' };
    }
    const staffCheck = verifyStaffToken(cookies[STAFF_COOKIE_NAME]);
    if (!staffCheck.ok) return staffCheck;
    const staffRole = normalizeStaffUserRole(staffCheck.staff.accountRole, staffCheck.staff.allowedTabs);
    if (staffRole === 'Owner') {
      return { ok: true, actor: 'owner' };
    }
    if (!staffHasTab(staffCheck.staff, requiredTab)) {
      return {
        ok: false,
        status: 403,
        error: `Access denied: permission for "${requiredTab}" is required.`,
      };
    }
    return { ok: true, actor: 'staff' };
  }
  if (cookies[OWNER_COOKIE_NAME]) {
    const ownerCheck = await verifyOwnerAccess(req);
    if (!ownerCheck.ok) return ownerCheck;
    return { ok: true, actor: 'owner' };
  }
  return { ok: false, status: 401, error: 'Authentication token is required.' };
}

interface ServerTelegramState {
  botToken: string;
  chatId: string;
  enabled: boolean;
  source: 'env' | 'runtime' | 'none';
  updatedAt: string | null;
}

const initialEnvBotToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const initialEnvChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
const persistedTelegramCfg = getPersistedTelegramConfig();

let serverTelegramState: ServerTelegramState =
  initialEnvBotToken && initialEnvChatId
    ? {
        botToken: initialEnvBotToken,
        chatId: initialEnvChatId,
        enabled: true,
        source: 'env',
        updatedAt: null,
      }
    : persistedTelegramCfg && persistedTelegramCfg.botToken && persistedTelegramCfg.chatId
    ? {
        botToken: persistedTelegramCfg.botToken,
        chatId: persistedTelegramCfg.chatId,
        enabled: persistedTelegramCfg.enabled,
        source: 'runtime',
        updatedAt: persistedTelegramCfg.updatedAt,
      }
    : {
        botToken: '',
        chatId: '',
        enabled: false,
        source: 'none',
        updatedAt: null,
      };

function isValidTelegramBotToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token.trim());
}

function isValidTelegramChatId(chatId: string): boolean {
  return /^(?:-?\d{3,20}|@[a-zA-Z0-9_]{5,64})$/.test(chatId.trim());
}

function maskSecretValue(val: string, keepLast = 4): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length <= keepLast) return '••••';
  return `••••••${trimmed.slice(-keepLast)}`;
}

function escapeTelegramHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatServerBdt(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

function sanitizeTelegramError(raw: string, token: string): string {
  if (!raw) return 'Telegram API request failed.';
  const cleaned = token ? raw.split(token).join('[REDACTED]') : raw;
  return cleaned.slice(0, 220);
}

async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cleanToken = botToken.trim();
  const cleanChatId = chatId.trim();
  if (!isValidTelegramBotToken(cleanToken)) {
    return { ok: false, error: 'Invalid Telegram Bot Token format.' };
  }
  if (!isValidTelegramChatId(cleanChatId)) {
    return { ok: false, error: 'Invalid Telegram Chat ID format (use numeric ID or @channel).' };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(cleanToken)}/sendMessage`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cleanChatId,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: sanitizeTelegramError(
          data.description || `Telegram responded with status ${res.status}`,
          cleanToken
        ),
      };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error connecting to Telegram API.';
    return { ok: false, error: sanitizeTelegramError(msg, cleanToken) };
  } finally {
    clearTimeout(timer);
  }
}

const orderTelegramDedupe = new Set<string>();
const orderNotifyIpWindow = new Map<string, { count: number; resetAt: number }>();

function checkOrderNotifyRateLimit(ip: string): boolean {
  const now = Date.now();
  if (orderNotifyIpWindow.size > 5000) {
    for (const [key, entry] of orderNotifyIpWindow.entries()) {
      if (entry.resetAt <= now) orderNotifyIpWindow.delete(key);
    }
    if (orderNotifyIpWindow.size > 5000) {
      orderNotifyIpWindow.clear();
    }
  }
  const existing = orderNotifyIpWindow.get(ip);
  if (!existing || existing.resetAt <= now) {
    orderNotifyIpWindow.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (existing.count >= 15) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getTelegramPublicStatus() {
  const configured = Boolean(
    serverTelegramState.botToken && serverTelegramState.chatId
  );
  return {
    ok: true,
    configured,
    enabled: configured && serverTelegramState.enabled,
    source: serverTelegramState.source,
    botTokenMasked: maskSecretValue(serverTelegramState.botToken, 5),
    chatIdMasked: maskSecretValue(serverTelegramState.chatId, 4),
    updatedAt: serverTelegramState.updatedAt,
  };
}

const rawSeedProducts = loadJsonFile<Array<ShareProduct & { createdDaysAgo?: number; updatedDaysAgo?: number }>>(
  'src/data/seedProducts.json',
  []
);

const SEED_PRODUCTS: ShareProduct[] = ensureSequentialProductCodes(
  rawSeedProducts.map((p, idx) => ({
    ...p,
    createdAt: p.createdAt || new Date(Date.now() - (p.createdDaysAgo ?? idx + 1) * 86400000).toISOString(),
    isActive: true,
  }))
);

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return Number(val.doubleValue);
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.arrayValue) {
    return (val.arrayValue.values ?? []).map((item) => decodeFirestoreValue(item));
  }
  if (val.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function docToProduct(docItem: FirestoreDoc): ShareProduct | null {
  const fields = docItem.fields;
  if (!fields) return null;
  const idFromName = docItem.name.split('/').pop() || '';
  const id = String(decodeFirestoreValue(fields.id) || idFromName);
  const name = String(decodeFirestoreValue(fields.name) || '');
  if (!id || !name) return null;
  const updatedVal = decodeFirestoreValue(fields.updatedAt);
  const createdVal = decodeFirestoreValue(fields.createdAt);
  const rawReviews = decodeFirestoreValue(fields.reviews);
  return {
    id,
    productCode: decodeFirestoreValue(fields.productCode) as string | undefined,
    name,
    brand: String(decodeFirestoreValue(fields.brand) || 'Other'),
    category: decodeFirestoreValue(fields.category) as string | undefined,
    model: decodeFirestoreValue(fields.model) as string | undefined,
    sellingPrice: Number(decodeFirestoreValue(fields.sellingPrice) ?? 0),
    discount: Number(decodeFirestoreValue(fields.discount) ?? 0),
    stock: Number(decodeFirestoreValue(fields.stock) ?? 0),
    isActive: decodeFirestoreValue(fields.isActive) !== false,
    warrantyPeriod: decodeFirestoreValue(fields.warrantyPeriod) as string | undefined,
    description: decodeFirestoreValue(fields.description) as string | undefined,
    imageUrl: decodeFirestoreValue(fields.imageUrl) as string | undefined,
    galleryImages: decodeFirestoreValue(fields.galleryImages) as string[] | undefined,
    videoUrl: decodeFirestoreValue(fields.videoUrl) as string | undefined,
    ogImageUrl: decodeFirestoreValue(fields.ogImageUrl) as string | undefined,
    seoTitle: decodeFirestoreValue(fields.seoTitle) as string | undefined,
    seoDescription: decodeFirestoreValue(fields.seoDescription) as string | undefined,
    seoSlug: decodeFirestoreValue(fields.seoSlug) as string | undefined,
    reviews: Array.isArray(rawReviews) ? (rawReviews as Array<{ rating?: number }>) : undefined,
    updatedAt: typeof updatedVal === 'string' ? updatedVal : docItem.updateTime,
    createdAt: typeof createdVal === 'string' ? createdVal : undefined,
  };
}

const cachedProductRatings = new Map<
  string,
  { stats: ProductJsonLdRatingStats | null; expiresAt: number }
>();

async function fetchApprovedProductRatingStats(
  product: ShareProduct
): Promise<ProductJsonLdRatingStats | null> {
  const cached = cachedProductRatings.get(product.id);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.stats;
  }

  let totalScore = 0;
  let count = 0;

  if (firebaseConfig.projectId && firebaseConfig.apiKey) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1600);
    try {
      const url =
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
        `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents:runQuery` +
        `?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'reviews' }],
            where: {
              compositeFilter: {
                op: 'AND',
                filters: [
                  {
                    fieldFilter: {
                      field: { fieldPath: 'productId' },
                      op: 'EQUAL',
                      value: { stringValue: product.id },
                    },
                  },
                  {
                    fieldFilter: {
                      field: { fieldPath: 'status' },
                      op: 'EQUAL',
                      value: { stringValue: 'approved' },
                    },
                  },
                ],
              },
            },
            limit: 100,
          },
        }),
        signal: ctrl.signal,
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<{ document?: FirestoreDoc }>;
        for (const row of rows) {
          const rating = Number(decodeFirestoreValue(row.document?.fields?.rating) ?? 0);
          if (Number.isFinite(rating) && rating >= 1 && rating <= 5) {
            totalScore += rating;
            count += 1;
          }
        }
      }
    } catch {
      // Fallback gracefully to embedded reviews if any
    } finally {
      clearTimeout(timer);
    }
  }

  if (count === 0 && Array.isArray(product.reviews) && product.reviews.length > 0) {
    for (const r of product.reviews) {
      const rating = Number(r?.rating ?? 0);
      if (Number.isFinite(rating) && rating >= 1 && rating <= 5) {
        totalScore += rating;
        count += 1;
      }
    }
  }

  const stats: ProductJsonLdRatingStats | null =
    count > 0
      ? { ratingValue: Number((totalScore / count).toFixed(1)), reviewCount: count }
      : null;

  cachedProductRatings.set(product.id, { stats, expiresAt: now + 30_000 });
  return stats;
}

let cachedProducts: { items: ShareProduct[]; expiresAt: number } | null = null;
let cachedShopMeta: { shopName: string; defaultOgImage: string; expiresAt: number } | null = null;

async function fetchCatalogProducts(): Promise<ShareProduct[]> {
  const now = Date.now();
  if (cachedProducts && cachedProducts.expiresAt > now) {
    return cachedProducts.items;
  }
  const serverStorefront = getPublicStorefrontSnapshot();
  if (serverStorefront && serverStorefront.products.length > 0) {
    const activeLocal = ensureSequentialProductCodes(
      serverStorefront.products.filter((p) => p.isActive !== false)
    );
    cachedProducts = { items: activeLocal, expiresAt: now + 15_000 };
    return activeLocal;
  }
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
    return SEED_PRODUCTS;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
      `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/products` +
      `?pageSize=300&key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.ok) {
      const json = (await res.json()) as { documents?: FirestoreDoc[] };
      const remoteProducts = (json.documents ?? [])
        .map(docToProduct)
        .filter((p): p is ShareProduct => p !== null);
      if (remoteProducts.length > 0) {
        const active = ensureSequentialProductCodes(
          remoteProducts.filter((p) => p.isActive !== false)
        );
        cachedProducts = { items: active, expiresAt: now + 30_000 };
        return active;
      }
    }
  } catch {
    // Fall back gracefully to seed catalog if Firestore is unreachable or empty
  } finally {
    clearTimeout(timer);
  }
  cachedProducts = { items: SEED_PRODUCTS, expiresAt: now + 15_000 };
  return SEED_PRODUCTS;
}

async function fetchSingleFirestoreProduct(productId: string): Promise<ShareProduct | null> {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
    return null;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
      `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/products/` +
      `${encodeURIComponent(productId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const docJson = (await res.json()) as FirestoreDoc;
    return docToProduct(docJson);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchShopMetadata(): Promise<{ shopName: string; defaultOgImage: string }> {
  const now = Date.now();
  if (cachedShopMeta && cachedShopMeta.expiresAt > now) {
    return { shopName: cachedShopMeta.shopName, defaultOgImage: cachedShopMeta.defaultOgImage };
  }
  let shopName = 'Best Laptop BD';
  let defaultOgImage = '/assets/images/hero-desk-laptop.jpg';
  const serverStorefront = getPublicStorefrontSnapshot();
  if (serverStorefront) {
    if (serverStorefront.shopMeta?.shopName?.trim()) {
      shopName = serverStorefront.shopMeta.shopName.trim();
    }
    if (serverStorefront.siteSeo?.ogImageUrl?.trim()) {
      defaultOgImage = serverStorefront.siteSeo.ogImageUrl.trim();
    }
    cachedShopMeta = { shopName, defaultOgImage, expiresAt: now + 15_000 };
    return { shopName, defaultOgImage };
  }
  if (firebaseConfig.projectId && firebaseConfig.apiKey) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    try {
      const baseDocUrl =
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
        `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/storeConfig`;
      const [shopRes, seoRes] = await Promise.all([
        fetch(`${baseDocUrl}/publicShop?key=${encodeURIComponent(firebaseConfig.apiKey)}`, {
          signal: ctrl.signal,
        }),
        fetch(`${baseDocUrl}/siteSeo?key=${encodeURIComponent(firebaseConfig.apiKey)}`, {
          signal: ctrl.signal,
        }),
      ]);
      if (shopRes.ok) {
        const shopJson = (await shopRes.json()) as FirestoreDoc;
        const payload = decodeFirestoreValue(shopJson.fields?.payload) as Record<string, unknown> | undefined;
        if (payload && typeof payload.shopName === 'string' && payload.shopName.trim()) {
          shopName = payload.shopName.trim();
        }
      }
      if (seoRes.ok) {
        const seoJson = (await seoRes.json()) as FirestoreDoc;
        const payload = decodeFirestoreValue(seoJson.fields?.payload) as Record<string, unknown> | undefined;
        if (payload && typeof payload.ogImageUrl === 'string' && payload.ogImageUrl.trim()) {
          defaultOgImage = payload.ogImageUrl.trim();
        }
      }
    } catch {
      // Ignore fallback errors
    } finally {
      clearTimeout(timer);
    }
  }
  cachedShopMeta = { shopName, defaultOgImage, expiresAt: now + 60_000 };
  return { shopName, defaultOgImage };
}

function getRequestOrigin(req: express.Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const rawProto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  const proto = (rawProto || req.protocol || 'https').split(',')[0].trim();

  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const host = (rawHost || `localhost:${PORT}`).split(',')[0].trim();

  const effectiveProto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : proto;
  return `${effectiveProto}://${host}`;
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(str: string): string {
  return escapeHtmlAttr(str).replace(/'/g, '&apos;');
}

function extractProductKey(req: express.Request): string | null {
  const queryProd = typeof req.query.product === 'string' ? req.query.product.trim() : '';
  if (queryProd) return queryProd;
  const match = req.path.match(/^\/product\/([^/]+)\/?$/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return null;
}

function injectOpenGraphHead(
  html: string,
  meta: {
    title: string;
    description: string;
    imageUrl: string;
    shareUrl: string;
    siteName: string;
    ogType: 'product' | 'website';
    priceAmount?: string;
    availability?: string;
    googleSiteVerification?: string;
    faviconUrl?: string;
    jsonLd?: Record<string, unknown>;
  }
): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImg = escapeHtmlAttr(meta.imageUrl);
  const safeUrl = escapeHtmlAttr(meta.shareUrl);
  const safeSite = escapeHtmlAttr(meta.siteName);

  // Strip existing dynamic SEO tags from index.html template so social crawlers see one clean authoritative set
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+(?:name|property)="(?:description|og:title|og:description|og:site_name|og:type|og:image|og:url|product:price:amount|product:price:currency|product:availability|twitter:card|twitter:title|twitter:description|twitter:image|google-site-verification)"[^>]*\/?>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*\/?>\s*/gi, '')
    .replace(/<script\s+id="app-jsonld"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

  const tags: string[] = [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeUrl}" />`,
    `<meta property="og:site_name" content="${safeSite}" />`,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:image" content="${safeImg}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImg}" />`,
  ];

  if (meta.faviconUrl?.trim()) {
    tags.push(`<link rel="icon" href="${escapeHtmlAttr(meta.faviconUrl.trim())}" />`);
  }

  if (meta.googleSiteVerification?.trim()) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(meta.googleSiteVerification.trim())}" />`
    );
  }

  if (meta.ogType === 'product' && meta.priceAmount) {
    tags.push(`<meta property="product:price:amount" content="${escapeHtmlAttr(meta.priceAmount)}" />`);
    tags.push(`<meta property="product:price:currency" content="BDT" />`);
    if (meta.availability) {
      tags.push(`<meta property="product:availability" content="${escapeHtmlAttr(meta.availability)}" />`);
    }
  }

  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/<\/script/gi, '<\\/script');
    tags.push(`<script id="app-jsonld" type="application/ld+json">${safeJson}</script>`);
  }

  return out.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  const jsonBody = express.json({ limit: '128kb' });
  const syncJsonBody = express.json({ limit: '12mb' });

  // =========================================================================
  // Owner-only Users & Roles & Workspace Sync APIs
  // =========================================================================
  // Owner-only Custom Roles CRUD
  app.get('/api/owner/roles', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json({ ok: true, roles: listCustomRoles() });
  });

  app.post('/api/owner/roles', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      name?: unknown;
      description?: unknown;
      baseRole?: unknown;
      allowedTabs?: unknown;
      badgeTone?: unknown;
    };
    const result = createCustomRole({
      name: typeof body.name === 'string' ? body.name : '',
      description: typeof body.description === 'string' ? body.description : '',
      baseRole: body.baseRole,
      allowedTabs: body.allowedTabs,
      badgeTone: body.badgeTone,
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json(result);
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/owner/roles/:roleId', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      name?: unknown;
      description?: unknown;
      baseRole?: unknown;
      allowedTabs?: unknown;
      badgeTone?: unknown;
    };
    const result = updateCustomRole(req.params.roleId, {
      ...(typeof body.name === 'string' ? { name: body.name } : {}),
      ...(typeof body.description === 'string' ? { description: body.description } : {}),
      ...(body.baseRole !== undefined ? { baseRole: body.baseRole } : {}),
      ...(body.allowedTabs !== undefined ? { allowedTabs: body.allowedTabs } : {}),
      ...(body.badgeTone !== undefined ? { badgeTone: body.badgeTone } : {}),
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json(result);
      return;
    }
    res.json(result);
  });

  app.delete('/api/owner/roles/:roleId', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const result = deleteCustomRole(req.params.roleId);
    if (!result.ok) {
      res.status(result.status ?? 400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/owner/staff', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json({ ok: true, staff: listStaffAccounts() });
  });

  app.post('/api/owner/staff', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      name?: unknown;
      phone?: unknown;
      email?: unknown;
      password?: unknown;
      accountRole?: unknown;
      customRoleId?: unknown;
      active?: unknown;
      allowedTabs?: unknown;
    };
    const result = createStaffAccount({
      name: typeof body.name === 'string' ? body.name : '',
      phone: typeof body.phone === 'string' ? body.phone : '',
      email: typeof body.email === 'string' ? body.email : '',
      password: typeof body.password === 'string' ? body.password : '',
      accountRole: body.accountRole,
      customRoleId: body.customRoleId,
      active: typeof body.active === 'boolean' ? body.active : true,
      allowedTabs: body.allowedTabs,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/owner/staff/:staffId', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      name?: unknown;
      phone?: unknown;
      email?: unknown;
      accountRole?: unknown;
      customRoleId?: unknown;
      active?: unknown;
      allowedTabs?: unknown;
      password?: unknown;
    };
    if (authRes.mode === 'staff-owner' && authRes.staff?.id === req.params.staffId) {
      if (body.active === false) {
        res.status(400).json({ ok: false, error: 'You cannot deactivate your own active Owner session.' });
        return;
      }
      if (
        (typeof body.accountRole === 'string' && body.accountRole !== 'Owner') ||
        (typeof body.customRoleId === 'string' && body.customRoleId.trim().length > 0)
      ) {
        res.status(400).json({ ok: false, error: 'You cannot demote your own active Owner account.' });
        return;
      }
    }
    const result = updateStaffUser(req.params.staffId, {
      ...(typeof body.name === 'string' ? { name: body.name } : {}),
      ...(typeof body.phone === 'string' ? { phone: body.phone } : {}),
      ...(typeof body.email === 'string' ? { email: body.email } : {}),
      ...(body.accountRole !== undefined ? { accountRole: body.accountRole } : {}),
      ...(body.customRoleId !== undefined ? { customRoleId: body.customRoleId } : {}),
      ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
      ...(body.allowedTabs !== undefined ? { allowedTabs: body.allowedTabs } : {}),
      ...(typeof body.password === 'string' && body.password.length > 0 ? { password: body.password } : {}),
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json(result);
      return;
    }
    res.json(result);
  });

  app.patch('/api/owner/staff/:staffId/permissions', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { allowedTabs?: unknown };
    const result = updateStaffPermissions(req.params.staffId, body.allowedTabs);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/owner/staff/:staffId/regenerate-link', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const result = regenerateStaffInviteLink(req.params.staffId);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.delete('/api/owner/staff/:staffId', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    if (authRes.mode === 'staff-owner' && authRes.staff?.id === req.params.staffId) {
      res.status(400).json({ ok: false, error: 'You cannot delete your own active Owner account.' });
      return;
    }
    const result = deleteStaffAccount(req.params.staffId);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.patch('/api/owner/staff/:staffId/status', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { active?: unknown };
    if (typeof body.active !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Boolean "active" flag is required.' });
      return;
    }
    if (authRes.mode === 'staff-owner' && authRes.staff?.id === req.params.staffId && !body.active) {
      res.status(400).json({ ok: false, error: 'You cannot deactivate your own active Owner session.' });
      return;
    }
    const result = setStaffActiveStatus(req.params.staffId, body.active);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.patch('/api/owner/staff/:staffId/password', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { password?: unknown };
    const result = resetStaffPassword(
      req.params.staffId,
      typeof body.password === 'string' ? body.password : ''
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/owner/pin-status', (_req, res) => {
    res.json({ ok: true, configured: isServerOwnerPinConfigured() });
  });

  app.post('/api/owner/setup-pin', jsonBody, async (req, res) => {
    if (HAS_REAL_FIREBASE_PROJECT) {
      const authCheck = await verifyAdminRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({
          ok: false,
          error: 'Sign in with your verified Owner Google or Admin Email account first to set the Owner PIN.',
        });
        return;
      }
    }
    const body = (req.body ?? {}) as { pin?: unknown };
    const pin = typeof body.pin === 'string' ? body.pin : '';
    const result = claimInitialOwnerPin(pin);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    clearSessionCookie(res, req, STAFF_COOKIE_NAME);
    setSessionCookie(res, req, OWNER_COOKIE_NAME, result.token);
    res.status(201).json(result);
  });

  app.post('/api/owner/verify-pin', jsonBody, (req, res) => {
    const body = (req.body ?? {}) as { pin?: unknown };
    const pin = typeof body.pin === 'string' ? body.pin : '';
    if (!pin.trim()) {
      res.status(400).json({ ok: false, error: 'Owner PIN is required.' });
      return;
    }
    const result = verifyOwnerPin(pin, req.ip || 'unknown');
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    clearSessionCookie(res, req, STAFF_COOKIE_NAME);
    setSessionCookie(res, req, OWNER_COOKIE_NAME, result.token);
    res.json(result);
  });

  // Restore active Owner PIN or Staff HttpOnly session on browser reload, or return sanitized public storefront
  app.get('/api/auth/restore', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const staffToken = cookies[STAFF_COOKIE_NAME];
    if (staffToken && isStaffTokenFormat(staffToken)) {
      const staffRes = verifyStaffToken(staffToken);
      if (staffRes.ok) {
        res.json({
          ok: true,
          mode: 'staff',
          token: staffToken,
          staff: toPublicStaff(staffRes.staff),
          workspace: getStaffWorkspaceSnapshot(staffRes.staff),
        });
        return;
      }
      clearSessionCookie(res, req, STAFF_COOKIE_NAME);
    }

    const ownerToken = cookies[OWNER_COOKIE_NAME];
    if (ownerToken && isOwnerPinTokenFormat(ownerToken)) {
      const ownerRes = verifyOwnerPinToken(ownerToken);
      if (ownerRes.ok) {
        res.json({
          ok: true,
          mode: 'owner',
          token: ownerToken,
          workspace: getFullOwnerWorkspaceSnapshot(),
        });
        return;
      }
      clearSessionCookie(res, req, OWNER_COOKIE_NAME);
    }

    res.json({
      ok: true,
      mode: 'public',
      storefront: getPublicStorefrontSnapshot(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res, req, OWNER_COOKIE_NAME);
    clearSessionCookie(res, req, STAFF_COOKIE_NAME);
    res.json({ ok: true });
  });

  app.get('/api/public/storefront', (_req, res) => {
    res.json({ ok: true, storefront: getPublicStorefrontSnapshot() });
  });

  app.get('/api/owner/workspace-pull', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json({ ok: true, workspace: getFullOwnerWorkspaceSnapshot() });
  });

  app.get('/api/owner/orders-mirror', async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json({ ok: true, ...getOwnerMirrorSnapshot() });
  });

  app.post('/api/owner/orders/:orderId/status', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      status?: unknown;
      courierName?: unknown;
      phoneConfirmed?: unknown;
      phoneConfirmedAt?: unknown;
    };
    const status = typeof body.status === 'string' ? (body.status as OrderStatus) : 'Pending';
    const courierName =
      typeof body.courierName === 'string' ? body.courierName.trim().slice(0, 120) : undefined;
    const phoneConfirmed =
      typeof body.phoneConfirmed === 'boolean' ? body.phoneConfirmed : undefined;
    const phoneConfirmedAt =
      typeof body.phoneConfirmedAt === 'string' && body.phoneConfirmedAt.trim()
        ? body.phoneConfirmedAt.trim().slice(0, 64)
        : undefined;
    const result = ownerUpdateOrderStatus(req.params.orderId, status, {
      ...(courierName !== undefined ? { courierName } : {}),
      ...(phoneConfirmed !== undefined ? { phoneConfirmed } : {}),
      ...(phoneConfirmedAt ? { phoneConfirmedAt } : {}),
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    if (result.products) cachedProducts = null;
    res.json(result);
  });

  app.post('/api/owner/orders/:orderId/details', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      paymentMethod?: unknown;
      transactionId?: unknown;
      senderPhone?: unknown;
      deliveryCharge?: unknown;
      discount?: unknown;
      notes?: unknown;
    };
    const allowedMethods: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
    const pm =
      typeof body.paymentMethod === 'string' &&
      allowedMethods.includes(body.paymentMethod as PaymentType)
        ? (body.paymentMethod as PaymentType)
        : undefined;
    const result = ownerUpdateOrderDetails(req.params.orderId, {
      ...(pm ? { paymentMethod: pm } : {}),
      ...(typeof body.transactionId === 'string' ? { transactionId: body.transactionId } : {}),
      ...(typeof body.senderPhone === 'string' ? { senderPhone: body.senderPhone } : {}),
      ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
        ? { deliveryCharge: body.deliveryCharge }
        : {}),
      ...(typeof body.discount === 'number' && Number.isFinite(body.discount)
        ? { discount: body.discount }
        : {}),
      ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/owner/orders/:orderId/payment-status', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { paymentStatus?: unknown };
    if (body.paymentStatus !== 'Verified' && body.paymentStatus !== 'Rejected') {
      res.status(400).json({ ok: false, error: 'paymentStatus must be Verified or Rejected.' });
      return;
    }
    const result = ownerUpdateOrderPaymentStatus(req.params.orderId, body.paymentStatus);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/owner/orders/:orderId/deliver', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      paymentType?: unknown;
      transactionId?: unknown;
      senderPhone?: unknown;
      deliveryCharge?: unknown;
      discount?: unknown;
      paidNow?: unknown;
      notes?: unknown;
      saleId?: unknown;
      invoiceNumber?: unknown;
    };
    const allowedMethods: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
    const pt =
      typeof body.paymentType === 'string' &&
      allowedMethods.includes(body.paymentType as PaymentType)
        ? (body.paymentType as PaymentType)
        : undefined;
    const result = ownerDeliverCustomerOrder(req.params.orderId, {
      ...(pt ? { paymentType: pt } : {}),
      ...(typeof body.transactionId === 'string' ? { transactionId: body.transactionId } : {}),
      ...(typeof body.senderPhone === 'string' ? { senderPhone: body.senderPhone } : {}),
      ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
        ? { deliveryCharge: body.deliveryCharge }
        : {}),
      ...(typeof body.discount === 'number' && Number.isFinite(body.discount)
        ? { discount: body.discount }
        : {}),
      ...(typeof body.paidNow === 'number' && Number.isFinite(body.paidNow)
        ? { paidNow: body.paidNow }
        : {}),
      ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
      ...(typeof body.saleId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.saleId.trim())
        ? { saleId: body.saleId.trim() }
        : {}),
      ...(typeof body.invoiceNumber === 'string' && body.invoiceNumber.trim()
        ? { invoiceNumber: body.invoiceNumber.trim().slice(0, 64) }
        : {}),
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    cachedProducts = null;
    res.json(result);
  });

  app.post('/api/owner/workspace-sync', syncJsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const synced = syncOwnerWorkspaceSnapshot({
      mode: body.mode === 'patch' ? 'patch' : 'full',
      clientHydrated: typeof body.clientHydrated === 'boolean' ? body.clientHydrated : undefined,
      products: Array.isArray(body.products) ? (body.products as Product[]) : undefined,
      customerOrders: Array.isArray(body.customerOrders)
        ? (body.customerOrders as CustomerOrder[])
        : undefined,
      sales: Array.isArray(body.sales) ? (body.sales as Sale[]) : undefined,
      customers: Array.isArray(body.customers) ? (body.customers as Customer[]) : undefined,
      duePayments: Array.isArray(body.duePayments) ? (body.duePayments as DuePayment[]) : undefined,
      purchases: Array.isArray(body.purchases) ? (body.purchases as Purchase[]) : undefined,
      suppliers: Array.isArray(body.suppliers) ? (body.suppliers as Supplier[]) : undefined,
      supplierPayments: Array.isArray(body.supplierPayments)
        ? (body.supplierPayments as SupplierPayment[])
        : undefined,
      expenses: Array.isArray(body.expenses) ? (body.expenses as Expense[]) : undefined,
      combos: Array.isArray(body.combos) ? (body.combos as ComboOffer[]) : undefined,
      coupons: Array.isArray(body.coupons) ? (body.coupons as Coupon[]) : undefined,
      brands: Array.isArray(body.brands) ? (body.brands as BrandItem[]) : undefined,
      reviews: Array.isArray(body.reviews) ? (body.reviews as ReviewRecord[]) : undefined,
      questions: Array.isArray(body.questions) ? (body.questions as QuestionRecord[]) : undefined,
      stockRequests: Array.isArray(body.stockRequests)
        ? (body.stockRequests as StockRequest[])
        : undefined,
      homePage:
        body.homePage && typeof body.homePage === 'object'
          ? (body.homePage as HomePageConfig)
          : undefined,
      siteSeo:
        body.siteSeo && typeof body.siteSeo === 'object'
          ? (body.siteSeo as SiteSeoConfig)
          : undefined,
      shopMeta:
        body.shopMeta && typeof body.shopMeta === 'object'
          ? (body.shopMeta as Record<string, unknown>)
          : undefined,
      deletedProductIds: Array.isArray(body.deletedProductIds)
        ? body.deletedProductIds.filter((x): x is string => typeof x === 'string')
        : undefined,
      moduleUpdatedAt:
        body.moduleUpdatedAt && typeof body.moduleUpdatedAt === 'object'
          ? (body.moduleUpdatedAt as Record<string, number>)
          : undefined,
      ownerPin: typeof body.ownerPin === 'string' ? body.ownerPin : undefined,
    });
    cachedProducts = null;
    cachedShopMeta = null;
    res.json({
      ok: true,
      pendingOps: synced.pendingOps,
      mirroredOrders: synced.mirroredOrders,
      ...(synced.skippedEmptyOverwrite ? { skippedEmptyOverwrite: true } : {}),
    });
  });

  app.post('/api/owner/workspace-sync/ack', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { opIds?: unknown; publicOrderIds?: unknown };
    const opIds = Array.isArray(body.opIds)
      ? body.opIds.filter((id): id is string => typeof id === 'string')
      : [];
    const publicOrderIds = Array.isArray(body.publicOrderIds)
      ? body.publicOrderIds.filter((id): id is string => typeof id === 'string')
      : [];
    ackPendingOps(opIds, publicOrderIds);
    res.json({ ok: true });
  });

  // =========================================================================
  // Managed Account Invite Link Lookup & Auth / Operational APIs
  // =========================================================================
  const inviteLookupRateWindow = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/staff/invite/:inviteCode', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const rec = inviteLookupRateWindow.get(ip);
    if (rec && rec.resetAt > now && rec.count >= 40) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    inviteLookupRateWindow.set(ip, {
      count: rec && rec.resetAt > now ? rec.count + 1 : 1,
      resetAt: rec && rec.resetAt > now ? rec.resetAt : now + 5 * 60_000,
    });

    const result = getStaffInvitePreview(req.params.inviteCode);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/staff/login', jsonBody, (req, res) => {
    const body = (req.body ?? {}) as { identifier?: unknown; phone?: unknown; password?: unknown };
    const identifier =
      typeof body.identifier === 'string' && body.identifier.trim()
        ? body.identifier
        : typeof body.phone === 'string'
        ? body.phone
        : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!identifier.trim() || !password) {
      res.status(400).json({ ok: false, error: 'Phone number or Gmail and password are required.' });
      return;
    }
    const result = authenticateStaffLogin(identifier, password, req.ip || 'unknown');
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    clearSessionCookie(res, req, OWNER_COOKIE_NAME);
    setSessionCookie(res, req, STAFF_COOKIE_NAME, result.token);
    res.json(result);
  });

  app.get('/api/staff/me', (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json({ ok: true, staff: toPublicStaff(authRes.staff) });
  });

  app.get('/api/staff/workspace', async (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const catalog = await fetchCatalogProducts();
    seedFallbackProductsIfEmpty(
      catalog.map((p) => ({
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        category: (p.category as Product['category']) || 'Laptops',
        brand: p.brand || 'Other',
        buyingPrice: 0,
        sellingPrice: Number(p.sellingPrice) || 0,
        discount: Number(p.discount) || 0,
        stock: Number(p.stock) || 0,
        isActive: p.isActive !== false,
        warrantyPeriod: p.warrantyPeriod || '1 Year Official Warranty',
        serialNumber: '',
        description: p.description || '',
        imageUrl: p.imageUrl,
        galleryImages: p.galleryImages,
        createdAt: p.createdAt || new Date().toISOString(),
        updatedAt: p.updatedAt || new Date().toISOString(),
      }))
    );
    res.json({
      ok: true,
      staff: toPublicStaff(authRes.staff),
      workspace: getStaffWorkspaceSnapshot(authRes.staff),
    });
  });

  app.post('/api/staff/workspace-mutate', syncJsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as { module?: unknown; payload?: unknown };
    const mod = typeof body.module === 'string' ? body.module.trim() : '';
    const payload =
      body.payload && typeof body.payload === 'object'
        ? (body.payload as Record<string, unknown>)
        : null;
    const moduleToRequiredTab: Record<string, NavTab> = {
      products: 'products',
      expenses: 'expenses',
      purchases: 'purchases',
      customers: 'customers',
      combos: 'combos',
      coupons: 'coupons',
      'categories-brands': 'categories-brands',
      reviews: 'reviews',
      questions: 'questions',
      'stock-requests': 'stock-requests',
      'homepage-editor': 'homepage-editor',
      seo: 'seo',
      payments: 'payments',
      settings: 'settings',
    };
    const requiredTab = moduleToRequiredTab[mod];
    if (!requiredTab || !payload) {
      res.status(400).json({ ok: false, error: 'Invalid workspace mutation module or payload.' });
      return;
    }
    if (!staffHasTab(authRes.staff, requiredTab)) {
      res.status(403).json({
        ok: false,
        error: `Access denied: your role does not have permission for "${requiredTab}".`,
      });
      return;
    }
    const patchRes = staffRecordWorkspacePatch(mod, payload, authRes.staff);
    if (!patchRes.ok) {
      res.status(patchRes.status).json({ ok: false, error: patchRes.error });
      return;
    }
    if (
      mod === 'products' ||
      mod === 'categories-brands' ||
      mod === 'homepage-editor' ||
      mod === 'seo' ||
      mod === 'payments' ||
      mod === 'settings'
    ) {
      cachedProducts = null;
      cachedShopMeta = null;
    }
    res.json({ ok: true });
  });

  app.post('/api/staff/orders/:orderId/status', jsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const staffRole = normalizeStaffUserRole(authRes.staff.accountRole, authRes.staff.allowedTabs);
    if (staffRole === 'Viewer' || staffRole === 'Editor') {
      res.status(403).json({ ok: false, error: `Access denied: ${staffRole} role cannot change order status.` });
      return;
    }
    if (!staffHasTab(authRes.staff, 'orders')) {
      res.status(403).json({ ok: false, error: 'Access denied: Orders permission required.' });
      return;
    }
    const body = (req.body ?? {}) as { status?: unknown; courierName?: unknown };
    const status = typeof body.status === 'string' ? (body.status as OrderStatus) : 'Pending';
    const courierName =
      typeof body.courierName === 'string' ? body.courierName.trim().slice(0, 120) : undefined;
    const result = staffUpdateOrderStatus(
      req.params.orderId,
      status,
      authRes.staff,
      courierName !== undefined ? { courierName } : undefined
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    if (result.products) cachedProducts = null;
    res.json(result);
  });

  app.post('/api/staff/orders/:orderId/details', jsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const staffRole = normalizeStaffUserRole(authRes.staff.accountRole, authRes.staff.allowedTabs);
    if (staffRole === 'Viewer' || staffRole === 'Editor' || staffRole === 'Sales Staff') {
      res.status(403).json({
        ok: false,
        error:
          staffRole === 'Sales Staff'
            ? 'Access denied: Sales Staff can view orders and change order status only.'
            : `Access denied: ${staffRole} role cannot edit order payment details.`,
      });
      return;
    }
    if (!staffHasTab(authRes.staff, 'orders')) {
      res.status(403).json({ ok: false, error: 'Access denied: Orders permission required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      paymentMethod?: unknown;
      transactionId?: unknown;
      senderPhone?: unknown;
      deliveryCharge?: unknown;
      discount?: unknown;
      notes?: unknown;
    };
    const allowedMethods: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
    const pm =
      typeof body.paymentMethod === 'string' &&
      allowedMethods.includes(body.paymentMethod as PaymentType)
        ? (body.paymentMethod as PaymentType)
        : undefined;
    const result = staffUpdateOrderDetails(
      req.params.orderId,
      {
        ...(pm ? { paymentMethod: pm } : {}),
        ...(typeof body.transactionId === 'string' ? { transactionId: body.transactionId } : {}),
        ...(typeof body.senderPhone === 'string' ? { senderPhone: body.senderPhone } : {}),
        ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
          ? { deliveryCharge: body.deliveryCharge }
          : {}),
        ...(typeof body.discount === 'number' && Number.isFinite(body.discount)
          ? { discount: body.discount }
          : {}),
        ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
      },
      authRes.staff
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/staff/orders/:orderId/payment-status', jsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const staffRole = normalizeStaffUserRole(authRes.staff.accountRole, authRes.staff.allowedTabs);
    if (staffRole !== 'Owner' && staffRole !== 'Manager') {
      res.status(403).json({
        ok: false,
        error: 'Access denied: Only Owner and Manager roles can verify or reject payments.',
      });
      return;
    }
    if (!staffHasTab(authRes.staff, 'payments')) {
      res.status(403).json({ ok: false, error: 'Access denied: Payments permission required.' });
      return;
    }
    const body = (req.body ?? {}) as { paymentStatus?: unknown };
    if (body.paymentStatus !== 'Verified' && body.paymentStatus !== 'Rejected') {
      res.status(400).json({ ok: false, error: 'paymentStatus must be Verified or Rejected.' });
      return;
    }
    const result = staffUpdateOrderPaymentStatus(req.params.orderId, body.paymentStatus, authRes.staff);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/staff/orders/:orderId/deliver', jsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const staffRole = normalizeStaffUserRole(authRes.staff.accountRole, authRes.staff.allowedTabs);
    if (staffRole === 'Viewer' || staffRole === 'Editor' || staffRole === 'Sales Staff') {
      res.status(403).json({
        ok: false,
        error:
          staffRole === 'Sales Staff'
            ? 'Access denied: Sales Staff can view orders and change order status only.'
            : `Access denied: ${staffRole} role cannot deliver or settle orders.`,
      });
      return;
    }
    if (!staffHasTab(authRes.staff, 'orders')) {
      res.status(403).json({ ok: false, error: 'Access denied: Orders permission required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      paymentType?: unknown;
      transactionId?: unknown;
      senderPhone?: unknown;
      deliveryCharge?: unknown;
      discount?: unknown;
      paidNow?: unknown;
      notes?: unknown;
      saleId?: unknown;
      invoiceNumber?: unknown;
    };
    const allowedMethods: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
    const pt =
      typeof body.paymentType === 'string' &&
      allowedMethods.includes(body.paymentType as PaymentType)
        ? (body.paymentType as PaymentType)
        : undefined;
    const result = staffDeliverCustomerOrder(req.params.orderId, authRes.staff, {
      ...(pt ? { paymentType: pt } : {}),
      ...(typeof body.transactionId === 'string' ? { transactionId: body.transactionId } : {}),
      ...(typeof body.senderPhone === 'string' ? { senderPhone: body.senderPhone } : {}),
      ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
        ? { deliveryCharge: body.deliveryCharge }
        : {}),
      ...(typeof body.discount === 'number' && Number.isFinite(body.discount)
        ? { discount: body.discount }
        : {}),
      ...(typeof body.paidNow === 'number' && Number.isFinite(body.paidNow)
        ? { paidNow: body.paidNow }
        : {}),
      ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
      ...(typeof body.saleId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.saleId.trim())
        ? { saleId: body.saleId.trim() }
        : {}),
      ...(typeof body.invoiceNumber === 'string' && body.invoiceNumber.trim()
        ? { invoiceNumber: body.invoiceNumber.trim().slice(0, 64) }
        : {}),
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    cachedProducts = null;
    res.json(result);
  });

  app.post('/api/staff/sales', jsonBody, (req, res) => {
    const authRes = verifyStaffRequest(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const staffRole = normalizeStaffUserRole(authRes.staff.accountRole, authRes.staff.allowedTabs);
    if (staffRole === 'Viewer' || staffRole === 'Editor' || staffRole === 'Sales Staff') {
      res.status(403).json({
        ok: false,
        error: `Access denied: ${staffRole} role cannot create POS sales.`,
      });
      return;
    }
    if (!staffHasTab(authRes.staff, 'pos')) {
      res.status(403).json({ ok: false, error: 'Access denied: Sales permission required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      customerId?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      items?: unknown;
      discount?: unknown;
      deliveryCharge?: unknown;
      paidAmount?: unknown;
      paymentType?: unknown;
      transactionId?: unknown;
      senderPhone?: unknown;
      notes?: unknown;
    };
    const allowedMethods: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];
    const paymentType =
      typeof body.paymentType === 'string' &&
      allowedMethods.includes(body.paymentType as PaymentType)
        ? (body.paymentType as PaymentType)
        : 'Cash';
    const items = Array.isArray(body.items)
      ? body.items
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
          .map((it) => ({
            productId: typeof it.productId === 'string' ? it.productId : '',
            quantity: Number(it.quantity) || 1,
            unitPrice: typeof it.unitPrice === 'number' ? it.unitPrice : undefined,
          }))
      : [];

    const result = staffCreatePosSale(
      {
        customerId: typeof body.customerId === 'string' ? body.customerId : undefined,
        customerName: typeof body.customerName === 'string' ? body.customerName : 'Walk-in Customer',
        customerPhone: typeof body.customerPhone === 'string' ? body.customerPhone : 'N/A',
        items,
        discount: Number(body.discount) || 0,
        deliveryCharge: Number(body.deliveryCharge) || 0,
        paidAmount: Number(body.paidAmount) || 0,
        paymentType,
        transactionId: typeof body.transactionId === 'string' ? body.transactionId : undefined,
        senderPhone: typeof body.senderPhone === 'string' ? body.senderPhone : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      },
      authRes.staff
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    cachedProducts = null;
    res.status(201).json(result);
  });

  // Explicit server-side guard blocking direct calls to restricted Owner-only resource paths
  app.all(
    [
      '/api/purchases',
      '/api/purchases/*',
      '/api/suppliers',
      '/api/suppliers/*',
      '/api/ledger',
      '/api/ledger/*',
      '/api/expenses',
      '/api/expenses/*',
      '/api/daily-closing',
      '/api/daily-closing/*',
      '/api/settings',
      '/api/settings/*',
      '/api/reports',
      '/api/reports/*',
      '/api/staff-accounts',
      '/api/staff-accounts/*',
      '/api/users-roles',
      '/api/users-roles/*',
    ],
    async (req, res) => {
      const authRes = await verifyAdminRequest(req);
      if (!authRes.ok) {
        res.status(authRes.status).json({ ok: false, error: authRes.error });
        return;
      }
      res.status(404).json({ ok: false, error: 'Resource managed through Firestore Owner sync.' });
    }
  );

  // Owner or Staff with 'products' permission: Generate short Bangla + English product description and SEO title via Gemini
  app.post('/api/ai/product-description', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'products');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'AI service key is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const pickStr = (k: string, max = 220): string =>
      typeof body[k] === 'string' ? body[k].trim().slice(0, max) : '';

    const name = pickStr('name', 220);
    const model = pickStr('model', 160);
    const brand = pickStr('brand', 80);
    const category = pickStr('category', 80) || 'Laptops';
    const condition = pickStr('condition', 60);
    const processor = pickStr('processor', 180);
    const ram = pickStr('ram', 120);
    const ssd = pickStr('ssd', 120);
    const hdd = pickStr('hdd', 120);
    const displaySize = pickStr('displaySize', 80);
    const display = pickStr('display', 160);
    const displayResolution = pickStr('displayResolution', 80);
    const graphics = pickStr('graphics', 140);
    const batteryPower = pickStr('batteryPower', 120);
    const operatingSystem = pickStr('operatingSystem', 80);
    const portsSlots = pickStr('portsSlots', 180);
    const warrantyPeriod = pickStr('warrantyPeriod', 100);
    const rawPrice = Number(body.sellingPrice);
    const priceStr =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? `৳${Math.round(rawPrice).toLocaleString('en-US')} BDT`
        : '';

    if (!name && !model) {
      res.status(400).json({
        ok: false,
        error: 'Enter at least a product name or model before generating AI copy.',
      });
      return;
    }

    const specLines = [
      name ? `Product Name: ${name}` : '',
      brand ? `Brand: ${brand}` : '',
      model ? `Model: ${model}` : '',
      category ? `Category: ${category}` : '',
      condition ? `Condition: ${condition}` : '',
      processor ? `Processor: ${processor}` : '',
      ram ? `RAM: ${ram}` : '',
      ssd ? `SSD: ${ssd}` : '',
      hdd && hdd.toLowerCase() !== 'none' ? `HDD: ${hdd}` : '',
      [displaySize, display, displayResolution].filter(Boolean).length > 0
        ? `Display: ${[displaySize, display, displayResolution].filter(Boolean).join(', ')}`
        : '',
      graphics ? `Graphics: ${graphics}` : '',
      batteryPower ? `Battery/Power: ${batteryPower}` : '',
      operatingSystem ? `OS: ${operatingSystem}` : '',
      portsSlots ? `Ports: ${portsSlots}` : '',
      warrantyPeriod ? `Warranty: ${warrantyPeriod}` : '',
      priceStr ? `Selling Price: ${priceStr}` : '',
    ].filter(Boolean);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate an accurate product description in both English and Bangla plus an SEO title for this item sold at Best Laptop BD in Bangladesh:\n\n${specLines.join('\n')}`,
        config: {
          systemInstruction:
            'You write concise, trustworthy e-commerce product copy for Best Laptop BD (a computer & laptop shop in Bangladesh using BDT currency). Do NOT invent specs that were not provided. Keep englishDescription to 2-3 clear sentences highlighting real performance and use cases. Keep banglaDescription to 2-3 natural, persuasive Bengali sentences suitable for Bangladeshi buyers. Keep seoTitle under 65 characters containing the model/product name, 1-2 headline specs if provided, and "Best Laptop BD". Return strict JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              englishDescription: { type: Type.STRING },
              banglaDescription: { type: Type.STRING },
              seoTitle: { type: Type.STRING },
            },
            required: ['englishDescription', 'banglaDescription', 'seoTitle'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          error: 'AI returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        englishDescription?: string;
        banglaDescription?: string;
        seoTitle?: string;
      };

      const englishDescription = String(parsed.englishDescription || '').trim();
      const banglaDescription = String(parsed.banglaDescription || '').trim();
      const seoTitle = String(parsed.seoTitle || '').trim().slice(0, 120);

      if (!englishDescription && !banglaDescription) {
        res.status(502).json({
          ok: false,
          error: 'AI response could not be parsed cleanly. Please try again.',
        });
        return;
      }

      const combinedDescription = [
        englishDescription,
        banglaDescription ? `বাংলা বিবরণ:\n${banglaDescription}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      res.json({
        ok: true,
        englishDescription,
        banglaDescription,
        combinedDescription,
        seoTitle,
      });
    } catch (err) {
      console.error('Gemini AI description generation failed:', err);
      const message =
        err instanceof Error ? err.message.slice(0, 180) : 'AI description generation failed.';
      res.status(502).json({
        ok: false,
        error: `Could not generate AI description (${message})`,
      });
    }
  });

  // Owner or Manager with 'seo' permission: Generate SEO Meta Title (<=60), Description (<=160), Focus Keyword, and URL Slug via Gemini
  app.post('/api/ai/seo-suggest', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'seo');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'AI service key is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const pickStr = (k: string, max = 220): string =>
      typeof body[k] === 'string' ? body[k].trim().slice(0, max) : '';

    const itemType = pickStr('itemType', 40) || 'product';
    const name = pickStr('name', 220);
    const brand = pickStr('brand', 80);
    const category = pickStr('category', 80);
    const processor = pickStr('processor', 180);
    const ram = pickStr('ram', 120);
    const ssd = pickStr('ssd', 120);
    const displaySize = pickStr('displaySize', 80);
    const display = pickStr('display', 160);
    const graphics = pickStr('graphics', 140);
    const warrantyPeriod = pickStr('warrantyPeriod', 100);
    const shopName = pickStr('shopName', 100) || 'Best Laptop BD';
    const pathHint = pickStr('path', 120);
    const rawPrice = Number(body.sellingPrice);
    const priceStr =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? `৳${Math.round(rawPrice).toLocaleString('en-US')} BDT`
        : '';

    if (!name) {
      res.status(400).json({
        ok: false,
        error: 'Item name is required before generating AI SEO suggestions.',
      });
      return;
    }

    const contextLines = [
      `Target Type: ${itemType}`,
      `Store Name: ${shopName}`,
      `Name: ${name}`,
      brand ? `Brand: ${brand}` : '',
      category ? `Category: ${category}` : '',
      processor ? `Processor: ${processor}` : '',
      ram ? `RAM: ${ram}` : '',
      ssd ? `SSD: ${ssd}` : '',
      displaySize || display ? `Display: ${[displaySize, display].filter(Boolean).join(' ')}` : '',
      graphics ? `Graphics: ${graphics}` : '',
      warrantyPeriod ? `Warranty: ${warrantyPeriod}` : '',
      priceStr ? `Price: ${priceStr}` : '',
      pathHint ? `Current Path: ${pathHint}` : '',
    ].filter(Boolean);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write high-converting Google search SEO metadata for this ${itemType} on ${shopName} (a trusted laptop & electronics store in Bangladesh):\n\n${contextLines.join('\n')}`,
        config: {
          systemInstruction:
            'You are an e-commerce SEO specialist for Best Laptop BD in Bangladesh. Do not invent specs not provided. Return strict JSON with: metaTitle (compelling, strictly 40 to 60 characters), metaDescription (clear call to action with key specs or value proposition, strictly 110 to 160 characters), focusKeyword (primary search phrase + 1-2 secondary phrases comma-separated), and urlSlug (lowercase hyphenated ASCII slug, 3-8 words).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              metaTitle: { type: Type.STRING },
              metaDescription: { type: Type.STRING },
              focusKeyword: { type: Type.STRING },
              urlSlug: { type: Type.STRING },
            },
            required: ['metaTitle', 'metaDescription', 'focusKeyword', 'urlSlug'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          error: 'AI returned an empty SEO suggestion. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        metaTitle?: string;
        metaDescription?: string;
        focusKeyword?: string;
        urlSlug?: string;
      };

      const metaTitle = String(parsed.metaTitle || '').trim().slice(0, 60);
      const metaDescription = String(parsed.metaDescription || '').trim().slice(0, 160);
      const focusKeyword = String(parsed.focusKeyword || '').trim().slice(0, 160);
      const urlSlug = String(parsed.urlSlug || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 72);

      if (!metaTitle || !metaDescription) {
        res.status(502).json({
          ok: false,
          error: 'AI response could not be parsed cleanly. Please try again.',
        });
        return;
      }

      res.json({
        ok: true,
        metaTitle,
        metaDescription,
        focusKeyword,
        urlSlug,
      });
    } catch (err) {
      console.error('Gemini AI SEO suggest failed:', err);
      const message =
        err instanceof Error ? err.message.slice(0, 180) : 'AI SEO suggestion failed.';
      res.status(502).json({
        ok: false,
        error: `Could not generate AI SEO suggestion (${message})`,
      });
    }
  });

  // Owner-only: Upload short product video (MP4/WebM/MOV, <= 15MB) stored safely on server disk
  app.post(
    '/api/uploads/product-video',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '16mb',
    }),
    async (req, res) => {
      const authRes = await verifyOwnerOrTabStaff(req, 'products');
      if (!authRes.ok) {
        res.status(authRes.status).json({ ok: false, error: authRes.error });
        return;
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length < 1024) {
        res.status(400).json({ ok: false, error: 'Uploaded video file is empty or too small.' });
        return;
      }
      if (buf.length > MAX_PRODUCT_VIDEO_BYTES) {
        res.status(413).json({
          ok: false,
          error: 'Video file must be 15 MB or smaller. Compress or trim the clip and try again.',
        });
        return;
      }

      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const isMp4OrMov = buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
      const isWebm =
        buf.length >= 4 &&
        buf[0] === 0x1a &&
        buf[1] === 0x45 &&
        buf[2] === 0xdf &&
        buf[3] === 0xa3;

      let ext: 'mp4' | 'mov' | 'webm' | null = null;
      if (isMp4OrMov) {
        ext = contentType.includes('quicktime') ? 'mov' : 'mp4';
      } else if (isWebm) {
        ext = 'webm';
      }

      if (!ext) {
        res.status(400).json({
          ok: false,
          error: 'Unsupported video format. Please upload an MP4, WebM, or MOV video file.',
        });
        return;
      }

      try {
        fs.mkdirSync(VIDEOS_UPLOAD_DIR, { recursive: true });
        const filename = `vid-${crypto.randomUUID()}.${ext}`;
        const destPath = path.resolve(VIDEOS_UPLOAD_DIR, filename);
        if (!destPath.startsWith(VIDEOS_UPLOAD_DIR + path.sep)) {
          res.status(400).json({ ok: false, error: 'Invalid upload destination.' });
          return;
        }
        fs.writeFileSync(destPath, buf);
        res.status(201).json({
          ok: true,
          videoUrl: `/api/uploads/videos/${filename}`,
          sizeBytes: buf.length,
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Failed to store uploaded video file.' });
      }
    }
  );

  // Owner or authorized Staff: Upload compressed store image (WebP/PNG/JPEG <= 5MB) safely to server disk
  app.post(
    '/api/uploads/image',
    express.raw({
      type: ['image/webp', 'image/png', 'image/jpeg', 'application/octet-stream'],
      limit: '6mb',
    }),
    async (req, res) => {
      const authChecks = await Promise.all([
        verifyOwnerOrTabStaff(req, 'products'),
        verifyOwnerOrTabStaff(req, 'purchases'),
        verifyOwnerOrTabStaff(req, 'homepage-editor'),
        verifyOwnerOrTabStaff(req, 'seo'),
        verifyOwnerOrTabStaff(req, 'settings'),
        verifyOwnerOrTabStaff(req, 'categories-brands'),
      ]);
      const authorized = authChecks.find((c) => c.ok);
      if (!authorized) {
        const firstErr = authChecks[0];
        res.status(firstErr.ok ? 401 : firstErr.status).json({
          ok: false,
          error: firstErr.ok ? 'Unauthorized image upload.' : firstErr.error,
        });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length < 32) {
        res.status(400).json({ ok: false, error: 'Uploaded image file is empty or invalid.' });
        return;
      }
      if (buf.length > MAX_PRODUCT_IMAGE_BYTES) {
        res.status(413).json({
          ok: false,
          error: 'Image file must be 5 MB or smaller.',
        });
        return;
      }

      const isWebp =
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
      const isPng =
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a;
      const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

      let ext: 'webp' | 'png' | 'jpg' | null = null;
      if (isWebp) ext = 'webp';
      else if (isPng) ext = 'png';
      else if (isJpg) ext = 'jpg';

      if (!ext) {
        res.status(400).json({
          ok: false,
          error: 'Only valid WebP, PNG, or JPEG image files are supported.',
        });
        return;
      }

      try {
        fs.mkdirSync(IMAGES_UPLOAD_DIR, { recursive: true });
        const filename = `img-${crypto.randomUUID()}.${ext}`;
        const destPath = path.resolve(IMAGES_UPLOAD_DIR, filename);
        if (!destPath.startsWith(IMAGES_UPLOAD_DIR + path.sep)) {
          res.status(400).json({ ok: false, error: 'Invalid upload destination.' });
          return;
        }
        fs.writeFileSync(destPath, buf);
        res.status(201).json({
          ok: true,
          imageUrl: `/api/uploads/images/${filename}`,
          sizeBytes: buf.length,
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Failed to store uploaded image file.' });
      }
    }
  );

  // Public uploaded image streaming with nosniff headers
  app.get('/api/uploads/images/:filename', (req, res) => {
    const rawName = (req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,80}\.(webp|png|jpe?g)$/i.test(rawName)) {
      res.status(404).end();
      return;
    }
    const safeName = path.basename(rawName);
    const filePath = path.resolve(IMAGES_UPLOAD_DIR, safeName);
    if (!filePath.startsWith(IMAGES_UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }

    const ext = safeName.split('.').pop()?.toLowerCase();
    const mimeType =
      ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/webp';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', mimeType);
    fs.createReadStream(filePath).pipe(res);
  });

  // Public video streaming with HTTP Range support and safe nosniff headers
  app.get('/api/uploads/videos/:filename', (req, res) => {
    const rawName = (req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,80}\.(mp4|webm|mov)$/i.test(rawName)) {
      res.status(404).end();
      return;
    }
    const safeName = path.basename(rawName);
    const filePath = path.resolve(VIDEOS_UPLOAD_DIR, safeName);
    if (!filePath.startsWith(VIDEOS_UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = safeName.split('.').pop()?.toLowerCase();
    const mimeType =
      ext === 'webm'
        ? 'video/webm'
        : ext === 'mov'
        ? 'video/quicktime'
        : 'video/mp4';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      res.setHeader('Content-Type', mimeType);
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(total));
    res.setHeader('Content-Type', mimeType);
    fs.createReadStream(filePath).pipe(res);
  });

  // Payments-permitted Owner/Manager: Read masked Payment Gateway config status (never returns Store Password or raw Store ID)
  app.get('/api/admin/payment-gateway/status', async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'payments');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json(getPaymentGatewayPublicStatus());
  });

  // Payments-permitted Owner/Manager: Gateway config placeholder (disabled until gateway is connected)
  app.post('/api/admin/payment-gateway/config', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'payments');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      provider?: unknown;
      storeId?: unknown;
      storePassword?: unknown;
      enabled?: unknown;
    };
    if (body.enabled === true) {
      res.status(400).json({
        ok: false,
        error: 'Payment gateway integration is currently disabled until a gateway is connected.',
      });
      return;
    }
    if (body.storeId !== undefined && typeof body.storeId !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid Store ID format.' });
      return;
    }
    if (body.storePassword !== undefined && typeof body.storePassword !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid Store Password format.' });
      return;
    }
    res.json(
      savePersistedPaymentGatewayConfig({
        provider: typeof body.provider === 'string' ? body.provider : undefined,
        storeId: typeof body.storeId === 'string' ? body.storeId : undefined,
        storePassword: typeof body.storePassword === 'string' ? body.storePassword : undefined,
      })
    );
  });

  function getWhatsAppAlertPublicStatus() {
    const secrets = getSocialChannelRuntimeSecrets();
    const configured = Boolean(secrets.whatsappAccessToken && secrets.whatsappPhoneNumberId);
    const ownerAlertPhone = (secrets.links.whatsappNumber || '').trim();
    return {
      ok: true,
      configured,
      enabled: configured && Boolean(secrets.whatsappAlertsEnabled),
      source: secrets.whatsappSource,
      phoneNumberIdMasked: maskSecretValue(secrets.whatsappPhoneNumberId, 4),
      hasAccessToken: Boolean(secrets.whatsappAccessToken),
      ownerAlertPhone,
      updatedAt: secrets.updatedAt,
    };
  }

  // Settings-permitted Admin/Owner: Read masked WhatsApp alert status (never returns raw access token)
  app.get('/api/admin/whatsapp/status', async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json(getWhatsAppAlertPublicStatus());
  });

  // Settings-permitted Admin/Owner: Save or update WhatsApp alert number & Cloud API credentials securely on the server
  app.post('/api/admin/whatsapp/config', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const body = (req.body ?? {}) as {
      ownerAlertPhone?: unknown;
      phoneNumberId?: unknown;
      accessToken?: unknown;
      enabled?: unknown;
      clear?: unknown;
    };

    if (body.clear === true) {
      saveSocialChannelConfig({ clearWhatsappApi: true, whatsappAlertsEnabled: false });
      res.json(getWhatsAppAlertPublicStatus());
      return;
    }

    const rawPhone =
      typeof body.ownerAlertPhone === 'string' ? body.ownerAlertPhone.trim() : undefined;
    if (rawPhone !== undefined && rawPhone.length > 0 && !normalizeBdPhoneDigits(rawPhone)) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid WhatsApp phone number (e.g., 01711-000000).',
      });
      return;
    }

    saveSocialChannelConfig({
      ...(rawPhone !== undefined ? { links: { whatsappNumber: rawPhone } } : {}),
      ...(typeof body.phoneNumberId === 'string' && body.phoneNumberId.trim()
        ? { whatsappPhoneNumberId: body.phoneNumberId.trim() }
        : {}),
      ...(typeof body.accessToken === 'string' && body.accessToken.trim()
        ? { whatsappAccessToken: body.accessToken.trim() }
        : {}),
      whatsappAlertsEnabled: body.enabled !== false,
    });
    res.json(getWhatsAppAlertPublicStatus());
  });

  // Settings-permitted Admin/Owner: Send a WhatsApp test alert (uses Cloud API if configured, else returns wa.me test link)
  app.post('/api/admin/whatsapp/test', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const body = (req.body ?? {}) as {
      ownerAlertPhone?: unknown;
      phoneNumberId?: unknown;
      accessToken?: unknown;
    };

    const currentSecrets = getSocialChannelRuntimeSecrets();
    const rawPhone =
      typeof body.ownerAlertPhone === 'string' && body.ownerAlertPhone.trim()
        ? body.ownerAlertPhone.trim()
        : (currentSecrets.links.whatsappNumber || '').trim();
    const phoneDigits = normalizeBdPhoneDigits(rawPhone);
    if (!phoneDigits) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid WhatsApp phone number first (e.g., 01711-000000).',
      });
      return;
    }

    const providedPhoneId =
      typeof body.phoneNumberId === 'string' && body.phoneNumberId.trim()
        ? body.phoneNumberId.trim()
        : '';
    const providedToken =
      typeof body.accessToken === 'string' && body.accessToken.trim()
        ? body.accessToken.trim()
        : '';
    if (providedPhoneId || providedToken || rawPhone) {
      saveSocialChannelConfig({
        links: { whatsappNumber: rawPhone },
        ...(providedPhoneId ? { whatsappPhoneNumberId: providedPhoneId } : {}),
        ...(providedToken ? { whatsappAccessToken: providedToken } : {}),
        whatsappAlertsEnabled: true,
      });
    }

    const { shopName } = await fetchShopMetadata();
    const testText = [
      `✅ Test Order Alert — ${shopName}`,
      `Your WhatsApp alert number is connected! New website orders will be ready to review here.`,
      `Time: ${new Date().toLocaleString('en-US')}`,
    ].join('\n');
    const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(testText)}`;

    const waResult = await dispatchOrderWhatsAppMessage(phoneDigits, testText);
    if (!waResult.configured) {
      res.json({
        ok: true,
        sentViaApi: false,
        whatsappUrl,
        status: getWhatsAppAlertPublicStatus(),
      });
      return;
    }
    if (!waResult.ok) {
      res.status(502).json({
        ok: false,
        error: waResult.error || 'Failed to send WhatsApp test message.',
        whatsappUrl,
      });
      return;
    }
    res.json({
      ok: true,
      sentViaApi: true,
      whatsappUrl,
      status: getWhatsAppAlertPublicStatus(),
    });
  });

  // Settings-permitted Admin/Owner: Read masked Telegram configuration status (never returns raw token)
  app.get('/api/admin/telegram/status', async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    res.json(getTelegramPublicStatus());
  });

  // Settings-permitted Admin/Owner: Save or update Telegram Bot Token and Chat ID securely on the server
  app.post('/api/admin/telegram/config', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const body = (req.body ?? {}) as {
      botToken?: unknown;
      chatId?: unknown;
      enabled?: unknown;
      clear?: unknown;
    };

    if (body.clear === true) {
      serverTelegramState = {
        botToken: '',
        chatId: '',
        enabled: false,
        source: 'none',
        updatedAt: new Date().toISOString(),
      };
      savePersistedTelegramConfig({
        botToken: '',
        chatId: '',
        enabled: false,
        updatedAt: serverTelegramState.updatedAt,
      });
      res.json(getTelegramPublicStatus());
      return;
    }

    const nextBotToken =
      typeof body.botToken === 'string' && body.botToken.trim()
        ? body.botToken.trim()
        : serverTelegramState.botToken;
    const nextChatId =
      typeof body.chatId === 'string' && body.chatId.trim()
        ? body.chatId.trim()
        : serverTelegramState.chatId;

    if (!nextBotToken || !isValidTelegramBotToken(nextBotToken)) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid Telegram Bot Token (e.g., 123456789:ABCdef...).',
      });
      return;
    }
    if (!nextChatId || !isValidTelegramChatId(nextChatId)) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid Telegram Chat ID (numeric ID or @channel).',
      });
      return;
    }

    const nextEnabled =
      typeof body.enabled === 'boolean' ? body.enabled : true;

    serverTelegramState = {
      botToken: nextBotToken,
      chatId: nextChatId,
      enabled: nextEnabled,
      source: 'runtime',
      updatedAt: new Date().toISOString(),
    };
    savePersistedTelegramConfig({
      botToken: nextBotToken,
      chatId: nextChatId,
      enabled: nextEnabled,
      updatedAt: serverTelegramState.updatedAt,
    });

    res.json(getTelegramPublicStatus());
  });

  // Settings-permitted Admin/Owner: Send a Telegram test message using stored (or newly submitted) server credentials
  app.post('/api/admin/telegram/test', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'settings');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }

    const body = (req.body ?? {}) as {
      botToken?: unknown;
      chatId?: unknown;
    };

    const providedToken =
      typeof body.botToken === 'string' ? body.botToken.trim() : '';
    const providedChatId =
      typeof body.chatId === 'string' ? body.chatId.trim() : '';

    const tokenToUse = providedToken || serverTelegramState.botToken;
    const chatIdToUse = providedChatId || serverTelegramState.chatId;

    if (!tokenToUse || !chatIdToUse) {
      res.status(400).json({
        ok: false,
        error: 'Save a Telegram Bot Token and Chat ID first before sending a test message.',
      });
      return;
    }

    // Persist validated inputs on server if provided alongside test click
    if (providedToken || providedChatId) {
      if (!isValidTelegramBotToken(tokenToUse)) {
        res.status(400).json({ ok: false, error: 'Invalid Telegram Bot Token format.' });
        return;
      }
      if (!isValidTelegramChatId(chatIdToUse)) {
        res.status(400).json({ ok: false, error: 'Invalid Telegram Chat ID format.' });
        return;
      }
      serverTelegramState = {
        botToken: tokenToUse,
        chatId: chatIdToUse,
        enabled: true,
        source: 'runtime',
        updatedAt: new Date().toISOString(),
      };
      savePersistedTelegramConfig({
        botToken: tokenToUse,
        chatId: chatIdToUse,
        enabled: true,
        updatedAt: serverTelegramState.updatedAt,
      });
    }

    const { shopName } = await fetchShopMetadata();
    const testText = [
      `✅ <b>Test Notification — ${escapeTelegramHtml(shopName)}</b>`,
      `Your Telegram Bot is connected! New website orders will be sent to this chat automatically.`,
      `<i>Time: ${escapeTelegramHtml(new Date().toLocaleString('en-US'))}</i>`,
    ].join('\n');

    const sendRes = await sendTelegramMessage(tokenToUse, chatIdToUse, testText);
    if (!sendRes.ok) {
      res.status(502).json({ ok: false, error: sendRes.error });
      return;
    }

    res.json({ ok: true, status: getTelegramPublicStatus() });
  });

  // Public checkout hook: Send Telegram alert when a customer places a new website order
  app.post('/api/orders/telegram-notify', jsonBody, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }

    if (
      !serverTelegramState.enabled ||
      !serverTelegramState.botToken ||
      !serverTelegramState.chatId
    ) {
      res.status(200).json({ ok: true, skipped: true });
      return;
    }

    const body = (req.body ?? {}) as {
      orderId?: unknown;
      orderNumber?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      address?: unknown;
      paymentMethod?: unknown;
      total?: unknown;
      items?: unknown;
    };

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const orderNumber =
      typeof body.orderNumber === 'string' ? body.orderNumber.trim().slice(0, 64) : '';
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 160) : '';
    const customerPhone =
      typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 40) : '';
    const address =
      typeof body.address === 'string' ? body.address.trim().slice(0, 300) : '';
    const paymentMethod =
      typeof body.paymentMethod === 'string' ? body.paymentMethod.trim().slice(0, 32) : '';
    const total = Number(body.total);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (
      !/^[a-zA-Z0-9_-]{3,128}$/.test(orderId) ||
      !orderNumber ||
      !customerName ||
      customerPhone.length < 6 ||
      !Number.isFinite(total) ||
      total < 0 ||
      rawItems.length === 0 ||
      rawItems.length > 50
    ) {
      res.status(400).json({ ok: false, error: 'Invalid order payload.' });
      return;
    }

    if (orderTelegramDedupe.has(orderId)) {
      res.status(200).json({ ok: true, deduplicated: true });
      return;
    }
    orderTelegramDedupe.add(orderId);
    if (orderTelegramDedupe.size > 1000) {
      const oldest = orderTelegramDedupe.values().next().value;
      if (oldest) orderTelegramDedupe.delete(oldest);
    }

    const itemLines: string[] = [];
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const it = rawItem as {
        productName?: unknown;
        quantity?: unknown;
        lineTotal?: unknown;
        unitPrice?: unknown;
      };
      const name =
        typeof it.productName === 'string' && it.productName.trim()
          ? it.productName.trim().slice(0, 180)
          : 'Product';
      const qty = Math.max(1, Math.min(999, Math.floor(Number(it.quantity) || 1)));
      const lineTotal = Number.isFinite(Number(it.lineTotal))
        ? Number(it.lineTotal)
        : (Number(it.unitPrice) || 0) * qty;
      itemLines.push(
        `• ${qty}× ${escapeTelegramHtml(name)} (${formatServerBdt(lineTotal)})`
      );
    }

    if (itemLines.length === 0) {
      res.status(400).json({ ok: false, error: 'Order items required.' });
      return;
    }

    const { shopName } = await fetchShopMetadata();
    const messageLines = [
      `🛒 <b>New Order — ${escapeTelegramHtml(shopName)}</b>`,
      `<b>Order:</b> #${escapeTelegramHtml(orderNumber)}`,
      `<b>Customer:</b> ${escapeTelegramHtml(customerName)}`,
      `<b>Phone:</b> ${escapeTelegramHtml(customerPhone)}`,
      ...(address ? [`<b>Address:</b> ${escapeTelegramHtml(address)}`] : []),
      ...(paymentMethod ? [`<b>Payment:</b> ${escapeTelegramHtml(paymentMethod)}`] : []),
      ``,
      `<b>Items:</b>`,
      ...itemLines,
      ``,
      `<b>Total:</b> ${formatServerBdt(total)}`,
    ];

    const sendRes = await sendTelegramMessage(
      serverTelegramState.botToken,
      serverTelegramState.chatId,
      messageLines.join('\n')
    );

    if (!sendRes.ok) {
      res.status(502).json({ ok: false, error: sendRes.error });
      return;
    }

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Order Confirmation Phone OTP (Owner / Order-Permitted Staff Only)
  // ---------------------------------------------------------------------------
  const orderOtpHmacSecret = crypto.randomBytes(32);
  interface PendingOrderOtpEntry {
    salt: string;
    hash: string;
    expiresAt: number;
    lastSentAt: number;
    attempts: number;
    phoneDigits: string;
  }
  const orderConfirmOtpStore = new Map<string, PendingOrderOtpEntry>();

  function normalizeBdPhoneDigits(raw: string): string | null {
    const digits = raw.replace(/\D/g, '');
    if (/^8801[3-9]\d{8}$/.test(digits)) return digits;
    if (/^01[3-9]\d{8}$/.test(digits)) return `88${digits}`;
    if (digits.length >= 8 && digits.length <= 15) return digits;
    return null;
  }

  function maskPhoneForDisplay(rawDigits: string): string {
    const local = rawDigits.startsWith('880') ? `0${rawDigits.slice(3)}` : rawDigits;
    if (local.length <= 6) return local;
    return `${local.slice(0, 3)}•••••${local.slice(-3)}`;
  }

  function computeOrderOtpHash(orderId: string, salt: string, code: string): string {
    return crypto
      .createHmac('sha256', orderOtpHmacSecret)
      .update(`${orderId}:${salt}:${code}`)
      .digest('hex');
  }

  function sanitizeSmsError(message: string, apiKey: string): string {
    if (!apiKey) return message;
    return message.split(apiKey).join('***');
  }

  async function dispatchOrderOtpSms(
    phoneDigits: string,
    message: string
  ): Promise<{ configured: false } | { configured: true; ok: true } | { configured: true; ok: false; error: string }> {
    const apiKey = (process.env.SMS_API_KEY || '').trim();
    if (!apiKey) {
      return { configured: false };
    }
    const provider = (process.env.SMS_PROVIDER || 'bulksmsbd').trim().toLowerCase();
    const senderId = (process.env.SMS_SENDER_ID || '').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      let url = '';
      let init: RequestInit = { method: 'POST', signal: controller.signal };

      if (provider === 'greenweb') {
        const params = new URLSearchParams({
          token: apiKey,
          to: phoneDigits,
          message,
        });
        url = 'https://api.greenweb.com.bd/api.php';
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else if (provider === 'smsnetbd') {
        const params = new URLSearchParams({
          api_key: apiKey,
          msg: message,
          to: phoneDigits,
          ...(senderId ? { sender_id: senderId } : {}),
        });
        url = 'https://api.sms.net.bd/sendsms';
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else {
        // Default: BulkSMSBD official HTTPS endpoint
        const params = new URLSearchParams({
          api_key: apiKey,
          type: 'text',
          number: phoneDigits,
          ...(senderId ? { senderid: senderId } : {}),
          message,
        });
        url = 'https://bulksmsbd.net/api/smsapi';
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      }

      const smsRes = await fetch(url, init);
      const rawText = await smsRes.text().catch(() => '');
      if (!smsRes.ok) {
        return {
          configured: true,
          ok: false,
          error: sanitizeSmsError(`SMS gateway returned HTTP ${smsRes.status}.`, apiKey),
        };
      }
      if (provider === 'greenweb' && /invalid|error|fail/i.test(rawText) && !/ok:/i.test(rawText)) {
        return {
          configured: true,
          ok: false,
          error: sanitizeSmsError('SMS gateway rejected the request.', apiKey),
        };
      }
      if (provider === 'bulksmsbd') {
        try {
          const parsed = JSON.parse(rawText) as { response_code?: number; error_message?: string };
          if (parsed.response_code && parsed.response_code !== 202 && parsed.response_code !== 200) {
            return {
              configured: true,
              ok: false,
              error: sanitizeSmsError(parsed.error_message || 'SMS gateway rejected the request.', apiKey),
            };
          }
        } catch {
          // non-JSON success text
        }
      }
      return { configured: true, ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error connecting to SMS gateway.';
      return { configured: true, ok: false, error: sanitizeSmsError(msg, apiKey) };
    } finally {
      clearTimeout(timer);
    }
  }

  async function verifyOrderOperatorAccess(
    req: express.Request
  ): Promise<
    | { ok: true; actor: 'owner' }
    | { ok: true; actor: 'staff'; staff: StaffAccountRecord }
    | { ok: false; status: number; error: string }
  > {
    const authRes = await verifyOwnerOrTabStaff(req, 'orders');
    if (!authRes.ok) return authRes;
    if (authRes.actor === 'staff') {
      const staffRes = verifyStaffRequest(req);
      if (!staffRes.ok) return staffRes;
      const role = normalizeStaffUserRole(staffRes.staff.accountRole, staffRes.staff.allowedTabs);
      if (role === 'Viewer' || role === 'Editor') {
        return {
          ok: false,
          status: 403,
          error: `Access denied: ${role} role cannot confirm orders.`,
        };
      }
      return { ok: true, actor: 'staff', staff: staffRes.staff };
    }
    return { ok: true, actor: 'owner' };
  }

  app.post('/api/orders/:orderId/send-confirm-otp', jsonBody, async (req, res) => {
    const authRes = await verifyOrderOperatorAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please try again shortly.' });
      return;
    }

    const orderId = (req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid order ID.' });
      return;
    }

    const body = (req.body ?? {}) as { customerPhone?: unknown; orderNumber?: unknown };
    const rawPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const phoneDigits = normalizeBdPhoneDigits(rawPhone);
    if (!phoneDigits) {
      res.status(400).json({ ok: false, error: 'Customer phone number is missing or invalid.' });
      return;
    }

    const now = Date.now();
    const existingOtp = orderConfirmOtpStore.get(orderId);
    if (existingOtp && now - existingOtp.lastSentAt < 30_000) {
      const retryAfterSec = Math.ceil((30_000 - (now - existingOtp.lastSentAt)) / 1000);
      res.status(429).json({
        ok: false,
        error: `Please wait ${retryAfterSec}s before sending another code.`,
        retryAfterSec,
      });
      return;
    }

    const orderNumber =
      typeof body.orderNumber === 'string' && body.orderNumber.trim()
        ? body.orderNumber.trim().slice(0, 64)
        : orderId;
    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = computeOrderOtpHash(orderId, salt, code);
    const maskedPhone = maskPhoneForDisplay(phoneDigits);

    const { shopName } = await fetchShopMetadata();
    const smsMessage = `Your ${shopName} order confirmation code for ${orderNumber} is ${code}. Valid for 10 minutes.`;
    const smsResult = await dispatchOrderOtpSms(phoneDigits, smsMessage);

    if (smsResult.configured && !smsResult.ok) {
      res.status(502).json({
        ok: false,
        error: `SMS delivery failed: ${smsResult.error}`,
      });
      return;
    }

    if (orderConfirmOtpStore.size > 1000) {
      const oldestKey = orderConfirmOtpStore.keys().next().value;
      if (oldestKey) orderConfirmOtpStore.delete(oldestKey);
    }

    orderConfirmOtpStore.set(orderId, {
      salt,
      hash,
      expiresAt: now + 10 * 60_000,
      lastSentAt: now,
      attempts: 0,
      phoneDigits,
    });

    if (smsResult.configured) {
      res.json({
        ok: true,
        smsConfigured: true,
        smsSent: true,
        maskedPhone,
        expiresInSec: 600,
        cooldownSec: 30,
      });
    } else {
      res.json({
        ok: true,
        smsConfigured: false,
        smsSent: false,
        maskedPhone,
        expiresInSec: 600,
        cooldownSec: 30,
        previewCode: code,
      });
    }
  });

  app.post('/api/orders/:orderId/verify-confirm-otp', jsonBody, async (req, res) => {
    const authRes = await verifyOrderOperatorAccess(req);
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }

    const orderId = (req.params.orderId || '').trim();
    const body = (req.body ?? {}) as { code?: unknown };
    const enteredCode = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';

    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid order ID.' });
      return;
    }
    if (!/^\d{6}$/.test(enteredCode)) {
      res.status(400).json({ ok: false, error: 'Please enter the 6-digit verification code.' });
      return;
    }

    const entry = orderConfirmOtpStore.get(orderId);
    if (!entry) {
      res.status(400).json({ ok: false, error: 'No active code found. Please click Confirm to send a new code.' });
      return;
    }
    if (Date.now() > entry.expiresAt) {
      orderConfirmOtpStore.delete(orderId);
      res.status(400).json({ ok: false, error: 'Code expired. Please request a new code.' });
      return;
    }
    if (entry.attempts >= 5) {
      orderConfirmOtpStore.delete(orderId);
      res.status(429).json({ ok: false, error: 'Too many wrong attempts. Please send a new code.' });
      return;
    }

    const expectedHex = entry.hash;
    const actualHex = computeOrderOtpHash(orderId, entry.salt, enteredCode);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = Buffer.from(actualHex, 'hex');
    const match =
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!match) {
      entry.attempts += 1;
      const remaining = Math.max(0, 5 - entry.attempts);
      if (remaining === 0) {
        orderConfirmOtpStore.delete(orderId);
      }
      res.status(400).json({
        ok: false,
        error:
          remaining > 0
            ? `Invalid code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many wrong attempts. Please send a new code.',
      });
      return;
    }

    orderConfirmOtpStore.delete(orderId);
    const confirmedAt = new Date().toISOString();

    let updatedOrder: unknown = undefined;
    if (authRes.actor === 'staff') {
      const mirrorRes = staffUpdateOrderStatus(orderId, 'Processing', authRes.staff, {
        phoneConfirmed: true,
        phoneConfirmedAt: confirmedAt,
      });
      if (mirrorRes.ok) {
        updatedOrder = mirrorRes.order;
        if (mirrorRes.products) cachedProducts = null;
      }
    } else {
      const mirrorRes = ownerUpdateOrderStatus(orderId, 'Processing', {
        phoneConfirmed: true,
        phoneConfirmedAt: confirmedAt,
      });
      if (mirrorRes.ok) {
        updatedOrder = mirrorRes.order;
        if (mirrorRes.products) cachedProducts = null;
      }
    }

    res.json({
      ok: true,
      verified: true,
      phoneConfirmedAt: confirmedAt,
      ...(updatedOrder ? { order: updatedOrder } : {}),
    });
  });

  function getServerOrderStepBn(status: OrderStatus): string {
    switch (status) {
      case 'Pending':
        return 'Pending (অর্ডার গ্রহণ করা হয়েছে)';
      case 'Processing':
        return 'Processing (প্রসেসিং চলছে)';
      case 'Out for Delivery':
        return 'Out for Delivery (ডেলিভারির পথে আছে)';
      case 'Delivered':
        return 'Delivered (ডেলিভারি সম্পন্ন)';
      case 'Cancelled':
        return 'Cancelled (বাতিল করা হয়েছে)';
    }
  }

  function buildServerOrderWhatsAppMessage(params: {
    shopName: string;
    orderNumber: string;
    customerName: string;
    productSummary: string;
    total: number;
    status: OrderStatus;
    courierName?: string;
    trackingUrl?: string;
  }): string {
    const lines = [
      `আসসালামু আলাইকুম ${params.customerName},`,
      `${params.shopName} থেকে আপনার অর্ডারের আপডেট:`,
      `• অর্ডার নং: #${params.orderNumber}`,
      `• প্রোডাক্ট: ${params.productSummary}`,
      `• সর্বমোট: ৳${Math.round(params.total).toLocaleString('en-US')}`,
      `• বর্তমান ধাপ: ${getServerOrderStepBn(params.status)}`,
    ];
    if (params.courierName) {
      lines.push(`• কুরিয়ার সার্ভিস: ${params.courierName}`);
    }
    if (params.trackingUrl) {
      lines.push(`• অর্ডার ট্র্যাকিং লিংক: ${params.trackingUrl}`);
    }
    lines.push('ধন্যবাদ আমাদের সাথে থাকার জন্য!');
    return lines.join('\n');
  }

  async function dispatchOrderWhatsAppMessage(
    phoneDigits: string,
    message: string
  ): Promise<{ configured: boolean; ok: boolean; error?: string; messageId?: string }> {
    const secrets = getSocialChannelRuntimeSecrets();
    const accessToken = secrets.whatsappAccessToken;
    const phoneNumberId = secrets.whatsappPhoneNumberId;
    const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
    if (!accessToken || !phoneNumberId) {
      return { configured: false, ok: false };
    }
    const safeVersion = /^v\d+\.\d+$/.test(apiVersion) ? apiVersion : 'v21.0';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const url = `https://graph.facebook.com/${safeVersion}/${encodeURIComponent(phoneNumberId)}/messages`;
      const waRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phoneDigits,
          type: 'text',
          text: { body: message },
        }),
        signal: controller.signal,
      });
      if (!waRes.ok) {
        return { configured: true, ok: false, error: `WhatsApp API returned HTTP ${waRes.status}.` };
      }
      const payload = (await waRes.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
      };
      return {
        configured: true,
        ok: true,
        ...(payload.messages?.[0]?.id ? { messageId: payload.messages[0].id } : {}),
      };
    } catch {
      return { configured: true, ok: false, error: 'Network error connecting to WhatsApp API.' };
    } finally {
      clearTimeout(timer);
    }
  }

  app.post('/api/orders/sms-notify', jsonBody, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }
    const body = (req.body ?? {}) as {
      orderNumber?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      total?: unknown;
      estimatedDelivery?: unknown;
    };
    const rawPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const phoneDigits = normalizeBdPhoneDigits(rawPhone);
    if (!phoneDigits) {
      res.status(400).json({ ok: false, error: 'Valid customer phone number is required.' });
      return;
    }
    const orderNumber =
      typeof body.orderNumber === 'string' && body.orderNumber.trim()
        ? body.orderNumber.trim().slice(0, 64)
        : 'NEW-ORDER';
    const customerName =
      typeof body.customerName === 'string' && body.customerName.trim()
        ? body.customerName.trim().slice(0, 80)
        : 'Customer';
    const total = Number(body.total);
    const totalText = Number.isFinite(total) && total > 0 ? ` Total: BDT ${Math.round(total).toLocaleString('en-US')}.` : '';
    const etaText =
      typeof body.estimatedDelivery === 'string' && body.estimatedDelivery.trim()
        ? ` Est. delivery: ${body.estimatedDelivery.trim().slice(0, 60)}.`
        : '';
    const message = `Hi ${customerName}, your order ${orderNumber} at Best Laptop BD is confirmed.${totalText}${etaText} Thank you!`;

    const result = await dispatchOrderOtpSms(phoneDigits, message);
    if (!result.configured) {
      res.json({ ok: true, skipped: true, reason: 'SMS gateway not configured.' });
      return;
    }
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, sent: true });
  });

  app.post('/api/orders/whatsapp-notify', jsonBody, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }
    const body = (req.body ?? {}) as {
      orderNumber?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      productSummary?: unknown;
      total?: unknown;
      status?: unknown;
      courierName?: unknown;
    };
    const allowedStatuses: OrderStatus[] = [
      'Pending',
      'Processing',
      'Out for Delivery',
      'Delivered',
      'Cancelled',
    ];
    const status =
      typeof body.status === 'string' && allowedStatuses.includes(body.status as OrderStatus)
        ? (body.status as OrderStatus)
        : 'Pending';

    // Require operator auth for status updates beyond initial Pending order placement
    if (status !== 'Pending') {
      const authRes = await verifyOrderOperatorAccess(req);
      if (!authRes.ok) {
        res.status(authRes.status).json({ ok: false, error: authRes.error });
        return;
      }
    }

    const rawPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const phoneDigits = normalizeBdPhoneDigits(rawPhone);
    if (!phoneDigits) {
      res.status(400).json({ ok: false, error: 'Invalid customer phone number.' });
      return;
    }
    const orderNumber =
      typeof body.orderNumber === 'string' && body.orderNumber.trim()
        ? body.orderNumber.trim().slice(0, 64)
        : 'ORDER';
    const customerName =
      typeof body.customerName === 'string' && body.customerName.trim()
        ? body.customerName.trim().slice(0, 120)
        : 'Customer';
    const productSummary =
      typeof body.productSummary === 'string' && body.productSummary.trim()
        ? body.productSummary.trim().slice(0, 300)
        : orderNumber;
    const total =
      typeof body.total === 'number' && Number.isFinite(body.total) && body.total >= 0
        ? body.total
        : 0;
    const courierName =
      typeof body.courierName === 'string' && body.courierName.trim()
        ? body.courierName.trim().slice(0, 120)
        : undefined;
    const { shopName } = await fetchShopMetadata();
    const message = buildServerOrderWhatsAppMessage({
      shopName,
      orderNumber,
      customerName,
      productSummary,
      total,
      status,
      courierName,
    });
    const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
    const waResult = await dispatchOrderWhatsAppMessage(phoneDigits, message);

    res.json({
      ok: true,
      whatsappConfigured: waResult.configured,
      whatsappSent: waResult.ok,
      whatsappUrl,
      ...(waResult.error ? { error: waResult.error } : {}),
    });
  });

  // ---------- Social & WhatsApp Unified Inbox Routes ----------

  async function dispatchMetaGraphMessage(
    recipientId: string,
    text: string
  ): Promise<{ configured: boolean; ok: boolean; error?: string; messageId?: string }> {
    const secrets = getSocialChannelRuntimeSecrets();
    const pageToken = secrets.metaPageAccessToken;
    if (!pageToken || !recipientId.trim()) {
      return { configured: Boolean(pageToken), ok: false };
    }
    const apiVersion = (process.env.META_API_VERSION || 'v21.0').trim();
    const safeVersion = /^v\d+\.\d+$/.test(apiVersion) ? apiVersion : 'v21.0';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const endpoint = `https://graph.facebook.com/${safeVersion}/me/messages?access_token=${encodeURIComponent(pageToken)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientId.trim() },
          messaging_type: 'RESPONSE',
          message: { text },
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return { configured: true, ok: false, error: `Meta Graph API returned HTTP ${res.status}.` };
      }
      const data = (await res.json().catch(() => ({}))) as { message_id?: string };
      return {
        configured: true,
        ok: true,
        ...(data.message_id ? { messageId: data.message_id } : {}),
      };
    } catch {
      return { configured: true, ok: false, error: 'Network error connecting to Meta Graph API.' };
    } finally {
      clearTimeout(timer);
    }
  }

  function getGeminiServerClient(): GoogleGenAI | null {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  function isGeminiAvailable(): boolean {
    return Boolean((process.env.GEMINI_API_KEY || '').trim());
  }

  async function generateSocialAiReply(options: {
    channel: SocialChannelId;
    customerName: string;
    history: Array<{ direction: 'incoming' | 'outgoing'; text: string }>;
    latestCustomerMessage: string;
    overrideKnowledge?: string;
    overrideLanguage?: SocialAiLanguage;
    overrideTone?: SocialAiTone;
  }): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
    const ai = getGeminiServerClient();
    if (!ai) {
      return { ok: false, error: 'AI service key is not configured on the server.' };
    }
    const cfg = getSocialAiConfig();
    const lang = options.overrideLanguage ?? cfg.replyLanguage;
    const tone = options.overrideTone ?? cfg.tone;
    const knowledge = (options.overrideKnowledge ?? cfg.shopKnowledge).trim();
    const catalogContext = buildServerAiCatalogContext();

    const languageRule =
      lang === 'bangla'
        ? 'Reply in natural, polite Bangladeshi Bengali (বাংলা).'
        : lang === 'english'
          ? 'Reply in clear, polite English.'
          : 'Match the customer language: if they write in Bangla or Banglish, reply in natural polite Bangladeshi Bengali (বাংলা); if they write in English, reply in clear English.';

    const toneRule =
      tone === 'professional'
        ? 'Maintain a formal, trustworthy, customer-service tone.'
        : tone === 'concise'
          ? 'Keep the reply very brief and direct (1-2 short sentences).'
          : 'Use a warm, friendly, helpful Bangladeshi shop assistant tone.';

    const historyText = options.history
      .slice(-8)
      .map((m) => `${m.direction === 'incoming' ? 'Customer' : 'Shop'}: ${m.text.slice(0, 500)}`)
      .join('\n');

    const systemInstruction = [
      'You are the instant AI customer-service assistant for Best Laptop BD, a laptop and computer shop in Bangladesh (currency BDT / ৳).',
      languageRule,
      toneRule,
      'Answer fast, accurately, and briefly (usually 2-4 short sentences max, suitable for WhatsApp / Facebook Messenger / Instagram chat).',
      'Do NOT invent fake prices, discounts, stock numbers, order statuses, or phone numbers. Use ONLY the real catalog & shop details provided below. If a requested model is not listed or needs verification, politely ask the customer to share the exact model name or tell them a shop representative will confirm shortly.',
      'Do NOT use markdown tables or heavy formatting — write plain chat-friendly text.',
      `\n${catalogContext}`,
      knowledge ? `\nAdditional Shop Policies & Notes from Owner:\n${knowledge}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const promptInput = [
      `Platform: ${options.channel}`,
      `Customer Name: ${options.customerName}`,
      historyText ? `\nRecent Conversation:\n${historyText}` : '',
      `\nLatest Customer Message:\n${options.latestCustomerMessage.slice(0, 1200)}`,
      '\nWrite only the reply message to send to the customer.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: promptInput,
        store: false,
      });
      const reply = (interaction.output_text || '').trim().slice(0, 1800);
      if (!reply) {
        return { ok: false, error: 'AI returned an empty reply.' };
      }
      return { ok: true, reply };
    } catch (err) {
      const message =
        err instanceof Error ? err.message.slice(0, 180) : 'AI reply generation failed.';
      return { ok: false, error: message };
    }
  }

  const aiAutoReplyInFlight = new Set<string>();

  async function maybeTriggerSocialAutoReply(conv: SocialConversation): Promise<void> {
    const cfg = getSocialAiConfig();
    if (!cfg.enabled || !isGeminiAvailable()) return;
    if (!cfg.channels?.[conv.channel]) return;
    if (aiAutoReplyInFlight.has(conv.id)) return;
    const latest = conv.messages[conv.messages.length - 1];
    if (!latest || latest.direction !== 'incoming' || !latest.text.trim()) return;

    aiAutoReplyInFlight.add(conv.id);
    try {
      const aiRes = await generateSocialAiReply({
        channel: conv.channel,
        customerName: conv.customerName,
        history: conv.messages.slice(-8),
        latestCustomerMessage: latest.text,
      });
      if (!aiRes.ok) return;

      let delivery: 'sent_api' | 'manual_link' | 'failed' = 'manual_link';
      let externalId: string | undefined;
      let errorNote: string | undefined;

      if (conv.channel === 'whatsapp') {
        const digits = normalizeBdPhoneDigits(conv.externalUserId || conv.customerHandle || '');
        if (digits) {
          const waRes = await dispatchOrderWhatsAppMessage(digits, aiRes.reply);
          if (waRes.configured && waRes.ok) {
            delivery = 'sent_api';
            externalId = waRes.messageId;
          } else if (waRes.configured && waRes.error) {
            delivery = 'failed';
            errorNote = waRes.error;
          }
        }
      } else if (
        (conv.channel === 'facebook' || conv.channel === 'instagram') &&
        conv.externalUserId
      ) {
        const metaRes = await dispatchMetaGraphMessage(conv.externalUserId, aiRes.reply);
        if (metaRes.configured && metaRes.ok) {
          delivery = 'sent_api';
          externalId = metaRes.messageId;
        } else if (metaRes.configured && metaRes.error) {
          delivery = 'failed';
          errorNote = metaRes.error;
        }
      }

      appendSocialMessageToConversation(conv.id, {
        direction: 'outgoing',
        text: aiRes.reply,
        senderName: 'AI Auto-Reply',
        delivery,
        isAiGenerated: true,
        externalId,
        errorNote,
      });
    } catch {
      // Keep auto-reply errors completely non-blocking for incoming webhooks
    } finally {
      aiAutoReplyInFlight.delete(conv.id);
    }
  }

  function buildServerChannelStatus() {
    const tg = getTelegramPublicStatus();
    return getSocialChannelPublicStatus(
      Boolean(tg.configured),
      Boolean(tg.enabled),
      isGeminiAvailable()
    );
  }

  app.get('/api/admin/social-inbox', async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const snapshot = getSocialInboxSnapshot();
    res.json({
      ok: true,
      conversations: snapshot.conversations,
      totalUnread: snapshot.totalUnread,
      channels: buildServerChannelStatus(),
    });
  });

  app.post('/api/admin/social-inbox/config', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      links?: Partial<SocialChannelLinks>;
      whatsappPhoneNumberId?: unknown;
      whatsappAccessToken?: unknown;
      clearWhatsappApi?: unknown;
      metaPageId?: unknown;
      metaIgAccountId?: unknown;
      metaPageAccessToken?: unknown;
      metaWebhookVerifyToken?: unknown;
      metaAppSecret?: unknown;
      clearMetaApi?: unknown;
    };
    saveSocialChannelConfig({
      links: body.links && typeof body.links === 'object' ? body.links : undefined,
      whatsappPhoneNumberId:
        typeof body.whatsappPhoneNumberId === 'string' ? body.whatsappPhoneNumberId : undefined,
      whatsappAccessToken:
        typeof body.whatsappAccessToken === 'string' ? body.whatsappAccessToken : undefined,
      clearWhatsappApi: body.clearWhatsappApi === true,
      metaPageId: typeof body.metaPageId === 'string' ? body.metaPageId : undefined,
      metaIgAccountId:
        typeof body.metaIgAccountId === 'string' ? body.metaIgAccountId : undefined,
      metaPageAccessToken:
        typeof body.metaPageAccessToken === 'string' ? body.metaPageAccessToken : undefined,
      metaWebhookVerifyToken:
        typeof body.metaWebhookVerifyToken === 'string'
          ? body.metaWebhookVerifyToken
          : undefined,
      metaAppSecret:
        typeof body.metaAppSecret === 'string' ? body.metaAppSecret : undefined,
      clearMetaApi: body.clearMetaApi === true,
    });
    res.json({
      ok: true,
      channels: buildServerChannelStatus(),
    });
  });

  app.post('/api/admin/social-inbox/conversations', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      channel?: unknown;
      customerName?: unknown;
      customerHandle?: unknown;
      externalUserId?: unknown;
      text?: unknown;
      direction?: unknown;
      sendNow?: unknown;
    };
    const channel: SocialChannelId = normalizeSocialChannelId(body.channel) ?? 'whatsapp';
    const customerName =
      typeof body.customerName === 'string' && body.customerName.trim()
        ? body.customerName.trim().slice(0, 120)
        : 'Customer';
    const customerHandle =
      typeof body.customerHandle === 'string' ? body.customerHandle.trim().slice(0, 200) : '';
    const externalUserId =
      typeof body.externalUserId === 'string' ? body.externalUserId.trim().slice(0, 160) : '';
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
    if (!text) {
      res.status(400).json({ ok: false, error: 'Message text is required.' });
      return;
    }
    if (!customerHandle && !externalUserId) {
      res.status(400).json({ ok: false, error: 'Phone number, username, or handle is required.' });
      return;
    }
    const direction = body.direction === 'incoming' ? 'incoming' : 'outgoing';
    const shouldSendNow = direction === 'outgoing' && body.sendNow !== false;

    let delivery: 'received' | 'sent_api' | 'manual_link' | 'failed' =
      direction === 'incoming' ? 'received' : 'manual_link';
    let externalId: string | undefined;
    let errorNote: string | undefined;

    if (shouldSendNow) {
      if (channel === 'whatsapp') {
        const digits = normalizeBdPhoneDigits(customerHandle);
        if (digits) {
          const waRes = await dispatchOrderWhatsAppMessage(digits, text);
          if (waRes.configured && waRes.ok) {
            delivery = 'sent_api';
            externalId = waRes.messageId;
          } else if (waRes.configured && waRes.error) {
            delivery = 'failed';
            errorNote = waRes.error;
          }
        }
      } else if ((channel === 'facebook' || channel === 'instagram') && externalUserId) {
        const metaRes = await dispatchMetaGraphMessage(externalUserId, text);
        if (metaRes.configured && metaRes.ok) {
          delivery = 'sent_api';
          externalId = metaRes.messageId;
        } else if (metaRes.configured && metaRes.error) {
          delivery = 'failed';
          errorNote = metaRes.error;
        }
      } else if (channel === 'telegram' && /^-?\d+$/.test(customerHandle)) {
        const tgRes = await sendTelegramMessage(
          serverTelegramState.botToken,
          customerHandle,
          escapeTelegramHtml(text)
        );
        if (tgRes.ok) {
          delivery = 'sent_api';
        } else if (serverTelegramState.botToken) {
          delivery = 'failed';
          errorNote = tgRes.error;
        }
      }
    }

    const conversation = upsertSocialMessage({
      channel,
      customerName,
      customerHandle,
      externalUserId: externalUserId || undefined,
      source: 'manual',
      direction,
      text,
      senderName:
        direction === 'incoming'
          ? customerName
          : authRes.actor === 'owner'
            ? 'Owner'
            : 'Staff',
      delivery,
      externalId,
      errorNote,
    });

    const links = getSocialChannelRuntimeSecrets().links;
    const directLaunchUrl = buildSocialDirectLaunchUrl(
      channel,
      customerHandle || externalUserId,
      text,
      links
    );

    res.json({
      ok: true,
      conversation,
      delivery,
      directLaunchUrl,
      ...(errorNote ? { errorNote } : {}),
    });
  });

  app.post('/api/admin/social-inbox/conversations/:id/reply', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const convId = (req.params.id || '').trim();
    const existing = getSocialConversationById(convId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Conversation not found.' });
      return;
    }
    const body = (req.body ?? {}) as { text?: unknown; direction?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
    if (!text) {
      res.status(400).json({ ok: false, error: 'Reply text is required.' });
      return;
    }

    const direction = body.direction === 'incoming' ? 'incoming' : 'outgoing';
    let delivery: 'received' | 'sent_api' | 'manual_link' | 'failed' =
      direction === 'incoming' ? 'received' : 'manual_link';
    let externalId: string | undefined;
    let errorNote: string | undefined;

    if (direction === 'outgoing') {
      if (existing.channel === 'whatsapp') {
        const digits = normalizeBdPhoneDigits(existing.customerHandle || existing.externalUserId || '');
        if (digits) {
          const waRes = await dispatchOrderWhatsAppMessage(digits, text);
          if (waRes.configured && waRes.ok) {
            delivery = 'sent_api';
            externalId = waRes.messageId;
          } else if (waRes.configured && waRes.error) {
            delivery = 'failed';
            errorNote = waRes.error;
          }
        }
      } else if (
        (existing.channel === 'facebook' || existing.channel === 'instagram') &&
        existing.externalUserId
      ) {
        const metaRes = await dispatchMetaGraphMessage(existing.externalUserId, text);
        if (metaRes.configured && metaRes.ok) {
          delivery = 'sent_api';
          externalId = metaRes.messageId;
        } else if (metaRes.configured && metaRes.error) {
          delivery = 'failed';
          errorNote = metaRes.error;
        }
      } else if (
        existing.channel === 'telegram' &&
        /^-?\d+$/.test(existing.externalUserId || existing.customerHandle)
      ) {
        const chatId = existing.externalUserId || existing.customerHandle;
        const tgRes = await sendTelegramMessage(
          serverTelegramState.botToken,
          chatId,
          escapeTelegramHtml(text)
        );
        if (tgRes.ok) {
          delivery = 'sent_api';
        } else if (serverTelegramState.botToken) {
          delivery = 'failed';
          errorNote = tgRes.error;
        }
      }
    }

    const updated = appendSocialMessageToConversation(convId, {
      direction,
      text,
      senderName:
        direction === 'incoming'
          ? existing.customerName
          : authRes.actor === 'owner'
            ? 'Owner'
            : 'Staff',
      delivery,
      externalId,
      errorNote,
    });
    const links = getSocialChannelRuntimeSecrets().links;
    const directLaunchUrl = buildSocialDirectLaunchUrl(
      existing.channel,
      existing.customerHandle || existing.externalUserId || '',
      text,
      links
    );

    res.json({
      ok: true,
      conversation: updated,
      delivery,
      directLaunchUrl,
      ...(errorNote ? { errorNote } : {}),
    });
  });

  app.patch('/api/admin/social-inbox/conversations/:id', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const convId = (req.params.id || '').trim();
    const body = (req.body ?? {}) as {
      status?: unknown;
      markRead?: unknown;
      notes?: unknown;
      customerName?: unknown;
      customerHandle?: unknown;
    };
    const allowedStatus: SocialConversationStatus[] = ['open', 'resolved', 'archived'];
    const status =
      typeof body.status === 'string' &&
      allowedStatus.includes(body.status as SocialConversationStatus)
        ? (body.status as SocialConversationStatus)
        : undefined;
    const updated = updateSocialConversationMeta(convId, {
      status,
      markRead: typeof body.markRead === 'boolean' ? body.markRead : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      customerName:
        typeof body.customerName === 'string' ? body.customerName : undefined,
      customerHandle:
        typeof body.customerHandle === 'string' ? body.customerHandle : undefined,
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true, conversation: updated });
  });

  app.delete('/api/admin/social-inbox/conversations/:id', async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const convId = (req.params.id || '').trim();
    const deleted = deleteSocialConversation(convId);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Public storefront capture: records messages sent via storefront WhatsApp widget so Admin sees them in Social Inbox
  app.post('/api/public/social-inbox/capture', jsonBody, (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false });
      return;
    }
    const body = (req.body ?? {}) as {
      channel?: unknown;
      customerName?: unknown;
      customerHandle?: unknown;
      text?: unknown;
    };
    const channel = normalizeSocialChannelId(body.channel) ?? 'whatsapp';
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : '';
    if (!text) {
      res.status(400).json({ ok: false });
      return;
    }
    const rawName =
      typeof body.customerName === 'string' && body.customerName.trim()
        ? body.customerName.trim().slice(0, 100)
        : 'Website Visitor';
    const rawHandle =
      typeof body.customerHandle === 'string' && body.customerHandle.trim()
        ? body.customerHandle.trim().slice(0, 100)
        : `visitor-${crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 8)}`;

    const conv = upsertSocialMessage({
      channel,
      customerName: rawName,
      customerHandle: rawHandle,
      source: 'widget',
      direction: 'incoming',
      text,
      senderName: rawName,
      delivery: 'received',
    });
    void maybeTriggerSocialAutoReply(conv);
    res.json({ ok: true });
  });

  // Save AI Auto-Reply configuration for Social & WhatsApp Inbox
  app.post('/api/admin/social-inbox/ai-config', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      enabled?: unknown;
      channels?: Partial<Record<SocialChannelId, boolean>>;
      replyLanguage?: unknown;
      tone?: unknown;
      shopKnowledge?: unknown;
    };
    const lang =
      body.replyLanguage === 'bangla' ||
      body.replyLanguage === 'english' ||
      body.replyLanguage === 'auto'
        ? (body.replyLanguage as SocialAiLanguage)
        : undefined;
    const tone =
      body.tone === 'friendly' ||
      body.tone === 'professional' ||
      body.tone === 'concise'
        ? (body.tone as SocialAiTone)
        : undefined;
    saveSocialAiConfig({
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      channels: body.channels && typeof body.channels === 'object' ? body.channels : undefined,
      replyLanguage: lang,
      tone,
      shopKnowledge:
        typeof body.shopKnowledge === 'string' ? body.shopKnowledge : undefined,
    });
    res.json({ ok: true, channels: buildServerChannelStatus() });
  });

  // Generate 1-click AI draft reply for a specific Social Inbox conversation
  app.post('/api/admin/social-inbox/conversations/:id/ai-draft', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const convId = (req.params.id || '').trim();
    const conv = getSocialConversationById(convId);
    if (!conv) {
      res.status(404).json({ ok: false, error: 'Conversation not found.' });
      return;
    }
    const lastIncoming = [...conv.messages]
      .reverse()
      .find((m) => m.direction === 'incoming');
    const latestText =
      lastIncoming?.text ||
      conv.messages[conv.messages.length - 1]?.text ||
      'Customer greeted our shop.';
    const aiRes = await generateSocialAiReply({
      channel: conv.channel,
      customerName: conv.customerName,
      history: conv.messages.slice(-8),
      latestCustomerMessage: latestText,
    });
    if (!aiRes.ok) {
      res.status(502).json({ ok: false, error: aiRes.error });
      return;
    }
    res.json({ ok: true, draft: aiRes.reply });
  });

  // Test AI Auto-Reply response with a sample customer message
  app.post('/api/admin/social-inbox/ai-test', jsonBody, async (req, res) => {
    const authRes = await verifyOwnerOrTabStaff(req, 'social-inbox');
    if (!authRes.ok) {
      res.status(authRes.status).json({ ok: false, error: authRes.error });
      return;
    }
    const body = (req.body ?? {}) as {
      message?: unknown;
      shopKnowledge?: unknown;
      replyLanguage?: unknown;
      tone?: unknown;
    };
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 800) : '';
    if (!message) {
      res.status(400).json({ ok: false, error: 'Sample customer message is required.' });
      return;
    }
    const lang =
      body.replyLanguage === 'bangla' ||
      body.replyLanguage === 'english' ||
      body.replyLanguage === 'auto'
        ? (body.replyLanguage as SocialAiLanguage)
        : undefined;
    const tone =
      body.tone === 'friendly' ||
      body.tone === 'professional' ||
      body.tone === 'concise'
        ? (body.tone as SocialAiTone)
        : undefined;
    const aiRes = await generateSocialAiReply({
      channel: 'whatsapp',
      customerName: 'Test Customer',
      history: [],
      latestCustomerMessage: message,
      overrideKnowledge:
        typeof body.shopKnowledge === 'string' ? body.shopKnowledge : undefined,
      overrideLanguage: lang,
      overrideTone: tone,
    });
    if (!aiRes.ok) {
      res.status(502).json({ ok: false, error: aiRes.error });
      return;
    }
    res.json({ ok: true, reply: aiRes.reply });
  });

  // Global Admin Panel AI Assistant (works across every Admin option; respects caller's tab access)
  app.post('/api/admin/ai/assistant', jsonBody, async (req, res) => {
    const body = (req.body ?? {}) as {
      prompt?: unknown;
      activeTab?: unknown;
      activeTabLabel?: unknown;
      contextSummary?: unknown;
      history?: Array<{ role?: unknown; text?: unknown }>;
    };
    const requestedTab =
      typeof body.activeTab === 'string' && body.activeTab.trim()
        ? (body.activeTab.trim() as NavTab)
        : 'dashboard';

    const authRes = await verifyOwnerOrTabStaff(req, requestedTab);
    if (!authRes.ok) {
      // Fallback: check general owner access so owners can query from any screen
      const ownerRes = await verifyAdminRequest(req);
      if (!ownerRes.ok) {
        res.status(authRes.status).json({ ok: false, error: authRes.error });
        return;
      }
    }

    const ai = getGeminiServerClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'AI service key is not configured on the server.',
      });
      return;
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1800) : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Please enter a question or request.' });
      return;
    }

    const tabLabel =
      typeof body.activeTabLabel === 'string'
        ? body.activeTabLabel.trim().slice(0, 80)
        : requestedTab;
    const contextSummary =
      typeof body.contextSummary === 'string'
        ? body.contextSummary.trim().slice(0, 4500)
        : '';

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .filter(
            (h) =>
              h &&
              (h.role === 'user' || h.role === 'assistant') &&
              typeof h.text === 'string' &&
              h.text.trim()
          )
          .map(
            (h) =>
              `${h.role === 'user' ? 'Admin' : 'AI'}: ${(h.text as string).trim().slice(0, 600)}`
          )
          .join('\n')
      : '';

    const systemInstruction = [
      'You are the fast, action-oriented AI Operations Assistant built into the Best Laptop BD Admin Panel (Bangladesh laptop & computer store, currency BDT / ৳).',
      `The operator is currently working inside the "${tabLabel}" section.`,
      'Match the user language naturally: reply in clear, natural Bangladeshi Bengali (বাংলা) when asked in Bengali/Banglish, or English when asked in English.',
      'Your main job is to help the shop team finish work faster:',
      '- Give immediately usable, copy-paste-ready WhatsApp/Facebook messages, product descriptions, captions, checklists, or summaries.',
      '- Keep replies crisp and scannable with short bullet points or numbered steps (no long intros or filler).',
      '- End with 1-2 short, concrete "Next Step" items telling the operator what to do right away inside the Admin Panel.',
      '- Rely strictly on the real store context provided below — never invent numbers, sales figures, customer names, or stock levels that are not provided.',
      contextSummary ? `\nLive Store Context for Current View:\n${contextSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const inputText = [
      historyLines ? `Recent Conversation:\n${historyLines}\n` : '',
      `Admin Request:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: inputText,
        store: false,
      });
      const reply = (interaction.output_text || '').trim().slice(0, 3500);
      if (!reply) {
        res.status(502).json({ ok: false, error: 'AI returned an empty response.' });
        return;
      }
      res.json({ ok: true, reply });
    } catch (err) {
      const message =
        err instanceof Error ? err.message.slice(0, 180) : 'AI assistant request failed.';
      res.status(502).json({ ok: false, error: `AI request failed (${message})` });
    }
  });

  // Meta Webhook Verification (WhatsApp Business Cloud API, Facebook Messenger & Instagram DM)
  app.get('/api/webhooks/meta', (req, res) => {
    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
    const token =
      typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge =
      typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

    const expected = getSocialChannelRuntimeSecrets().metaWebhookVerifyToken;
    if (!expected || mode !== 'subscribe' || !token) {
      res.sendStatus(403);
      return;
    }
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.sendStatus(403);
      return;
    }
    res.status(200).send(challenge);
  });

  const webhookJsonBody = express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  });

  app.post('/api/webhooks/meta', webhookJsonBody, (req, res) => {
    const secrets = getSocialChannelRuntimeSecrets();
    if (secrets.metaAppSecret) {
      const sigHeader = req.headers['x-hub-signature-256'];
      const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
      if (typeof sigHeader !== 'string' || !rawBody) {
        res.sendStatus(403);
        return;
      }
      const expectedSig =
        'sha256=' +
        crypto.createHmac('sha256', secrets.metaAppSecret).update(rawBody).digest('hex');
      const a = Buffer.from(sigHeader);
      const b = Buffer.from(expectedSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.sendStatus(403);
        return;
      }
    }

    const body = (req.body ?? {}) as {
      object?: string;
      entry?: Array<{
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              id?: string;
              from?: string;
              type?: string;
              text?: { body?: string };
            }>;
          };
        }>;
        messaging?: Array<{
          sender?: { id?: string };
          message?: { mid?: string; text?: string; is_echo?: boolean };
        }>;
      }>;
    };

    try {
      for (const entry of body.entry ?? []) {
        // WhatsApp Cloud API messages
        for (const change of entry.changes ?? []) {
          const contacts = change.value?.contacts ?? [];
          for (const msg of change.value?.messages ?? []) {
            const from = (msg.from || '').trim();
            const text =
              msg.type === 'text' && msg.text?.body
                ? msg.text.body.trim()
                : `[${msg.type || 'message'}]`;
            if (!from || !text) continue;
            const contactName =
              contacts.find((c) => c.wa_id === from)?.profile?.name?.trim() || from;
            const conv = upsertSocialMessage({
              channel: 'whatsapp',
              customerName: contactName,
              customerHandle: from,
              externalUserId: from,
              source: 'webhook',
              direction: 'incoming',
              text,
              senderName: contactName,
              delivery: 'received',
              externalId: msg.id,
            });
            const lastMsg = conv.messages[conv.messages.length - 1];
            if (lastMsg && lastMsg.direction === 'incoming' && (!msg.id || lastMsg.externalId === msg.id)) {
              void maybeTriggerSocialAutoReply(conv);
            }
          }
        }

        // Facebook Messenger & Instagram DM messages
        const channel: SocialChannelId =
          body.object === 'instagram' ? 'instagram' : 'facebook';
        for (const evt of entry.messaging ?? []) {
          if (evt.message?.is_echo) continue;
          const senderId = (evt.sender?.id || '').trim();
          const text = (evt.message?.text || '').trim();
          if (!senderId || !text) continue;
          const conv = upsertSocialMessage({
            channel,
            customerName: channel === 'instagram' ? 'Instagram User' : 'Messenger User',
            customerHandle: senderId,
            externalUserId: senderId,
            source: 'webhook',
            direction: 'incoming',
            text,
            senderName: channel === 'instagram' ? 'Instagram User' : 'Messenger User',
            delivery: 'received',
            externalId: evt.message?.mid,
          });
          const lastMsg = conv.messages[conv.messages.length - 1];
          if (
            lastMsg &&
            lastMsg.direction === 'incoming' &&
            (!evt.message?.mid || lastMsg.externalId === evt.message.mid)
          ) {
            void maybeTriggerSocialAutoReply(conv);
          }
        }
      }
    } catch {
      // Acknowledge webhook delivery even on malformed sub-entries
    }
    res.sendStatus(200);
  });

  // Public PII-free order tracking lookup by Order Number (used by WhatsApp tracking link ?track=...)
  app.get('/api/orders/track/:orderNumber', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const orderNumber = (req.params.orderNumber || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(orderNumber)) {
      res.status(400).json({ ok: false, error: 'Invalid order number.' });
      return;
    }
    const tracking = getPublicOrderTrackingByNumber(orderNumber);
    if (!tracking) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    res.json({ ok: true, tracking });
  });

  const extractClientIp = (req: express.Request): string | undefined => {
    const fwd = req.headers['x-forwarded-for'];
    const raw =
      typeof fwd === 'string' && fwd.trim()
        ? fwd.split(',')[0].trim()
        : Array.isArray(fwd) && fwd[0]
        ? String(fwd[0]).split(',')[0].trim()
        : req.ip || req.socket?.remoteAddress || '';
    const cleaned = raw.toLowerCase().startsWith('::ffff:') ? raw.slice(7).trim() : raw.trim();
    return /^[0-9a-fA-F.:]{3,64}$/.test(cleaned) ? cleaned : undefined;
  };

  app.get('/api/client-ip', (req, res) => {
    const ip = extractClientIp(req);
    res.json({ ok: true, ip: ip || null });
  });

  // Public checkout mirror: stores website order safely in server mirror so active Staff sessions receive live orders
  app.post('/api/orders/mirror', jsonBody, (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().slice(0, 64) : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 160) : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 40) : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const total = Number(body.total);
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(id) || !orderNumber || !customerName || !customerPhone || rawItems.length === 0 || !Number.isFinite(total)) {
      res.status(400).json({ ok: false, error: 'Invalid order mirror payload.' });
      return;
    }
    const serverIp = extractClientIp(req);
    const bodyIp =
      typeof body.customerIp === 'string' && /^[0-9a-fA-F.:]{3,64}$/.test(body.customerIp.trim())
        ? body.customerIp.trim()
        : undefined;
    const resolvedCustomerIp =
      serverIp && serverIp !== '127.0.0.1' && serverIp !== '::1'
        ? serverIp
        : bodyIp || serverIp;
    const nowIso = new Date().toISOString();
    const safeOrder: CustomerOrder = {
      id,
      orderNumber,
      customerName,
      customerPhone,
      ...(typeof body.customerEmail === 'string' && body.customerEmail.trim()
        ? { customerEmail: body.customerEmail.trim().slice(0, 200) }
        : {}),
      ...(typeof body.address === 'string' && body.address.trim()
        ? { address: body.address.trim().slice(0, 500) }
        : {}),
      ...(resolvedCustomerIp ? { customerIp: resolvedCustomerIp } : {}),
      ...(typeof body.paymentMethod === 'string' &&
      ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'].includes(body.paymentMethod)
        ? { paymentMethod: body.paymentMethod as PaymentType }
        : {}),
      paymentStatus: 'Pending',
      isPaid: false,
      ...(typeof body.paymentAmount === 'number' && Number.isFinite(body.paymentAmount)
        ? { paymentAmount: Math.max(0, body.paymentAmount) }
        : {}),
      ...(typeof body.advanceAmount === 'number' && Number.isFinite(body.advanceAmount)
        ? { advanceAmount: Math.max(0, body.advanceAmount) }
        : {}),
      ...(typeof body.remainingDue === 'number' && Number.isFinite(body.remainingDue)
        ? { remainingDue: Math.max(0, body.remainingDue) }
        : {}),
      ...(typeof body.transactionId === 'string' && body.transactionId.trim()
        ? { transactionId: body.transactionId.trim().slice(0, 120) }
        : {}),
      ...(typeof body.senderPhone === 'string' && body.senderPhone.trim()
        ? { senderPhone: body.senderPhone.trim().slice(0, 40) }
        : {}),
      ...(typeof body.couponCode === 'string' && body.couponCode.trim()
        ? { couponCode: body.couponCode.trim().slice(0, 64) }
        : {}),
      ...(typeof body.discount === 'number' && Number.isFinite(body.discount)
        ? { discount: Math.max(0, body.discount) }
        : {}),
      ...(typeof body.notes === 'string' && body.notes.trim()
        ? { notes: body.notes.trim().slice(0, 1000) }
        : {}),
      items: rawItems
        .slice(0, 50)
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((it) => {
          const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
          const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
          return {
            productId: typeof it.productId === 'string' ? it.productId : '',
            productName: typeof it.productName === 'string' ? it.productName.slice(0, 240) : 'Product',
            brand: typeof it.brand === 'string' ? it.brand.slice(0, 120) : 'Other',
            quantity: qty,
            unitPrice,
            buyingPrice: 0,
            lineTotal: Math.max(0, Number(it.lineTotal) || unitPrice * qty),
          };
        }),
      ...(typeof body.subtotal === 'number' && Number.isFinite(body.subtotal)
        ? { subtotal: Math.max(0, body.subtotal) }
        : {}),
      ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
        ? { deliveryCharge: Math.max(0, body.deliveryCharge) }
        : {}),
      total: Math.max(0, total),
      status: 'Pending',
      date: typeof body.date === 'string' ? body.date.slice(0, 64) : nowIso,
      createdBy: {
        name: customerName,
        role: 'customer',
        phone: customerPhone,
        at: nowIso,
      },
    };
    const mirrored = recordPublicCustomerOrderInMirror(safeOrder);
    if (mirrored.productStockUpdates.length > 0) {
      cachedProducts = null;
    }
    res.json({ ok: true, order: mirrored.order });
  });

  // Public feedback mirror: stores reviews, questions, and stock requests cleanly on server
  app.post('/api/public/feedback-mirror', jsonBody, (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkOrderNotifyRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }
    const body = (req.body ?? {}) as { kind?: unknown; item?: unknown };
    const kind = body.kind;
    if (
      (kind !== 'review' && kind !== 'question' && kind !== 'stock-request') ||
      !body.item ||
      typeof body.item !== 'object'
    ) {
      res.status(400).json({ ok: false, error: 'Invalid feedback payload.' });
      return;
    }
    const raw = body.item as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const productId = typeof raw.productId === 'string' ? raw.productId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(id) || !productId) {
      res.status(400).json({ ok: false, error: 'Invalid item identifiers.' });
      return;
    }
    if (kind === 'review') {
      const rating = Math.min(5, Math.max(1, Math.round(Number(raw.rating) || 5)));
      const author = typeof raw.author === 'string' ? raw.author.trim().slice(0, 120) : 'Customer';
      const comment = typeof raw.comment === 'string' ? raw.comment.trim().slice(0, 2000) : '';
      if (!comment) {
        res.status(400).json({ ok: false, error: 'Review comment is required.' });
        return;
      }
      recordPublicFeedbackInMirror('review', {
        id,
        productId,
        productName: typeof raw.productName === 'string' ? raw.productName.slice(0, 240) : 'Product',
        author,
        rating,
        comment,
        status: 'pending',
        date: typeof raw.date === 'string' ? raw.date.slice(0, 64) : new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else if (kind === 'question') {
      const author = typeof raw.author === 'string' ? raw.author.trim().slice(0, 120) : '';
      const question = typeof raw.question === 'string' ? raw.question.trim().slice(0, 1000) : '';
      if (author.length < 2 || question.length < 10) {
        res.status(400).json({ ok: false, error: 'Invalid question fields.' });
        return;
      }
      recordPublicFeedbackInMirror('question', {
        id,
        productId,
        productName: typeof raw.productName === 'string' ? raw.productName.slice(0, 240) : 'Product',
        author,
        question,
        status: 'pending',
        date: typeof raw.date === 'string' ? raw.date.slice(0, 64) : new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else {
      const customerName =
        typeof raw.customerName === 'string' ? raw.customerName.trim().slice(0, 160) : '';
      const customerPhone =
        typeof raw.customerPhone === 'string' ? raw.customerPhone.trim().slice(0, 40) : '';
      if (!customerName || customerPhone.length < 6) {
        res.status(400).json({ ok: false, error: 'Invalid stock request fields.' });
        return;
      }
      recordPublicFeedbackInMirror('stock-request', {
        id,
        productId,
        productName: typeof raw.productName === 'string' ? raw.productName.slice(0, 240) : 'Product',
        customerName,
        customerPhone,
        status: 'Pending',
        date: typeof raw.date === 'string' ? raw.date.slice(0, 64) : new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    res.json({ ok: true });
  });

  // Serve product OG images (supports Firestore base64 WebP/PNG/JPEG data URIs as real HTTPS URLs for Facebook/WhatsApp)
  app.get('/api/product-og-image/:key', async (req, res) => {
    const key = req.params.key?.trim() || '';
    const origin = getRequestOrigin(req);
    const catalog = await fetchCatalogProducts();
    let product = findProductByUrlKey(catalog, key);
    if (!product && key) {
      product = (await fetchSingleFirestoreProduct(key)) ?? undefined;
    }

    const candidate =
      product?.ogImageUrl?.trim() ||
      product?.imageUrl?.trim() ||
      product?.galleryImages?.[0]?.trim() ||
      '/assets/images/hero-desk-laptop.jpg';

    const dataUriMatch = candidate.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (dataUriMatch) {
      const mimeType = dataUriMatch[1];
      const buf = Buffer.from(dataUriMatch[2], 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
      return;
    }

    if (candidate.startsWith('/api/uploads/images/')) {
      const safeName = path.basename(candidate.slice('/api/uploads/images/'.length));
      const imgPath = path.resolve(IMAGES_UPLOAD_DIR, safeName);
      if (imgPath.startsWith(IMAGES_UPLOAD_DIR + path.sep) && fs.existsSync(imgPath)) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.sendFile(imgPath);
        return;
      }
    }

    if (/^https?:\/\//i.test(candidate)) {
      res.redirect(302, candidate);
      return;
    }

    const relPath = candidate.startsWith('/') ? candidate.slice(1) : candidate;
    const publicFile = path.resolve(__dirname, 'public', relPath);
    const distFile = path.resolve(__dirname, 'dist', relPath);
    if (fs.existsSync(publicFile)) {
      res.sendFile(publicFile);
      return;
    }
    if (fs.existsSync(distFile)) {
      res.sendFile(distFile);
      return;
    }
    res.redirect(302, `${origin}/assets/images/hero-desk-laptop.jpg`);
  });

  // Dynamic robots.txt honoring SEO & Marketing configuration
  app.get('/robots.txt', (req, res) => {
    const origin = getRequestOrigin(req);
    const snap = getPublicStorefrontSnapshot();
    const seo = snap?.siteSeo;
    const customRobots = seo?.robotsTxt?.trim();
    const content = customRobots
      ? `${customRobots}\n`
      : seo?.robotsIndex === false
      ? `User-agent: *\nDisallow: /\n\nSitemap: ${origin}/sitemap.xml\n`
      : `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
    res.status(200).setHeader('Content-Type', 'text/plain; charset=utf-8').send(content);
  });

  // Dynamic sitemap.xml with storefront pages, page SEO overrides, and live products
  app.get('/sitemap.xml', async (req, res) => {
    const origin = getRequestOrigin(req);
    const catalog = await fetchCatalogProducts();
    const snap = getPublicStorefrontSnapshot();
    const today = new Date().toISOString().split('T')[0];
    const seenLocs = new Set<string>();
    const entries: string[] = [];

    const pushEntry = (loc: string, lastMod: string, changefreq: string, priority: string) => {
      if (seenLocs.has(loc)) return;
      seenLocs.add(loc);
      entries.push(
        `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastMod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
      );
    };

    pushEntry(`${origin}/`, today, 'daily', '1.0');

    const overrides = snap?.siteSeo?.pageSeoOverrides ?? {};
    for (const page of Object.values(overrides)) {
      if (!page || typeof page.path !== 'string') continue;
      const p = page.path.trim();
      if (!p || p === '/') continue;
      const loc = p.startsWith('http') ? p : `${origin}${p.startsWith('/') ? p : `/${p}`}`;
      pushEntry(loc, today, 'weekly', '0.7');
    }

    for (const p of catalog) {
      const slug = buildUniqueProductSlug(p, catalog);
      const lastMod = (p.updatedAt || p.createdAt || today).split('T')[0];
      pushEntry(`${origin}/?product=${encodeURIComponent(slug)}`, lastMod, 'weekly', '0.8');
    }

    res
      .status(200)
      .setHeader('Content-Type', 'application/xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
      );
  });

  let vite: {
    middlewares: express.RequestHandler;
    transformIndexHtml: (url: string, html: string) => Promise<string>;
  } | null = null;

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'custom',
    });
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res
          .status(200)
          .setHeader('Content-Type', 'application/javascript; charset=utf-8')
          .setHeader('Cache-Control', 'no-store')
          .send(`const noop = () => {};
export function createHotContext() {
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id) || typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`)
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
  }

  // Catch-all HTML handler enforcing 301 redirects & injecting dynamic Open Graph metadata
  app.get('*', async (req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      (/\.[a-z0-9]{2,12}$/i.test(req.path) && !req.path.endsWith('.html'))
    ) {
      next();
      return;
    }

    // Server-side 301 Redirects configured in SEO & Marketing -> Redirects
    const snapForRedirect = getPublicStorefrontSnapshot();
    const redirectRules = snapForRedirect?.siteSeo?.redirects ?? [];
    if (
      redirectRules.length > 0 &&
      !req.path.startsWith('/admin') &&
      !req.path.startsWith('/adminpanel')
    ) {
      const normalizedReqPath = (req.path.replace(/\/+$/, '') || '/').toLowerCase();
      const matchedRule = redirectRules.find((rule) => {
        if (!rule || rule.active === false || !rule.fromPath || !rule.toPath) return false;
        const cleanFrom = (rule.fromPath.trim().replace(/\/+$/, '') || '/').toLowerCase();
        const withSlash = cleanFrom.startsWith('/') ? cleanFrom : `/${cleanFrom}`;
        return normalizedReqPath === withSlash;
      });
      if (matchedRule) {
        const dest = matchedRule.toPath.trim();
        const safeTarget =
          dest.startsWith('/') || /^https?:\/\//i.test(dest) ? dest : `/${dest}`;
        if (safeTarget.toLowerCase() !== normalizedReqPath) {
          res.redirect(301, safeTarget);
          return;
        }
      }
    }

    try {
      const origin = getRequestOrigin(req);
      const htmlPath = IS_PROD
        ? path.resolve(__dirname, 'dist', 'index.html')
        : path.resolve(__dirname, 'index.html');

      if (!fs.existsSync(htmlPath)) {
        res.status(404).send('index.html not found');
        return;
      }

      let html = fs.readFileSync(htmlPath, 'utf8');
      const productKey = extractProductKey(req);
      const { shopName, defaultOgImage } = await fetchShopMetadata();
      const serverSeo = snapForRedirect?.siteSeo;
      const isAdminPath =
        req.path.startsWith('/admin') ||
        req.path.startsWith('/adminpanel') ||
        ['dashboard', 'account-ledger', 'pos', 'products', 'orders', 'payments', 'categories-brands', 'combos', 'customers', 'stock-requests', 'reviews', 'questions', 'purchases', 'expenses', 'daily-closing', 'coupons', 'reports', 'homepage-editor', 'seo', 'seo-marketing', 'settings', 'staff-accounts', 'users-roles', 'users'].some(
          (t) => req.path.replace(/\/+$/, '').toLowerCase() === `/${t}` || String(req.query.tab || '').toLowerCase() === t
        );
      const absDefaultImg = /^https?:\/\//i.test(defaultOgImage)
        ? defaultOgImage
        : `${origin}${defaultOgImage.startsWith('/') ? '' : '/'}${defaultOgImage}`;

      let product: ShareProduct | undefined;
      let catalog: ShareProduct[] = [];

      if (productKey) {
        catalog = await fetchCatalogProducts();
        product = findProductByUrlKey(catalog, productKey);
        if (!product) {
          const direct = await fetchSingleFirestoreProduct(productKey);
          if (direct && direct.isActive !== false) {
            product = direct;
          }
        }
      }

      const gscCode = !isAdminPath ? serverSeo?.googleSearchConsoleCode?.trim() : undefined;
      const faviconUrl = serverSeo?.faviconUrl?.trim();

      if (product) {
        const og = buildProductOgMetadata(origin, product, catalog, shopName, absDefaultImg);
        const ratingStats = await fetchApprovedProductRatingStats(product);
        const sku = product.productCode || product.model || product.id;
        html = injectOpenGraphHead(html, {
          title: og.title,
          description: og.description,
          imageUrl: og.imageUrl,
          shareUrl: og.shareUrl,
          siteName: shopName,
          ogType: 'product',
          priceAmount: og.priceAmount,
          availability: og.availability,
          googleSiteVerification: gscCode,
          faviconUrl,
          ...(serverSeo?.enableProductSchema !== false
            ? {
                jsonLd: buildProductJsonLd({
                  origin,
                  product,
                  allProducts: catalog,
                  shopName,
                  defaultOgImage: absDefaultImg,
                  sku,
                  ratingStats,
                }),
              }
            : {}),
        });
      } else {
        const homeOverride =
          req.path === '/' ? serverSeo?.pageSeoOverrides?.home : undefined;
        const displaySiteName = serverSeo?.siteName?.trim() || shopName;
        const homeTitle =
          homeOverride?.metaTitle?.trim() ||
          serverSeo?.ogTitle?.trim() ||
          serverSeo?.metaTitle?.trim() ||
          `${displaySiteName} — Authentic Laptops & Computer Shop`;
        const homeDesc =
          homeOverride?.metaDescription?.trim() ||
          serverSeo?.ogDescription?.trim() ||
          serverSeo?.metaDescription?.trim() ||
          'Shop authentic ASUS, Lenovo, HP, Dell laptops, NVMe SSDs, routers, and computer accessories at Best Laptop BD with official warranty.';
        html = injectOpenGraphHead(html, {
          title: homeTitle,
          description: homeDesc,
          imageUrl: absDefaultImg,
          shareUrl: `${origin}/`,
          siteName: displaySiteName,
          ogType: 'website',
          googleSiteVerification: gscCode,
          faviconUrl,
          ...(serverSeo?.enableLocalBusinessSchema !== false
            ? {
                jsonLd: {
                  '@context': 'https://schema.org',
                  '@type': ['ComputerStore', 'LocalBusiness'],
                  name: displaySiteName,
                  description: homeDesc,
                  url: `${origin}/`,
                  telephone: snapForRedirect?.shopMeta?.phone || '+880 1711-000000',
                  openingHours: serverSeo?.schemaOpeningHours?.trim() || 'Mo-Su 10:00-20:00',
                  address: {
                    '@type': 'PostalAddress',
                    streetAddress:
                      snapForRedirect?.shopMeta?.address ||
                      'Shop 412, Level 4, Multiplan Center, New Elephant Road, Dhaka-1205',
                    addressCountry: 'BD',
                  },
                },
              }
            : {}),
        });
      }

      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
        if (process.env.DISABLE_HMR === 'true') {
          html = html.replace(
            /<script\s+type="module"\s+src="\/@vite\/client"><\/script>\s*/i,
            ''
          );
        }
      }

      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
    } catch (err) {
      next(err);
    }
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      const errObj =
        typeof err === 'object' && err !== null
          ? (err as { status?: number; statusCode?: number; type?: string; message?: string })
          : {};
      const status =
        typeof errObj.statusCode === 'number'
          ? errObj.statusCode
          : typeof errObj.status === 'number'
          ? errObj.status
          : errObj.type === 'entity.parse.failed'
          ? 400
          : 500;
      const message =
        errObj.type === 'entity.parse.failed'
          ? 'Invalid JSON request body.'
          : err instanceof Error && err.message
          ? err.message
          : 'Internal server error.';
      console.error(`[server] ${req.method} ${req.originalUrl} -> ${status}: ${message}`);
      if (req.path.startsWith('/api/')) {
        res.status(status).json({ ok: false, error: message });
        return;
      }
      res.status(status).type('text/plain').send(status >= 500 ? 'Internal server error' : message);
    }
  );

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
