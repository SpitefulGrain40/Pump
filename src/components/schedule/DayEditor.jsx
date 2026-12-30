import { useState } from 'react';
import { getActivity } from '../../utils/activities';
import Button from '../ui/Button';

const LUNCH = [
  ['Gym', [['push', 'Push + Strength'], ['pull', 'Pull + Strength'], ['legs']]],
  ['Cardio', [['bike', 'Bike HIIT'], ['bikesprints'], ['ride', 'Big ride (3-4 hrs)'], ['skate']]],
  ['Other', [['rest'], ['family']]],
];
const EVENING = [['Evening', [['skate'], ['yoga', 'Yoga/Mobility'], ['core'], ['active'], ['rest'], ['family']]]];

const FIELD = 'w-full bg-bg border border-border-strong rounded-xl px-3.5 text-sm text-text-strong placeholder:text-text-dim focus:outline-none focus:border-accent';

function SessionFields({ label, groups, session, onChange }) {
  // Types that Coach made up, such as push_b, are kept as a choice
  const listed = groups.some(([, options]) => options.some(([type]) => type === session?.type));
  const option = (type, name) => <option key={type} value={type}>{getActivity(type).emoji} {name ?? getActivity(type).label}</option>;

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="satis-field__label">{label}</span>
        <select
          aria-label={label}
          value={session?.type || ''}
          onChange={(e) => onChange(e.target.value ? { ...session, type: e.target.value } : undefined)}
          className={`${FIELD} h-12`}
        >
          <option value="">No session</option>
          {session?.type && !listed && option(session.type, `${getActivity(session.type).label} (${session.type})`)}
          {groups.map(([group, options]) => (
            <optgroup key={group} label={group}>{options.map(([type, name]) => option(type, name))}</optgroup>
          ))}
        </select>
      </label>
      {session?.type && (
        <input
          type="text"
          placeholder="Notes (optional)"
          aria-label={`${label} notes`}
          value={session.notes || ''}
          onChange={(e) => onChange({ ...session, notes: e.target.value })}
          className={`${FIELD} h-12`}
        />
      )}
    </div>
  );
}

export default function DayEditor({ day, defaultCalories, onSave, onCancel }) {
  const [draft, setDraft] = useState(day);
  const set = (changes) => setDraft((current) => ({ ...current, ...changes }));

  return (
    <div className="space-y-4">
      <SessionFields label="Lunch session" groups={LUNCH} session={draft.lunch} onChange={(lunch) => set({ lunch })} />
      <SessionFields label="Evening session" groups={EVENING} session={draft.evening} onChange={(evening) => set({ evening })} />
      <label className="block">
        <span className="satis-field__label">Calorie target</span>
        <input
          type="number"
          inputMode="numeric"
          placeholder={`Default: ${defaultCalories}`}
          value={draft.calories || ''}
          onChange={(e) => set({ calories: e.target.value ? parseInt(e.target.value, 10) : undefined })}
          className={`${FIELD} h-12`}
        />
      </label>
      <label className="block">
        <span className="satis-field__label">Day notes</span>
        <textarea
          placeholder="e.g. Bed by 11:30pm, kitchen closed 9pm..."
          value={draft.notes || ''}
          onChange={(e) => set({ notes: e.target.value })}
          rows={2}
          className={`${FIELD} py-3 resize-none`}
        />
      </label>
      <div className="flex gap-2.5">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button className="flex-1" onClick={() => onSave(draft)}>Save</Button>
      </div>
    </div>
  );
}
