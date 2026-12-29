import { describe, it, expect } from 'vitest';
import { deficitTargetFor, isFinishedDay, todayOutlook, weekSummary, isOnTarget, summariseForCoach, dayBalance } from './energy';

const nextMidnight = (date) => new Date(Date.parse(date) + 864e5).toISOString().slice(0, 10) + 'T00:00:00.0';
const day = (date, total = 2900, extra = {}) =>
  ({ date, resting: 2400, active: total - 2400, total, coveredHours: 24, hasData: true, asOf: nextMidnight(date), ...extra });
const TODAY = '2026-12-10';

describe('deficitTargetFor', () => {
  it('uses the goal default unless the user set a number', () => {
    expect(deficitTargetFor({ goal: { intent: 'cut' } })).toBe(500);
    expect(deficitTargetFor({ goal: { intent: 'bulk' } })).toBe(-300);
    expect(deficitTargetFor({ goal: { intent: 'cut' }, deficitTarget: 0 })).toBe(0);
    expect(deficitTargetFor({ deficitTarget: null })).toBe(0);
  });
});

describe('isFinishedDay', () => {
  it('excludes today, partly synced days and days without data', () => {
    expect(isFinishedDay(day('2026-12-09'), TODAY)).toBe(true);
    expect(isFinishedDay(day(TODAY), TODAY)).toBe(false);
    expect(isFinishedDay(day('2026-12-09', 2000, { coveredHours: 17 }), TODAY)).toBe(false);
    expect(isFinishedDay(day('2026-12-09', 2900, { hasData: false }), TODAY)).toBe(false);
    // Claims a whole day, but the watch last synced that evening.
    expect(isFinishedDay(day('2026-12-09', 2900, { asOf: '2026-12-09T18:00:00.0' }), TODAY)).toBe(false);
  });
});

describe('todayOutlook', () => {
  it('adds only the resting burn still to come', () => {
    const days = [day('2026-12-08'), day('2026-12-09'), day(TODAY, 2257, { resting: 1759, asOf: '2026-12-10T17:14:00.0' })];
    expect(todayOutlook(days[2], days, TODAY)).toEqual({ burned: 2257, likely: 2898, asOf: '2026-12-10T17:14:00.0' });
  });
  it('gives no estimate without a finished day, and nothing without today', () => {
    const only = day(TODAY, 1000, { resting: 900 });
    expect(todayOutlook(only, [only], TODAY).likely).toBeNull();
    expect(todayOutlook(undefined, [], TODAY)).toBeNull();
  });
});

describe('weekSummary', () => {
  const days = [day('2026-12-07', 2800), day('2026-12-08', 3000), day('2026-12-09', 2943), day(TODAY, 1000)];
  const eaten = { '2026-12-07': 2600, '2026-12-08': 0, '2026-12-09': 2300 };

  it('averages only finished days that have food logged, newest first', () => {
    const out = weekSummary({ days, todayStr: TODAY, eatenFor: (d) => eaten[d] ?? 0 });
    expect(out.rows.map((r) => r.date)).toEqual(['2026-12-09', '2026-12-08', '2026-12-07']);
    expect(out.rows[1]).toMatchObject({ logged: false, deficit: null });
    expect(out.average).toBe(422); // (643 + 200) / 2
    expect(out.counted).toBe(2);
  });
  it('leaves days the user turned off out of the average', () => {
    const out = weekSummary({ days, todayStr: TODAY, eatenFor: (d) => eaten[d] ?? 0, overrides: { '2026-12-07': false } });
    expect(out.average).toBe(643);
    expect(out.rows.find((r) => r.date === '2026-12-07').counts).toBe(false);
  });
  it('does not count a part-logged day unless the user turns it on', () => {
    const part = { ...eaten, '2026-12-07': 350 };
    const args = { days, todayStr: TODAY, eatenFor: (d) => part[d] ?? 0, minEaten: 1150 };
    const out = weekSummary(args);
    expect(out.average).toBe(643);
    expect(out.rows.find((r) => r.date === '2026-12-07')).toMatchObject({ partial: true, counts: false });
    expect(weekSummary({ ...args, overrides: { '2026-12-07': true } }).counted).toBe(2);
  });
  it('has no average when nothing counts', () => {
    expect(weekSummary({ days, todayStr: TODAY, eatenFor: () => 0 }).average).toBeNull();
  });
});

describe('isOnTarget', () => {
  it('judges each goal in the right direction', () => {
    expect(isOnTarget(643, 500, 'cut')).toBe(true);
    expect(isOnTarget(421, 500, 'cut')).toBe(false);
    expect(isOnTarget(-350, -300, 'bulk')).toBe(true);
    expect(isOnTarget(-100, -300, 'bulk')).toBe(false);
    expect(isOnTarget(150, 0, 'maintain')).toBe(true);
    expect(isOnTarget(300, 0, 'maintain')).toBe(false);
  });
});

describe('summariseForCoach', () => {
  it('limits to the requested days and marks partial ones', () => {
    const out = summariseForCoach({ days: [day('2026-12-01'), day('2026-12-09'), day(TODAY, 1000)],
      activities: [{ id: 1, type: 'hiit', start: '2026-12-09 10:00:00', durationSec: 1800, calories: 300, avgHr: 130 }] }, 7, TODAY);
    expect(out.days.map((d) => d.date)).toEqual(['2026-12-09', TODAY]);
    expect(out.days[1].completeDay).toBe(false);
    expect(out.lastUpdated).toBeNull();
    expect(out.sessions).toEqual([{ date: '2026-12-09', type: 'hiit', minutes: 30, calories: 300, avgHr: 130 }]);
  });
});

describe('dayBalance', () => {
  const days = [day('2026-12-08'), day('2026-12-09', 2943),
    day(TODAY, 2257, { resting: 1759, coveredHours: 17, asOf: '2026-12-10T17:14:00.0' })];
  const balance = (date, eaten, list = days, extra = {}) =>
    dayBalance({ days: list, date, todayStr: TODAY, eaten, minEaten: 1150, ...extra });

  it('compares a finished day with its total burn', () => {
    expect(balance('2026-12-09', 2300)).toEqual({ burned: 2943, difference: 643, state: 'finished', likely: null, partLogged: false });
  });
  it('shows today so far, with the likely total', () => {
    expect(balance(TODAY, 1600)).toEqual({ burned: 2257, difference: 657, state: 'today', likely: 2898, partLogged: false });
    // Breakfast only is normal part-way through a day, not a logging gap.
    expect(balance(TODAY, 400).partLogged).toBe(false);
  });
  it('gives no verdict without food or on a part-synced day', () => {
    expect(balance('2026-12-09', 0).difference).toBeNull();
    const part = [day('2026-12-09', 1800, { coveredHours: 14 })];
    expect(balance('2026-12-09', 2000, part)).toMatchObject({ state: 'partial', difference: null });
  });
  it('flags a part-logged day as the week view does, honouring the same choice', () => {
    expect(balance('2026-12-09', 400)).toMatchObject({ partLogged: true, difference: null });
    expect(balance('2026-12-09', 400, days, { overrides: { '2026-12-09': true } }))
      .toMatchObject({ partLogged: false, difference: 2543 });
    expect(balance('2026-12-09', 2300, days, { overrides: { '2026-12-09': false } })).toMatchObject({ partLogged: true });
  });
  it('returns nothing for a day Garmin has no data for', () => {
    expect(balance('2026-11-01', 2000)).toBeNull();
  });
});
