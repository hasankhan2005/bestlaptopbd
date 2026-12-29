import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useCountUp(target: number, durationMs = 800): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? safeTarget : 0
  );
  const currentRef = useRef<number>(prefersReducedMotion() ? safeTarget : 0);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      hasMountedRef.current = true;
      return;
    }

    const from = hasMountedRef.current ? currentRef.current : 0;
    const activeDuration = hasMountedRef.current ? Math.min(480, durationMs) : durationMs;
    hasMountedRef.current = true;

    if (from === safeTarget) {
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    let startTime: number | null = null;

    const tick = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp;
      }
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / Math.max(1, activeDuration));
      // Ease-out cubic for crisp deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = Math.round(from + (safeTarget - from) * eased);
      currentRef.current = nextValue;
      setDisplayValue(nextValue);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [safeTarget, durationMs]);

  return displayValue;
}
