import { describe, it, expect, beforeEach } from 'vitest';
import { upgradeProfile, upgradeSavedProfile } from './useUserProfile';

const legacy = {
  name: 'A',
  currentWeight: 90,
  targetWeight: 80,
  schedulePattern: { weekAStart: '2026-12-14' },
  weekTemplates: { A: { mon: { lunch: { type: 'push' } } }, B: { tue: { lunch: { type: 'pull' } } } },
};
const plan = { 1: { lunch: { type: 'push' } }, 9: { lunch: { type: 'pull' } } };

describe('upgradeProfile', () => {
  it('keeps the old weekly plan, schedule start and target', () => {
    const next = upgradeProfile(legacy);
    expect(next.cycleTemplate).toEqual(plan);
    expect(next.weekTemplates).toBeUndefined();
    expect(next.schedulePattern).toMatchObject({ type: 'alternating', cycleLength: 14, cycleStart: '2026-12-14' });
    expect(next.goal).toMatchObject({ intent: 'cut', targets: { weight: { value: 80 } } });
  });

  it('leaves an up-to-date profile alone', () => {
    const next = upgradeProfile(legacy);
    expect(upgradeProfile(next)).toBe(next);
  });
});

describe('upgradeSavedProfile', () => {
  beforeEach(() => localStorage.clear());

  it('saves the upgraded profile', () => {
    localStorage.setItem('pump-user-profile', JSON.stringify(legacy));
    upgradeSavedProfile();
    expect(JSON.parse(localStorage.getItem('pump-user-profile')).cycleTemplate).toEqual(plan);
  });

  it('writes nothing for a new person', () => {
    upgradeSavedProfile();
    expect(localStorage.length).toBe(0);
  });
});
