import { format, parseISO } from 'date-fns';
import { TrashIcon } from '@phosphor-icons/react';
import { round1 } from '../../utils/foodLibrary';
import Card from '../ui/Card';

export default function MealCard({ meal, onDelete }) {
  return (
    <Card>
      <div className="flex items-center justify-between -mt-3 mb-1">
        <span className="text-[11.5px] text-text-muted">{format(parseISO(meal.timestamp), 'h:mm a')}</span>
        <button type="button" onClick={onDelete} aria-label="Delete meal" className="w-11 h-11 -mr-3 flex items-center justify-center text-text-muted"><TrashIcon size={18} /></button>
      </div>
      <ul className="space-y-1.5 text-[13px]">
        {meal.items?.map((item, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="truncate">{item.name}</span>
            <span className="text-text-muted whitespace-nowrap tabular-nums">{round1(item.calories)} · {round1(item.protein)}g</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 pt-3 border-t border-border flex justify-between text-[13px]">
        <span className="text-xs font-semibold text-text-muted">Total</span>
        <span className="text-text-strong">
          <span className="font-serif">{round1(meal.totals?.calories).toLocaleString('en-GB')}</span> kcal · <span className="font-serif">{round1(meal.totals?.protein)}</span>g protein
        </span>
      </div>
    </Card>
  );
}
