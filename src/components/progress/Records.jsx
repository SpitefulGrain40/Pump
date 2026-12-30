import { useState } from 'react';
import Card from '../ui/Card';
import { shortDate } from './format';

const CATEGORIES = [['push', 'Push'], ['pull', 'Pull'], ['legs', 'Legs'], ['core', 'Core'], ['cardio', 'Cardio'], ['other', 'Other']];
const SHOWN = 3;

function Category({ label, items }) {
  const [open, setOpen] = useState(false);
  const extra = items.length - SHOWN;

  return (
    <div>
      <h3 className="font-sans text-[13px] font-semibold mb-0.5">{label} <span className="font-normal text-text-muted">{items.length}</span></h3>
      {(open ? items : items.slice(0, SHOWN)).map((pr) => (
        <div key={pr.name} className="flex items-center justify-between gap-3 py-2 border-b border-border">
          <span className="min-w-0">
            <span className="block text-[13.5px] truncate">{pr.name}</span>
            <span className="block text-xs text-text-muted mt-px">{shortDate(pr.date)}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-serif text-base text-accent">{pr.weight} kg</span>
            {pr.estimatedOneRM && (
              <span className="block text-xs text-text-muted mt-px">est. 1-rep max {pr.estimatedOneRM.toFixed(0)} kg</span>
            )}
          </span>
        </div>
      ))}
      {extra > 0 && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="pt-3 pb-1 text-[13px] font-semibold text-accent">
          {open ? 'Show fewer' : `Show ${extra} more`}
        </button>
      )}
    </div>
  );
}

// records: { [exercise]: { weight, date, estimatedOneRM, category } }
export default function Records({ records }) {
  const all = Object.entries(records)
    .map(([name, pr]) => ({ name, ...pr }))
    .sort((a, b) => b.weight - a.weight);

  if (all.length === 0) {
    return (
      <Card>
        <p className="text-sm text-text-muted text-center py-4">No records yet — complete a workout to see your PRs here.</p>
      </Card>
    );
  }

  const known = new Set(CATEGORIES.map(([id]) => id));
  const categoryOf = (pr) => (known.has(pr.category) ? pr.category : 'other');
  return (
    <Card className="flex flex-col gap-4">
      {CATEGORIES.map(([id, label]) => {
        const items = all.filter((pr) => categoryOf(pr) === id);
        return items.length > 0 && <Category key={id} label={label} items={items} />;
      })}
    </Card>
  );
}
