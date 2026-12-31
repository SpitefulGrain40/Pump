import { format, parseISO } from 'date-fns';
import { BowlFoodIcon, TrashIcon } from '@phosphor-icons/react';

export default function MealRow({ meal, onDelete }) {
  const name = meal.items?.map((i) => i.name).join(', ') || 'Meal';
  return (
    <div className="flex items-center gap-3">
      <span className="w-[34px] h-[34px] shrink-0 rounded-[10px] bg-surface text-accent flex items-center justify-center"><BowlFoodIcon size={18} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13.5px] text-text-strong truncate">{name}</span>
        <span className="block text-[11.5px] text-text-muted">{format(parseISO(meal.timestamp), 'HH:mm')}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-serif text-sm">{Math.round(meal.totals?.calories || 0).toLocaleString('en-GB')}</span>
        <span className="block text-[10.5px] text-text-muted">{Math.round(meal.totals?.protein || 0)}g P</span>
      </span>
      <button type="button" onClick={onDelete} aria-label={`Delete ${name}`} className="w-11 h-11 -mx-2.5 shrink-0 flex items-center justify-center text-text-muted">
        <TrashIcon size={16} />
      </button>
    </div>
  );
}
