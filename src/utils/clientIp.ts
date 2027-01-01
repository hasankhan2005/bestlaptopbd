const IP_ADDRESS_REGEX = /^[0-9a-fA-F.:]{3,64}$/;

export function sanitizeIpAddress(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let cleaned = raw.trim();
  if (!cleaned) return undefined;
  if (cleaned.includes(',')) {
    cleaned = cleaned.split(',')[0].trim();
  }
  if (cleaned.toLowerCase().startsWith('::ffff:')) {
    cleaned = cleaned.slice(7).trim();
  }
  if (!IP_ADDRESS_REGEX.test(cleaned)) return undefined;
  return cleaned;
}

function isLoopbackIp(ip?: string): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === '0:0:0:0:0:0:0:1';
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublicIpFromProvider(url: string, timeoutMs = 2500): Promise<string | undefined> {
  const data = (await fetchJsonWithTimeout(url, timeoutMs)) as Record<string, unknown> | null;
  if (!data || typeof data !== 'object') return undefined;
  return sanitizeIpAddress(data.ip ?? data.ipAddress ?? data.query);
}

export async function resolveCustomerPublicIp(): Promise<string | undefined> {
  // 1. Try our own server endpoint first (works on full-stack Node host)
  const localIp = await fetchPublicIpFromProvider('/api/client-ip', 1500);
  if (localIp && !isLoopbackIp(localIp)) {
    return localIp;
  }

  // 2. Fallback across multiple fast CORS-friendly IP providers (works on static Vercel & behind proxies)
  const providers = [
    'https://api.ipify.org?format=json',
    'https://api64.ipify.org?format=json',
    'https://get.geojs.io/v1/ip.json',
    'https://ipwho.is/',
  ];

  const resolved = await new Promise<string | undefined>((resolve) => {
    let remaining = providers.length;
    let settled = false;
    for (const url of providers) {
      void fetchPublicIpFromProvider(url, 2800).then((ip) => {
        if (settled) return;
        if (ip && !isLoopbackIp(ip)) {
          settled = true;
          resolve(ip);
          return;
        }
        remaining -= 1;
        if (remaining <= 0) {
          settled = true;
          resolve(undefined);
        }
      });
    }
  });

  if (resolved) return resolved;
  return localIp;
}
