// Food reminders: subscribes this device with the reminder server.
import { DEFAULT_TIMES } from '../utils/reminders';

const SERVER = import.meta.env?.VITE_REMINDERS_SERVER || 'https://pump-reminders.spitefulgrain40.workers.dev';
// Public half of the push signing key (see reminders/wrangler.toml).
const PUBLIC_KEY = 'BLbR_ozTEAqXObufGrZmB1aHbW5bhr12VFeqM3z05iPTW8WNhXij0hjtXINlVh89FKLEUWKyTAWihZdQZJJgeMI';
// Times are backed up; the device's identity and on/off state are not.
export const TIMES_KEY = 'pump-reminder-times';
export const STATE_KEY = 'pump-reminders';

export class ReminderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent('local-storage-update', { detail: { key } }));
};

export const readState = () => ({ enabled: false, deviceId: null, ...read(STATE_KEY) });
export const readTimes = () => read(TIMES_KEY) ?? DEFAULT_TIMES;

export const isSupported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator
  && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window;

function deviceId() {
  const state = readState();
  if (state.deviceId) return state.deviceId;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  write(STATE_KEY, { ...state, deviceId: id });
  return id;
}

async function call(path, body, options = {}) {
  let res;
  try {
    res = await fetch(`${SERVER}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout?.(15000),
      ...options,
    });
  } catch {
    throw new ReminderError('offline');
  }
  if (!res.ok) throw new ReminderError((await res.json().catch(() => null))?.error || 'server');
}

const keyBytes = (base64url) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// `ready` never settles if the service worker failed to register.
const registration = () => Promise.race([
  navigator.serviceWorker.ready,
  new Promise((_, reject) => setTimeout(() => reject(new ReminderError('no_worker')), 10000)),
]);

const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

async function register() {
  const worker = await registration();
  const key = keyBytes(PUBLIC_KEY);
  let subscription = await worker.pushManager.getSubscription();
  // A subscription made with an older signing key can never be pushed to.
  const oldKey = subscription?.options?.applicationServerKey;
  if (oldKey && !sameBytes(new Uint8Array(oldKey), key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await call('/subscribe', {
    lastLogged: readState().lastLoggedAt,
    deviceId: deviceId(),
    endpoint: subscription.endpoint,
    times: readTimes(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

// Must be called from a tap: iPhones only ask for permission then.
export async function enableReminders() {
  if (!isSupported()) throw new ReminderError('unsupported');
  if (await Notification.requestPermission() !== 'granted') throw new ReminderError('blocked');
  await register();
  write(STATE_KEY, { ...readState(), enabled: true });
}

export async function disableReminders() {
  const { deviceId: id } = readState();
  write(STATE_KEY, { ...readState(), enabled: false });
  if (!id) return;
  // The phone's own subscription first: that works offline, and the server
  // deletes a device by itself once its push address stops working.
  if (isSupported()) {
    try {
      const subscription = await (await registration()).pushManager.getSubscription();
      await subscription?.unsubscribe();
    } catch (e) {
      console.warn('Could not remove the push subscription', e);
    }
  }
  await call('/unsubscribe', { deviceId: id }, { keepalive: true }).catch(() => {});
}

// On app open: keeps the server's copy current (new address, time zone, times).
export async function syncReminders() {
  if (!readState().enabled || !isSupported() || Notification.permission !== 'granted') return;
  await register();
}

export async function saveTimes(times) {
  write(TIMES_KEY, times);
  await syncReminders();
}

// Fire and forget: a meal must save even if the server can't be reached.
export function reportMealLogged(at = Date.now()) {
  const { enabled, deviceId: id } = readState();
  if (!enabled || !id) return;
  // Kept so it can be sent again next time if this attempt fails.
  write(STATE_KEY, { ...readState(), lastLoggedAt: at });
  call('/logged', { deviceId: id, at }).catch(() => {});
}

export async function sendTestReminder() {
  await register();
  await call('/test', { deviceId: deviceId() });
}
