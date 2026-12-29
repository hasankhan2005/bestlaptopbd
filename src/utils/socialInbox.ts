import type { SocialChannelId, SocialChannelLinks } from '../types/store';

export interface SocialChannelMeta {
  id: SocialChannelId;
  label: string;
  shortLabel: string;
  placeholderHandle: string;
  handleLabel: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  supportsDirectApi: boolean;
}

export const SOCIAL_CHANNEL_ORDER: SocialChannelId[] = [
  'whatsapp',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'telegram',
  'website',
];

export const SOCIAL_CHANNEL_META: Record<SocialChannelId, SocialChannelMeta> = {
  whatsapp: {
    id: 'whatsapp',
    label: 'WhatsApp',
    shortLabel: 'WhatsApp',
    placeholderHandle: '017XXXXXXXX',
    handleLabel: 'WhatsApp Number',
    accentText: 'text-emerald-700',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-200',
    supportsDirectApi: true,
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook Messenger',
    shortLabel: 'Facebook',
    placeholderHandle: 'page username or m.me handle',
    handleLabel: 'Facebook / Messenger ID',
    accentText: 'text-blue-700',
    accentBg: 'bg-blue-50',
    accentBorder: 'border-blue-200',
    supportsDirectApi: true,
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram DM',
    shortLabel: 'Instagram',
    placeholderHandle: '@username',
    handleLabel: 'Instagram Handle',
    accentText: 'text-pink-700',
    accentBg: 'bg-pink-50',
    accentBorder: 'border-pink-200',
    supportsDirectApi: true,
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'YouTube',
    placeholderHandle: '@channelname',
    handleLabel: 'YouTube Handle / Commenter',
    accentText: 'text-red-700',
    accentBg: 'bg-red-50',
    accentBorder: 'border-red-200',
    supportsDirectApi: false,
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    placeholderHandle: '@username',
    handleLabel: 'TikTok Handle',
    accentText: 'text-slate-800',
    accentBg: 'bg-slate-100',
    accentBorder: 'border-slate-300',
    supportsDirectApi: false,
  },
  telegram: {
    id: 'telegram',
    label: 'Telegram',
    shortLabel: 'Telegram',
    placeholderHandle: '@username or chat ID',
    handleLabel: 'Telegram Username / Chat ID',
    accentText: 'text-sky-700',
    accentBg: 'bg-sky-50',
    accentBorder: 'border-sky-200',
    supportsDirectApi: true,
  },
  website: {
    id: 'website',
    label: 'Website / Store',
    shortLabel: 'Website',
    placeholderHandle: '017XXXXXXXX or email',
    handleLabel: 'Phone / Email',
    accentText: 'text-indigo-700',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo-200',
    supportsDirectApi: false,
  },
};

export function sanitizeSafeHttpUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function normalizeBdPhoneForWhatsApp(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8800') && digits.length === 14) {
    return `880${digits.slice(4)}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  if (digits.startsWith('880') && digits.length >= 12) {
    return digits;
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return digits;
  }
  return '';
}

export function buildSocialDirectLaunchUrl(
  channel: SocialChannelId,
  handle: string,
  text?: string,
  links?: SocialChannelLinks
): string {
  const cleanHandle = (handle || '').trim();
  const cleanText = (text || '').trim();

  if (channel === 'whatsapp' || channel === 'website') {
    const digits = normalizeBdPhoneForWhatsApp(cleanHandle || links?.whatsappNumber || '');
    if (digits) {
      return cleanText
        ? `https://wa.me/${digits}?text=${encodeURIComponent(cleanText)}`
        : `https://wa.me/${digits}`;
    }
    if (channel === 'whatsapp') {
      return cleanText
        ? `https://api.whatsapp.com/send?text=${encodeURIComponent(cleanText)}`
        : 'https://web.whatsapp.com';
    }
    return '';
  }

  if (channel === 'facebook') {
    const directUrl = sanitizeSafeHttpUrl(cleanHandle);
    if (directUrl) return directUrl;
    const savedMessenger = sanitizeSafeHttpUrl(links?.messengerUrl);
    if (savedMessenger && !cleanHandle) return savedMessenger;
    const savedPage = sanitizeSafeHttpUrl(links?.facebookPageUrl);
    if (cleanHandle && /^[a-zA-Z0-9._-]{3,100}$/.test(cleanHandle)) {
      return `https://m.me/${encodeURIComponent(cleanHandle)}`;
    }
    return savedMessenger || savedPage || 'https://business.facebook.com/latest/inbox';
  }

  if (channel === 'instagram') {
    const directUrl = sanitizeSafeHttpUrl(cleanHandle);
    if (directUrl) return directUrl;
    const username = cleanHandle.replace(/^@/, '').trim();
    if (username && /^[a-zA-Z0-9._]{1,60}$/.test(username)) {
      return `https://www.instagram.com/${encodeURIComponent(username)}/`;
    }
    return sanitizeSafeHttpUrl(links?.instagramUrl) || 'https://www.instagram.com/direct/inbox/';
  }

  if (channel === 'youtube') {
    const directUrl = sanitizeSafeHttpUrl(cleanHandle);
    if (directUrl) return directUrl;
    const savedYoutube = sanitizeSafeHttpUrl(links?.youtubeUrl);
    return savedYoutube || 'https://studio.youtube.com/';
  }

  if (channel === 'tiktok') {
    const directUrl = sanitizeSafeHttpUrl(cleanHandle);
    if (directUrl) return directUrl;
    const username = cleanHandle.replace(/^@/, '').trim();
    if (username && /^[a-zA-Z0-9._]{1,60}$/.test(username)) {
      return `https://www.tiktok.com/@${encodeURIComponent(username)}`;
    }
    return sanitizeSafeHttpUrl(links?.tiktokUrl) || 'https://www.tiktok.com/messages';
  }

  if (channel === 'telegram') {
    const directUrl = sanitizeSafeHttpUrl(cleanHandle);
    if (directUrl) return directUrl;
    const username = cleanHandle.replace(/^@/, '').trim();
    if (username && /^[a-zA-Z0-9_]{3,64}$/.test(username)) {
      return cleanText
        ? `https://t.me/${encodeURIComponent(username)}?text=${encodeURIComponent(cleanText)}`
        : `https://t.me/${encodeURIComponent(username)}`;
    }
    const fallbackUser = (links?.telegramUsername || '').replace(/^@/, '').trim();
    if (fallbackUser) {
      return `https://t.me/${encodeURIComponent(fallbackUser)}`;
    }
    return 'https://web.telegram.org/';
  }

  return '';
}

export interface QuickReplyTemplate {
  id: string;
  label: string;
  text: string;
}

export const DEFAULT_QUICK_REPLY_TEMPLATES: QuickReplyTemplate[] = [
  {
    id: 'greeting',
    label: 'সালাম ও স্বাগতম',
    text: 'আসসালামু আলাইকুম! Best Laptop BD-তে যোগাযোগ করার জন্য ধন্যবাদ। আপনাকে কীভাবে সাহায্য করতে পারি?',
  },
  {
    id: 'stock-price',
    label: 'দাম ও স্টক',
    text: 'জি, প্রোডাক্টটি আমাদের স্টকে আছে। দয়া করে কোন মডেলটি নিতে চাচ্ছেন জানালে সঠিক দাম ও স্পেসিফিকেশন দিয়ে দিচ্ছি।',
  },
  {
    id: 'order-confirm',
    label: 'অর্ডার কনফার্ম',
    text: 'অর্ডার কনফার্ম করতে আপনার নাম, সম্পূর্ণ ঠিকানা ও মোবাইল নম্বর দিন। ঢাকার ভেতরে দ্রুত ডেলিভারি ও সারা দেশে কুরিয়ারে পাঠানো হয়।',
  },
  {
    id: 'address',
    label: 'শোরুমের ঠিকানা',
    text: 'আমাদের শোরুম খোলা থাকে প্রতিদিন সকাল ১০টা – রাত ৮টা। আসার আগে কল করে স্টক কনফার্ম করে আসতে পারেন।',
  },
  {
    id: 'warranty',
    label: 'ওয়ারেন্টি ও সার্ভিস',
    text: 'আমাদের প্রতিটি ল্যাপটপে অফিসিয়াল ওয়ারেন্টি ও লাইফটাইম সার্ভিস সাপোর্ট রয়েছে। বিস্তারিত জানতে মডেল নম্বর জানান।',
  },
];

export function formatRelativeMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'এখনই';
  if (mins < 60) return `${mins} মি.`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ঘ.`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} দিন`;
  return date.toLocaleDateString('en-BD', { day: '2-digit', month: 'short' });
}
