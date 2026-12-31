// What Home shows while someone is new: a short list to begin with, and the backup
// reminder only once there is something worth backing up.
import { differenceInDays, parseISO } from 'date-fns';
import { hasCycleTemplate } from './schedule';

const NEW_FOR_DAYS = 7;

// Steps still to do on the first-day list, or null when it isn't needed. Profiles
// from before the list existed have no onboardedAt, so they never see it.
export function getFirstSteps({ profile, meals, schedule, workoutLogs, now = new Date() }) {
  if (!profile.onboardedAt || differenceInDays(now, parseISO(profile.onboardedAt)) >= NEW_FOR_DAYS) return null;
  const steps = [
    { id: 'goal', label: 'Set your goal', done: !!(profile.goal?.intent && profile.calorieTarget?.min) },
    { id: 'meal', label: 'Log your first meal', done: meals.length > 0 },
    { id: 'workout', label: 'Plan your first workout', done: hasCycleTemplate(profile) || Object.keys(schedule).length > 0 || workoutLogs.length > 0 },
  ];
  return steps.every(({ done }) => done) ? null : steps;
}

// Weight doesn't count as data here: setup logs one by itself
export function isBackupDue({ profile, meals, workoutLogs, lastBackup, now = new Date() }) {
  const logged = [...meals.map((m) => m.timestamp), ...workoutLogs.map((w) => w.completedAt ?? w.date)].filter(Boolean).sort();
  if (logged.length === 0) return false;
  if (differenceInDays(now, parseISO(profile.onboardedAt ?? logged[0])) < 7) return false;
  return !lastBackup || differenceInDays(now, parseISO(lastBackup)) >= 7;
}
