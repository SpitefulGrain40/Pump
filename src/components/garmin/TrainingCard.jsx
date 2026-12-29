import { format, parseISO, subDays } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useWorkoutLogs } from '../../hooks/useWorkoutLogs';
import { matchLogsToActivities, weekByType, typeLabel } from '../../utils/garminSessions';
import { formatSets } from '../../utils/workoutSession';

const duration = (sec) => {
  const mins = Math.round(sec / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}` : `${mins}m`;
};

export default function TrainingCard() {
  const { data } = useGarmin();
  const { logs } = useWorkoutLogs();

  const now = new Date();
  const todayStr = format(now, 'yyyy-MM-dd');
  const since = format(subDays(now, 13), 'yyyy-MM-dd');
  const activities = (data?.activities ?? [])
    .filter((a) => a.start.slice(0, 10) >= since)
    .sort((a, b) => b.start.localeCompare(a.start));
  const matches = matchLogsToActivities(activities, logs);
  const totals = weekByType(activities, todayStr);

  return (
    <div className="bg-surface-light rounded-xl p-4">
      <h3 className="font-medium mb-1">Training: last 14 days</h3>
      {totals.length > 0 && (
        <p className="text-xs text-text-muted mb-3">
          Past 7 days: {totals.map((t) => `${t.label} ${t.count} (${duration(t.minutes * 60)})`).join(' · ')}
        </p>
      )}
      {activities.length === 0 && <p className="text-sm text-text-muted">No Garmin activities yet.</p>}

      {activities.map((a) => (
        <div key={a.id} className="py-2 border-b border-border last:border-0">
          <div className="flex items-center justify-between text-sm">
            <span>{format(parseISO(a.start.slice(0, 10)), 'EEE d')} · {typeLabel(a.type)}</span>
            <span className="text-text-muted text-xs">
              {duration(a.durationSec)} · {a.calories} kcal{a.avgHr ? ` · avg HR ${Math.round(a.avgHr)}` : ''}
            </span>
          </div>
          {(matches.get(a.id) ?? []).flatMap((log) => log.exercises ?? []).map((ex, i) => {
            const sets = formatSets(ex);
            return sets ? <p key={i} className="text-xs text-text-muted mt-1">{ex.name}: {sets}</p> : null;
          })}
        </div>
      ))}
    </div>
  );
}
