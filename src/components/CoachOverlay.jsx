import { CaretDownIcon, ChatCircleIcon } from '@phosphor-icons/react';
import Coach from './Coach';
import { useCoversPage } from './ui/usePop';

export function CoachButton({ onClick, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ask Coach"
      className={`fixed right-4 w-12 h-12 bg-accent text-on-success rounded-full flex items-center justify-center shadow-lg ${className}`}
    >
      <ChatCircleIcon size={24} />
    </button>
  );
}

// Coach sliding up over whatever is on screen.
export default function CoachOverlay({ onClose, className }) {
  useCoversPage();
  return (
    <div className={`fixed inset-0 flex flex-col bg-bg animate-slide-up ${className}`}>
      <button type="button" onClick={onClose} aria-label="Close Coach" className="w-full h-11 shrink-0 flex items-center justify-center text-text-muted">
        <CaretDownIcon size={22} />
      </button>
      <div className="flex-1 overflow-hidden">
        <Coach onClose={onClose} />
      </div>
    </div>
  );
}
