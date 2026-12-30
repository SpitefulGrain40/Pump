import { useState } from 'react';
import { format } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useUserProfile } from '../../hooks/useUserProfile';
import { DEFAULT_DEFICIT } from '../../utils/energy';

const inputClass = 'w-full bg-surface border border-border-strong rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent';

export default function GarminSettings() {
  const { settings, hasKey, data, error, isLoading, refresh, updateSettings, removeKey } = useGarmin();
  const { profile, updateProfile } = useUserProfile();
  const [draft, setDraft] = useState('');

  const save = async () => {
    if (!draft.trim()) return;
    updateSettings({ apiKey: draft.trim() });
    setDraft('');
    await refresh();
  };

  const auto = DEFAULT_DEFICIT[profile.goal?.intent] ?? 0;

  return (
    <div className="space-y-4 p-4 bg-bg rounded-lg">
      <div>
        <label className="text-sm text-text-muted block mb-1">Personal API key</label>
        <div className="flex gap-2">
          <input
            type="password"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={hasKey ? 'Key saved. Paste a new one to replace it' : 'Paste your key'}
            className={inputClass}
          />
          <button onClick={save} disabled={!draft.trim()} className="px-4 bg-accent text-bg rounded-lg text-sm font-medium disabled:opacity-50">
            Save
          </button>
        </div>
        <p className="text-xs text-text-muted mt-1">
          Create one at{' '}
          <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer" className="text-accent underline">
            Garmin Connect
          </a>
          . It stays on this device and is passed through Satis's relay, which doesn't store it.
        </p>
      </div>

      {hasKey && (
        <>
          <div className="flex items-center justify-between text-sm">
            <span className="text-text-muted">
              {data?.fetchedAt ? `Updated ${format(data.fetchedAt, 'd MMM HH:mm')}` : 'Not fetched yet'}
            </span>
            <button onClick={refresh} disabled={isLoading} className="text-accent">
              {isLoading ? 'Refreshing…' : 'Refresh now'}
            </button>
          </div>
          {error && <p className="text-xs text-warning">{error}</p>}

          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={settings.shareWithCoach}
              onChange={(e) => updateSettings({ shareWithCoach: e.target.checked })}
              className="mt-1"
            />
            <span>
              Let Coach see Garmin data
              <span className="block text-xs text-text-muted">Sends burn and session figures to your AI provider when Coach asks.</span>
            </span>
          </label>
        </>
      )}

      <div>
        <label className="text-sm text-text-muted block mb-1">Daily deficit target (kcal)</label>
        <input
          type="number"
          value={profile.deficitTarget ?? ''}
          onChange={(e) => updateProfile({ deficitTarget: e.target.value === '' ? null : Number(e.target.value) })}
          placeholder={`Automatic: ${auto}`}
          className={inputClass}
        />
        <p className="text-xs text-text-muted mt-1">Blank follows your goal. A negative number means a surplus.</p>
      </div>

      {hasKey && (
        <button onClick={removeKey} className="text-sm text-danger">Remove key and Garmin data</button>
      )}
    </div>
  );
}
