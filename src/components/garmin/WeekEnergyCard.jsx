import { format, parseISO } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useNutritionLogs } from '../../hooks/useNutritionLogs';
import { useUserProfile } from '../../hooks/useUserProfile';
import { weekSummary, deficitTargetFor, isOnTarget } from '../../utils/energy';

const kcal = (n) => Math.round(n).toLocaleString();
// A negative deficit is a surplus: say so rather than showing a minus sign.
const balance = (n) => (n < 0 ? `${kcal(-n)} surplus` : `${kcal(n)} deficit`);

export default function WeekEnergyCard() {
  const { data, error } = useGarmin();
  const { getDailyTotals } = useNutritionLogs();
  const { profile } = useUserProfile();
  const [excluded, setExcluded] = useLocalStorage('pump-energy-excluded', []);

  const intent = profile.goal?.intent;
  const target = deficitTargetFor(profile);
  const { rows, average, counted } = weekSummary({
    days: data?.days ?? [],
    todayStr: format(new Date(), 'yyyy-MM-dd'),
    eatenFor: (date) => getDailyTotals(parseISO(date)).calories,
    excluded,
  });

  const toggle = (date) =>
    setExcluded((list) => (list.includes(date) ? list.filter((d) => d !== date) : [...list, date]));

  return (
    <div className="bg-surface-light rounded-xl p-4">
      <h3 className="font-medium mb-1">Energy: last 7 finished days</h3>
      <p className="text-xs text-text-muted mb-3">Target: {balance(target)} a day. Tap a day to leave it out.</p>

      {rows.length === 0 && <p className="text-sm text-text-muted">No finished days from Garmin yet.</p>}
      {rows.map((r) => (
        <button
          key={r.date}
          onClick={() => r.logged && toggle(r.date)}
          className={`w-full flex items-center justify-between gap-2 py-2 border-b border-border last:border-0 text-left ${r.excluded ? 'opacity-40' : ''}`}
        >
          <span className="text-sm w-16 shrink-0">{format(parseISO(r.date), 'EEE d')}</span>
          <span className="text-xs text-text-muted flex-1">
            {kcal(r.burned)} burned · {r.logged ? `${kcal(r.eaten)} eaten` : 'no food logged'}
          </span>
          {r.logged && (
            <span className={`text-sm font-medium ${isOnTarget(r.deficit, target, intent) ? 'text-accent' : 'text-warning'}`}>
              {r.deficit < 0 ? `+${kcal(-r.deficit)}` : `−${kcal(r.deficit)}`}
            </span>
          )}
        </button>
      ))}

      {average != null && (
        <p className={`text-sm font-semibold mt-3 ${isOnTarget(average, target, intent) ? 'text-accent' : 'text-warning'}`}>
          Average: {balance(average)} over {counted} day{counted === 1 ? '' : 's'}
        </p>
      )}
      {error && <p className="text-xs text-warning mt-2">{error}</p>}
    </div>
  );
}
