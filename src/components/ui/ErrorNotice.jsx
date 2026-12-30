import { WarningCircleIcon } from '@phosphor-icons/react';
import { openSettings } from '../../utils/openSettings';
import Button from './Button';

// What went wrong, and the one button that fixes it. error comes from utils/aiErrors.
export default function ErrorNotice({ error, onRetry, onOpenSettings }) {
  if (!error) return null;
  const goToKey = () => {
    onOpenSettings?.();
    openSettings('ai');
  };
  return (
    <div role="alert" className="bg-danger/20 text-text-strong p-3 rounded-xl font-sans text-sm">
      <div className="flex gap-2">
        <WarningCircleIcon size={18} className="shrink-0 mt-px" />
        <p>{error.text}</p>
      </div>
      {error.action === 'retry'
        ? onRetry && <Button type="button" variant="secondary" className="mt-2.5" onClick={onRetry}>Try again</Button>
        : error.action && <Button type="button" variant="secondary" className="mt-2.5" onClick={goToKey}>{error.action === 'add-key' ? 'Add key' : 'Check key'}</Button>}
    </div>
  );
}
