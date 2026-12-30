import { useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { BarbellIcon, BicycleIcon, CaretDownIcon, HeartbeatIcon, PersonSimpleRunIcon, PersonSimpleWalkIcon } from '@phosphor-icons/react';
import { useGarmin } from '../../hooks/useGarmin';
import { useWorkoutLogs } from '../../hooks/useWorkoutLogs';
import { matchLogsToActivities, weekByType, typeLabel } from '../../utils/garminSessions';
import { formatSets } from '../../utils/workoutSession';
import Card from '../ui/Card';

const duration = (sec) => {
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins} min`;
  const rest = mins % 60;
  return `${Math.floor(mins / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
};

// Mid-sentence: "Strength" becomes "strength", but HIIT stays as it is.
const inSentence = (label) => (label === label.toUpperCase() ? label : label.toLowerCase());

function ActivityIcon({ type }) {
  if (type.includes('strength')) return <BarbellIcon size={22} className="text-accent" />;
  if (type.includes('cycling')) return <BicycleIcon size={22} className="text-info" />;
  if (type.includes('running')) return <PersonSimpleRunIcon size={22} className="text-info" />;
  if (type.includes('walking') || type.includes('hiking')) return <PersonSimpleWalkIcon size={22} className="text-info" />;
  return <HeartbeatIcon size={22} className="text-info" />;
}

// One watch session. With matching sets from the workout log, tapping shows them.
function Session({ activity: a, sets }) {
  const [open, setOpen] = useState(false);
  const Row = sets.length > 0 ? 'button' : 'div';
  const toggle = sets.length > 0 ? { type: 'button', onClick: () => setOpen(!open), 'aria-expanded': open } : {};

  return (
    <div className="border-t border-border">
      <Row {...toggle} className="w-full min-h-[52px] flex items-center gap-3 text-left">
        <span className="shrink-0"><ActivityIcon type={a.type} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13.5px]">{typeLabel(a.type)}, {format(parseISO(a.start.slice(0, 10)), 'EEE d')}</span>
          <span className="block text-xs text-text-muted mt-px">
            {duration(a.durationSec)} · {Math.round(a.calories).toLocaleString('en-GB')} kcal
            {a.avgHr ? ` · avg heart rate ${Math.round(a.avgHr)}` : ''}
          </span>
        </span>
        {sets.length > 0 && <CaretDownIcon size={18} className={`shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
      </Row>
      {open && (
        <div className="pb-3 pl-[34px] space-y-1.5">
          {sets.map((x, i) => (
            <div key={i} className="flex justify-between gap-3 text-[12.5px] leading-snug">
              <span className="shrink-0 max-w-[50%]">{x.name}</span>
              <span className="text-right text-text-muted">{x.sets}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TrainingCard() {
  const { data } = useGarmin();
  const { logs } = useWorkoutLogs();

  const now = new Date();
  const since = format(subDays(now, 13), 'yyyy-MM-dd');
  const activities = (data?.activities ?? [])
    .filter((a) => a.start.slice(0, 10) >= since)
    .sort((a, b) => b.start.localeCompare(a.start));
  const matches = matchLogsToActivities(activities, logs);
  const totals = weekByType(activities, format(now, 'yyyy-MM-dd'));
  const setsFor = (activity) => (matches.get(activity.id) ?? [])
    .flatMap((log) => log.exercises ?? [])
    .map((ex) => ({ name: ex.name, sets: formatSets(ex) }))
    .filter((x) => x.sets);

  return (
    <Card className="pb-1.5!">
      <div className="flex items-baseline justify-between mb-2.5">
        <h3 className="font-sans text-sm font-medium">Training</h3>
        <span className="text-xs text-text-muted">Last 14 days</span>
      </div>
      {totals.length > 0 && (
        <p className="text-[13px] mb-3">
          Past 7 days: {totals.map((t) => `${t.count} ${inSentence(t.label)} (${duration(t.minutes * 60)})`).join(', ')}
        </p>
      )}
      {activities.length === 0 && <p className="text-sm text-text-muted pb-3">No Garmin activities yet.</p>}
      {activities.map((a) => <Session key={a.id} activity={a} sets={setsFor(a)} />)}
    </Card>
  );
}
