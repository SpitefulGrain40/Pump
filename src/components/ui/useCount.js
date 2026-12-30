import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const DURATION = 600;

const prefersStill = () => window.matchMedia?.(QUERY).matches ?? false;

function subscribe(onChange) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
}

// Counts from the last number to the new one. Jumps straight there under Reduce Motion.
export function useCount(value) {
  const still = useSyncExternalStore(subscribe, prefersStill, () => false);
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  if (still && shown !== value) setShown(value);

  useEffect(() => {
    if (still) {
      at.current = value;
      return;
    }
    const from = at.current;
    if (from === value) return;
    let frame = 0;
    let start = 0;
    const step = (now) => {
      start = start || now;
      const progress = Math.min(1, (now - start) / DURATION);
      const eased = 1 - Math.pow(1 - progress, 3);
      at.current = progress === 1 ? value : from + (value - from) * eased;
      setShown(at.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);

  return still ? value : shown;
}
