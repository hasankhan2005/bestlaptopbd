import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';
import { WebpCompressOptions, compressImageToWebP } from './imageOptimize';

export type StorageFolder = 'products' | 'banners' | 'branding';

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch?.[1] || 'image/webp';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadWebpImageToStorage(
  file: File,
  folder: StorageFolder,
  options: WebpCompressOptions = {}
): Promise<string> {
  const compressedDataUrl = await compressImageToWebP(file, options);
  const blob = dataUrlToBlob(compressedDataUrl);
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const storageRef = ref(storage, `${folder}/${safeName}`);

  await uploadBytes(storageRef, blob, {
    contentType: blob.type,
    cacheControl: 'public, max-age=31536000',
  });

  return getDownloadURL(storageRef);
}

export async function uploadBlobToServerStorage(
  blob: Blob,
  authToken?: string | null
): Promise<string | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': blob.type || 'image/webp',
      'X-Requested-With': 'BestLaptopBD',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch('/api/uploads/image', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: blob,
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      imageUrl?: string;
    };
    return json.ok && typeof json.imageUrl === 'string' && json.imageUrl.trim()
      ? json.imageUrl.trim()
      : null;
  } catch {
    return null;
  }
}

export async function uploadStoreImageWithFallback(
  file: File,
  folder: StorageFolder,
  options: WebpCompressOptions & {
    authToken?: string | null;
    preferFirebaseStorage?: boolean;
  } = {}
): Promise<string> {
  const { authToken, preferFirebaseStorage, ...compressOpts } = options;
  const compressedDataUrl = await compressImageToWebP(file, compressOpts);
  const blob = dataUrlToBlob(compressedDataUrl);

  if (preferFirebaseStorage) {
    try {
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const storageRef = ref(storage, `${folder}/${safeName}`);
      await uploadBytes(storageRef, blob, {
        contentType: blob.type,
        cacheControl: 'public, max-age=31536000',
      });
      return await getDownloadURL(storageRef);
    } catch {
      // Fall through to server-side disk image storage
    }
  }

  const serverUrl = await uploadBlobToServerStorage(blob, authToken);
  if (serverUrl) {
    return serverUrl;
  }

  return compressedDataUrl;
}

export async function uploadMultipleWebpImagesToStorage(
  files: File[],
  folder: StorageFolder,
  options: WebpCompressOptions & {
    authToken?: string | null;
    preferFirebaseStorage?: boolean;
  } = {},
  onProgress?: (completed: number, total: number) => void
): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const url = await uploadStoreImageWithFallback(files[i], folder, options);
    urls.push(url);
    onProgress?.(i + 1, files.length);
  }
  return urls;
}
