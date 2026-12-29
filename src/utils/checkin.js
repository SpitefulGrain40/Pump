// The fortnightly goal check-in: when it's due, and holding Coach's changes
// until the user approves them.
import { resolveDaySchedule } from './schedule';

const DAY_MS = 864e5;
const INTERVAL_DAYS = 14;
const SNOOZE_DAYS = 3;
const ACTIVE_MS = DAY_MS;
const MIN_LOGGED_DAYS = 5;

export const CHECKIN_KEY = 'pump-checkin';
export const CHECKIN_REQUEST = 'Run my goal check-in.';
export const DEFAULT_CHECKIN = { lastCompletedAt: null, snoozedUntil: null, startedAt: null, lastActivityAt: null };

// Open until a whole day passes without a message, so a check-in picked up the
// next evening still holds changes.
export const isCheckinActive = (state, now = Date.now()) =>
  !!state?.startedAt && now - (state.lastActivityAt ?? state.startedAt) < ACTIVE_MS;

export function isCheckinDue(state, now, loggedDays) {
  if (loggedDays < MIN_LOGGED_DAYS || isCheckinActive(state, now)) return false;
  if (state?.snoozedUntil && now < state.snoozedUntil) return false;
  return !state?.lastCompletedAt || now - state.lastCompletedAt >= INTERVAL_DAYS * DAY_MS;
}

export const startCheckin = (state, now = Date.now()) => ({ ...state, startedAt: now, lastActivityAt: now, snoozedUntil: null });
export const touchCheckin = (state, now = Date.now()) => ({ ...state, lastActivityAt: now });
// Something was applied: it counts as this fortnight's review, but stays open.
export const markReviewed = (state, now = Date.now()) => ({ ...state, lastCompletedAt: now });
export const completeCheckin = (state, now = Date.now()) => ({ ...state, startedAt: null, lastActivityAt: null, lastCompletedAt: now });
export const snoozeCheckin = (state, now = Date.now()) => ({ ...state, snoozedUntil: now + SNOOZE_DAYS * DAY_MS });

// What a check-in may change: targets (on approval), a day's calories/protein
// (merged into the day, on approval) and workouts (on approval). Facts about the
// user are recorded at once. Rearranging training days is not offered here,
// because those commands replace whole days.
const isRange = (v) => Number.isFinite(v?.min) && Number.isFinite(v?.max) && v.min <= v.max;
const TARGET_FIELDS = {
  calorieTarget: isRange,
  proteinTarget: isRange,
  tdee: Number.isFinite,
  deficitTarget: Number.isFinite,
};
const FACT_FIELDS = new Set([
  'currentWeight', 'waistCircumference', 'neckCircumference', 'hipCircumference', 'bodyFatManual', 'physicalNotes',
]);
const DAY_FIGURES = ['calories', 'protein'];
const NO_REARRANGING = 'rearranging training days (ask outside the check-in)';

const figuresOnly = (days) => Object.fromEntries(
  Object.entries(days ?? {})
    .map(([key, day]) => [key, Object.fromEntries(DAY_FIGURES.filter((f) => Number.isFinite(day?.[f])).map((f) => [f, day[f]]))])
    .filter(([, figures]) => Object.keys(figures).length > 0),
);

const isTemplateChange = ({ template, action, exercise, exerciseName, updates }) => !!template && (
  (action === 'add' && !!exercise?.name)
  || (action === 'remove' && !!exerciseName)
  || (action === 'update' && !!exerciseName && !!updates));

export function splitCommands(commands, active) {
  const finished = commands.some((c) => c.type === 'CHECKIN_COMPLETE');
  const rest = commands.filter((c) => c.type !== 'CHECKIN_COMPLETE');
  if (!active) return { run: rest, held: [], dropped: [], finished: false };

  const run = [];
  const held = [];
  const dropped = new Set();
  for (const command of rest) {
    const { type, data } = command;
    if (type === 'UPDATE_PROFILE') {
      const targets = {};
      const facts = {};
      for (const [field, value] of Object.entries(data ?? {})) {
        if (TARGET_FIELDS[field]?.(value)) targets[field] = value;
        else if (FACT_FIELDS.has(field)) facts[field] = value;
        else if (field === 'goal') dropped.add('goal (change it in Settings)');
        else dropped.add(`profile: ${field}`);
      }
      if (Object.keys(facts).length > 0) run.push({ type, data: facts, factsOnly: true });
      if (Object.keys(targets).length > 0) held.push({ type, data: targets });
    } else if (type === 'SET_SCHEDULE' || type === 'SET_CYCLE_TEMPLATE') {
      const figures = figuresOnly(data);
      if (Object.keys(figures).length > 0) held.push({ type, data: figures });
      const lost = Object.values(data ?? {}).some((day) => Object.keys(day ?? {}).some((f) => !DAY_FIGURES.includes(f)));
      if (lost) dropped.add(NO_REARRANGING);
    } else if (type === 'UPDATE_SCHEDULE' || type === 'SET_CYCLE_START') {
      dropped.add(NO_REARRANGING);
    } else if (type === 'UPDATE_TEMPLATE') {
      if (isTemplateChange(data ?? {})) held.push(command);
      else dropped.add('a workout change that could not be read');
    } else if (type === 'SET_TEMPLATE') {
      if (data?.template && Array.isArray(data.exercises) && data.exercises.length > 0) held.push(command);
      else dropped.add('a workout change that could not be read');
    } else {
      run.push(command);
    }
  }
  return { run, held, dropped: [...dropped], finished };
}

const asDay = (entry) => (typeof entry === 'string' ? { lunch: { type: entry } } : { ...entry });
const withFigures = (day, figures) => ({ ...asDay(day), ...figures });

// Turns approved day figures into a command that loses nothing already planned.
// Worked out when Apply is tapped, so it uses the plan as it is then.
export function mergeDayFigures(command, { profile, schedule }) {
  if (command.type === 'SET_CYCLE_TEMPLATE') {
    const merged = { ...profile.cycleTemplate };
    for (const [position, figures] of Object.entries(command.data)) {
      if (merged[position]) merged[position] = withFigures(merged[position], figures);
    }
    return Object.keys(merged).length > 0 ? { ...command, data: merged } : null;
  }
  if (command.type === 'SET_SCHEDULE') {
    const data = Object.fromEntries(Object.entries(command.data).map(
      ([date, figures]) => [date, withFigures(resolveDaySchedule(profile, schedule, date), figures)],
    ));
    return { ...command, data };
  }
  return command;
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

const figureText = ({ calories, protein }) =>
  [calories != null && `${calories} kcal`, protein != null && `${protein}g protein`].filter(Boolean).join(', ');

const exerciseText = (e) => `${e.name}${e.sets ? ` ${e.sets}×${e.reps}` : ''}${e.weight ? ` @ ${e.weight}kg` : ''}`;

const templateText = ({ template, action, exercise, exerciseName, updates }) => {
  if (action === 'add') return `${template} workout: add ${exerciseText(exercise)}`;
  if (action === 'remove') return `${template} workout: remove ${exerciseName}`;
  const changes = Object.entries(updates).map(([field, value]) => `${field} ${value}`).join(', ');
  return `${template} workout: update ${exerciseName} (${changes})`;
};

export function describeChanges(commands, profile) {
  return commands.flatMap(({ type, data }) => {
    switch (type) {
      case 'UPDATE_PROFILE': return describeProfile(data, profile);
      case 'UPDATE_TEMPLATE': return [templateText(data)];
      case 'SET_TEMPLATE': return [`${data.template} workout replaced with: ${data.exercises.map(exerciseText).join('; ')}`];
      case 'SET_SCHEDULE': return Object.entries(data).map(([date, figures]) => `${date}: ${figureText(figures)}`);
      case 'SET_CYCLE_TEMPLATE': return Object.entries(data).map(([day, figures]) => `Cycle day ${day}: ${figureText(figures)}`);
      default: return [];
    }
  });
}

export const supersede = (messages) => messages.map((m) => (
  m.proposal?.status === 'pending' ? { ...m, proposal: { ...m.proposal, status: 'replaced' } } : m
));

export const isProposalOpen = (proposal, now = Date.now()) =>
  proposal?.status === 'pending' && now - proposal.createdAt < ACTIVE_MS;

// Added to the system prompt while a check-in is running. It carries the command
// formats itself so that a custom system prompt still produces proposals.
export const buildCheckinPrompt = ({ garminShared }) => `

## GOAL CHECK-IN IN PROGRESS
Run a short, honest review of the last two weeks, in three stages.
1. Gather data with your tools before saying anything about it: performance summary, weight history, nutrition history, workout history and PRs${garminShared ? ', and get_garmin_summary for days: 28 (average only complete days to estimate the real daily burn)' : '. Garmin data is not shared, so say the burn figure is an estimate'}. If you have no tools, use only what is in this prompt and say what you cannot see. Give a brief summary with the key numbers. Food logs may be incomplete: treat very low days as unlogged and say so.
2. Ask what the data can't tell you (energy, sleep, hunger, soreness or injury, whether the plan is realistic), ONE question per message, at most four. Ask your first question only after the stage 1 summary.
3. Recommend changes with your reasoning, then write them as commands. The app will NOT apply them: the user gets Apply / Not now buttons, so never say a change is saved or done. Each time, include the FULL set of changes you recommend, because a new suggestion replaces the previous one. Only these can be changed here:
[UPDATE_PROFILE: {"calorieTarget": {"min": 2400, "max": 2500}, "proteinTarget": {"min": 180, "max": 200}, "tdee": 2900, "deficitTarget": 500}] (one block, numbers only)
[SET_CYCLE_TEMPLATE: {"1": {"calories": 2400}, "2": {"protein": 190}}] or [SET_SCHEDULE: {"YYYY-MM-DD": {"calories": 2400}}] (only calories and protein; a day's own figure overrides the target, so update those days too if they have one)
[UPDATE_TEMPLATE: {"template": "push", "action": "update", "exerciseName": "Bench Press", "updates": {"weight": 85}}] (action add, remove or update)
Changing which days you train, or the goal itself, is not possible here: say so and suggest doing it afterwards.
If nothing needs changing, say why and end your message with [CHECKIN_COMPLETE: {}].`;
