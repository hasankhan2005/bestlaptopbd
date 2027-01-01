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

export async function resolveCustomerPublicIp(): Promise<string | undefined> {
  // 1. Try our own server endpoint first (works on full-stack Node host)
  const localData = (await fetchJsonWithTimeout('/api/client-ip', 1800)) as {
    ip?: unknown;
  } | null;
  const localIp = sanitizeIpAddress(localData?.ip);
  if (localIp && localIp !== '127.0.0.1' && localIp !== '::1') {
    return localIp;
  }

  // 2. Fallback for static hosting (e.g., Vercel) where /api/client-ip is unavailable
  const remoteData = (await fetchJsonWithTimeout(
    'https://api64.ipify.org?format=json',
    2500
  )) as { ip?: unknown } | null;
  const remoteIp = sanitizeIpAddress(remoteData?.ip);
  if (remoteIp) return remoteIp;

  return localIp;
}
