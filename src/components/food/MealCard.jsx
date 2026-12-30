import { format, parseISO } from 'date-fns';
import { TrashIcon } from '@phosphor-icons/react';
import Card from '../ui/Card';

const number = (n) => Math.round(n || 0).toLocaleString('en-GB');

export default function MealCard({ meal, onDelete }) {
  // With one item, a total would only repeat it
  const single = meal.items?.length === 1;
  const totals = (
    <span className="text-text-strong whitespace-nowrap">
      <span className="font-serif">{number(meal.totals?.calories)}</span> kcal · <span className="font-serif">{number(meal.totals?.protein)}</span>g protein
    </span>
  );

  return (
    <Card>
      <div className="flex items-center justify-between -mt-3 mb-1">
        <span className="text-[11.5px] text-text-muted">{format(parseISO(meal.timestamp), 'HH:mm')}</span>
        <button type="button" onClick={onDelete} aria-label="Delete meal" className="w-11 h-11 -mr-3 flex items-center justify-center text-text-muted"><TrashIcon size={18} /></button>
      </div>
      <ul className="space-y-1.5 text-[13px]">
        {meal.items?.map((item, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="truncate">{item.name}</span>
            {single ? totals : <span className="text-text-muted whitespace-nowrap tabular-nums">{number(item.calories)} · {number(item.protein)}g</span>}
          </li>
        ))}
      </ul>
      {!single && (
        <div className="mt-3 pt-3 border-t border-border flex justify-between text-[13px]">
          <span className="text-xs font-semibold text-text-muted">Total</span>
          {totals}
        </div>
      )}
    </Card>
  );
}
