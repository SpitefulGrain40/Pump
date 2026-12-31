import { useEffect, useId, useRef } from 'react';
import { XIcon } from '@phosphor-icons/react';

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]';

// Hidden controls, such as a file picker behind a button, can't take focus
const focusableIn = (panel) => [...panel.querySelectorAll(FOCUSABLE)].filter((el) => getComputedStyle(el).display !== 'none');

export default function BottomSheet({ open = true, title, label, onClose, footer, autoFocus = true, closeOnOutsideTap = true, children, className }) {
  const panel = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!open || !autoFocus) return;
    const before = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [open, autoFocus]);

  // A focused control that is switched off drops focus to the page. Bring it back.
  useEffect(() => {
    if (!open) return;
    const onLostKey = (event) => {
      if (document.activeElement !== document.body || !panel.current) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        (focusableIn(panel.current)[0] ?? panel.current).focus();
      } else if (event.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', onLostKey);
    return () => document.removeEventListener('keydown', onLostKey);
  }, [open, onClose]);

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose?.();
    } else if (event.key === 'Tab' && panel.current) {
      // Keep Tab inside the sheet
      const focusable = focusableIn(panel.current);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (!first) {
        event.preventDefault();
      } else if (event.shiftKey && (current === first || current === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div className={['satis-sheet', className].filter(Boolean).join(' ')}>
      <div className="satis-sheet__scrim" onClick={closeOnOutsideTap ? onClose : undefined} />
      <div
        ref={panel}
        className="satis-sheet__panel"
        role="dialog"
        aria-modal
        aria-label={label}
        aria-labelledby={label ? undefined : titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="satis-sheet__head">
          <div id={titleId} className="satis-sheet__title">{title}</div>
          {onClose && (
            <button type="button" className="satis-sheet__close" aria-label="Close" onClick={onClose}>
              <XIcon aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="satis-sheet__body">{children}</div>
        {footer && <div className="satis-sheet__foot">{footer}</div>}
      </div>
    </div>
  );
}
