import { useGarmin } from '../../hooks/useGarmin';
import WeekEnergyCard from './WeekEnergyCard';
import TrainingCard from './TrainingCard';

export default function GarminProgress() {
  const { hasKey } = useGarmin();
  if (!hasKey) return null;

  return (
    <section className="space-y-3">
      <h2 className="font-sans text-sm font-semibold text-text-muted uppercase tracking-wider">Garmin</h2>
      <WeekEnergyCard />
      <TrainingCard />
    </section>
  );
}
