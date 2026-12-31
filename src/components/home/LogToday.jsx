import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CaretDownIcon, RulerIcon } from '@phosphor-icons/react';
import { useMeasurementHistory } from '../../hooks/useMeasurementHistory';
import { useUserProfile } from '../../hooks/useUserProfile';
import { useWeightHistory } from '../../hooks/useWeightHistory';
import { checkWeight } from '../../utils/checks';
import { showToast } from '../../utils/toast';
import Button from '../ui/Button';
import Input from '../ui/Input';

const toText = (n) => (n == null ? '' : String(n));
const toNumber = (text) => {
  const n = parseFloat(text);
  return Number.isNaN(n) ? null : n;
};

function WeighIn() {
  const { logWeight, getLatestWeight } = useWeightHistory();
  const { profile, updateProfile } = useUserProfile();
  const latest = getLatestWeight();
  const [text, setText] = useState(toText(latest?.weight ?? profile.currentWeight));
  const [error, setError] = useState(null);

  const save = (e) => {
    e.preventDefault();
    const weight = toNumber(text);
    const problem = weight == null ? 'Enter your weight in kg.' : checkWeight(weight);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    logWeight(weight);
    updateProfile({ currentWeight: weight });
    showToast(`Weight saved: ${weight} kg`);
  };

  return (
    <form onSubmit={save}>
      <div className="flex gap-2.5">
        <div className="relative flex-1">
          <Input inputMode="decimal" aria-label="Weight in kg" aria-invalid={!!error} aria-describedby={error ? 'weigh-in-error' : undefined} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-text-muted">kg</span>
        </div>
        <Button type="submit">Save</Button>
      </div>
      {error && <p id="weigh-in-error" role="alert" className="text-[13px] text-danger mt-1.5">{error}</p>}
      {latest && <p className="text-xs text-text-muted mt-1.5">Last: {latest.weight} kg on {format(parseISO(latest.date), 'd MMM')}</p>}
    </form>
  );
}

function Measurements() {
  const { logMeasurement } = useMeasurementHistory();
  const { profile, updateProfile } = useUserProfile();
  const female = profile.gender === 'female';
  const [values, setValues] = useState({
    waist: toText(profile.waistCircumference),
    neck: toText(profile.neckCircumference),
    hip: toText(profile.hipCircumference),
    bodyFatManual: toText(profile.bodyFatManual),
  });

  const fields = [
    ['waist', 'Waist (cm)'], ['neck', 'Neck (cm)'], ...(female ? [['hip', 'Hips (cm)']] : []), ['bodyFatManual', 'Body fat % (optional)'],
  ];

  const save = (e) => {
    e.preventDefault();
    const entry = Object.fromEntries(Object.entries(values).map(([key, text]) => [key, toNumber(text)]));
    logMeasurement(entry);
    // Keep the profile's current values in step with the latest snapshot.
    const current = {
      waistCircumference: entry.waist, neckCircumference: entry.neck, hipCircumference: entry.hip, bodyFatManual: entry.bodyFatManual,
    };
    const known = Object.fromEntries(Object.entries(current).filter(([, value]) => value != null));
    if (Object.keys(known).length) updateProfile(known);
    showToast('Measurements saved');
  };

  return (
    <form onSubmit={save} className="mt-3">
      <div className="grid grid-cols-2 gap-2.5">
        {fields.map(([key, label]) => (
          <Input
            key={key} label={label} inputMode="decimal" value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          />
        ))}
      </div>
      <p className="text-xs text-text-muted leading-normal my-3">
        Body fat is computed from waist/neck{female ? '/hips' : ''} (Navy method) if you leave the field blank.
      </p>
      <Button type="submit" className="w-full">Save measurements</Button>
    </form>
  );
}

// Weigh-in, with body measurements folded away underneath.
export default function LogToday() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="satis-eyebrow mb-3">Log today</div>
      <WeighIn />
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full min-h-12 mt-3 px-4 flex items-center gap-2.5 bg-surface border border-border rounded-[14px] text-left"
      >
        <RulerIcon size={18} className="text-accent" />
        <span className="text-[13.5px] font-medium text-text-strong">Add measurements</span>
        <CaretDownIcon size={16} className={`ml-auto text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <Measurements />}
    </div>
  );
}
