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

interface TelegramServerStatus {
  configured: boolean;
  enabled: boolean;
  source: 'env' | 'runtime' | 'none';
  botTokenMasked: string;
  chatIdMasked: string;
  updatedAt: string | null;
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
  const [allowedAdminEmailsText, setAllowedAdminEmailsText] = useState(() => {
    const list =
      Array.isArray(state.settings.allowedAdminEmails) &&
      state.settings.allowedAdminEmails.length > 0
        ? state.settings.allowedAdminEmails
        : [PRIMARY_ADMIN_EMAIL];
    return list.join(', ');
  });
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
    const emailList =
      Array.isArray(state.settings.allowedAdminEmails) &&
      state.settings.allowedAdminEmails.length > 0
        ? state.settings.allowedAdminEmails
        : [PRIMARY_ADMIN_EMAIL];
    setAllowedAdminEmailsText(emailList.join(', '));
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

  // Server-only Telegram notification state (credentials never stored in browser)
  const [tgStatus, setTgStatus] = useState<TelegramServerStatus | null>(null);
  const [tgLoadingStatus, setTgLoadingStatus] = useState(false);
  const [tgBotTokenInput, setTgBotTokenInput] = useState('');
  const [tgShowBotToken, setTgShowBotToken] = useState(false);
  const [tgChatIdInput, setTgChatIdInput] = useState('');
  const [tgEnabled, setTgEnabled] = useState(true);
  const [tgSaving, setTgSaving] = useState(false);
  const [tgTesting, setTgTesting] = useState(false);

  const [tgHasAuth, setTgHasAuth] = useState(false);

  const fetchTelegramStatus = useCallback(async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    const hasAuth = Boolean(authHeader) || hasCookieSession;
    setTgHasAuth(hasAuth);
    if (!hasAuth) {
      setTgStatus(null);
      return;
    }
    setTgLoadingStatus(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (authHeader) {
        headers.Authorization = authHeader.startsWith('Bearer ')
          ? authHeader
          : `Bearer ${authHeader}`;
      }
      const res = await fetch('/api/admin/telegram/status', {
        credentials: 'include',
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TelegramServerStatus> & {
        ok?: boolean;
      };
      if (res.ok && data.ok) {
        setTgStatus({
          configured: Boolean(data.configured),
          enabled: Boolean(data.enabled),
          source: data.source ?? 'none',
          botTokenMasked: data.botTokenMasked || '',
          chatIdMasked: data.chatIdMasked || '',
          updatedAt: data.updatedAt ?? null,
        });
        setTgEnabled(data.configured ? Boolean(data.enabled) : true);
      }
    } catch {
      // Ignore network errors while status card remains usable
    } finally {
      setTgLoadingStatus(false);
    }
  }, [getApiAuthHeader, ownerSessionUnlocked, staffUser]);

  useEffect(() => {
    void fetchTelegramStatus();
  }, [fetchTelegramStatus, sessionRestoreReady, isFirebaseAdmin, ownerSessionUnlocked]);

  const handleSaveTelegramConfig = async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) {
      notify('Unlock as Owner or sign in with Settings permission first.', 'error');
      return;
    }
    const cleanToken = tgBotTokenInput.trim();
    const cleanChatId = tgChatIdInput.trim();
    if (!tgStatus?.configured && (!cleanToken || !cleanChatId)) {
      notify('Enter both Telegram Bot Token and Chat ID.', 'error');
      return;
    }
    setTgSaving(true);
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
      const res = await fetch('/api/admin/telegram/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          botToken: cleanToken || undefined,
          chatId: cleanChatId || undefined,
          enabled: tgEnabled,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TelegramServerStatus> & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not save Telegram settings.', 'error');
        return;
      }
      setTgStatus({
        configured: Boolean(data.configured),
        enabled: Boolean(data.enabled),
        source: data.source ?? 'runtime',
        botTokenMasked: data.botTokenMasked || '',
        chatIdMasked: data.chatIdMasked || '',
        updatedAt: data.updatedAt ?? null,
      });
      setTgBotTokenInput('');
      setTgChatIdInput('');
      notify('Telegram credentials saved securely on server!');
    } catch {
      notify('Network error while saving Telegram configuration.', 'error');
    } finally {
      setTgSaving(false);
    }
  };

  const handleSendTelegramTest = async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) {
      notify('Unlock as Owner or sign in with Settings permission first.', 'error');
      return;
    }
    setTgTesting(true);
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
      const res = await fetch('/api/admin/telegram/test', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          botToken: tgBotTokenInput.trim() || undefined,
          chatId: tgChatIdInput.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        status?: TelegramServerStatus;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Failed to send Telegram test message.', 'error');
        return;
      }
      if (data.status) {
        setTgStatus(data.status);
        setTgEnabled(Boolean(data.status.enabled));
      }
      setTgBotTokenInput('');
      setTgChatIdInput('');
      notify('Test message sent to your Telegram chat!', 'success');
    } catch {
      notify('Network error while contacting Telegram API.', 'error');
    } finally {
      setTgTesting(false);
    }
  };

  const handleClearTelegramConfig = async () => {
    const authHeader = await getApiAuthHeader();
    const hasCookieSession = ownerSessionUnlocked || Boolean(staffUser);
    if (!authHeader && !hasCookieSession) return;
    setTgSaving(true);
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
      const res = await fetch('/api/admin/telegram/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ clear: true }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TelegramServerStatus> & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not disconnect Telegram.', 'error');
        return;
      }
      setTgStatus({
        configured: false,
        enabled: false,
        source: 'none',
        botTokenMasked: '',
        chatIdMasked: '',
        updatedAt: data.updatedAt ?? null,
      });
      setTgBotTokenInput('');
      setTgChatIdInput('');
      notify('Telegram bot disconnected from server.', 'info');
    } finally {
      setTgSaving(false);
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
    const parsedEmails = allowedAdminEmailsText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'));
    if (!parsedEmails.includes(PRIMARY_ADMIN_EMAIL.toLowerCase())) {
      parsedEmails.unshift(PRIMARY_ADMIN_EMAIL.toLowerCase());
    }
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
            allowedAdminEmails: Array.from(new Set(parsedEmails)).slice(0, 20),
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
                <p className="text-xs font-bold text-slate-900">
                  Firebase Admin Access &amp; Cloud Sync
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  cloudSynced
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {cloudSynced ? 'Cloud Synced' : 'Local / Pending Sync'}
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
                Allowed Admin Emails (comma-separated)
              </label>
              <input
                type="text"
                value={allowedAdminEmailsText}
                onChange={(e) => setAllowedAdminEmailsText(e.target.value)}
                placeholder={PRIMARY_ADMIN_EMAIL}
                className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Primary admin ({PRIMARY_ADMIN_EMAIL}) is always permitted. Only verified emails in this list can access /admin.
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

      {/* New Order Sound & Optional Telegram Notifications */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-slate-200 flex items-start gap-2.5">
          <Bell className="w-5 h-5 text-[#EF4A23] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Order Alerts &amp; Telegram Notifications
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Control real-time website order sound chimes and optional Telegram Bot alerts.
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

        {/* Telegram Bot Alerts (Server-Side Storage Only) */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Telegram Order Bot (Optional)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Stored securely on the server (never saved in browser storage or frontend code). Sends order #, customer name, phone, items, and total automatically.
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                tgLoadingStatus
                  ? 'bg-slate-200 text-slate-700'
                  : tgStatus?.configured && tgStatus.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : tgStatus?.configured
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {tgLoadingStatus
                ? 'Checking...'
                : tgStatus?.configured && tgStatus.enabled
                ? 'Connected'
                : tgStatus?.configured
                ? 'Paused'
                : 'Not Configured'}
            </span>
          </div>

          {!tgHasAuth ? (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-amber-900">
                Sign in with your Owner PIN, Admin Google Account, or a Settings-permitted account to configure server-side Telegram credentials.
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
              {tgStatus?.configured && (
                <div className="px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Saved on server ({tgStatus.source === 'env' ? 'Environment' : 'Server Memory'}):{' '}
                    <strong className="font-mono-num">Token {tgStatus.botTokenMasked}</strong> ·{' '}
                    <strong className="font-mono-num">Chat {tgStatus.chatIdMasked}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={tgSaving}
                    onClick={() => void handleClearTelegramConfig()}
                    className="text-xs font-semibold text-red-600 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Disconnect
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telegram Bot Token
                  </label>
                  <div className="relative">
                    <input
                      type={tgShowBotToken ? 'text' : 'password'}
                      value={tgBotTokenInput}
                      onChange={(e) => setTgBotTokenInput(e.target.value)}
                      autoComplete="off"
                      placeholder={
                        tgStatus?.configured
                          ? `Saved (${tgStatus.botTokenMasked}) — paste to replace`
                          : 'e.g. 1234567890:AAH...'
                      }
                      className="w-full pl-3 pr-9 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setTgShowBotToken((v) => !v)}
                      aria-label={tgShowBotToken ? 'Hide Bot Token' : 'Show Bot Token'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {tgShowBotToken ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telegram Chat ID
                  </label>
                  <input
                    type="text"
                    value={tgChatIdInput}
                    onChange={(e) => setTgChatIdInput(e.target.value)}
                    autoComplete="off"
                    placeholder={
                      tgStatus?.configured
                        ? `Saved (${tgStatus.chatIdMasked}) — enter to replace`
                        : 'e.g. -1001234567890 or 123456789'
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tgEnabled}
                    onChange={(e) => setTgEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#3749BB]"
                  />
                  <span>Enable automatic Telegram alerts on new website orders</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={tgTesting || tgSaving}
                    onClick={() => void handleSendTelegramTest()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5 text-[#3749BB]" />
                    <span>{tgTesting ? 'Sending...' : 'Send test message'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={tgSaving || tgTesting}
                    onClick={() => void handleSaveTelegramConfig()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{tgSaving ? 'Saving...' : 'Save Telegram Settings'}</span>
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
