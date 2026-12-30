import { format, isToday } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import SectionHeader from '../progress/SectionHeader';
import WeekEnergyCard from './WeekEnergyCard';
import TrainingCard from './TrainingCard';

const syncedText = (at) => {
  if (!at) return 'Not synced yet';
  return isToday(at) ? `Synced at ${format(at, 'HH:mm')}` : `Synced ${format(at, 'd MMM, HH:mm')}`;
};

// Shown on Progress only when a Garmin key is saved.
export default function GarminProgress() {
  const { data } = useGarmin();
  return (
    <>
      <SectionHeader title="From your Garmin" question={syncedText(data?.fetchedAt)} />
      <div className="space-y-3.5">
        <WeekEnergyCard />
        <TrainingCard />
      </div>
    </>
  );
}
