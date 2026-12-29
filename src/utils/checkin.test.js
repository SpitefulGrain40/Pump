import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CHECKIN, isCheckinDue, isCheckinActive, startCheckin, touchCheckin, markReviewed,
  completeCheckin, snoozeCheckin, splitCommands, describeChanges, mergeDayFigures,
  supersede, isProposalOpen,
} from './checkin';
import { parseAICommands } from '../services/ai/context';

const NOW = new Date('2026-12-29T12:00:00').getTime();
const DAY = 864e5;
const HOUR = 36e5;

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
  it('stays open while the conversation carries on, and closes after a quiet day', () => {
    const started = startCheckin(DEFAULT_CHECKIN, NOW);
    const replied = touchCheckin(started, NOW + 23 * HOUR);
    expect(isCheckinActive(replied, NOW + 30 * HOUR)).toBe(true);
    expect(isCheckinActive(replied, NOW + 48 * HOUR)).toBe(false);
    expect(isCheckinActive(completeCheckin(replied, NOW), NOW)).toBe(false);
  });
  it('keeps holding after Apply, and is not due again straight after', () => {
    const reviewed = markReviewed(startCheckin(DEFAULT_CHECKIN, NOW), NOW);
    expect(isCheckinActive(reviewed, NOW + HOUR)).toBe(true);
    expect(isCheckinDue(reviewed, NOW + 2 * DAY, 9)).toBe(false);
  });
});

describe('holding changes for approval', () => {
  it('holds nothing outside a check-in', () => {
    const commands = [{ type: 'UPDATE_PROFILE', data: { goal: {} } }, { type: 'SET_CYCLE_START', data: {} }];
    expect(splitCommands(commands, false)).toMatchObject({ run: commands, held: [], dropped: [] });
  });
  it('records facts at once, holds targets and reports what it left out', () => {
    const out = splitCommands([
      { type: 'LOG_WEIGHT', data: { weight: 90 } },
      { type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 2400, max: 2600 }, waistCircumference: 90, goal: { intent: 'bulk' } } },
      { type: 'CHECKIN_COMPLETE', data: {} },
    ], true);
    expect(out.run).toEqual([
      { type: 'LOG_WEIGHT', data: { weight: 90 } },
      // factsOnly: recording a fact must not also fill in a missing target.
      { type: 'UPDATE_PROFILE', data: { waistCircumference: 90 }, factsOnly: true },
    ]);
    expect(out.held).toEqual([{ type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 2400, max: 2600 } } }]);
    expect(out.dropped).toEqual(['goal (change it in Settings)']);
    expect(out.finished).toBe(true);
  });
  it('only lets a check-in change a day\'s calories and protein, not its workouts', () => {
    const out = splitCommands([
      { type: 'SET_CYCLE_TEMPLATE', data: { 1: { calories: 2400, lunch: { type: 'rest' } }, 2: { lunch: { type: 'push' } } } },
      { type: 'SET_SCHEDULE', data: { '2027-01-04': { calories: 2500, protein: 180 } } },
      { type: 'SET_CYCLE_START', data: { date: '2027-01-04' } },
      { type: 'UPDATE_SCHEDULE', data: { date: '2027-01-04', workoutType: 'rest' } },
    ], true);
    expect(out.held).toEqual([
      { type: 'SET_CYCLE_TEMPLATE', data: { 1: { calories: 2400 } } },
      { type: 'SET_SCHEDULE', data: { '2027-01-04': { calories: 2500, protein: 180 } } },
    ]);
    expect(out.dropped).toContain('rearranging training days (ask outside the check-in)');
  });
  it('reports a change it cannot read instead of holding it', () => {
    const out = splitCommands([
      { type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 'lots' } } },
      { type: 'UPDATE_TEMPLATE', data: { template: 'push', action: 'explode' } },
      { type: 'SET_TEMPLATE', data: { template: 'push', exercises: 'Bench Press' } },
    ], true);
    expect(out.held).toEqual([]);
    expect(out.dropped).toEqual(['profile: calorieTarget', 'a workout change that could not be read']);
  });
});

describe('applying day figures', () => {
  const profile = {
    schedulePattern: { cycleStart: '2027-01-04', cycleLength: 2, labels: ['A'] },
    cycleTemplate: { 1: { lunch: { type: 'push' }, calories: 2200 }, 2: { lunch: { type: 'rest' } } },
  };
  it('adds figures to the cycle without removing workouts or other days', () => {
    const merged = mergeDayFigures({ type: 'SET_CYCLE_TEMPLATE', data: { 1: { calories: 2400 } } }, { profile, schedule: {} });
    expect(merged.data).toEqual({ 1: { lunch: { type: 'push' }, calories: 2400 }, 2: { lunch: { type: 'rest' } } });
  });
  it('keeps the workout on a dated day, whether it came from the cycle or a plain entry', () => {
    const data = { '2027-01-04': { calories: 2500 }, '2027-01-05': { calories: 2100 } };
    const merged = mergeDayFigures({ type: 'SET_SCHEDULE', data }, { profile, schedule: { '2027-01-05': 'legs' } });
    expect(merged.data).toEqual({
      '2027-01-04': { lunch: { type: 'push' }, calories: 2500 },
      '2027-01-05': { lunch: { type: 'legs' }, calories: 2100 },
    });
  });
});

describe('describing a proposal', () => {
  it('shows every value being approved', () => {
    const profile = { calorieTarget: { min: 2200, max: 2400 }, tdee: 2700 };
    expect(describeChanges([
      { type: 'UPDATE_PROFILE', data: { calorieTarget: { min: 2400, max: 2600 }, tdee: 2990, deficitTarget: 500 } },
      { type: 'UPDATE_TEMPLATE', data: { template: 'push', action: 'update', exerciseName: 'Bench Press', updates: { weight: 85, reps: 6 } } },
      { type: 'SET_TEMPLATE', data: { template: 'pull', exercises: [{ name: 'Row', sets: 3, reps: 10, weight: 60 }] } },
      { type: 'SET_SCHEDULE', data: { '2027-01-04': { calories: 2500 } } },
      { type: 'SET_CYCLE_TEMPLATE', data: { 1: { calories: 2400, protein: 180 } } },
    ], profile)).toEqual([
      'Calorie target: 2200–2400 → 2400–2600 kcal',
      'Daily burn (TDEE): 2700 → 2990 kcal',
      'Daily deficit target: automatic → 500 kcal',
      'push workout: update Bench Press (weight 85, reps 6)',
      'pull workout replaced with: Row 3×10 @ 60kg',
      '2027-01-04: 2500 kcal',
      'Cycle day 1: 2400 kcal, 180g protein',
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
    expect(isProposalOpen(pending.proposal, NOW + HOUR)).toBe(true);
    expect(isProposalOpen(pending.proposal, NOW + 25 * HOUR)).toBe(false);
    expect(isProposalOpen({ ...pending.proposal, status: 'applied' }, NOW)).toBe(false);
  });
});

describe('reading Coach replies', () => {
  it('parses the finish marker, with or without braces, and hides it', () => {
    for (const marker of ['[CHECKIN_COMPLETE: {}]', '[CHECKIN_COMPLETE]']) {
      const out = parseAICommands(`All on track. ${marker}`);
      expect(out.commands).toEqual([{ type: 'CHECKIN_COMPLETE', data: {} }]);
      expect(out.cleanContent).toBe('All on track.');
    }
  });
  it('keeps every profile block', () => {
    const out = parseAICommands('[UPDATE_PROFILE: {"calorieTarget": {"min": 1, "max": 2}}] and [UPDATE_PROFILE: {"proteinTarget": {"min": 3, "max": 4}}]');
    expect(out.commands).toEqual([{ type: 'UPDATE_PROFILE',
      data: { calorieTarget: { min: 1, max: 2 }, proteinTarget: { min: 3, max: 4 } } }]);
  });
});
