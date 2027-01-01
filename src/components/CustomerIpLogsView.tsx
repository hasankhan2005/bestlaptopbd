import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Globe,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderStatus } from '../types/store';
import { downloadCsvFile, formatBDT, formatDateTime } from '../utils/format';

type IpFilterMode = 'all' | 'with-ip' | 'duplicates';

const STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Processing: 'bg-blue-50 text-blue-700 border-blue-200',
  'Out for Delivery': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',
};

export function CustomerIpLogsView() {
  const { state, notify } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<IpFilterMode>('all');
  const [copiedIpKey, setCopiedIpKey] = useState<string | null>(null);

  const sortedOrders = useMemo(() => {
    return [...(state.customerOrders ?? [])].sort((a, b) => {
      const ta = new Date(a.date).getTime();
      const tb = new Date(b.date).getTime();
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
      if (Number.isNaN(ta)) return 1;
      if (Number.isNaN(tb)) return -1;
      return tb - ta;
    });
  }, [state.customerOrders]);

  const ipCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of sortedOrders) {
      const ip = (order.customerIp || '').trim();
      if (!ip) continue;
      map.set(ip, (map.get(ip) ?? 0) + 1);
    }
    return map;
  }, [sortedOrders]);

  const stats = useMemo(() => {
    const totalOrders = sortedOrders.length;
    let ordersWithIp = 0;
    for (const order of sortedOrders) {
      if ((order.customerIp || '').trim()) {
        ordersWithIp += 1;
      }
    }
    const uniqueIps = ipCounts.size;
    let duplicateIpCount = 0;
    for (const count of ipCounts.values()) {
      if (count >= 2) duplicateIpCount += 1;
    }
    return { totalOrders, ordersWithIp, uniqueIps, duplicateIpCount };
  }, [sortedOrders, ipCounts]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedOrders.filter((order) => {
      const ip = (order.customerIp || '').trim();
      const ipCount = ip ? ipCounts.get(ip) ?? 1 : 0;

      if (filterMode === 'with-ip' && !ip) return false;
      if (filterMode === 'duplicates' && (!ip || ipCount < 2)) return false;

      if (!q) return true;
      const hay = [
        order.orderNumber,
        order.customerName,
        order.customerPhone,
        order.address || '',
        ip,
        order.status,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sortedOrders, ipCounts, searchQuery, filterMode]);

  const handleCopyIp = async (ip: string, key: string) => {
    try {
      await navigator.clipboard.writeText(ip);
      setCopiedIpKey(key);
      notify(`IP copied: ${ip}`, 'success');
      window.setTimeout(() => {
        setCopiedIpKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      notify('Unable to copy IP address.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) {
      notify('No matching records to export.', 'info');
      return;
    }
    const headers = [
      'Serial',
      'Order ID',
      'Date & Time',
      'Customer Name',
      'Phone Number',
      'Address',
      'IP Address',
      'Orders From Same IP',
      'Order Total (BDT)',
      'Status',
    ];
    const rows = filteredOrders.map((order, idx) => {
      const ip = (order.customerIp || '').trim();
      const count = ip ? ipCounts.get(ip) ?? 1 : 0;
      return [
        idx + 1,
        order.orderNumber,
        formatDateTime(order.date),
        order.customerName,
        order.customerPhone,
        order.address || '',
        ip || 'Not Recorded',
        ip ? count : '',
        Math.round(order.total || 0),
        order.status,
      ];
    });
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `customer-ip-logs-${stamp}.csv`;
    downloadCsvFile(headers, rows, filename);
    notify(`Exported ${filename}`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#3749BB]/10 text-[#3749BB] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Customer IP Logs
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              সকল কাস্টমারের নাম, ফোন নাম্বার, ঠিকানা ও অর্ডার IP Address সিরিয়াল তালিকা
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Admin Only
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              মোট অর্ডার
            </p>
            <ShoppingBag className="w-4 h-4 text-[#3749BB]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Total Orders</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              IP সহ অর্ডার
            </p>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">
            {stats.ordersWithIp}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Orders with IP</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              ইউনিক IP
            </p>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-indigo-700 mt-1.5 tabular-nums">
            {stats.uniqueIps}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Unique IP Addresses</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              একাধিক অর্ডার একই IP
            </p>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">
            {stats.duplicateIpCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Repeat / Duplicate IPs</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Name, Phone, Address, Order ID, or IP Address..."
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]/20 focus:border-[#3749BB] transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(
            [
              { id: 'all', label: `All Orders (${stats.totalOrders})` },
              { id: 'with-ip', label: `With IP Only (${stats.ordersWithIp})` },
              {
                id: 'duplicates',
                label: `Duplicate IPs Only (${stats.duplicateIpCount})`,
              },
            ] as { id: IpFilterMode; label: string }[]
          ).map((btn) => {
            const active = filterMode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilterMode(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-[#3749BB] text-white border-[#3749BB]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Info banner when older orders exist without IP */}
      {stats.totalOrders > 0 && stats.ordersWithIp === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>তথ্য:</strong> আপনার তালিকার বর্তমান অর্ডারগুলো IP ট্র্যাকিং চালু করার আগে করা হয়েছিল, তাই সেগুলোতে <strong>Not Recorded</strong> দেখাচ্ছে। এখন থেকে কাস্টমার যেকোনো নতুন অর্ডার করলেই তার <strong>IP Address</strong> স্বয়ংক্রিয়ভাবে এই টেবিলে যোগ হবে।
          </p>
        </div>
      )}

      {/* Serial Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 divide-x divide-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-3.5">Order ID</th>
                <th className="py-3 px-3.5">Date &amp; Time</th>
                <th className="py-3 px-3.5">Customer Name</th>
                <th className="py-3 px-3.5">Phone Number</th>
                <th className="py-3 px-3.5">Address</th>
                <th className="py-3 px-3.5">IP Address</th>
                <th className="py-3 px-3.5 text-center">Orders from IP</th>
                <th className="py-3 px-3.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <Globe className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-600">
                        No customer IP logs found
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        {searchQuery || filterMode !== 'all'
                          ? 'Try clearing your search or switching the filter to All Orders.'
                          : 'New orders placed by customers will automatically record their name, phone, address, and IP address here.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order, index) => {
                  const ip = (order.customerIp || '').trim();
                  const repeatCount = ip ? ipCounts.get(ip) ?? 1 : 0;
                  const isRepeat = repeatCount >= 2;
                  const copyKey = `${order.id}-${ip}`;
                  const isCopied = copiedIpKey === copyKey;
                  const statusClass =
                    STATUS_BADGE_MAP[order.status] ??
                    'bg-slate-50 text-slate-700 border-slate-200';

                  return (
                    <tr
                      key={order.id}
                      className={`divide-x divide-slate-200 hover:bg-slate-50/90 transition-colors ${
                        isRepeat ? 'bg-amber-50/30' : index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                      }`}
                    >
                      <td className="py-3 px-3.5 text-center font-bold text-slate-500 tabular-nums">
                        {index + 1}
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#3749BB]">
                          {order.orderNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {formatBDT(order.total)}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap text-slate-600 tabular-nums">
                        {formatDateTime(order.date)}
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-900">
                          {order.customerName}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-800 hover:text-[#3749BB] hover:underline"
                        >
                          <Phone className="w-3 h-3 text-slate-400" />
                          {order.customerPhone}
                        </a>
                      </td>

                      <td className="py-3 px-3.5 max-w-[260px]">
                        {order.address ? (
                          <div className="flex items-start gap-1.5 text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="leading-snug break-words">
                              {order.address}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {ip ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                              {ip}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyIp(ip, copyKey)}
                              title="Copy IP address"
                              aria-label={`Copy IP ${ip}`}
                              className="p-1 rounded-md text-slate-400 hover:text-[#3749BB] hover:bg-slate-100 transition cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-400 text-[11px] font-medium">
                            Not Recorded
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 text-center whitespace-nowrap">
                        {ip ? (
                          isRepeat ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold tabular-nums">
                              <AlertTriangle className="w-3 h-3" />
                              {repeatCount} orders
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold tabular-nums">
                              1 order
                            </span>
                          )
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusClass}`}
                        >
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Summary */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-500">
          <span>
            Showing <strong className="text-slate-700">{filteredOrders.length}</strong> of{' '}
            <strong className="text-slate-700">{stats.totalOrders}</strong> orders (newest first)
          </span>
          <span>
            Note: Older orders placed before IP tracking show &ldquo;Not Recorded&rdquo;.
          </span>
        </div>
      </div>
    </div>
  );
}
