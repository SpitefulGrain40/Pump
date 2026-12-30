import { useState } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import { PALETTE } from '../../utils/palette';

// Inline info toggle — renders a circled "i" button that expands/collapses a panel.
// id: unique string for this toggle. color: left-border accent (default sage).
export default function InfoToggle({ id, color = PALETTE.sage, children }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ background: PALETTE.border }}
        aria-expanded={open}
        aria-label="More information"
      >
        <InfoIcon size={11} className="text-text-muted" />
      </button>
      {open && (
        <div
          className="mt-2 px-3 py-2 rounded-lg text-[11px] leading-relaxed text-text-muted"
          style={{ background: PALETTE.page, borderLeft: `3px solid ${color}` }}
        >
          {children}
        </div>
      )}
    </>
  );
}
