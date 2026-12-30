import { XIcon } from '@phosphor-icons/react';
import Card from './Card';

// A prompt at the top of a screen: icon, title, short text, then its buttons.
export default function Banner({ icon, title, children, actions, onDismiss }) {
  return (
    <Card accent>
      <div className="flex items-start gap-3">
        <span className="text-accent shrink-0 mt-px">{icon}</span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-text-strong">{title}</div>
          <div className="text-[12.5px] leading-normal text-text-muted mt-0.5">{children}</div>
        </div>
        {onDismiss && (
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="w-11 h-11 -mt-3 -mr-3 shrink-0 flex items-center justify-center text-text-muted">
            <XIcon size={18} />
          </button>
        )}
      </div>
      <div className="flex gap-2 mt-3">{actions}</div>
    </Card>
  );
}
