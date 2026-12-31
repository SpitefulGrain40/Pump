import { useId, useState } from 'react';
import { checkRangeEnd } from '../../utils/checks';
import CheckedInput from '../ui/CheckedInput';

export const LINK = 'text-accent underline underline-offset-2';

export function Group({ title, children }) {
  return (
    <section className="space-y-3">
      <h3 className="satis-eyebrow font-sans">{title}</h3>
      {children}
    </section>
  );
}

export const Note = ({ children }) => <p className="text-xs leading-relaxed text-text-muted">{children}</p>;

export function Select({ label, children, ...rest }) {
  const id = useId();
  return (
    <div className="satis-field">
      <label className="satis-field__label" htmlFor={id}>{label}</label>
      <select id={id} className="satis-field__input" {...rest}>{children}</select>
    </div>
  );
}

// A number box that saves as you type. onChange gets a number, or null when empty.
// The text is held while typing, so "81." doesn't jump about. With a check, a likely
// mistake stays in the box with its message and isn't saved.
export function NumberInput({ value, onChange, check, ...rest }) {
  const [text, setText] = useState(null);
  return (
    <CheckedInput
      check={check}
      value={text ?? value ?? ''}
      onChange={(e) => {
        setText(e.target.value);
        const number = parseFloat(e.target.value);
        if (!check?.(number)) onChange(Number.isFinite(number) ? number : null);
      }}
      onBlur={() => !check?.(text) && setText(null)}
      {...rest}
    />
  );
}

// A lowest and a highest that have to agree. Neither is saved until both make sense.
export function RangeInputs({ value, onChange, check, labels }) {
  const [text, setText] = useState({});
  const [edited, setEdited] = useState('max'); // where to show that they clash
  const typed = { min: text.min ?? value?.min ?? '', max: text.max ?? value?.max ?? '' };
  const problemWith = (end, range) => check(range[end]) || (end === edited ? checkRangeEnd(end, range, check) : null);
  const agrees = (range) => !checkRangeEnd('min', range, check) && !checkRangeEnd('max', range, check);
  const toNumber = (raw) => (Number.isNaN(parseFloat(raw)) ? null : Math.round(parseFloat(raw)));

  return ['min', 'max'].map((end, i) => (
    <CheckedInput
      key={end}
      label={labels[i]}
      value={typed[end]}
      check={() => problemWith(end, typed)}
      onChange={(e) => {
        const next = { ...typed, [end]: e.target.value };
        setText(next);
        setEdited(end);
        if (agrees(next)) onChange({ min: toNumber(next.min), max: toNumber(next.max) });
      }}
      onBlur={() => agrees(typed) && setText({})}
    />
  ));
}

// One of a set of choices
export function Option({ selected, className, children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`min-h-11 px-3 py-2 rounded-xl border ${selected ? 'border-accent bg-accent-dim text-text-strong' : 'border-border bg-surface text-text'} ${className ?? ''}`}
      {...rest}
    >
      {children}
    </button>
  );
}
