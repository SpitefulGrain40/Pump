import { useState } from 'react';
import { format } from 'date-fns';
import { useGarmin } from '../../hooks/useGarmin';
import { useUserProfile } from '../../hooks/useUserProfile';
import { DEFAULT_DEFICIT } from '../../utils/energy';
import { showToast } from '../../utils/toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { LINK, Note, NumberInput } from './parts';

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

  const remove = () => {
    const { apiKey, shareWithCoach } = settings;
    removeKey();
    showToast('Garmin key removed', {
      onUndo: () => {
        updateSettings({ apiKey, shareWithCoach });
        refresh();
      },
    });
  };

  const auto = DEFAULT_DEFICIT[profile.goal?.intent] ?? 0;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex gap-2 items-end">
          <Input
            label="Personal API key"
            type="password"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={hasKey ? 'Saved. Paste to replace' : 'Paste your key'}
            className="flex-1 min-w-0"
          />
          <Button onClick={save} disabled={!draft.trim()} className="min-h-12">Save</Button>
        </div>
        <Note>
          Create one at <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer" className={LINK}>Garmin Connect</a>.
          It stays on this device and is passed through Satis's relay, which doesn't store it.
        </Note>
      </div>

      {hasKey && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-text-muted">{data?.fetchedAt ? `Updated ${format(data.fetchedAt, 'd MMM HH:mm')}` : 'Not fetched yet'}</span>
            <button type="button" onClick={refresh} disabled={isLoading} className="min-h-11 text-accent font-semibold">{isLoading ? 'Refreshing…' : 'Refresh now'}</button>
          </div>
          {error && <p role="alert" className="text-xs text-warning">{error}</p>}
          <label className="flex items-start gap-3 min-h-11 text-sm">
            <input
              type="checkbox"
              checked={settings.shareWithCoach}
              onChange={(e) => updateSettings({ shareWithCoach: e.target.checked })}
              className="mt-0.5 w-5 h-5 shrink-0 accent-(--satis-sage)"
            />
            <span>
              Let Coach see Garmin data
              <span className="block text-xs text-text-muted">Sends burn and session figures to your AI provider when Coach asks.</span>
            </span>
          </label>
        </div>
      )}

      <div className="space-y-2">
        <NumberInput
          label="Daily deficit target (kcal)"
          value={profile.deficitTarget}
          onChange={(deficitTarget) => updateProfile({ deficitTarget })}
          placeholder={`Automatic: ${auto}`}
        />
        <Note>Blank follows your goal. A negative number means a surplus.</Note>
      </div>

      {hasKey && <Button variant="destructive" size="sm" onClick={remove}>Remove key and Garmin data</Button>}
    </div>
  );
}
