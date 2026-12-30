import { readDay } from './activities';

// A session normally uses the exercises saved for its type (all Push days share
// one list). An edit for one day only is kept on that day's session instead.
export function sessionTemplate(session, getTemplate) {
  const template = getTemplate(session.type);
  return session.exercises ? { ...template, exercises: session.exercises } : template;
}

// The day with a one-off exercise list for a session, or without one (null).
export function withDayExercises(day, sessionKey, exercises) {
  const { exercises: _, ...session } = readDay(day)[sessionKey];
  return { ...readDay(day), [sessionKey]: exercises ? { ...session, exercises } : session };
}

const numberOr = (value, otherwise) => {
  const text = String(value ?? '').trim();
  return text !== '' && Number.isFinite(Number(text)) ? Number(text) : otherwise;
};

// Typed text to saved exercises. Rows without a name are left out, and anything
// not shown in the editor, such as Coach's notes, is kept.
export function tidyExercises(rows) {
  return rows
    .filter((row) => row.name.trim())
    .map(({ id: _, ...row }) => ({
      ...row,
      name: row.name.trim(),
      sets: Math.min(20, Math.max(1, Math.round(numberOr(row.sets, 3)))),
      // Reps can be words, such as "30 sec"
      reps: numberOr(row.reps, String(row.reps ?? '').trim() || 10),
      weight: Math.max(0, numberOr(row.weight, 0)),
    }));
}
