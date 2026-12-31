import { useState } from 'react';
import { CaretRightIcon, CheckIcon } from '@phosphor-icons/react';
import { GROUPS } from '../../utils/exerciseGroups';
import BottomSheet from '../ui/BottomSheet';
import Card from '../ui/Card';
import { shortDate } from './format';

const SHOWN = 3;

function Category({ label, items, onPick }) {
  const [open, setOpen] = useState(false);
  const extra = items.length - SHOWN;

  return (
    <div>
      <h3 className="font-sans text-[13px] font-semibold mb-0.5">{label} <span className="font-normal text-text-muted">{items.length}</span></h3>
      {(open ? items : items.slice(0, SHOWN)).map((pr) => (
        <button key={pr.name} type="button" onClick={() => onPick(pr)} aria-haspopup="dialog" className="w-full flex items-center justify-between gap-3 py-2 border-b border-border text-left">
          <span className="flex-1 min-w-0">
            <span className="block text-[13.5px] truncate">{pr.name}</span>
            <span className="block text-xs text-text-muted mt-px">{shortDate(pr.date)}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-serif text-base text-accent">{pr.weight} kg</span>
            {pr.estimatedOneRM && (
              <span className="block text-xs text-text-muted mt-px">est. 1-rep max {pr.estimatedOneRM.toFixed(0)} kg</span>
            )}
          </span>
          <CaretRightIcon size={14} className="shrink-0 text-text-muted" aria-hidden />
        </button>
      ))}
      {extra > 0 && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-h-11 text-[13px] font-semibold text-accent">
          {open ? 'Show fewer' : `Show ${extra} more`}
        </button>
      )}
    </div>
  );
}

function MoveSheet({ record, onMove, onClose }) {
  return (
    <BottomSheet title={`Move ${record.name}`} onClose={onClose}>
      <ul>
        {GROUPS.map(([id, label]) => {
          const current = record.category === id;
          return (
            <li key={id} className="border-b border-border last:border-0">
              <button type="button" aria-pressed={current} onClick={() => (current ? onClose() : onMove(record.name, id, label))} className="w-full min-h-12 flex items-center justify-between text-left text-sm">
                {label}{current && <CheckIcon size={18} className="text-accent" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}

// records: { [exercise]: { weight, date, estimatedOneRM, category } }
export default function Records({ records, onMove }) {
  const [picked, setPicked] = useState(null);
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

  const move = (...args) => {
    setPicked(null);
    onMove(...args);
  };
  return (
    <>
      <Card className="flex flex-col gap-4">
        {GROUPS.map(([id, label]) => {
          const items = all.filter((pr) => pr.category === id);
          return items.length > 0 && <Category key={id} label={label} items={items} onPick={setPicked} />;
        })}
      </Card>
      {picked && <MoveSheet record={picked} onMove={move} onClose={() => setPicked(null)} />}
    </>
  );
}
