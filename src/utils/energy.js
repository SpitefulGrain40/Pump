// Pure maths for calories burned (Garmin) against calories eaten (Pump's log).
import { format, parseISO, subDays } from 'date-fns';

export const DEFAULT_DEFICIT = { cut: 500, recomp: 250, maintain: 0, bulk: -300 };
const MAINTAIN_TOLERANCE = 200;
// A day synced only part-way would understate burn and fake a surplus.
const FULL_DAY_HOURS = 23;

export function deficitTargetFor(profile) {
  if (Number.isFinite(profile?.deficitTarget)) return profile.deficitTarget;
  return DEFAULT_DEFICIT[profile?.goal?.intent] ?? 0;
}

export function isFinishedDay(day, todayStr) {
  return !!day?.hasData && day.date < todayStr && day.coveredHours >= FULL_DAY_HOURS;
}

const finishedNewestFirst = (days, todayStr) =>
  days.filter((d) => isFinishedDay(d, todayStr)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// Burn so far, plus the resting burn still to come. Future activity isn't guessed.
export function todayOutlook(day, days, todayStr) {
  if (!day?.hasData) return null;
  const typical = finishedNewestFirst(days, todayStr).map((d) => d.resting);
  const likely = typical.length
    ? Math.round(day.total + Math.max(0, median(typical) - day.resting))
    : null;
  return { burned: day.total, likely, asOf: day.asOf };
}

export function weekSummary({ days, todayStr, eatenFor, excluded = [] }) {
  const rows = finishedNewestFirst(days, todayStr).map((d) => {
    const eaten = eatenFor(d.date);
    const logged = eaten > 0;
    return {
      date: d.date,
      burned: d.total,
      eaten,
      logged,
      excluded: excluded.includes(d.date),
      deficit: logged ? Math.round(d.total - eaten) : null,
    };
  });
  const counted = rows.filter((r) => r.logged && !r.excluded);
  const average = counted.length
    ? Math.round(counted.reduce((sum, r) => sum + r.deficit, 0) / counted.length)
    : null;
  return { rows, average, counted: counted.length };
}

export function isOnTarget(deficit, target, intent) {
  if (intent === 'maintain' || !intent) return Math.abs(deficit - target) <= MAINTAIN_TOLERANCE;
  if (intent === 'bulk') return deficit <= target;
  return deficit >= target;
}

export function summariseForCoach(data, days, todayStr) {
  const since = format(subDays(parseISO(todayStr), days - 1), 'yyyy-MM-dd');
  return {
    days: (data?.days ?? [])
      .filter((d) => d.hasData && d.date >= since)
      .map((d) => ({ date: d.date, burned: d.total, resting: d.resting, active: d.active, completeDay: isFinishedDay(d, todayStr) })),
    sessions: (data?.activities ?? [])
      .filter((a) => a.start.slice(0, 10) >= since)
      .map((a) => ({ date: a.start.slice(0, 10), type: a.type, minutes: Math.round(a.durationSec / 60), calories: a.calories, avgHr: a.avgHr })),
  };
}
