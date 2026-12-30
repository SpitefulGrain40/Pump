import { useState } from 'react';
import { format } from 'date-fns';
import { CalendarCheckIcon } from '@phosphor-icons/react';
import { useCheckin } from '../hooks/useCheckin';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { isCheckinDue, CHECKIN_REQUEST } from '../utils/checkin';

export default function CheckinCard({ onOpenCoach }) {
  const { state, active, start, snooze } = useCheckin();
  const { meals } = useNutritionLogs();
  const [now] = useState(() => Date.now());

  const loggedDays = new Set(meals.map((m) => format(new Date(m.timestamp), 'yyyy-MM-dd'))).size;
  const due = isCheckinDue(state, now, loggedDays);
  if (!onOpenCoach || (!due && !active)) return null;

  const open = () => {
    if (!active) {
      start();
      localStorage.setItem('pump-pending-coach-prompt', CHECKIN_REQUEST);
    }
    onOpenCoach();
  };

  return (
    <div className="bg-surface rounded-xl p-4 border border-accent/40">
      <div className="flex items-center gap-2 mb-1">
        <CalendarCheckIcon size={20} className="text-accent" />
        <span className="font-medium">{active ? 'Goal check-in in progress' : 'Goal check-in due'}</span>
      </div>
      <p className="text-sm text-text-muted mb-3">
        Coach reviews your last two weeks and suggests changes. Nothing changes unless you apply it.
      </p>
      <div className="flex gap-2">
        <button onClick={open} className="flex-1 bg-accent text-bg py-2 rounded-lg font-medium">
          {active ? 'Continue' : 'Start'}
        </button>
        {!active && (
          <button onClick={snooze} className="px-4 py-2 rounded-lg bg-surface-light text-text-muted text-sm">
            Later
          </button>
        )}
      </div>
    </div>
  );
}
