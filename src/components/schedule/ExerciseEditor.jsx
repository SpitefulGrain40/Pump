import { useEffect, useRef, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { tidyExercises } from '../../utils/dayExercises';
import { hideToast, showToast } from '../../utils/toast';
import Button from '../ui/Button';

const FIELD = 'h-11 w-full min-w-0 px-2 bg-bg border border-border-strong rounded-[10px] text-sm text-text-strong placeholder:text-text-dim focus:outline-none focus:border-accent';
const SQUARE = 'w-10 h-11 shrink-0 flex items-center justify-center rounded-[10px] bg-surface-light border border-border text-text disabled:opacity-35';

const withIds = (exercises) => exercises.map((ex, id) => ({ ...ex, id }));

// Change, add, reorder and remove exercises. Nothing is kept until one of the
// two save buttons says whether it is for this day or for every such session.
export default function ExerciseEditor({ exercises, sessionName, onSave, onCancel }) {
  const [rows, setRows] = useState(() => withIds(exercises.length > 0 ? exercises : [{ name: '', sets: 3, reps: 10, weight: '' }]));
  const nextId = useRef(rows.length);
  const undoToast = useRef(null);
  useEffect(() => () => hideToast(undoToast.current), []);

  const edit = (id, field) => (e) => setRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: e.target.value } : row)));
  const move = (from, by) => setRows((prev) => {
    const next = [...prev];
    [next[from], next[from + by]] = [next[from + by], next[from]];
    return next;
  });
  const add = () => setRows((prev) => [...prev, { id: nextId.current++, name: '', sets: 3, reps: 10, weight: '' }]);
  const remove = (index) => {
    const row = rows[index];
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    undoToast.current = showToast('Exercise removed', { onUndo: () => setRows((prev) => prev.toSpliced(index, 0, row)) });
  };

  const tidy = tidyExercises(rows);
  // Swiping inside a box shouldn't move the Day view on to another day
  const stop = (e) => e.stopPropagation();

  return (
    <div onTouchStart={stop} onTouchEnd={stop}>
      <ul className="space-y-3">
        {rows.map((row, index) => {
          const name = row.name.trim() || `exercise ${index + 1}`;
          return (
            <li key={row.id} className="pb-3 border-b border-border space-y-1.5">
              <input
                type="text" aria-label={`Exercise ${index + 1} name`} placeholder="Exercise name" value={row.name}
                onChange={edit(row.id, 'name')} autoFocus={row.name === ''} className={FIELD}
              />
              <div className="flex items-end gap-1.5">
                {[['sets', 'Sets', 'numeric'], ['reps', 'Reps', undefined], ['weight', 'kg', 'decimal']].map(([field, label, inputMode]) => (
                  <label key={field} className="flex-1 min-w-0">
                    <span className="block mb-1 text-[11px] text-text-muted">{label}</span>
                    <input
                      type="text" inputMode={inputMode} aria-label={`${label}, ${name}`} value={row[field] || ''} placeholder={field === 'weight' ? '–' : ''}
                      onChange={edit(row.id, field)} className={`${FIELD} text-center`}
                    />
                  </label>
                ))}
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${name} up`} className={SQUARE}><ArrowUpIcon size={16} /></button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label={`Move ${name} down`} className={SQUARE}><ArrowDownIcon size={16} /></button>
                <button type="button" onClick={() => remove(index)} aria-label={`Remove ${name}`} className={SQUARE}><TrashIcon size={16} /></button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={add} className="min-h-11 flex items-center gap-1.5 text-[13px] font-semibold text-accent"><PlusIcon size={16} />Add exercise</button>

      <div className="mt-2 pt-3 border-t border-border">
        <p className="mb-2 text-[13px] text-text">Use these exercises for</p>
        <div className="flex gap-2.5">
          <Button className="flex-1" disabled={tidy.length === 0} onClick={() => onSave(tidy, false)}>Just this day</Button>
          <Button variant="secondary" className="flex-1" disabled={tidy.length === 0} onClick={() => onSave(tidy, true)}>Every {sessionName}</Button>
        </div>
        <button type="button" onClick={onCancel} className="w-full min-h-11 text-[13px] text-text-muted">Cancel</button>
      </div>
    </div>
  );
}
