import { afterEach, describe, it, expect } from 'vitest';
import {
  formatWorkoutPrompt,
  sessionTypeFor,
  markSessionComplete,
  findReplaceableLog,
  applyPendingInputs,
  addSet,
  removeSet,
  restoreSet, prepareExercise, startLabel } from './workoutSession';

const bench = {
  name: 'Bench Press',
  skipped: false,
  planned: { sets: 3, reps: 8, weight: 80 },
  actual: { sets: [true, true, true], reps: [8, 7, 5], weight: [80, 80, 72.5] },
};

describe('formatWorkoutPrompt', () => {
  it('lists every completed set so tapering is visible, without averaging', () => {
    const out = formatWorkoutPrompt('Push', [bench], []);
    expect(out).toContain('Bench Press (planned 3×8 @ 80kg): 80kg×8, 80kg×7, 72.5kg×5');
    expect(out).not.toContain('~');
  });

  it('leaves out unticked sets and says how many were missed', () => {
    const ex = { ...bench, actual: { ...bench.actual, sets: [true, false, false] } };
    const out = formatWorkoutPrompt('Push', [ex], []);
    expect(out).toContain(': 80kg×8 (2 of 3 sets not completed)');
  });

  it('shows reps only for bodyweight sets', () => {
    const ex = {
      name: 'Dead Bug',
      planned: { sets: 2, reps: 10, weight: 0 },
      actual: { sets: [true, true], reps: [10, 9], weight: [0, 0] },
    };
    expect(formatWorkoutPrompt('Core', [ex], [])).toContain('Dead Bug (planned 2×10): 10 reps, 9 reps');
  });

  it('names skipped and untouched exercises instead of reporting numbers for them', () => {
    const skipped = { ...bench, name: 'Flyes', skipped: true };
    const untouched = { ...bench, name: 'Raises', actual: { ...bench.actual, sets: [false, false, false] } };
    const out = formatWorkoutPrompt('Push', [bench, skipped, untouched], []);
    expect(out).toContain('Not done: Flyes, Raises');
    expect(out).not.toContain('Flyes (planned');
  });

  it('includes new PRs', () => {
    const out = formatWorkoutPrompt('Push', [bench], [{ name: 'Bench Press', weight: 80 }]);
    expect(out).toContain('New PRs: Bench Press 80kg');
  });
});

describe('changing sets mid-workout', () => {
  const others = { ...bench, name: 'Flyes' };
  it('adds an unticked set with the last set\'s figures', () => {
    const [ex, untouched] = addSet([bench, others], 0);
    expect(ex.actual).toEqual({ sets: [true, true, true, false], reps: [8, 7, 5, 5], weight: [80, 80, 72.5, 72.5] });
    expect(untouched).toBe(others);
    expect(bench.actual.sets).toHaveLength(3);
  });
  it('removes the chosen set and can put it back', () => {
    const [ex] = removeSet([bench], 0, 1);
    expect(ex.actual).toEqual({ sets: [true, true], reps: [8, 5], weight: [80, 72.5] });
    expect(restoreSet([ex], 0, 1, { sets: true, reps: 7, weight: 80 })[0].actual).toEqual(bench.actual);
  });
});

describe('sessionTypeFor', () => {
  it('is lunch for string entries and lunch objects', () => {
    expect(sessionTypeFor('push')).toBe('lunch');
    expect(sessionTypeFor({ lunch: { type: 'push' } })).toBe('lunch');
  });
  it('is evening when only an evening session exists', () => {
    expect(sessionTypeFor({ evening: { type: 'bike' } })).toBe('evening');
  });
});

describe('markSessionComplete', () => {
  it('sets the flag without touching other sessions or dates', () => {
    const before = { '2026-01-01': { evening: true } };
    const after = markSessionComplete(before, '2026-01-01', 'lunch');
    expect(after).toEqual({ '2026-01-01': { evening: true, lunch: true } });
    expect(before).toEqual({ '2026-01-01': { evening: true } });
  });
});

describe('findReplaceableLog', () => {
  const logs = [
    { id: 'a', date: '2026-01-01', sessionType: 'lunch' },
    { id: 'legacy', date: '2026-01-02' },
  ];
  it('matches only the same date and session', () => {
    expect(findReplaceableLog(logs, '2026-01-01', 'lunch')?.id).toBe('a');
    expect(findReplaceableLog(logs, '2026-01-01', 'evening')).toBeUndefined();
  });
  it('never overwrites a log that has no session recorded', () => {
    expect(findReplaceableLog(logs, '2026-01-02', 'lunch')).toBeUndefined();
  });
});

describe('applyPendingInputs', () => {
  it('commits values still being typed when Finish is held', () => {
    const out = applyPendingInputs([bench], { '0-2-reps': '4', '0-1-weight': '77.5' });
    expect(out[0].actual.reps).toEqual([8, 7, 4]);
    expect(out[0].actual.weight).toEqual([80, 77.5, 72.5]);
    expect(bench.actual.reps).toEqual([8, 7, 5]);
  });
  it('treats a cleared field as zero, like leaving the field does', () => {
    expect(applyPendingInputs([bench], { '0-0-weight': '' })[0].actual.weight[0]).toBe(0);
  });
});

describe('prepareExercise', () => {
  const last = { sets: [true], reps: [8], weight: [28] };

  it('fills the boxes from the plan and keeps last time beside them', () => {
    const ex = prepareExercise({ name: 'Bench', sets: 3, reps: 10, weight: 35 }, last);
    expect(ex.actual).toEqual({ sets: [false, false, false], reps: [10, 10, 10], weight: [35, 35, 35] });
    expect(ex.prev).toEqual({ reps: 8, weight: 28 });
  });

  it("uses last time's weight when the plan has none", () => {
    expect(prepareExercise({ name: 'Bench', sets: 1, reps: 10, weight: '-' }, last).actual.weight).toEqual([28]);
    expect(prepareExercise({ name: 'Plank', sets: 1, reps: '30 sec' }, undefined)).toMatchObject({ prev: null, actual: { reps: [30], weight: [0] } });
  });
});

describe('startLabel', () => {
  const exercises = [{ actual: { sets: [true, false, false] } }, { skipped: true, actual: { sets: [false] } }];
  const save = (draft) => localStorage.setItem('pump-workout-draft', JSON.stringify(draft));
  afterEach(() => localStorage.clear());

  it('offers to resume the session that was left', () => {
    save({ date: '2027-01-04', sessionType: 'lunch', exercises });
    expect(startLabel('2027-01-04', 'lunch')).toBe('Resume workout · 1 of 3 sets');
    expect(startLabel('2027-01-04', 'evening')).toBe('Start workout');
    expect(startLabel('2027-01-05', 'lunch')).toBe('Start workout');
  });

  it('starts afresh without a draft, or with a damaged one', () => {
    expect(startLabel('2027-01-04', 'lunch')).toBe('Start workout');
    localStorage.setItem('pump-workout-draft', '{oops');
    expect(startLabel('2027-01-04', 'lunch')).toBe('Start workout');
  });
});

it("keeps Coach's group on an exercise for the log", () => {
  expect(prepareExercise({ name: 'Get-Up', sets: 1, reps: 3, group: 'core' }).group).toBe('core');
});
