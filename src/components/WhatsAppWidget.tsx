import React, { useMemo, useRef, useState } from 'react';
import { Phone, Send, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

function WhatsAppLogoIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M16.002 2.667C8.64 2.667 2.668 8.638 2.668 16c0 2.356.615 4.655 1.782 6.68L2.56 29.59l7.07-1.854A13.28 13.28 0 0 0 16.002 29.333c7.362 0 13.333-5.971 13.333-13.333S23.364 2.667 16.002 2.667Zm0 24.442c-2.054 0-4.067-.553-5.826-1.597l-.418-.248-4.196 1.1 1.12-4.09-.272-.433A11.06 11.06 0 0 1 4.892 16c0-6.126 4.984-11.11 11.11-11.11 6.126 0 11.11 4.984 11.11 11.11 0 6.126-4.984 11.109-11.11 11.109Zm6.093-8.32c-.334-.167-1.976-.975-2.282-1.087-.306-.111-.529-.167-.752.167-.223.334-.863 1.087-1.058 1.31-.195.223-.39.251-.724.084-.334-.167-1.41-.52-2.686-1.658-.993-.886-1.663-1.98-1.858-2.314-.195-.334-.021-.515.146-.681.15-.15.334-.39.501-.585.167-.195.223-.334.334-.557.111-.223.056-.418-.028-.585-.084-.167-.752-1.811-1.031-2.48-.271-.652-.547-.563-.752-.574-.195-.01-.418-.012-.641-.012a1.23 1.23 0 0 0-.891.418c-.306.334-1.169 1.143-1.169 2.787 0 1.644 1.197 3.233 1.364 3.456.167.223 2.356 3.598 5.708 5.045.798.344 1.421.55 1.907.704.801.255 1.53.219 2.106.133.642-.096 1.976-.808 2.255-1.588.278-.78.278-1.449.195-1.588-.084-.139-.306-.223-.641-.39Z" />
    </svg>
  );
}

function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8800') && digits.length === 14) {
    return `880${digits.slice(4)}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  if (digits.startsWith('880')) {
    return digits;
  }
  return digits;
}

const DEFAULT_QUICK_TOPICS = [
  'দাম ও স্টক জানতে চাই',
  'অর্ডার করতে চাই',
  'ওয়ারেন্টি ও সার্ভিসিং',
];

interface ChatBubble {
  id: string;
  text: string;
  time: string;
}

export function WhatsAppWidget() {
  const { state, notify } = useStore();
  const { settings } = state;
  const waConfig = state.homePage?.whatsapp;
  const waSubtitle = waConfig?.subtitle?.trim() || 'সরাসরি WhatsApp-এ যোগাযোগ করুন';
  const waGreeting =
    waConfig?.greeting?.trim() ||
    'আসসালামু আলাইকুম! ল্যাপটপ, ডেস্কটপ বা যেকোনো পণ্যের দাম, স্টক ও অর্ডারের জন্য এখান থেকেই সরাসরি মেসেজ পাঠান — মেসেজটি সরাসরি আমাদের লিংক করা WhatsApp চ্যাটে চলে যাবে।';
  const waHoursText = waConfig?.hoursText?.trim() || 'প্রতিদিন সকাল ১০টা – রাত ৮টা';
  const quickTopics =
    waConfig?.quickTopics && waConfig.quickTopics.length > 0
      ? waConfig.quickTopics.filter((t) => t.trim().length > 0)
      : DEFAULT_QUICK_TOPICS;

  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [sentMessages, setSentMessages] = useState<ChatBubble[]>([]);
  const waLinkRef = useRef<HTMLAnchorElement | null>(null);

  const displayNumber =
    settings.whatsappNumber?.trim() || settings.phone?.trim() || '+880 1711-000000';

  const waDigits = useMemo(
    () => normalizeWhatsAppDigits(displayNumber),
    [displayNumber]
  );

  const telHref = useMemo(() => {
    const clean = displayNumber.replace(/[^+\d]/g, '');
    return `tel:${clean || '+8801711000000'}`;
  }, [displayNumber]);

  const chatText =
    message.trim() ||
    `আসসালামু আলাইকুম ${settings.shopName}, আমি একটি প্রোডাক্ট সম্পর্কে জানতে চাই।`;

  const buildWhatsAppUrl = (text: string) =>
    waDigits
      ? `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

  const waHref = buildWhatsAppUrl(chatText);

  const dispatchMessageToWhatsApp = (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean) return;
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSentMessages((prev) => [
      ...prev.slice(-8),
      { id: `${Date.now()}`, text: clean, time: nowTime },
    ]);
    setMessage('');
    void fetch('/api/public/social-inbox/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'whatsapp',
        customerName: 'Website Visitor',
        text: clean,
      }),
    }).catch(() => {
      // Non-blocking capture: WhatsApp launch always proceeds
    });
    if (waLinkRef.current) {
      waLinkRef.current.href = buildWhatsAppUrl(clean);
      waLinkRef.current.click();
    }
    notify(`WhatsApp (${displayNumber}) চ্যাটে মেসেজ পাঠানো হচ্ছে...`, 'success');
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean) {
      dispatchMessageToWhatsApp(chatText);
      return;
    }
    dispatchMessageToWhatsApp(clean);
  };

  return (
    <div className="no-print fixed bottom-16 right-3 lg:bottom-6 lg:right-6 z-30 flex flex-col items-end gap-3">
      {/* Hidden anchor for Enter-key & quick-topic direct WhatsApp launch */}
      <a
        ref={waLinkRef}
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      >
        WhatsApp Link
      </a>

      {/* WhatsApp Contact Popup */}
      {open && (
        <div
          role="dialog"
          aria-label="WhatsApp Direct Contact"
          className="w-[305px] sm:w-[340px] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        >
          {/* WhatsApp Header */}
          <div className="bg-[#075E54] text-white px-4 py-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-sm">
                <WhatsAppLogoIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate leading-tight">
                  {settings.shopName}
                </p>
                <p className="text-[11px] text-emerald-100 truncate mt-0.5">
                  {waSubtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-full text-emerald-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
              aria-label="Close WhatsApp popup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Chat Body */}
          <div className="bg-[#EFEAE2] p-3.5 space-y-3">
            {/* Chat Thread (Greeting + Customer's Sent Bubbles) */}
            <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
              <div className="bg-white rounded-xl rounded-tl-none p-3 shadow-sm border border-black/5 space-y-1.5 max-w-[92%]">
                <p className="text-xs text-slate-800 leading-relaxed">
                  {waGreeting}
                </p>
                <p className="text-[10px] text-slate-400 text-right">
                  {waHoursText}
                </p>
              </div>

              {sentMessages.map((item) => (
                <div key={item.id} className="flex justify-end">
                  <div className="bg-[#D9FDD3] text-slate-900 rounded-xl rounded-tr-none px-3 py-2 shadow-sm border border-emerald-200 max-w-[88%] space-y-0.5">
                    <p className="text-xs leading-snug break-words">{item.text}</p>
                    <p className="text-[10px] text-emerald-800/70 text-right">
                      {item.time} ✓✓
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Direct WhatsApp Number Display Card */}
            <div className="bg-white rounded-xl p-2.5 border border-emerald-200 flex items-center justify-between gap-2 shadow-sm">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-500">
                  Linked WhatsApp Number
                </p>
                <p className="text-sm font-extrabold text-[#075E54] font-mono-num truncate">
                  {displayNumber}
                </p>
              </div>
              <a
                href={telHref}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#075E54] text-[11px] font-semibold transition-colors shrink-0"
                title="Call directly"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call</span>
              </a>
            </div>

            {/* Quick Topic Shortcuts (Click to send directly to linked WhatsApp chat) */}
            {quickTopics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {quickTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => dispatchMessageToWhatsApp(topic)}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            )}

            {/* Message Input & Send directly to linked WhatsApp */}
            <form
              onSubmit={handleFormSubmit}
              className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-[#25D366]"
            >
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="আপনার মেসেজ লিখুন..."
                className="flex-1 min-w-0 text-xs text-slate-800 placeholder:text-slate-400 bg-transparent focus:outline-none py-1"
              />
              <button
                type="submit"
                className="p-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white transition-colors shrink-0 cursor-pointer"
                aria-label="Send message to WhatsApp"
                title="Send directly to WhatsApp"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating WhatsApp Logo Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close WhatsApp chat popup' : 'Contact on WhatsApp'}
        title="WhatsApp-এ যোগাযোগ করুন"
        className="group relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
      >
        {open ? (
          <X className="w-5 h-5 sm:w-6 sm:h-6" />
        ) : (
          <WhatsAppLogoIcon className="w-6 h-6 sm:w-8 sm:h-8" />
        )}
      </button>
    </div>
  );
}
