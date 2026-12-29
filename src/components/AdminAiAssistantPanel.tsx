import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Copy,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { NavTab } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../utils/format';

interface AdminAiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  activeTab: NavTab;
  activeTabLabel: string;
  canViewFinancials: boolean;
  canUseTab?: (tab: NavTab) => boolean;
  onNavigate?: (tab: NavTab) => void;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedTab?: NavTab;
  suggestedTabLabel?: string;
}

interface QuickShortcut {
  tab: NavTab;
  label: string;
  badge?: number;
  urgent?: boolean;
}

const TAB_QUICK_PROMPTS: Partial<Record<NavTab, string[]>> = {
  dashboard: [
    'আজকের ব্যবসার সারসংক্ষেপ ও দ্রুত করণীয় তালিকা দাও',
    'কম স্টকের প্রোডাক্ট দেখে রিস্টক প্ল্যান তৈরি করো',
    'বিক্রি দ্রুত বাড়ানোর ৩টি কাজের ধাপ বলো',
  ],
  pos: [
    'কাস্টমারকে আপসেল করার ২টি শর্ট লাইন লিখে দাও',
    'বিল দেওয়ার পর ধন্যবাদ WhatsApp মেসেজ লিখে দাও',
  ],
  orders: [
    'পেন্ডিং অর্ডার কনফার্ম করার রেডি WhatsApp মেসেজ লিখো',
    'কুরিয়ারে পাঠানোর পর কাস্টমারের জন্য শর্ট মেসেজ দাও',
    'পেন্ডিং অর্ডারগুলোর দ্রুত সারসংক্ষেপ দাও',
  ],
  products: [
    'কম স্টকের প্রোডাক্টগুলোর রিস্টক লিস্ট তৈরি করো',
    'Facebook পোস্টের জন্য একটা রেডি ল্যাপটপ ক্যাপশন লিখো',
    'প্রোডাক্টের আকর্ষণীয় শর্ট ডেসক্রিপশন টেমপ্লেট দাও',
  ],
  'categories-brands': [
    'ক্যাটাগরি সাজানোর দ্রুত উপায় ও ৩টি আইডিয়া দাও',
    'কোন ব্র্যান্ডগুলোতে অফার দিলে বিক্রি বাড়বে?',
  ],
  combos: [
    'ল্যাপটপ + অ্যাক্সেসরিজের ২টি লাভজনক কম্বো অফার লিখো',
    'কম্বো অফারের জন্য রেডি Facebook ক্যাপশন লিখো',
  ],
  'stock-requests': [
    'স্টক ফিরে এলে কাস্টমারকে জানানোর রেডি WhatsApp মেসেজ লিখো',
  ],
  purchases: [
    'কোন প্রোডাক্টগুলো আগে কেনা উচিত তা সাজিয়ে দাও',
    'সাপ্লায়ার বকেয়া পরিশোধের দ্রুত প্ল্যান তৈরি করো',
  ],
  customers: [
    'বকেয়া (Due) আদায়ের বিনয়ী WhatsApp রিমাইন্ডার লিখো',
    'পুরানো কাস্টমারদের ফিরিয়ে আনার শর্ট অফার মেসেজ লিখো',
  ],
  reviews: [
    '৫ স্টার রিভিউর জন্য ধন্যবাদ রিপ্লাই লিখো',
    'অসন্তুষ্ট কাস্টমারের রিভিউর প্রফেশনাল উত্তর লিখো',
  ],
  questions: [
    'ওয়ারেন্টি ও দাম নিয়ে প্রশ্নের রেডি উত্তর লিখো',
  ],
  'account-ledger': [
    'বর্তমান আয়, খরচ ও বকেয়ার দ্রুত বিশ্লেষণ দাও',
    'ক্যাশ ফ্লো ভালো রাখার ৩টি দ্রুত পদক্ষেপ বলো',
  ],
  payments: [
    'পেমেন্ট ভেরিফিকেশন ও COD অগ্রিম নীতিমালার বাংলা টেক্সট লিখো',
  ],
  expenses: [
    'দোকানের খরচ বিশ্লেষণ ও কমানোর ৩টি বাস্তব উপায় বলো',
  ],
  reports: [
    'রিপোর্ট দেখে আগামী ৭ দিনের কাজের প্ল্যান তৈরি করো',
  ],
  'daily-closing': [
    'আজকের ক্লোজিং রিপোর্টের ছোট সারসংক্ষেপ তৈরি করো',
  ],
  coupons: [
    'নতুন ডিসকাউন্ট ক্যাম্পেইনের ৩টি কুপন কোড ও অফার টেক্সট লিখো',
  ],
  'homepage-editor': [
    'হোম পেজ ব্যানারের জন্য আকর্ষণীয় বাংলা ও ইংরেজি হেডলাইন লিখো',
    'কাস্টমারের বিশ্বাস বাড়াতে ৩টি হাইলাইট পয়েন্ট লিখো',
  ],
  seo: [
    'বাংলাদেশে ল্যাপটপ শপের জন্য ৫টি সেরা SEO কিওয়ার্ড ও টাইটেল দাও',
    'পরবর্তী ব্লগ পোস্টের ৩টি আইডিয়া ও হেডলাইন দাও',
  ],
  'social-inbox': [
    'WhatsApp ও Facebook-এর জন্য ৩টি দ্রুত রিপ্লাই টেমপ্লেট লিখো',
    'দাম জিজ্ঞেস করা কাস্টমারের জন্য রেডি বাংলা রিপ্লাই লিখো',
  ],
  'staff-accounts': [
    'Manager ও Editor-এর প্রতিদিনের কাজের চেকলিস্ট তৈরি করো',
  ],
  settings: [
    'দোকানের সেটিংস ও ব্যাকআপ সুরক্ষার দ্রুত চেকলিস্ট দাও',
  ],
};

function detectSuggestedTab(
  prompt: string,
  reply: string,
  activeTab: NavTab,
  canUseTab?: (tab: NavTab) => boolean
): { tab: NavTab; label: string } | undefined {
  const combined = `${prompt} ${reply}`.toLowerCase();
  const candidates: Array<{ tab: NavTab; label: string; keywords: string[] }> = [
    { tab: 'social-inbox', label: 'Social & WhatsApp Inbox', keywords: ['whatsapp', 'messenger', 'facebook inbox', 'রিপ্লাই', 'মেসেজ'] },
    { tab: 'orders', label: 'Customer Orders', keywords: ['order', 'অর্ডার', 'কুরিয়ার', 'পেন্ডিং'] },
    { tab: 'products', label: 'Products & Stock', keywords: ['restock', 'রিস্টক', 'low stock', 'কম স্টক', 'প্রোডাক্ট'] },
    { tab: 'customers', label: 'Customers & Due', keywords: ['due', 'বকেয়া', 'customer'] },
    { tab: 'homepage-editor', label: 'Home Page Editor', keywords: ['banner', 'ব্যানার', 'homepage', 'হোম পেজ', 'slide'] },
    { tab: 'seo', label: 'SEO & Marketing', keywords: ['seo', 'keyword', 'কিওয়ার্ড', 'ব্লগ', 'blog'] },
    { tab: 'reviews', label: 'Reviews', keywords: ['review', 'রিভিউ'] },
    { tab: 'questions', label: 'Questions & Answers', keywords: ['q&a', 'প্রশ্ন', 'question'] },
    { tab: 'daily-closing', label: 'Daily Closing Report', keywords: ['closing', 'ক্লোজিং', 'আজকের হিসাব'] },
    { tab: 'coupons', label: 'Coupons', keywords: ['coupon', 'কুপন', 'ডিসকাউন্ট'] },
  ];
  for (const c of candidates) {
    if (c.tab === activeTab) continue;
    if (canUseTab && !canUseTab(c.tab)) continue;
    if (c.keywords.some((k) => combined.includes(k))) {
      return { tab: c.tab, label: c.label };
    }
  }
  return undefined;
}

export function AdminAiAssistantPanel({
  open,
  onClose,
  activeTab,
  activeTabLabel,
  canViewFinancials,
  canUseTab,
  onNavigate,
}: AdminAiAssistantPanelProps) {
  const { state, notify, getApiAuthHeader } = useStore();
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  const counts = useMemo(() => {
    const products = state.products ?? [];
    const orders = state.customerOrders ?? [];
    const lowStockLimit = Number(state.settings.lowStockLimit || 3);
    const lowStock = products.filter((p) => p.stock <= lowStockLimit);
    const pendingOrders = orders.filter((o) => o.status === 'Pending');
    const processingOrders = orders.filter((o) => o.status === 'Processing');
    const pendingReviews = (state.reviews ?? []).filter((r) => r.status === 'pending');
    const pendingQuestions = (state.questions ?? []).filter((q) => q.status === 'pending');
    const openStockRequests = (state.stockRequests ?? []).filter((r) => r.status === 'Pending');
    return {
      products,
      orders,
      lowStockLimit,
      lowStock,
      pendingOrders,
      processingOrders,
      pendingReviews,
      pendingQuestions,
      openStockRequests,
    };
  }, [state]);

  const quickShortcuts = useMemo<QuickShortcut[]>(() => {
    const list: QuickShortcut[] = [
      {
        tab: 'orders',
        label: 'Orders',
        badge: counts.pendingOrders.length,
        urgent: counts.pendingOrders.length > 0,
      },
      {
        tab: 'social-inbox',
        label: 'Inbox',
      },
      {
        tab: 'products',
        label: 'Low Stock',
        badge: counts.lowStock.length,
        urgent: counts.lowStock.length > 0,
      },
      {
        tab: 'reviews',
        label: 'Reviews',
        badge: counts.pendingReviews.length,
      },
      {
        tab: 'questions',
        label: 'Q&A',
        badge: counts.pendingQuestions.length,
      },
      {
        tab: 'stock-requests',
        label: 'Requests',
        badge: counts.openStockRequests.length,
      },
    ];
    if (canViewFinancials) {
      list.push({ tab: 'daily-closing', label: 'Closing' });
    }
    return list.filter((s) => (canUseTab ? canUseTab(s.tab) : true));
  }, [counts, canViewFinancials, canUseTab]);

  const contextSummary = useMemo(() => {
    const {
      products,
      orders,
      lowStockLimit,
      lowStock,
      pendingOrders,
      processingOrders,
      pendingReviews,
      pendingQuestions,
      openStockRequests,
    } = counts;

    const lines: string[] = [
      `Shop: ${state.settings.shopName}`,
      `Total Products: ${products.length} (Low Stock <= ${lowStockLimit}: ${lowStock.length})`,
      lowStock.length > 0
        ? `Low Stock Items: ${lowStock
            .slice(0, 8)
            .map((p) => `${p.name} (qty ${p.stock}, ${formatBDT(p.sellingPrice)})`)
            .join(', ')}`
        : '',
      `Customer Orders: Total ${orders.length}, Pending ${pendingOrders.length}, Processing ${processingOrders.length}`,
      pendingOrders.length > 0
        ? `Top Pending Orders: ${pendingOrders
            .slice(0, 5)
            .map((o) => `#${o.orderNumber} (${o.customerName}, ${formatBDT(o.total)})`)
            .join(', ')}`
        : '',
      `Pending Reviews: ${pendingReviews.length}, Pending Questions: ${pendingQuestions.length}, Stock Requests: ${openStockRequests.length}`,
      `Active Coupons: ${(state.coupons ?? []).filter((c) => c.active).length}`,
    ];

    if (canViewFinancials) {
      const sales = state.sales ?? [];
      const todayKey = new Date().toISOString().slice(0, 10);
      const todaySales = sales.filter((s) => (s.date || '').slice(0, 10) === todayKey);
      const todayTotal = todaySales.reduce((sum, s) => sum + Number(s.total || 0), 0);
      const totalRevenue = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
      const totalExpenses = (state.expenses ?? []).reduce(
        (sum, ex) => sum + Number(ex.amount || 0),
        0
      );
      const dueCustomers = (state.customers ?? [])
        .filter((c) => Number(c.totalDue || 0) > 0)
        .sort((a, b) => Number(b.totalDue || 0) - Number(a.totalDue || 0));
      const customerDue = (state.customers ?? []).reduce(
        (sum, c) => sum + Number(c.totalDue || 0),
        0
      );
      const supplierDue = (state.suppliers ?? []).reduce(
        (sum, s) => sum + Number(s.totalDue || 0),
        0
      );
      lines.push(
        `Today Sales: ${todaySales.length} invoices, ${formatBDT(todayTotal)}`,
        `Total Sales Revenue: ${formatBDT(totalRevenue)} (${sales.length} invoices)`,
        `Total Expenses: ${formatBDT(totalExpenses)}`,
        `Customer Due Receivable: ${formatBDT(customerDue)}`,
        dueCustomers.length > 0
          ? `Top Due Customers: ${dueCustomers
              .slice(0, 4)
              .map((c) => `${c.name} (${formatBDT(c.totalDue)})`)
              .join(', ')}`
          : '',
        `Supplier Due Payable: ${formatBDT(supplierDue)}`
      );
    }

    return lines.filter(Boolean).join('\n');
  }, [state, counts, canViewFinancials]);

  const quickPrompts =
    TAB_QUICK_PROMPTS[activeTab] ?? [
      `${activeTabLabel} নিয়ে কাজ দ্রুত করার পরামর্শ দাও`,
      'কাস্টমারের জন্য একটি রেডি WhatsApp মেসেজ লিখে দাও',
    ];

  const sendPrompt = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;
    const userMsg: ChatEntry = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    try {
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
      const res = await fetch('/api/admin/ai/assistant', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          prompt: clean,
          activeTab,
          activeTabLabel,
          contextSummary,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            text: data.error || 'দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি। আবার চেষ্টা করুন।',
          },
        ]);
        return;
      }
      const suggestion = detectSuggestedTab(clean, data.reply, activeTab, canUseTab);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          suggestedTab: suggestion?.tab,
          suggestedTabLabel: suggestion?.label,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: 'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('AI উত্তর কপি হয়েছে।', 'success');
    } catch {
      notify('কপি করা যায়নি।', 'error');
    }
  };

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        aria-label="Admin AI Assistant"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#3749BB] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Admin AI Assistant
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Active: {activeTabLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                title="Clear chat"
                aria-label="Clear chat"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Close AI Assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Fast One-Click Task Shortcuts */}
        {onNavigate && quickShortcuts.length > 0 && (
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-white">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-2">
              <Zap className="w-3.5 h-3.5 text-[#EF4A23]" />
              <span>দ্রুত কাজ (Quick Jump)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickShortcuts.map((s) => (
                <button
                  key={s.tab}
                  type="button"
                  onClick={() => onNavigate(s.tab)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                    activeTab === s.tab
                      ? 'bg-[#3749BB] text-white border-[#3749BB]'
                      : s.urgent
                      ? 'bg-orange-50 text-[#c93814] border-orange-200 hover:bg-orange-100'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#3749BB] hover:text-[#3749BB]'
                  }`}
                >
                  <span>{s.label}</span>
                  {typeof s.badge === 'number' && s.badge > 0 && (
                    <span
                      className={`font-mono-num px-1 rounded text-[10px] ${
                        activeTab === s.tab
                          ? 'bg-white/20 text-white'
                          : s.urgent
                          ? 'bg-[#EF4A23] text-white'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {s.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
          {messages.length === 0 ? (
            <div className="space-y-4 py-2">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {activeTabLabel} — কাজ দ্রুত করতে কী লাগবে?
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  এক ক্লিকে রেডি WhatsApp/Facebook মেসেজ, রিস্টক লিস্ট, ক্যাপশন বা ব্যবসার সারসংক্ষেপ নিন — তারপর সরাসরি কপি বা সংশ্লিষ্ট পেজে চলে যান।
                </p>
              </div>
              <div className="space-y-2">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendPrompt(p)}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#3749BB] hover:bg-blue-50/40 text-xs font-medium text-slate-800 transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#3749BB] shrink-0" />
                    <span>{p}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    m.role === 'user'
                      ? 'bg-[#3749BB] text-white rounded-br-sm'
                      : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'assistant' && (
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 px-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(m.text)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:border-slate-300 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    {m.suggestedTab && m.suggestedTabLabel && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate(m.suggestedTab!)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#3749BB]/30 bg-blue-50 text-[11px] font-semibold text-[#3749BB] hover:bg-blue-100 cursor-pointer"
                      >
                        <span>Open {m.suggestedTabLabel}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
              <Loader2 className="w-4 h-4 animate-spin text-[#3749BB]" />
              <span>AI তৈরি করছে...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-3 border-t border-slate-200 bg-white flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder={`${activeTabLabel} নিয়ে যেকোনো কাজের নির্দেশ লিখুন...`}
            className="flex-1 resize-none border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3749BB]/25 focus:border-[#3749BB]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center justify-center p-2.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white cursor-pointer disabled:opacity-50 shrink-0"
            aria-label="Send prompt to AI"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
