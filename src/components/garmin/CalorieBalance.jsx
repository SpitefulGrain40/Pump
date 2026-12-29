import { format } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { dayBalance } from '../../utils/energy';

const kcal = (n) => Math.round(n).toLocaleString();

// Burned against eaten, shown inside the Food tab's Calories tile.
export default function CalorieBalance({ date, eaten }) {
  const { hasKey, data } = useGarmin();
  if (!hasKey) return null;

  const balance = dayBalance({
    days: data?.days ?? [],
    date: format(date, 'yyyy-MM-dd'),
    todayStr: format(new Date(), 'yyyy-MM-dd'),
    eaten,
  });

  return (
    <div className="mt-3 pt-2 border-t border-border text-xs text-text-muted space-y-0.5">
      {!balance && <p>No Garmin data for this day</p>}
      {balance && (
        <>
          <p>
            Burned <span className="text-text font-semibold">{kcal(balance.burned)}</span>
            {balance.state === 'today' && ' so far'}
            {balance.state === 'partial' && ' (part synced)'}
          </p>
          {balance.likely != null && <p>About {kcal(balance.likely)} by midnight</p>}
          {balance.deficit != null && (
            <p className={`text-sm font-semibold ${balance.deficit >= 0 ? 'text-accent' : 'text-warning'}`}>
              {kcal(Math.abs(balance.deficit))} {balance.deficit >= 0 ? 'deficit' : 'surplus'}
              {balance.state === 'today' && ' so far'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
