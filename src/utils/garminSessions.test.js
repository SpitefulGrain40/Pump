import { describe, it, expect } from 'vitest';
import { matchLogsToActivities, weekByType, typeLabel } from './garminSessions';

const act = (id, start, type = 'strength_training', durationSec = 3600) =>
  ({ id, start, type, durationSec, calories: 300 });
const log = (id, date, completedAt) => ({ id, date, completedAt, exercises: [] });
const local = (s) => new Date(s).toISOString();

describe('matchLogsToActivities', () => {
  it('matches by date for a single strength session and ignores other types', () => {
    const out = matchLogsToActivities(
      [act(1, '2026-12-09 15:00:00'), act(2, '2026-12-09 08:00:00', 'running')],
      [log('a', '2026-12-09', local('2026-12-09T23:00:00'))]);
    expect(out.get(1).map((l) => l.id)).toEqual(['a']);
    expect(out.has(2)).toBe(false);
  });
  it('splits two sessions on one day by completion time', () => {
    const out = matchLogsToActivities(
      [act(1, '2026-12-09 12:00:00'), act(2, '2026-12-09 19:00:00')],
      [log('lunch', '2026-12-09', local('2026-12-09T13:05:00')), log('eve', '2026-12-09', local('2026-12-09T20:10:00'))]);
    expect(out.get(1).map((l) => l.id)).toEqual(['lunch']);
    expect(out.get(2).map((l) => l.id)).toEqual(['eve']);
  });
  it('gives each session its own log even when both were finished late', () => {
    const out = matchLogsToActivities(
      [act(1, '2026-12-09 12:00:00'), act(2, '2026-12-09 18:00:00')],
      [log('lunch', '2026-12-09', local('2026-12-09T19:30:00')), log('eve', '2026-12-09', local('2026-12-09T19:05:00'))]);
    expect(out.get(1).map((l) => l.id)).toEqual(['lunch']);
    expect(out.get(2).map((l) => l.id)).toEqual(['eve']);
  });
  it('keeps two logs made during one long session together', () => {
    const out = matchLogsToActivities([act(1, '2026-12-09 12:00:00', 'strength_training', 7200)],
      [log('a', '2026-12-09', local('2026-12-09T12:50:00')), log('b', '2026-12-09', local('2026-12-09T13:50:00'))]);
    expect(out.get(1)).toHaveLength(2);
  });
  it('skips unfinished logs and other days', () => {
    const out = matchLogsToActivities([act(1, '2026-12-09 12:00:00')],
      [log('x', '2026-12-09', null), log('y', '2026-12-08', local('2026-12-08T13:00:00'))]);
    expect(out.size).toBe(0);
  });
});

describe('weekByType', () => {
  it('totals the last 7 days including today', () => {
    const out = weekByType([act(1, '2026-12-10 09:00:00'), act(2, '2026-12-04 09:00:00'),
      act(3, '2026-12-03 09:00:00'), act(4, '2026-12-08 09:00:00', 'hiit', 1800)], '2026-12-10');
    expect(out).toEqual([
      { type: 'strength_training', label: 'Strength', count: 2, minutes: 120, calories: 600 },
      { type: 'hiit', label: 'HIIT', count: 1, minutes: 30, calories: 300 },
    ]);
  });
  it('labels unknown types readably', () => {
    expect(typeLabel('indoor_cycling')).toBe('Indoor cycling');
    expect(typeLabel(undefined)).toBe('Activity');
  });
});
