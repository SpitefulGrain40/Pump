import { useId, useState } from 'react';
import { CaretDownIcon, InfoIcon } from '@phosphor-icons/react';

// Section title with the question it answers. With children, an info button opens them as help.
// With onToggle, tapping the title folds the section away; expanded says if it's showing.
export default function SectionHeader({ title, question, expanded, onToggle, children }) {
  const [open, setOpen] = useState(false);
  const helpId = useId();

  return (
    <>
      <div className="flex items-center justify-between mx-0.5 mb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-[19px] leading-tight">
            {onToggle ? (
              <button type="button" onClick={onToggle} aria-expanded={expanded} className="relative w-full flex items-center gap-2 text-left after:absolute after:inset-x-0 after:-top-1 after:-bottom-6">
                {title}
                <CaretDownIcon size={18} className={`text-text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            ) : title}
          </h2>
          <p className="text-[13px] text-text-muted mt-0.5">{question}</p>
        </div>
        {children && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={`About ${title.toLowerCase()}`}
            aria-expanded={open}
            aria-controls={helpId}
            className="w-11 h-11 flex items-center justify-center text-text-muted"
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
