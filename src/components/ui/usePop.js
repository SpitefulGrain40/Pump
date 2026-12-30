import { useState } from 'react';

// True once a floor goal is reached while on screen, never on first load.
export function usePop(hit, metric) {
  const [last, setLast] = useState({ hit, pop: false });
  // State is adjusted during render (not in an effect) when `hit` flips
  if (last.hit !== hit) setLast({ hit, pop: hit && metric !== 'ceiling' });
  return last.pop;
}
