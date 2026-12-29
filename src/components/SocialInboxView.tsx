import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Instagram,
  Loader2,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import type {
  SocialAiAutoReplyConfig,
  SocialAiLanguage,
  SocialAiTone,
  SocialChannelId,
  SocialChannelLinks,
  SocialChannelPublicStatus,
  SocialConversation,
  SocialConversationStatus,
} from '../types/store';
import { useStore } from '../context/StoreContext';
import {
  DEFAULT_QUICK_REPLY_TEMPLATES,
  SOCIAL_CHANNEL_META,
  SOCIAL_CHANNEL_ORDER,
  buildSocialDirectLaunchUrl,
  formatRelativeMessageTime,
} from '../utils/socialInbox';

type InboxSectionTab = 'inbox' | 'ai' | 'channels';
type StatusFilter = 'open' | 'resolved' | 'archived' | 'all';

const AUTO_REPLY_CHANNELS: SocialChannelId[] = [
  'whatsapp',
  'facebook',
  'instagram',
  'website',
  'telegram',
];

function ChannelIcon({
  channel,
  className = 'w-4 h-4',
}: {
  channel: SocialChannelId;
  className?: string;
}) {
  switch (channel) {
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'facebook':
      return <Share2 className={className} />;
    case 'instagram':
      return <Instagram className={className} />;
    case 'youtube':
      return <Youtube className={className} />;
    case 'tiktok':
      return <Video className={className} />;
    case 'telegram':
      return <Send className={className} />;
    default:
      return <Globe className={className} />;
  }
}

export function SocialInboxView() {
  const {
    state,
    notify,
    getApiAuthHeader,
    ownerSessionUnlocked,
    staffUser,
  } = useStore();

  const [activeSection, setActiveSection] = useState<InboxSectionTab>('inbox');
  const [conversations, setConversations] = useState<SocialConversation[]>([]);
  const [channels, setChannels] = useState<SocialChannelPublicStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | SocialChannelId>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Reply composer state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);
  const [lastLaunchUrl, setLastLaunchUrl] = useState<{ url: string; label: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const hasHydratedLinksRef = useRef(false);
  const hasHydratedAiRef = useRef(false);

  // AI Auto-Reply config state
  const [aiForm, setAiForm] = useState<SocialAiAutoReplyConfig>({
    enabled: false,
    channels: {
      whatsapp: true,
      facebook: true,
      instagram: true,
      website: true,
      telegram: true,
      youtube: false,
      tiktok: false,
    },
    replyLanguage: 'auto',
    tone: 'friendly',
    shopKnowledge: '',
    updatedAt: null,
  });
  const [savingAi, setSavingAi] = useState(false);
  const [testPrompt, setTestPrompt] = useState('আসসালামু আলাইকুম, আপনাদের দোকানে ল্যাপটপের দাম ও ডেলিভারি চার্জ কত?');
  const [testingAi, setTestingAi] = useState(false);
  const [testReply, setTestReply] = useState<string | null>(null);

  // Channel & Webhook setup state
  const [linksForm, setLinksForm] = useState<SocialChannelLinks>({});
  const [waPhoneNumberId, setWaPhoneNumberId] = useState('');
  const [waAccessToken, setWaAccessToken] = useState('');
  const [metaPageId, setMetaPageId] = useState('');
  const [metaIgAccountId, setMetaIgAccountId] = useState('');
  const [metaPageAccessToken, setMetaPageAccessToken] = useState('');
  const [metaVerifyToken, setMetaVerifyToken] = useState('');
  const [metaAppSecret, setMetaAppSecret] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const buildHeaders = useCallback(async () => {
    const authHeader = await getApiAuthHeader();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'BestLaptopBD',
    };
    if (authHeader) {
      headers.Authorization = authHeader.startsWith('Bearer ')
        ? authHeader
        : `Bearer ${authHeader}`;
    }
    return { headers, hasAuth: Boolean(authHeader) || ownerSessionUnlocked || Boolean(staffUser) };
  }, [getApiAuthHeader, ownerSessionUnlocked, staffUser]);

  const defaultLinks = useMemo<SocialChannelLinks>(
    () => ({
      whatsappNumber: state.settings.whatsappNumber || state.settings.phone || '',
      facebookPageUrl: state.homePage?.footer?.facebookUrl || '',
      messengerUrl: '',
      instagramUrl: state.homePage?.footer?.instagramUrl || '',
      youtubeUrl: state.homePage?.footer?.youtubeUrl || '',
      tiktokUrl: '',
      telegramUsername: '',
    }),
    [state.settings.whatsappNumber, state.settings.phone, state.homePage?.footer]
  );

  const fetchInbox = useCallback(
    async (silent = false) => {
      const { headers, hasAuth } = await buildHeaders();
      if (!hasAuth) {
        setLoading(false);
        setAuthError('কাস্টমারদের মেসেজ দেখতে ও রিপ্লাই দিতে Admin অথবা অনুমোদিত Staff অ্যাকাউন্ট দিয়ে লগইন করুন।');
        return;
      }
      if (silent) setRefreshing(true);
      else setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/admin/social-inbox', {
          credentials: 'include',
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          conversations?: SocialConversation[];
          channels?: SocialChannelPublicStatus;
        };
        if (!res.ok || !data.ok) {
          setAuthError(data.error || 'Inbox লোড করা যায়নি।');
          return;
        }
        const list = Array.isArray(data.conversations) ? data.conversations : [];
        setConversations(list);
        if (data.channels) {
          setChannels(data.channels);
          if (!hasHydratedLinksRef.current) {
            hasHydratedLinksRef.current = true;
            setLinksForm({
              whatsappNumber:
                data.channels.links?.whatsappNumber ?? defaultLinks.whatsappNumber ?? '',
              facebookPageUrl:
                data.channels.links?.facebookPageUrl ?? defaultLinks.facebookPageUrl ?? '',
              messengerUrl: data.channels.links?.messengerUrl ?? '',
              instagramUrl:
                data.channels.links?.instagramUrl ?? defaultLinks.instagramUrl ?? '',
              youtubeUrl:
                data.channels.links?.youtubeUrl ?? defaultLinks.youtubeUrl ?? '',
              tiktokUrl: data.channels.links?.tiktokUrl ?? '',
              telegramUsername: data.channels.links?.telegramUsername ?? '',
            });
          }
          if (!hasHydratedAiRef.current && data.channels.aiConfig) {
            hasHydratedAiRef.current = true;
            setAiForm(data.channels.aiConfig);
          }
        }
        setSelectedId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return null;
        });
      } catch {
        if (!silent) {
          setAuthError('সার্ভারের সাথে সংযোগ করা যায়নি।');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildHeaders, defaultLinks]
  );

  useEffect(() => {
    void fetchInbox(false);
  }, [fetchInbox]);

  useEffect(() => {
    if (activeSection !== 'inbox') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchInbox(true);
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [activeSection, fetchInbox]);

  const effectiveLinks = useMemo<SocialChannelLinks>(
    () => ({
      whatsappNumber: channels?.links?.whatsappNumber || defaultLinks.whatsappNumber || '',
      facebookPageUrl: channels?.links?.facebookPageUrl || defaultLinks.facebookPageUrl || '',
      messengerUrl: channels?.links?.messengerUrl || '',
      instagramUrl: channels?.links?.instagramUrl || defaultLinks.instagramUrl || '',
      youtubeUrl: channels?.links?.youtubeUrl || defaultLinks.youtubeUrl || '',
      tiktokUrl: channels?.links?.tiktokUrl || '',
      telegramUsername: channels?.links?.telegramUsername || '',
    }),
    [channels?.links, defaultLinks]
  );

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConversation?.id, selectedConversation?.messages.length]);

  const totalUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, c) => sum + (c.status !== 'archived' ? Number(c.unreadCount || 0) : 0),
        0
      ),
    [conversations]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (channelFilter !== 'all' && c.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerHandle.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [conversations, channelFilter, statusFilter, searchQuery]);

  const upsertLocalConversation = (updated: SocialConversation) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      const next = exists
        ? prev.map((c) => (c.id === updated.id ? updated : c))
        : [updated, ...prev];
      return [...next].sort((a, b) =>
        (b.lastMessageAt || '').localeCompare(a.lastMessageAt || '')
      );
    });
  };

  const handleSelectConversation = async (conv: SocialConversation) => {
    setSelectedId(conv.id);
    setLastLaunchUrl(null);
    setConfirmDeleteId(null);
    if (conv.unreadCount > 0) {
      const { headers } = await buildHeaders();
      try {
        const res = await fetch(
          `/api/admin/social-inbox/conversations/${encodeURIComponent(conv.id)}`,
          {
            method: 'PATCH',
            credentials: 'include',
            headers,
            body: JSON.stringify({ markRead: true }),
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          conversation?: SocialConversation;
        };
        if (res.ok && data.ok && data.conversation) {
          upsertLocalConversation(data.conversation);
        }
      } catch {
        // Non-blocking read receipt
      }
    }
  };

  const handleQuickToggleAutoReply = async () => {
    const nextEnabled = !aiForm.enabled;
    setSavingAi(true);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch('/api/admin/social-inbox/ai-config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        channels?: SocialChannelPublicStatus;
      };
      if (!res.ok || !data.ok || !data.channels) {
        notify(data.error || 'AI Auto-Reply আপডেট করা যায়নি।', 'error');
        return;
      }
      setChannels(data.channels);
      setAiForm(data.channels.aiConfig);
      notify(
        nextEnabled
          ? 'AI Auto-Reply চালু হয়েছে — নতুন মেসেজ এলেই AI দ্রুত রিপ্লাই দেবে।'
          : 'AI Auto-Reply বন্ধ করা হয়েছে।',
        'success'
      );
    } catch {
      notify('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch('/api/admin/social-inbox/ai-config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          enabled: aiForm.enabled,
          channels: aiForm.channels,
          replyLanguage: aiForm.replyLanguage,
          tone: aiForm.tone,
          shopKnowledge: aiForm.shopKnowledge,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        channels?: SocialChannelPublicStatus;
      };
      if (!res.ok || !data.ok || !data.channels) {
        notify(data.error || 'AI সেটিংস সেভ করা যায়নি।', 'error');
        return;
      }
      setChannels(data.channels);
      setAiForm(data.channels.aiConfig);
      notify('AI Auto-Reply সেটিংস সেভ হয়েছে।', 'success');
    } catch {
      notify('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSavingAi(false);
    }
  };

  const handleTestAiReply = async () => {
    const clean = testPrompt.trim();
    if (!clean) return;
    setTestingAi(true);
    setTestReply(null);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch('/api/admin/social-inbox/ai-test', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          message: clean,
          shopKnowledge: aiForm.shopKnowledge,
          replyLanguage: aiForm.replyLanguage,
          tone: aiForm.tone,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        reply?: string;
      };
      if (!res.ok || !data.ok || !data.reply) {
        notify(data.error || 'AI টেস্ট রিপ্লাই তৈরি করা যায়নি।', 'error');
        return;
      }
      setTestReply(data.reply);
    } catch {
      notify('নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।', 'error');
    } finally {
      setTestingAi(false);
    }
  };

  const handleDraftAiReply = async () => {
    if (!selectedConversation) return;
    setDraftingAi(true);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch(
        `/api/admin/social-inbox/conversations/${encodeURIComponent(selectedConversation.id)}/ai-draft`,
        {
          method: 'POST',
          credentials: 'include',
          headers,
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        draft?: string;
      };
      if (!res.ok || !data.ok || !data.draft) {
        notify(data.error || 'AI রিপ্লাই তৈরি করা যায়নি।', 'error');
        return;
      }
      setReplyText(data.draft);
      notify('AI রিপ্লাই তৈরি হয়েছে — দেখে Send/Reply করুন।', 'success');
    } catch {
      notify('নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।', 'error');
    } finally {
      setDraftingAi(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConversation) return;
    const clean = replyText.trim();
    if (!clean) return;
    setSendingReply(true);
    setLastLaunchUrl(null);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch(
        `/api/admin/social-inbox/conversations/${encodeURIComponent(selectedConversation.id)}/reply`,
        {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ text: clean, direction: 'outgoing' }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        conversation?: SocialConversation;
        delivery?: 'received' | 'sent_api' | 'manual_link' | 'failed';
        directLaunchUrl?: string;
        errorNote?: string;
      };
      if (!res.ok || !data.ok || !data.conversation) {
        notify(data.error || 'রিপ্লাই পাঠানো যায়নি।', 'error');
        return;
      }
      upsertLocalConversation(data.conversation);
      setReplyText('');
      const meta = SOCIAL_CHANNEL_META[selectedConversation.channel];
      if (data.delivery === 'sent_api') {
        notify(`${meta.label}-এ কাস্টমারকে রিপ্লাই চলে গেছে।`, 'success');
      } else if (data.delivery === 'failed') {
        notify(data.errorNote || 'API দিয়ে রিপ্লাই যায়নি — নিচের বাটন থেকে পাঠাতে পারবেন।', 'error');
        if (data.directLaunchUrl) {
          setLastLaunchUrl({ url: data.directLaunchUrl, label: `Open in ${meta.label}` });
        }
      } else {
        notify(`রিপ্লাই সেভ হয়েছে। API কানেক্ট থাকলে অটোমেটিক ${meta.label}-এ চলে যাবে।`, 'success');
        if (data.directLaunchUrl) {
          setLastLaunchUrl({ url: data.directLaunchUrl, label: `Open in ${meta.label}` });
        }
      }
    } catch {
      notify('নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleUpdateStatus = async (convId: string, nextStatus: SocialConversationStatus) => {
    const { headers } = await buildHeaders();
    try {
      const res = await fetch(
        `/api/admin/social-inbox/conversations/${encodeURIComponent(convId)}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers,
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        conversation?: SocialConversation;
      };
      if (res.ok && data.ok && data.conversation) {
        upsertLocalConversation(data.conversation);
        notify(
          nextStatus === 'resolved'
            ? 'চ্যাটটি Resolved করা হয়েছে।'
            : nextStatus === 'archived'
              ? 'চ্যাটটি Archive করা হয়েছে।'
              : 'চ্যাটটি আবার Open করা হয়েছে।',
          'success'
        );
      }
    } catch {
      notify('স্ট্যাটাস আপডেট করা যায়নি।', 'error');
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    const { headers } = await buildHeaders();
    try {
      const res = await fetch(
        `/api/admin/social-inbox/conversations/${encodeURIComponent(convId)}`,
        {
          method: 'DELETE',
          credentials: 'include',
          headers,
        }
      );
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== convId));
        if (selectedId === convId) setSelectedId(null);
        setConfirmDeleteId(null);
        notify('চ্যাটটি ডিলিট করা হয়েছে।', 'success');
      } else {
        notify('ডিলিট করা যায়নি।', 'error');
      }
    } catch {
      notify('ডিলিট করার সময় সমস্যা হয়েছে।', 'error');
    }
  };

  const handleSaveChannelConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const { headers } = await buildHeaders();
      const res = await fetch('/api/admin/social-inbox/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          links: linksForm,
          ...(waPhoneNumberId.trim() ? { whatsappPhoneNumberId: waPhoneNumberId.trim() } : {}),
          ...(waAccessToken.trim() ? { whatsappAccessToken: waAccessToken.trim() } : {}),
          ...(metaPageId.trim() ? { metaPageId: metaPageId.trim() } : {}),
          ...(metaIgAccountId.trim() ? { metaIgAccountId: metaIgAccountId.trim() } : {}),
          ...(metaPageAccessToken.trim()
            ? { metaPageAccessToken: metaPageAccessToken.trim() }
            : {}),
          ...(metaVerifyToken.trim() ? { metaWebhookVerifyToken: metaVerifyToken.trim() } : {}),
          ...(metaAppSecret.trim() ? { metaAppSecret: metaAppSecret.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        channels?: SocialChannelPublicStatus;
      };
      if (!res.ok || !data.ok || !data.channels) {
        notify(data.error || 'সেটিংস সেভ করা যায়নি।', 'error');
        return;
      }
      setChannels(data.channels);
      setWaPhoneNumberId('');
      setWaAccessToken('');
      setMetaPageId('');
      setMetaIgAccountId('');
      setMetaPageAccessToken('');
      setMetaVerifyToken('');
      setMetaAppSecret('');
      notify('চ্যানেল ও Webhook সেটিংস সেভ হয়েছে।', 'success');
    } catch {
      notify('সেটিংস সেভ করার সময় সমস্যা হয়েছে।', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleClearApiGroup = async (group: 'whatsapp' | 'meta') => {
    const { headers } = await buildHeaders();
    try {
      const res = await fetch('/api/admin/social-inbox/config', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(
          group === 'whatsapp' ? { clearWhatsappApi: true } : { clearMetaApi: true }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        channels?: SocialChannelPublicStatus;
      };
      if (res.ok && data.ok && data.channels) {
        setChannels(data.channels);
        notify(
          group === 'whatsapp'
            ? 'WhatsApp Cloud API credentials মুছে ফেলা হয়েছে।'
            : 'Meta Messenger/Instagram API credentials মুছে ফেলা হয়েছে।',
          'success'
        );
      }
    } catch {
      notify('credentials রিমুভ করা যায়নি।', 'error');
    }
  };

  const handleCopyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      notify(`${label} কপি হয়েছে।`, 'success');
    } catch {
      notify('কপি করা যায়নি।', 'error');
    }
  };

  const webhookFullUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/meta`
      : '/api/webhooks/meta';

  const activeLaunchHref = selectedConversation
    ? buildSocialDirectLaunchUrl(
        selectedConversation.channel,
        selectedConversation.customerHandle || selectedConversation.externalUserId || '',
        replyText.trim() || undefined,
        effectiveLinks
      )
    : '';

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Social &amp; WhatsApp Inbox
          </h1>
          <p className="text-sm text-slate-600">
            কাস্টমাররা WhatsApp, Facebook, Instagram বা ওয়েবসাইটে মেসেজ দিলে সরাসরি এখানে আসবে — AI Auto-Reply অথবা আপনি নিজেই দ্রুত উত্তর দিতে পারবেন।
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleQuickToggleAutoReply()}
            disabled={savingAi}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
              aiForm.enabled
                ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle instant AI Auto-Reply"
          >
            <Bot className="w-4 h-4" />
            <span>AI Auto-Reply: {aiForm.enabled ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchInbox(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
            title="Refresh incoming messages"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Section Segmented Switch + Connection Summary */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveSection('inbox')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'inbox'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Customer Messages</span>
            {totalUnread > 0 && (
              <span className="font-mono-num text-xs font-semibold text-pink-700">
                ({totalUnread})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('ai')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'ai'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>AI Auto-Reply</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('channels')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'channels'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Webhook &amp; Channel Setup</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          <span className={channels?.whatsappApi.configured ? 'text-emerald-700 font-medium' : ''}>
            WhatsApp: {channels?.whatsappApi.configured ? 'Connected' : 'Not connected'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className={channels?.metaApi.configured ? 'text-blue-700 font-medium' : ''}>
            Meta API: {channels?.metaApi.configured ? 'Connected' : 'Not connected'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className={aiForm.enabled ? 'text-emerald-700 font-medium' : ''}>
            AI Automation: {aiForm.enabled ? 'Active' : 'Paused'}
          </span>
        </div>
      </div>

      {authError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {authError}
        </div>
      )}

      {/* INBOX TAB */}
      {activeSection === 'inbox' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
          {/* LEFT: Incoming Conversations List */}
          <div
            className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col ${
              selectedConversation ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-3.5 border-b border-slate-200 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="কাস্টমারের নাম, নম্বর বা মেসেজ খুঁজুন..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setChannelFilter('all')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    channelFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {SOCIAL_CHANNEL_ORDER.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannelFilter(ch)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      channelFilter === ch
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {SOCIAL_CHANNEL_META[ch].shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  {(['open', 'resolved', 'archived', 'all'] as StatusFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`pb-0.5 font-medium capitalize border-b-2 transition-colors cursor-pointer ${
                        statusFilter === st
                          ? 'border-[#3749BB] text-[#3749BB]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <span className="text-slate-500 font-mono-num">
                  {filteredConversations.length}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center text-sm text-slate-500 gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                  <span>কাস্টমার মেসেজ লোড হচ্ছে...</span>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="px-6 py-14 text-center space-y-3">
                  <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-800">
                      এখনও কোনো কাস্টমার মেসেজ আসেনি
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      কেউ WhatsApp, Facebook Messenger, Instagram বা ওয়েবসাইটে মেসেজ পাঠালে সাথে সাথে এখানে জমা হবে — AI Auto-Reply চালু থাকলে দ্রুত উত্তরও দিয়ে দেবে।
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveSection('ai')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] text-white text-xs font-medium hover:bg-[#2c3ca0] cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Setup AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('channels')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Connect Channels</span>
                    </button>
                  </div>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const meta = SOCIAL_CHANNEL_META[conv.channel];
                  const active = conv.id === selectedId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => void handleSelectConversation(conv)}
                      className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        active ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                      >
                        <ChannelIcon channel={conv.channel} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              conv.unreadCount > 0
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-slate-800'
                            }`}
                          >
                            {conv.customerName}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono-num shrink-0">
                            {formatRelativeMessageTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                          <span className={meta.accentText}>{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{conv.customerHandle}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs truncate ${
                              conv.unreadCount > 0
                                ? 'text-slate-900 font-medium'
                                : 'text-slate-500'
                            }`}
                          >
                            {conv.lastMessageText}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="text-[11px] font-semibold font-mono-num text-pink-700 shrink-0">
                              {conv.unreadCount} new
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: Active Customer Conversation */}
          <div
            className={`lg:col-span-8 flex flex-col ${
              selectedConversation ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {!selectedConversation ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <MessageCircle className="w-10 h-10 text-slate-300" />
                <div className="space-y-1 max-w-md">
                  <h2 className="text-base font-semibold text-slate-900">
                    কাস্টমারের সাথে কথোপকথন
                  </h2>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    বাম পাশ থেকে কোনো কাস্টমারের মেসেজে ক্লিক করলে পুরো চ্যাট এখানে দেখা যাবে। চাইলে এক ক্লিকে <strong>AI Draft</strong> দিয়ে দ্রুত রিপ্লাই তৈরি করতে পারবেন।
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                        SOCIAL_CHANNEL_META[selectedConversation.channel].accentBg
                      } ${SOCIAL_CHANNEL_META[selectedConversation.channel].accentText} ${
                        SOCIAL_CHANNEL_META[selectedConversation.channel].accentBorder
                      }`}
                    >
                      <ChannelIcon
                        channel={selectedConversation.channel}
                        className="w-4 h-4"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 truncate">
                        {selectedConversation.customerName}
                      </h2>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                        <span
                          className={
                            SOCIAL_CHANNEL_META[selectedConversation.channel].accentText
                          }
                        >
                          {SOCIAL_CHANNEL_META[selectedConversation.channel].label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num truncate">
                          {selectedConversation.customerHandle}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{selectedConversation.status}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeLaunchHref && (
                      <a
                        href={activeLaunchHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          Open {SOCIAL_CHANNEL_META[selectedConversation.channel].shortLabel}
                        </span>
                      </a>
                    )}
                    {selectedConversation.status === 'resolved' ? (
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateStatus(selectedConversation.id, 'open')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        title="Reopen conversation"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Reopen</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateStatus(selectedConversation.id, 'resolved')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        title="Mark resolved"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Resolve</span>
                      </button>
                    )}
                    {confirmDeleteId === selectedConversation.id ? (
                      <button
                        type="button"
                        onClick={() =>
                          void handleDeleteConversation(selectedConversation.id)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedConversation.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="Delete conversation"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Chat Thread Messages */}
                <div className="flex-1 overflow-y-auto bg-slate-50/60 p-4 space-y-3 max-h-[430px]">
                  {selectedConversation.messages.map((msg) => {
                    const isOutgoing = msg.direction === 'outgoing';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isOutgoing ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isOutgoing
                              ? msg.isAiGenerated
                                ? 'bg-emerald-700 text-white rounded-br-sm'
                                : 'bg-[#3749BB] text-white rounded-br-sm'
                              : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-slate-500">
                          <span>
                            {isOutgoing
                              ? msg.isAiGenerated
                                ? 'AI Auto-Reply'
                                : 'Shop'
                              : msg.senderName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isOutgoing && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  msg.delivery === 'sent_api'
                                    ? 'text-emerald-700'
                                    : msg.delivery === 'failed'
                                      ? 'text-red-600'
                                      : 'text-slate-500'
                                }
                              >
                                {msg.delivery === 'sent_api'
                                  ? 'Sent'
                                  : msg.delivery === 'failed'
                                    ? 'Failed'
                                    : 'Saved'}
                              </span>
                            </>
                          )}
                        </div>
                        {msg.errorNote && (
                          <p className="text-[11px] text-red-600 mt-0.5 px-1">
                            {msg.errorNote}
                          </p>
                        )}
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {lastLaunchUrl && (
                  <div className="px-4 py-2.5 bg-amber-50 border-t border-amber-200 flex items-center justify-between gap-3 text-xs">
                    <span className="text-amber-900">
                      এই চ্যানেলের API যুক্ত না থাকায় রিপ্লাইটি এখানে সেভ রাখা হয়েছে। কাস্টমারের কাছে পাঠাতে পাশে ক্লিক করুন:
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={lastLaunchUrl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{lastLaunchUrl.label}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setLastLaunchUrl(null)}
                        className="text-amber-700 hover:text-amber-900 cursor-pointer"
                        aria-label="Dismiss"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Reply Templates + AI Draft + Reply Box */}
                <div className="border-t border-slate-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => void handleDraftAiReply()}
                      disabled={draftingAi}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-medium text-emerald-800 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {draftingAi ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>AI Draft Reply</span>
                    </button>
                    {DEFAULT_QUICK_REPLY_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setReplyText(tpl.text)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendReply} className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendReply(e);
                        }
                      }}
                      placeholder={`কাস্টমারকে ${SOCIAL_CHANNEL_META[selectedConversation.channel].shortLabel}-এ রিপ্লাই লিখুন অথবা AI Draft Reply ক্লিক করুন...`}
                      className="flex-1 resize-none border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {sendingReply ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>Reply</span>
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* AI AUTO-REPLY AUTOMATION TAB */}
      {activeSection === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveAiConfig}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  AI Auto-Reply Automation
                </h2>
                <p className="text-sm text-slate-500">
                  চালু রাখলে কাস্টমার WhatsApp, Facebook বা Instagram-এ মেসেজ দেওয়ামাত্রই আপনার আসল প্রোডাক্টের দাম ও স্টক দেখে AI সাথে সাথে রিপ্লাই দিয়ে দেবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setAiForm((prev) => ({ ...prev, enabled: !prev.enabled }))
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                  aiForm.enabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {aiForm.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            {channels && !channels.aiAvailable && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                সার্ভারে AI সার্ভিস এখনো কনফিগার করা হয়নি।
              </div>
            )}

            {/* Channel Toggles */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700">
                কোন কোন মাধ্যমে AI অটোমেটিক রিপ্লাই দেবে
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {AUTO_REPLY_CHANNELS.map((ch) => {
                  const checked = Boolean(aiForm.channels?.[ch]);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() =>
                        setAiForm((prev) => ({
                          ...prev,
                          channels: {
                            ...(prev.channels ?? {}),
                            [ch]: !checked,
                          },
                        }))
                      }
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        checked
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ChannelIcon channel={ch} className="w-3.5 h-3.5" />
                        {SOCIAL_CHANNEL_META[ch].shortLabel}
                      </span>
                      <span>{checked ? 'On' : 'Off'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language & Tone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Reply Language
                </label>
                <select
                  value={aiForm.replyLanguage}
                  onChange={(e) =>
                    setAiForm((prev) => ({
                      ...prev,
                      replyLanguage: e.target.value as SocialAiLanguage,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                >
                  <option value="auto">Auto (কাস্টমারের ভাষায়)</option>
                  <option value="bangla">সবসময় বাংলা</option>
                  <option value="english">Always English</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Conversation Tone
                </label>
                <select
                  value={aiForm.tone}
                  onChange={(e) =>
                    setAiForm((prev) => ({
                      ...prev,
                      tone: e.target.value as SocialAiTone,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                >
                  <option value="friendly">Friendly (বন্ধুসুলভ)</option>
                  <option value="professional">Professional (ফরমাল)</option>
                  <option value="concise">Concise (সংক্ষিপ্ত ও দ্রুত)</option>
                </select>
              </div>
            </div>

            {/* Custom Shop Knowledge */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Shop Rules &amp; Extra Information (AI এই তথ্যগুলো জেনে রিপ্লাই দেবে)
              </label>
              <textarea
                rows={4}
                value={aiForm.shopKnowledge}
                onChange={(e) =>
                  setAiForm((prev) => ({ ...prev, shopKnowledge: e.target.value }))
                }
                placeholder="উদাহরণ: ঢাকার ভেতরে ডেলিভারি চার্জ ১০০ টাকা, ঢাকার বাইরে কুরিয়ারে ১০২০ টাকা অগ্রিম। শোরুম খোলা প্রতিদিন সকাল ১০টা – রাত ৮টা। সব ল্যাপটপে ১ বছরের সার্ভিস ওয়ারেন্টি।"
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB] resize-y"
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                আপনার দোকানের নাম, ঠিকানা, ফোন নম্বর ও লাইভ প্রোডাক্টের দাম/স্টক স্বয়ংক্রিয়ভাবেই AI-কে দেওয়া হয়।
              </p>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingAi}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingAi ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save AI Auto-Reply</span>
              </button>
            </div>
          </form>

          {/* Live AI Reply Preview / Tester */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 self-start">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Test AI Auto-Reply
              </h2>
              <p className="text-xs text-slate-500">
                কাস্টমার কোনো প্রশ্ন করলে AI কেমন উত্তর দেবে তা এখানে সাথে সাথে পরীক্ষা করুন।
              </p>
            </div>

            <textarea
              rows={3}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              placeholder="কাস্টমারের একটি নমুনা প্রশ্ন লিখুন..."
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB] resize-none"
            />

            <button
              type="button"
              onClick={() => void handleTestAiReply()}
              disabled={testingAi || !testPrompt.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
            >
              {testingAi ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Generate Sample AI Reply</span>
            </button>

            {testReply && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                <p className="text-[11px] font-semibold text-emerald-800">
                  AI Auto-Reply Preview
                </p>
                <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                  {testReply}
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* WEBHOOK & CHANNEL SETUP TAB */}
      {activeSection === 'channels' && (
        <form onSubmit={handleSaveChannelConfig} className="space-y-6">
          <section className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              কীভাবে WhatsApp, Facebook ও Instagram মেসেজ সরাসরি এখানে আসবে
            </h2>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-600">
              <li>
                নিচের <strong>Webhook Callback URL</strong> এবং আপনার নিজের দেওয়া <strong>Webhook Verify Token</strong> কপি করে Meta Developer Dashboard-এ (WhatsApp / Messenger / Instagram Webhooks) পেস্ট করুন।
              </li>
              <li>
                WhatsApp Phone Number ID &amp; Access Token এবং Facebook Page Access Token এখানে সেভ করুন।
              </li>
              <li>
                এরপর যেকোনো কাস্টমার মেসেজ দিলেই স্বয়ংক্রিয়ভাবে এখানে চলে আসবে — এবং <strong>AI Auto-Reply</strong> চালু থাকলে AI সাথে সাথে উত্তর পাঠিয়ে দেবে।
              </li>
            </ol>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <code className="text-xs font-mono text-slate-800 bg-white border border-slate-200 rounded-md px-3 py-2 break-all">
                {webhookFullUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyText(webhookFullUrl, 'Webhook URL')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URL</span>
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    WhatsApp Business Cloud API
                  </h2>
                  <p className="text-xs text-slate-500">
                    {channels?.whatsappApi.configured
                      ? `Connected (${channels.whatsappApi.source}) · Phone ID: ${channels.whatsappApi.phoneNumberIdMasked}`
                      : 'কাস্টমারদের WhatsApp মেসেজ সরাসরি এখানে রিসিভ ও রিপ্লাই করতে কানেক্ট করুন।'}
                  </p>
                </div>
                {channels?.whatsappApi.configured && channels.whatsappApi.source === 'runtime' && (
                  <button
                    type="button"
                    onClick={() => void handleClearApiGroup('whatsapp')}
                    className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number ID
                  </label>
                  <input
                    type="text"
                    value={waPhoneNumberId}
                    onChange={(e) => setWaPhoneNumberId(e.target.value)}
                    placeholder={
                      channels?.whatsappApi.configured
                        ? 'Leave blank to keep existing'
                        : 'e.g. 123456789012345'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Permanent Access Token
                  </label>
                  <input
                    type="password"
                    value={waAccessToken}
                    onChange={(e) => setWaAccessToken(e.target.value)}
                    placeholder={
                      channels?.whatsappApi.hasAccessToken
                        ? 'Token saved securely on server'
                        : 'EAAG...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                </div>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Facebook Messenger &amp; Instagram DM API
                  </h2>
                  <p className="text-xs text-slate-500">
                    {channels?.metaApi.configured
                      ? `Connected (${channels.metaApi.source}) · Page ID: ${channels.metaApi.pageIdMasked || 'Set'}`
                      : 'Facebook Page ও Instagram DM সরাসরি এখানে রিসিভ ও রিপ্লাই করতে কানেক্ট করুন।'}
                  </p>
                </div>
                {channels?.metaApi.configured && channels.metaApi.source === 'runtime' && (
                  <button
                    type="button"
                    onClick={() => void handleClearApiGroup('meta')}
                    className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Facebook Page ID
                  </label>
                  <input
                    type="text"
                    value={metaPageId}
                    onChange={(e) => setMetaPageId(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Instagram Account ID
                  </label>
                  <input
                    type="text"
                    value={metaIgAccountId}
                    onChange={(e) => setMetaIgAccountId(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Page Access Token
                  </label>
                  <input
                    type="password"
                    value={metaPageAccessToken}
                    onChange={(e) => setMetaPageAccessToken(e.target.value)}
                    placeholder={
                      channels?.metaApi.hasPageAccessToken
                        ? 'Token saved securely on server'
                        : 'EAAG...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Webhook Verify Token
                    </label>
                    <input
                      type="password"
                      value={metaVerifyToken}
                      onChange={(e) => setMetaVerifyToken(e.target.value)}
                      placeholder={
                        channels?.metaApi.hasVerifyToken ? 'Saved' : 'Custom secret string'
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Meta App Secret (Optional)
                    </label>
                    <input
                      type="password"
                      value={metaAppSecret}
                      onChange={(e) => setMetaAppSecret(e.target.value)}
                      placeholder={
                        channels?.metaApi.hasAppSecret ? 'Saved' : 'For HMAC verification'
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Connected Social Media Pages (Optional)
              </h2>
              <p className="text-xs text-slate-500">
                যেকোনো প্ল্যাটফর্মে API যুক্ত না থাকলে সরাসরি পেজ ইনবক্সে যাওয়ার জন্য লিংকগুলো সংরক্ষণ করে রাখতে পারেন।
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  value={linksForm.whatsappNumber ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                  }
                  placeholder="+880 1711-000000"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Facebook Page URL
                </label>
                <input
                  type="url"
                  value={linksForm.facebookPageUrl ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, facebookPageUrl: e.target.value }))
                  }
                  placeholder="https://www.facebook.com/yourpage"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Instagram Profile URL
                </label>
                <input
                  type="url"
                  value={linksForm.instagramUrl ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, instagramUrl: e.target.value }))
                  }
                  placeholder="https://www.instagram.com/yourpage"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  YouTube Channel URL
                </label>
                <input
                  type="url"
                  value={linksForm.youtubeUrl ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, youtubeUrl: e.target.value }))
                  }
                  placeholder="https://www.youtube.com/@yourchannel"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  TikTok Profile URL
                </label>
                <input
                  type="url"
                  value={linksForm.tiktokUrl ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, tiktokUrl: e.target.value }))
                  }
                  placeholder="https://www.tiktok.com/@yourshop"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telegram Username
                </label>
                <input
                  type="text"
                  value={linksForm.telegramUsername ?? ''}
                  onChange={(e) =>
                    setLinksForm((prev) => ({ ...prev, telegramUsername: e.target.value }))
                  }
                  placeholder="@bestlaptopbd"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingConfig ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Save Settings</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
