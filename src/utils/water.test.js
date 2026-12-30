import { describe, it, expect } from 'vitest';
import { litres, waterGoal } from './water';

describe('water', () => {
  it('adds up drinks in litres', () => {
    expect(litres([])).toBe(0);
    expect(litres([250, 500, 500])).toBe(1.25);
  });
  it('uses the target from Settings, or 3 litres', () => {
    expect(waterGoal({ waterTarget: 2.5 })).toBe(2.5);
    expect(waterGoal({ waterTarget: null })).toBe(3);
    expect(waterGoal(undefined)).toBe(3);
  });
});
