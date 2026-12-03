import { useCallback, useEffect, useRef, useState } from 'react';

export type MontagePhase = 'idle' | 'exiting' | 'entering';
export type MontageDirection = 1 | -1;

/**
 * Direction-aware two-phase cinema sub-scene montage hook:
 * - Cleanly animates outgoing item all the way to opacity 0 (230ms, zero jump-cut pop!)
 * - Swaps item at invisible nadir, then springs incoming item into focus (460ms)
 * - Tracks forward (+1) vs backward (-1) direction so horizontal glides, Polaroid deals,
 *   and calendar tears physically respond to user taps and auto-play!
 */
export function useDreamyMontage(
  count: number,
  durationMs: number,
  active: boolean,
  paused: boolean,
  controlledIndex?: number | null
) {
  const isControlled = controlledIndex !== null && controlledIndex !== undefined;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<MontagePhase>('idle');
  const [direction, setDirection] = useState<MontageDirection>(1);
  const [cycleKey, setCycleKey] = useState(0);
  const exitTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const indexRef = useRef(0);

  const safeCount = Math.max(1, count);
  const safeIndex = index % safeCount;
  indexRef.current = safeIndex;

  const clearTransitionTimers = useCallback(() => {
    if (exitTimerRef.current) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (enterTimerRef.current) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
  }, []);

  const transitionTo = useCallback(
    (targetIdx: number) => {
      if (safeCount <= 1) return;
      const normalized = ((targetIdx % safeCount) + safeCount) % safeCount;
      if (normalized === indexRef.current) return;

      const dir: MontageDirection =
        targetIdx > indexRef.current || (indexRef.current === safeCount - 1 && normalized === 0)
          ? 1
          : -1;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      clearTransitionTimers();
      setDirection(dir);

      if (reduced) {
        setIndex(normalized);
        setCycleKey((k) => k + 1);
        setPhase('idle');
        return;
      }

      setPhase('exiting');
      exitTimerRef.current = window.setTimeout(() => {
        setIndex(normalized);
        setCycleKey((k) => k + 1);
        setPhase('entering');
        enterTimerRef.current = window.setTimeout(() => {
          setPhase('idle');
        }, 460);
      }, 230);
    },
    [safeCount, clearTransitionTimers]
  );

  // Reset cleanly to item #1 whenever scene is re-entered or item count changes
  useEffect(() => {
    clearTransitionTimers();
    setPhase('idle');
    setDirection(1);
    setIndex(0);
    setCycleKey((k) => k + 1);
  }, [active, safeCount, clearTransitionTimers]);

  // Controlled mode: follow global director auto-play sub-step index with the exact same choreography
  useEffect(() => {
    if (!active || !isControlled || safeCount <= 1) return;
    const target = ((controlledIndex % safeCount) + safeCount) % safeCount;
    if (target !== indexRef.current) {
      transitionTo(target);
    }
  }, [active, isControlled, controlledIndex, safeCount, transitionTo]);

  // Autonomous mode: gentle self-paced montage when global auto-play is paused/off
  useEffect(() => {
    if (!active || paused || isControlled || safeCount <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const id = window.setTimeout(() => {
      transitionTo(indexRef.current + 1);
    }, durationMs);

    return () => window.clearTimeout(id);
  }, [active, paused, isControlled, safeCount, durationMs, safeIndex, cycleKey, transitionTo]);

  useEffect(() => clearTransitionTimers, [clearTransitionTimers]);

  return {
    index: safeIndex,
    phase,
    direction,
    cycleKey,
    jumpTo: transitionTo,
  };
}
