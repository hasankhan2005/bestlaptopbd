import {
  BrandItem,
  ComboOffer,
  Coupon,
  HomeBudgetTierItem,
  HomeCustomerPhoto,
  HomeFeaturedCategoryItem,
  HomeLocationBranch,
  HomePageConfig,
  HomeServicingCenterConfig,
  HomeTopBrandLogoItem,
  HomeTopCategoryItem,
  HomeTrustHighlightItem,
  HomeWarrantyPopupConfig,
  PaymentConfig,
  ProductCategory,
  SiteSeoConfig,
  StoreState,
} from '../types/store';
import { ensureSequentialProductCodes } from '../utils/productId';
import seedProductsRaw from './seedProducts.json';

export function createDefaultPaymentConfig(legacy?: {
  bkashNumber?: string;
  bkashType?: 'Personal' | 'Merchant' | 'Agent';
  nagadNumber?: string;
  nagadType?: 'Personal' | 'Merchant' | 'Agent';
  rocketNumber?: string;
}): PaymentConfig {
  return {
    methods: {
      cod: true,
      bKash: true,
      nagad: true,
      rocket: true,
      card: true,
    },
    accounts: {
      bKash: {
        accountNumber: legacy?.bkashNumber ?? '01711-000000',
        accountType: legacy?.bkashType === 'Merchant' ? 'Merchant' : 'Personal',
        instructions:
          'Send Money / Payment to our bKash number above, then enter your TrxID and sender mobile number.',
      },
      Nagad: {
        accountNumber: legacy?.nagadNumber ?? '01711-000000',
        accountType: legacy?.nagadType === 'Merchant' ? 'Merchant' : 'Personal',
        instructions:
          'Send Money / Payment to our Nagad number above, then enter your TrxID and sender mobile number.',
      },
      Rocket: {
        accountNumber: legacy?.rocketNumber ?? '',
        accountType: 'Personal',
        instructions:
          'Send Money to our Rocket number above, then enter your TrxID and sender mobile number.',
      },
    },
    advancePayment: {
      enabled: true,
      type: 'fixed',
      value: 1020,
    },
    gatewayConnected: true,
  };
}

export function createDefaultBrands(): BrandItem[] {
  const now = new Date().toISOString();
  const defaults: Array<{ id: string; name: string; origin: string }> = [
    { id: 'brand_asus', name: 'ASUS', origin: 'Taiwan' },
    { id: 'brand_lenovo', name: 'Lenovo', origin: 'China / Global' },
    { id: 'brand_hp', name: 'HP', origin: 'USA' },
    { id: 'brand_dell', name: 'Dell', origin: 'USA' },
    { id: 'brand_acer', name: 'Acer', origin: 'Taiwan' },
    { id: 'brand_apple', name: 'Apple', origin: 'USA' },
    { id: 'brand_msi', name: 'MSI', origin: 'Taiwan' },
    { id: 'brand_amd', name: 'AMD', origin: 'USA' },
    { id: 'brand_intel', name: 'Intel', origin: 'USA' },
    { id: 'brand_logitech', name: 'Logitech', origin: 'Switzerland' },
    { id: 'brand_samsung', name: 'Samsung', origin: 'South Korea' },
    { id: 'brand_tp_link', name: 'TP-Link', origin: 'Global' },
    { id: 'brand_ugreen', name: 'Ugreen', origin: 'Global' },
    { id: 'brand_havit', name: 'Havit', origin: 'Global' },
    { id: 'brand_apc', name: 'APC', origin: 'USA' },
  ];
  return defaults.map((b) => ({
    ...b,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));
}

export function createDefaultTopCategoryBar(): HomeTopCategoryItem[] {
  return [
    { id: 'top_appliance', label: 'Appliance', featuredTags: ['AC', 'Air Fryer', 'Fridge', 'TV'], visible: true },
    { id: 'top_desktop', label: 'Desktop', coreCategory: 'Desktop & Components', visible: true },
    { id: 'top_laptop', label: 'Laptop', coreCategory: 'Laptops', visible: true },
    { id: 'top_component', label: 'Component', coreCategory: 'Desktop & Components', visible: true },
    { id: 'top_monitor', label: 'Monitor', coreCategory: 'All', searchKeyword: 'Monitor', visible: true },
    { id: 'top_power', label: 'Power', featuredTag: 'Portable Power Station', visible: true },
    { id: 'top_phone', label: 'Phone', featuredTags: ['Mobile Phone', 'Mobile Accessories'], visible: true },
    { id: 'top_tablet', label: 'Tablet', featuredTag: 'Tablet PC', visible: true },
    { id: 'top_office', label: 'Office Equipment', coreCategory: 'Computer Accessories', visible: true },
    { id: 'top_camera', label: 'Camera', featuredTags: ['Wifi Camera', 'Gimbal', 'Drone'], visible: true },
    { id: 'top_security', label: 'Security', featuredTag: 'Wifi Camera', visible: true },
    { id: 'top_networking', label: 'Networking', coreCategory: 'Networking', visible: true },
    { id: 'top_software', label: 'Software', coreCategory: 'Other', visible: true },
    { id: 'top_storage', label: 'Server & Storage', coreCategory: 'Storage', visible: true },
    { id: 'top_accessories', label: 'Accessories', coreCategory: 'Accessories', visible: true },
    { id: 'top_gadget', label: 'Gadget', featuredTags: ['Smart Watch', 'Earbuds', 'Drone', 'Gimbal', 'Torch Light'], visible: true },
    { id: 'top_gaming', label: 'Gaming', coreCategory: 'Laptops', visible: true },
    { id: 'top_lifestyle', label: 'Lifestyle', featuredTags: ['Trimmer', 'Blood Pressure Monitor', 'Torch Light', 'Air Fryer'], visible: true },
  ];
}

export function createDefaultFeaturedCategories(): HomeFeaturedCategoryItem[] {
  return [
    { id: 'AC', label: 'AC', iconKey: 'ac', keywords: ['ac', 'air conditioner', 'inverter'], visible: true },
    { id: 'Portable Power Station', label: 'Portable Power Station', iconKey: 'power', keywords: ['power station', 'ups', 'battery'], visible: true },
    { id: 'Air Fryer', label: 'Air Fryer', iconKey: 'air-fryer', keywords: ['air fryer', 'fryer'], visible: true },
    { id: 'Drone', label: 'Drone', iconKey: 'drone', keywords: ['drone', 'dji'], visible: true },
    { id: 'Gimbal', label: 'Gimbal', iconKey: 'gimbal', keywords: ['gimbal', 'stabilizer'], visible: true },
    { id: 'Tablet PC', label: 'Tablet PC', iconKey: 'tablet', badge: 'WINTER FESTIVAL', keywords: ['tablet', 'ipad', 'tab'], visible: true },
    { id: 'TV', label: 'TV', iconKey: 'tv', keywords: ['tv', 'television', 'smart tv'], visible: true },
    { id: 'Fridge', label: 'Fridge', iconKey: 'fridge', keywords: ['fridge', 'refrigerator'], visible: true },
    { id: 'Mobile Phone', label: 'Mobile Phone', iconKey: 'mobile', keywords: ['mobile', 'phone', 'smartphone'], visible: true },
    { id: 'Mobile Accessories', label: 'Mobile Accessories', iconKey: 'mobile-acc', keywords: ['charger', 'cable', 'powerbank', 'mobile'], visible: true },
    { id: 'Blood Pressure Monitor', label: 'Blood Pressure Monitor', iconKey: 'bp-monitor', keywords: ['blood pressure', 'bp', 'monitor'], visible: true },
    { id: 'Wifi Camera', label: 'Wifi Camera', iconKey: 'wifi-camera', keywords: ['wifi camera', 'camera', 'cctv'], visible: true },
    { id: 'Trimmer', label: 'Trimmer', iconKey: 'trimmer', keywords: ['trimmer', 'shaver'], visible: true },
    { id: 'Smart Watch', label: 'Smart Watch', iconKey: 'smart-watch', keywords: ['smart watch', 'watch'], visible: true },
    { id: 'Earbuds', label: 'Earbuds', iconKey: 'earbuds', keywords: ['earbuds', 'tws', 'headphone', 'audio'], visible: true },
    { id: 'Torch Light', label: 'Torch Light', iconKey: 'torch', keywords: ['torch', 'flashlight', 'light'], visible: true },
    { id: 'Laptops', label: 'Laptops', iconKey: 'laptop', coreCategory: 'Laptops', visible: true },
    { id: 'Accessories', label: 'Accessories', iconKey: 'laptop-acc', coreCategory: 'Accessories', visible: true },
    { id: 'Desktop & Components', label: 'Desktop & PC', iconKey: 'desktop', coreCategory: 'Desktop & Components', visible: true },
    { id: 'Laptop Accessories', label: 'Laptop Accessories', iconKey: 'laptop-acc', coreCategory: 'Laptop Accessories', visible: true },
    { id: 'Computer Accessories', label: 'Computer Accessories', iconKey: 'comp-acc', coreCategory: 'Computer Accessories', visible: true },
    { id: 'Networking', label: 'Wi-Fi & Router', iconKey: 'networking', coreCategory: 'Networking', visible: true },
    { id: 'Storage', label: 'SSD & Storage', iconKey: 'storage', coreCategory: 'Storage', visible: true },
  ];
}

export function createDefaultCustomerPhotos(): HomeCustomerPhoto[] {
  return [
    {
      id: 'cust_photo_1',
      imageUrl: '/src/assets/images/customer_showroom_bag_1797414130924.jpg',
      customerName: 'Rashedul & Tariqul',
      productName: 'HP Pavilion Laptop & Carry Backpack',
      caption: 'Picked up their new HP laptop & official backpack at Multiplan Showroom.',
    },
    {
      id: 'cust_photo_2',
      imageUrl: '/src/assets/images/customer_student_backpack_1797414131914.jpg',
      customerName: 'Farhana Akter',
      productName: 'Student Ultrabook Bundle',
      caption: 'University laptop delivery with official brand warranty card.',
    },
    {
      id: 'cust_photo_3',
      imageUrl: '/src/assets/images/customer_group_laptop_1797414131764.jpg',
      customerName: 'Team DevCraft BD',
      productName: 'ASUS & HP Business Series',
      caption: 'Software team unboxing their new ultrabooks at Best Laptop BD showroom.',
    },
    {
      id: 'cust_photo_4',
      imageUrl: '/src/assets/images/customer_ultrabook_silver_1797414132544.jpg',
      customerName: 'Nafis Ahmed',
      productName: 'HP ProBook Core i5',
      caption: 'Verified showroom purchase with instant SSD & RAM check.',
    },
    {
      id: 'cust_photo_5',
      imageUrl: '/src/assets/images/customer_corporate_handoff_1797414132551.jpg',
      customerName: 'Mehedi Hasan',
      productName: 'HP Pavilion x360 Touch',
      caption: 'Handover with full box, invoice & official warranty support.',
    },
  ];
}

export function createDefaultLocations(): HomeLocationBranch[] {
  return [
    {
      id: 'loc_multiplan',
      title: 'Multiplan Showroom',
      address: 'Shop 412, Level 4, Multiplan Center, New Elephant Road, Dhaka 1205',
      hours: '10:30 AM to 8:00 PM, Closed on Tuesday',
      imageUrl: '/src/assets/images/showroom_multiplan_interior_1797414131312.jpg',
      lat: 23.7393,
      lng: 90.3881,
      phone: '+880 1711-000000',
      whatsappNumber: '+880 1711-000000',
    },
    {
      id: 'loc_mirpur',
      title: 'Mirpur Showroom',
      address: '3rd Floor, Sajeda Mansion, beside Metro Rail Pillar 251, Mirpur 10, Dhaka 1216',
      hours: '11:00 AM to 9:00 PM, Open 7 days',
      imageUrl: '/assets/images/hero-laptop-collection.jpg',
      lat: 23.8069,
      lng: 90.3685,
      phone: '+880 1711-000010',
      whatsappNumber: '+880 1711-000010',
    },
    {
      id: 'loc_corporate',
      title: 'Head Office (Corporate & RMA)',
      address: 'Suite 412B, Level 4, 57/1 New Elephant Road, Dhaka 1205',
      hours: '10:00 AM to 8:00 PM',
      imageUrl: '/assets/images/hero-desk-laptop.jpg',
      lat: 23.7398,
      lng: 90.3888,
      phone: '+880 1711-000020',
      whatsappNumber: '+880 1711-000020',
      extraLines: [
        {
          id: 'line_b2b',
          label: 'B2B',
          phone: '+880 1711-000020',
          whatsappNumber: '+880 1711-000020',
        },
        {
          id: 'line_rma',
          label: 'RMA',
          phone: '+880 1711-000030',
          whatsappNumber: '+880 1711-000030',
        },
      ],
    },
  ];
}

export function createDefaultHomePageConfig(): HomePageConfig {
  return {
    topCategoryBar: createDefaultTopCategoryBar(),
    heroAutoSlide: true,
    heroIntervalMs: 5500,
    slides: [
      {
        id: 'season-sale',
        eyebrow: 'স্পেশাল অফার',
        headline: 'যেকোনো পণ্য কিনলেই পাচ্ছেন',
        highlight: '৩০,০০০৳ পর্যন্ত ডিসকাউন্ট ও ফ্রি হোম ডেলিভারি',
        subtext: 'অফিশিয়াল ওয়ারেন্টি সহ ASUS, Lenovo, HP ও Dell ল্যাপটপ এবং এক্সেসরিজ',
        cta: 'অফার দেখুন',
        category: 'All',
        imageUrl: '/assets/images/hero-desk-laptop.jpg',
      },
      {
        id: 'laptop-deals',
        eyebrow: 'অফিশিয়াল ওয়ারেন্টি ল্যাপটপ',
        headline: 'সেরা ল্যাপটপ কালেকশন ২০২৬',
        highlight: 'Core i5 / i7 ও Ryzen ল্যাপটপে আকর্ষণীয় অফার',
        subtext: '২ বছর পর্যন্ত অফিশিয়াল ব্র্যান্ড ওয়ারেন্টি এবং ক্যাশ, বিকাশ ও নগদে পেমেন্ট সুবিধা',
        cta: 'ল্যাপটপ দেখুন',
        category: 'Laptops',
        imageUrl: '/assets/images/hero-laptop-collection.jpg',
      },
      {
        id: 'desktop-offer',
        eyebrow: 'ডেস্কটপ ও গেমিং পিসি অফার',
        headline: 'কাস্টম ডেস্কটপ ও মনিটর ডিল',
        highlight: 'সর্বোচ্চ ৫০,০০০৳ পর্যন্ত মূল্যছাড়!',
        subtext: 'Intel ও AMD প্রসেসর, NVMe SSD, RAM ও গেমিং এক্সেসরিজের সেরা কালেকশন',
        cta: 'ডেস্কটপ দেখুন',
        category: 'Desktop & Components',
        imageUrl: '/assets/images/hero-gaming-pc.jpg',
      },
      {
        id: 'storage-networking',
        eyebrow: 'স্টোরেজ ও ওয়াই-ফাই রাউটার',
        headline: 'সুপারফাস্ট NVMe SSD ও রাউটার',
        highlight: 'পিসি ও ল্যাপটপ আপগ্রেডের সেরা সমাধান',
        subtext: 'Samsung, Kingston, TP-Link ও Logitech-এর আসল প্রোডাক্ট সেরা দামে',
        cta: 'স্টোরেজ দেখুন',
        category: 'Storage',
        imageUrl: '/assets/images/wifi-router.jpg',
      },
    ],
    promoLeft: {
      eyebrow: 'Best Laptop BD নিয়ে আপনার',
      title: 'অভিযোগ বা মতামত',
      buttonText: 'জানান এখানে',
      imageUrl: '/assets/images/hero-laptop-collection.jpg',
    },
    promoRight: {
      title: 'ডেস্কটপ অফার',
      subtitle: 'সর্বোচ্চ ৫০,০০০ টাকা মূল্যছাড়!',
      footerTag: 'সব ডেস্কটপ দেখুন',
      category: 'Desktop & Components',
      imageUrl: '/assets/images/hero-gaming-pc.jpg',
    },
    marqueeText:
      'Best Laptop BD — আমাদের শোরুম ও অনলাইন অর্ডার প্রতিদিন সকাল ১০টা থেকে রাত ৮টা পর্যন্ত খোলা। ১০০% অরিজিনাল ল্যাপটপ, ডেস্কটপ ও এক্সেসরিজ অফিশিয়াল ওয়ারেন্টি সহ সেরা দামে সারা বাংলাদেশে দ্রুত হোম ডেলিভারি!',
    quickActions: [
      {
        id: 'laptop-finder',
        title: 'Laptop Finder',
        subtitle: 'Find laptops within your budget',
        visible: true,
      },
      {
        id: 'complain',
        title: 'Raise a Complain',
        subtitle: 'Share feedback or report an issue',
        visible: true,
      },
      {
        id: 'servicing',
        title: 'Servicing Center',
        subtitle: 'Official warranty & repair support',
        visible: true,
      },
    ],
    festivalBanner: {
      eyebrow: 'Great Winter',
      title: 'FESTIVAL',
      mainText: 'শীঘ্রই আসিতেছে',
      buttonText: 'অফার দেখুন',
      imageUrl: '/assets/images/hero-desk-laptop.jpg',
    },
    featuredSectionTitle: 'Featured Category',
    featuredSectionSubtitle: 'Get Your Desired Product from Featured Category!',
    featuredCategoryAutoSlide: true,
    featuredCategoryIntervalMs: 3000,
    featuredCategories: createDefaultFeaturedCategories(),
    storeBanner: {
      title: 'Visit Best Laptop BD Showroom',
      subtitle: 'Visit Our Store & Get Your Desired IT Product!',
      buttonText: 'Find Our Store',
    },
    productsSectionTitle: 'Featured Products',
    productsSectionSubtitle: 'Authentic laptops, components, gadgets, and accessories',
    featuredProductsMode: 'all',
    featuredProductIds: ['prod_1', 'prod_2', 'prod_3', 'prod_4', 'prod_8', 'prod_9'],
    featuredProductBadges: {},
    servicingCenter: createDefaultServicingCenterConfig(),
    mapSectionTitle: 'Showroom Location',
    footer: {
      supportTitle: 'CUSTOMER SUPPORT',
      supportHours: '10 AM – 8 PM (Daily)',
      categoriesTitle: 'FEATURED & CORE CATEGORIES',
      warrantyTitle: 'WARRANTY & ORDER CART',
      copyrightText: '© 2026 Best Laptop BD · All Rights Reserved',
      tagline: 'Trusted Laptop & Tech Showroom in Bangladesh',
      socialTitle: 'Follow Us',
      facebookUrl: 'https://www.facebook.com',
      youtubeUrl: 'https://www.youtube.com',
      instagramUrl: 'https://www.instagram.com',
    },
    whatsapp: {
      subtitle: 'সরাসরি WhatsApp-এ যোগাযোগ করুন',
      greeting:
        'আসসালামু আলাইকুম! ল্যাপটপ, ডেস্কটপ বা যেকোনো পণ্যের দাম, স্টক ও অর্ডারের জন্য এখান থেকেই সরাসরি মেসেজ পাঠান — মেসেজটি সরাসরি আমাদের লিংক করা WhatsApp চ্যাটে চলে যাবে।',
      hoursText: 'প্রতিদিন সকাল ১০টা – রাত ৮টা',
      quickTopics: [
        'দাম ও স্টক জানতে চাই',
        'অর্ডার করতে চাই',
        'ওয়ারেন্টি ও সার্ভিসিং',
      ],
    },
    blogSectionTitle: 'Tech Guides & Store Blog',
    blogPosts: [],
    trustHighlights: createDefaultTrustHighlights(),
    featuredBrandOrder: [],
    shopByBrandTitle: 'Top Brands',
    shopByBrandSubtitle: '',
    topBrandLogos: createDefaultTopBrandLogos(),
    budgetSectionTitle: 'Your Budget',
    budgetCardCtaText: 'View laptops',
    budgetAutoSync: true,
    budgetTiers: createDefaultBudgetTiers(),
    happyCustomersTitle: 'Happy Customers',
    happyCustomersFacebookLabel: 'See all on Facebook',
    happyCustomersFacebookUrl: 'https://www.facebook.com',
    customerPhotos: createDefaultCustomerPhotos(),
    locationsSectionTitle: 'Our Locations',
    locations: createDefaultLocations(),
    warrantyPopupConfig: createDefaultWarrantyPopupConfig(),
    sectionVisibility: {
      topCategoryBar: true,
      hero: true,
      trustStrip: true,
      marquee: true,
      quickActions: true,
      festivalBanner: true,
      featuredCategories: true,
      storeBanner: true,
      featuredProducts: true,
      shopByBrand: true,
      budgetSection: true,
      happyCustomers: true,
      locations: false,
      blog: true,
      googleMap: true,
      socialLinks: true,
      whatsappWidget: true,
      warrantyPopup: true,
      footer: true,
    },
  };
}

export function createDefaultTrustHighlights(): HomeTrustHighlightItem[] {
  return [
    {
      id: 'trust_replacement',
      title: '15 Days',
      subtitle: 'Replacement',
      action: 'none',
    },
    {
      id: 'trust_warranty',
      title: '5 Years',
      subtitle: 'Servicing Warranty',
      action: 'servicing',
    },
    {
      id: 'trust_genuine',
      title: '100% Genuine',
      subtitle: 'Products',
      action: 'none',
    },
    {
      id: 'trust_delivery',
      title: 'Home Delivery',
      subtitle: 'All Over Bangladesh',
      action: 'none',
    },
  ];
}

export function createDefaultTopBrandLogos(): HomeTopBrandLogoItem[] {
  return [
    { id: 'brand-hp', name: 'HP', logoUrl: '' },
    { id: 'brand-lenovo', name: 'Lenovo', logoUrl: '' },
    { id: 'brand-dell', name: 'Dell', logoUrl: '' },
    { id: 'brand-microsoft', name: 'Microsoft', logoUrl: '' },
    { id: 'brand-asus', name: 'ASUS', logoUrl: '' },
    { id: 'brand-acer', name: 'Acer', logoUrl: '' },
    { id: 'brand-msi', name: 'MSI', logoUrl: '' },
  ];
}

export function createDefaultBudgetTiers(): HomeBudgetTierItem[] {
  return [
    { id: 'under-20k', label: 'Under ৳20,000', min: 0, max: 20000 },
    { id: '20k-30k', label: '৳20,000 to ৳30,000', min: 20000, max: 30000 },
    { id: '30k-40k', label: '৳30,000 to ৳40,000', min: 30000, max: 40000 },
    { id: '40k-50k', label: '৳40,000 to ৳50,000', min: 40000, max: 50000 },
    { id: '50k-70k', label: '৳50,000 to ৳70,000', min: 50000, max: 70000 },
    { id: 'above-70k', label: 'Above ৳70,000', min: 70000, max: null },
  ];
}

export function createDefaultWarrantyPopupConfig(): HomeWarrantyPopupConfig {
  return {
    enabled: true,
    topText: 'প্রতিটি ল্যাপটপে',
    highlightText: '১ বছরের',
    bottomText: 'রিপ্লেসমেন্ট ওয়ারেন্টি',
    targetCategory: 'Laptops',
    imageUrl: '',
  };
}

export function createDefaultServicingCenterConfig(): HomeServicingCenterConfig {
  return {
    heroSlides: [
      {
        id: 'reliable-repair',
        headlineTop: 'ল্যাপটপ ও ডিভাইসের প্রতিটি',
        headlineAccent: 'সমস্যার',
        headlineBottom: 'নির্ভরযোগ্য সমাধান',
        brandNote: 'এখন বেস্ট ল্যাপটপ বিডি-তে',
        imageUrl: '',
      },
      {
        id: 'laptop-chip-level',
        headlineTop: 'অভিজ্ঞ ইঞ্জিনিয়ার দ্বারা',
        headlineAccent: 'ল্যাপটপ ও মাদারবোর্ড',
        headlineBottom: 'চিপ-লেভেল রিপেয়ার',
        brandNote: '১০০% জেনুইন পার্টস ও সার্ভিস ওয়ারেন্টি',
        imageUrl: '',
      },
      {
        id: 'desktop-upgrade',
        headlineTop: 'ডেস্কটপ, মনিটর ও পিসি',
        headlineAccent: 'ডায়াগনস্টিক ও আপগ্রেড',
        headlineBottom: 'সার্ভিস দ্রুত ডেলিভারিতে',
        brandNote: 'SSD, RAM ও Thermal Cooling চেকআপ',
        imageUrl: '',
      },
      {
        id: 'display-printer',
        headlineTop: 'মনিটর, প্রিন্টার ও প্রজেক্টর',
        headlineAccent: 'অথরাইজড',
        headlineBottom: 'টেকনিক্যাল সার্ভিসিং সাপোর্ট',
        brandNote: 'সকাল ১০:৩০ থেকে রাত ৮:০০ (মঙ্গলবার ব্যতীত)',
        imageUrl: '',
      },
    ],
    brands: [
      { id: 'srv-brand-hp', name: 'HP', logoUrl: '', serviceLabel: 'HP Laptop Service' },
      { id: 'srv-brand-lenovo', name: 'Lenovo', logoUrl: '', serviceLabel: 'Lenovo Laptop Service' },
      { id: 'srv-brand-dell', name: 'Dell', logoUrl: '', serviceLabel: 'Dell Laptop Service' },
      { id: 'srv-brand-microsoft', name: 'Microsoft', logoUrl: '', serviceLabel: 'Microsoft Laptop Service' },
      { id: 'srv-brand-asus', name: 'ASUS', logoUrl: '', serviceLabel: 'ASUS Laptop Service' },
      { id: 'srv-brand-acer', name: 'Acer', logoUrl: '', serviceLabel: 'Acer Laptop Service' },
      { id: 'srv-brand-msi', name: 'MSI', logoUrl: '', serviceLabel: 'MSI Laptop Service' },
    ],
    formEyebrow: 'Fill The Form',
    formTitle: 'Get Help From Experts',
    submitButtonText: 'Submit Your Request',
    stepsEyebrow: 'Get Served',
    stepsTitle: 'Follow These Simple Steps',
    steps: [
      {
        id: 'step-1',
        title: 'Describe Your Issue',
        description:
          'Share the details of the problem you are experiencing, either online or in-person at our service center.',
      },
      {
        id: 'step-2',
        title: 'Get a Quote',
        description:
          'We will provide you with a detailed service plan and transparent cost estimate, either over the phone or in-person.',
      },
      {
        id: 'step-3',
        title: 'Approve the Service Plan',
        description:
          'Review and approve the proposed service plan and cost estimate before any repair work begins.',
      },
      {
        id: 'step-4',
        title: 'Send or Bring Your Device',
        description:
          'Securely send your device to us via courier or bring it directly to our Multiplan Center service desk.',
      },
      {
        id: 'step-5',
        title: 'Get Your Device Back',
        description:
          'Once repaired and quality-tested, we will swiftly return your device to you, or you can pick it up from our service center.',
      },
    ],
    featuredTitle: 'Featured Services',
    featuredSubtitle: 'Get your Tech product repair services from Experts!',
    featuredServices: [
      {
        id: 'desktop-service',
        title: 'Desktop Service',
        startingPrice: 500,
        imageUrl: '',
        summary: 'Motherboard, GPU, PSU diagnostics & custom PC assembly',
      },
      {
        id: 'laptop-service',
        title: 'Laptop Service',
        startingPrice: 1000,
        imageUrl: '',
        summary: 'Chip-level repair, display, keyboard, hinge & battery care',
      },
      {
        id: 'printer-service',
        title: 'Printer Service',
        startingPrice: 500,
        imageUrl: '',
        summary: 'Laser & inkjet roller, cartridge head & paper feed repair',
      },
      {
        id: 'monitor-service',
        title: 'Monitor Service',
        startingPrice: 1000,
        imageUrl: '',
        summary: 'Backlight, power board, HDMI/DP port & panel servicing',
      },
      {
        id: 'projector-service',
        title: 'Projector Service',
        startingPrice: 1500,
        imageUrl: '',
        summary: 'Optical lens alignment, DMD chip, lamp & cooling service',
      },
      {
        id: 'mobile-repair-service',
        title: 'Mobile Repair Service',
        startingPrice: 500,
        imageUrl: '',
        summary: 'Charging IC, display glass, battery & board-level repair',
      },
    ],
    deskTitle: '',
    hoursText: '10:30 AM – 8:00 PM (Closed Tuesday)',
    warrantyNote: '',
    hotline: '',
    whatsappNumber: '',
    address: '',
  };
}

export function createDefaultSiteSeoConfig(): SiteSeoConfig {
  return {
    siteName: 'Best Laptop BD',
    tagline: 'Authentic Laptops & Computer Accessories in Bangladesh',
    metaTitle: 'Best Laptop BD — Authentic Laptops & Computer Shop',
    metaDescription:
      'Shop authentic ASUS, Lenovo, HP, Dell laptops, NVMe SSDs, routers, and computer accessories at Best Laptop BD with official warranty in Bangladesh.',
    metaKeywords:
      'Best Laptop BD, Laptop price in Bangladesh, ASUS laptop, Lenovo laptop, HP laptop, NVMe SSD, Computer Accessories Dhaka',
    ogTitle: 'Best Laptop BD — Authentic Laptops & Computer Shop',
    ogDescription:
      'Shop authentic ASUS, Lenovo, HP, Dell laptops, NVMe SSDs, routers, and computer accessories at Best Laptop BD with official warranty in Bangladesh.',
    robotsIndex: true,
    enableProductSchema: true,
    enableLocalBusinessSchema: true,
    schemaOpeningHours: 'Mo-Su 10:00-20:00',
    siteUrl: 'https://bestlaptopbd.com',
    googleAnalyticsId: '',
    googleSearchConsoleCode: '',
    facebookPixelId: '',
    enableGa4: false,
    enableFbPixel: false,
    pageSeoOverrides: {},
    redirects: [],
  };
}

export function createDefaultCoupons(): Coupon[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'SAVE500',
      code: 'SAVE500',
      discountType: 'fixed',
      discountValue: 500,
      minOrderAmount: 2000,
      active: true,
      description: 'Flat ৳500 instant discount on orders above ৳2,000',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'WELCOME500',
      code: 'WELCOME500',
      discountType: 'fixed',
      discountValue: 500,
      minOrderAmount: 1000,
      active: true,
      description: 'Welcome gift voucher (৳500 off)',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createDefaultCombos(): ComboOffer[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'combo_asus_starter',
      title: 'ASUS VivoBook 15 Essential Work & Carry Bundle',
      laptopProductId: 'prod_1',
      accessoryItems: [
        { productId: 'prod_11', quantity: 1 },
        { productId: 'prod_5', quantity: 1 },
      ],
      comboPrice: 69500,
      badge: 'Best Seller Bundle',
      description: 'Includes ASUS VivoBook 15 Laptop, Water-Resistant Backpack & Logitech Silent Wireless Mouse.',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'combo_lenovo_pro',
      title: 'Lenovo IdeaPad Slim 3 Productivity & Dock Combo',
      laptopProductId: 'prod_2',
      accessoryItems: [
        { productId: 'prod_7', quantity: 1 },
        { productId: 'prod_5', quantity: 1 },
      ],
      comboPrice: 67200,
      badge: 'Office Saver',
      description: 'Pair Lenovo IdeaPad Slim 3 with Ugreen 6-in-1 USB-C Hub and Logitech Wireless Mouse.',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function daysAgoIso(daysAgo: number, hour = 14): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 25, 0, 0);
  return d.toISOString();
}

export function createSeedData(): StoreState {
  const nowIso = new Date().toISOString();

  const products = ensureSequentialProductCodes(
    seedProductsRaw.map((item) => {
      const { createdDaysAgo, updatedDaysAgo, serialNumber: _sn, ...rest } = item as typeof item & {
        serialNumber?: string;
      };
      return {
        ...rest,
        category: rest.category as ProductCategory,
        createdAt: daysAgoIso(createdDaysAgo ?? 7),
        updatedAt: daysAgoIso(updatedDaysAgo ?? 1),
      };
    })
  );

  const customers = [
    {
      id: 'cust_1',
      name: 'Tariqul Islam',
      phone: '01715-442211',
      address: 'Dhanmondi, Dhaka',
      totalPurchases: 69050,
      totalDue: 0,
      createdAt: daysAgoIso(5),
      updatedAt: daysAgoIso(5),
    },
    {
      id: 'cust_2',
      name: 'Mehedi Hasan',
      phone: '01819-773344',
      address: 'Mirpur-10, Dhaka',
      totalPurchases: 13750,
      totalDue: 5750,
      createdAt: daysAgoIso(2),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'cust_3',
      name: 'Nusrat Jahan',
      phone: '01911-665522',
      address: 'Uttara Sector 7, Dhaka',
      totalPurchases: 6700,
      totalDue: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const sales = [
    {
      id: 'sale_1',
      invoiceNumber: 'BLBD-SAMPLE-001',
      date: daysAgoIso(5, 16),
      customerId: 'cust_1',
      customerName: 'Tariqul Islam',
      customerPhone: '01715-442211',
      items: [
        {
          productId: 'prod_1',
          productName: 'ASUS VivoBook 15 X1504ZA (Core i5 12th Gen, 8GB/512GB)',
          brand: 'ASUS',
          warrantyPeriod: '2 Years Official Warranty',
          quantity: 1,
          buyingPrice: 61500,
          sellingPrice: 67500,
          lineTotal: 67500,
        },
        {
          productId: 'prod_5',
          productName: 'Logitech M331 Silent Plus Wireless Mouse',
          brand: 'Logitech',
          warrantyPeriod: '1 Year Warranty',
          quantity: 1,
          buyingPrice: 1180,
          sellingPrice: 1550,
          lineTotal: 1550,
        },
      ],
      subtotal: 69050,
      discount: 0,
      total: 69050,
      paidAmount: 69050,
      dueAmount: 0,
      profit: 6370,
      paymentType: 'bKash' as const,
      notes: 'Full payment received via bKash',
    },
    {
      id: 'sale_2',
      invoiceNumber: 'BLBD-SAMPLE-002',
      date: daysAgoIso(2, 13),
      customerId: 'cust_2',
      customerName: 'Mehedi Hasan',
      customerPhone: '01819-773344',
      items: [
        {
          productId: 'prod_9',
          productName: 'Samsung 980 500GB PCIe 3.0 NVMe M.2 SSD',
          brand: 'Samsung',
          warrantyPeriod: '3 Years Official Warranty',
          quantity: 2,
          buyingPrice: 4300,
          sellingPrice: 5150,
          lineTotal: 10300,
        },
        {
          productId: 'prod_8',
          productName: 'TP-Link Archer C6 AC1200 Dual-Band Gigabit Wi-Fi Router',
          brand: 'TP-Link',
          warrantyPeriod: '1 Year Official Warranty',
          quantity: 1,
          buyingPrice: 2850,
          sellingPrice: 3450,
          lineTotal: 3450,
        },
      ],
      subtotal: 13750,
      discount: 0,
      total: 13750,
      paidAmount: 8000,
      dueAmount: 5750,
      profit: 2300,
      paymentType: 'Due' as const,
      notes: 'Paid ৳8,000 advance, remaining ৳5,750 due',
    },
    {
      id: 'sale_3',
      invoiceNumber: 'BLBD-SAMPLE-003',
      date: nowIso,
      customerId: 'cust_3',
      customerName: 'Nusrat Jahan',
      customerPhone: '01911-665522',
      items: [
        {
          productId: 'prod_7',
          productName: 'Ugreen 6-in-1 USB-C Multiport Hub (HDMI 4K + PD 100W)',
          brand: 'Ugreen',
          warrantyPeriod: '1 Year Replacement Warranty',
          quantity: 1,
          buyingPrice: 2350,
          sellingPrice: 2950,
          lineTotal: 2950,
        },
        {
          productId: 'prod_6',
          productName: 'Havit HV-F2056 Dual-Fan Laptop Cooling Pad',
          brand: 'Havit',
          warrantyPeriod: '6 Months Warranty',
          quantity: 1,
          buyingPrice: 950,
          sellingPrice: 1350,
          lineTotal: 1350,
        },
        {
          productId: 'prod_5',
          productName: 'Logitech M331 Silent Plus Wireless Mouse',
          brand: 'Logitech',
          warrantyPeriod: '1 Year Warranty',
          quantity: 2,
          buyingPrice: 1180,
          sellingPrice: 1550,
          lineTotal: 3100,
        },
      ],
      subtotal: 7400,
      discount: 700,
      total: 6700,
      paidAmount: 6700,
      dueAmount: 0,
      profit: 1040,
      paymentType: 'Cash' as const,
      notes: 'Discounted combo bundle',
    },
  ];

  const suppliers = [
    {
      id: 'sup_1',
      name: 'Global Brand Pvt. Ltd.',
      phone: '01711-889900',
      address: 'IDB Bhaban, Agargaon, Dhaka-1207',
      notes: 'Official ASUS & consumer laptop distributor',
      totalPurchased: 246000,
      totalPaid: 246000,
      totalDue: 0,
      createdAt: daysAgoIso(15, 10),
      updatedAt: daysAgoIso(7, 11),
    },
    {
      id: 'sup_2',
      name: 'Excel Technologies Ltd.',
      phone: '01811-223344',
      address: 'Multiplan Center, New Elephant Road, Dhaka-1205',
      notes: 'Networking & TP-Link distributor',
      totalPurchased: 28500,
      totalPaid: 28500,
      totalDue: 0,
      createdAt: daysAgoIso(12, 10),
      updatedAt: daysAgoIso(4, 15),
    },
  ];

  const purchases = [
    {
      id: 'pur_1',
      supplierId: 'sup_1',
      productId: 'prod_1',
      productName: 'ASUS VivoBook 15 X1504ZA (Core i5 12th Gen, 8GB/512GB)',
      supplierName: 'Global Brand Pvt. Ltd.',
      supplierPhone: '01711-889900',
      quantity: 4,
      unitCost: 61500,
      items: [
        {
          productId: 'prod_1',
          productName: 'ASUS VivoBook 15 X1504ZA (Core i5 12th Gen, 8GB/512GB)',
          quantity: 4,
          unitCost: 61500,
          lineTotal: 246000,
        },
      ],
      totalCost: 246000,
      paidAmount: 246000,
      dueAmount: 0,
      paymentMethod: 'Cash' as const,
      date: daysAgoIso(7, 11),
      notes: 'Challan #GB-9041, Dhaka Distributor',
    },
    {
      id: 'pur_2',
      supplierId: 'sup_2',
      productId: 'prod_8',
      productName: 'TP-Link Archer C6 AC1200 Dual-Band Gigabit Wi-Fi Router',
      supplierName: 'Excel Technologies Ltd.',
      supplierPhone: '01811-223344',
      quantity: 10,
      unitCost: 2850,
      items: [
        {
          productId: 'prod_8',
          productName: 'TP-Link Archer C6 AC1200 Dual-Band Gigabit Wi-Fi Router',
          quantity: 10,
          unitCost: 2850,
          lineTotal: 28500,
        },
      ],
      totalCost: 28500,
      paidAmount: 28500,
      dueAmount: 0,
      paymentMethod: 'bKash' as const,
      date: daysAgoIso(4, 15),
      notes: 'Monthly networking stock restock',
    },
  ];

  const settings = {
    shopName: 'Best Laptop BD',
    address: 'Shop 412, Level 4, Multiplan Center, New Elephant Road, Dhaka-1205',
    phone: '+880 1711-000000',
    defaultDeliveryCharge: 100,
    insideDhakaDeliveryCharge: 100,
    outsideDhakaDeliveryCharge: 150,
    bkashNumber: '01711-000000',
    bkashType: 'Personal' as const,
    nagadNumber: '01711-000000',
    nagadType: 'Personal' as const,
    rocketNumber: '',
    paymentConfig: createDefaultPaymentConfig({
      bkashNumber: '01711-000000',
      bkashType: 'Personal',
      nagadNumber: '01711-000000',
      nagadType: 'Personal',
      rocketNumber: '',
    }),
    lowStockLimit: 3,
    warrantyNote:
      'Warranty covers manufacturing defects only. Physical damage, burn, liquid spill, or removed warranty sticker voids warranty.',
    adminPin: '1234',
    allowedAdminEmails: ['hasankhan052005@gmail.com'],
  };

  return {
    products: products.map((p) => ({
      ...p,
      condition: 'Brand New' as const,
      discount: 0,
      isActive: true,
    })),
    sales,
    customers,
    duePayments: [],
    purchases,
    suppliers,
    supplierPayments: [],
    combos: createDefaultCombos(),
    coupons: createDefaultCoupons(),
    brands: createDefaultBrands(),
    reviews: [],
    expenses: [],
    settings,
    homePage: createDefaultHomePageConfig(),
    siteSeo: createDefaultSiteSeoConfig(),
  };
}
