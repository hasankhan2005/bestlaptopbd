import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  HelpCircle,
  History,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Play,
  Plus,
  Share2,
  ShoppingCart,
  ShieldCheck,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { NavTab, Product, ProductCategory } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, formatDateShort, getEffectiveProductPrice } from '../utils/format';
import { getProductPurchaseHistory } from '../utils/purchaseHistory';
import { buildProductShareUrl } from '../utils/productShare';
import { recordProductView } from '../utils/browsingHistory';
import {
  createMathChallenge,
  recordQuestionSubmission,
  validateQuestionSubmission,
} from '../utils/qaSpamGuard';
import { HardwareIllustration } from './HardwareIllustration';
import { OptimizedImage } from './OptimizedImage';
import { StockNotifyForm } from './StockNotifyForm';
import {
  CustomersAlsoViewedSection,
  RecentlyViewedRow,
} from './ProductRecommendations';
import { parseProductVideoSource } from '../utils/productMedia';

interface ProductDetailViewProps {
  productId: string;
  adminUnlocked?: boolean;
  onSelectProduct: (productId: string) => void;
  onBackToStorefront: (category?: 'All' | ProductCategory) => void;
  onNavigate: (tab: NavTab) => void;
}

interface SpecRow {
  label: string;
  value?: string;
}

interface SpecGroup {
  title: string;
  rows: SpecRow[];
}

export function ProductDetailView({
  productId,
  adminUnlocked = false,
  onSelectProduct,
  onBackToStorefront,
  onNavigate,
}: ProductDetailViewProps) {
  const {
    state,
    cart,
    isFirebaseAdmin,
    adminRole,
    addToCartWithQty,
    addComboToCart,
    addProductQuestion,
    addProductReview,
    notify,
  } = useStore();
  const {
    products,
    purchases = [],
    reviews: moderatedReviews = [],
    questions: moderatedQuestions = [],
    combos = [],
  } = state;

  const canViewAdminHistory =
    adminRole === 'owner' && Boolean(adminUnlocked || isFirebaseAdmin);
  const productPurchaseHistory = useMemo(
    () => (canViewAdminHistory ? getProductPurchaseHistory(productId, purchases) : []),
    [canViewAdminHistory, productId, purchases]
  );

  const product = products.find((p) => p.id === productId);

  const [qty, setQty] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [mediaTab, setMediaTab] = useState<'photo' | 'video'>('photo');
  const [zoomOriginClass, setZoomOriginClass] = useState('origin-center');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 2 | 3>(1);
  const [buyPopupOpen, setBuyPopupOpen] = useState(false);
  const [addedItemLabel, setAddedItemLabel] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [brokenGallery, setBrokenGallery] = useState<Record<number, boolean>>({});
  const [activeSection, setActiveSection] = useState<
    'spec' | 'desc' | 'questions' | 'reviews'
  >('spec');

  const [questionFormOpen, setQuestionFormOpen] = useState(false);
  const [qAuthor, setQAuthor] = useState('');
  const [qText, setQText] = useState('');
  const [qHoneypot, setQHoneypot] = useState('');
  const [qMathChallenge, setQMathChallenge] = useState(() => createMathChallenge());
  const [qMathAnswer, setQMathAnswer] = useState('');
  const [qFormOpenedAt, setQFormOpenedAt] = useState<number>(() => Date.now());
  const [qError, setQError] = useState('');
  const [qSubmittedNotice, setQSubmittedNotice] = useState(false);

  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [rAuthor, setRAuthor] = useState('');
  const [rRating, setRRating] = useState(5);
  const [rComment, setRComment] = useState('');

  const specRef = useRef<HTMLElement | null>(null);
  const descRef = useRef<HTMLElement | null>(null);
  const questionsRef = useRef<HTMLElement | null>(null);
  const reviewsRef = useRef<HTMLElement | null>(null);

  const gallery = useMemo(() => {
    if (!product) return [];
    const raw = [
      ...(product.imageUrl ? [product.imageUrl] : []),
      ...(product.galleryImages ?? []),
    ]
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(raw));
  }, [product]);

  const parsedVideo = useMemo(
    () => parseProductVideoSource(product?.videoUrl),
    [product?.videoUrl]
  );

  const computeOriginClass = (clientX: number, clientY: number, rect: DOMRect) => {
    const xRatio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
    const yRatio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    const col = xRatio < 0.33 ? 0 : xRatio > 0.66 ? 2 : 1;
    const row = yRatio < 0.33 ? 0 : yRatio > 0.66 ? 2 : 1;
    const grid = [
      ['origin-top-left', 'origin-top', 'origin-top-right'],
      ['origin-left', 'origin-center', 'origin-right'],
      ['origin-bottom-left', 'origin-bottom', 'origin-bottom-right'],
    ];
    return grid[row][col];
  };

  useEffect(() => {
    setActiveImageIdx(0);
    setMediaTab('photo');
    setZoomOriginClass('origin-center');
    setLightboxOpen(false);
    setLightboxZoom(1);
    setBuyPopupOpen(false);
    setAddedItemLabel(null);
    setLinkCopied(false);
    setBrokenGallery({});
    setQuestionFormOpen(false);
    setQError('');
    setQSubmittedNotice(false);
  }, [productId]);

  useEffect(() => {
    if (!product || (product.isActive === false && !isFirebaseAdmin)) return;
    recordProductView(product.id);
  }, [product, isFirebaseAdmin]);

  useEffect(() => {
    if (!buyPopupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBuyPopupOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [buyPopupOpen]);

  useEffect(() => {
    if (!lightboxOpen || gallery.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowRight') {
        setActiveImageIdx((prev) => (prev + 1) % gallery.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveImageIdx((prev) => (prev - 1 + gallery.length) % gallery.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, gallery.length]);

  const laptopCombos = useMemo(() => {
    if (!product || product.category !== 'Laptops') return [];
    return combos
      .filter((c) => c.active && c.laptopProductId === product.id)
      .map((combo) => {
        const items = combo.accessoryItems
          .map((acc) => ({
            quantity: Math.max(1, acc.quantity),
            product: products.find((p) => p.id === acc.productId && p.isActive !== false),
          }))
          .filter(
            (x): x is { quantity: number; product: Product } => Boolean(x.product)
          );
        if (items.length === 0) return null;
        const regularTotal =
          getEffectiveProductPrice(product) +
          items.reduce(
            (sum, it) => sum + getEffectiveProductPrice(it.product) * it.quantity,
            0
          );
        const savings = Math.max(0, regularTotal - combo.comboPrice);
        const outItem =
          product.stock < 1
            ? product.name
            : items.find((it) => it.product.stock < it.quantity)?.product.name ?? null;
        return { combo, items, regularTotal, savings, outItem };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [product, combos, products]);

  const similarProducts = useMemo(() => {
    if (!product) return [];
    const activeOthers = products.filter(
      (p) => p.id !== product.id && p.isActive !== false
    );
    const sameCat = activeOthers.filter((p) => p.category === product.category);
    const others = activeOthers.filter((p) => p.category !== product.category);
    return [...sameCat, ...others].slice(0, 5);
  }, [products, product]);

  const specGroups: SpecGroup[] = useMemo(() => {
    if (!product) return [];
    const groups: SpecGroup[] = [
      {
        title: 'General Info',
        rows: [
          { label: 'Brand', value: product.brand },
          { label: 'Category', value: product.category },
          { label: 'Type', value: product.subCategory },
          { label: 'Model', value: product.model },
          { label: 'Condition', value: product.condition || 'Brand New' },
        ],
      },
      {
        title: 'Processor',
        rows: [
          { label: 'Processor Details', value: product.processor },
        ],
      },
      {
        title: 'Display',
        rows: [
          { label: 'Display Size', value: product.displaySize },
          { label: 'Display Type', value: product.display },
          { label: 'Display Resolution', value: product.displayResolution },
        ],
      },
      {
        title: 'Memory',
        rows: [{ label: 'RAM', value: product.ram }],
      },
      {
        title: 'Storage',
        rows: [
          { label: 'SSD', value: product.ssd },
          { label: 'HDD', value: product.hdd },
        ],
      },
      {
        title: 'Graphics',
        rows: [{ label: 'Graphics Model & Memory', value: product.graphics }],
      },
      {
        title: 'Keyboard & Touchpad',
        rows: [{ label: 'Keyboard & TouchPad', value: product.keyboardTouchpad }],
      },
      {
        title: 'Camera & Audio',
        rows: [{ label: 'Webcam, Speaker & Audio', value: product.cameraAudio }],
      },
      {
        title: 'Ports & Slots',
        rows: [{ label: 'USB / HDMI / Audio Ports', value: product.portsSlots }],
      },
      {
        title: 'Network & Connectivity',
        rows: [{ label: 'Wi-Fi / Bluetooth / LAN', value: product.networkConnectivity }],
      },
      {
        title: 'Security & Software',
        rows: [
          { label: 'Security', value: product.security },
          { label: 'Operating System', value: product.operatingSystem },
        ],
      },
      {
        title: 'Power & Physical Specification',
        rows: [
          { label: 'Battery & Power Adapter', value: product.batteryPower },
          { label: 'Color, Dimensions & Weight', value: product.physicalSpecs },
        ],
      },
      {
        title: 'Warranty',
        rows: [
          { label: 'Warranty Details', value: product.warrantyPeriod },
        ],
      },
    ];

    return groups
      .map((g) => ({
        ...g,
        rows: g.rows.filter((r) => Boolean(r.value && r.value.trim())),
      }))
      .filter((g) => g.rows.length > 0);
  }, [product]);

  const reviews = useMemo(() => {
    if (!product) return [];
    const legacyApproved = (product.reviews ?? []).filter(
      (r) => r.status !== 'pending' && r.status !== 'rejected'
    );
    const cloudApproved = moderatedReviews.filter(
      (r) => r.productId === product.id && r.status === 'approved'
    );
    const seen = new Set<string>();
    return [...cloudApproved, ...legacyApproved].filter((r) => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  }, [product, moderatedReviews]);

  const questions = useMemo(() => {
    if (!product) return [];
    const cloudApproved = moderatedQuestions.filter(
      (q) => q.productId === product.id && q.status === 'approved'
    );
    const legacyQuestions = (product.questions ?? []).map((q) => ({
      ...q,
      answeredAt: undefined as string | undefined,
    }));
    const seen = new Set<string>();
    const combined = [...cloudApproved, ...legacyQuestions].filter((q) => {
      if (seen.has(q.id)) return false;
      seen.add(q.id);
      return true;
    });
    combined.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    return combined;
  }, [product, moderatedQuestions]);

  if (!product || (product.isActive === false && !isFirebaseAdmin)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <p className="text-base font-bold text-slate-900">
          {product ? 'This product is currently unavailable' : 'Product not found'}
        </p>
        <button
          type="button"
          onClick={() => onBackToStorefront('All')}
          className="px-4 py-2 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          Back to Storefront
        </button>
      </div>
    );
  }

  const isOut = product.stock === 0;
  const effectivePrice = getEffectiveProductPrice(product);
  const hasDiscount = (product.discount ?? 0) > 0;

  const scrollToSection = (
    tab: 'spec' | 'desc' | 'questions' | 'reviews',
    ref: React.RefObject<HTMLElement | null>
  ) => {
    setActiveSection(tab);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cartQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );

  const handleBuyNow = () => {
    if (product.stock <= 0) {
      addToCartWithQty(product, qty);
      return;
    }
    setAddedItemLabel(product.name);
    addToCartWithQty(product, qty);
    setBuyPopupOpen(true);
  };

  const handleAddCombo = (comboId: string, comboTitle: string) => {
    const ok = addComboToCart(comboId, 1);
    if (ok) {
      setAddedItemLabel(comboTitle);
      setBuyPopupOpen(true);
    }
  };

  const handleSwitchProduct = (id: string) => {
    setQty(1);
    setActiveImageIdx(0);
    setBrokenGallery({});
    onSelectProduct(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleQuestionForm = () => {
    setQuestionFormOpen((prev) => {
      const next = !prev;
      if (next) {
        setQFormOpenedAt(Date.now());
        setQMathChallenge(createMathChallenge());
        setQMathAnswer('');
        setQError('');
      }
      return next;
    });
  };

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    setQError('');

    const guard = validateQuestionSubmission({
      author: qAuthor,
      question: qText,
      honeypot: qHoneypot,
      formOpenedAt: qFormOpenedAt,
      mathExpected: qMathChallenge.answer,
      mathInput: qMathAnswer,
      productId: product.id,
    });
    if (!guard.ok) {
      setQError(guard.error);
      notify(guard.error, 'error');
      return;
    }

    const res = addProductQuestion(product.id, qAuthor, qText);
    if (!res.ok) {
      const msg = res.error || 'Could not submit your question.';
      setQError(msg);
      notify(msg, 'error');
      return;
    }

    recordQuestionSubmission(product.id, qText);
    setQAuthor('');
    setQText('');
    setQHoneypot('');
    setQMathAnswer('');
    setQuestionFormOpen(false);
    setQSubmittedNotice(true);
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rComment.trim()) {
      notify('Please write a review comment.', 'error');
      return;
    }
    addProductReview(product.id, rAuthor, rRating, rComment);
    setRAuthor('');
    setRRating(5);
    setRComment('');
    setReviewFormOpen(false);
  };

  const activePhoto =
    gallery.length > 0 && !brokenGallery[activeImageIdx]
      ? gallery[activeImageIdx] ?? gallery[0]
      : null;

  return (
    <div className="space-y-5">
      {/* Breadcrumb Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => onBackToStorefront('All')}
            className="hover:text-[#3749BB] font-medium cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <button
            type="button"
            onClick={() => onBackToStorefront(product.category)}
            className="hover:text-[#3749BB] font-medium cursor-pointer"
          >
            {product.category}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-slate-700 font-medium">{product.brand}</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-slate-900 font-semibold truncate max-w-[180px] sm:max-w-md">
            {product.name}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onBackToStorefront('All')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#3749BB] hover:underline whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Catalog</span>
        </button>
      </div>

      {/* Top Product Hero Overview Card (Star Tech PDP Style) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Gallery with Hover Zoom & Video Player */}
          <div className="lg:col-span-5 space-y-3">
            <div
              onMouseMove={(e) => {
                if (mediaTab !== 'photo' || !activePhoto) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setZoomOriginClass(computeOriginClass(e.clientX, e.clientY, rect));
              }}
              onMouseLeave={() => setZoomOriginClass('origin-center')}
              className="relative group bg-[#F8FAFC] border border-slate-200/90 rounded-xl aspect-[4/3] overflow-hidden flex items-center justify-center"
            >
              {mediaTab === 'video' && parsedVideo ? (
                parsedVideo.kind === 'youtube' ? (
                  <iframe
                    src={parsedVideo.embedUrl}
                    title={`${product.name} video`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0 bg-black"
                  />
                ) : (
                  <video
                    src={parsedVideo.src}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-black"
                  />
                )
              ) : activePhoto ? (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setLightboxOpen(true);
                  }}
                  className="w-full h-full flex items-center justify-center cursor-zoom-in overflow-hidden"
                  aria-label="Open interactive zoom product photo gallery"
                >
                  <OptimizedImage
                    priority
                    src={activePhoto}
                    alt={product.name}
                    onError={() =>
                      setBrokenGallery((prev) => ({ ...prev, [activeImageIdx]: true }))
                    }
                    className={`w-full h-full object-contain p-4 transition-transform duration-200 ${zoomOriginClass} md:group-hover:scale-[1.75]`}
                  />
                </button>
              ) : (
                <div className="p-8 w-full h-full flex items-center justify-center">
                  <HardwareIllustration
                    category={product.category}
                    brand={product.brand}
                  />
                </div>
              )}

              {mediaTab === 'photo' && gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIdx(
                        (prev) => (prev - 1 + gallery.length) % gallery.length
                      );
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-700 shadow-sm flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIdx((prev) => (prev + 1) % gallery.length);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-700 shadow-sm flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {mediaTab === 'photo' && activePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setLightboxOpen(true);
                  }}
                  className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/75 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <ZoomIn className="w-3 h-3" />
                  <span>
                    {gallery.length > 1
                      ? `Zoom (${activeImageIdx + 1}/${gallery.length})`
                      : 'Zoom'}
                  </span>
                </button>
              )}

              {mediaTab === 'video' && (
                <button
                  type="button"
                  onClick={() => setMediaTab('photo')}
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Back to Photos</span>
                </button>
              )}
            </div>

            {/* Centered Thumbnail + Video Strip Below Main Viewer */}
            {(gallery.length > 0 || parsedVideo) && (
              <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                {gallery.map((imgSrc, idx) => (
                  <button
                    key={`${idx}_${imgSrc.slice(0, 24)}`}
                    type="button"
                    onClick={() => {
                      setMediaTab('photo');
                      setActiveImageIdx(idx);
                    }}
                    title="View photo"
                    className={`w-16 h-14 sm:w-[74px] sm:h-[60px] rounded-lg border overflow-hidden shrink-0 bg-white p-1 transition-all cursor-pointer ${
                      mediaTab === 'photo' && activeImageIdx === idx
                        ? 'border-2 border-[#EF4A23] ring-1 ring-[#EF4A23]/40 shadow-sm'
                        : 'border-slate-200 hover:border-[#3749BB]'
                    }`}
                  >
                    <OptimizedImage
                      src={imgSrc}
                      alt={`${product.name} sample ${idx + 1}`}
                      className="w-full h-full object-contain bg-white"
                    />
                  </button>
                ))}

                {parsedVideo && (
                  <button
                    type="button"
                    onClick={() => setMediaTab('video')}
                    title="Watch product video"
                    className={`relative w-16 h-14 sm:w-[74px] sm:h-[60px] rounded-lg border overflow-hidden shrink-0 bg-slate-900 text-white flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      mediaTab === 'video'
                        ? 'border-2 border-[#EF4A23] ring-1 ring-[#EF4A23]/40 shadow-sm'
                        : 'border-slate-700 hover:border-[#3749BB]'
                    }`}
                  >
                    {parsedVideo.kind === 'youtube' && (
                      <img
                        src={parsedVideo.thumbnailUrl}
                        alt="Product video thumbnail"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-45"
                      />
                    )}
                    <span className="relative z-10 w-6 h-6 rounded-full bg-[#EF4A23] flex items-center justify-center shadow">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                    <span className="relative z-10 text-[10px] font-bold tracking-wide">
                      Video
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right: Title, Price Strip, Key Features & Buy Controls */}
          <div className="lg:col-span-7 space-y-4">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#081621] leading-snug tracking-tight">
              {product.name}
            </h1>

            {/* Structured Product Summary Strip */}
            <div className="border border-slate-200 rounded-lg bg-[#F8FAFC] divide-y sm:divide-y-0 sm:divide-x divide-slate-200 flex flex-col sm:flex-row sm:flex-wrap text-xs">
              <div className="px-3.5 py-2 text-slate-500">
                Price:{' '}
                <span className="font-bold text-slate-900 font-mono-num">
                  {formatBDT(effectivePrice)}
                </span>
                {hasDiscount && (
                  <span className="ml-1.5 line-through text-slate-400 font-mono-num">
                    {formatBDT(product.sellingPrice)}
                  </span>
                )}
              </div>
              <div className="px-3.5 py-2 text-slate-500">
                Status:{' '}
                <span
                  className={`font-bold ${
                    isOut ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {isOut ? 'Out of Stock' : `In Stock (${product.stock})`}
                </span>
              </div>
              <div className="px-3.5 py-2 text-slate-500">
                Condition:{' '}
                <span className="font-bold text-slate-900">
                  {product.condition || 'Brand New'}
                </span>
              </div>
              <div className="px-3.5 py-2 text-slate-500">
                Brand: <span className="font-bold text-slate-900">{product.brand}</span>
              </div>
              {product.productCode && (
                <div className="px-3.5 py-2 text-slate-500">
                  Product ID:{' '}
                  <span className="font-bold font-mono-num text-[#3749BB]">
                    {product.productCode}
                  </span>
                </div>
              )}
            </div>

            {/* Key Features */}
            <div className="space-y-2 pt-1">
              <h2 className="text-sm font-bold text-slate-900">Key Features</h2>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {product.subCategory && (
                  <li>
                    <span className="text-slate-500">Type:</span> {product.subCategory}
                  </li>
                )}
                {product.model && (
                  <li>
                    <span className="text-slate-500">Model:</span> {product.model}
                  </li>
                )}
                {product.processor && (
                  <li>
                    <span className="text-slate-500">Processor:</span> {product.processor}
                  </li>
                )}
                {product.ram && (
                  <li>
                    <span className="text-slate-500">RAM:</span> {product.ram}
                  </li>
                )}
                {(product.ssd || (product.hdd && product.hdd.toLowerCase() !== 'none')) && (
                  <li>
                    <span className="text-slate-500">Storage:</span>{' '}
                    {[
                      product.ssd,
                      product.hdd && product.hdd.toLowerCase() !== 'none'
                        ? product.hdd
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' + ')}
                  </li>
                )}
                {(product.displaySize || product.display || product.displayResolution) && (
                  <li>
                    <span className="text-slate-500">Display:</span>{' '}
                    {[product.displaySize, product.displayResolution, product.display]
                      .filter(Boolean)
                      .join(', ')}
                  </li>
                )}
                {product.warrantyPeriod && (
                  <li>
                    <span className="text-slate-500">Warranty:</span>{' '}
                    {product.warrantyPeriod}
                  </li>
                )}
              </ul>

              <button
                type="button"
                onClick={() => scrollToSection('spec', specRef)}
                className="text-xs font-semibold text-[#EF4A23] hover:underline pt-1 cursor-pointer"
              >
                View More Info
              </button>
            </div>

            {/* Price & Quantity / Buy Action */}
            {isOut ? (
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {hasDiscount ? 'Offer Price' : 'Cash / Regular Price'}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold text-[#EF4A23] font-mono-num">
                      {formatBDT(effectivePrice)}
                    </p>
                    {hasDiscount && (
                      <span className="text-sm text-slate-400 line-through font-mono-num">
                        {formatBDT(product.sellingPrice)}
                      </span>
                    )}
                  </div>
                </div>
                <StockNotifyForm product={product} />
              </div>
            ) : (
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {hasDiscount ? 'Offer Price' : 'Cash / Regular Price'}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold text-[#EF4A23] font-mono-num">
                      {formatBDT(effectivePrice)}
                    </p>
                    {hasDiscount && (
                      <span className="text-sm text-slate-400 line-through font-mono-num">
                        {formatBDT(product.sellingPrice)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center border border-slate-300 rounded-lg bg-white">
                  <button
                    type="button"
                    disabled={qty <= 1}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={qty >= product.stock}
                    onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                    className="p-2.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Buy Now</span>
                </button>
              </div>
            )}

            {/* Social Share & Copy Link Bar */}
            {(() => {
              const origin =
                typeof window !== 'undefined'
                  ? window.location.origin
                  : 'https://bestlaptopbd.com';
              const shareUrl = buildProductShareUrl(origin, product, products);
              const shareText = `${product.name} — ${formatBDT(effectivePrice)} | ${state.settings.shopName}`;
              const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                shareUrl
              )}`;
              const waHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
                `${shareText}\n${shareUrl}`
              )}`;
              const isMobileUa =
                typeof navigator !== 'undefined' &&
                /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
              const messengerHref = isMobileUa
                ? `fb-messenger://share/?link=${encodeURIComponent(shareUrl)}`
                : 'https://www.messenger.com/';

              const copyTextToClipboard = async (text: string) => {
                try {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                    return true;
                  }
                } catch {
                  // fallback below
                }
                try {
                  const ta = document.createElement('textarea');
                  ta.value = text;
                  ta.setAttribute('readonly', '');
                  ta.style.position = 'fixed';
                  ta.style.opacity = '0';
                  document.body.appendChild(ta);
                  ta.select();
                  const ok = document.execCommand('copy');
                  document.body.removeChild(ta);
                  return ok;
                } catch {
                  return false;
                }
              };

              const handleCopyLink = async () => {
                const ok = await copyTextToClipboard(shareUrl);
                if (ok) {
                  setLinkCopied(true);
                  notify('Product link copied to clipboard!', 'success');
                  window.setTimeout(() => setLinkCopied(false), 2500);
                } else {
                  notify('Could not copy link automatically.', 'error');
                }
              };

              const handleMessengerClick = () => {
                if (!isMobileUa) {
                  void copyTextToClipboard(shareUrl).then((ok) => {
                    if (ok) {
                      notify(
                        'Product link copied — paste in Messenger to share!',
                        'info'
                      );
                    }
                  });
                }
              };

              return (
                <div className="pt-3.5 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share:</span>
                  </span>

                  <a
                    href={fbHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Share on Facebook"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#1877F2] hover:bg-[#1877F2]/5 text-xs font-semibold text-slate-700 hover:text-[#1877F2] transition-colors"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="w-3.5 h-3.5 fill-[#1877F2] shrink-0"
                    >
                      <path d="M22.675 0h-21.35C.595 0 0 .593 0 1.326v21.348C0 23.406.595 24 1.325 24h11.495v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.324-.594 1.324-1.326V1.326C24 .593 23.405 0 22.675 0z" />
                    </svg>
                    <span>Facebook</span>
                  </a>

                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Share on WhatsApp"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#25D366] hover:bg-[#25D366]/10 text-xs font-semibold text-slate-700 hover:text-[#16a34a] transition-colors"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="w-3.5 h-3.5 fill-[#25D366] shrink-0"
                    >
                      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.016-1.297-4.984-4.328-5.141-4.531-.141-.203-1.219-1.625-1.219-3.094 0-1.469.766-2.188 1.047-2.484.266-.297.594-.375.797-.375h.563c.188 0 .438-.078.672.516.25.609.844 2.078.922 2.234.078.156.125.344.031.547-.109.203-.156.328-.313.5-.156.172-.328.391-.469.531-.156.156-.328.328-.141.641.188.313.844 1.391 1.813 2.25 1.25 1.109 2.297 1.453 2.609 1.609.313.156.484.125.672-.078.188-.219.781-.906.984-1.219.203-.313.422-.266.703-.156.297.109 1.844.875 2.156 1.031.313.156.516.234.594.359.078.141.078.797-.172 1.5z" />
                    </svg>
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={messengerHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleMessengerClick}
                    aria-label="Share on Messenger"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#0084FF] hover:bg-[#0084FF]/10 text-xs font-semibold text-slate-700 hover:text-[#0084FF] transition-colors"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="w-3.5 h-3.5 fill-[#0084FF] shrink-0"
                    >
                      <path d="M12 0C5.373 0 0 4.974 0 11.111c0 3.498 1.744 6.614 4.469 8.654V24l4.088-2.242c1.092.301 2.246.464 3.443.464 6.627 0 12-4.974 12-11.111S18.627 0 12 0zm1.191 14.963l-3.055-3.26-5.963 3.26L10.732 8l3.131 3.259L19.752 8l-6.561 6.963z" />
                    </svg>
                    <span>Messenger</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    aria-label="Copy product link"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      linkCopied
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white hover:border-[#3749BB] text-slate-700 hover:text-[#3749BB]'
                    }`}
                  >
                    {linkCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{linkCopied ? 'Copied!' : 'Copy link'}</span>
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {/* Buy Together and Save — Combo Offers */}
      {laptopCombos.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EF4A23]/10 text-[#EF4A23] flex items-center justify-center shrink-0">
                <Gift className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Buy together and save
                </h2>
                <p className="text-xs text-slate-500">
                  Get this laptop bundled with essential accessories at one discounted combo price
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {laptopCombos.map(({ combo, items, regularTotal, savings, outItem }) => (
              <div
                key={combo.id}
                className="border border-slate-200/90 rounded-xl bg-slate-50/60 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {combo.badge && (
                      <span className="px-2 py-0.5 bg-[#EF4A23] text-white text-[10px] font-bold uppercase tracking-wider rounded">
                        {combo.badge}
                      </span>
                    )}
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      {combo.title}
                    </h3>
                  </div>
                  {savings > 0 && (
                    <span className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-bold rounded-md font-mono-num">
                      Save {formatBDT(savings)}
                    </span>
                  )}
                </div>

                {combo.description && (
                  <p className="text-xs text-slate-600">{combo.description}</p>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
                  {/* Bundle Items Strip */}
                  <div className="xl:col-span-8 flex flex-wrap items-stretch gap-2.5">
                    {/* Laptop Card */}
                    <div className="flex-1 min-w-[170px] bg-white border border-slate-200 rounded-lg p-2.5 flex items-center gap-2.5">
                      <div className="w-12 h-12 rounded border border-slate-100 bg-slate-50 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        {product.imageUrl ? (
                          <OptimizedImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <HardwareIllustration
                            category={product.category}
                            brand={product.brand}
                            className="w-10 h-10"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-[#3749BB] uppercase">
                          Laptop ×1
                        </span>
                        <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                          {formatBDT(effectivePrice)} ·{' '}
                          <span className={product.stock > 0 ? 'text-emerald-700' : 'text-red-600'}>
                            {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                          </span>
                        </p>
                      </div>
                    </div>

                    {items.map(({ quantity, product: acc }) => (
                      <React.Fragment key={acc.id}>
                        <div className="flex items-center justify-center text-slate-400 font-bold text-sm px-0.5">
                          +
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSwitchProduct(acc.id)}
                          className="flex-1 min-w-[165px] text-left bg-white border border-slate-200 hover:border-[#3749BB] rounded-lg p-2.5 flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <div className="w-12 h-12 rounded border border-slate-100 bg-slate-50 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                            {acc.imageUrl ? (
                              <OptimizedImage
                                src={acc.imageUrl}
                                alt={acc.name}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <HardwareIllustration
                                category={acc.category}
                                brand={acc.brand}
                                className="w-10 h-10"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-[#EF4A23] uppercase">
                              {acc.subCategory || 'Accessory'} ×{quantity}
                            </span>
                            <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                              {acc.name}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                              {formatBDT(getEffectiveProductPrice(acc) * quantity)} ·{' '}
                              <span
                                className={
                                  acc.stock >= quantity ? 'text-emerald-700' : 'text-red-600'
                                }
                              >
                                {acc.stock >= quantity ? `${acc.stock} in stock` : 'Out of stock'}
                              </span>
                            </p>
                          </div>
                        </button>
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Combo Pricing & CTA */}
                  <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-stretch justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-[#EF4A23] font-mono-num">
                          {formatBDT(combo.comboPrice)}
                        </span>
                        {regularTotal > combo.comboPrice && (
                          <span className="text-xs text-slate-400 line-through font-mono-num">
                            {formatBDT(regularTotal)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {savings > 0
                          ? `You save ${formatBDT(savings)} with this bundle`
                          : 'Bundle Offer Price'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(outItem)}
                      onClick={() => handleAddCombo(combo.id, combo.title)}
                      className="w-full sm:w-auto xl:w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#EF4A23] hover:bg-[#d83e18] disabled:bg-slate-300 text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>
                        {outItem ? 'Combo Item Out of Stock' : 'Add Combo to Cart'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section Tabs + Content Grid + Similar Products Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-9 space-y-5">
          {/* Editorial Underline Tab Navigation */}
          <div className="bg-white border border-slate-200 rounded-xl px-4 flex items-center gap-6 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'spec', label: 'Specification', ref: specRef },
                { id: 'desc', label: 'Description', ref: descRef },
                {
                  id: 'questions',
                  label: `Q&A (${questions.length})`,
                  ref: questionsRef,
                },
                {
                  id: 'reviews',
                  label: `Reviews (${reviews.length})`,
                  ref: reviewsRef,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => scrollToSection(tab.id, tab.ref)}
                className={`relative py-3.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeSection === tab.id
                    ? 'text-[#EF4A23]'
                    : 'text-slate-600 hover:text-[#3749BB]'
                }`}
              >
                <span>{tab.label}</span>
                {activeSection === tab.id && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#EF4A23] rounded-t" />
                )}
              </button>
            ))}
          </div>

          {/* 1. Specification Section */}
          <section
            ref={specRef}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
          >
            <h2 className="text-lg font-bold text-slate-900">Specification</h2>

            {specGroups.length === 0 ? (
              <p className="text-sm text-slate-500">
                Detailed technical specifications have not been added for this item yet.
              </p>
            ) : (
              <div className="space-y-4">
                {specGroups.map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="bg-blue-50/70 text-[#3749BB] text-xs font-bold px-3.5 py-2 rounded-md">
                      {group.title}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {group.rows.map((row) => (
                        <div
                          key={row.label}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 px-3.5 py-2.5 text-sm"
                        >
                          <div className="sm:col-span-4 text-xs sm:text-sm text-slate-500 font-medium">
                            {row.label}
                          </div>
                          <div className="sm:col-span-8 text-xs sm:text-sm text-slate-900 font-medium">
                            {row.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Description Section */}
          <section
            ref={descRef}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3 scroll-mt-24"
          >
            <h2 className="text-lg font-bold text-slate-900">Description</h2>
            <h3 className="text-base font-bold text-slate-800">{product.name}</h3>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {product.description ||
                product.notes ||
                'Official authentic product available at Best Laptop BD with full warranty support.'}
            </p>
          </section>

          {/* 3. Questions & Answers Section */}
          <section
            ref={questionsRef}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Questions &amp; Answers ({questions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Have a question about specs, warranty, or stock? Ask our team directly.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleQuestionForm}
                className="px-4 py-2 text-xs font-semibold text-[#3749BB] border border-[#3749BB] hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                {questionFormOpen ? 'Close Form' : 'Ask Question'}
              </button>
            </div>

            {qSubmittedNotice && (
              <div className="flex items-start justify-between gap-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-bold">Question submitted for review</p>
                  <p className="text-emerald-800">
                    Thank you! Questions stay hidden until approved by our team. Your question and our reply will appear here once approved.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQSubmittedNotice(false)}
                  aria-label="Dismiss notice"
                  className="text-emerald-700 hover:text-emerald-950 p-0.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {questionFormOpen && (
              <form
                onSubmit={handleSubmitQuestion}
                className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3"
              >
                {/* Honeypot field for basic spam bot prevention */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="qa-company-website">Leave this blank</label>
                  <input
                    id="qa-company-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={qHoneypot}
                    onChange={(e) => setQHoneypot(e.target.value)}
                  />
                </div>

                {qError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                    {qError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Your Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={qAuthor}
                      onChange={(e) => setQAuthor(e.target.value)}
                      placeholder="e.g. Tanvir Hasan"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Spam Check: What is {qMathChallenge.a} + {qMathChallenge.b}?{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      value={qMathAnswer}
                      onChange={(e) => setQMathAnswer(e.target.value)}
                      placeholder="Enter answer"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-600">
                      Your Question <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 font-mono-num">
                      {qText.length}/600
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    maxLength={600}
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Ask about specs, battery health, warranty, or delivery (no links)..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Reviewed by our team before publishing
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuestionFormOpen(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-[#3749BB] hover:bg-[#2d3d9e] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Submit Question
                    </button>
                  </div>
                </div>
              </form>
            )}

            {questions.length === 0 ? (
              <div className="py-6 text-center space-y-2 text-slate-400">
                <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs text-slate-500">
                  There are no approved questions yet. Be the first to ask about this product!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {questions.map((q) => (
                  <div key={q.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">
                        Q: {q.author}
                      </span>
                      <span>{formatDateShort(q.date)}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-800 leading-relaxed">
                      {q.question}
                    </p>
                    {q.answer && (
                      <div className="pl-3.5 border-l-2 border-[#3749BB] bg-blue-50/70 rounded-r-lg p-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#3749BB]">
                            Answer from {state.settings.shopName || 'Best Laptop BD'}
                          </span>
                          {q.answeredAt && (
                            <span className="text-slate-400">
                              {formatDateShort(q.answeredAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                          {q.answer}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Reviews Section */}
          <section
            ref={reviewsRef}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reviews ({reviews.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Get specific details about this product from customers who own it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewFormOpen((v) => !v)}
                className="px-4 py-2 text-xs font-semibold text-[#3749BB] border border-[#3749BB] hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                Write a Review
              </button>
            </div>

            {reviewFormOpen && (
              <form
                onSubmit={handleSubmitReview}
                className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={rAuthor}
                    onChange={(e) => setRAuthor(e.target.value)}
                    placeholder="Your Name"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <select
                    value={rRating}
                    onChange={(e) => setRRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value={5}>5 Stars — Excellent</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Good</option>
                    <option value={2}>2 Stars — Fair</option>
                    <option value={1}>1 Star — Poor</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={rComment}
                  onChange={(e) => setRComment(e.target.value)}
                  placeholder="Share your experience with this product..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewFormOpen(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-[#3749BB] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Submit Review
                  </button>
                </div>
              </form>
            )}

            {reviews.length === 0 ? (
              <div className="py-6 text-center space-y-2 text-slate-400">
                <MessageSquarePlus className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs text-slate-500">
                  This product has no reviews yet. Be the first one to write a review.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{rev.author}</span>
                      <span className="text-slate-400">{formatDateShort(rev.date)}</span>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-400" />
                      ))}
                    </div>
                    <p className="text-sm text-slate-700">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Purchase History (Admin Only — Never exposed to non-admin customers) */}
          {canViewAdminHistory && (
            <section
              id="admin-purchase-history"
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#3749BB]" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Purchase History ({productPurchaseHistory.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Admin view · Date, supplier &amp; wholesale purchase price
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-slate-100 text-slate-600">
                  Admin Only
                </span>
              </div>

              {productPurchaseHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No stock-in purchase entries recorded for this product yet.
                </p>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold">
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Supplier</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Purchase Price</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {productPurchaseHistory.map((entry, idx) => (
                          <tr key={`${entry.purchaseId}_${idx}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {formatDateShort(entry.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {entry.supplierName}
                              {entry.notes && (
                                <p className="text-[11px] font-normal text-slate-400">
                                  {entry.notes}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-800">
                              +{entry.quantity}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#3749BB]">
                              {formatBDT(entry.unitCost)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900">
                              {formatBDT(entry.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="sm:hidden divide-y divide-slate-100">
                    {productPurchaseHistory.map((entry, idx) => (
                      <div key={`m_${entry.purchaseId}_${idx}`} className="py-2.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {entry.supplierName}
                          </span>
                          <span className="font-mono-num font-bold text-[#3749BB]">
                            {formatBDT(entry.unitCost)} / unit
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{formatDateShort(entry.date)}</span>
                          <span className="font-mono-num">
                            Qty: +{entry.quantity} · Total: {formatBDT(entry.lineTotal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
        </div>

        {/* Right Sidebar: Similar Products */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 text-center">
            <h3 className="text-sm font-bold text-[#3749BB]">Similar Product</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {similarProducts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchProduct(item.id)}
                className="w-full text-left p-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="w-16 h-12 rounded-md border border-slate-200/80 bg-[#F8FAFC] flex items-center justify-center overflow-hidden shrink-0">
                  {item.imageUrl ? (
                    <OptimizedImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <HardwareIllustration
                      category={item.category}
                      brand={item.brand}
                      className="w-14 h-10"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-snug line-clamp-2">
                    {item.name}
                  </p>
                  <p className="text-sm font-bold text-[#EF4A23] font-mono-num mt-1">
                    {formatBDT(getEffectiveProductPrice(item))}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </aside>
      </div>

      {/* Customers Also Viewed (4 related products by brand, price range & co-views) */}
      <CustomersAlsoViewedSection
        currentProduct={product}
        products={products}
        combos={combos}
        onOpenProduct={handleSwitchProduct}
      />

      {/* Recently Viewed Row */}
      <RecentlyViewedRow
        products={products}
        excludeProductId={product.id}
        onOpenProduct={handleSwitchProduct}
      />

      {/* Full-Screen Zoomable Slide Lightbox Modal */}
      {lightboxOpen && gallery.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product photo zoom viewer"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Top Bar with Zoom Controls */}
          <div
            className="flex items-center justify-between gap-3 text-white max-w-5xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold truncate">{product.name}</p>
              <p className="text-xs text-slate-300 font-mono-num">
                Photo {activeImageIdx + 1} of {gallery.length} · Click image to zoom
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setLightboxZoom((z) => (z === 1 ? 1 : z === 3 ? 2 : 1))
                }
                disabled={lightboxZoom === 1}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxZoom((z) => (z === 1 ? 2 : z === 2 ? 3 : 1))
                }
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold font-mono-num text-white cursor-pointer"
                aria-label="Cycle zoom level"
              >
                {lightboxZoom === 1 ? '1x' : lightboxZoom === 2 ? '1.8x' : '2.5x'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxZoom((z) => (z === 3 ? 3 : z === 1 ? 2 : 3))
                }
                disabled={lightboxZoom === 3}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer ml-1"
                aria-label="Close slide viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Slide Image with Prev / Next & Pointer Zoom Tracking */}
          <div
            className="relative flex-1 flex items-center justify-center max-w-5xl w-full mx-auto my-3 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setLightboxZoom(1);
                  setActiveImageIdx(
                    (prev) => (prev - 1 + gallery.length) % gallery.length
                  );
                }}
                className="absolute left-1 sm:left-3 z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              onMouseMove={(e) => {
                if (lightboxZoom === 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setZoomOriginClass(computeOriginClass(e.clientX, e.clientY, rect));
              }}
              onClick={() =>
                setLightboxZoom((z) => (z === 1 ? 2 : z === 2 ? 3 : 1))
              }
              className={`bg-white rounded-xl p-3 sm:p-5 max-h-[70vh] max-w-[88vw] sm:max-w-[78vw] flex items-center justify-center shadow-2xl overflow-auto ${
                lightboxZoom === 1 ? 'cursor-zoom-in' : 'cursor-zoom-out'
              }`}
            >
              <OptimizedImage
                priority
                src={gallery[activeImageIdx] ?? gallery[0]}
                alt={`${product.name} slide ${activeImageIdx + 1}`}
                className={`max-h-[64vh] max-w-full object-contain transition-transform duration-200 ${zoomOriginClass} ${
                  lightboxZoom === 1
                    ? 'scale-100'
                    : lightboxZoom === 2
                    ? 'scale-[1.8]'
                    : 'scale-[2.5]'
                }`}
                wrapperClassName="relative flex items-center justify-center"
              />
            </div>

            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setLightboxZoom(1);
                  setActiveImageIdx((prev) => (prev + 1) % gallery.length);
                }}
                className="absolute right-1 sm:right-3 z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                aria-label="Next slide"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Thumbnail Strip inside Slide Lightbox */}
          {gallery.length > 1 && (
            <div
              className="flex items-center justify-center gap-2.5 flex-wrap max-w-5xl w-full mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {gallery.map((imgSrc, idx) => (
                <button
                  key={`lb_${idx}_${imgSrc.slice(0, 20)}`}
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setActiveImageIdx(idx);
                  }}
                  className={`w-14 h-12 sm:w-16 sm:h-14 rounded-lg overflow-hidden bg-white p-1 border-2 transition-all cursor-pointer ${
                    activeImageIdx === idx
                      ? 'border-[#EF4A23] scale-105'
                      : 'border-white/30 opacity-70 hover:opacity-100'
                  }`}
                >
                  <OptimizedImage
                    src={imgSrc}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Buy Now Cart Confirmation Popup */}
      {buyPopupOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Added to shopping cart confirmation"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setBuyPopupOpen(false)}
        >
          <div
            className="relative bg-white rounded-md shadow-2xl border border-slate-200 max-w-[680px] w-full p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBuyPopupOpen(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              aria-label="Close popup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pr-4 sm:pr-6">
              {/* Left Message + Action Buttons */}
              <div className="flex-1 min-w-0 space-y-5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                  <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed">
                    You have added{' '}
                    <span className="text-[#EF4A23] font-medium">
                      {addedItemLabel || product.name}
                    </span>{' '}
                    to your shopping cart!
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pl-0 sm:pl-7">
                  <button
                    type="button"
                    onClick={() => {
                      setBuyPopupOpen(false);
                      onNavigate('cart');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-5 py-2.5 border-2 border-[#3749BB] text-[#3749BB] hover:bg-blue-50 text-xs sm:text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    View Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBuyPopupOpen(false);
                      onNavigate('checkout');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-5 py-2.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs sm:text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Confirm Order
                  </button>
                </div>
              </div>

              {/* Right Cart Summary Box */}
              <div className="sm:w-[215px] shrink-0 border border-slate-200 rounded bg-slate-50/50 divide-y divide-slate-200 text-xs sm:text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5 gap-3">
                  <span className="text-slate-500 whitespace-nowrap">
                    Cart quantity:
                  </span>
                  <span className="font-bold text-slate-900 font-mono-num tabular-nums">
                    {cartQuantity}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 gap-3">
                  <span className="text-slate-500 whitespace-nowrap">
                    Cart Total:
                  </span>
                  <span className="font-bold text-slate-900 font-mono-num tabular-nums">
                    {formatBDT(cartTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
