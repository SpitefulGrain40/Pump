import { resolveDaySchedule } from './schedule';

// Name, icon and calendar colour for each kind of session.
const ACTIVITIES = {
  push: { label: 'Push', emoji: '🏋️', tint: 'forest' },
  pull: { label: 'Pull', emoji: '💪', tint: 'forest' },
  legs: { label: 'Legs', emoji: '🦵', tint: 'warm' },
  power: { label: 'Power', emoji: '⚡', tint: 'forest' },
  strength: { label: 'Strength', emoji: '💪', tint: 'forest' },
  bike: { label: 'Bike', emoji: '🚴', tint: 'cool' },
  bikesprints: { label: 'Bike sprints', emoji: '🚴', tint: 'cool' },
  hiit: { label: 'HIIT', emoji: '🔥', tint: 'warm' },
  skate: { label: 'Skate', emoji: '🛹', tint: 'cool' },
  ride: { label: 'Big ride', emoji: '🚵', tint: 'cool' },
  rest: { label: 'Rest', emoji: '☕', tint: 'rest' },
  active: { label: 'Active recovery', emoji: '🚶', tint: 'rest' },
  yoga: { label: 'Yoga', emoji: '🧘', tint: 'rest' },
  core: { label: 'Core', emoji: '🔥', tint: 'warm' },
  family: { label: 'Family', emoji: '🧺', tint: 'plain' },
};

// Custom types such as push_b take after their base type. Unknown ones keep their own name.
export function getActivity(type) {
  const known = ACTIVITIES[type] ?? ACTIVITIES[type?.split('_')[0]];
  if (known) return known;
  return { label: type ? type.charAt(0).toUpperCase() + type.slice(1).replaceAll('_', ' ') : '', emoji: '', tint: 'plain' };
}

// The type of workout planned for a finished log, or undefined if its session isn't known.
export function plannedType(log, profile, schedule) {
  return log.sessionType && readDay(resolveDaySchedule(profile, schedule, log.date))[log.sessionType]?.type;
}

// A saved day is either a plain type ("push"), { type }, or { lunch, evening, calories, notes }.
export function readDay(day) {
  if (!day) return {};
  if (typeof day === 'string') return { lunch: { type: day } };
  const { type, ...rest } = day;
  return type && !rest.lunch && !rest.evening ? { ...rest, lunch: { type } } : rest;
}
