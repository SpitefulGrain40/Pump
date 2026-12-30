import { useState } from 'react';
import { format } from 'date-fns';
import { CalendarCheckIcon } from '@phosphor-icons/react';
import { useCheckin } from '../hooks/useCheckin';
import Banner from './ui/Banner';
import Button from './ui/Button';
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
    <Banner
      icon={<CalendarCheckIcon size={20} />}
      title={active ? 'Goal check-in in progress' : 'Goal check-in due'}
      actions={(
        <>
          <Button size="sm" className="flex-1" onClick={open}>{active ? 'Continue' : 'Start'}</Button>
          {!active && <Button size="sm" variant="secondary" onClick={snooze}>Later</Button>}
        </>
      )}
    >
      Coach reviews your last two weeks and suggests changes. Nothing changes unless you apply it.
    </Banner>
  );
}
