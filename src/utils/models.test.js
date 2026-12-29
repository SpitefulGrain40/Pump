import { describe, it, expect } from 'vitest';
import { CLAUDE_MODELS, latestModel, upgradeModelId, textFromContent } from './models';

describe('Claude models', () => {
  it('offers the newest of each family', () => {
    expect(CLAUDE_MODELS.map((m) => m.id)).toEqual(
      ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5', 'claude-fable-5-2']);
  });
  it('moves a saved older choice to the newest of the same family', () => {
    expect(upgradeModelId('claude-sonnet-4-6')).toBe(latestModel('sonnet'));
    expect(upgradeModelId('claude-opus-4-20250514')).toBe(latestModel('opus'));
    expect(upgradeModelId('claude-haiku-4-5-20251001')).toBe(latestModel('haiku'));
    expect(upgradeModelId('claude-3-5-haiku-20241022')).toBe(latestModel('haiku'));
    expect(upgradeModelId(undefined)).toBe(latestModel('sonnet'));
  });
  it('leaves OpenRouter ids alone', () => {
    expect(upgradeModelId('openai/gpt-4o-mini')).toBe('openai/gpt-4o-mini');
  });
  it('reads text from a reply that starts with a thinking block', () => {
    expect(textFromContent([{ type: 'thinking', thinking: '' }, { type: 'text', text: ' {"a":1} ' }])).toBe('{"a":1}');
    expect(textFromContent(undefined)).toBe('');
  });
});
