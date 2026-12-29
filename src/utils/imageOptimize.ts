export interface WebpCompressOptions {
  maxDim?: number;
  quality?: number;
  preserveAlpha?: boolean;
}

/**
 * Compresses an uploaded image File to WebP (with safe PNG/JPEG fallback
 * only if the browser's canvas implementation cannot encode image/webp).
 */
export function compressImageToWebP(
  file: File,
  options: WebpCompressOptions = {}
): Promise<string> {
  const { maxDim = 960, quality = 0.82, preserveAlpha = true } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Attempt WebP encoding first (supports both opaque and alpha channels)
        const webpDataUrl = canvas.toDataURL('image/webp', quality);
        if (webpDataUrl.startsWith('data:image/webp')) {
          resolve(webpDataUrl);
          return;
        }

        // Safe fallback if browser lacks canvas WebP encoder
        const hasAlpha =
          preserveAlpha &&
          (file.type === 'image/png' ||
            file.type === 'image/webp' ||
            file.type === 'image/svg+xml');
        resolve(
          hasAlpha
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality)
        );
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export function isWebpDataUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('data:image/webp') || /\.webp(\?.*)?$/i.test(url);
}

export function estimateDataUrlKB(url?: string): number | null {
  if (!url || !url.startsWith('data:')) return null;
  const commaIdx = url.indexOf(',');
  if (commaIdx === -1) return null;
  const base64Length = url.length - commaIdx - 1;
  return Math.max(1, Math.round((base64Length * 0.75) / 1024));
}
