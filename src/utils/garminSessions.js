// Pure helpers for showing Garmin sessions alongside Pump's workout logs.
import { format, parseISO, subDays } from 'date-fns';

const LABELS = {
  strength_training: 'Strength', hiit: 'HIIT', running: 'Run', cycling: 'Ride',
  indoor_cycling: 'Indoor cycling', walking: 'Walk', stop_watch: 'Timed activity',
};
const MATCH_GRACE_MS = 3 * 60 * 60 * 1000;

export function typeLabel(type) {
  if (!type) return 'Activity';
  if (LABELS[type]) return LABELS[type];
  const words = type.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Garmin start times are local, "YYYY-MM-DD HH:mm:ss".
const startMs = (a) => new Date(a.start.replace(' ', 'T')).getTime();
const endMs = (a) => startMs(a) + a.durationSec * 1000;

// Each finished Pump log is attached to at most one strength session on its date.
export function matchLogsToActivities(activities, logs) {
  const matches = new Map();
  for (const log of logs) {
    if (!log.completedAt) continue;
    const sameDay = activities.filter((a) => a.type.includes('strength') && a.start.slice(0, 10) === log.date);
    if (sameDay.length === 0) continue;
    const at = new Date(log.completedAt).getTime();
    const distance = (a) => (at >= startMs(a) && at <= endMs(a) + MATCH_GRACE_MS
      ? Math.abs(at - endMs(a))
      : Math.abs(at - endMs(a)) + 864e5);
    const best = sameDay.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    matches.set(best.id, [...(matches.get(best.id) ?? []), log]);
  }
  return matches;
}

export function weekByType(activities, todayStr) {
  const since = format(subDays(parseISO(todayStr), 6), 'yyyy-MM-dd');
  const totals = new Map();
  for (const a of activities) {
    const date = a.start.slice(0, 10);
    if (date < since || date > todayStr) continue;
    const t = totals.get(a.type) ?? { type: a.type, label: typeLabel(a.type), count: 0, minutes: 0, calories: 0 };
    t.count += 1;
    t.minutes += a.durationSec / 60;
    t.calories += a.calories;
    totals.set(a.type, t);
  }
  return [...totals.values()]
    .map((t) => ({ ...t, minutes: Math.round(t.minutes) }))
    .sort((a, b) => b.minutes - a.minutes);
}
