import { describe, it, expect } from 'vitest';
import { getActivity, readDay } from './activities';

describe('getActivity', () => {
  it('lets custom types take after their base type', () => {
    expect(getActivity('push_b')).toBe(getActivity('push'));
  });
  it('names unknown types and copes with none', () => {
    expect(getActivity('rock_climbing').label).toBe('Rock climbing');
    expect(getActivity(null).label).toBe('');
  });
});

describe('readDay', () => {
  it('turns plain types into a session', () => {
    expect(readDay('push')).toEqual({ lunch: { type: 'push' } });
    expect(readDay({ type: 'legs', calories: 2200 })).toEqual({ lunch: { type: 'legs' }, calories: 2200 });
  });
  it('leaves full days alone', () => {
    const day = { lunch: { type: 'push', notes: 'Easy' }, evening: { type: 'yoga' }, protein: 180 };
    expect(readDay(day)).toEqual(day);
    expect(readDay(null)).toEqual({});
  });
});
