const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Safely extracts an 11-character YouTube video ID from common YouTube URL formats
 * (watch?v=, youtu.be/, shorts/, embed/, live/, mobile m.youtube.com, or raw ID).
 * Returns null for any invalid or non-YouTube URL.
 */
export function extractYouTubeVideoId(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_ID_REGEX.test(seg) ? seg : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v') ?? '';
    if (YOUTUBE_ID_REGEX.test(vParam)) {
      return vParam;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')) {
      return YOUTUBE_ID_REGEX.test(parts[1]) ? parts[1] : null;
    }
  }

  return null;
}

/**
 * Returns a sanitized HTTPS YouTube watch URL for direct playback on YouTube.
 */
export function getYouTubeWatchUrl(raw?: string | null): string | null {
  const id = extractYouTubeVideoId(raw);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

/**
 * Returns a reliable high-quality thumbnail URL hosted by YouTube (i.ytimg.com).
 */
export function getYouTubeThumbnailUrl(
  raw?: string | null,
  quality: 'hqdefault' | 'mqdefault' | 'sddefault' | 'maxresdefault' = 'hqdefault'
): string | null {
  const id = extractYouTubeVideoId(raw);
  return id ? `https://i.ytimg.com/vi/${id}/${quality}.jpg` : null;
}
