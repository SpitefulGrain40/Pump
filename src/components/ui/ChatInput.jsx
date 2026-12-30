import { useEffect, useRef } from 'react';
import { PaperPlaneTiltIcon } from '@phosphor-icons/react';

const MAX_HEIGHT = 150;

// Message box that grows with its text, plus the send button.
export default function ChatInput({ value, onChange, onSend, placeholder, disabled, canSend = !!value.trim(), before, autoFocus }) {
  const box = useRef(null);

  // Also shrinks it again when the text is cleared after sending
  useEffect(() => {
    box.current.style.height = 'auto';
    box.current.style.height = `${Math.min(box.current.scrollHeight + 2, MAX_HEIGHT)}px`;
  }, [value]);

  return (
    <div className="flex gap-2 items-end">
      {before}
      <textarea
        ref={box}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={disabled}
        rows={1}
        autoFocus={autoFocus}
        className="flex-1 min-w-0 min-h-11 bg-surface-light border border-border-strong rounded-[14px] px-4 py-2.5 font-serif text-sm leading-normal text-text-strong placeholder:text-text-dim focus:outline-none focus:border-accent resize-none"
      />
      <button
        type="button"
        onClick={() => onSend()}
        disabled={disabled || !canSend}
        aria-label="Send"
        className="w-11 h-11 shrink-0 rounded-[13px] bg-accent text-on-success flex items-center justify-center disabled:opacity-50"
      >
        <PaperPlaneTiltIcon size={20} />
      </button>
    </div>
  );
}
