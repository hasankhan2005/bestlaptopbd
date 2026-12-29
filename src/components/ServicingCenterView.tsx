import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  Headphones,
  Laptop,
  MapPin,
  MessageCircle,
  Monitor,
  Phone,
  Printer,
  Projector,
  ShieldCheck,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { createDefaultServicingCenterConfig } from '../data/seedData';
import { BrandWordmark } from './HomeShowcaseSections';
import heroTechnicianImg from '../assets/images/servicing_hero_technician_1797415642854.jpg';
import desktopServiceImg from '../assets/images/service_desktop_pc_1797415643077.jpg';
import laptopServiceImg from '../assets/images/service_laptop_repair_1797415643798.jpg';
import printerServiceImg from '../assets/images/service_printer_repair_1797415644018.jpg';
import monitorServiceImg from '../assets/images/service_monitor_repair_1797415645567.jpg';
import projectorServiceImg from '../assets/images/service_projector_repair_1797415643370.jpg';

interface ServicingCenterViewProps {
  onBackToHome: () => void;
}

interface FeaturedServiceItem {
  id: string;
  title: string;
  startingPrice: number;
  imageUrl: string;
  imagePosition?: string;
  summary: string;
  icon: React.ReactNode;
}

interface HeroServiceSlide {
  id: string;
  headlineTop: string;
  headlineAccent: string;
  headlineBottom: string;
  brandNote: string;
  imageUrl: string;
}

interface StoredServiceRequest {
  id: string;
  ticketNumber: string;
  serviceName: string;
  issueDetails: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  createdAt: string;
}

const SERVICE_REQUESTS_STORAGE_KEY = 'best_laptop_bd_service_requests_v1';

const SERVICE_STEPS = [
  {
    id: 1,
    title: 'Describe Your Issue',
    description:
      'Share the details of the problem you are experiencing, either online or in-person at our service center.',
  },
  {
    id: 2,
    title: 'Get a Quote',
    description:
      'We will provide you with a detailed service plan and transparent cost estimate, either over the phone or in-person.',
  },
  {
    id: 3,
    title: 'Approve the Service Plan',
    description:
      'Review and approve the proposed service plan and cost estimate before any repair work begins.',
  },
  {
    id: 4,
    title: 'Send or Bring Your Device',
    description:
      'Securely send your device to us via courier or bring it directly to our Multiplan Center service desk.',
  },
  {
    id: 5,
    title: 'Get Your Device Back',
    description:
      'Once repaired and quality-tested, we will swiftly return your device to you, or you can pick it up from our service center.',
  },
];

function formatPriceBDT(amount: number): string {
  return `${amount.toLocaleString('en-IN')}৳`;
}

function normalizeTelHref(raw: string): string {
  return `tel:${raw.replace(/[^+\d]/g, '')}`;
}

function normalizeWhatsAppHref(raw: string, text?: string): string {
  const digits = raw.replace(/\D/g, '');
  const intl = digits.startsWith('0')
    ? `88${digits}`
    : digits.startsWith('88')
    ? digits
    : `88${digits}`;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function ServicingCenterView({ onBackToHome }: ServicingCenterViewProps) {
  const { state, customerProfile, notify } = useStore();
  const { settings } = state;
  const servicingConfig = useMemo(() => {
    const def = createDefaultServicingCenterConfig();
    const raw = state.homePage?.servicingCenter;
    if (!raw) return def;
    return {
      ...def,
      ...raw,
      heroSlides:
        Array.isArray(raw.heroSlides) && raw.heroSlides.length > 0
          ? raw.heroSlides
          : def.heroSlides ?? [],
      brands: Array.isArray(raw.brands) ? raw.brands : def.brands ?? [],
      steps: Array.isArray(raw.steps) && raw.steps.length > 0 ? raw.steps : def.steps ?? [],
      featuredServices:
        Array.isArray(raw.featuredServices) && raw.featuredServices.length > 0
          ? raw.featuredServices
          : def.featuredServices ?? [],
    };
  }, [state.homePage?.servicingCenter]);

  const formCardRef = useRef<HTMLDivElement | null>(null);
  const serviceInputRef = useRef<HTMLInputElement | null>(null);

  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Form State (prefill from logged-in customer if available)
  const [serviceName, setServiceName] = useState('');
  const [issueDetails, setIssueDetails] = useState('');
  const [customerName, setCustomerName] = useState(() => customerProfile?.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(() => customerProfile?.phone ?? '');
  const [customerEmail, setCustomerEmail] = useState(() => customerProfile?.email ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<StoredServiceRequest | null>(
    null
  );

  useEffect(() => {
    if (!customerProfile) return;
    setCustomerName((prev) => prev || customerProfile.name || '');
    setCustomerPhone((prev) => prev || customerProfile.phone || '');
    setCustomerEmail((prev) => prev || customerProfile.email || '');
  }, [customerProfile]);

  const heroSlides: HeroServiceSlide[] = useMemo(() => {
    const defaultHeroImages: Record<string, string> = {
      'reliable-repair': heroTechnicianImg,
      'laptop-chip-level': laptopServiceImg,
      'desktop-upgrade': desktopServiceImg,
      'display-printer': monitorServiceImg,
    };
    const fallbackArr = [heroTechnicianImg, laptopServiceImg, desktopServiceImg, monitorServiceImg];
    return (servicingConfig.heroSlides ?? []).map((slide, idx) => ({
      id: slide.id,
      headlineTop: slide.headlineTop,
      headlineAccent: slide.headlineAccent,
      headlineBottom: slide.headlineBottom,
      brandNote: slide.brandNote,
      imageUrl:
        slide.imageUrl?.trim() ||
        defaultHeroImages[slide.id] ||
        fallbackArr[idx % fallbackArr.length],
    }));
  }, [servicingConfig.heroSlides]);

  const serviceBrands = useMemo(
    () => (servicingConfig.brands ?? []).filter((b) => b && b.name.trim().length > 0),
    [servicingConfig.brands]
  );

  const serviceSteps = useMemo(
    () =>
      (servicingConfig.steps ?? []).length > 0
        ? servicingConfig.steps!
        : SERVICE_STEPS.map((st) => ({
            id: String(st.id),
            title: st.title,
            description: st.description,
          })),
    [servicingConfig.steps]
  );

  const featuredServices: FeaturedServiceItem[] = useMemo(() => {
    const getServiceFallback = (id: string, title: string) => {
      const lower = `${id} ${title}`.toLowerCase();
      if (lower.includes('desktop') || lower.includes('pc')) {
        return { img: desktopServiceImg, icon: <Cpu className="w-6 h-6 text-[#3749BB]" /> };
      }
      if (lower.includes('laptop') || lower.includes('macbook')) {
        return { img: laptopServiceImg, icon: <Laptop className="w-6 h-6 text-[#EF4A23]" /> };
      }
      if (lower.includes('printer')) {
        return { img: printerServiceImg, icon: <Printer className="w-6 h-6 text-[#3749BB]" /> };
      }
      if (lower.includes('monitor') || lower.includes('display')) {
        return { img: monitorServiceImg, icon: <Monitor className="w-6 h-6 text-[#3749BB]" /> };
      }
      if (lower.includes('projector')) {
        return { img: projectorServiceImg, icon: <Projector className="w-6 h-6 text-[#3749BB]" /> };
      }
      if (lower.includes('mobile') || lower.includes('phone')) {
        return { img: heroTechnicianImg, icon: <Smartphone className="w-6 h-6 text-[#EF4A23]" /> };
      }
      return { img: laptopServiceImg, icon: <Wrench className="w-6 h-6 text-[#3749BB]" /> };
    };

    return (servicingConfig.featuredServices ?? []).map((srv) => {
      const fb = getServiceFallback(srv.id, srv.title);
      return {
        id: srv.id,
        title: srv.title,
        startingPrice: Number(srv.startingPrice) || 0,
        imageUrl: srv.imageUrl?.trim() || fb.img,
        imagePosition: 'object-center',
        summary: srv.summary || '',
        icon: fb.icon,
      };
    });
  }, [servicingConfig.featuredServices]);

  useEffect(() => {
    if (heroIdx >= heroSlides.length && heroSlides.length > 0) {
      setHeroIdx(0);
    }
  }, [heroIdx, heroSlides.length]);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const activeHero = heroSlides[heroIdx] ?? heroSlides[0];
  const hotlineDisplay =
    servicingConfig.hotline?.trim() || settings.phone || '+880 1711-000000';
  const whatsappDisplay =
    servicingConfig.whatsappNumber?.trim() ||
    settings.whatsappNumber ||
    settings.phone ||
    '01711000000';
  const deskAddressDisplay = servicingConfig.address?.trim() || settings.address;
  const deskTitleDisplay =
    servicingConfig.deskTitle?.trim() ||
    `${settings.shopName || 'Best Laptop BD'} Service Desk`;
  const deskHoursDisplay =
    servicingConfig.hoursText?.trim() || '10:30 AM – 8:00 PM (Closed Tuesday)';
  const deskWarrantyDisplay =
    servicingConfig.warrantyNote?.trim() || settings.warrantyNote;

  const handleSelectFeaturedService = (title: string) => {
    setServiceName(title);
    setSubmittedTicket(null);
    setFormError(null);
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      serviceInputRef.current?.focus();
    }, 280);
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanService = serviceName.trim();
    const cleanIssue = issueDetails.trim();
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/[\s-]/g, '').trim();
    const cleanEmail = customerEmail.trim();

    if (!cleanService) {
      setFormError('Please enter the service you are looking for.');
      return;
    }
    if (!cleanIssue) {
      setFormError('Please describe the issue with your device.');
      return;
    }
    if (!cleanName) {
      setFormError('Please enter your name.');
      return;
    }
    if (!/^(\+?88)?01[3-9]\d{8}$/.test(cleanPhone)) {
      setFormError('Please enter a valid Bangladeshi phone number (01XXXXXXXXX).');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setFormError(null);
    setSubmitting(true);

    const ticketCode = `SRV-${Date.now().toString().slice(-5)}`;
    const newRecord: StoredServiceRequest = {
      id: `srv_${Date.now()}`,
      ticketNumber: ticketCode,
      serviceName: cleanService,
      issueDetails: cleanIssue,
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerEmail: cleanEmail || undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      const existing = JSON.parse(
        localStorage.getItem(SERVICE_REQUESTS_STORAGE_KEY) || '[]'
      ) as StoredServiceRequest[];
      localStorage.setItem(
        SERVICE_REQUESTS_STORAGE_KEY,
        JSON.stringify([newRecord, ...existing].slice(0, 40))
      );
    } catch {
      // ignore localStorage errors
    }

    setSubmittedTicket(newRecord);
    setSubmitting(false);
    notify(
      `Service request ${ticketCode} submitted! Our technician will contact you shortly.`,
      'success'
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Quiet Back Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#EF4A23] text-xs font-semibold text-slate-700 hover:text-[#EF4A23] transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-slate-500"
        >
          <button
            type="button"
            onClick={onBackToHome}
            className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-semibold text-slate-800 whitespace-nowrap shrink-0">
            Servicing Center
          </span>
        </nav>
      </div>

      {/* 1. Servicing Hero Banner */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative rounded-xl overflow-hidden bg-[#041E62] text-white shadow-sm border border-slate-200/40"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[250px] sm:min-h-[300px] lg:min-h-[330px]">
          {/* Left Photography Frame */}
          <div className="md:col-span-6 relative min-h-[190px] sm:min-h-[230px] md:min-h-full overflow-hidden bg-[#07183c]">
            {!brokenImages[`hero_${activeHero.id}`] ? (
              <img
                src={activeHero.imageUrl}
                alt={`${settings.shopName} Servicing Center`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenImages((prev) => ({
                    ...prev,
                    [`hero_${activeHero.id}`]: true,
                  }))
                }
                className="w-full h-full object-cover object-center transition-transform duration-500"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#061B52] to-[#0E328A] flex items-center justify-center p-6">
                <Wrench className="w-12 h-12 text-amber-400" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-transparent via-[#041E62]/30 to-[#041E62]" />
          </div>

          {/* Right Branded Copy & Hotline */}
          <div className="md:col-span-6 relative flex flex-col justify-center px-6 py-7 sm:px-8 lg:px-10 bg-gradient-to-br from-[#041E62] via-[#05267A] to-[#04194F]">
            {/* Warm Amber Corner Accent */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden sm:block absolute -right-14 -top-14 w-44 h-44 rounded-full border-[18px] border-[#F59E0B]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none hidden sm:block absolute -right-10 -bottom-16 w-40 h-40 rounded-full border-[14px] border-[#F59E0B]/90"
            />

            <div className="relative z-10 space-y-2.5 max-w-md">
              <p className="text-lg sm:text-2xl lg:text-[28px] font-extrabold leading-tight text-[#FBBF24] text-balance">
                {activeHero.headlineTop}
                <br />
                {activeHero.headlineAccent}
              </p>
              <p className="text-xl sm:text-3xl font-extrabold leading-tight text-white flex items-center gap-2 flex-wrap">
                <span>{activeHero.headlineBottom}</span>
                <ShieldCheck className="w-6 h-6 text-[#22C55E] shrink-0" />
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <span className="text-xs sm:text-sm font-medium text-sky-100">
                  {activeHero.brandNote}
                </span>
                <a
                  href={normalizeTelHref(hotlineDisplay)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold tabular-nums font-mono-num shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{hotlineDisplay}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4 Carousel Dots */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {heroSlides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setHeroIdx(idx)}
              aria-label={`Service slide ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                heroIdx === idx
                  ? 'w-5 bg-[#EF4A23]'
                  : 'w-2 bg-white/80 hover:bg-white'
              }`}
            />
          ))}
        </div>
      </section>

      {/* 2. Brand Service Strip (Dynamic Company Logo Cards from Admin Panel) */}
      {serviceBrands.length > 0 && (
        <section className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(8,22,33,0.03)]">
          <div className="flex lg:flex-wrap lg:justify-center gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory">
            {serviceBrands.map((brand) => {
              const targetService =
                brand.serviceLabel?.trim() || `${brand.name} Laptop Service`;
              const isSelected =
                serviceName.trim().toLowerCase() === targetService.toLowerCase();

              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => {
                    setServiceName(targetService);
                    setSubmittedTicket(null);
                    setFormError(null);
                  }}
                  aria-pressed={isSelected}
                  title={`Request ${targetService}`}
                  className={`shrink-0 w-[132px] lg:w-[calc((100%-72px)/7)] lg:min-w-[120px] snap-start h-[62px] sm:h-[66px] rounded-xl bg-white border flex items-center justify-center px-3 transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-[#EF4A23] ring-1 ring-[#EF4A23] shadow-sm'
                      : 'border-slate-200 hover:border-[#EF4A23]/80 hover:shadow-xs'
                  }`}
                >
                  {brand.logoUrl && !brokenImages[`srv_brand_${brand.id}`] ? (
                    <img
                      src={brand.logoUrl}
                      alt={brand.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [`srv_brand_${brand.id}`]: true,
                        }))
                      }
                      className="max-h-9 max-w-[96px] object-contain"
                    />
                  ) : (
                    <BrandWordmark brand={brand.name} />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Two-Column Service Request Form + Follow These Simple Steps */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Fill The Form / Get Help From Experts */}
        <div
          ref={formCardRef}
          className="lg:col-span-5 bg-[#F5EAE8] border border-[#E9D8D4] rounded-xl p-6 sm:p-7 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                {servicingConfig.formEyebrow?.trim() || 'Fill The Form'}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 text-balance">
                {servicingConfig.formTitle?.trim() || 'Get Help From Experts'}
              </h1>
            </div>

            {submittedTicket ? (
              <div className="bg-white border border-emerald-200 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900">
                      Service Request Received
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Ticket{' '}
                      <span className="font-bold text-slate-900 font-mono-num">
                        {submittedTicket.ticketNumber}
                      </span>{' '}
                      for <span className="font-semibold">{submittedTicket.serviceName}</span> has
                      been logged. Our support team will call{' '}
                      <span className="font-mono-num font-semibold text-slate-800">
                        {submittedTicket.customerPhone}
                      </span>{' '}
                      shortly with a diagnostic quote.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                  <p className="font-semibold text-slate-800">Drop-off Service Desk</p>
                  <p>{deskAddressDisplay}</p>
                  <p className="font-mono-num text-[#EF4A23] font-semibold">
                    Hotline: {hotlineDisplay}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={normalizeWhatsAppHref(
                      whatsappDisplay,
                      `আসসালামু আলাইকুম! আমি ${submittedTicket.serviceName} সম্পর্কে সার্ভিস রিকোয়েস্ট পাঠিয়েছি (Ticket: ${submittedTicket.ticketNumber})। নাম: ${submittedTicket.customerName}, ফোন: ${submittedTicket.customerPhone}। সমস্যা: ${submittedTicket.issueDetails}`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send via WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedTicket(null);
                      setIssueDetails('');
                    }}
                    className="min-h-[42px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    New Request
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitRequest} className="space-y-3.5" noValidate>
                {formError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  >
                    {formError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="srv-service-name"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Service You Are Looking For
                  </label>
                  <input
                    id="srv-service-name"
                    ref={serviceInputRef}
                    type="text"
                    value={serviceName}
                    onChange={(e) => {
                      setServiceName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Service Name (e.g. Laptop Service)"
                    className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/40 focus:border-[#EF4A23]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="srv-issue-details"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    A Little About The Issue
                  </label>
                  <textarea
                    id="srv-issue-details"
                    rows={4}
                    value={issueDetails}
                    onChange={(e) => {
                      setIssueDetails(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Write here"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/40 focus:border-[#EF4A23]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="srv-customer-name"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Name
                    </label>
                    <input
                      id="srv-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Name"
                      className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/40 focus:border-[#EF4A23]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="srv-customer-phone"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Phone
                    </label>
                    <input
                      id="srv-customer-phone"
                      type="tel"
                      inputMode="numeric"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-slate-200 rounded-md text-sm font-mono-num text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/40 focus:border-[#EF4A23]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="srv-customer-email"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="srv-customer-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => {
                      setCustomerEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Email"
                    className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/40 focus:border-[#EF4A23]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] mt-1 bg-[#D9231B] hover:bg-[#b91c15] disabled:opacity-60 text-white text-sm font-bold rounded-md shadow-xs transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Submitting...'
                    : servicingConfig.submitButtonText?.trim() || 'Submit Your Request'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right: Get Served / Follow These Simple Steps */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {servicingConfig.stepsEyebrow?.trim() || 'Get Served'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 text-balance">
              {servicingConfig.stepsTitle?.trim() || 'Follow These Simple Steps'}
            </h2>
          </div>

          <ol className="relative space-y-6">
            {serviceSteps.map((step, index) => {
              const isLast = index === serviceSteps.length - 1;
              return (
                <li key={step.id} className="relative flex items-start gap-4">
                  {/* Connecting Vertical Line */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[11px] top-6 bottom-[-24px] w-[1.5px] bg-slate-300"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="relative z-10 mt-0.5 w-6 h-6 rounded-full bg-white border-2 border-[#3749BB] shrink-0"
                  />
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed max-w-xl">
                      {step.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 4. Featured Services */}
      <section className="space-y-5 pt-2">
        <div className="text-center space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
            {servicingConfig.featuredTitle?.trim() || 'Featured Services'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            {servicingConfig.featuredSubtitle?.trim() ||
              'Get your Tech product repair services from Experts!'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {featuredServices.map((item) => {
            const isSelected =
              serviceName.trim().toLowerCase() === item.title.toLowerCase();
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectFeaturedService(item.title)}
                className={`group bg-white border rounded-xl overflow-hidden text-center transition-all duration-150 cursor-pointer flex flex-col ${
                  isSelected
                    ? 'border-[#EF4A23] ring-1 ring-[#EF4A23] shadow-md -translate-y-0.5'
                    : 'border-slate-200/90 hover:border-[#EF4A23]/80 hover:shadow-md hover:-translate-y-0.5'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden relative">
                  {!brokenImages[item.id] ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className={`w-full h-full object-cover ${
                        item.imagePosition ?? 'object-center'
                      } group-hover:scale-105 transition-transform duration-300`}
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
                      {item.icon}
                    </div>
                  )}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-1.5">
                  <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#EF4A23] tabular-nums font-mono-num">
                    Starts from: {formatPriceBDT(item.startingPrice)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Service Desk Contact & Drop-off Info Strip */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin className="w-4 h-4 text-[#EF4A23] shrink-0" />
            <span>{deskTitleDisplay}</span>
          </div>
          <p className="text-xs text-slate-600">{deskAddressDisplay}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{deskHoursDisplay}</span>
            </span>
            {deskWarrantyDisplay && (
              <>
                <span aria-hidden="true">·</span>
                <span>{deskWarrantyDisplay}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={normalizeTelHref(hotlineDisplay)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Call {hotlineDisplay}</span>
          </a>
          <a
            href={normalizeWhatsAppHref(
              whatsappDisplay,
              `আসসালামু আলাইকুম! ${settings.shopName || 'Best Laptop BD'} সার্ভিসিং সেন্টারে ডিভাইস রিপেয়ার সম্পর্কে জানতে চাই।`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
        </div>
      </section>
    </div>
  );
}
