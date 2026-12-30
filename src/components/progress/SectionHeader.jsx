import { useId, useState } from 'react';
import { InfoIcon } from '@phosphor-icons/react';

// Section title with the question it answers. With children, an info button opens them as help.
export default function SectionHeader({ title, question, children }) {
  const [open, setOpen] = useState(false);
  const helpId = useId();

  return (
    <>
      <div className="flex items-center justify-between mx-0.5 mb-3">
        <div>
          <h2 className="text-[19px] leading-tight">{title}</h2>
          <p className="text-[13px] text-text-muted mt-0.5">{question}</p>
        </div>
        {children && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={`About ${title.toLowerCase()}`}
            aria-expanded={open}
            aria-controls={helpId}
            className="w-10 h-10 flex items-center justify-center text-text-muted"
          >
            <InfoIcon size={20} />
          </button>
        )}
      </div>
      {open && (
        <div id={helpId} className="bg-surface border border-border rounded-xl px-4 py-3 mb-3 text-[13px] leading-relaxed space-y-2">
          {children}
        </div>
      )}
    </>
  );
}
