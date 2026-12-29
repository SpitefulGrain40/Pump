import { describe, it, expect, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useLocalStorageArray } from './useLocalStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => localStorage.clear());

describe('two components sharing an array', () => {
  it('keeps an add followed by an update in the same tick', async () => {
    let writer;
    let renders = 0;
    function Writer() { writer = useLocalStorageArray('k'); return null; }
    function Reader() {
      useLocalStorageArray('k');
      // Guard: without the fix the two instances swap values forever.
      if (++renders > 50) throw new Error('instances are fighting over the stored value');
      return null;
    }

    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<><Reader /><Writer /></>));
    await act(async () => {
      writer.add({ id: 'a', completedAt: null });
      writer.update('a', { completedAt: 'now' });
    });

    expect(JSON.parse(localStorage.getItem('k'))).toEqual([{ id: 'a', completedAt: 'now' }]);
    await act(async () => root.unmount());
  });
});
