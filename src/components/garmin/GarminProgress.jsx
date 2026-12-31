import { format, isToday } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import SectionHeader from '../progress/SectionHeader';
import WeekEnergyCard from './WeekEnergyCard';
import TrainingCard from './TrainingCard';

const syncedText = (at) => {
  if (!at) return 'Not synced yet';
  return isToday(at) ? `Synced at ${format(at, 'HH:mm')}` : `Synced ${format(at, 'd MMM, HH:mm')}`;
};

// Without a Garmin key there is still the training you logged yourself.
export default function GarminProgress({ expanded, onToggle }) {
  const { data, hasKey } = useGarmin();
  if (!hasKey) {
    return (
      <>
        <SectionHeader title="Training" question="What have I done?" expanded={expanded} onToggle={onToggle}>
          <p>Every workout you've finished in Satis in the last 14 days. Tap one to see your sets.</p>
          <p>Connect Garmin in Settings to add time, calories and heart rate from your watch.</p>
        </SectionHeader>
        {expanded && <TrainingCard />}
      </>
    );
  }
  return (
    <>
      <SectionHeader title="From your Garmin" question={syncedText(data?.fetchedAt)} expanded={expanded} onToggle={onToggle}>
        <p>Energy balance is the calories your watch says you burned, minus the food you logged. Only full, finished days are listed. A day with less than half your calorie target logged is left out of the average, unless you tap to count it.</p>
        <p>Training joins each strength session on your watch to the workout you logged that day. Time, calories and heart rate come from the watch, and sets from your log. Tap a session to see them.</p>
        <p>A workout with no matching watch session is marked “from your log”.</p>
      </SectionHeader>
      {expanded && (
        <div className="space-y-3.5">
          <WeekEnergyCard />
          <TrainingCard />
        </div>
      )}
    </>
  );
}
