export type ParsedProductVideo =
  | {
      kind: 'youtube';
      videoId: string;
      embedUrl: string;
      watchUrl: string;
      thumbnailUrl: string;
    }
  | {
      kind: 'video';
      src: string;
    };

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    );
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else if (
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        candidate = parsed.pathname.split('/').filter(Boolean)[1] || '';
      }
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function parseProductVideoSource(rawUrl?: string): ParsedProductVideo | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  const ytId = extractYouTubeVideoId(trimmed);
  if (ytId) {
    return {
      kind: 'youtube',
      videoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  if (
    /^\/api\/uploads\/videos\/[a-zA-Z0-9_-]+\.(mp4|webm|mov)$/i.test(trimmed) ||
    /^https?:\/\/[^\s"'<>]+$/i.test(trimmed)
  ) {
    return { kind: 'video', src: trimmed };
  }

  return null;
}

export async function uploadProductVideoFile(
  file: File,
  idToken?: string | null
): Promise<{ ok: true; videoUrl: string; sizeBytes: number } | { ok: false; error: string }> {
  const maxBytes = 15 * 1024 * 1024;
  if (file.size <= 0) {
    return { ok: false, error: 'Selected video file is empty.' };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: 'Video must be 15 MB or smaller. Please pick a shorter clip.',
    };
  }
  const mime = (file.type || '').toLowerCase();
  if (
    mime &&
    !['video/mp4', 'video/webm', 'video/quicktime'].includes(mime)
  ) {
    return {
      ok: false,
      error: 'Only MP4, WebM, or MOV video files are supported.',
    };
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': mime || 'application/octet-stream',
      'X-Requested-With': 'BestLaptopBD',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const res = await fetch('/api/uploads/product-video', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: file,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      videoUrl?: string;
      sizeBytes?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.videoUrl) {
      return {
        ok: false,
        error: data.error || 'Video upload failed. Please try again.',
      };
    }
    return {
      ok: true,
      videoUrl: data.videoUrl,
      sizeBytes: Number(data.sizeBytes) || file.size,
    };
  } catch {
    return { ok: false, error: 'Network error while uploading product video.' };
  }
}
