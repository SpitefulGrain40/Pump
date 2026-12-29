import { useEffect, useState } from 'react';
import { syncReminders } from '../services/reminders';

const openedFromReminder = () => new URLSearchParams(window.location.search).get('log') === 'meal';

// Mounted once, in App: keeps the reminder subscription current and says when a
// tapped reminder asks for the meal logger.
export function useReminderActions() {
  const [logRequested, setLogRequested] = useState(openedFromReminder);

  useEffect(() => {
    if (openedFromReminder()) window.history.replaceState(null, '', window.location.pathname);

    const onVisible = () => { if (document.visibilityState === 'visible') syncReminders().catch(() => {}); };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);

    const onMessage = (e) => { if (e.data?.type === 'log-meal') setLogRequested(true); };
    navigator.serviceWorker?.addEventListener('message', onMessage);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, []);

  return { logRequested, clearLogRequest: () => setLogRequested(false) };
}
