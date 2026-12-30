import { useState } from 'react';
import { addDays, format, getDay, nextMonday } from 'date-fns';
import { BellIcon, MagicWandIcon } from '@phosphor-icons/react';
import { hasCycleTemplate } from '../../utils/schedule';
import Banner from '../ui/Banner';
import Button from '../ui/Button';

const SNOOZE_KEY = 'pump-planning-snoozed';

// Friday to Sunday, when next week is empty. A training cycle fills every week by itself.
function isDue(profile, schedule, now) {
  if (hasCycleTemplate(profile) || ![5, 6, 0].includes(getDay(now))) return false;
  const snoozedUntil = localStorage.getItem(SNOOZE_KEY);
  if (snoozedUntil && new Date(snoozedUntil) > now) return false;
  const monday = nextMonday(now);
  return ![0, 1, 2, 3, 4, 5, 6].some((i) => schedule[format(addDays(monday, i), 'yyyy-MM-dd')]);
}

export default function PlanningBanner({ profile, schedule, getWeekType, onAskCoach }) {
  const [now] = useState(() => new Date());
  const [hidden, setHidden] = useState(false);
  if (hidden || !isDue(profile, schedule, now)) return null;

  const monday = nextMonday(now);
  const snooze = (until) => {
    localStorage.setItem(SNOOZE_KEY, until.toISOString());
    setHidden(true);
  };
  const askCoach = () => {
    localStorage.setItem(
      'pump-pending-coach-prompt',
      `Plan my schedule for the next two weeks (${format(monday, 'MMM d')} - ${format(addDays(monday, 13), 'MMM d')}). Next week is Week ${getWeekType(monday)}.`,
    );
    setHidden(true);
    onAskCoach();
  };

  return (
    <Banner
      icon={<MagicWandIcon size={20} />}
      title="Next week isn't planned yet"
      onDismiss={() => snooze(monday)}
      actions={(
        <>
          <Button size="sm" className="flex-1" onClick={askCoach}><MagicWandIcon size={16} />Ask Coach</Button>
          <Button size="sm" variant="secondary" onClick={() => snooze(addDays(new Date(), 1))}><BellIcon size={16} />24h</Button>
        </>
      )}
    >
      Let Coach set up your Week {getWeekType(monday)} schedule?
    </Banner>
  );
}
