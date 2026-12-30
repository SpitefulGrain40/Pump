import { useState } from 'react';
import { CheckIcon, PencilSimpleLineIcon, PlayIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { getActivity } from '../../utils/activities';
import { sessionTemplate } from '../../utils/dayExercises';
import Button from '../ui/Button';
import ExerciseEditor from './ExerciseEditor';
import { usePop } from '../ui/usePop';

const amount = (ex) => [`${ex.sets} × ${ex.reps}`, ex.weight > 0 && `${ex.weight} kg`].filter(Boolean).join(' · ');

function EveningExtra({ evening }) {
  const list = evening.exercises ?? [];
  return (
    <div className="pt-3 border-t border-border">
      <div className="satis-eyebrow mb-1.5">Evening: {evening.name} ({evening.duration} min)</div>
      {list[0]?.name
        ? list.map((ex) => <p key={ex.name}>{ex.name} {ex.sets} × {ex.reps}{ex.notes && ` · ${ex.notes}`}</p>)
        : <p>{list.join(', ')}</p>}
    </div>
  );
}

// Days off have no exercises to change
const OFF = ['rest', 'family'];

function Plan({ template, done, onEdit }) {
  return (
    <div className="mt-3.5 space-y-3 text-[12.5px] leading-normal text-text-muted">
      {template.warmup?.length > 0 && <p><span className="font-semibold text-text">Warm-up:</span> {template.warmup.join(', ')}</p>}
      {template.exercises?.length > 0 && (
        <div>
          <div className="flex items-center justify-between">
            <div className="satis-eyebrow">Exercises</div>
            {onEdit && (
              <button type="button" onClick={onEdit} aria-label="Edit exercises" className="h-11 pl-3 flex items-center">
                <span className="px-3 py-1 rounded-full border border-(--satis-border-forest) text-[11.5px] font-bold text-accent">Edit</span>
              </button>
            )}
          </div>
          <ul className={done ? 'line-through' : 'text-text'}>
            {template.exercises.map((ex) => (
              <li key={ex.name} className="flex justify-between gap-3 py-1.5 text-[13px] border-b border-border last:border-0">
                <span>{ex.name}</span>
                <span className="text-text-muted whitespace-nowrap">{amount(ex)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {template.intervals && (
        <div>
          <div className="satis-eyebrow mb-1">Intervals</div>
          <p>{template.intervals.rounds}×: {template.intervals.work} / {template.intervals.rest}</p>
          {template.burnTarget && <p className="text-warning">Target: {template.burnTarget}</p>}
        </div>
      )}
      {template.evening && <EveningExtra evening={template.evening} />}
    </div>
  );
}

function Session({ title, session, template, done, onToggle, onStart, onSaveExercises }) {
  const [editing, setEditing] = useState(false);
  const { label, emoji } = getActivity(session.type);
  const pop = usePop(done);
  return (
    <section className={`bg-surface border rounded-2xl p-4 ${done ? 'border-success' : 'border-(--satis-border-forest)'}`}>
      <div className="flex items-center gap-2.5">
        {emoji && <span className="text-[22px] leading-none" aria-hidden>{emoji}</span>}
        <div className="flex-1 min-w-0">
          <div className="satis-eyebrow">{title}</div>
          <h3 className="text-[17px]">{label}</h3>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={done}
          aria-label={done ? `${title} done` : undefined}
          className={`shrink-0 min-h-11 flex items-center justify-center gap-1.5 rounded-full text-xs font-bold ${
            done ? 'w-11 bg-success/15 border-2 border-success/50 text-success' : 'px-3.5 bg-forest'
          } ${pop ? 'satis-complete' : ''}`}
        >
          <CheckIcon size={done ? 18 : 14} weight={done ? 'bold' : 'regular'} />{!done && 'Mark done'}
        </button>
      </div>
      {session.notes && <p className="mt-2 text-[13px] text-text-muted">{session.notes}</p>}
      {editing ? (
        <div className="mt-3.5">
          <ExerciseEditor
            exercises={template?.exercises ?? []}
            sessionName={`${label} session`}
            onSave={(exercises, everyTime) => { onSaveExercises(exercises, everyTime); setEditing(false); }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : template && <Plan template={template} done={done} onEdit={done ? undefined : () => setEditing(true)} />}
      {!editing && session.exercises && <p className="mt-2 text-xs text-text-muted">Exercises changed for this day only</p>}
      {!editing && !done && !template?.exercises?.length && !OFF.includes(session.type) && (
        <button type="button" onClick={() => setEditing(true)} className="mt-1 min-h-11 flex items-center gap-1.5 text-[13px] font-semibold text-accent">
          <PlusIcon size={16} />Add exercises
        </button>
      )}
      {!editing && template?.exercises?.length > 0 && !done && (
        <Button className="w-full mt-4" onClick={onStart}><PlayIcon size={16} />Start workout</Button>
      )}
    </section>
  );
}

function Fact({ label, className = '', children }) {
  return (
    <div className={`bg-surface border border-border rounded-[14px] px-4 py-3.5 ${className}`}>
      <div className="satis-eyebrow mb-1.5">{label}</div>
      {children}
    </div>
  );
}

// Everything planned for one day, in the sheet and in the Day view.
export default function DayDetails({ day, completed = {}, getTemplate, onToggle, onStart, onEdit, onClear, onSaveExercises }) {
  const empty = !day.lunch && !day.evening;
  const session = (key, title) => day[key] && (
    <Session
      title={title}
      session={day[key]}
      key={day[key].type}
      template={sessionTemplate(day[key], getTemplate)}
      done={!!completed[key]}
      onToggle={() => onToggle(key)}
      onStart={() => onStart(key)}
      onSaveExercises={(exercises, everyTime) => onSaveExercises(key, exercises, everyTime)}
    />
  );

  return (
    <div className="space-y-3">
      {session('lunch', day.evening ? 'Lunch session' : 'Session')}
      {session('evening', 'Evening session')}
      {empty && (
        <div className="py-6 text-center text-text-muted">
          <p className="font-serif text-[15px]">No activities planned</p>
          <p className="text-[13px] mt-1">Tap Edit to add a workout</p>
        </div>
      )}
      {(day.calories || day.notes) && (
        <div className="flex gap-3">
          {day.calories && (
            <Fact label="Calories"><div className="font-serif text-xl leading-tight text-warning">{Number(day.calories).toLocaleString('en-GB')}</div></Fact>
          )}
          {day.notes && <Fact label="Note" className="flex-1"><p className="text-[13px] leading-normal">{day.notes}</p></Fact>}
        </div>
      )}
      <div className="flex gap-2.5">
        <Button variant="secondary" className="flex-1" onClick={onEdit}><PencilSimpleLineIcon size={16} />Edit</Button>
        {onClear && <Button variant="destructive" onClick={onClear}><TrashIcon size={16} />Clear day</Button>}
      </div>
    </div>
  );
}
