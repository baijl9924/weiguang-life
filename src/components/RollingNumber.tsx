import React, { useEffect, useRef } from 'react';

interface RollingNumberProps {
  value: number;
  active?: boolean;
  delayMs?: number;
  durationMs?: number;
  className?: string;
}

/**
 * Zero-rerender live counter:
 * Updates textContent directly on a DOM ref inside requestAnimationFrame
 * so React never re-renders per frame (stays well inside the 8ms 120Hz budget).
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  active = true,
  delayMs = 140,
  durationMs = 760,
  className = '',
}) => {
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || value <= 0) {
      el.textContent = String(value);
      return;
    }

    if (!active) {
      el.textContent = '0';
      return;
    }

    let rafId = 0;
    let timerId = 0;
    let lastShown = -1;
    el.textContent = '0';

    timerId = window.setTimeout(() => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        const nextVal = Math.round(eased * value);
        if (nextVal !== lastShown) {
          lastShown = nextVal;
          el.textContent = String(nextVal);
        }
        if (t < 1) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
      cancelAnimationFrame(rafId);
    };
  }, [value, active, delayMs, durationMs]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {active ? value : 0}
    </span>
  );
};
