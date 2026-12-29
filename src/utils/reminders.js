// Pure helpers for food reminder times.
import { subDays } from 'date-fns';

export const DEFAULT_TIMES = ['08:30', '13:00', '19:30'];
export const MAX_TIMES = 4;
const MIN_ENTRIES = 5;
// Backdated meals are stored at about midnight: they say nothing about meal times.
const EARLIEST_HOUR = 4;

const slotFor = (hour) => (hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner');

const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// The usual time each meal was logged over the last 28 days.
export function suggestTimes(meals, now = new Date()) {
  const since = subDays(now, 28);
  const slots = { breakfast: [], lunch: [], dinner: [] };
  for (const meal of meals) {
    const at = new Date(meal.timestamp);
    if (at < since || at.getHours() < EARLIEST_HOUR) continue;
    slots[slotFor(at.getHours())].push(at.getHours() * 60 + at.getMinutes());
  }
  return Object.values(slots)
    .filter((minutes) => minutes.length >= MIN_ENTRIES)
    .map((minutes) => {
      const sorted = minutes.sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      return hhmm(Math.min(Math.round(median / 5) * 5, 23 * 60 + 55));
    });
}
