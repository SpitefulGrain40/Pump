import { CaretRightIcon, CheckIcon } from '@phosphor-icons/react';
import Card from '../ui/Card';

// The first-day list. steps come from utils/firstDays.
export default function FirstSteps({ steps, onOpen }) {
  return (
    <Card accent>
      <h2 className="text-lg leading-snug mb-1">Your first day</h2>
      <ul>
        {steps.map(({ id, label, done }) => (
          <li key={id} className="border-b border-border last:border-0">
            <button type="button" disabled={done} onClick={() => onOpen(id)} className="w-full min-h-12 flex items-center gap-3 text-left text-sm">
              <span className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center ${done ? 'bg-success border-success text-on-success' : 'border-border-strong'}`}>
                {done && <CheckIcon size={14} weight="bold" aria-hidden />}
              </span>
              <span className={`flex-1 ${done ? 'text-text-muted' : 'font-medium text-text-strong'}`}>{label}{done && <span className="sr-only">, done</span>}</span>
              {!done && <CaretRightIcon size={16} className="text-text-muted" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
