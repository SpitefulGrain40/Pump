import { Fragment } from 'react';
import { format } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useUserProfile } from '../../hooks/useUserProfile';
import { dayBalance, deficitTargetFor, isOnTarget } from '../../utils/energy';

const kcal = (n) => Math.round(n).toLocaleString('en-GB');

// Burned against eaten, a line in the Food tab's totals card. Judged by the same
// rules as the week view on Progress.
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

  const facts = balance && [
    <>Burned <span className="text-text">{kcal(balance.burned)}</span>{balance.state === 'today' ? ' so far' : ' kcal'}</>,
    balance.likely != null && `~${kcal(balance.likely)} by midnight`,
    balance.state === 'partial' && 'part synced',
    balance.partLogged && 'food part logged?',
  ].filter(Boolean);

  // Today gets no verdict: burn builds up evenly but food arrives in meals.
  let verdict = null;
  if (difference != null) {
    const amount = kcal(Math.abs(difference));
    if (balance.state === 'today') {
      verdict = `${amount} ${difference >= 0 ? 'under' : 'over'} burn`;
    } else {
      const good = isOnTarget(difference, deficitTargetFor(profile), profile.goal?.intent);
      verdict = <span className={`font-semibold ${good ? 'text-success' : 'text-warning'}`}>{amount} {difference >= 0 ? 'deficit' : 'surplus'}</span>;
    }
  }

  return (
    <div className="pt-3 border-t border-border flex justify-between gap-3 text-[11.5px] text-text-muted">
      <span>{facts ? facts.map((fact, n) => <Fragment key={n}>{n > 0 && ' · '}{fact}</Fragment>) : 'No Garmin data yet'}</span>
      {verdict && <span className="whitespace-nowrap">{verdict}</span>}
    </div>
  );
}
