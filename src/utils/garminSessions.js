// Pure helpers for showing Garmin sessions alongside Satis's workout logs.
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

// Each finished Satis log is shown under at most one strength session on its date.
// Closest pairs are matched one-to-one first, so two late finishes can't both
// land on the later session. A log left over joins a session only if it was
// finished while that session was still being recorded.
export function matchLogsToActivities(activities, logs) {
  const pairs = [];
  for (const log of logs) {
    if (!log.completedAt) continue;
    const at = new Date(log.completedAt).getTime();
    for (const a of activities) {
      if (!a.type.includes('strength') || a.start.slice(0, 10) !== log.date) continue;
      const near = at >= startMs(a) && at <= endMs(a) + MATCH_GRACE_MS;
      pairs.push({
        log,
        activity: a,
        score: Math.abs(at - endMs(a)) + (near ? 0 : 864e5),
        during: at >= startMs(a) && at <= endMs(a),
      });
    }
  }
  pairs.sort((x, y) => x.score - y.score);

  const matches = new Map();
  const placed = new Set();
  for (const { log, activity } of pairs) {
    if (placed.has(log) || matches.has(activity.id)) continue;
    matches.set(activity.id, [log]);
    placed.add(log);
  }
  for (const { log, activity, during } of pairs) {
    if (placed.has(log) || !during) continue;
    matches.get(activity.id).push(log);
    placed.add(log);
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

// When a log was finished, in the same local form as Garmin's start times. Ones
// added on a later day, or finished after midnight, go at the end of their own day.
function finishedAt(log) {
  const at = format(parseISO(log.completedAt), 'yyyy-MM-dd HH:mm:ss');
  return at.startsWith(log.date) ? at : `${log.date} 23:59:59`;
}

const hasSets = (log) => (log.exercises ?? []).some((ex) => !ex.skipped && ex.actual?.sets?.some(Boolean));

// Everything done since a date, newest first. A watch session carries the logs that
// match it. A finished log with no watch session stands on its own (activity: null).
export function listSessions(activities, logs, since) {
  const recent = activities.filter((a) => a.start.slice(0, 10) >= since);
  const done = logs.filter((log) => log.completedAt && log.date >= since && hasSets(log));
  const matches = matchLogsToActivities(recent, done);
  const matched = new Set([...matches.values()].flat());
  return [
    ...recent.map((a) => ({ id: a.id, date: a.start.slice(0, 10), at: a.start, activity: a, logs: matches.get(a.id) ?? [] })),
    ...done.filter((log) => !matched.has(log)).map((log) => ({ id: log.id, date: log.date, at: finishedAt(log), activity: null, logs: [log] })),
  ].sort((x, y) => y.at.localeCompare(x.at));
}
