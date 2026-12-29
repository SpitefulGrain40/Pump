import { useEffect, useState } from 'react';
import { useLocalStorage } from './useLocalStorage';
import {
  SETTINGS_KEY, CACHE_KEY, DEFAULT_GARMIN_SETTINGS,
  saveSettings, removeKey, refreshGarmin,
} from '../services/garmin';

export const GARMIN_ERRORS = {
  key_rejected: 'Garmin rejected your key. It may have expired: create a new one and paste it in Settings.',
  rate_limited: 'Garmin asked us to slow down. Try again in a few minutes.',
  offline: "Couldn't connect. Anything shown is from the last successful update.",
  garmin_unavailable: "Garmin isn't responding. Anything shown is from the last successful update.",
};

export function useGarmin() {
  const [stored] = useLocalStorage(SETTINGS_KEY, DEFAULT_GARMIN_SETTINGS);
  const [cache] = useLocalStorage(CACHE_KEY, null);
  const [isLoading, setIsLoading] = useState(false);
  const settings = { ...DEFAULT_GARMIN_SETTINGS, ...stored };

  const refresh = async () => {
    setIsLoading(true);
    try {
      await refreshGarmin({ force: true });
    } finally {
      setIsLoading(false);
    }
  };

  return {
    settings,
    hasKey: !!settings.apiKey,
    data: cache,
    error: cache?.error ? GARMIN_ERRORS[cache.error] || GARMIN_ERRORS.garmin_unavailable : null,
    isLoading,
    refresh,
    updateSettings: saveSettings,
    removeKey,
  };
}

// Mounted once, in App: fetch on open and whenever the app is brought back.
export function useGarminAutoRefresh() {
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refreshGarmin(); };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
