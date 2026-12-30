import { useId, useState } from 'react';
import Input from '../ui/Input';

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
// The text is held while typing, so "81." doesn't jump about.
export function NumberInput({ value, onChange, ...rest }) {
  const [text, setText] = useState(null);
  return (
    <Input
      type="number"
      inputMode="decimal"
      value={text ?? value ?? ''}
      onChange={(e) => {
        setText(e.target.value);
        const number = parseFloat(e.target.value);
        onChange(Number.isFinite(number) ? number : null);
      }}
      onBlur={() => setText(null)}
      {...rest}
    />
  );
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
