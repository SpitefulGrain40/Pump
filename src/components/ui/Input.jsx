import { useId } from 'react';

export default function Input({ label, error, className, id, ...rest }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const classes = ['satis-field', error && 'satis-field--error', className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      {label && <label className="satis-field__label" htmlFor={inputId}>{label}</label>}
      <input id={inputId} className="satis-field__input" aria-invalid={error ? true : undefined} {...rest} />
      {error && <div className="satis-field__error">{error}</div>}
    </div>
  );
}
