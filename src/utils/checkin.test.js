import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CHECKIN, isCheckinDue, isCheckinActive, startCheckin, completeCheckin,
  snoozeCheckin, splitCommands, describeChanges, supersede, isProposalOpen,
} from './checkin';
import { parseAICommands } from '../services/ai/context';

const NOW = new Date('2026-12-29T12:00:00').getTime();
const DAY = 864e5;

describe('when a check-in is due', () => {
  it('needs some food history, then is due if never done', () => {
    expect(isCheckinDue(DEFAULT_CHECKIN, NOW, 4)).toBe(false);
    expect(isCheckinDue(DEFAULT_CHECKIN, NOW, 5)).toBe(true);
  });
  it('comes back after 14 days, and waits out a snooze', () => {
    const done = completeCheckin(DEFAULT_CHECKIN, NOW);
    expect(isCheckinDue(done, NOW + 13 * DAY, 9)).toBe(false);
    expect(isCheckinDue(done, NOW + 14 * DAY, 9)).toBe(true);
    const later = snoozeCheckin(DEFAULT_CHECKIN, NOW);
    expect(isCheckinDue(later, NOW + 2 * DAY, 9)).toBe(false);
    expect(isCheckinDue(later, NOW + 3 * DAY, 9)).toBe(true);
  });
  it('is active for a day after starting, until completed', () => {
    const started = startCheckin(DEFAULT_CHECKIN, NOW);
    expect(isCheckinActive(started, NOW + 23 * 36e5)).toBe(true);
    expect(isCheckinDue(started, NOW, 9)).toBe(false);
    expect(isCheckinActive(started, NOW + 25 * 36e5)).toBe(false);
    expect(isCheckinActive(completeCheckin(started, NOW), NOW)).toBe(false);
  });
});

describe('holding changes for approval', () => {
  const commands = [
    { type: 'LOG_WEIGHT', data: { weight: 90 } },
    { type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 2400, max: 2600 }, goal: { intent: 'bulk' }, name: 'X' } },
    { type: 'SET_TEMPLATE', data: { template: 'push', exercises: [] } },
    { type: 'CHECKIN_COMPLETE', data: {} },
  ];
  it('holds nothing outside a check-in', () => {
    const out = splitCommands(commands.slice(0, 3), false);
    expect(out.run).toHaveLength(3);
    expect(out.held).toEqual([]);
  });
  it('runs logs, holds changes and keeps only approved profile fields', () => {
    const out = splitCommands(commands, true);
    expect(out.run.map((c) => c.type)).toEqual(['LOG_WEIGHT']);
    expect(out.held.map((c) => c.type)).toEqual(['UPDATE_PROFILE', 'SET_TEMPLATE']);
    expect(out.held[0].data).toEqual({ calorieTarget: { min: 2400, max: 2600 } });
    expect(out.finished).toBe(true);
  });
  it('drops a profile change with nothing allowed or a malformed target', () => {
    const out = splitCommands([{ type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 'lots' }, age: 3 } }], true);
    expect(out.held).toEqual([]);
  });
});

describe('describing a proposal', () => {
  it('shows old and new values', () => {
    const profile = { calorieTarget: { min: 2200, max: 2400 }, tdee: 2700 };
    expect(describeChanges([
      { type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 2400, max: 2600 }, tdee: 2990, deficitTarget: 500 } },
      { type: 'UPDATE_TEMPLATE', data: { template: 'push', action: 'update', exerciseName: 'Bench Press' } },
      { type: 'SET_SCHEDULE', data: { '2027-01-01': {}, '2027-01-02': {} } },
    ], profile)).toEqual([
      'Calorie target: 2200–2400 → 2400–2600 kcal',
      'Daily burn (TDEE): 2700 → 2990 kcal',
      'Daily deficit target: automatic → 500 kcal',
      'push workout: update Bench Press',
      'Schedule: 2 days changed',
    ]);
  });
});

describe('proposals in the chat', () => {
  const pending = { role: 'assistant', content: 'a', proposal: { status: 'pending', createdAt: NOW } };
  it('replaces older pending proposals', () => {
    const [old, user] = supersede([pending, { role: 'user', content: 'b' }]);
    expect(old.proposal.status).toBe('replaced');
    expect(user).toEqual({ role: 'user', content: 'b' });
  });
  it('can be applied only while pending and fresh', () => {
    expect(isProposalOpen(pending.proposal, NOW + 36e5)).toBe(true);
    expect(isProposalOpen(pending.proposal, NOW + 25 * 36e5)).toBe(false);
    expect(isProposalOpen({ ...pending.proposal, status: 'applied' }, NOW)).toBe(false);
  });
});

describe('the finish marker', () => {
  it('is parsed and hidden from the reply', () => {
    const out = parseAICommands('All on track. [CHECKIN_COMPLETE: {}]');
    expect(out.commands).toEqual([{ type: 'CHECKIN_COMPLETE', data: {} }]);
    expect(out.cleanContent).toBe('All on track.');
  });
});
