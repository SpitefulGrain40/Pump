import { useUserProfile } from '../../hooks/useUserProfile';
import { useWeightHistory } from '../../hooks/useWeightHistory';
import { useMeasurementHistory } from '../../hooks/useMeasurementHistory';
import { INTENTS, PRIMARY_METRICS, INTENT_LABELS, INTENT_DESCRIPTIONS, DEFAULT_METRIC_FOR_INTENT } from '../../utils/goal';
import { getMetric } from '../../utils/metrics';
import { DEFAULT_WATER_LITRES } from '../../utils/water';
import { checkCalories, checkHeight, checkProtein, checkTargetWeight, checkWater, checkWeight } from '../../utils/checks';
import Input from '../ui/Input';
import { Group, Note, NumberInput, Option, RangeInputs, Select } from './parts';

const NO_GOAL = { intent: 'maintain', primaryMetric: 'weight', targets: {} };

export default function ProfileSettings() {
  const { profile, updateProfile } = useUserProfile();
  const { logWeight } = useWeightHistory();
  const { logMeasurement } = useMeasurementHistory();

  // Weight and measurements also go in the history, which is what the rest of
  // the app reads. Today's other measurements are sent along so they are kept.
  const setWeight = (currentWeight) => {
    updateProfile({ currentWeight });
    if (currentWeight !== null) logWeight(currentWeight);
  };
  const setMeasurement = (profileKey, historyKey) => (value) => {
    updateProfile({ [profileKey]: value });
    if (value === null) return;
    logMeasurement({
      waist: profile.waistCircumference ?? null,
      neck: profile.neckCircumference ?? null,
      hip: profile.hipCircumference ?? null,
      bodyFatManual: profile.bodyFatManual ?? null,
      [historyKey]: value,
    });
  };

  const goal = profile.goal || NO_GOAL;
  const metric = getMetric(goal.primaryMetric);
  const target = goal.targets?.[goal.primaryMetric];
  const setGoal = (changes) => updateProfile({ goal: { ...goal, ...changes } });
  const setTarget = (changes) => setGoal({ targets: { ...goal.targets, [goal.primaryMetric]: { ...target, ...changes } } });

  const pattern = profile.schedulePattern;
  const female = profile.gender === 'female';

  return (
    <div className="space-y-6">
      <Group title="About you">
        <Input label="Name" value={profile.name ?? ''} onChange={(e) => updateProfile({ name: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Gender" value={profile.gender ?? ''} onChange={(e) => updateProfile({ gender: e.target.value })}>
            {!profile.gender && <option value="" disabled>Choose</option>}
            <option value="male">Male</option>
            <option value="female">Female</option>
          </Select>
          <NumberInput label="Age" value={profile.age} onChange={(age) => updateProfile({ age })} />
          <NumberInput label="Height (cm)" check={checkHeight} value={profile.height} onChange={(height) => updateProfile({ height })} />
          <NumberInput label="Weight (kg)" check={checkWeight} value={profile.currentWeight} onChange={setWeight} />
        </div>
      </Group>

      <Group title="Measurements">
        <div className="grid grid-cols-2 gap-3">
          <NumberInput label="Neck (cm)" value={profile.neckCircumference} onChange={setMeasurement('neckCircumference', 'neck')} />
          <NumberInput label="Waist (cm)" value={profile.waistCircumference} onChange={setMeasurement('waistCircumference', 'waist')} />
          {female && <NumberInput label="Hips (cm)" value={profile.hipCircumference} onChange={setMeasurement('hipCircumference', 'hip')} />}
          <NumberInput label="Body fat % (manual)" value={profile.bodyFatManual ?? profile.bodyFatPercentage} onChange={setMeasurement('bodyFatManual', 'bodyFatManual')} />
        </div>
        <Note>
          Your body fat trend is always worked out from your neck, waist{female ? ', hips' : ''} and height, so it stays consistent.
          A manual reading, such as a DEXA scan or smart scale, shows as a separate mark on the chart.
        </Note>
      </Group>

      <Group title="Goal">
        <div className="space-y-2">
          {INTENTS.map((intent) => (
            <Option
              key={intent}
              selected={goal.intent === intent}
              onClick={() => setGoal({ intent, primaryMetric: DEFAULT_METRIC_FOR_INTENT[intent] || goal.primaryMetric })}
              className="w-full text-left"
            >
              <span className="block text-sm font-semibold">{INTENT_LABELS[intent]}</span>
              <span className={`block text-xs mt-0.5 ${goal.intent === intent ? 'text-text' : 'text-text-muted'}`}>{INTENT_DESCRIPTIONS[intent]}</span>
            </Option>
          ))}
        </div>
      </Group>

      <Group title="Main metric">
        <div className="grid grid-cols-3 gap-2">
          {PRIMARY_METRICS.map((key) => (
            <Option key={key} selected={goal.primaryMetric === key} onClick={() => setGoal({ primaryMetric: key })} className="text-[13px]">{getMetric(key).label}</Option>
          ))}
        </div>
        {metric.supportsTarget ? (
          <div className="grid grid-cols-2 max-[350px]:grid-cols-1 gap-3">
            <NumberInput
              key={metric.label}
              label={`Target (${metric.unit})`}
              check={goal.primaryMetric === 'weight' ? (value) => checkTargetWeight(value, { intent: goal.intent, currentWeight: profile.currentWeight }) : undefined}
              value={target?.value}
              onChange={(value) => setTarget({ value })}
            />
            <Input label="Target date" type="date" value={target?.date ?? ''} onChange={(e) => setTarget({ date: e.target.value || null })} />
          </div>
        ) : (
          <Note>Strength is shown as a trend in your top lifts, so it has no target number.</Note>
        )}
      </Group>

      <Group title="Daily targets">
        <div className="grid grid-cols-2 gap-3">
          <RangeInputs labels={['Lowest kcal', 'Highest kcal']} check={checkCalories} value={profile.calorieTarget} onChange={(calorieTarget) => updateProfile({ calorieTarget })} />
          <RangeInputs labels={['Lowest protein (g)', 'Highest protein (g)']} check={checkProtein} value={profile.proteinTarget} onChange={(proteinTarget) => updateProfile({ proteinTarget })} />
        </div>
        <NumberInput label="TDEE (kcal)" check={checkCalories} value={profile.tdee} onChange={(tdee) => updateProfile({ tdee: tdee === null ? null : Math.round(tdee) })} />
        <NumberInput
          label="Water (litres)"
          check={checkWater}
          placeholder={`Default: ${DEFAULT_WATER_LITRES}`}
          value={profile.waterTarget}
          onChange={(waterTarget) => updateProfile({ waterTarget })}
        />
        <Note>TDEE is roughly what you burn in a day, training included.</Note>
      </Group>

      <Group title="Schedule">
        <Input
          label="Cycle start date"
          type="date"
          value={pattern?.cycleStart ?? pattern?.weekAStart ?? ''}
          onChange={(e) => e.target.value && updateProfile({ schedulePattern: { ...pattern, cycleStart: e.target.value } })}
        />
        <Note>Day 1 of your cycle. Changing it moves your repeating plan. Days you've set yourself stay as they are.</Note>
      </Group>

      <Group title="Injuries and limitations">
        <textarea
          value={profile.physicalNotes ?? ''}
          onChange={(e) => updateProfile({ physicalNotes: e.target.value })}
          aria-label="Injuries and limitations"
          placeholder="e.g. Bad knees, lower back pain"
          rows={3}
          className="satis-field__input resize-none"
        />
        <Note>Coach reads this when planning your training.</Note>
      </Group>
    </div>
  );
}
