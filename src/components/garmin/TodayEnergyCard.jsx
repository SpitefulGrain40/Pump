import { format, parseISO } from 'date-fns';
import { PulseIcon, ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useGarmin } from '../../hooks/useGarmin';
import { todayOutlook } from '../../utils/energy';
import Card from '../ui/Card';

const kcal = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-GB'));

function Figure({ label, value, note }) {
  return (
    <div>
      <div className="text-xs text-text-muted">{label}</div>
      <div className="text-xl font-serif text-text-strong">{value}</div>
      {note && <div className="text-xs text-text-muted">{note}</div>}
    </div>
  );
}

// Food eaten and calories left are on the calories ring, so they aren't repeated here.
export default function TodayEnergyCard() {
  const { hasKey, data, error, isLoading, refresh } = useGarmin();
  if (!hasKey) return null;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const days = data?.days ?? [];
  const outlook = todayOutlook(days.find((d) => d.date === todayStr), days, todayStr);

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <PulseIcon size={20} className="text-accent" />
          <span className="text-sm font-medium text-text-strong">Burned today</span>
        </div>
        <button onClick={refresh} disabled={isLoading} className="w-11 h-11 -m-2.5 flex items-center justify-center text-text-muted" aria-label="Refresh Garmin data">
          <ArrowsClockwiseIcon size={16} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Figure
          label="So far"
          value={kcal(outlook?.burned)}
          note={outlook?.asOf ? `as of ${format(parseISO(outlook.asOf), 'HH:mm')}` : null}
        />
        <Figure label="Likely by midnight" value={kcal(outlook?.likely)} note={outlook?.likely != null ? 'estimate' : null} />
      </div>

      {!outlook && !error && <p className="text-xs text-text-muted mt-3">No Garmin data for today yet. Sync your watch, then refresh.</p>}
      {error && <p className="text-xs text-warning mt-3">{error}</p>}
    </Card>
  );
}
