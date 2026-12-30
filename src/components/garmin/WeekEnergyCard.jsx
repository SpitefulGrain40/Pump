import { format, parseISO } from 'date-fns';
import { CheckIcon } from '@phosphor-icons/react';
import { useGarmin } from '../../hooks/useGarmin';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useNutritionLogs } from '../../hooks/useNutritionLogs';
import { useUserProfile } from '../../hooks/useUserProfile';
import { weekSummary, deficitTargetFor, isOnTarget } from '../../utils/energy';
import Card from '../ui/Card';

const kcal = (n) => Math.round(n).toLocaleString();
// A negative deficit is a surplus: say so rather than showing a minus sign.
const kind = (n) => (n < 0 ? 'surplus' : 'deficit');
const balance = (n) => `${kcal(Math.abs(n))} ${kind(n)}`;

function DayRow({ row, good, onToggle }) {
  const { burned, eaten, logged, partial, counts, deficit } = row;
  let valueColor = 'text-text-muted';
  if (counts) valueColor = good ? 'text-success' : 'text-warning';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={counts}
      disabled={!logged}
      onClick={onToggle}
      className="w-full min-h-12 flex items-center gap-3 border-t border-border text-left"
    >
      <span
        className={`shrink-0 w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center text-bg ${counts ? 'bg-accent border-accent' : logged ? 'border-text-dim' : 'border-border'}`}
      >
        {counts && <CheckIcon size={13} weight="bold" />}
      </span>
      <span className={`shrink-0 w-[46px] text-[13px] ${counts ? 'text-text' : 'text-text-muted'}`}>{format(parseISO(row.date), 'EEE d')}</span>
      <span className="flex-1 min-w-0 text-xs leading-snug text-text-muted">
        {kcal(burned)} burned, {logged ? `${kcal(eaten)} eaten` : 'no food logged'}
        {partial && !counts ? '. Part logged?' : ''}
      </span>
      {logged && (
        <span className={`font-serif text-[15px] whitespace-nowrap ${valueColor}`}>
          {deficit < 0 ? `+${kcal(-deficit)}` : `−${kcal(deficit)}`}
        </span>
      )}
    </button>
  );
}

export default function WeekEnergyCard() {
  const { data, error } = useGarmin();
  const { getDailyTotals } = useNutritionLogs();
  const { profile, getCalorieTarget } = useUserProfile();
  const [overrides, setOverrides] = useLocalStorage('pump-energy-overrides', {});

  const intent = profile.goal?.intent;
  const target = deficitTargetFor(profile);
  const { rows, average, counted } = weekSummary({
    days: data?.days ?? [],
    todayStr: format(new Date(), 'yyyy-MM-dd'),
    eatenFor: (date) => getDailyTotals(parseISO(date)).calories,
    overrides,
    // Under half the food target looks like a day that wasn't fully logged.
    minEaten: (getCalorieTarget() || 2000) / 2,
  });

  const toggle = (row) => setOverrides((current) => ({ ...current, [row.date]: !row.counts }));

  return (
    <Card className="pb-1.5!">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="font-sans text-sm font-medium">Energy balance</h3>
        <span className="text-xs text-text-muted">Last 7 finished days</span>
      </div>

      {average != null && (
        <div className={`font-serif text-[25px] leading-none mb-1.5 ${isOnTarget(average, target, intent) ? 'text-success' : 'text-warning'}`}>
          {kcal(Math.abs(average))}<span className="text-[13px] text-text-muted"> kcal {kind(average)} a day</span>
        </div>
      )}
      <p className="text-xs text-text-muted mb-3">
        {average != null && `Average of ${counted} day${counted === 1 ? '' : 's'}. `}
        Target: {balance(target)} a day. Tap a day to count it or leave it out.
      </p>
      {error && <p className="text-xs text-warning mb-3">{error}</p>}

      {rows.length === 0 && <p className="text-sm text-text-muted pb-3">No finished days from Garmin yet.</p>}
      {rows.map((r) => (
        <DayRow key={r.date} row={r} good={r.logged && isOnTarget(r.deficit, target, intent)} onToggle={() => toggle(r)} />
      ))}
    </Card>
  );
}
