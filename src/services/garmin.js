// Fetches the user's Garmin data through the relay and caches it in this browser.
// Neither storage key below is part of backups: the settings hold a credential
// and the cache can always be fetched again.
import { format, subDays } from 'date-fns';

export const SETTINGS_KEY = 'pump-garmin-settings';
export const CACHE_KEY = 'pump-garmin-cache';
const RELAY_URL = import.meta.env?.VITE_GARMIN_RELAY || 'https://pump-garmin-relay.spitefulgrain40.workers.dev';
const DAYS = 28;
const STALE_MS = 5 * 60 * 1000;
const ATTEMPTS = 3;
const TIMEOUT_MS = 20 * 1000;
// How long to wait before trying again by ourselves after each kind of failure.
// A rejected key stays rejected until it is replaced or Refresh is tapped.
const RETRY_AFTER = { key_rejected: Infinity, rate_limited: 15 * 60 * 1000 };
const DEFAULT_RETRY_AFTER = 60 * 1000;

export const DEFAULT_GARMIN_SETTINGS = { apiKey: '', shareWithCoach: false };

export class GarminError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export async function fetchGarmin(apiKey, { from, to } = {}, fetchImpl = fetch, retryDelayMs = 800) {
  const url = `${RELAY_URL}/data?from=${from}&to=${to}`;
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { Authorization: `ApiKey ${apiKey}` },
        // Without this a stalled request would block every later refresh.
        signal: AbortSignal.timeout?.(TIMEOUT_MS),
      });
    } catch {
      if (attempt >= ATTEMPTS) throw new GarminError('offline');
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      continue;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new GarminError(body?.error || 'garmin_unavailable');
    return body;
  }
}

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

// Written straight to storage and announced, so every mounted useLocalStorage
// instance picks it up even if the caller unmounts.
const write = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent('local-storage-update', { detail: { key } }));
};

export const readSettings = () => ({ ...DEFAULT_GARMIN_SETTINGS, ...read(SETTINGS_KEY) });
export const readCache = () => read(CACHE_KEY);

export function saveSettings(updates) {
  const before = readSettings();
  const next = { ...before, ...updates };
  // A different key may be a different person: never mix their data.
  if (next.apiKey !== before.apiKey) write(CACHE_KEY, null);
  write(SETTINGS_KEY, next);
}

export function removeKey() {
  saveSettings({ apiKey: '', shareWithCoach: false });
}

let inFlight = null;

export function refreshGarmin({ force = false, fetchImpl } = {}) {
  const { apiKey } = readSettings();
  if (!apiKey) return Promise.resolve();
  const cache = readCache();
  if (!force) {
    if (cache?.error) {
      if (Date.now() - cache.failedAt < (RETRY_AFTER[cache.error] ?? DEFAULT_RETRY_AFTER)) return Promise.resolve();
    } else if (cache?.fetchedAt && Date.now() - cache.fetchedAt < STALE_MS) {
      return Promise.resolve();
    }
  }
  if (inFlight?.apiKey === apiKey) return inFlight.promise;

  const today = new Date();
  const range = { from: format(subDays(today, DAYS - 1), 'yyyy-MM-dd'), to: format(today, 'yyyy-MM-dd') };
  const promise = fetchGarmin(apiKey, range, fetchImpl)
    .then((data) => ({ days: data.days, activities: data.activities, fetchedAt: Date.now(), error: null }))
    .catch((e) => ({ days: [], activities: [], ...readCache(), error: e.code || 'garmin_unavailable', failedAt: Date.now() }))
    .then((next) => {
      // Ignore an answer for a key that has since been changed or removed.
      if (readSettings().apiKey === apiKey) write(CACHE_KEY, next);
    })
    .finally(() => { if (inFlight?.promise === promise) inFlight = null; });
  inFlight = { apiKey, promise };
  return promise;
}
