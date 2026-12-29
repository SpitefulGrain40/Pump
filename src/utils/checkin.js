// The fortnightly goal check-in: when it's due, and holding Coach's changes
// until the user approves them.

const DAY_MS = 864e5;
const INTERVAL_DAYS = 14;
const SNOOZE_DAYS = 3;
const ACTIVE_MS = DAY_MS;
const MIN_LOGGED_DAYS = 5;

export const CHECKIN_KEY = 'pump-checkin';
export const CHECKIN_REQUEST = 'Run my goal check-in.';
export const DEFAULT_CHECKIN = { lastCompletedAt: null, snoozedUntil: null, startedAt: null };

export const isCheckinActive = (state, now = Date.now()) =>
  !!state?.startedAt && now - state.startedAt < ACTIVE_MS;

export function isCheckinDue(state, now, loggedDays) {
  if (loggedDays < MIN_LOGGED_DAYS || isCheckinActive(state, now)) return false;
  if (state?.snoozedUntil && now < state.snoozedUntil) return false;
  return !state?.lastCompletedAt || now - state.lastCompletedAt >= INTERVAL_DAYS * DAY_MS;
}

export const startCheckin = (state, now = Date.now()) => ({ ...state, startedAt: now, snoozedUntil: null });
export const completeCheckin = (state, now = Date.now()) => ({ ...state, startedAt: null, lastCompletedAt: now });
export const snoozeCheckin = (state, now = Date.now()) => ({ ...state, snoozedUntil: now + SNOOZE_DAYS * DAY_MS });

// Commands that change targets or plans. Logs and memories only record facts.
const HELD_TYPES = new Set([
  'UPDATE_PROFILE', 'UPDATE_SCHEDULE', 'SET_SCHEDULE', 'SET_CYCLE_START',
  'SET_CYCLE_TEMPLATE', 'UPDATE_TEMPLATE', 'SET_TEMPLATE',
]);

const isRange = (v) => Number.isFinite(v?.min) && Number.isFinite(v?.max) && v.min <= v.max;
const PROFILE_FIELDS = {
  calorieTarget: isRange,
  proteinTarget: isRange,
  tdee: Number.isFinite,
  deficitTarget: Number.isFinite,
};

const allowedProfileData = (data) => Object.fromEntries(
  Object.entries(data ?? {}).filter(([field, value]) => PROFILE_FIELDS[field]?.(value)),
);

export function splitCommands(commands, active) {
  const finished = commands.some((c) => c.type === 'CHECKIN_COMPLETE');
  const rest = commands.filter((c) => c.type !== 'CHECKIN_COMPLETE');
  if (!active) return { run: rest, held: [], finished: false };

  const held = rest
    .filter((c) => HELD_TYPES.has(c.type))
    .map((c) => (c.type === 'UPDATE_PROFILE' ? { ...c, data: allowedProfileData(c.data) } : c))
    .filter((c) => c.type !== 'UPDATE_PROFILE' || Object.keys(c.data).length > 0);
  return { run: rest.filter((c) => !HELD_TYPES.has(c.type)), held, finished };
}

const range = (v) => (v?.min != null ? `${v.min}–${v.max}` : 'not set');

function describeProfile(data, profile) {
  const lines = [];
  if (data.calorieTarget) lines.push(`Calorie target: ${range(profile.calorieTarget)} → ${range(data.calorieTarget)} kcal`);
  if (data.proteinTarget) lines.push(`Protein target: ${range(profile.proteinTarget)} → ${range(data.proteinTarget)} g`);
  if (data.tdee != null) lines.push(`Daily burn (TDEE): ${profile.tdee ?? 'not set'} → ${data.tdee} kcal`);
  if (data.deficitTarget != null) lines.push(`Daily deficit target: ${profile.deficitTarget ?? 'automatic'} → ${data.deficitTarget} kcal`);
  return lines;
}

export function describeChanges(commands, profile) {
  return commands.flatMap(({ type, data }) => {
    switch (type) {
      case 'UPDATE_PROFILE': return describeProfile(data, profile);
      case 'UPDATE_TEMPLATE': return [`${data.template} workout: ${data.action} ${data.exerciseName ?? data.exercise?.name ?? 'an exercise'}`];
      case 'SET_TEMPLATE': return [`${data.template} workout: replaced (${data.exercises?.length ?? 0} exercises)`];
      case 'SET_SCHEDULE': return [`Schedule: ${Object.keys(data).length} days changed`];
      case 'UPDATE_SCHEDULE': return [`Schedule: ${data.date} → ${data.workoutType}`];
      case 'SET_CYCLE_START': return [`Training cycle now starts ${data.date}`];
      case 'SET_CYCLE_TEMPLATE': return ['Training cycle replaced'];
      default: return [];
    }
  });
}

export const supersede = (messages) => messages.map((m) => (
  m.proposal?.status === 'pending' ? { ...m, proposal: { ...m.proposal, status: 'replaced' } } : m
));

export const isProposalOpen = (proposal, now = Date.now()) =>
  proposal?.status === 'pending' && now - proposal.createdAt < ACTIVE_MS;

// Added to the system prompt while a check-in is running.
export const buildCheckinPrompt = ({ garminShared }) => `

## GOAL CHECK-IN IN PROGRESS
Run a short, honest review of the last two weeks, in three stages.
1. Gather data with your tools before saying anything about it: performance summary, weight history, nutrition history, workout history and PRs${garminShared ? ', and get_garmin_summary for days: 28 (average only complete days to estimate the real daily burn)' : '. Garmin data is not shared, so say the burn figure is an estimate'}. Give a brief summary with the key numbers. Food logs may be incomplete: treat very low days as unlogged and say so.
2. Ask what the data can't tell you (energy, sleep, hunger, soreness or injury, whether the plan is realistic), ONE question per message, at most four.
3. Recommend changes with your reasoning, then write them as the usual commands. The app will NOT apply them: the user gets Apply / Not now buttons. Never say a change is saved or done. In UPDATE_PROFILE use only calorieTarget {min,max}, proteinTarget {min,max}, tdee and deficitTarget. Scheduled days can carry their own calories figure which overrides the calorie target, so update those too if needed. For a change of goal itself, ask the user to do it in Settings.
If nothing needs changing, say why and end your message with [CHECKIN_COMPLETE: {}]. Ask your first question only after the stage 1 summary.`;
