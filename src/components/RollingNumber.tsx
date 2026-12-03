import React, { useEffect, useState } from 'react';

interface RollingNumberProps {
  value: number;
  active?: boolean;
  delayMs?: number;
  durationMs?: number;
  className?: string;
}

/**
 * Big-tech annual report live counter:
 * Re-triggers smoothly from 0 -> value every time its scene becomes active,
 * rather than finishing offscreen on initial page load.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  active = true,
  delayMs = 180,
  durationMs = 940,
  className = '',
}) => {
  const [display, setDisplay] = useState<number>(active ? value : 0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || value <= 0) {
      setDisplay(value);
      return;
    }

    if (!active) {
      setDisplay(0);
      return;
    }

    let rafId = 0;
    let timerId = 0;
    setDisplay(0);

    timerId = window.setTimeout(() => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        setDisplay(Math.round(eased * value));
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

  return <span className={`tabular-nums ${className}`}>{display}</span>;
};
