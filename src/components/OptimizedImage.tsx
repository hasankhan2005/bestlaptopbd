import React, { useEffect, useRef, useState } from 'react';

interface OptimizedImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'loading'> {
  priority?: boolean;
  skeletonClassName?: string;
  wrapperClassName?: string;
}

/**
 * Lazy-loaded image wrapper with built-in shimmer loading skeleton
 * and async decoding. Set `priority={true}` only for above-the-fold LCP hero images.
 */
function resolvePublicAssetUrl(src?: string): string | undefined {
  if (!src) return src;
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/' || (!src.startsWith('/assets/') && !src.startsWith('/src/assets/'))) {
    return src;
  }
  return `${base.replace(/\/+$/, '')}${src}`;
}

export function OptimizedImage({
  src,
  alt,
  className = '',
  priority = false,
  skeletonClassName = '',
  wrapperClassName = 'relative w-full h-full overflow-hidden',
  onLoad,
  onError,
  ...rest
}: OptimizedImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const resolvedSrc = resolvePublicAssetUrl(src);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [resolvedSrc]);

  return (
    <span className={`block ${wrapperClassName}`}>
      {!loaded && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 ${skeletonClassName}`}
        />
      )}
      <img
        ref={imgRef}
        src={resolvedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setLoaded(true);
          onError?.(e);
        }}
        className={`${className} transition-opacity duration-200 motion-reduce:transition-none ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        {...rest}
      />
    </span>
  );
}

export function CatalogGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden p-4 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="h-3 w-14 bg-slate-200 rounded" />
            <div className="h-3 w-16 bg-slate-200 rounded" />
          </div>
          <div className="aspect-[4/3] w-full bg-slate-200 rounded-lg" />
          <div className="space-y-2">
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-4 w-full bg-slate-200 rounded" />
            <div className="h-4 w-3/4 bg-slate-200 rounded" />
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="h-5 w-20 bg-slate-200 rounded" />
            <div className="h-4 w-20 bg-slate-200 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-3 w-72 max-w-full bg-slate-200 rounded" />
        </div>
        <div className="h-9 w-32 bg-slate-200 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-7 w-32 bg-slate-200 rounded" />
            <div className="h-3 w-40 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="h-4 w-36 bg-slate-200 rounded" />
        <div className="h-48 w-full bg-slate-100 rounded-lg" />
      </div>
    </div>
  );
}
