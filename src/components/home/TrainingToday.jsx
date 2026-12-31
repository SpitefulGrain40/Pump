import { BarbellIcon } from '@phosphor-icons/react';
import { getActivity, readDay } from '../../utils/activities';
import { sessionTemplate } from '../../utils/dayExercises';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { usePop } from '../ui/usePop';

const REST_TEXT = { family: 'Family time — enjoy your day off.', rest: 'Recovery day — stretch and rest.' };
const SHOWN = 3;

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

export default function TrainingToday({ day, getTemplate, done, startText, onStart, onOpenSchedule }) {
  const pop = usePop(done);
  const { lunch, evening } = readDay(day);
  const session = lunch ?? evening ?? {};
  const { type, notes } = session;
  const template = type ? sessionTemplate(session, getTemplate) : null;
  const label = template?.name || getActivity(type).label || 'No workout scheduled';
  const hasExercises = template?.exercises?.length > 0;

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3.5">
        <BarbellIcon size={22} className="text-accent shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="satis-eyebrow">Today's training</div>
          <h2 className="text-lg leading-snug">{label}</h2>
        </div>
        {done ? <Badge tone="success" className={pop ? 'satis-complete' : ''}>Done</Badge> : hasExercises && template.duration && <Badge>~{template.duration} min</Badge>}
      </div>

      {hasExercises ? (
        <>
          <Exercises template={template} />
          {!done && (
            <Button className="w-full mt-4" onClick={() => onStart({ name: label, exercises: template.exercises })}>{startText}</Button>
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
