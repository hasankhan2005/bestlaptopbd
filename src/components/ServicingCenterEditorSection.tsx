import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Plus,
  RotateCcw,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  HomeServicingBrandItem,
  HomeServicingCenterConfig,
  HomeServicingFeaturedItem,
  HomeServicingHeroSlide,
  HomeServicingStepItem,
} from '../types/store';
import { createDefaultServicingCenterConfig } from '../data/seedData';
import { generateId } from '../utils/format';
import { BrandWordmark } from './HomeShowcaseSections';

type ServicingSubTab = 'companies' | 'hero' | 'services' | 'steps' | 'desk';

interface ServicingCenterEditorSectionProps {
  config?: HomeServicingCenterConfig;
  defaultShopName: string;
  defaultHotline: string;
  defaultWhatsapp?: string;
  defaultAddress: string;
  defaultWarrantyNote?: string;
  onChange: (next: HomeServicingCenterConfig) => void;
  onUploadImage: (
    file: File | undefined,
    onResult: (url: string) => void,
    maxDim?: number,
    quality?: number
  ) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const SUB_TABS: { id: ServicingSubTab; label: string }[] = [
  { id: 'companies', label: 'Company Names' },
  { id: 'hero', label: 'Hero Banners' },
  { id: 'services', label: 'Featured Services' },
  { id: 'steps', label: 'Form & Steps' },
  { id: 'desk', label: 'Service Desk Info' },
];

function moveArrayItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export function ServicingCenterEditorSection({
  config,
  defaultShopName,
  defaultHotline,
  defaultWhatsapp,
  defaultAddress,
  defaultWarrantyNote,
  onChange,
  onUploadImage,
  onNotify,
}: ServicingCenterEditorSectionProps) {
  const defaults = createDefaultServicingCenterConfig();
  const current: HomeServicingCenterConfig = {
    ...defaults,
    ...(config ?? {}),
    heroSlides:
      Array.isArray(config?.heroSlides) && config!.heroSlides.length > 0
        ? config!.heroSlides
        : defaults.heroSlides ?? [],
    brands:
      Array.isArray(config?.brands)
        ? config!.brands
        : defaults.brands ?? [],
    steps:
      Array.isArray(config?.steps) && config!.steps.length > 0
        ? config!.steps
        : defaults.steps ?? [],
    featuredServices:
      Array.isArray(config?.featuredServices) && config!.featuredServices.length > 0
        ? config!.featuredServices
        : defaults.featuredServices ?? [],
  };

  const heroSlides = current.heroSlides ?? [];
  const brands = current.brands ?? [];
  const steps = current.steps ?? [];
  const featuredServices = current.featuredServices ?? [];

  const [subTab, setSubTab] = useState<ServicingSubTab>('companies');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyLogoUrl, setNewCompanyLogoUrl] = useState('');
  const [newCompanyServiceLabel, setNewCompanyServiceLabel] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const patchConfig = (patch: Partial<HomeServicingCenterConfig>) => {
    onChange({
      ...current,
      ...patch,
    });
  };

  const handleAddCompany = () => {
    const cleanName = newCompanyName.trim();
    if (!cleanName) {
      onNotify('Please enter a company name (e.g. Samsung, Gigabyte, Walton).', 'error');
      return;
    }
    const item: HomeServicingBrandItem = {
      id: generateId('srvb'),
      name: cleanName,
      logoUrl: newCompanyLogoUrl.trim(),
      serviceLabel: newCompanyServiceLabel.trim() || `${cleanName} Laptop Service`,
    };
    patchConfig({ brands: [...brands, item] });
    setNewCompanyName('');
    setNewCompanyLogoUrl('');
    setNewCompanyServiceLabel('');
    onNotify(`${cleanName} added to Servicing Center!`, 'success');
  };

  const handleAddSlide = () => {
    const item: HomeServicingHeroSlide = {
      id: generateId('srvs'),
      headlineTop: 'ল্যাপটপ ও ডিভাইসের',
      headlineAccent: 'দ্রুত ও নির্ভরযোগ্য',
      headlineBottom: 'সার্ভিসিং সাপোর্ট',
      brandNote: `এখন ${defaultShopName || 'বেস্ট ল্যাপটপ বিডি'}-তে`,
      imageUrl: '',
    };
    patchConfig({ heroSlides: [...heroSlides, item] });
    onNotify('New Servicing hero slide added.', 'success');
  };

  const handleAddStep = () => {
    const item: HomeServicingStepItem = {
      id: generateId('srvstep'),
      title: `Step ${steps.length + 1}`,
      description: 'Describe what happens during this servicing stage.',
    };
    patchConfig({ steps: [...steps, item] });
    onNotify('New process step added.', 'success');
  };

  const handleAddService = () => {
    const item: HomeServicingFeaturedItem = {
      id: generateId('srvitem'),
      title: 'New Repair Service',
      startingPrice: 500,
      imageUrl: '',
      summary: 'Professional diagnostic and repair service',
    };
    patchConfig({ featuredServices: [...featuredServices, item] });
    onNotify('New featured service card added.', 'success');
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-4 bg-[#081621] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-lg bg-[#EF4A23]/20 border border-[#EF4A23]/40 text-[#EF4A23] flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold">
              Servicing Center Page Editor
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              নতুন কোম্পানির নাম যোগ করুন এবং ব্যানার, সার্ভিস কার্ড, ধাপ ও যোগাযোগের সব তথ্য পরিবর্তন করুন।
            </p>
          </div>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg border border-white/15 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Servicing</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 bg-white/10 border border-white/25 rounded-lg px-2.5 py-1">
            <span className="text-xs text-amber-200 font-medium">Reset to default?</span>
            <button
              type="button"
              onClick={() => {
                onChange(createDefaultServicingCenterConfig());
                setConfirmReset(false);
                onNotify('Servicing Center reset to default.', 'info');
              }}
              className="px-2 py-1 text-xs font-bold bg-[#EF4A23] text-white rounded cursor-pointer"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-2 py-1 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              No
            </button>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            const count =
              tab.id === 'companies'
                ? brands.length
                : tab.id === 'hero'
                ? heroSlides.length
                : tab.id === 'services'
                ? featuredServices.length
                : tab.id === 'steps'
                ? steps.length
                : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#3749BB] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`text-[11px] font-mono-num ${
                      active ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* 1. COMPANIES / BRANDS STRIP */}
        {subTab === 'companies' && (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Add New Company / Brand
                </h3>
                <span className="text-[11px] text-slate-500">
                  Shown in the Servicing Center brand strip
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="e.g. Samsung, Apple, Gigabyte, Walton"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Service Label (on click)
                  </label>
                  <input
                    type="text"
                    value={newCompanyServiceLabel}
                    onChange={(e) => setNewCompanyServiceLabel(e.target.value)}
                    placeholder={
                      newCompanyName.trim()
                        ? `${newCompanyName.trim()} Laptop Service`
                        : 'e.g. Apple MacBook Service'
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Custom Logo URL (optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newCompanyLogoUrl}
                      onChange={(e) => setNewCompanyLogoUrl(e.target.value)}
                      placeholder="Leave empty for auto logo/name"
                      className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <label className="min-h-[38px] px-2.5 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0" title="Upload company logo">
                      <ImagePlus className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          onUploadImage(e.target.files?.[0], setNewCompanyLogoUrl, 480, 0.85);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddCompany}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Company</span>
                </button>
              </div>
            </div>

            {brands.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                No companies added yet. Add a company name above.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {brands.map((brand, idx) => (
                  <div
                    key={brand.id}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 min-w-[74px] px-2 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {brand.logoUrl ? (
                            <img
                              src={brand.logoUrl}
                              alt={brand.name}
                              className="max-h-7 max-w-[66px] object-contain"
                            />
                          ) : (
                            <BrandWordmark brand={brand.name} />
                          )}
                        </div>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {idx + 1}. {brand.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => patchConfig({ brands: moveArrayItem(brands, idx, -1) })}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === brands.length - 1}
                          onClick={() => patchConfig({ brands: moveArrayItem(brands, idx, 1) })}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchConfig({ brands: brands.filter((b) => b.id !== brand.id) })
                          }
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove company"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Company Name
                        </label>
                        <input
                          type="text"
                          value={brand.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            patchConfig({
                              brands: brands.map((b) =>
                                b.id === brand.id ? { ...b, name: val } : b
                              ),
                            });
                          }}
                          className="w-full min-h-[36px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Service Label (auto-filled on click)
                        </label>
                        <input
                          type="text"
                          value={brand.serviceLabel ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            patchConfig({
                              brands: brands.map((b) =>
                                b.id === brand.id ? { ...b, serviceLabel: val } : b
                              ),
                            });
                          }}
                          placeholder={`${brand.name} Laptop Service`}
                          className="w-full min-h-[36px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Custom Logo URL / Upload
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={brand.logoUrl ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            patchConfig({
                              brands: brands.map((b) =>
                                b.id === brand.id ? { ...b, logoUrl: val } : b
                              ),
                            });
                          }}
                          placeholder="Auto wordmark if empty"
                          className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                        <label className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              onUploadImage(
                                e.target.files?.[0],
                                (url) =>
                                  patchConfig({
                                    brands: brands.map((b) =>
                                      b.id === brand.id ? { ...b, logoUrl: url } : b
                                    ),
                                  }),
                                480,
                                0.85
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. HERO BANNER SLIDES */}
        {subTab === 'hero' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Customize the sliding banners at the top of the Servicing Center page. Leave Image URL blank to use the default service photography.
              </p>
              <button
                type="button"
                onClick={handleAddSlide}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Hero Slide</span>
              </button>
            </div>

            <div className="space-y-3">
              {heroSlides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Slide {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          patchConfig({ heroSlides: moveArrayItem(heroSlides, idx, -1) })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-35 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === heroSlides.length - 1}
                        onClick={() =>
                          patchConfig({ heroSlides: moveArrayItem(heroSlides, idx, 1) })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-35 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={heroSlides.length <= 1}
                        onClick={() =>
                          patchConfig({
                            heroSlides: heroSlides.filter((s) => s.id !== slide.id),
                          })
                        }
                        className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 disabled:opacity-35 cursor-pointer"
                        title="Remove slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Headline Top (Amber)
                      </label>
                      <input
                        type="text"
                        value={slide.headlineTop}
                        onChange={(e) =>
                          patchConfig({
                            heroSlides: heroSlides.map((s) =>
                              s.id === slide.id ? { ...s, headlineTop: e.target.value } : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Headline Accent (Amber)
                      </label>
                      <input
                        type="text"
                        value={slide.headlineAccent}
                        onChange={(e) =>
                          patchConfig({
                            heroSlides: heroSlides.map((s) =>
                              s.id === slide.id ? { ...s, headlineAccent: e.target.value } : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Headline Bottom (White)
                      </label>
                      <input
                        type="text"
                        value={slide.headlineBottom}
                        onChange={(e) =>
                          patchConfig({
                            heroSlides: heroSlides.map((s) =>
                              s.id === slide.id ? { ...s, headlineBottom: e.target.value } : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Subtitle / Brand Note
                      </label>
                      <input
                        type="text"
                        value={slide.brandNote}
                        onChange={(e) =>
                          patchConfig({
                            heroSlides: heroSlides.map((s) =>
                              s.id === slide.id ? { ...s, brandNote: e.target.value } : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Banner Image URL / Upload (optional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={slide.imageUrl ?? ''}
                        onChange={(e) =>
                          patchConfig({
                            heroSlides: heroSlides.map((s) =>
                              s.id === slide.id ? { ...s, imageUrl: e.target.value } : s
                            ),
                          })
                        }
                        placeholder="Leave blank to use default technician photo"
                        className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      <label className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            onUploadImage(
                              e.target.files?.[0],
                              (url) =>
                                patchConfig({
                                  heroSlides: heroSlides.map((s) =>
                                    s.id === slide.id ? { ...s, imageUrl: url } : s
                                  ),
                                }),
                              1200,
                              0.82
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. FEATURED SERVICES CARDS */}
        {subTab === 'services' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Section Heading
                </label>
                <input
                  type="text"
                  value={current.featuredTitle ?? ''}
                  onChange={(e) => patchConfig({ featuredTitle: e.target.value })}
                  placeholder="Featured Services"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Section Subtitle
                </label>
                <input
                  type="text"
                  value={current.featuredSubtitle ?? ''}
                  onChange={(e) => patchConfig({ featuredSubtitle: e.target.value })}
                  placeholder="Get your Tech product repair services from Experts!"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddService}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Service Card</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {featuredServices.map((srv, idx) => (
                <div
                  key={srv.id}
                  className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {idx + 1}. {srv.title}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          patchConfig({
                            featuredServices: moveArrayItem(featuredServices, idx, -1),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === featuredServices.length - 1}
                        onClick={() =>
                          patchConfig({
                            featuredServices: moveArrayItem(featuredServices, idx, 1),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={featuredServices.length <= 1}
                        onClick={() =>
                          patchConfig({
                            featuredServices: featuredServices.filter((s) => s.id !== srv.id),
                          })
                        }
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 disabled:opacity-35 cursor-pointer"
                        title="Remove service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Service Title
                      </label>
                      <input
                        type="text"
                        value={srv.title}
                        onChange={(e) =>
                          patchConfig({
                            featuredServices: featuredServices.map((s) =>
                              s.id === srv.id ? { ...s, title: e.target.value } : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Starts From (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={srv.startingPrice}
                        onChange={(e) =>
                          patchConfig({
                            featuredServices: featuredServices.map((s) =>
                              s.id === srv.id
                                ? { ...s, startingPrice: Math.max(0, Number(e.target.value) || 0) }
                                : s
                            ),
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Short Description
                    </label>
                    <input
                      type="text"
                      value={srv.summary ?? ''}
                      onChange={(e) =>
                        patchConfig({
                          featuredServices: featuredServices.map((s) =>
                            s.id === srv.id ? { ...s, summary: e.target.value } : s
                          ),
                        })
                      }
                      className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Card Image URL / Upload (optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={srv.imageUrl ?? ''}
                        onChange={(e) =>
                          patchConfig({
                            featuredServices: featuredServices.map((s) =>
                              s.id === srv.id ? { ...s, imageUrl: e.target.value } : s
                            ),
                          })
                        }
                        placeholder="Leave empty for default photo"
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      <label className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            onUploadImage(
                              e.target.files?.[0],
                              (url) =>
                                patchConfig({
                                  featuredServices: featuredServices.map((s) =>
                                    s.id === srv.id ? { ...s, imageUrl: url } : s
                                  ),
                                }),
                              720,
                              0.82
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. FORM HEADINGS & PROCESS STEPS */}
        {subTab === 'steps' && (
          <div className="space-y-5">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Service Request Form Labels
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Form Eyebrow
                  </label>
                  <input
                    type="text"
                    value={current.formEyebrow ?? ''}
                    onChange={(e) => patchConfig({ formEyebrow: e.target.value })}
                    placeholder="Fill The Form"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Form Title
                  </label>
                  <input
                    type="text"
                    value={current.formTitle ?? ''}
                    onChange={(e) => patchConfig({ formTitle: e.target.value })}
                    placeholder="Get Help From Experts"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Submit Button Text
                  </label>
                  <input
                    type="text"
                    value={current.submitButtonText ?? ''}
                    onChange={(e) => patchConfig({ submitButtonText: e.target.value })}
                    placeholder="Submit Your Request"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Steps Eyebrow
                  </label>
                  <input
                    type="text"
                    value={current.stepsEyebrow ?? ''}
                    onChange={(e) => patchConfig({ stepsEyebrow: e.target.value })}
                    placeholder="Get Served"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Steps Heading
                  </label>
                  <input
                    type="text"
                    value={current.stepsTitle ?? ''}
                    onChange={(e) => patchConfig({ stepsTitle: e.target.value })}
                    placeholder="Follow These Simple Steps"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Step</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {steps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Step {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => patchConfig({ steps: moveArrayItem(steps, idx, -1) })}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === steps.length - 1}
                          onClick={() => patchConfig({ steps: moveArrayItem(steps, idx, 1) })}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={steps.length <= 1}
                          onClick={() =>
                            patchConfig({ steps: steps.filter((st) => st.id !== step.id) })
                          }
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={step.title}
                      onChange={(e) =>
                        patchConfig({
                          steps: steps.map((st) =>
                            st.id === step.id ? { ...st, title: e.target.value } : st
                          ),
                        })
                      }
                      placeholder="Step title"
                      className="w-full min-h-[36px] px-2.5 py-1 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <textarea
                      rows={2}
                      value={step.description}
                      onChange={(e) =>
                        patchConfig({
                          steps: steps.map((st) =>
                            st.id === step.id ? { ...st, description: e.target.value } : st
                          ),
                        })
                      }
                      placeholder="Step description"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. SERVICE DESK CONTACT & HOURS */}
        {subTab === 'desk' && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <p className="text-xs text-slate-600">
              Leave any contact field empty to automatically use your main Shop Settings.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Service Desk Title
                </label>
                <input
                  type="text"
                  value={current.deskTitle ?? ''}
                  onChange={(e) => patchConfig({ deskTitle: e.target.value })}
                  placeholder={`${defaultShopName || 'Best Laptop BD'} Service Desk`}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Opening Hours Text
                </label>
                <input
                  type="text"
                  value={current.hoursText ?? ''}
                  onChange={(e) => patchConfig({ hoursText: e.target.value })}
                  placeholder="10:30 AM – 8:00 PM (Closed Tuesday)"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Hotline Number (override)
                </label>
                <input
                  type="text"
                  value={current.hotline ?? ''}
                  onChange={(e) => patchConfig({ hotline: e.target.value })}
                  placeholder={defaultHotline || '+880 1711-000000'}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  WhatsApp Number (override)
                </label>
                <input
                  type="text"
                  value={current.whatsappNumber ?? ''}
                  onChange={(e) => patchConfig({ whatsappNumber: e.target.value })}
                  placeholder={defaultWhatsapp || defaultHotline || '01711000000'}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Service Desk Address (override)
                </label>
                <input
                  type="text"
                  value={current.address ?? ''}
                  onChange={(e) => patchConfig({ address: e.target.value })}
                  placeholder={defaultAddress}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Warranty / Support Note (override)
                </label>
                <input
                  type="text"
                  value={current.warrantyNote ?? ''}
                  onChange={(e) => patchConfig({ warrantyNote: e.target.value })}
                  placeholder={defaultWarrantyNote || 'Official service warranty available'}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
