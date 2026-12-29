import { describe, it, expect } from 'vitest';
import { deficitTargetFor, isFinishedDay, todayOutlook, weekSummary, isOnTarget, summariseForCoach } from './energy';

const day = (date, total = 2900, extra = {}) =>
  ({ date, resting: 2400, active: total - 2400, total, coveredHours: 24, hasData: true, asOf: null, ...extra });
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
  it('leaves excluded days out of the average', () => {
    const out = weekSummary({ days, todayStr: TODAY, eatenFor: (d) => eaten[d] ?? 0, excluded: ['2026-12-07'] });
    expect(out.average).toBe(643);
    expect(out.rows.find((r) => r.date === '2026-12-07').excluded).toBe(true);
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
    expect(out.sessions).toEqual([{ date: '2026-12-09', type: 'hiit', minutes: 30, calories: 300, avgHr: 130 }]);
  });
});
