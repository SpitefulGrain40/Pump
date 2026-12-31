import { useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { BarbellIcon, BicycleIcon, CaretDownIcon, HeartbeatIcon, PersonSimpleRunIcon, PersonSimpleWalkIcon } from '@phosphor-icons/react';
import { useGarmin } from '../../hooks/useGarmin';
import { useUserProfile } from '../../hooks/useUserProfile';
import { useWorkoutLogs, useWorkoutSchedule } from '../../hooks/useWorkoutLogs';
import { getActivity, readDay } from '../../utils/activities';
import { listSessions, weekByType, typeLabel } from '../../utils/garminSessions';
import { resolveDaySchedule } from '../../utils/schedule';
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

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// One session. The time, calories and heart rate come from the watch, the sets from
// the workout log. Tapping shows the sets.
function Session({ date, name, activity: a, exercises }) {
  const [open, setOpen] = useState(false);
  const hasSets = exercises.length > 0;
  const Row = hasSets ? 'button' : 'div';
  const toggle = hasSets ? { type: 'button', onClick: () => setOpen(!open), 'aria-expanded': open } : {};
  const setCount = exercises.reduce((total, x) => total + x.count, 0);

  return (
    <div className="border-t border-border">
      <Row {...toggle} className="w-full min-h-[52px] flex items-center gap-3 text-left">
        <span className="shrink-0"><ActivityIcon type={a?.type ?? 'strength'} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13.5px]">{name}, {format(parseISO(date), 'EEE d')}</span>
          <span className="block text-xs text-text-muted mt-px">
            {a
              ? `${duration(a.durationSec)} · ${Math.round(a.calories).toLocaleString('en-GB')} kcal${a.avgHr ? ` · avg heart rate ${Math.round(a.avgHr)}` : ''}`
              : `${plural(exercises.length, 'exercise')} · ${plural(setCount, 'set')} · from your log`}
          </span>
        </span>
        {hasSets && <CaretDownIcon size={18} className={`shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
      </Row>
      {open && (
        <div className="pb-3 pl-[34px] space-y-1.5">
          {exercises.map((x, i) => (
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
  const { schedule } = useWorkoutSchedule();
  const { profile } = useUserProfile();

  const now = new Date();
  const daysAgo = (n) => format(subDays(now, n), 'yyyy-MM-dd');
  const sessions = listSessions(data?.activities ?? [], logs, daysAgo(13));
  const week = weekByType(data?.activities ?? [], daysAgo(0)).map((t) => `${t.count} ${inSentence(t.label)} (${duration(t.minutes * 60)})`);
  const logOnly = sessions.filter((s) => !s.activity && s.date >= daysAgo(6)).length;
  if (logOnly > 0) week.push(`${logOnly} from your log`);

  // Logs don't say what kind of workout they were, so ask the schedule
  const logName = ({ date, sessionType }) => (
    (sessionType && getActivity(readDay(resolveDaySchedule(profile, schedule, date))[sessionType]?.type).label) || 'Workout'
  );
  const exercisesIn = (list) => list
    .flatMap((log) => log.exercises ?? [])
    .map((ex) => ({ name: ex.name, sets: formatSets(ex), count: ex.actual?.sets?.filter(Boolean).length ?? 0 }))
    .filter((x) => x.sets);

  return (
    <Card className="pb-1.5!">
      <div className="flex items-baseline justify-between mb-2.5">
        <h3 className="font-sans text-sm font-medium">Training</h3>
        <span className="text-xs text-text-muted">Last 14 days</span>
      </div>
      {week.length > 0 && <p className="text-[13px] mb-3">Past 7 days: {week.join(', ')}</p>}
      {sessions.length === 0 && <p className="text-sm text-text-muted pb-3">Nothing recorded yet. Finished workouts show here.</p>}
      {sessions.map((s) => (
        <Session key={s.id} date={s.date} activity={s.activity} exercises={exercisesIn(s.logs)} name={s.activity ? typeLabel(s.activity.type) : logName(s.logs[0])} />
      ))}
    </Card>
  );
}
