import { describe, it, expect } from 'vitest';
import { sessionTemplate, tidyExercises, withDayExercises } from './dayExercises';

const saved = { push: { name: 'Push', focus: 'Chest', exercises: [{ name: 'Press', sets: 3, reps: 10, weight: 20 }] } };
const getTemplate = (type) => saved[type] ?? null;
const oneOff = [{ name: 'Dips', sets: 2, reps: 8, weight: 0 }];

describe('one-day exercise changes', () => {
  it('uses the shared list unless the day has its own', () => {
    expect(sessionTemplate({ type: 'push' }, getTemplate)).toBe(saved.push);
    expect(sessionTemplate({ type: 'push', exercises: oneOff }, getTemplate)).toEqual({ ...saved.push, exercises: oneOff });
    expect(sessionTemplate({ type: 'yoga', exercises: oneOff }, getTemplate)).toEqual({ exercises: oneOff });
    expect(sessionTemplate({ type: 'yoga' }, getTemplate)).toBeNull();
  });

  it('keeps the rest of the day, whichever way it was saved', () => {
    expect(withDayExercises('push', 'lunch', oneOff)).toEqual({ lunch: { type: 'push', exercises: oneOff } });
    const day = { lunch: { type: 'push', notes: 'Easy' }, evening: { type: 'yoga' }, calories: 2300 };
    const changed = withDayExercises(day, 'lunch', oneOff);
    expect(changed).toEqual({ ...day, lunch: { ...day.lunch, exercises: oneOff } });
    expect(withDayExercises(changed, 'lunch', null)).toEqual(day);
    expect(day.lunch.exercises).toBeUndefined();
  });
});

describe('tidyExercises', () => {
  it('turns typed text into exercises, keeping notes', () => {
    expect(tidyExercises([
      { id: 1, name: ' Press ', sets: '4', reps: '8', weight: '22.5', notes: 'Slow' },
      { id: 2, name: '  ', sets: '3', reps: '10', weight: '' },
      { id: 3, name: 'Plank', sets: '', reps: '30 sec', weight: '' },
      { id: 4, name: 'Row', sets: '0', reps: '', weight: '-5' },
    ])).toEqual([
      { name: 'Press', sets: 4, reps: 8, weight: 22.5, notes: 'Slow' },
      { name: 'Plank', sets: 3, reps: '30 sec', weight: 0 },
      { name: 'Row', sets: 1, reps: 10, weight: 0 },
    ]);
  });
});
