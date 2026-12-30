import { addDays, format } from 'date-fns';
import { describe, it, expect } from 'vitest';
import { inferIntent, migrateGoal, getGoalProgress, getPace } from './goal';

describe('inferIntent', () => {
  it('returns cut when target below current', () => {
    expect(inferIntent(100, 90)).toBe('cut');
  });
  it('returns bulk when target above current', () => {
    expect(inferIntent(80, 90)).toBe('bulk');
  });
  it('returns maintain when equal or missing', () => {
    expect(inferIntent(90, 90)).toBe('maintain');
    expect(inferIntent(90, null)).toBe('maintain');
    expect(inferIntent(null, 90)).toBe('maintain');
    expect(inferIntent(undefined, undefined)).toBe('maintain');
  });
  it('returns maintain for non-finite values (0/NaN)', () => {
    expect(inferIntent(0, 90)).toBe('maintain');
    expect(inferIntent(NaN, 90)).toBe('maintain');
  });
});

describe('migrateGoal', () => {
  it('leaves an existing goal untouched', () => {
    const goal = { intent: 'bulk', primaryMetric: 'weight', targets: {} };
    const p = { goal };
    expect(migrateGoal(p)).toBe(goal);
  });
  it('builds a weight goal from legacy targetWeight (cut)', () => {
    const p = { currentWeight: 100, targetWeight: 90, targetDate: '2026-09-01' };
    const g = migrateGoal(p);
    expect(g.intent).toBe('cut');
    expect(g.primaryMetric).toBe('weight');
    expect(g.targets.weight).toEqual({ value: 90, date: '2026-09-01' });
  });
  it('defaults to maintain/weight when no legacy target', () => {
    const g = migrateGoal({ currentWeight: 100 });
    expect(g.intent).toBe('maintain');
    expect(g.primaryMetric).toBe('weight');
    expect(g.targets.weight).toEqual({ value: null, date: null });
  });
});

describe('getGoalProgress', () => {
  it('computes percent toward a downward target', () => {
    const r = getGoalProgress({ start: 100, current: 95, target: 90 });
    expect(r.percent).toBe(50);
  });
  it('computes percent toward an upward target', () => {
    const r = getGoalProgress({ start: 80, current: 85, target: 90 });
    expect(r.percent).toBe(50);
  });
  it('clamps to 0..100', () => {
    expect(getGoalProgress({ start: 100, current: 105, target: 90 }).percent).toBe(0);
    expect(getGoalProgress({ start: 100, current: 85, target: 90 }).percent).toBe(100);
  });
  it('returns null percent when target missing', () => {
    expect(getGoalProgress({ start: 100, current: 95, target: null }).percent).toBeNull();
  });
  it('returns null percent when current missing', () => {
    expect(getGoalProgress({ start: 100, current: null, target: 90 }).percent).toBeNull();
  });
  it('falls back to current as baseline when start is absent', () => {
    // no start: base = current = 95, total = 95-90 = 5, done = 0 => 0%
    expect(getGoalProgress({ current: 95, target: 90 }).percent).toBe(0);
  });
  it('exposes remaining distance to target', () => {
    expect(getGoalProgress({ start: 80, current: 85, target: 90 }).remaining).toBe(-5);
  });
});

describe('getPace', () => {
  const now = new Date();
  const day = (n) => format(addDays(now, n), 'yyyy-MM-dd');
  // Losing 0.1 a day, now at 90
  const series = [-21, -14, -7, 0].map((d) => ({ date: day(d), value: 90 - d * 0.1 }));
  const pace = (value, date, over = {}) => getPace({ series, target: { value, date }, percent: 40, now, ...over });

  it('compares the forecast with the target date', () => {
    expect(pace(88, day(30))).toEqual({ good: true, label: 'On pace' });
    expect(pace(88, day(10))).toEqual({ good: false, label: 'Behind pace' });
  });
  it('is behind when the trend is heading away', () => {
    expect(pace(95, day(30)).good).toBe(false);
  });
  it('says nothing without a date, after it, or with few readings', () => {
    expect(pace(88, null)).toBeNull();
    expect(pace(88, day(-3))).toBeNull();
    expect(pace(88, day(30), { series: series.slice(-2) })).toBeNull();
  });
  it('reports a reached goal', () => {
    expect(pace(88, null, { percent: 100 }).label).toBe('Goal reached');
  });
});
