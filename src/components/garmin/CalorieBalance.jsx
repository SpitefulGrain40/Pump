import { format } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useUserProfile } from '../../hooks/useUserProfile';
import { dayBalance, deficitTargetFor, isOnTarget } from '../../utils/energy';

const kcal = (n) => Math.round(n).toLocaleString();

// Burned against eaten, shown inside the Food tab's Calories tile. Judged by the
// same rules as the week view on Progress.
export default function CalorieBalance({ date, eaten }) {
  const { hasKey, data } = useGarmin();
  const { profile, getCalorieTarget } = useUserProfile();
  const [overrides] = useLocalStorage('pump-energy-overrides', {});

  const dateStr = format(date, 'yyyy-MM-dd');
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  if (!hasKey || dateStr > todayStr) return null;

  const balance = dayBalance({
    days: data?.days ?? [],
    date: dateStr,
    todayStr,
    eaten,
    overrides,
    minEaten: (getCalorieTarget() || 2000) / 2,
  });
  const difference = balance?.difference;

  // Today gets no verdict: burn builds up evenly but food arrives in meals.
  let verdict = null;
  if (difference != null) {
    const amount = kcal(Math.abs(difference));
    if (balance.state === 'today') {
      verdict = <p>{amount} {difference >= 0 ? 'under' : 'over'} burn so far</p>;
    } else {
      const good = isOnTarget(difference, deficitTargetFor(profile), profile.goal?.intent);
      verdict = (
        <p className={`text-sm font-semibold ${good ? 'text-success' : 'text-warning'}`}>
          {amount} {difference >= 0 ? 'deficit' : 'surplus'}
        </p>
      );
    }
  }

  return (
    <div className="mt-3 pt-2 border-t border-border text-xs text-text-muted space-y-0.5">
      {!balance && <p>No Garmin data yet</p>}
      {balance && (
        <>
          <p>
            Burned <span className="text-text font-semibold">{kcal(balance.burned)}</span>
            {balance.state === 'today' && ' so far'}
          </p>
          {balance.likely != null && <p>~{kcal(balance.likely)} by midnight</p>}
          {balance.state === 'partial' && <p>Part synced</p>}
          {balance.partLogged && <p>Food part logged?</p>}
          {verdict}
        </>
      )}
    </div>
  );
}
