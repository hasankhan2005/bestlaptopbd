import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  Laptop,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { HomeBannerSlide, PRODUCT_CATEGORIES, ProductCategory } from '../types/store';
import { PRIMARY_ADMIN_EMAIL } from '../firebase';
import { ShopGoogleMap } from './ShopGoogleMap';
import { uploadStoreImageWithFallback } from '../utils/firebaseStorage';
import { generateId } from '../utils/format';
import {
  playOrderNotificationSound,
  primeOrderNotificationAudio,
} from '../utils/notificationSound';

interface WhatsAppServerStatus {
  configured: boolean;
  enabled: boolean;
  source: 'env' | 'runtime' | 'none';
  phoneNumberIdMasked: string;
  hasAccessToken: boolean;
  ownerAlertPhone: string;
  updatedAt: string | null;
}

function buildWaTestHref(rawPhone: string, shopName: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  let normalized = digits;
  if (digits.length === 11 && digits.startsWith('01')) {
    normalized = `88${digits}`;
  } else if (digits.length === 10 && digits.startsWith('1')) {
    normalized = `880${digits}`;
  }
  if (normalized.length < 11) return null;
  const text = [
    `✅ Test Order Alert — ${shopName || 'Best Laptop BD'}`,
    'Your WhatsApp alert number is connected for order notifications.',
  ].join('\n');
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function SettingsView() {
  const {
    state,
    updateSettings,
    updateHomePage,
    exportBackup,
    importBackup,
    resetToSampleData,
    lastBackupDate,
    backupNeededToday,
    isFirebaseAdmin,
    ownerSessionUnlocked,
    staffUser,
    sessionRestoreReady,
    firebaseUser,
    adminRole,
    cloudSynced,
    getApiAuthHeader,
    adminSignInGoogle,
    adminSignOut,
    syncLocalDataToCloud,
    orderSoundEnabled,
    setOrderSoundEnabled,
    notify,
  } = useStore();
  const isOwner = adminRole === 'owner';

  const [shopName, setShopName] = useState(state.settings.shopName);
  const [address, setAddress] = useState(state.settings.address);
  const [phone, setPhone] = useState(state.settings.phone);
  const [whatsappNumber, setWhatsappNumber] = useState(
    state.settings.whatsappNumber || ''
  );
  const [defaultDeliveryCharge, setDefaultDeliveryCharge] = useState(
    String(state.settings.defaultDeliveryCharge ?? 0)
  );
  const [insideDhakaCharge, setInsideDhakaCharge] = useState(
    String(state.settings.insideDhakaDeliveryCharge ?? state.settings.defaultDeliveryCharge ?? 100)
  );
  const [outsideDhakaCharge, setOutsideDhakaCharge] = useState(
    String(state.settings.outsideDhakaDeliveryCharge ?? 150)
  );

  const [lowStockLimit, setLowStockLimit] = useState(
    String(state.settings.lowStockLimit)
  );
  const [warrantyNote, setWarrantyNote] = useState(state.settings.warrantyNote);
  const [adminPin, setAdminPin] = useState('');
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [logoUrl, setLogoUrl] = useState(state.settings.logoUrl || '');
  const [facebookUrl, setFacebookUrl] = useState(
    state.homePage?.footer?.facebookUrl ?? 'https://www.facebook.com'
  );
  const [youtubeUrl, setYoutubeUrl] = useState(
    state.homePage?.footer?.youtubeUrl ?? 'https://www.youtube.com'
  );
  const [instagramUrl, setInstagramUrl] = useState(
    state.homePage?.footer?.instagramUrl ?? 'https://www.instagram.com'
  );
  const [slides, setSlides] = useState<HomeBannerSlide[]>(
    () => state.homePage?.slides ?? []
  );
  const [savedFlash, setSavedFlash] = useState(false);
  const isDirtyRef = useRef(false);
  const savedTimerRef = useRef<number | null>(null);

  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isDirtyRef.current) return;
    setShopName(state.settings.shopName || 'Best Laptop BD');
    setAddress(state.settings.address || '');
    setPhone(state.settings.phone || '');
    setWhatsappNumber(state.settings.whatsappNumber || '');
    setDefaultDeliveryCharge(String(state.settings.defaultDeliveryCharge ?? 0));
    setInsideDhakaCharge(
      String(state.settings.insideDhakaDeliveryCharge ?? state.settings.defaultDeliveryCharge ?? 100)
    );
    setOutsideDhakaCharge(String(state.settings.outsideDhakaDeliveryCharge ?? 150));
    setLowStockLimit(String(state.settings.lowStockLimit ?? 3));
    setWarrantyNote(state.settings.warrantyNote || '');
    setLogoUrl(state.settings.logoUrl || '');
    setFacebookUrl(state.homePage?.footer?.facebookUrl ?? 'https://www.facebook.com');
    setYoutubeUrl(state.homePage?.footer?.youtubeUrl ?? 'https://www.youtube.com');
    setInstagramUrl(state.homePage?.footer?.instagramUrl ?? 'https://www.instagram.com');
    if (Array.isArray(state.homePage?.slides)) {
      setSlides(state.homePage.slides);
    }
  }, [state.settings, state.homePage]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const markDirty = () => {
    isDirtyRef.current = true;
    setSavedFlash(false);
  };

  // WhatsApp Order Alerts state (Cloud API token stored securely on server only, never in browser)
  const [waStatus, setWaStatus] = useState<WhatsAppServerStatus | null>(null);
  const [waLoadingStatus, setWaLoadingStatus] = useState(false);
  const [waAlertPhoneInput, setWaAlertPhoneInput] = useState(
    state.settings.whatsappNumber || ''
  );
  const [waPhoneNumberIdInput, setWaPhoneNumberIdInput] = useState('');
  const [waAccessTokenInput, setWaAccessTokenInput] = useState('');
  const [waShowAccessToken, setWaShowAccessToken] = useState(false);
  const [waEnabled, setWaEnabled] = useState(true);
  const [waSaving, setWaSaving] = useState(false);
  const [waTesting, setWaTesting] = useState(false);
  const [waServerOnline, setWaServerOnline] = useState(true);
  const [waTestLink, setWaTestLink] = useState<string | null>(null);
  const [waHasAuth, setWaHasAuth] = useState(false);

  const fetchWhatsAppStatus = useCallback(async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    const hasAuth = Boolean(authHeader) || hasCookieSession;
    setWaHasAuth(hasAuth);
    if (!hasAuth) {
      setWaStatus(null);
      return;
    }
    setWaLoadingStatus(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/admin/whatsapp/status', {
        credentials: 'include',
        headers,
      });
      const ct = res.headers.get('content-type') || '';
      if ((res.status === 404 || res.status === 405) && !ct.includes('application/json')) {
        setWaServerOnline(false);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as Partial<WhatsAppServerStatus> & {
        ok?: boolean;
      };
      if (res.ok && data.ok) {
        setWaServerOnline(true);
        setWaStatus({
          configured: Boolean(data.configured),
          enabled: Boolean(data.enabled),
          source: data.source ?? 'none',
          phoneNumberIdMasked: data.phoneNumberIdMasked || '',
          hasAccessToken: Boolean(data.hasAccessToken),
          ownerAlertPhone: data.ownerAlertPhone || '',
          updatedAt: data.updatedAt ?? null,
        });
        if (data.ownerAlertPhone) {
          setWaAlertPhoneInput(data.ownerAlertPhone);
        }
        setWaEnabled(data.configured ? Boolean(data.enabled) : true);
      }
    } catch {
      setWaServerOnline(false);
    } finally {
      setWaLoadingStatus(false);
    }
  }, [getApiAuthHeader, ownerSessionUnlocked, staffUser]);

  useEffect(() => {
    void fetchWhatsAppStatus();
  }, [fetchWhatsAppStatus, sessionRestoreReady, isFirebaseAdmin, ownerSessionUnlocked]);

  useEffect(() => {
    if (!waAlertPhoneInput && state.settings.whatsappNumber) {
      setWaAlertPhoneInput(state.settings.whatsappNumber);
    }
  }, [state.settings.whatsappNumber, waAlertPhoneInput]);

  const handleSaveWhatsAppConfig = async () => {
    const cleanPhone = waAlertPhoneInput.trim();
    const cleanPhoneId = waPhoneNumberIdInput.trim();
    const cleanToken = waAccessTokenInput.trim();
    if (!cleanPhone && !waStatus?.configured && (!cleanPhoneId || !cleanToken)) {
      notify('Enter your WhatsApp alert number first.', 'error');
      return;
    }

    // Always persist the linked WhatsApp alert number to store settings/Firestore (works on Vercel too)
    if (cleanPhone) {
      setWhatsappNumber(cleanPhone);
      updateSettings({ whatsappNumber: cleanPhone });
      setWaTestLink(buildWaTestHref(cleanPhone, shopName || state.settings.shopName));
    }

    if (!waServerOnline) {
      notify('WhatsApp alert number saved! Direct WhatsApp links are ready.', 'success');
      return;
    }

    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) {
      notify('Unlock as Owner or sign in with Settings permission first.', 'error');
      return;
    }

    setWaSaving(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/admin/whatsapp/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          ownerAlertPhone: cleanPhone || undefined,
          phoneNumberId: cleanPhoneId || undefined,
          accessToken: cleanToken || undefined,
          enabled: waEnabled,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if ((res.status === 404 || res.status === 405) && !ct.includes('application/json')) {
        setWaServerOnline(false);
        notify('WhatsApp alert number saved for direct links!', 'success');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as Partial<WhatsAppServerStatus> & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not save WhatsApp settings.', 'error');
        return;
      }
      setWaStatus({
        configured: Boolean(data.configured),
        enabled: Boolean(data.enabled),
        source: data.source ?? 'runtime',
        phoneNumberIdMasked: data.phoneNumberIdMasked || '',
        hasAccessToken: Boolean(data.hasAccessToken),
        ownerAlertPhone: data.ownerAlertPhone || cleanPhone,
        updatedAt: data.updatedAt ?? null,
      });
      setWaPhoneNumberIdInput('');
      setWaAccessTokenInput('');
      notify(
        data.configured
          ? 'WhatsApp Cloud API settings saved securely on server!'
          : 'WhatsApp alert number saved!',
        'success'
      );
    } catch {
      notify('WhatsApp number saved locally. Server API unreachable right now.', 'info');
    } finally {
      setWaSaving(false);
    }
  };

  const handleSendWhatsAppTest = async () => {
    const cleanPhone = (waAlertPhoneInput || state.settings.whatsappNumber || '').trim();
    const directHref = buildWaTestHref(cleanPhone, shopName || state.settings.shopName);
    if (!cleanPhone || !directHref) {
      notify('Enter a valid WhatsApp phone number first (e.g., 01711-000000).', 'error');
      return;
    }
    setWaTestLink(directHref);

    if (!waServerOnline) {
      notify('Tap "Open WhatsApp Test" below to test your number on WhatsApp.', 'info');
      return;
    }

    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) {
      notify('Unlock as Owner or sign in with Settings permission first.', 'error');
      return;
    }
    setWaTesting(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/admin/whatsapp/test', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          ownerAlertPhone: cleanPhone,
          phoneNumberId: waPhoneNumberIdInput.trim() || undefined,
          accessToken: waAccessTokenInput.trim() || undefined,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if ((res.status === 404 || res.status === 405) && !ct.includes('application/json')) {
        setWaServerOnline(false);
        notify('Tap "Open WhatsApp Test" below to test on WhatsApp.', 'info');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sentViaApi?: boolean;
        whatsappUrl?: string;
        error?: string;
        status?: WhatsAppServerStatus;
      };
      if (data.whatsappUrl) {
        setWaTestLink(data.whatsappUrl);
      }
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not send via Cloud API. Use "Open WhatsApp Test" below.', 'error');
        return;
      }
      if (data.status) {
        setWaStatus(data.status);
        setWaEnabled(Boolean(data.status.enabled));
      }
      setWaPhoneNumberIdInput('');
      setWaAccessTokenInput('');
      if (data.sentViaApi) {
        notify('Test message sent via WhatsApp Cloud API!', 'success');
      } else {
        notify('WhatsApp link ready! Tap "Open WhatsApp Test" below.', 'info');
      }
    } catch {
      notify('Tap "Open WhatsApp Test" below to test your WhatsApp number.', 'info');
    } finally {
      setWaTesting(false);
    }
  };

  const handleClearWhatsAppConfig = async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) return;
    setWaSaving(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/admin/whatsapp/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ clear: true }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<WhatsAppServerStatus> & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not disconnect WhatsApp API.', 'error');
        return;
      }
      setWaStatus({
        configured: false,
        enabled: false,
        source: 'none',
        phoneNumberIdMasked: '',
        hasAccessToken: false,
        ownerAlertPhone: data.ownerAlertPhone || waAlertPhoneInput,
        updatedAt: data.updatedAt ?? null,
      });
      setWaPhoneNumberIdInput('');
      setWaAccessTokenInput('');
      notify('WhatsApp Cloud API disconnected from server.', 'info');
    } finally {
      setWaSaving(false);
    }
  };

  const handleLogoFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const authHeader = await getApiAuthHeader();
      const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;
      const url = await uploadStoreImageWithFallback(file, 'branding', {
        maxDim: 320,
        quality: 0.85,
        authToken: token,
        preferFirebaseStorage: isFirebaseAdmin,
      });
      setLogoUrl(url);
      updateSettings({ logoUrl: url });
    } catch {
      notify('Could not process selected logo image.', 'error');
    }
    e.target.value = '';
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      notify('Please enter your Shop Name.', 'error');
      return;
    }
    if (!phone.trim()) {
      notify('Please enter your Shop Phone number.', 'error');
      return;
    }
    const cleanNewPin = adminPin.trim();
    if (isOwner && cleanNewPin.length > 0 && (cleanNewPin.length < 4 || cleanNewPin.length > 64)) {
      notify('New Admin PIN must be between 4 and 64 characters.', 'error');
      return;
    }

    const limit = Math.max(0, Math.floor(Number(lowStockLimit) || 0));
    const delivery = Math.max(0, Math.round(Number(defaultDeliveryCharge) || 0));
    const inDhaka = Math.max(0, Math.round(Number(insideDhakaCharge) || 0));
    const outDhaka = Math.max(0, Math.round(Number(outsideDhakaCharge) || 0));
    isDirtyRef.current = false;
    updateSettings({
      shopName: shopName.trim() || 'Best Laptop BD',
      address: address.trim(),
      phone: phone.trim(),
      whatsappNumber: whatsappNumber.trim() || undefined,
      defaultDeliveryCharge: delivery,
      insideDhakaDeliveryCharge: inDhaka,
      outsideDhakaDeliveryCharge: outDhaka,
      lowStockLimit: limit,
      warrantyNote: warrantyNote.trim().slice(0, 1500),
      ...(isOwner
        ? {
            ...(cleanNewPin.length >= 4 ? { adminPin: cleanNewPin } : {}),
            allowedAdminEmails: [PRIMARY_ADMIN_EMAIL],
          }
        : {}),
      logoUrl: logoUrl.trim() || undefined,
    });
    updateHomePage(
      {
        slides: slides.length > 0 ? slides : state.homePage?.slides,
        footer: {
          ...(state.homePage?.footer ?? {}),
          facebookUrl: facebookUrl.trim(),
          youtubeUrl: youtubeUrl.trim(),
          instagramUrl: instagramUrl.trim(),
        },
      },
      { silent: true }
    );
    if (cleanNewPin.length >= 4) {
      setAdminPin('');
    }
    setSavedFlash(true);
    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedFlash(false);
    }, 3500);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setPendingImportJson(content);
    };
    reader.onerror = () => {
      notify('Could not read the selected file.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImport = () => {
    if (!pendingImportJson) return;
    const res = importBackup(pendingImportJson);
    if (res.ok === false) {
      notify(res.error, 'error');
    } else {
      // Sync local form fields with restored settings
      try {
        const parsed = JSON.parse(pendingImportJson);
        const s = parsed?.data?.settings ?? parsed?.settings;
        if (s) {
          setShopName(s.shopName ?? 'Best Laptop BD');
          setAddress(s.address ?? '');
          setPhone(s.phone ?? '');
          setWhatsappNumber(s.whatsappNumber ?? '');
          setDefaultDeliveryCharge(String(s.defaultDeliveryCharge ?? 0));
          setInsideDhakaCharge(String(s.insideDhakaDeliveryCharge ?? s.defaultDeliveryCharge ?? 100));
          setOutsideDhakaCharge(String(s.outsideDhakaDeliveryCharge ?? 150));
          setLowStockLimit(String(s.lowStockLimit ?? 3));
          setWarrantyNote(s.warrantyNote ?? '');
          setAdminPin('');
          setLogoUrl(s.logoUrl ?? '');
          isDirtyRef.current = false;
        }
        const f = parsed?.data?.homePage?.footer ?? parsed?.homePage?.footer;
        if (f) {
          setFacebookUrl(f.facebookUrl ?? 'https://www.facebook.com');
          setYoutubeUrl(f.youtubeUrl ?? 'https://www.youtube.com');
          setInstagramUrl(f.instagramUrl ?? 'https://www.instagram.com');
        }
        const sl = parsed?.data?.homePage?.slides ?? parsed?.homePage?.slides;
        if (Array.isArray(sl)) {
          setSlides(sl);
        }
      } catch {
        // ignore
      }
    }
    setPendingImportJson(null);
  };

  const confirmReset = () => {
    resetToSampleData();
    setShopName('Best Laptop BD');
    setAddress('Shop 412, Level 4, Multiplan Center, New Elephant Road, Dhaka-1205');
    setPhone('+880 1711-000000');
    setWhatsappNumber('');
    setDefaultDeliveryCharge('100');
    setInsideDhakaCharge('100');
    setOutsideDhakaCharge('150');
    setLowStockLimit('3');
    setWarrantyNote(
      'Warranty covers manufacturing defects only. Physical damage, burn, liquid spill, or removed warranty sticker voids warranty.'
    );
    setAdminPin('');
    setLogoUrl('');
    setFacebookUrl('https://www.facebook.com');
    setYoutubeUrl('https://www.youtube.com');
    setInstagramUrl('https://www.instagram.com');
    isDirtyRef.current = false;
    setConfirmResetOpen(false);
  };

  const handleAddSlide = () => {
    markDirty();
    setSlides((prev) => [
      ...prev,
      {
        id: generateId('slide'),
        eyebrow: 'NEW OFFER',
        headline: 'Latest Arrivals',
        highlight: 'Best Deal in BD',
        subtext: 'Genuine laptops with official warranty.',
        cta: 'Shop Now',
        category: 'Laptops',
      },
    ]);
  };

  const handleUpdateSlide = (
    idx: number,
    patch: Partial<HomeBannerSlide>
  ) => {
    markDirty();
    setSlides((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    );
  };

  const handleRemoveSlide = (idx: number) => {
    markDirty();
    setSlides((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Shop Profile & Preferences */}
      <form
        onSubmit={handleSaveSettings}
        onChange={markDirty}
        noValidate
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="pb-3 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">
            Shop Details &amp; Preferences
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            These details and your logo appear in the header, storefront, and printed invoices.
          </p>
        </div>

        {/* Shop Logo Upload & Preview */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={shopName || 'Shop Logo'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <span className="w-10 h-10 rounded-lg bg-[#EF4A23] text-white flex items-center justify-center">
                <Laptop className="w-5 h-5" />
              </span>
            )}
          </div>

          <div className="flex-1 space-y-2 min-w-0">
            <div>
              <p className="text-xs font-bold text-slate-800">
                Shop Logo
              </p>
              <p className="text-[11px] text-slate-500">
                Upload a PNG/JPG logo or paste an image URL to display across the site and invoices.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 rounded-lg cursor-pointer shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#3749BB]" />
                <span>Upload Logo</span>
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoFileSelect}
                className="hidden"
              />
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="or paste logo image URL..."
                className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoUrl('');
                    updateSettings({ logoUrl: undefined });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Shop Name *
            </label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Shop Phone *
            </label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              WhatsApp Number (Linked)
            </label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder={phone || '+880 1711-000000'}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Customer messages go straight to this WhatsApp chat.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Shop Address
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Social Media Links (Shown in Footer Dark Box) */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div>
            <p className="text-xs font-bold text-slate-800">
              Social Media Links (Footer)
            </p>
            <p className="text-[11px] text-slate-500">
              Add your Facebook, YouTube, and Instagram links so customers can visit them from the footer.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Facebook Link
              </label>
              <input
                type="text"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://www.facebook.com/yourpage"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                YouTube Link
              </label>
              <input
                type="text"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/@yourchannel"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Instagram Link
              </label>
              <input
                type="text"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://www.instagram.com/yourprofile"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Delivery Charges (Inside Dhaka, Outside Dhaka, Default) */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#3749BB]" />
            <p className="text-xs font-bold text-slate-800">
              Delivery Charges (BDT)
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Inside Dhaka (৳)
              </label>
              <input
                type="number"
                min="0"
                value={insideDhakaCharge}
                onChange={(e) => setInsideDhakaCharge(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Outside Dhaka (৳)
              </label>
              <input
                type="number"
                min="0"
                value={outsideDhakaCharge}
                onChange={(e) => setOutsideDhakaCharge(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Default / POS Quick Delivery (৳)
              </label>
              <input
                type="number"
                min="0"
                value={defaultDeliveryCharge}
                onChange={(e) => setDefaultDeliveryCharge(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Hero Banners Management */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#3749BB]" />
              <p className="text-xs font-bold text-slate-800">
                Promotional Banners ({slides.length})
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddSlide}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-[#3749BB] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Banner</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {slides.map((slide, idx) => (
              <div
                key={slide.id}
                className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>Banner #{idx + 1}</span>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSlide(idx)}
                      className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={slide.eyebrow}
                    onChange={(e) =>
                      handleUpdateSlide(idx, { eyebrow: e.target.value })
                    }
                    placeholder="Tag (e.g., EID OFFER)"
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <input
                    type="text"
                    value={slide.headline}
                    onChange={(e) =>
                      handleUpdateSlide(idx, { headline: e.target.value })
                    }
                    placeholder="Headline"
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <input
                    type="text"
                    value={slide.highlight}
                    onChange={(e) =>
                      handleUpdateSlide(idx, { highlight: e.target.value })
                    }
                    placeholder="Highlight text"
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={slide.imageUrl || ''}
                    onChange={(e) =>
                      handleUpdateSlide(idx, {
                        imageUrl: e.target.value.trim() || undefined,
                      })
                    }
                    placeholder="Banner Image URL (https://...)"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <select
                    value={slide.category}
                    onChange={(e) =>
                      handleUpdateSlide(idx, {
                        category: e.target.value as 'All' | ProductCategory,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    <option value="All">All Categories</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`grid grid-cols-1 ${isOwner ? 'sm:grid-cols-2' : ''} gap-4`}>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Low-Stock Alert Limit
            </label>
            <input
              type="number"
              min="0"
              value={lowStockLimit}
              onChange={(e) => setLowStockLimit(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-slate-400 mt-1">
              Products with stock ≤ this limit trigger alerts.
            </p>
          </div>

          {isOwner && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Change Admin Panel PIN (Optional)
              </label>
              <div className="relative">
                <input
                  type={showAdminPin ? 'text' : 'password'}
                  maxLength={64}
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Leave blank to keep current PIN"
                  autoComplete="new-password"
                  className="w-full pl-3 pr-9 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPin((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle Admin PIN visibility"
                >
                  {showAdminPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Enter 4+ characters only if you want to set or change your Owner PIN.
              </p>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Invoice Warranty Note
          </label>
          <textarea
            rows={2}
            maxLength={1500}
            value={warrantyNote}
            onChange={(e) => setWarrantyNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Firebase Admin Security & Cloud Sync (Owner Only) */}
        {isOwner && (
          <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#3749BB]" />
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Firebase Admin Access &amp; Cloud Sync
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Keeps your products, orders, and settings saved securely in the cloud, locked to your Owner Gmail.
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                  isFirebaseAdmin && cloudSynced
                    ? 'bg-emerald-100 text-emerald-800'
                    : isFirebaseAdmin
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isFirebaseAdmin && cloudSynced
                  ? 'Cloud Connected'
                  : isFirebaseAdmin
                  ? 'Syncing...'
                  : 'Not Connected'}
              </span>
            </div>

            <div className="text-xs text-slate-600">
              Signed in as:{' '}
              <span className="font-semibold text-slate-900">
                {firebaseUser?.email ?? 'Not signed in'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Authorized Owner Gmail (Locked)
              </label>
              <div className="w-full px-3 py-2 text-xs font-mono-num bg-slate-100 text-slate-800 border border-slate-200 rounded-lg select-all">
                {PRIMARY_ADMIN_EMAIL}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Only this verified Gmail account is allowed to access the Admin Panel. All other Gmail accounts are strictly blocked.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isFirebaseAdmin ? (
                <>
                  <button
                    type="button"
                    disabled={syncingCloud}
                    onClick={async () => {
                      setSyncingCloud(true);
                      try {
                        await syncLocalDataToCloud();
                      } finally {
                        setSyncingCloud(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <CloudUpload className="w-4 h-4 text-[#3749BB]" />
                    <span>
                      {syncingCloud ? 'Syncing to Firestore...' : 'Sync All Data to Firestore'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void adminSignOut()}
                    className="px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    Disconnect Cloud
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await adminSignInGoogle();
                    if (!res.ok) {
                      notify(res.error || 'Could not connect Google account.', 'error');
                    } else {
                      notify('Connected Firebase Cloud Sync!', 'success');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Connect Google Account for Permanent Cloud Sync</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="pt-2 flex items-center justify-end gap-3">
          {savedFlash && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Saved</span>
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save</span>
          </button>
        </div>
      </form>

      {/* New Order Sound & WhatsApp Notifications */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-slate-200 flex items-start gap-2.5">
          <Bell className="w-5 h-5 text-[#EF4A23] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Order Alerts &amp; WhatsApp Notifications
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Control real-time website order sound chimes and WhatsApp order alerts.
            </p>
          </div>
        </div>

        {/* Sound Notification Toggle */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
              {orderSoundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                New Order Notification Sound
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Play a short chime when a new order arrives while the admin panel is open.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                primeOrderNotificationAudio();
                playOrderNotificationSound();
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Test Sound
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={orderSoundEnabled}
              onClick={() => setOrderSoundEnabled(!orderSoundEnabled)}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer ${
                orderSoundEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  orderSoundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
              <span className="sr-only">Toggle new order notification sound</span>
            </button>
            <span className="text-xs font-bold w-8 text-slate-700">
              {orderSoundEnabled ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>

        {/* WhatsApp Order Alerts */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <span>WhatsApp Order Alerts (Optional)</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Add your WhatsApp number for direct alerts. For automatic server-side messages, optionally enter Meta WhatsApp Cloud API credentials (stored securely on the server only).
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                waLoadingStatus
                  ? 'bg-slate-200 text-slate-700'
                  : waStatus?.configured && waStatus.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : waStatus?.configured
                  ? 'bg-amber-100 text-amber-800'
                  : waAlertPhoneInput.trim() || state.settings.whatsappNumber
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {waLoadingStatus
                ? 'Checking...'
                : waStatus?.configured && waStatus.enabled
                ? 'Connected (API)'
                : waStatus?.configured
                ? 'Paused'
                : waAlertPhoneInput.trim() || state.settings.whatsappNumber
                ? 'Direct Link Ready'
                : 'Not Configured'}
            </span>
          </div>

          {!waHasAuth ? (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-amber-900">
                Sign in with your Owner Google Account or a Settings-permitted account to configure WhatsApp alert settings.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const res = await adminSignInGoogle();
                  if (!res.ok) {
                    notify(res.error || 'Could not connect Google account.', 'error');
                  } else {
                    notify('Admin Google account connected!', 'success');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Connect Admin Account</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {waStatus?.configured && (
                <div className="px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Saved on server ({waStatus.source === 'env' ? 'Environment' : 'Server Memory'}):{' '}
                    <strong className="font-mono-num">
                      Phone ID {waStatus.phoneNumberIdMasked}
                    </strong>{' '}
                    · <strong>Access Token Saved</strong>
                  </span>
                  <button
                    type="button"
                    disabled={waSaving}
                    onClick={() => void handleClearWhatsAppConfig()}
                    className="text-xs font-semibold text-red-600 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Disconnect API
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Alert WhatsApp Number
                </label>
                <input
                  type="text"
                  value={waAlertPhoneInput}
                  onChange={(e) => setWaAlertPhoneInput(e.target.value)}
                  autoComplete="tel"
                  placeholder="e.g. 01711-000000 or +8801711000000"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Phone Number ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={waPhoneNumberIdInput}
                    onChange={(e) => setWaPhoneNumberIdInput(e.target.value)}
                    autoComplete="off"
                    placeholder={
                      waStatus?.configured
                        ? `Saved (${waStatus.phoneNumberIdMasked}) — enter to replace`
                        : 'e.g. 123456789012345'
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Access Token (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type={waShowAccessToken ? 'text' : 'password'}
                      value={waAccessTokenInput}
                      onChange={(e) => setWaAccessTokenInput(e.target.value)}
                      autoComplete="off"
                      placeholder={
                        waStatus?.configured
                          ? 'Saved on server — paste to replace'
                          : 'e.g. EAAG...'
                      }
                      className="w-full pl-3 pr-9 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setWaShowAccessToken((v) => !v)}
                      aria-label={waShowAccessToken ? 'Hide Access Token' : 'Show Access Token'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {waShowAccessToken ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waEnabled}
                    onChange={(e) => setWaEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span>Enable automatic WhatsApp alerts on new website orders</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={waTesting || waSaving}
                    onClick={() => void handleSendWhatsAppTest()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{waTesting ? 'Sending...' : 'Send test message'}</span>
                  </button>
                  {waTestLink && (
                    <a
                      href={waTestLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-700 rounded-lg"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open WhatsApp Test</span>
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={waSaving || waTesting}
                    onClick={() => void handleSaveWhatsAppConfig()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{waSaving ? 'Saving...' : 'Save WhatsApp Settings'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Google Maps Location & Verification */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-slate-200 flex items-start gap-2.5">
          <MapPin className="w-5 h-5 text-[#EF4A23] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Google Map &amp; Verification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search and select your showroom on Google Maps to verify your store location and display an interactive verified map to customers.
            </p>
          </div>
        </div>

        <ShopGoogleMap
          mode="admin"
          onAddressSynced={(formatted) => {
            isDirtyRef.current = true;
            setAddress(formatted);
          }}
        />
      </section>

      {/* Backup & Restore */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Data Backup &amp; Restore (JSON)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              All store data is saved in your browser&apos;s localStorage. Export a JSON
              backup daily so you never lose your records.
            </p>
          </div>
          {backupNeededToday ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Today&apos;s Backup Pending</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Backed up today ({lastBackupDate})</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON Backup (Today&apos;s Date)</span>
          </button>

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Import JSON Backup</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-red-50 text-red-600 border border-red-200 text-sm font-semibold rounded-lg transition-colors ml-auto cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset to Sample Data</span>
              </button>
            </>
          )}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <p className="text-slate-400">Products</p>
            <p className="font-mono-num font-bold text-slate-900">
              {state.products.length}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Sales Invoices</p>
            <p className="font-mono-num font-bold text-slate-900">
              {state.sales.length}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Customers</p>
            <p className="font-mono-num font-bold text-slate-900">
              {state.customers.length}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Purchases</p>
            <p className="font-mono-num font-bold text-slate-900">
              {state.purchases.length}
            </p>
          </div>
        </div>
      </section>

      {/* Confirm Import Modal */}
      {pendingImportJson !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setPendingImportJson(null)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold">
                  Confirm Backup Restore?
                </h3>
                <p className="text-xs mt-1 leading-relaxed">
                  Importing this JSON backup will overwrite and replace all current
                  products, sales, customer ledgers, orders, and settings in this browser.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingImportJson(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmImport}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Yes, Restore Backup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset Modal */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Reset to Sample Data?
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                This will clear your current changes and restore the 10 sample products
                and demo records. Export a backup first if needed.
              </p>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReset}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Reset Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
