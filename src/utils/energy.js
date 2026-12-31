// Pure maths for calories burned (Garmin) against calories eaten (Satis's log).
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
  if (!day?.hasData || day.date >= todayStr || day.coveredHours < FULL_DAY_HOURS) return false;
  // Second guard: a fully synced day ends at the following midnight.
  return !day.asOf || day.asOf.slice(0, 10) > day.date;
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

// Shared by the week view and the Food tile so they never disagree.
const countsTowardDeficit = (date, eaten, minEaten, overrides) =>
  eaten > 0 && (overrides[date] ?? eaten >= minEaten);

// A day counts when it has a believable food log: at least `minEaten`, unless the
// user has switched it on or off by hand (`overrides`: { date: boolean }).
export function weekSummary({ days, todayStr, eatenFor, overrides = {}, minEaten = 0 }) {
  const rows = finishedNewestFirst(days, todayStr).map((d) => {
    const eaten = eatenFor(d.date);
    const logged = eaten > 0;
    const partial = logged && eaten < minEaten;
    return {
      date: d.date,
      burned: d.total,
      eaten,
      logged,
      partial,
      counts: countsTowardDeficit(d.date, eaten, minEaten, overrides),
      deficit: logged ? Math.round(d.total - eaten) : null,
    };
  });
  const counted = rows.filter((r) => r.counts);
  const average = counted.length
    ? Math.round(counted.reduce((sum, r) => sum + r.deficit, 0) / counted.length)
    : null;
  return { rows, average, counted: counted.length };
}

// One day's burn against what was eaten, or null if Garmin has nothing for it.
// `difference` is burned minus eaten: for a finished, properly logged day it is
// that day's deficit; for today it is only the gap so far.
export function dayBalance({ days, date, todayStr, eaten, minEaten = 0, overrides = {} }) {
  const day = days.find((d) => d.date === date);
  if (!day?.hasData) return null;
  let state = 'partial';
  if (date === todayStr) state = 'today';
  else if (isFinishedDay(day, todayStr)) state = 'finished';
  const partLogged = state === 'finished' && eaten > 0 && !countsTowardDeficit(date, eaten, minEaten, overrides);
  return {
    burned: day.total,
    difference: eaten > 0 && state !== 'partial' && !partLogged ? Math.round(day.total - eaten) : null,
    partLogged,
    state,
    likely: state === 'today' ? todayOutlook(day, days, todayStr).likely : null,
  };
}

export function isOnTarget(deficit, target, intent) {
  if (intent === 'maintain' || !intent) return Math.abs(deficit - target) <= MAINTAIN_TOLERANCE;
  if (intent === 'bulk') return deficit <= target;
  return deficit >= target;
}

export function summariseForCoach(data, days, todayStr) {
  const since = format(subDays(parseISO(todayStr), days - 1), 'yyyy-MM-dd');
  return {
    lastUpdated: data?.fetchedAt ? format(data.fetchedAt, 'yyyy-MM-dd HH:mm') : null,
    days: (data?.days ?? [])
      .filter((d) => d.hasData && d.date >= since)
      .map((d) => ({ date: d.date, burned: d.total, resting: d.resting, active: d.active, completeDay: isFinishedDay(d, todayStr) })),
    sessions: (data?.activities ?? [])
      .filter((a) => a.start.slice(0, 10) >= since)
      .map((a) => ({ date: a.start.slice(0, 10), type: a.type, minutes: Math.round(a.durationSec / 60), calories: a.calories, avgHr: a.avgHr })),
  };
}
