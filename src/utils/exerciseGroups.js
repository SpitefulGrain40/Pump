// Sorts exercises into the Records groups by the words in their name.

// First match wins, so the order matters: "Hanging leg raise" is core before it is
// legs, "Leg press" is legs before it is push, and "Chest-supported row" is pull.
const RULES = [
  ['core', /\b(plank|crunch|sit ?up|dead ?bug|bird ?dog|hollow|abs?|core|pallof|(russian|torso|cable) twist|wood ?chop(per)?|(leg|knee) raise|toes to bar|roll ?out|v ?up|mountain climber|side bend|(kb|kettlebell) swing)s?\b/],
  ['legs', /\b(squat|lunge|leg|calf|calves|quad|ham(string)?|glute|hip thrust|hip (ab|ad)duct(ion|or)|abductor|adductor|rdl|romanian|stiff legged|step ?up|good morning|pull through|nordic|sled)s?\b/],
  ['cardio', /\b(bike|cycling|treadmill|running|jog(ging)?|sprint|walk(ing)?|rower|rowing machine|elliptical|stair ?master|ski ?erg|skipping)s?\b/],
  ['pull', /\b(row|pull ?down|pull ?up|chin ?up|pull ?over|curl|face ?pull|pull apart|rack pull|rear delt|reverse (fly|flye|pec deck)|shrug|deadlift|back extension|hyperextension|lat|bicep)s?\b/],
  ['push', /\b(press|push ?up|push ?down|bench|fly|flye|flies|dip|tricep|skull ?crusher|(lateral|side|front) raise|extension|shoulder|chest|pec|kickback)(e?s)?\b/],
];
const SESSION_GROUPS = new Set(['push', 'pull', 'legs', 'core']);

export function groupFromName(name) {
  const words = String(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return RULES.find(([, pattern]) => pattern.test(words))?.[0] ?? null;
}

// "push" or "push_b" is a group; "bike", "strength" and so on don't say which.
export function groupFromSession(type) {
  const base = String(type ?? '').toLowerCase().split('_')[0];
  return SESSION_GROUPS.has(base) ? base : null;
}

export const GROUPS = [['push', 'Push'], ['pull', 'Pull'], ['legs', 'Legs'], ['core', 'Core'], ['cardio', 'Cardio'], ['other', 'Other']];

// The group Coach gave an exercise. Anything it made up is ignored.
export const groupFromCoach = (group) => (GROUPS.some(([id]) => id === group && id !== 'other') ? group : null);

const SHORT = { dumbbell: 'db', barbell: 'bb', kettlebell: 'kb' };

// "Dumbbell Bench-Press" and "DB bench press" come out the same
const nameKey = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .map((word) => word.replace(/sses$/, 'ss').replace(/([^s]{2})s$/, '$1'))
  .map((word) => SHORT[word] ?? word)
  .join('');

// Every exercise name in use, newest log first, then the saved workouts.
export function knownExercises(workoutLogs, templates) {
  const newestFirst = [...workoutLogs].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const lists = [...newestFirst, ...Object.values(templates ?? {})].map((source) => source?.exercises ?? []);
  return [...new Set(lists.flat().map((ex) => ex?.name).filter(Boolean))];
}

// Exercises from Coach, using the name already in use where only the spelling
// differs, so their history and records stay together.
export function withKnownNames(exercises, known) {
  const byKey = new Map();
  known.forEach((name) => {
    if (!byKey.has(nameKey(name))) byKey.set(nameKey(name), name);
  });
  return exercises.map((ex) => (ex?.name && !known.includes(ex.name) ? { ...ex, name: byKey.get(nameKey(ex.name)) ?? ex.name } : ex));
}
