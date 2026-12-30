import { format, parseISO } from 'date-fns';
import { PulseIcon, ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useGarmin } from '../../hooks/useGarmin';
import { todayOutlook } from '../../utils/energy';
import Card from '../ui/Card';

const kcal = (n) => (n == null ? '—' : Math.round(n).toLocaleString());

function Figure({ label, value, note }) {
  return (
    <div>
      <div className="text-xs text-text-muted">{label}</div>
      <div className="text-xl font-serif text-text-strong">{value}</div>
      {note && <div className="text-xs text-text-muted">{note}</div>}
    </div>
  );
}

export default function TodayEnergyCard({ eaten, eatTarget }) {
  const { hasKey, data, error, isLoading, refresh } = useGarmin();
  if (!hasKey) return null;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const days = data?.days ?? [];
  const outlook = todayOutlook(days.find((d) => d.date === todayStr), days, todayStr);
  const left = eatTarget - eaten;

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <PulseIcon size={20} className="text-accent" />
          <span className="text-sm font-medium text-text-strong">Today's energy</span>
        </div>
        <button onClick={refresh} disabled={isLoading} className="w-10 h-10 -m-2 flex items-center justify-center text-text-muted" aria-label="Refresh Garmin data">
          <ArrowsClockwiseIcon size={16} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Figure
          label="Burned so far"
          value={kcal(outlook?.burned)}
          note={outlook?.asOf ? `as of ${format(parseISO(outlook.asOf), 'HH:mm')}` : null}
        />
        <Figure label="Likely by midnight" value={kcal(outlook?.likely)} />
        <Figure label="Eaten" value={kcal(eaten)} />
        <Figure label={left < 0 ? 'Over target by' : 'Left to eat'} value={kcal(Math.abs(left))} note={`target ${kcal(eatTarget)}`} />
      </div>

      {!outlook && !error && <p className="text-xs text-text-muted mt-3">No Garmin data for today yet. Sync your watch, then refresh.</p>}
      {error && <p className="text-xs text-warning mt-3">{error}</p>}
    </Card>
  );
}
