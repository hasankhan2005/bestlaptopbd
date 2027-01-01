export type ProductCategory =
  | 'Laptops'
  | 'Accessories'
  | 'Desktop & Components'
  | 'Computer Accessories'
  | 'Laptop Accessories'
  | 'Networking'
  | 'Storage'
  | 'Other';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Laptops',
  'Accessories',
  'Desktop & Components',
  'Computer Accessories',
  'Laptop Accessories',
  'Networking',
  'Storage',
  'Other',
];

export const ACCESSORY_TYPES = [
  'Charger',
  'Battery',
  'RAM',
  'SSD',
  'Bag',
  'Mouse',
  'Cooling Pad',
  'Hub & Dock',
  'Other',
] as const;

export type AccessoryType = (typeof ACCESSORY_TYPES)[number];

export const FEATURED_SUBCATEGORIES = [
  'AC',
  'Portable Power Station',
  'Air Fryer',
  'Drone',
  'Gimbal',
  'Tablet PC',
  'TV',
  'Fridge',
  'Mobile Phone',
  'Mobile Accessories',
  'Blood Pressure Monitor',
  'Wifi Camera',
  'Trimmer',
  'Smart Watch',
  'Earbuds',
  'Torch Light',
] as const;

export type ProductCondition = 'Brand New' | 'Open Box' | 'Used' | 'Refurbished';

export const PRODUCT_CONDITIONS: ProductCondition[] = [
  'Brand New',
  'Open Box',
  'Used',
  'Refurbished',
];

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export type QuestionStatus = 'pending' | 'approved' | 'hidden';

export type PaymentType = 'Cash' | 'bKash' | 'Nagad' | 'Rocket' | 'Card' | 'Due';

export const PAYMENT_TYPES: PaymentType[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Card', 'Due'];

export type PaymentVerificationStatus = 'Pending' | 'Verified' | 'Rejected';

export interface PaymentMethodToggles {
  cod: boolean;
  bKash: boolean;
  nagad: boolean;
  rocket: boolean;
  card: boolean;
}

export type MobileWalletAccountType = 'Personal' | 'Merchant';

export interface MobileWalletAccountConfig {
  accountNumber: string;
  accountType: MobileWalletAccountType;
  instructions: string;
}

export interface CodAdvanceConfig {
  enabled: boolean;
  type: 'fixed' | 'percent';
  value: number;
}

export interface PaymentConfig {
  methods: PaymentMethodToggles;
  accounts: {
    bKash: MobileWalletAccountConfig;
    Nagad: MobileWalletAccountConfig;
    Rocket: MobileWalletAccountConfig;
  };
  advancePayment: CodAdvanceConfig;
  gatewayConnected?: boolean;
  gatewayProvider?: string;
}

export type NavTab =
  | 'storefront'
  | 'category-page'
  | 'product-detail'
  | 'servicing-center'
  | 'cart'
  | 'checkout'
  | 'dashboard'
  | 'account-ledger'
  | 'payments'
  | 'pos'
  | 'products'
  | 'orders'
  | 'categories-brands'
  | 'combos'
  | 'coupons'
  | 'customers'
  | 'customer-ips'
  | 'stock-requests'
  | 'reviews'
  | 'questions'
  | 'purchases'
  | 'expenses'
  | 'daily-closing'
  | 'reports'
  | 'homepage-editor'
  | 'seo'
  | 'social-inbox'
  | 'staff-accounts'
  | 'settings';

export type AdminRole = 'owner' | 'staff';

export type StaffUserRole =
  | 'Owner'
  | 'Manager'
  | 'Cashier'
  | 'Sales Staff'
  | 'Editor'
  | 'Viewer';

export const STAFF_USER_ROLES: StaffUserRole[] = [
  'Owner',
  'Manager',
  'Cashier',
  'Sales Staff',
  'Editor',
  'Viewer',
];

export type CustomRoleBadgeTone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'violet';

export interface CustomRoleDefinition {
  id: string;
  name: string;
  description: string;
  baseRole: Exclude<StaffUserRole, 'Owner'>;
  allowedTabs: NavTab[];
  badgeTone: CustomRoleBadgeTone;
  createdAt: string;
  updatedAt: string;
}

export interface AuditActor {
  id?: string;
  uid?: string;
  name: string;
  role: 'owner' | 'staff' | 'customer' | 'system';
  accountRole?: StaffUserRole;
  phone?: string;
  email?: string;
  at: string;
}

export interface StaffAccountPublic {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: 'staff';
  accountRole: StaffUserRole;
  customRoleId?: string;
  customRoleName?: string;
  isReadOnly?: boolean;
  active: boolean;
  allowedTabs: NavTab[];
  inviteCode: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface CartComboItemDetail {
  productId: string;
  productName: string;
  brand: string;
  quantity: number;
  regularUnitPrice: number;
}

export interface CartItem {
  productId: string;
  quantity: number;
  unitPrice: number;
  comboId?: string;
  comboTitle?: string;
  comboItems?: CartComboItemDetail[];
  stockDeductedOnCart?: boolean;
}

export interface ComboOfferItem {
  productId: string;
  quantity: number;
}

export interface ComboOffer {
  id: string;
  title: string;
  laptopProductId: string;
  accessoryItems: ComboOfferItem[];
  comboPrice: number;
  badge?: string;
  description?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductQuestion {
  id: string;
  author: string;
  question: string;
  answer?: string;
  date: string;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  date: string;
  status?: ReviewStatus;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  productName: string;
  author: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionRecord {
  id: string;
  productId: string;
  productName: string;
  author: string;
  question: string;
  answer?: string;
  answeredAt?: string;
  status: QuestionStatus;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export type StockRequestStatus = 'Pending' | 'Notified';

export interface StockRequest {
  id: string;
  productId: string;
  productName: string;
  customerName: string;
  customerPhone: string;
  status: StockRequestStatus;
  date: string;
  notifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandItem {
  id: string;
  name: string;
  origin?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  productCode?: string;
  name: string;
  category: ProductCategory;
  subCategory?: string;
  brand: string;
  model?: string;
  condition?: ProductCondition;
  display?: string;
  displayResolution?: string;
  displaySize?: string;
  ram?: string;
  ssd?: string;
  hdd?: string;
  processor?: string;
  graphics?: string;
  keyboardTouchpad?: string;
  cameraAudio?: string;
  portsSlots?: string;
  networkConnectivity?: string;
  security?: string;
  operatingSystem?: string;
  batteryPower?: string;
  physicalSpecs?: string;
  buyingPrice: number;
  sellingPrice: number;
  discount?: number;
  stock: number;
  isActive?: boolean;
  warrantyPeriod: string;
  description: string;
  notes?: string;
  imageUrl?: string;
  galleryImages?: string[];
  videoUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  seoSlug?: string;
  ogImageUrl?: string;
  questions?: ProductQuestion[];
  reviews?: ProductReview[];
  createdAt: string;
  updatedAt: string;
}

export interface SaleItem {
  productId: string;
  productCode?: string;
  productName: string;
  brand: string;
  warrantyPeriod: string;
  quantity: number;
  buyingPrice: number;
  sellingPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  date: string; // ISO string
  customerId?: string;
  customerName: string;
  customerPhone: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  deliveryCharge?: number;
  total: number;
  paidAmount: number;
  dueAmount: number;
  profit: number;
  paymentType: PaymentType;
  transactionId?: string;
  senderPhone?: string;
  notes?: string;
  createdBy?: AuditActor;
  updatedBy?: AuditActor;
}

export interface DuePayment {
  id: string;
  customerId: string;
  amount: number;
  paymentMethod: Exclude<PaymentType, 'Due'>;
  date: string;
  note?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  totalPurchases: number;
  totalDue: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerProfile {
  uid: string;
  name: string;
  username?: string;
  phone: string;
  email: string;
  address?: string;
  role: 'customer';
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Processing'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export interface CustomerOrderItem {
  productId: string;
  productCode?: string;
  productName: string;
  brand: string;
  quantity: number;
  unitPrice: number;
  buyingPrice: number;
  lineTotal: number;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerUid?: string;
  customerAccountId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address?: string;
  customerIp?: string;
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
  items: CustomerOrderItem[];
  subtotal?: number;
  deliveryCharge?: number;
  total: number;
  status: OrderStatus;
  date: string;
  processedAt?: string;
  deliveredAt?: string;
  phoneConfirmed?: boolean;
  phoneConfirmedAt?: string;
  courierName?: string;
  saleId?: string;
  invoiceNumber?: string;
  stockDeducted?: boolean;
  createdBy?: AuditActor;
  updatedBy?: AuditActor;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscount?: number;
  expiresAt?: string;
  active: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseLineItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  supplierId?: string;
  productId: string;
  productName: string;
  supplierName: string;
  supplierPhone?: string;
  quantity: number;
  unitCost: number;
  items?: PurchaseLineItem[];
  totalCost: number;
  paidAmount?: number;
  dueAmount?: number;
  paymentMethod?: PaymentType;
  date: string;
  notes?: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address?: string;
  notes?: string;
  totalPurchased: number;
  totalPaid: number;
  totalDue: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierPayment {
  id: string;
  supplierId: string;
  supplierName: string;
  purchaseId?: string;
  amount: number;
  paymentMethod: Exclude<PaymentType, 'Due'>;
  date: string;
  note?: string;
}

export type ExpenseCategory = 'Shop Rent' | 'Salary' | 'Electricity' | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Shop Rent',
  'Salary',
  'Electricity',
  'Other',
];

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: Exclude<PaymentType, 'Due'>;
  note?: string;
  createdBy?: AuditActor;
  updatedBy?: AuditActor;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShopSettings {
  shopName: string;
  address: string;
  phone: string;
  whatsappNumber?: string;
  defaultDeliveryCharge?: number;
  insideDhakaDeliveryCharge?: number;
  outsideDhakaDeliveryCharge?: number;
  bkashNumber?: string;
  bkashType?: 'Personal' | 'Merchant' | 'Agent';
  nagadNumber?: string;
  nagadType?: 'Personal' | 'Merchant' | 'Agent';
  rocketNumber?: string;
  paymentConfig?: PaymentConfig;
  lowStockLimit: number;
  dailySalesTarget?: number;
  warrantyNote: string;
  adminPin?: string;
  allowedAdminEmails?: string[];
  logoUrl?: string;
  googlePlaceId?: string;
  googleMapVerified?: boolean;
  googleMapVerifiedAt?: string;
  orderSoundEnabled?: boolean;
}

export interface OrderNotificationItem {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  itemCount: number;
  date: string;
  read: boolean;
}

export type FeaturedIconKey =
  | 'ac'
  | 'power'
  | 'air-fryer'
  | 'drone'
  | 'gimbal'
  | 'tablet'
  | 'tv'
  | 'fridge'
  | 'mobile'
  | 'mobile-acc'
  | 'bp-monitor'
  | 'wifi-camera'
  | 'trimmer'
  | 'smart-watch'
  | 'earbuds'
  | 'torch'
  | 'laptop'
  | 'desktop'
  | 'laptop-acc'
  | 'comp-acc'
  | 'networking'
  | 'storage'
  | 'other';

export interface HomeFeaturedCategoryItem {
  id: string;
  label: string;
  iconKey: FeaturedIconKey;
  imageUrl?: string;
  badge?: string;
  coreCategory?: ProductCategory;
  keywords?: string[];
  visible?: boolean;
}

export interface HomeQuickActionItem {
  id: 'laptop-finder' | 'complain' | 'servicing';
  title: string;
  subtitle: string;
  visible: boolean;
}

export interface HomeTopCategoryItem {
  id: string;
  label: string;
  coreCategory?: 'All' | ProductCategory;
  featuredTag?: string;
  featuredTags?: string[];
  searchKeyword?: string;
  visible?: boolean;
}

export interface HomeSectionVisibility {
  topCategoryBar?: boolean;
  hero?: boolean;
  trustStrip?: boolean;
  marquee?: boolean;
  quickActions?: boolean;
  festivalBanner?: boolean;
  featuredCategories?: boolean;
  storeBanner?: boolean;
  featuredProducts?: boolean;
  shopByBrand?: boolean;
  budgetSection?: boolean;
  happyCustomers?: boolean;
  locations?: boolean;
  blog?: boolean;
  googleMap?: boolean;
  socialLinks?: boolean;
  whatsappWidget?: boolean;
  warrantyPopup?: boolean;
  footer?: boolean;
}

export interface HomeTrustHighlightItem {
  id: string;
  title: string;
  subtitle: string;
  action?: 'none' | 'servicing';
}

export interface HomeBudgetTierItem {
  id: string;
  label: string;
  min: number;
  max: number | null;
}

export interface HomeWarrantyPopupConfig {
  enabled?: boolean;
  topText?: string;
  highlightText?: string;
  bottomText?: string;
  targetCategory?: 'All' | ProductCategory;
  imageUrl?: string;
}

export interface HomeCustomerPhoto {
  id: string;
  imageUrl: string;
  caption?: string;
  customerName?: string;
  productName?: string;
}

export interface HomeLocationLine {
  id: string;
  label?: string;
  phone: string;
  whatsappNumber?: string;
}

export interface HomeLocationBranch {
  id: string;
  title: string;
  address: string;
  hours: string;
  imageUrl?: string;
  lat?: number;
  lng?: number;
  googleMapsUrl?: string;
  phone: string;
  whatsappNumber?: string;
  extraLines?: HomeLocationLine[];
}

export interface HomeBlogPost {
  id: string;
  title: string;
  summary: string;
  content: string;
  category?: string;
  imageUrl?: string;
  date: string;
  published: boolean;
}

export interface HomeFooterConfig {
  supportTitle?: string;
  supportHours?: string;
  categoriesTitle?: string;
  warrantyTitle?: string;
  copyrightText?: string;
  tagline?: string;
  socialTitle?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
}

export interface HomeWhatsAppConfig {
  subtitle?: string;
  greeting?: string;
  hoursText?: string;
  quickTopics?: string[];
}

export interface HomeBannerSlide {
  id: string;
  eyebrow: string;
  headline: string;
  highlight: string;
  subtext: string;
  cta: string;
  category: 'All' | ProductCategory;
  imageUrl?: string;
  fullImage?: boolean;
  youtubeUrl?: string;
}

export interface HomeTopBrandLogoItem {
  id: string;
  name: string;
  logoUrl?: string;
}

export interface HomeServicingHeroSlide {
  id: string;
  headlineTop: string;
  headlineAccent: string;
  headlineBottom: string;
  brandNote: string;
  imageUrl?: string;
}

export interface HomeServicingBrandItem {
  id: string;
  name: string;
  logoUrl?: string;
  serviceLabel?: string;
}

export interface HomeServicingStepItem {
  id: string;
  title: string;
  description: string;
}

export interface HomeServicingFeaturedItem {
  id: string;
  title: string;
  startingPrice: number;
  imageUrl?: string;
  summary?: string;
}

export interface HomeServicingCenterConfig {
  heroSlides?: HomeServicingHeroSlide[];
  brands?: HomeServicingBrandItem[];
  formEyebrow?: string;
  formTitle?: string;
  submitButtonText?: string;
  stepsEyebrow?: string;
  stepsTitle?: string;
  steps?: HomeServicingStepItem[];
  featuredTitle?: string;
  featuredSubtitle?: string;
  featuredServices?: HomeServicingFeaturedItem[];
  deskTitle?: string;
  hoursText?: string;
  warrantyNote?: string;
  hotline?: string;
  whatsappNumber?: string;
  address?: string;
}

export interface HomePageConfig {
  topCategoryBar?: HomeTopCategoryItem[];
  slides: HomeBannerSlide[];
  heroAutoSlide?: boolean;
  heroIntervalMs?: number;
  promoLeft: {
    eyebrow: string;
    title: string;
    buttonText: string;
    imageUrl?: string;
  };
  promoRight: {
    title: string;
    subtitle: string;
    footerTag: string;
    category: 'All' | ProductCategory;
    imageUrl?: string;
  };
  marqueeText: string;
  quickActions?: HomeQuickActionItem[];
  festivalBanner: {
    eyebrow: string;
    title: string;
    mainText: string;
    buttonText: string;
    imageUrl?: string;
  };
  featuredSectionTitle: string;
  featuredSectionSubtitle: string;
  featuredCategoryAutoSlide?: boolean;
  featuredCategoryIntervalMs?: number;
  featuredCategories?: HomeFeaturedCategoryItem[];
  storeBanner: {
    title: string;
    subtitle: string;
    buttonText: string;
  };
  productsSectionTitle: string;
  productsSectionSubtitle?: string;
  featuredProductsMode?: 'all' | 'curated-first' | 'curated-only';
  featuredProductIds?: string[];
  featuredProductBadges?: Record<string, string>;
  featuredBrandOrder?: string[];
  trustHighlights?: HomeTrustHighlightItem[];
  shopByBrandTitle?: string;
  shopByBrandSubtitle?: string;
  topBrandLogos?: HomeTopBrandLogoItem[];
  budgetSectionTitle?: string;
  budgetCardCtaText?: string;
  budgetAutoSync?: boolean;
  budgetTiers?: HomeBudgetTierItem[];
  happyCustomersTitle?: string;
  happyCustomersFacebookLabel?: string;
  happyCustomersFacebookUrl?: string;
  customerPhotos?: HomeCustomerPhoto[];
  locationsSectionTitle?: string;
  locations?: HomeLocationBranch[];
  blogSectionTitle?: string;
  blogPosts?: HomeBlogPost[];
  mapSectionTitle?: string;
  footer?: HomeFooterConfig;
  whatsapp?: HomeWhatsAppConfig;
  warrantyPopupConfig?: HomeWarrantyPopupConfig;
  servicingCenter?: HomeServicingCenterConfig;
  sectionVisibility?: HomeSectionVisibility;
}

export interface PageSeoOverride {
  id: string;
  label: string;
  path: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyword?: string;
  slug?: string;
}

export interface SeoRedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301;
  active: boolean;
  createdAt: string;
}

export interface SiteSeoConfig {
  siteName?: string;
  tagline?: string;
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string;
  faviconUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  robotsIndex: boolean;
  robotsTxt?: string;
  sitemapLastGeneratedAt?: string;
  sitemapUrlCount?: number;
  enableProductSchema?: boolean;
  enableLocalBusinessSchema?: boolean;
  schemaOpeningHours?: string;
  siteUrl?: string;
  googleAnalyticsId?: string;
  googleSearchConsoleCode?: string;
  facebookPixelId?: string;
  enableGa4?: boolean;
  enableFbPixel?: boolean;
  pageSeoOverrides?: Record<string, PageSeoOverride>;
  redirects?: SeoRedirectRule[];
}

export interface StoreState {
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  duePayments: DuePayment[];
  purchases: Purchase[];
  suppliers?: Supplier[];
  supplierPayments?: SupplierPayment[];
  customerOrders?: CustomerOrder[];
  combos?: ComboOffer[];
  coupons?: Coupon[];
  brands?: BrandItem[];
  reviews?: ReviewRecord[];
  questions?: QuestionRecord[];
  stockRequests?: StockRequest[];
  expenses?: Expense[];
  settings: ShopSettings;
  homePage?: HomePageConfig;
  siteSeo?: SiteSeoConfig;
}

export type SocialChannelId =
  | 'whatsapp'
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'tiktok'
  | 'telegram'
  | 'website';

export type SocialConversationStatus = 'open' | 'resolved' | 'archived';

export type SocialMessageDirection = 'incoming' | 'outgoing';

export type SocialMessageDelivery =
  | 'received'
  | 'sent_api'
  | 'manual_link'
  | 'failed';

export type SocialAiLanguage = 'auto' | 'bangla' | 'english';
export type SocialAiTone = 'friendly' | 'professional' | 'concise';

export interface SocialAiAutoReplyConfig {
  enabled: boolean;
  channels: Partial<Record<SocialChannelId, boolean>>;
  replyLanguage: SocialAiLanguage;
  tone: SocialAiTone;
  shopKnowledge: string;
  updatedAt: string | null;
}

export interface SocialInboxMessage {
  id: string;
  direction: SocialMessageDirection;
  text: string;
  senderName: string;
  timestamp: string;
  delivery: SocialMessageDelivery;
  isAiGenerated?: boolean;
  externalId?: string;
  errorNote?: string;
}

export interface SocialConversation {
  id: string;
  channel: SocialChannelId;
  customerName: string;
  customerHandle: string;
  externalUserId?: string;
  source?: 'webhook' | 'widget' | 'manual';
  status: SocialConversationStatus;
  unreadCount: number;
  lastMessageText: string;
  lastMessageAt: string;
  notes?: string;
  messages: SocialInboxMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface SocialChannelLinks {
  whatsappNumber?: string;
  facebookPageUrl?: string;
  messengerUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  tiktokUrl?: string;
  telegramUsername?: string;
}

export interface SocialChannelPublicStatus {
  links: SocialChannelLinks;
  whatsappApi: {
    configured: boolean;
    phoneNumberIdMasked: string;
    hasAccessToken: boolean;
    source: 'env' | 'runtime' | 'none';
  };
  metaApi: {
    configured: boolean;
    pageIdMasked: string;
    igAccountIdMasked: string;
    hasPageAccessToken: boolean;
    hasVerifyToken: boolean;
    hasAppSecret: boolean;
    source: 'env' | 'runtime' | 'none';
  };
  telegramApi: {
    configured: boolean;
    enabled: boolean;
  };
  aiConfig: SocialAiAutoReplyConfig;
  aiAvailable: boolean;
  webhookPath: string;
  updatedAt: string | null;
}
