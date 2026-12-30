import { useState } from 'react';
import { CaretLeftIcon, CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { format, addDays, isPast, isToday } from 'date-fns';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { useWater } from '../hooks/useWater';
import { useUserProfile } from '../hooks/useUserProfile';
import { useWorkoutSchedule } from '../hooks/useWorkoutLogs';
import { resolveDaySchedule } from '../utils/schedule';
import MealLogger from './MealLogger';
import CalorieBalance from './garmin/CalorieBalance';
import MealCard from './food/MealCard';
import WaterButtons from './food/WaterButtons';
import Button from './ui/Button';
import Card from './ui/Card';
import CountUp from './ui/CountUp';
import EmptyState from './ui/EmptyState';
import ProgressBar from './ui/ProgressBar';
import ScreenHeader from './ui/ScreenHeader';

const number = (n) => Math.round(n).toLocaleString('en-GB');

function Total({ label, color, value, target, metric, unit = '', left }) {
  const difference = target - value;
  const remaining = difference >= 0 ? `${number(difference)}${unit} ${left}` : `${number(-difference)}${unit} over`;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <span className={`text-[10px] font-bold uppercase tracking-[1.5px] ${color === 'honey' ? 'text-warning' : 'text-clay'}`}>{label}</span>
        <span className="text-[13px] text-text-muted">
          <span className="font-serif text-[17px] text-text-strong"><CountUp value={Math.round(value)} /></span> / {number(target)}{unit} · {remaining}
        </span>
      </div>
      <ProgressBar label={label} color={color} value={value} target={target} metric={metric} />
    </div>
  );
}

export default function Nutrition() {
  const { getMealsForDate, getDailyTotals, getWeeklyAverage, removeMeal } = useNutritionLogs();
  const { profile, getCalorieTarget, getProteinTarget } = useUserProfile();
  const { schedule } = useWorkoutSchedule();
  const [date, setDate] = useState(() => new Date());
  const [showMealLogger, setShowMealLogger] = useState(false);

  const today = isToday(date);
  const water = useWater(format(date, 'yyyy-MM-dd'));
  // The day's own targets, worked out the same way as on Home
  const day = resolveDaySchedule(profile, schedule, format(date, 'yyyy-MM-dd'));
  const calorieTarget = day?.calories || getCalorieTarget() || 2300;
  const proteinTarget = day?.protein || getProteinTarget() || 180;

  const meals = getMealsForDate(date);
  const totals = getDailyTotals(date);
  const average = getWeeklyAverage();
  const arrow = 'w-11 h-11 flex items-center justify-center text-text-muted';

  return (
    <div className="px-5 pt-4 pb-20">
      <ScreenHeader
        title="Nutrition"
        subtitle="Your day, meal by meal"
        action={<Button className="rounded-full!" onClick={() => setShowMealLogger(true)}><PlusIcon size={16} />Log meal</Button>}
      />

      <div className="flex items-center justify-between my-2 -mx-3">
        <button type="button" onClick={() => setDate((d) => addDays(d, -1))} aria-label="Previous day" className={arrow}><CaretLeftIcon size={18} /></button>
        <button type="button" onClick={() => setDate(new Date())} title="Back to today" className="min-h-11 px-3 flex items-baseline gap-2 self-center content-center flex-wrap justify-center">
          <span className="text-sm font-semibold text-text-strong">{today ? 'Today' : format(date, 'EEEE')}</span>
          <span className="text-xs text-text-muted">{format(date, today ? 'EEE d MMM' : 'd MMM yyyy')}</span>
        </button>
        <button type="button" onClick={() => setDate((d) => addDays(d, 1))} aria-label="Next day" className={arrow}><CaretRightIcon size={18} /></button>
      </div>

      {/* Keyed by day, so a goal reached on another day doesn't look newly reached */}
      <Card key={date.toDateString()} className="space-y-4">
        <Total label="Calories" color="honey" metric="ceiling" value={totals.calories} target={calorieTarget} left="left" />
        <Total label="Protein" color="clay" metric="floor" unit="g" value={totals.protein} target={proteinTarget} left="to go" />
        {(today || isPast(date)) && (
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-info">Water</span>
              <span className="text-[13px] text-text-muted">
                <span className="font-serif text-[17px] text-text-strong"><CountUp value={water.litres} /></span> / {water.goal} L
              </span>
            </div>
            <ProgressBar label="Water" color="slate" value={water.litres} target={water.goal} />
            <div className="mt-3 flex justify-end"><WaterButtons water={water} /></div>
          </div>
        )}
        <CalorieBalance date={date} eaten={totals.calories} />
        {average.daysTracked > 0 && (
          <div className="pt-3 border-t border-border flex justify-between gap-3 text-[11.5px] text-text-muted">
            <span>7-day avg · <span className="text-text">{number(average.calories)}</span> kcal · <span className="text-text">{average.protein}</span>g protein</span>
            <span className="whitespace-nowrap">{average.daysTracked} day{average.daysTracked === 1 ? '' : 's'} tracked</span>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between mt-5 mb-3">
        <h2 className="satis-eyebrow font-sans">{today ? "Today's" : format(date, 'd MMM')} meals</h2>
        {meals.length > 0 && <span className="text-xs text-text-muted">{meals.length} logged</span>}
      </div>
      {meals.length > 0 ? (
        <div className="space-y-3">
          {meals.map((meal) => <MealCard key={meal.id} meal={meal} onDelete={() => removeMeal(meal.id)} />)}
        </div>
      ) : (
        <EmptyState title="No meals logged">{today && 'Tap “Log meal” to add your first.'}</EmptyState>
      )}

      {showMealLogger && <MealLogger onClose={() => setShowMealLogger(false)} />}
    </div>
  );
}
