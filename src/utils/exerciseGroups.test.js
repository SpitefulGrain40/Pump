import { describe, expect, it } from 'vitest';
import { EXERCISE_LIBRARY } from './dataSchemas';
import { groupFromName, groupFromSession, knownExercises, withKnownNames } from './exerciseGroups';

const cases = {
  push: ['DB Bench Press', 'Incline DB Press', 'Seated Shoulder Press', 'Push-Ups', 'Weighted Dips', 'Cable Flyes', 'Overhead Tricep Extension', 'Skullcrushers', 'DB Lateral Raise', 'Pec Deck', 'Triceps Pushdown', 'Arnold Presses'],
  pull: ['Chest-Supported Row', 'Seated Cable Rows', 'Pull-Ups', 'Chin Up', 'Wide-Grip Lat Pulldown', 'EZ Bar Curl', 'Biceps Curls', 'Rear Delt Fly', 'Reverse Flyes', 'Trap Bar Deadlift', 'DB Shrugs'],
  legs: ['Goblet Squat', 'Bulgarian Split Squats', 'Walking Lunges', 'Leg Extension', 'Seated Leg Curl', 'DB RDL', 'Hip Thrust', 'Standing Calf Raise', 'Step-Ups', 'Glute Kickback', 'Hamstring Curl'],
  core: ['Weighted Plank', 'Hanging Leg Raise', 'Pallof Press', 'Russian Twists', 'Ab Rollout', 'Cable Woodchop', 'KB Swings', 'Sit-Ups'],
  cardio: ['Assault Bike', 'Treadmill Walk'],
};

describe('groupFromName', () => {
  Object.entries(cases).forEach(([group, names]) => {
    it.each(names)(`puts %s in ${group}`, (name) => expect(groupFromName(name)).toBe(group));
  });

  it("doesn't guess from a name that says nothing", () => {
    ['Turkish Get-Up', 'Thruster', 'Crowbar Thing', ''].forEach((name) => expect(groupFromName(name)).toBeNull());
  });

  it('agrees with the built-in list', () => {
    // Band Pull-Aparts are listed as a push warm-up, though by name they pull
    const differ = EXERCISE_LIBRARY.filter((ex) => groupFromName(ex.name) !== ex.category).map((ex) => ex.name);
    expect(differ).toEqual(['Band Pull-Aparts']);
  });
});

describe('groupFromSession', () => {
  it('reads custom types, and ignores ones that do not say', () => {
    expect(groupFromSession('pull_b')).toBe('pull');
    expect(['bike', 'strength', undefined].map(groupFromSession)).toEqual([null, null, null]);
  });
});

describe('names Coach uses', () => {
  it('lists every name once, newest log first, then the saved workouts', () => {
    const logs = [{ date: '2026-12-01', exercises: [{ name: 'Squat' }, { name: 'DB Row' }] }, { date: '2026-12-08', exercises: [{ name: 'DB Bench Press' }, { name: 'Squat' }] }];
    expect(knownExercises(logs, { push: { exercises: [{ name: 'Dips' }, { name: 'DB Row' }] }, rest: {} })).toEqual(['DB Bench Press', 'Squat', 'DB Row', 'Dips']);
    expect(knownExercises([], null)).toEqual([]);
  });

  it('keeps to a name in use when only the spelling differs', () => {
    const known = ['DB Bench Press', 'Pull-Ups', 'KB Swing'];
    const names = (...list) => withKnownNames(list.map((name) => ({ name, sets: 3 })), known).map((ex) => ex.name);
    expect(names('Dumbbell bench press', 'Pull Up', 'pullups', 'Kettlebell Swings', 'DB Bench Press')).toEqual(['DB Bench Press', 'Pull-Ups', 'Pull-Ups', 'KB Swing', 'DB Bench Press']);
  });

  it('leaves a different exercise alone', () => {
    expect(withKnownNames([{ name: 'Incline DB Bench Press', group: 'push' }], ['DB Bench Press'])).toEqual([{ name: 'Incline DB Bench Press', group: 'push' }]);
  });
});
