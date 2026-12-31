import { describe, expect, it } from 'vitest';
import { getFirstSteps, isBackupDue } from './firstDays';

const now = new Date('2027-01-10T12:00:00Z');
const profile = { onboardedAt: '2027-01-10T09:00:00Z', goal: { intent: 'cut' }, calorieTarget: { min: 1800, max: 2000 } };
const meal = (timestamp) => ({ timestamp });
const start = { profile, meals: [], schedule: {}, workoutLogs: [], now };

describe('getFirstSteps', () => {
  it('ticks things off by itself', () => {
    expect(getFirstSteps(start).map((s) => s.done)).toEqual([true, false, false]);
    expect(getFirstSteps({ ...start, meals: [meal('2027-01-10T10:00:00Z')] }).map((s) => s.done)).toEqual([true, true, false]);
  });

  it('goes away once complete', () => {
    const planned = { ...profile, cycleTemplate: { 1: { lunch: { type: 'push' } } } };
    expect(getFirstSteps({ ...start, profile: planned, meals: [meal('2027-01-10T10:00:00Z')] })).toBeNull();
  });

  it('is only for new people', () => {
    expect(getFirstSteps({ ...start, profile: { ...profile, onboardedAt: undefined } })).toBeNull();
    expect(getFirstSteps({ ...start, profile: { ...profile, onboardedAt: '2027-01-02T09:00:00Z' } })).toBeNull();
  });
});

describe('isBackupDue', () => {
  const used = { ...start, profile: { ...profile, onboardedAt: '2027-01-02T09:00:00Z' }, meals: [meal('2027-01-03T10:00:00Z')] };

  it('waits for a week of use and something to back up', () => {
    expect(isBackupDue(start)).toBe(false);
    expect(isBackupDue({ ...start, meals: [meal('2027-01-10T10:00:00Z')] })).toBe(false);
    expect(isBackupDue({ ...used, meals: [] })).toBe(false);
    expect(isBackupDue(used)).toBe(true);
  });

  it('then comes round every week', () => {
    expect(isBackupDue({ ...used, lastBackup: '2027-01-08T09:00:00Z' })).toBe(false);
    expect(isBackupDue({ ...used, lastBackup: '2027-01-03T09:00:00Z' })).toBe(true);
  });

  it('still reminds people who set up before this existed', () => {
    expect(isBackupDue({ ...used, profile: { goal: {} }, meals: [], workoutLogs: [{ date: '2026-06-01', completedAt: '2026-06-01T10:00:00Z' }] })).toBe(true);
  });
});
