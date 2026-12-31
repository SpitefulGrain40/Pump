import { useState } from 'react';
import { ArrowSquareOutIcon, EyeIcon, EyeSlashIcon, SpinnerGapIcon } from '@phosphor-icons/react';
import { useSettings } from '../../hooks/useSettings';
import { testConnection } from '../../services/ai';
import { CLAUDE_MODELS, OPENROUTER_MODELS, upgradeModelId } from '../../utils/models';
import { explainError } from '../../utils/aiErrors';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { LINK, Option, Select } from './parts';

const PROVIDERS = {
  openrouter: { name: 'OpenRouter', keyField: 'openrouterKey', modelField: 'model', models: OPENROUTER_MODELS, keysPage: 'https://openrouter.ai/keys' },
  anthropic: { name: 'Anthropic', keyField: 'anthropicKey', modelField: 'anthropicModel', models: CLAUDE_MODELS, keysPage: 'https://console.anthropic.com/settings/keys' },
  cli: { name: 'CLI', modelField: 'anthropicModel', models: CLAUDE_MODELS },
};

export default function AiSettings() {
  const { aiSettings, updateAISettings, isConfigured } = useSettings();
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  const provider = PROVIDERS[aiSettings.provider] ?? PROVIDERS.anthropic;
  // A result only stands for the settings it was run with
  const update = (changes) => {
    updateAISettings(changes);
    setResult(null);
  };

  const test = async () => {
    setTesting(true);
    setResult(null);
    setResult(await testConnection(aiSettings));
    setTesting(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(PROVIDERS).map(([id, { name }]) => (
          <Option key={id} selected={provider === PROVIDERS[id]} onClick={() => update({ provider: id })} className="text-[13px] font-semibold">{name}</Option>
        ))}
      </div>

      {provider.keyField ? (
        <div>
          <div className="relative">
            <Input
              label="API key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              value={aiSettings[provider.keyField] ?? ''}
              onChange={(e) => update({ [provider.keyField]: e.target.value })}
              placeholder={`Paste your ${provider.name} key`}
              style={{ paddingRight: 48 }}
            />
            <button type="button" onClick={() => setShowKey(!showKey)} aria-label={showKey ? 'Hide key' : 'Show key'} className="absolute right-0.5 bottom-0.5 w-11 h-11 flex items-center justify-center text-text-muted">
              {showKey ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          <a href={provider.keysPage} target="_blank" rel="noopener noreferrer" className={`min-h-11 inline-flex items-center gap-1.5 text-[13px] ${LINK}`}>
            <ArrowSquareOutIcon size={16} />Get an {provider.name} key
          </a>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-surface border border-border text-xs text-text-muted space-y-1.5">
          <p className="font-semibold text-warning">For development on this computer. Uses no API tokens.</p>
          <p>Start this before using Coach:</p>
          <code className="block text-text">node scripts/satis-cli-proxy.cjs</code>
        </div>
      )}

      <Select label="Model" value={upgradeModelId(aiSettings[provider.modelField] || provider.models[0].id)} onChange={(e) => update({ [provider.modelField]: e.target.value })}>
        {provider.models.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </Select>

      <Button variant="secondary" onClick={test} disabled={testing || !isConfigured()} style={{ width: '100%' }}>
        {testing && <SpinnerGapIcon size={18} className="animate-spin" />}
        {testing ? 'Testing…' : 'Test connection'}
      </Button>
      {result && (
        <p role="status" className={`text-[13px] ${result.success ? 'text-success' : 'text-danger'}`}>
          {result.success ? `Connected in ${(result.latency / 1000).toFixed(1)} seconds.` : `${explainError(result, "That didn't work. Check your key and model, then try again.").text}`}
        </p>
      )}
    </div>
  );
}
