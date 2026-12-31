import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { GearIcon } from '@phosphor-icons/react';
import { EXERCISE_LIBRARY } from '../utils/dataSchemas';
import { useWeightHistory } from '../hooks/useWeightHistory';
import { useUserProfile } from '../hooks/useUserProfile';
import { useWorkoutLogs, useWorkoutSchedule } from '../hooks/useWorkoutLogs';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { useMeasurementHistory } from '../hooks/useMeasurementHistory';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useExerciseGroups } from '../hooks/useExerciseGroups';
import { useGarmin } from '../hooks/useGarmin';
import { plannedType } from '../utils/activities';
import { hasCycleTemplate } from '../utils/schedule';
import { showToast } from '../utils/toast';
import { METRICS } from '../utils/metrics';
import {
  getGoalConfig,
  buildBodyFatSeries,
  buildLeanMassSeries,
  buildWaistSeries,
  buildWeightSeries,
  calcWeeklyVolumes,
  workoutDailyHits,
  workoutScheduleConsistency,
  proteinDailyHits,
  calorieDailyHits,
  volumeLoadInRange,
  getExercisePRs,
} from '../utils/progressCalcs';
import Chip from './ui/Chip';
import SectionHeader from './progress/SectionHeader';
import CompositionBar from './progress/CompositionBar';
import ForecastChart from './progress/ForecastChart';
import MetricTiles from './progress/MetricTiles';
import Drivers from './progress/Drivers';
import Records from './progress/Records';
import GarminProgress from './garmin/GarminProgress';

const METRIC_INFO = {
  bodyfat: { label: 'Body fat', unit: '%' },
  leanmass: { label: 'Lean mass', unit: ' kg' },
  weight: { label: 'Weight', unit: ' kg' },
  waist: { label: 'Waist', unit: ' cm' },
};

const DAY = 86400000;
const SPAN = 60; // days of history behind the 30-day trends and month comparisons

const kcal = (n) => (n ?? 0).toLocaleString('en-GB');

// Matches how calorieDailyHits scores a day.
function calorieRule(intent, { min, max }) {
  if (intent === 'cut') return `at or under ${kcal(max)} kcal`;
  if (intent === 'bulk') return `at or over ${kcal(min)} kcal`;
  return `within ${kcal(min)} to ${kcal(max)} kcal`;
}

function jumpTo(section) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  section?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

export default function Progress({ onNavigate }) {
  const { entries: weightHistory } = useWeightHistory();
  const { profile } = useUserProfile();
  const { entries: measurementHistory } = useMeasurementHistory();
  const { meals, getDailyTotals } = useNutritionLogs();
  const { logs: workoutLogs } = useWorkoutLogs();
  const { schedule } = useWorkoutSchedule();
  const { hasKey: hasGarmin } = useGarmin();
  const [completedDays] = useLocalStorage('pump-completed-workouts', {});
  const [now] = useState(() => Date.now());

  const outcomes = useRef(null);
  const drivers = useRef(null);
  const garmin = useRef(null);
  const records = useRef(null);

  // The two long lists start folded away. The buttons at the top open them.
  const [expanded, setExpanded] = useState({ garmin: false, records: false });
  const toggle = (id) => () => setExpanded((current) => ({ ...current, [id]: !current[id] }));
  const openAndJump = (id, section) => {
    // Drawn before scrolling, so there is a page to scroll down to
    if (id) flushSync(() => setExpanded((current) => ({ ...current, [id]: true })));
    jumpTo(section.current);
  };

  const intent = profile?.goal?.intent || 'recomp';
  const goalConfig = getGoalConfig(intent);
  const targets = profile?.goal?.targets || {};

  // ── Outcomes ──
  const series = useMemo(() => ({
    bodyfat: buildBodyFatSeries(measurementHistory, profile || {}),
    leanmass: buildLeanMassSeries(weightHistory, measurementHistory, profile || {}),
    waist: buildWaistSeries(measurementHistory),
    weight: buildWeightSeries(weightHistory),
  }), [weightHistory, measurementHistory, profile]);

  const mainMetric = goalConfig.forecastMetrics[0];
  const tiles = goalConfig.subMetricOrder.map((metric) => ({
    metric,
    ...METRIC_INFO[metric],
    series: series[metric],
    goal: metric === 'bodyfat' || metric === mainMetric ? targets[metric]?.value : null,
    manual: metric === 'bodyfat' ? METRICS.bodyfat.getManualSeries(profile, { measurementHistory }) : [],
    note: metric === 'weight' ? goalConfig.weightRowNote : null,
  }));

  // ── Drivers ──
  const proteinMin = profile?.proteinTarget?.min ?? 0;
  const calorieTarget = profile?.calorieTarget ?? { min: null, max: null };

  // Workouts are scored against the schedule, so rest days don't count against
  // you. Only with no schedule at all is it plain days out of seven.
  const scheduled = hasCycleTemplate(profile) || Object.keys(schedule || {}).length > 0;
  const workoutHits = useMemo(
    () => (scheduled
      ? workoutScheduleConsistency(workoutLogs, completedDays, profile, schedule, SPAN)
      : workoutDailyHits(workoutLogs, SPAN)),
    [workoutLogs, completedDays, profile, schedule, scheduled],
  );
  const volume = useMemo(() => ({
    current: volumeLoadInRange(workoutLogs, now - 30 * DAY, now + DAY),
    previous: volumeLoadInRange(workoutLogs, now - 60 * DAY, now - 30 * DAY),
    weeks: calcWeeklyVolumes(workoutLogs, 8),
  }), [workoutLogs, now]);

  const { chosen, move } = useExerciseGroups();
  const exercisePRs = useMemo(
    () => getExercisePRs(workoutLogs, EXERCISE_LIBRARY, { chosen, sessionTypeOf: (log) => plannedType(log, profile, schedule) }),
    [workoutLogs, chosen, profile, schedule],
  );
  // An Undo goes back to an earlier choice, or to sorting by itself if there was none
  const moveRecord = (name, group, label) => {
    const before = chosen[name];
    move(name, group);
    showToast(`${name} moved to ${label}`, { onUndo: () => move(name, before) });
  };
  const rule = calorieRule(intent, calorieTarget);

  const jumps = [
    ['Outcomes', outcomes], ['Drivers', drivers], [hasGarmin ? 'Garmin' : 'Training', garmin, 'garmin'], ['Records', records, 'records'],
  ];

  return (
    <div className="px-5 pt-4 pb-24">
      <div className="flex items-start justify-between mb-3.5">
        <div>
          <h1 className="text-2xl leading-tight">Progress</h1>
          <p className="text-[13px] text-text-muted mt-0.5">What's changing, and what's driving it</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Settings"
          className="w-11 h-11 shrink-0 rounded-xl bg-surface-light border border-border flex items-center justify-center text-text-muted"
        >
          <GearIcon size={20} />
        </button>
      </div>

      <div className="satis-chips mb-5">
        {jumps.map(([label, section, id]) => (
          <Chip key={label} variant="prompt" className="min-h-11 max-[380px]:px-2.5!" onClick={() => openAndJump(id, section)}>{label}</Chip>
        ))}
      </div>

      <section ref={outcomes} className="scroll-mt-3 space-y-3.5">
        <SectionHeader title="Outcomes" question="Is it working?">
          <p>Body fat is worked out from your waist and neck, plus hips for women (US Navy method). Lean mass is your weight minus that fat.</p>
          <p>The forecast carries your last four weeks forward in a straight line. It needs three measurements in the last month, and a trend that is heading towards your goal.</p>
        </SectionHeader>
        <CompositionBar
          weightSeries={series.weight}
          leanSeries={series.leanmass}
          bodyFatSeries={series.bodyfat}
          bodyFatGoal={targets.bodyfat?.value ?? null}
        />
        <ForecastChart
          metric={mainMetric}
          {...METRIC_INFO[mainMetric]}
          series={series[mainMetric]}
          target={targets[mainMetric]?.value ?? null}
          direction={METRICS[mainMetric].goodDirection(intent)}
          showProjection={goalConfig.showForecastProjection}
        />
        <MetricTiles tiles={tiles} intent={intent} />
      </section>

      <section ref={drivers} className="scroll-mt-3 mt-9">
        <SectionHeader title="Drivers" question="How consistent am I?">
          <p>Each ring is your last seven days. The small figure is the change from 30 days ago. Tap a ring to see more.</p>
          <p>Workouts count planned sessions only, so rest days never cost you. Protein counts days you reached {proteinMin} g. {goalConfig.calorieRingLabel} counts days {rule}. A day with no food logged is a miss for both.</p>
          <p>Volume is sets × reps × weight, compared with the 30 days before.</p>
        </SectionHeader>
        <Drivers
          workoutHits={workoutHits}
          scheduled={scheduled}
          proteinHits={proteinDailyHits(meals, proteinMin, SPAN)}
          proteinMin={proteinMin}
          calorieHits={calorieDailyHits(meals, calorieTarget, intent, SPAN)}
          calorieLabel={goalConfig.calorieRingLabel}
          calorieRule={rule}
          calorieTarget={calorieTarget}
          caloriesOn={(date) => getDailyTotals(date).calories}
          volume={volume}
        />
      </section>

      <section ref={garmin} className="scroll-mt-3 mt-9"><GarminProgress expanded={expanded.garmin} onToggle={toggle('garmin')} /></section>

      <section ref={records} className="scroll-mt-3 mt-9">
        <SectionHeader title="Records" question="How strong am I?" expanded={expanded.records} onToggle={toggle('records')}>
          <p>The big figure is the heaviest set you've logged. “Est. 1-rep max” is worked out from that set's weight and reps (Epley formula). It's left out when the record was a single rep, because that already is your max.</p>
          <p>Exercises are grouped by name. If the name doesn't say, the kind of workout you did it in decides. Tap a record to move it to another group.</p>
        </SectionHeader>
        {expanded.records && <Records records={exercisePRs} onMove={moveRecord} />}
      </section>
    </div>
  );
}
