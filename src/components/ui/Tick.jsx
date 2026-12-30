import { CheckIcon } from '@phosphor-icons/react';

export default function Tick({ className, style }) {
  return (
    <span className={className} style={style} aria-hidden>
      <CheckIcon weight="bold" />
    </span>
  );
}
