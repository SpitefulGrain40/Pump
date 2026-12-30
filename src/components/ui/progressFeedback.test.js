import { describe, it, expect } from 'vitest';
import { feedback } from './progressFeedback';

const floor = (value, goal = 100) => feedback(value, goal, 'floor', 'clay');
const ceiling = (value, goal = 100) => feedback(value, goal, 'ceiling', 'honey');

describe('progress feedback', () => {
  it('turns green from 95% for both kinds of goal', () => {
    for (const read of [floor, ceiling]) {
      expect(read(94).state).toBe('filling');
      expect(read(95)).toMatchObject({ state: 'hit', paint: 'var(--satis-success)', glow: null });
    }
  });

  it('turns a ceiling red only past 105%, and never a floor', () => {
    expect(ceiling(105).state).toBe('hit');
    expect(ceiling(106)).toMatchObject({ state: 'over', paint: 'var(--satis-danger)' });
    expect(floor(106).state).toBe('hit');
  });

  it('deepens and glows a floor from 85%, and keeps a ceiling steady', () => {
    expect(floor(0).paint).toBe('color-mix(in srgb, var(--satis-clay) 70%, var(--satis-border))');
    expect(floor(84).glow).toBeNull();
    expect(floor(85).glow).toBeNull();
    expect(floor(90)).toMatchObject({ paint: 'var(--satis-clay)', glow: 'color-mix(in srgb, var(--satis-clay) 53%, transparent)' });
    expect(ceiling(90)).toMatchObject({ paint: 'var(--satis-honey)', glow: null });
  });

  it('treats a missing goal or negative value as empty', () => {
    expect(floor(50, 0)).toMatchObject({ fraction: 0, state: 'filling' });
    expect(ceiling(50, 0)).toMatchObject({ fraction: 0, state: 'filling' });
    expect(floor(-10).fraction).toBe(0);
  });
});
