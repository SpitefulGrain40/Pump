import { useState } from 'react';
import { XIcon, PlusIcon } from '@phosphor-icons/react';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useNutritionLogs } from '../../hooks/useNutritionLogs';
import { suggestTimes, DEFAULT_TIMES, MAX_TIMES } from '../../utils/reminders';
import {
  STATE_KEY, TIMES_KEY, isSupported, enableReminders, disableReminders, saveTimes, sendTestReminder,
} from '../../services/reminders';
import { showToast } from '../../utils/toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { Note } from './parts';

const PROBLEMS = {
  unsupported: "This browser can't receive notifications. On iPhone, add Satis to your home screen first and open it from there.",
  blocked: 'Notifications are blocked for Satis. Allow them in your phone or browser settings, then try again.',
  offline: "Couldn't reach the reminder server. Try again.",
  no_worker: "The app isn't ready yet. Close it, reopen it and try again.",
  too_soon: 'A test was just sent. Wait half a minute before another.',
};
const problemText = (e) => PROBLEMS[e.code] || 'That didn’t work. Try again in a moment.';

export default function ReminderSettings() {
  const [state] = useLocalStorage(STATE_KEY, { enabled: false, deviceId: null });
  const [times] = useLocalStorage(TIMES_KEY, DEFAULT_TIMES);
  const { meals } = useNutritionLogs();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const enabled = !!state?.enabled;

  const run = async (action, done = '') => {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setMessage(done);
    } catch (e) {
      setMessage(problemText(e));
    } finally {
      setBusy(false);
    }
  };

  const change = (next) => run(() => saveTimes(next));

  const removeTime = (index) => {
    change(times.filter((_, i) => i !== index));
    showToast('Reminder time removed', { onUndo: () => change(times) });
  };

  const suggest = () => {
    const suggested = suggestTimes(meals);
    if (suggested.length === 0) setMessage('Not enough logged meals yet to suggest times.');
    else run(() => saveTimes(suggested), 'Times set from your recent logging.');
  };

  if (!isSupported()) return <Note>{PROBLEMS.unsupported}</Note>;

  return (
    <div className="space-y-4">
      <Button variant={enabled ? 'secondary' : 'primary'} onClick={() => run(enabled ? disableReminders : enableReminders)} disabled={busy} style={{ width: '100%' }}>
        {enabled ? 'Turn reminders off' : 'Turn reminders on'}
      </Button>

      <div className="space-y-2">
        {times.map((time, i) => (
          <div key={i} className="flex items-center gap-1">
            <Input
              type="time"
              aria-label={`Reminder ${i + 1}`}
              value={time}
              onChange={(e) => e.target.value && change(times.map((t, j) => (j === i ? e.target.value : t)))}
              className="flex-1"
            />
            {times.length > 1 && (
              <button type="button" onClick={() => removeTime(i)} aria-label={`Remove ${time}`} className="w-11 h-11 flex items-center justify-center text-text-muted"><XIcon size={18} /></button>
            )}
          </div>
        ))}
        {times.length < MAX_TIMES && (
          <button type="button" onClick={() => change([...times, '16:00'])} className="min-h-11 flex items-center gap-1.5 text-[13px] font-semibold text-accent"><PlusIcon size={16} />Add a time</button>
        )}
      </div>

      <div className="flex gap-2.5">
        <Button variant="secondary" size="sm" className="flex-1 min-h-11" onClick={suggest} disabled={busy}>Suggest from my log</Button>
        {enabled && (
          <Button variant="secondary" size="sm" className="flex-1 min-h-11" onClick={() => run(sendTestReminder, 'Sent. It should arrive within a few seconds.')} disabled={busy}>Send a test</Button>
        )}
      </div>

      {message && <p role="status" className="text-[13px] text-warning">{message}</p>}
      <Note>
        No reminder if you logged a meal in the 90 minutes before. The server keeps only your times, time zone,
        notification address and when you last logged.
      </Note>
    </div>
  );
}
