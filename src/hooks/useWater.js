import { useLocalStorage } from './useLocalStorage';
import { useUserProfile } from './useUserProfile';
import { litres, waterGoal } from '../utils/water';

// Water drunk on one day ('yyyy-MM-dd'). Saved as the list of drinks, in ml, so
// the last one can be taken off again.
export function useWater(dateStr) {
  const { profile } = useUserProfile();
  const [log, setLog] = useLocalStorage('pump-water-logs', {});
  const drinks = log[dateStr] ?? [];
  const change = (update) => setLog((prev) => ({ ...prev, [dateStr]: update(prev[dateStr] ?? []) }));

  return {
    litres: litres(drinks),
    goal: waterGoal(profile),
    canUndo: drinks.length > 0,
    add: (ml) => change((day) => [...day, ml]),
    undo: () => change((day) => day.slice(0, -1)),
  };
}
