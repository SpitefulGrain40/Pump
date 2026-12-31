import { useId } from 'react';

export default function Input({ label, hint, error, className, id, ...rest }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const classes = ['satis-field', error && 'satis-field--error', className].filter(Boolean).join(' ');
  const describedBy = [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={classes}>
      {label && <label className="satis-field__label" htmlFor={inputId}>{label}</label>}
      {hint && <p id={`${inputId}-hint`} className="mb-2 text-xs text-text-muted">{hint}</p>}
      <input id={inputId} className="satis-field__input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest} />
      {error && <div id={`${inputId}-error`} role="alert" className="satis-field__error">{error}</div>}
    </div>
  );
}
