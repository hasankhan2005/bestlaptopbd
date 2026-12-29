import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  BrandItem,
  HomeCustomerPhoto,
  HomePageConfig,
  HomeSectionVisibility,
  ShopSettings,
} from '../types/store';
import { createDefaultCustomerPhotos, createDefaultTopBrandLogos } from '../data/seedData';
import { formatOfficialBrandName } from '../utils/format';

interface TopBrandsSectionProps {
  homePage: HomePageConfig;
  brands?: BrandItem[];
  selectedBrand: string;
  onSelectBrand: (brandName: string) => void;
  sectionVisibility: HomeSectionVisibility;
}

interface HomeShowcaseSectionsProps {
  homePage: HomePageConfig;
  settings: ShopSettings;
  sectionVisibility: HomeSectionVisibility;
  brokenImages: Record<string, boolean>;
  onImageError: (key: string) => void;
}

export const DEFAULT_SHOWCASE_BRANDS = [
  'HP',
  'Lenovo',
  'Dell',
  'Microsoft',
  'ASUS',
  'Acer',
  'MSI',
];

function renderTwoToneHeading(fullText: string, defaultFirst: string, defaultHighlight: string) {
  const clean = (fullText || `${defaultFirst} ${defaultHighlight}`).trim();
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) {
    return <span className="text-slate-950">{clean}</span>;
  }
  const lastWord = parts[parts.length - 1];
  const leadingWords = parts.slice(0, -1).join(' ');
  return (
    <>
      <span className="text-slate-950">{leadingWords} </span>
      <span className="text-[#EF4A23]">{lastWord}</span>
    </>
  );
}

function normalizeExternalUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return 'https://www.facebook.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function BrandWordmark({ brand }: { brand: string }) {
  const key = formatOfficialBrandName(brand).toLowerCase();

  if (key === 'hp') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-label="HP">
        <circle cx="24" cy="24" r="20" fill="#0096D6" />
        <text
          x="24"
          y="30"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="21"
          fontWeight="800"
          fontStyle="italic"
          fontFamily="Arial, sans-serif"
          letterSpacing="-1"
        >
          hp
        </text>
      </svg>
    );
  }

  if (key === 'lenovo') {
    return (
      <span className="inline-flex items-center justify-center bg-[#E2231A] text-white px-4 py-1.5 rounded-[3px] font-extrabold text-[15px] tracking-tight leading-none">
        Lenovo
      </span>
    );
  }

  if (key === 'dell') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9" aria-label="Dell">
        <circle cx="24" cy="24" r="19" fill="none" stroke="#007DB8" strokeWidth="2.4" />
        <text
          x="24"
          y="27.5"
          textAnchor="middle"
          fill="#007DB8"
          fontSize="10.5"
          fontWeight="900"
          fontFamily="Arial, sans-serif"
          letterSpacing="0.4"
        >
          DELL
        </text>
      </svg>
    );
  }

  if (key === 'microsoft') {
    return (
      <svg viewBox="0 0 36 36" className="w-8 h-8" aria-label="Microsoft">
        <rect x="2" y="2" width="14.5" height="14.5" fill="#F25022" />
        <rect x="19.5" y="2" width="14.5" height="14.5" fill="#7FBA00" />
        <rect x="2" y="19.5" width="14.5" height="14.5" fill="#00A4EF" />
        <rect x="19.5" y="19.5" width="14.5" height="14.5" fill="#FFB900" />
      </svg>
    );
  }

  if (key === 'asus') {
    return (
      <span
        className="font-black text-[18px] tracking-tight text-[#003B73] select-none"
        style={{ fontFamily: 'system-ui, -apple-system, sans-serif', letterSpacing: '0.04em' }}
      >
        ASUS
      </span>
    );
  }

  if (key === 'acer') {
    return (
      <span
        className="font-extrabold text-[21px] lowercase tracking-tight text-[#83B81A] select-none"
        style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
      >
        acer
      </span>
    );
  }

  if (key === 'msi') {
    return (
      <div className="inline-flex items-center gap-1.5" aria-label="MSI">
        <svg viewBox="0 0 36 40" className="w-6 h-7">
          <path
            d="M18 2L33 8v12c0 9.5-6.4 15.8-15 18C9.4 35.8 3 29.5 3 20V8L18 2z"
            fill="#E11D2B"
          />
          <path
            d="M11 26V14l4.5 5 2.5-3.5L20.5 19 25 14v12h-2.8v-6.2L18 23.5l-4.2-3.7V26H11z"
            fill="#FFFFFF"
          />
        </svg>
        <span className="font-black text-base tracking-tight text-[#111827]">MSI</span>
      </div>
    );
  }

  if (key === 'apple') {
    return (
      <div className="inline-flex items-center gap-1.5 text-slate-900">
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden="true">
          <path d="M16.36 12.76c-.03-2.55 2.08-3.78 2.18-3.84-1.19-1.74-3.04-1.98-3.69-2.01-1.57-.16-3.07.93-3.87.93-.8 0-2.04-.91-3.36-.88-1.73.03-3.33 1.01-4.22 2.56-1.8 3.12-.46 7.75 1.29 10.28.86 1.24 1.88 2.63 3.22 2.58 1.29-.05 1.78-.83 3.34-.83 1.56 0 2 .83 3.36.8 1.39-.02 2.27-1.26 3.12-2.51.99-1.44 1.39-2.84 1.42-2.91-.03-.01-2.76-1.06-2.79-4.17Zm-2.54-7.49c.71-.86 1.19-2.06 1.06-3.27-1.02.04-2.26.68-2.99 1.54-.66.76-1.23 1.98-1.08 3.15 1.14.09 2.3-.58 3.01-1.42Z" />
        </svg>
        <span className="font-bold text-sm tracking-tight">Apple</span>
      </div>
    );
  }

  return (
    <span className="font-extrabold text-sm tracking-tight text-slate-800 px-2 truncate max-w-full">
      {formatOfficialBrandName(brand)}
    </span>
  );
}

export function TopBrandsSection({
  homePage,
  brands = [],
  selectedBrand,
  onSelectBrand,
  sectionVisibility,
}: TopBrandsSectionProps) {
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});

  const showcaseItems = React.useMemo(() => {
    if (Array.isArray(homePage.topBrandLogos)) {
      return homePage.topBrandLogos.filter((item) => item && item.name.trim().length > 0);
    }

    const base = createDefaultTopBrandLogos();
    const seen = new Set(base.map((b) => b.name.toLowerCase()));
    for (const item of brands) {
      if (item.active === false) continue;
      const official = formatOfficialBrandName(item.name);
      if (official && !seen.has(official.toLowerCase()) && base.length < 7) {
        seen.add(official.toLowerCase());
        base.push({ id: `brand-${official.toLowerCase()}`, name: official, logoUrl: '' });
      }
    }
    return base;
  }, [homePage.topBrandLogos, brands]);

  if (sectionVisibility.shopByBrand === false || showcaseItems.length === 0) {
    return null;
  }

  const rawTitle = homePage.shopByBrandTitle?.trim();
  const displayTitle =
    !rawTitle || rawTitle === 'Shop by Brand' ? 'Top Brands' : rawTitle;

  const isExactSeven = showcaseItems.length === 7;

  return (
    <section className="space-y-4">
      <div className="text-center space-y-0.5">
        <h3 className="text-lg sm:text-xl font-bold tracking-tight">
          {renderTwoToneHeading(displayTitle, 'Top', 'Brands')}
        </h3>
        {homePage.shopByBrandSubtitle?.trim() && (
          <p className="text-xs sm:text-sm text-slate-500">
            {homePage.shopByBrandSubtitle}
          </p>
        )}
      </div>

      <div
        className={
          isExactSeven
            ? 'flex lg:grid lg:grid-cols-7 gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory'
            : 'flex lg:flex-wrap lg:justify-center gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory'
        }
      >
        {showcaseItems.map((brandItem) => {
          const brandName = brandItem.name.trim();
          const isSelected =
            selectedBrand !== 'All' &&
            formatOfficialBrandName(selectedBrand).toLowerCase() ===
              formatOfficialBrandName(brandName).toLowerCase();
          const logoUrl = brandItem.logoUrl?.trim() ?? '';
          const logoErrorKey = `${brandItem.id}:${logoUrl}`;
          const hasValidLogo = Boolean(logoUrl) && !brokenLogoIds[logoErrorKey];

          return (
            <button
              key={brandItem.id}
              type="button"
              onClick={() => onSelectBrand(brandName)}
              aria-pressed={isSelected}
              className={`shrink-0 ${
                isExactSeven ? 'w-[132px] lg:w-auto' : 'w-[132px] lg:w-[148px]'
              } snap-start h-[68px] sm:h-[74px] rounded-2xl bg-white border flex items-center justify-center px-3.5 transition-all duration-200 cursor-pointer ${
                isSelected
                  ? 'border-[#EF4A23] ring-1 ring-[#EF4A23] bg-orange-50/20 shadow-sm'
                  : 'border-slate-200/90 hover:border-[#EF4A23]/80 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.2)]'
              }`}
              title={`Browse ${brandName} laptops & products`}
            >
              {hasValidLogo ? (
                <img
                  src={logoUrl}
                  alt={brandName}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenLogoIds((prev) => ({ ...prev, [logoErrorKey]: true }))
                  }
                  className="max-h-10 sm:max-h-11 max-w-[110px] w-auto h-auto object-contain"
                />
              ) : (
                <BrandWordmark brand={brandName} />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function HomeShowcaseSections({
  homePage,
  settings,
  sectionVisibility,
  brokenImages,
  onImageError,
}: HomeShowcaseSectionsProps) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const customerPhotos: HomeCustomerPhoto[] =
    homePage.customerPhotos && homePage.customerPhotos.length > 0
      ? homePage.customerPhotos
      : createDefaultCustomerPhotos();

  const facebookHref = normalizeExternalUrl(
    homePage.happyCustomersFacebookUrl || homePage.footer?.facebookUrl
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % customerPhotos.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null
            ? null
            : (prev - 1 + customerPhotos.length) % customerPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, customerPhotos.length]);

  const activePhoto =
    lightboxIdx !== null ? customerPhotos[lightboxIdx] ?? null : null;

  return (
    <div className="space-y-8">
      {/* Happy Customers */}
      {sectionVisibility.happyCustomers !== false && customerPhotos.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              {renderTwoToneHeading(
                homePage.happyCustomersTitle || 'Happy Customers',
                'Happy',
                'Customers'
              )}
            </h2>
            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-[#EF4A23] hover:text-[#d83e19] hover:underline whitespace-nowrap shrink-0"
            >
              {homePage.happyCustomersFacebookLabel || 'See all on Facebook'}
            </a>
          </div>

          <div className="flex lg:grid lg:grid-cols-12 gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory">
            {customerPhotos.slice(0, 5).map((photo, idx) => {
              const isWideCenter = idx === 2;
              const imgKey = `cust_showcase_${photo.id}_${idx}`;
              const widthClasses = isWideCenter
                ? 'w-[270px] sm:w-[320px] lg:w-auto lg:col-span-4'
                : 'w-[155px] sm:w-[175px] lg:w-auto lg:col-span-2';

              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className={`group relative shrink-0 snap-start h-[205px] sm:h-[225px] rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer text-left ${widthClasses}`}
                  aria-label={photo.caption || photo.customerName || `Happy customer ${idx + 1}`}
                >
                  {photo.imageUrl && !brokenImages[imgKey] ? (
                    <img
                      src={photo.imageUrl}
                      alt={
                        photo.caption ||
                        `${photo.customerName || 'Happy Customer'} — ${settings.shopName}`
                      }
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => onImageError(imgKey)}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-900 flex flex-col items-center justify-center p-3 text-center text-white">
                      <Camera className="w-6 h-6 text-[#EF4A23] mb-1.5" />
                      <p className="text-xs font-semibold line-clamp-2">
                        {photo.customerName || 'Happy Customer'}
                      </p>
                    </div>
                  )}

                  {(photo.customerName || photo.productName) && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      {photo.customerName && (
                        <p className="text-xs font-bold text-white truncate">
                          {photo.customerName}
                        </p>
                      )}
                      {photo.productName && (
                        <p className="text-[11px] text-amber-300 truncate">
                          {photo.productName}
                        </p>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Customer Photo Lightbox Modal */}
      {activePhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="bg-white rounded-xl overflow-hidden max-w-xl w-full shadow-2xl border border-slate-200 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-900 max-h-[70vh] flex items-center justify-center">
              <img
                src={activePhoto.imageUrl}
                alt={activePhoto.caption || activePhoto.customerName || 'Happy Customer'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {customerPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx(
                        (lightboxIdx - 1 + customerPhotos.length) %
                          customerPhotos.length
                      )
                    }
                    aria-label="Previous customer photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx + 1) % customerPhotos.length)
                    }
                    aria-label="Next customer photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
            {(activePhoto.customerName || activePhoto.productName || activePhoto.caption) && (
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {activePhoto.customerName && (
                    <p className="text-sm font-bold text-slate-900">
                      {activePhoto.customerName}
                    </p>
                  )}
                  {activePhoto.productName && (
                    <p className="text-xs font-semibold text-[#EF4A23]">
                      {activePhoto.productName}
                    </p>
                  )}
                  {activePhoto.caption && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      {activePhoto.caption}
                    </p>
                  )}
                </div>
                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-[#3749BB] hover:underline whitespace-nowrap shrink-0"
                >
                  {homePage.happyCustomersFacebookLabel || 'See all on Facebook'}
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
