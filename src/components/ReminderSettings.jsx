import { useState } from 'react';
import { XIcon, PlusIcon } from '@phosphor-icons/react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { suggestTimes, DEFAULT_TIMES, MAX_TIMES } from '../utils/reminders';
import {
  STATE_KEY, TIMES_KEY, isSupported, enableReminders, disableReminders, saveTimes, sendTestReminder,
} from '../services/reminders';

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

  const suggest = () => {
    const suggested = suggestTimes(meals);
    if (suggested.length === 0) setMessage('Not enough logged meals yet to suggest times.');
    else run(() => saveTimes(suggested), 'Times set from your recent logging.');
  };

  if (!isSupported()) {
    return <div className="p-4 bg-bg rounded-lg text-sm text-text-muted">{PROBLEMS.unsupported}</div>;
  }

  return (
    <div className="space-y-4 p-4 bg-bg rounded-lg">
      <button
        onClick={() => run(enabled ? disableReminders : enableReminders)}
        disabled={busy}
        className={`w-full py-2 rounded-lg text-sm font-medium disabled:opacity-50 ${enabled ? 'bg-surface-light' : 'bg-accent text-bg'}`}
      >
        {enabled ? 'Turn reminders off' : 'Turn reminders on'}
      </button>

      <div className="space-y-2">
        {times.map((time, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="time"
              value={time}
              onChange={(e) => e.target.value && change(times.map((t, j) => (j === i ? e.target.value : t)))}
              className="flex-1 bg-surface border border-border-strong rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent"
            />
            {times.length > 1 && (
              <button onClick={() => change(times.filter((_, j) => j !== i))} className="p-2 text-text-muted" aria-label="Remove time">
                <XIcon size={16} />
              </button>
            )}
          </div>
        ))}
        {times.length < MAX_TIMES && (
          <button onClick={() => change([...times, '16:00'])} className="flex items-center gap-1 text-sm text-accent">
            <PlusIcon size={16} /> Add a time
          </button>
        )}
      </div>

      <button onClick={suggest} disabled={busy} className="w-full py-2 rounded-lg text-sm bg-surface-light disabled:opacity-50">
        Suggest from my log
      </button>
      {enabled && (
        <button onClick={() => run(sendTestReminder, 'Sent. It should arrive within a few seconds.')} disabled={busy} className="w-full py-2 rounded-lg text-sm bg-surface-light disabled:opacity-50">
          Send a test
        </button>
      )}

      {message && <p className="text-xs text-warning">{message}</p>}
      <p className="text-xs text-text-muted">
        No reminder if you logged a meal in the 90 minutes before. The server keeps only your times, time zone,
        notification address and when you last logged.
      </p>
    </div>
  );
}
