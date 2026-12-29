import { Product } from '../types/store';

const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const BANGLA_TO_ENGLISH_ALIASES: Array<[string, string[]]> = [
  ['ল্যাপটপ', ['laptop', 'notebook', 'ultrabook']],
  ['লেপটপ', ['laptop']],
  ['কম্পিউটার', ['computer', 'desktop', 'pc']],
  ['ডেস্কটপ', ['desktop', 'pc']],
  ['ডেল', ['dell']],
  ['এইচপি', ['hp']],
  ['আসুস', ['asus']],
  ['এসুস', ['asus']],
  ['লেনোভো', ['lenovo']],
  ['লেনভো', ['lenovo']],
  ['অ্যাপল', ['apple', 'macbook']],
  ['এপল', ['apple', 'macbook']],
  ['ম্যাকবুক', ['macbook', 'apple']],
  ['মেকবুক', ['macbook', 'apple']],
  ['এসার', ['acer']],
  ['এমএসআই', ['msi']],
  ['গিগাবাইট', ['gigabyte']],
  ['স্যামসাং', ['samsung']],
  ['লজিটেক', ['logitech']],
  ['টিপিলিংক', ['tp-link', 'tplink']],
  ['এসএসডি', ['ssd', 'nvme', 'storage']],
  ['হার্ডডিস্ক', ['hdd', 'hard disk', 'storage']],
  ['র‍্যাম', ['ram', 'memory', 'ddr4', 'ddr5']],
  ['র্যাম', ['ram', 'memory']],
  ['রম', ['ram', 'rom']],
  ['প্রসেসর', ['processor', 'cpu', 'core', 'ryzen']],
  ['গ্রাফিক্স', ['graphics', 'gpu', 'rtx', 'gtx']],
  ['মনিটর', ['monitor', 'display', 'screen']],
  ['ডিসপ্লে', ['display', 'screen', 'monitor']],
  ['রাউটার', ['router', 'wifi', 'networking']],
  ['ওয়াইফাই', ['wifi', 'router', 'networking']],
  ['মাউস', ['mouse']],
  ['কীবোর্ড', ['keyboard']],
  ['কিবোর্ড', ['keyboard']],
  ['চার্জার', ['charger', 'adapter', 'power']],
  ['অ্যাডাপ্টার', ['adapter', 'charger']],
  ['ব্যাটারি', ['battery', 'power']],
  ['ব্যাগ', ['bag', 'backpack']],
  ['স্পিকার', ['speaker', 'audio']],
  ['হেডফোন', ['headphone', 'earphone', 'audio']],
  ['কুলিং', ['cooling', 'cooler', 'fan']],
  ['হাব', ['hub', 'usb', 'type-c']],
  ['গেমিং', ['gaming']],
  ['অফিস', ['office', 'business']],
  ['স্টুডেন্ট', ['student', 'budget']],
  ['টাচস্ক্রিন', ['touch', 'touchscreen']],
  ['কোর', ['core']],
  ['রাইজেন', ['ryzen']],
  ['নতুন', ['brand new', 'new']],
  ['ইউজড', ['used']],
  ['রিফার্বিশড', ['refurbished']],
  ['গ্যাজেট', ['gadget', 'accessories']],
  ['এক্সেসরিজ', ['accessories']],
];

const BANGLISH_ALIASES: Record<string, string[]> = {
  laptap: ['laptop'],
  leptop: ['laptop'],
  lptop: ['laptop'],
  notbook: ['notebook', 'laptop'],
  komputer: ['computer', 'desktop'],
  del: ['dell'],
  asuss: ['asus'],
  assus: ['asus'],
  lenvo: ['lenovo'],
  lenova: ['lenovo'],
  macbok: ['macbook'],
  mackbook: ['macbook'],
  makbook: ['macbook'],
  proccesor: ['processor'],
  procesor: ['processor'],
  keybord: ['keyboard'],
  kyboard: ['keyboard'],
  mouce: ['mouse'],
  moniter: ['monitor'],
  monitr: ['monitor'],
  routar: ['router'],
  rawter: ['router'],
  chargar: ['charger'],
  bettery: ['battery'],
  batary: ['battery'],
  grafics: ['graphics'],
  geming: ['gaming'],
};

const BANGLA_CHAR_MAP: Record<string, string> = {
  অ: 'o',
  আ: 'a',
  ই: 'i',
  ঈ: 'i',
  উ: 'u',
  ঊ: 'u',
  ঋ: 'ri',
  এ: 'e',
  ঐ: 'oi',
  ও: 'o',
  ঔ: 'ou',
  ক: 'k',
  খ: 'kh',
  গ: 'g',
  ঘ: 'gh',
  ঙ: 'ng',
  চ: 'ch',
  ছ: 'ch',
  জ: 'j',
  ঝ: 'jh',
  ঞ: 'n',
  ট: 't',
  ঠ: 'th',
  ড: 'd',
  ঢ: 'dh',
  ণ: 'n',
  ত: 't',
  থ: 'th',
  দ: 'd',
  ধ: 'dh',
  ন: 'n',
  প: 'p',
  ফ: 'f',
  ব: 'b',
  ভ: 'bh',
  ম: 'm',
  য: 'j',
  র: 'r',
  ল: 'l',
  শ: 's',
  ষ: 's',
  স: 's',
  হ: 'h',
  ড়: 'r',
  ঢ়: 'rh',
  য়: 'y',
  ৎ: 't',
  'ং': 'ng',
  'ঃ': 'h',
  'ঁ': '',
  'া': 'a',
  'ি': 'i',
  'ী': 'i',
  'ু': 'u',
  'ূ': 'u',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
  '্': '',
};

export function normalizeSearchText(raw: string): string {
  if (!raw) return '';
  let out = raw.normalize('NFKC').toLowerCase().replace(/[\u200c\u200d]/g, '');
  out = out.replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch);
  return out.replace(/\s+/g, ' ').trim();
}

function transliterateBanglaToLatin(raw: string): string {
  let result = '';
  for (const ch of raw) {
    if (BANGLA_CHAR_MAP[ch] !== undefined) {
      result += BANGLA_CHAR_MAP[ch];
    } else {
      result += ch;
    }
  }
  return result.replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function phoneticNormalizeLatin(token: string): string {
  return token
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
}

function damerauLevenshtein(a: string, b: string, maxLimit = 2): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxLimit) return maxLimit + 1;
  if (a === b) return 0;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0)
  );
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxLimit + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxLimit && i > 2) {
      // Early pruning cannot break later transpositions safely unless strictly bounded; keep full small matrix
    }
  }
  return dp[lenA][lenB];
}

function getSearchTokenVariants(rawToken: string): string[] {
  const variants = new Set<string>([rawToken]);
  const cleanAlnum = rawToken.replace(/[^a-z0-9\u0980-\u09ff]/g, '');
  if (cleanAlnum) variants.add(cleanAlnum);

  if (BANGLISH_ALIASES[rawToken]) {
    for (const mapped of BANGLISH_ALIASES[rawToken]) variants.add(mapped);
  }
  if (BANGLISH_ALIASES[cleanAlnum]) {
    for (const mapped of BANGLISH_ALIASES[cleanAlnum]) variants.add(mapped);
  }

  for (const [bnTerm, engList] of BANGLA_TO_ENGLISH_ALIASES) {
    if (
      rawToken === bnTerm ||
      rawToken.includes(bnTerm) ||
      (bnTerm.length >= 3 &&
        /[\u0980-\u09ff]/.test(rawToken) &&
        damerauLevenshtein(rawToken, bnTerm, 1) <= 1)
    ) {
      for (const eng of engList) {
        for (const sub of eng.split(' ')) {
          variants.add(sub);
        }
      }
    }
  }

  if (/[\u0980-\u09ff]/.test(rawToken)) {
    const latin = transliterateBanglaToLatin(rawToken);
    if (latin && latin.length >= 2) {
      for (const sub of latin.split(' ')) {
        if (sub.length >= 2) variants.add(sub);
      }
    }
  }

  return Array.from(variants).filter(Boolean);
}

interface SearchableFields {
  fullLower: string;
  nameLower: string;
  brandLower: string;
  codeLower: string;
  tokens: string[];
  phoneticTokens: string[];
}

const productSearchCache = new WeakMap<Product, { sig: string; fields: SearchableFields }>();

function getProductSearchFields(p: Product): SearchableFields {
  const sig = `${p.productCode ?? ''}|${p.name}|${p.brand}|${p.category}|${p.subCategory ?? ''}|${p.model ?? ''}|${p.processor ?? ''}|${p.ram ?? ''}|${p.ssd ?? ''}|${p.updatedAt ?? ''}`;
  const cached = productSearchCache.get(p);
  if (cached && cached.sig === sig) {
    return cached.fields;
  }

  const rawText = [
    p.productCode,
    p.name,
    p.brand,
    p.category,
    p.subCategory,
    p.model,
    p.processor,
    p.ram,
    p.ssd,
    p.hdd,
    p.displaySize,
    p.graphics,
    p.seoKeywords,
  ]
    .filter(Boolean)
    .join(' ');

  const fullLower = normalizeSearchText(rawText);
  const nameLower = normalizeSearchText(p.name);
  const brandLower = normalizeSearchText(p.brand);
  const codeLower = normalizeSearchText(p.productCode ?? '');
  const tokenSet = new Set<string>();
  for (const tok of fullLower.split(/[\s/,+_()-]+/)) {
    const clean = tok.trim();
    if (clean.length >= 2) tokenSet.add(clean);
  }
  const tokens = Array.from(tokenSet);
  const phoneticTokens = tokens.map(phoneticNormalizeLatin);
  const fields: SearchableFields = {
    fullLower,
    nameLower,
    brandLower,
    codeLower,
    tokens,
    phoneticTokens,
  };
  productSearchCache.set(p, { sig, fields });
  return fields;
}

export function scoreProductSearchMatch(product: Product, rawQuery: string): number {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;

  const fields = getProductSearchFields(product);

  // Fast exact substring checks first
  if (fields.codeLower && fields.codeLower === qNorm) return 280;
  if (fields.codeLower && fields.codeLower.includes(qNorm)) return 240;
  if (fields.nameLower.startsWith(qNorm)) return 250;
  if (fields.nameLower.includes(qNorm)) return 200;
  if (fields.brandLower === qNorm) return 190;
  if (fields.fullLower.includes(qNorm)) return 165;

  const queryTokens = qNorm.split(/[\s,+/-]+/).filter(Boolean);
  if (queryTokens.length === 0) return 0;

  let totalScore = 0;

  for (const qToken of queryTokens) {
    const variants = getSearchTokenVariants(qToken);
    let bestTokenScore = 0;

    for (const v of variants) {
      if (!v) continue;
      const isDirectLatin = v === qToken;
      const weightBoost = isDirectLatin ? 1 : 0.85;

      if (fields.nameLower.includes(v)) {
        bestTokenScore = Math.max(
          bestTokenScore,
          Math.round((fields.nameLower.startsWith(v) ? 105 : 85) * weightBoost)
        );
        continue;
      }
      if (fields.fullLower.includes(v)) {
        bestTokenScore = Math.max(bestTokenScore, Math.round(70 * weightBoost));
        continue;
      }

      if (v.length < 3) continue;
      const maxDist = v.length >= 6 ? 2 : 1;
      const vPhonetic = phoneticNormalizeLatin(v);

      for (let i = 0; i < fields.tokens.length; i++) {
        const target = fields.tokens[i];
        const dist = damerauLevenshtein(v, target, maxDist);
        if (dist <= maxDist) {
          const score = Math.round((dist === 1 ? 52 : 34) * weightBoost);
          if (score > bestTokenScore) bestTokenScore = score;
          continue;
        }
        if (vPhonetic.length >= 3) {
          const pDist = damerauLevenshtein(vPhonetic, fields.phoneticTokens[i], 1);
          if (pDist <= 1) {
            const pScore = Math.round((pDist === 0 ? 58 : 42) * weightBoost);
            if (pScore > bestTokenScore) bestTokenScore = pScore;
          }
        }
      }
    }

    if (bestTokenScore <= 0) {
      return 0;
    }
    totalScore += bestTokenScore;
  }

  // Slight preference for in-stock items on tied relevance
  if (product.stock > 0) totalScore += 4;
  return totalScore;
}

export function matchesProductSearch(product: Product, rawQuery: string): boolean {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return true;
  return scoreProductSearchMatch(product, qNorm) > 0;
}

export function searchCatalogProducts(
  products: Product[],
  rawQuery: string,
  maxResults = 8
): Product[] {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return [];
  return products
    .filter((p) => p.isActive !== false)
    .map((product) => ({ product, score: scoreProductSearchMatch(product, qNorm) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.product.name.localeCompare(b.product.name);
    })
    .slice(0, maxResults)
    .map((entry) => entry.product);
}
