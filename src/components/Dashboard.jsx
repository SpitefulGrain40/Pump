import { useState } from 'react';
import { format } from 'date-fns';
import { DownloadSimpleIcon, PlusIcon, UserCircleIcon } from '@phosphor-icons/react';
import { useUserProfile } from '../hooks/useUserProfile';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { useWorkoutSchedule, useWorkoutLogs, useWorkoutTemplates } from '../hooks/useWorkoutLogs';
import { useWeightHistory } from '../hooks/useWeightHistory';
import { useMeasurementHistory } from '../hooks/useMeasurementHistory';
import { useWater } from '../hooks/useWater';
import { useCheckin } from '../hooks/useCheckin';
import { useBackup } from '../hooks/useSettings';
import { sessionTypeFor, startLabel } from '../utils/workoutSession';
import { getFirstSteps, isBackupDue } from '../utils/firstDays';
import { readSetupChat } from '../utils/setupChat';
import { resolveDaySchedule } from '../utils/schedule';
import MealLogger from './MealLogger';
import WorkoutLogger from './WorkoutLogger';
import GoalCard from './GoalCard';
import CheckinCard from './CheckinCard';
import TodayEnergyCard from './garmin/TodayEnergyCard';
import MealRow from './food/MealRow';
import WaterButtons from './food/WaterButtons';
import FirstSteps from './home/FirstSteps';
import TrainingToday from './home/TrainingToday';
import Banner from './ui/Banner';
import Button from './ui/Button';
import EmptyState from './ui/EmptyState';
import IntakePanel from './ui/IntakePanel';
import ScreenHeader from './ui/ScreenHeader';

function BackupReminder({ exportData, onClose }) {
  const backUp = () => {
    exportData();
    onClose();
  };

  return (
    <Banner
      icon={<DownloadSimpleIcon size={20} />}
      title="Weekly backup reminder"
      actions={(
        <>
          <Button size="sm" className="flex-1" onClick={backUp}>Back up</Button>
          <Button size="sm" variant="secondary" onClick={onClose}>Later</Button>
        </>
      )}
    >
      Keep your data safe. Nothing is stored anywhere but this phone.
    </Banner>
  );
}

export default function Dashboard({ onNavigate, onOpenCoach }) {
  const { profile, getCalorieTarget, getProteinTarget } = useUserProfile();
  const { getTodaysTotals, getTodaysMeals, removeMeal, meals } = useNutritionLogs();
  const { schedule } = useWorkoutSchedule();
  // User/Coach-customised templates first, defaults as fallback (same as Schedule).
  const { getTemplate } = useWorkoutTemplates();
  const { getTodaysWorkout, getAllPRs, logs: workoutLogs } = useWorkoutLogs();
  const { entries: weightHistory } = useWeightHistory();
  const { entries: measurementHistory } = useMeasurementHistory();
  const water = useWater(format(new Date(), 'yyyy-MM-dd'));
  const { exportData, lastBackup } = useBackup();
  const { active: checkinActive } = useCheckin();
  const [backupDismissed, setBackupDismissed] = useState(false);
  const [showMealLogger, setShowMealLogger] = useState(false);
  const [activeWorkout, setActiveWorkout] = useState(null);

  const dateText = format(new Date(), 'EEEE d MMMM');

  if (!profile.onboardingComplete) {
    return (
      <div className="px-5 pt-4">
        <ScreenHeader title="Satis" subtitle={dateText} />
        <UserCircleIcon size={48} className="mx-auto mt-12 text-accent" />
        <EmptyState title="Welcome to Satis!" action={<Button onClick={() => onNavigate('coach')}>Start setup with Coach</Button>}>
          Let's set up your fitness profile so I can help you reach your goals.
        </EmptyState>
      </div>
    );
  }

  const totals = getTodaysTotals();
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  // Explicit override wins, else the day generated from the training cycle.
  const today = resolveDaySchedule(profile, schedule, todayStr);
  const calorieTarget = today?.calories || getCalorieTarget() || 2300;
  const proteinTarget = today?.protein || getProteinTarget() || 180;

  // One notice at a time, so today stays near the top. A check-in under way comes first.
  const firstSteps = getFirstSteps({ profile, meals, schedule, workoutLogs });
  const showBackup = !backupDismissed && isBackupDue({ profile, meals, workoutLogs, lastBackup });
  const openFirstStep = {
    goal: () => onNavigate('settings'),
    meal: () => setShowMealLogger(true),
    // Coach may still be asking about training days
    workout: () => (readSetupChat() ? onOpenCoach() : onNavigate('schedule')),
  };
  let notice = <CheckinCard onOpenCoach={onOpenCoach} />;
  if (!checkinActive && firstSteps) notice = <FirstSteps steps={firstSteps} onOpen={(id) => openFirstStep[id]()} />;
  else if (!checkinActive && showBackup) notice = <BackupReminder exportData={exportData} onClose={() => setBackupDismissed(true)} />;

  return (
    <div className="px-5 pt-4 pb-20 space-y-3.5">
      <ScreenHeader title={profile.name ? `Hey, ${profile.name.split(' ')[0]}` : 'Satis'} subtitle={dateText} />

      {notice}
      <GoalCard profile={profile} data={{ weightHistory, measurementHistory, prs: getAllPRs() }} />

      <IntakePanel
        items={[
          { label: 'Calories', value: Math.round(totals.calories), goal: calorieTarget, metric: 'ceiling', color: 'honey' },
          { label: 'Protein', value: Math.round(totals.protein), goal: proteinTarget, unit: 'g', color: 'clay' },
          { label: 'Water', value: water.litres, goal: water.goal, unit: 'L', color: 'slate' },
        ]}
      >
        <div className="mt-5 pt-4 border-t border-border space-y-2">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-xs text-text">Water</span>
            <WaterButtons water={water} />
          </div>
          {getTodaysMeals().map((meal) => <MealRow key={meal.id} meal={meal} onDelete={() => removeMeal(meal.id)} />)}
          <button
            type="button"
            onClick={() => setShowMealLogger(true)}
            className="mt-2 w-full min-h-11 flex items-center justify-center gap-2 border border-dashed border-border-strong rounded-xl text-[13px] font-semibold text-accent"
          >
            <PlusIcon size={16} />Log a meal
          </button>
        </div>
      </IntakePanel>

      {/* Only with a Garmin key */}
      <TodayEnergyCard />

      <TrainingToday
        day={today}
        getTemplate={getTemplate}
        done={!!getTodaysWorkout()?.completedAt}
        startText={startLabel(todayStr, sessionTypeFor(today))}
        onStart={(workout) => setActiveWorkout({ ...workout, date: todayStr, sessionType: sessionTypeFor(today) })}
        onOpenSchedule={() => onNavigate('schedule')}
      />

      {showMealLogger && <MealLogger onClose={() => setShowMealLogger(false)} />}
      {activeWorkout && (
        <WorkoutLogger workout={activeWorkout} onClose={() => setActiveWorkout(null)} onOpenCoach={onOpenCoach} />
      )}
    </div>
  );
}
