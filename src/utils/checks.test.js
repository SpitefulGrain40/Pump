import { describe, expect, it } from 'vitest';
import { checkCalories, checkHeight, checkRangeEnd, checkTargetWeight, checkWater, checkWeight } from './checks';

describe('typing checks', () => {
  it('suggests the likely figure', () => {
    expect(checkHeight('18')).toBe('Height should be between 100 and 250 cm. Did you mean 180?');
    expect(checkHeight('1.8')).toMatch('Did you mean 180?');
    expect(checkWeight('815')).toBe('Weight should be between 30 and 300 kg. Did you mean 81.5?');
    expect(checkCalories('200')).toMatch('Did you mean 2,000?');
    expect(checkWater('2500')).toMatch('Did you mean 2.5?');
    expect(checkHeight('-3')).not.toMatch('Did you mean');
  });

  it('lets real people through', () => {
    [[checkHeight, [122, 147, 213, 231]], [checkWeight, [36, 45, 180, 260]], [checkCalories, [1100, 6500]]].forEach(([check, values]) => {
      values.forEach((value) => expect(check(value)).toBeNull());
    });
  });

  it('leaves empty boxes alone', () => {
    ['', null, undefined].forEach((value) => expect(checkWeight(value)).toBeNull());
  });

  it('stops a lowest above the highest', () => {
    const range = { min: '2000', max: '1500' };
    expect(checkRangeEnd('max', range, checkCalories)).toBe("The highest can't be below the lowest, 2,000.");
    expect(checkRangeEnd('min', range, checkCalories)).toBe("The lowest can't be above the highest, 1,500.");
    expect(checkRangeEnd('max', { min: 2000, max: 2000 }, checkCalories)).toBeNull();
    expect(checkRangeEnd('max', { min: null, max: 1500 }, checkCalories)).toBeNull();
  });

  it('expects a target weight that suits the goal', () => {
    expect(checkTargetWeight('90', { intent: 'cut', currentWeight: 81.5 })).toMatch('below 81.5 kg');
    expect(checkTargetWeight('75', { intent: 'bulk', currentWeight: 81.5 })).toMatch('above 81.5 kg');
    expect(checkTargetWeight('78', { intent: 'cut', currentWeight: 81.5 })).toBeNull();
    expect(checkTargetWeight('', { intent: 'cut', currentWeight: 81.5 })).toBeNull();
  });
});
