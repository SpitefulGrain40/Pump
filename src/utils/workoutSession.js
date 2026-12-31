// Pure logic for finishing a workout. Used by WorkoutLogger so that every entry
// point (Home and Schedule) behaves the same way.

const formatSet = (weight, reps) => (Number(weight) > 0 ? `${weight}kg×${reps}` : `${reps} reps`);

const wasDone = (ex) => !ex.skipped && !!ex.actual?.sets?.some(Boolean);

// Completed sets in order, e.g. "80kg×8, 72.5kg×5". Empty if none were done.
export function formatSets(ex) {
  return (ex.actual?.sets ?? [])
    .map((isDone, i) => (isDone ? formatSet(ex.actual.weight[i], ex.actual.reps[i]) : null))
    .filter(Boolean)
    .join(', ');
}

// Set-by-set record of what was actually completed. Deliberately no averaging:
// Coach needs to see where weight or reps tapered off.
function formatExercise(ex) {
  const { sets } = ex.actual;

  const p = ex.planned;
  const target = p ? ` (planned ${p.sets}×${p.reps}${p.weight > 0 ? ` @ ${p.weight}kg` : ''})` : '';
  const missed = sets.length - sets.filter(Boolean).length;
  const missedNote = missed > 0 ? ` (${missed} of ${sets.length} sets not completed)` : '';

  return `${ex.name}${target}: ${formatSets(ex)}${missedNote}`;
}

export function formatWorkoutPrompt(workoutName, exercises, newPRs = []) {
  const lines = exercises.filter(wasDone).map(formatExercise);
  const notDone = exercises.filter((ex) => !wasDone(ex)).map((ex) => ex.name);

  const sections = [`Just finished my ${workoutName} workout. Each set is listed in order:`, lines.join('\n')];
  if (notDone.length > 0) sections.push(`Not done: ${notDone.join(', ')}`);
  if (newPRs.length > 0) {
    sections.push(`New PRs: ${newPRs.map((pr) => `${pr.name} ${pr.weight}kg`).join(', ')}`);
  }
  sections.push('How did I do? Any feedback on my performance?');

  return sections.join('\n\n');
}

// Weight/rep boxes only commit when they lose focus, and holding Finish may not
// move focus on a phone. Apply whatever is still being typed.
// pending: { "<exercise>-<set>-<reps|weight>": "raw text" }
export function applyPendingInputs(exercises, pending) {
  const out = exercises.map((ex) => ({
    ...ex,
    actual: { ...ex.actual, reps: [...ex.actual.reps], weight: [...ex.actual.weight] },
  }));
  for (const [key, raw] of Object.entries(pending)) {
    const [exIndex, setIndex, field] = key.split('-');
    const value = parseFloat(raw);
    if (out[exIndex]) out[exIndex].actual[field][setIndex] = Number.isNaN(value) ? 0 : value;
  }
  return out;
}

// Applies one change to the three lists that make up an exercise's sets.
const changeSets = (exercises, index, change) => exercises.map((ex, i) => (i !== index ? ex : {
  ...ex,
  actual: { ...ex.actual, sets: change(ex.actual.sets, 'sets'), reps: change(ex.actual.reps, 'reps'), weight: change(ex.actual.weight, 'weight') },
}));

// One more set, starting from the last set's reps and weight.
export const addSet = (exercises, index) =>
  changeSets(exercises, index, (list, field) => [...list, field === 'sets' ? false : list.at(-1)]);

export const removeSet = (exercises, index, setIndex) =>
  changeSets(exercises, index, (list) => list.filter((_, i) => i !== setIndex));

// Puts back a removed set: { sets, reps, weight }
export const restoreSet = (exercises, index, setIndex, set) =>
  changeSets(exercises, index, (list, field) => [...list.slice(0, setIndex), set[field], ...list.slice(setIndex)]);

// Which session of the day a schedule entry refers to.
export function sessionTypeFor(dayEntry) {
  if (dayEntry && typeof dayEntry === 'object' && !dayEntry.lunch && dayEntry.evening) return 'evening';
  return 'lunch';
}

export function markSessionComplete(completed, date, sessionType) {
  return { ...completed, [date]: { ...completed[date], [sessionType]: true } };
}

// A finished log is only replaced when it is the same session on the same day,
// so an evening workout can't overwrite the lunchtime one.
export function findReplaceableLog(logs, date, sessionType) {
  return logs.find((log) => log.date === date && log.sessionType === sessionType);
}

// The unfinished workout saved for this session, or null.
export function readDraft(date, sessionType) {
  try {
    const draft = JSON.parse(localStorage.getItem('pump-workout-draft'));
    // Drafts saved before sessions were recorded have no sessionType.
    const sameSession = !draft?.sessionType || draft.sessionType === sessionType;
    return draft?.date === date && sameSession && Array.isArray(draft.exercises) ? draft : null;
  } catch {
    return null;
  }
}

// "Start workout", or how far an unfinished one got. Skipped exercises don't count.
export function startLabel(date, sessionType) {
  const draft = readDraft(date, sessionType);
  if (!draft) return 'Start workout';
  const sets = draft.exercises.filter((ex) => !ex.skipped).flatMap((ex) => ex.actual?.sets ?? []);
  return `Resume workout · ${sets.filter(Boolean).length} of ${sets.length} sets`;
}

const toNumber = (value) => (typeof value === 'number' ? value : parseFloat(String(value ?? '').match(/\d+(?:\.\d+)?/)?.[0] ?? 0));

// A planned exercise ready to log. The boxes start from the plan; last time's
// weight only fills in when the plan has none. last: the previous log, if any.
export function prepareExercise(ex, last) {
  const plannedWeight = toNumber(ex.weight);
  const lastWeight = toNumber(last?.weight?.[0]);
  // Reps can be words, such as "30 sec": the box starts at the number
  const reps = toNumber(ex.reps);
  return {
    name: ex.name,
    notes: ex.notes || '',
    group: ex.group,
    skipped: false,
    planned: { sets: ex.sets, reps: ex.reps, weight: plannedWeight },
    prev: last ? { reps: typeof last.reps?.[0] === 'number' ? last.reps[0] : reps, weight: lastWeight } : null,
    actual: {
      sets: Array(ex.sets).fill(false),
      reps: Array(ex.sets).fill(reps),
      weight: Array(ex.sets).fill(plannedWeight > 0 ? plannedWeight : lastWeight),
    },
  };
}
