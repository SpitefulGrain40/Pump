import { useState } from 'react';
import Input from './Input';

// A number box that points out a likely typing mistake. It waits until you leave the
// box, so "1" on the way to "180" isn't called wrong. check comes from utils/checks.
export default function CheckedInput({ check, value, onChange, onBlur, ...rest }) {
  const [shown, setShown] = useState(true);
  const problem = check?.(value);
  return (
    <Input
      type="number"
      inputMode="decimal"
      step="any"
      value={value}
      error={shown ? problem : undefined}
      onChange={(e) => {
        if (!problem) setShown(false);
        onChange(e);
      }}
      onBlur={(e) => {
        setShown(true);
        onBlur?.(e);
      }}
      {...rest}
    />
  );
}
