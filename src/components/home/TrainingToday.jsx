import { BarbellIcon } from '@phosphor-icons/react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';

const ACTIVITY_LABELS = {
  push: 'Push', pull: 'Pull', legs: 'Legs', power: 'Power', strength: 'Strength',
  bike: 'Bike', bikesprints: 'Bike sprints', hiit: 'HIIT', skate: 'Skate', ride: 'Big ride',
  yoga: 'Yoga', core: 'Core', active: 'Active recovery', rest: 'Rest day', family: 'Family time',
};
const REST_TEXT = { family: 'Family time — enjoy your day off.', rest: 'Recovery day — stretch and rest.' };
const SHOWN = 3;

// A day is either a plain type ("push") or { lunch, evening } sessions.
function readSession(day) {
  if (typeof day === 'string') return { type: day, notes: '' };
  return { type: day?.lunch?.type ?? day?.evening?.type ?? null, notes: day?.lunch?.notes ?? day?.evening?.notes ?? '' };
}

function Exercises({ template }) {
  const extra = template.exercises.length - SHOWN;
  const footnote = [extra > 0 && `+${extra} more`, template.focus].filter(Boolean).join(' · ');
  return (
    <ul className="space-y-1.5 text-[13.5px]">
      {template.exercises.slice(0, SHOWN).map((ex) => (
        <li key={ex.name} className="flex justify-between gap-3">
          <span>{ex.name}</span>
          <span className="text-text-muted whitespace-nowrap">{ex.sets} × {ex.reps}</span>
        </li>
      ))}
      {footnote && <li className="text-[12.5px] text-text-muted">{footnote}</li>}
    </ul>
  );
}

export default function TrainingToday({ day, getTemplate, done, onStart, onOpenSchedule }) {
  const { type, notes } = readSession(day);
  const template = type ? getTemplate(type) : null;
  const label = template?.name || ACTIVITY_LABELS[type] || (type ? type.charAt(0).toUpperCase() + type.slice(1) : 'No workout scheduled');
  const hasExercises = template?.exercises?.length > 0;

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3.5">
        <BarbellIcon size={22} className="text-accent shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="satis-eyebrow">Today's training</div>
          <h2 className="text-lg leading-snug">{label}</h2>
        </div>
        {done ? <Badge tone="success">Done</Badge> : hasExercises && template.duration && <Badge>~{template.duration} min</Badge>}
      </div>

      {hasExercises ? (
        <>
          <Exercises template={template} />
          {!done && (
            <Button className="w-full mt-4" onClick={() => onStart({ name: label, exercises: template.exercises })}>Start workout</Button>
          )}
        </>
      ) : type ? (
        <p className="text-[13.5px] text-text-muted">
          {REST_TEXT[type] || notes || 'No exercise list for this one — tick it off on the Schedule tab.'}
        </p>
      ) : (
        <Button variant="secondary" className="w-full" onClick={onOpenSchedule}>Set up workout schedule</Button>
      )}
    </Card>
  );
}
