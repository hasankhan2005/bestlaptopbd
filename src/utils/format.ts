export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const absFormatted = Math.abs(safe).toLocaleString('en-IN');
  return `${sign}৳${absFormatted}`;
}

export function getBDTLakhLabel(amount: number): string | null {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe);
  if (abs < 100_000) return null;
  const sign = safe < 0 ? '-' : '';
  const lakhs = (abs / 100_000).toFixed(2).replace(/\.?0+$/, '');
  return `${sign}৳${lakhs} lakh`;
}

export function formatBDTLakh(amount: number): string {
  return getBDTLakhLabel(amount) ?? formatBDT(amount);
}

export function getEffectiveProductPrice(product: {
  sellingPrice: number;
  discount?: number;
}): number {
  const base = Number.isFinite(product.sellingPrice) ? product.sellingPrice : 0;
  const rawDisc = Number.isFinite(product.discount) ? Number(product.discount) : 0;
  const clampedDisc = Math.max(0, Math.min(base, rawDisc));
  return Math.max(0, Math.round(base - clampedDisc));
}

export function formatDateShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function toLocalDateKey(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toLocalMonthKey(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateInvoiceNumber(existingSalesCount: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(existingSalesCount + 1).padStart(3, '0');
  return `BLBD-${y}${m}${d}-${seq}`;
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const raw = val === undefined || val === null ? '' : String(val);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function downloadCsvFile(
  headers: string[],
  rows: (string | number | undefined | null)[][],
  filename: string
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const OFFICIAL_BRAND_MAP: Record<string, string> = {
  asus: 'ASUS',
  lenovo: 'Lenovo',
  hp: 'HP',
  dell: 'Dell',
  apple: 'Apple',
  acer: 'Acer',
  msi: 'MSI',
  amd: 'AMD',
  intel: 'Intel',
  microsoft: 'Microsoft',
  samsung: 'Samsung',
  logitech: 'Logitech',
  'tp-link': 'TP-Link',
  'tp link': 'TP-Link',
  tplink: 'TP-Link',
  'd-link': 'D-Link',
  'd link': 'D-Link',
  dlink: 'D-Link',
  ugreen: 'UGREEN',
  havit: 'Havit',
  apc: 'APC',
  gigabyte: 'GIGABYTE',
  razer: 'Razer',
  huawei: 'HUAWEI',
  xiaomi: 'Xiaomi',
  redmi: 'Redmi',
  walton: 'Walton',
  fujitsu: 'Fujitsu',
  toshiba: 'Toshiba',
  dynabook: 'Dynabook',
  sony: 'Sony',
  lg: 'LG',
  benq: 'BenQ',
  viewsonic: 'ViewSonic',
  kingston: 'Kingston',
  sandisk: 'SanDisk',
  transcend: 'Transcend',
  corsair: 'Corsair',
  wd: 'WD',
  'western digital': 'Western Digital',
  seagate: 'Seagate',
  a4tech: 'A4Tech',
  rapoo: 'Rapoo',
  fantech: 'Fantech',
  redragon: 'Redragon',
  baseus: 'Baseus',
  anker: 'Anker',
  orico: 'ORICO',
  epson: 'Epson',
  canon: 'Canon',
  brother: 'Brother',
  hikvision: 'Hikvision',
  dahua: 'Dahua',
  jbl: 'JBL',
  dji: 'DJI',
  chuwi: 'CHUWI',
  avita: 'AVITA',
  honor: 'HONOR',
  realme: 'realme',
  oneplus: 'OnePlus',
  google: 'Google',
  nvidia: 'NVIDIA',
  zotac: 'ZOTAC',
  asrock: 'ASRock',
  biostar: 'BIOSTAR',
  'cooler master': 'Cooler Master',
  thermaltake: 'Thermaltake',
  'lian li': 'Lian Li',
  lianli: 'Lian Li',
  nzxt: 'NZXT',
  tenda: 'Tenda',
  netgear: 'NETGEAR',
  mikrotik: 'MikroTik',
  ubiquiti: 'Ubiquiti',
  other: 'Other',
};

export function formatOfficialBrandName(rawBrand?: string): string {
  const clean = (rawBrand ?? '').trim().replace(/\s+/g, ' ');
  if (!clean) return 'Other';
  const mapped = OFFICIAL_BRAND_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  if (clean === clean.toLowerCase()) {
    return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }
  return clean;
}

export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

export function normalizeBDPhone(raw: string): string {
  const digitsAndPlus = raw.trim().replace(/[\s()-]+/g, '');
  if (digitsAndPlus.startsWith('+8801') && digitsAndPlus.length === 14) {
    return digitsAndPlus.slice(3);
  }
  if (digitsAndPlus.startsWith('8801') && digitsAndPlus.length === 13) {
    return digitsAndPlus.slice(2);
  }
  if (digitsAndPlus.startsWith('88001') && digitsAndPlus.length === 14) {
    return digitsAndPlus.slice(3);
  }
  return digitsAndPlus;
}

export function isValidBDPhone(raw: string): boolean {
  return BD_PHONE_REGEX.test(normalizeBDPhone(raw));
}

export function toBDWhatsAppNumber(raw: string): string {
  const normalized = normalizeBDPhone(raw).replace(/\D/g, '');
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    return `88${normalized}`;
  }
  return raw.replace(/\D/g, '');
}

export function buildBackInStockWhatsAppUrl(params: {
  customerName: string;
  customerPhone: string;
  productName: string;
  price?: number;
  stock?: number;
  shopName?: string;
}): string {
  const waPhone = toBDWhatsAppNumber(params.customerPhone);
  const priceBit =
    typeof params.price === 'number' && params.price > 0
      ? ` (Price: ${formatBDT(params.price)})`
      : '';
  const stockBit =
    typeof params.stock === 'number' && params.stock > 0
      ? ` — ${params.stock} pcs available now`
      : '';
  const shop = params.shopName?.trim() || 'Best Laptop BD';
  const msg = `Assalamu Alaikum ${params.customerName || 'Customer'}, great news from ${shop}! "${params.productName}"${priceBit} is back in stock${stockBit}. Let us know if you would like to order it!`;
  return `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(msg)}`;
}


