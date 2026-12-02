import { useEffect, useRef, useState } from 'react';

/**
 * Smoothly animates a numeric readout using requestAnimationFrame and quintic ease-out.
 */
export function useAnimatedNumber(target: number, durationMs = 420, decimals = 0): number {
  const [display, setDisplay] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    const startVal = currentRef.current;
    const delta = target - startVal;
    if (Math.abs(delta) < 1e-6) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const factor = Math.pow(10, decimals);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      const nextRaw = startVal + delta * eased;
      const rounded = Math.round(nextRaw * factor) / factor;
      currentRef.current = t >= 1 ? target : nextRaw;
      setDisplay(t >= 1 ? target : rounded);

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, decimals]);

  return display;
}
