import { useEffect, useState, useSyncExternalStore } from 'react';

// Full-screen layers (a workout, Coach) currently hiding the page underneath
let covers = 0;
const listeners = new Set();
const changeCovers = (by) => {
  covers += by;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Called by a full-screen layer, so anything reached beneath it waits to celebrate.
export function useCoversPage() {
  useEffect(() => {
    changeCovers(1);
    return () => changeCovers(-1);
  }, []);
}

// True once a floor goal is reached, never on first load. If the page is covered
// at the time, it turns true when the page can be seen again.
export function usePop(hit, metric) {
  const covered = useSyncExternalStore(subscribe, () => covers > 0, () => false);
  const [last, setLast] = useState({ hit, pop: 'none' });
  // State is adjusted during render (not in an effect) when `hit` flips
  if (last.hit !== hit) setLast({ hit, pop: hit && metric !== 'ceiling' ? 'waiting' : 'none' });
  else if (last.pop === 'waiting' && !covered) setLast({ hit, pop: 'playing' });
  return last.pop === 'playing';
}
