import { describe, it, expect } from 'vitest';
import { CLAUDE_MODELS, OPENROUTER_MODELS, latestModel, latestOpenRouterModel, upgradeModelId, textFromContent, isUsableSummary } from './models';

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
  it('does the same for Claude through OpenRouter', () => {
    expect(latestOpenRouterModel('sonnet')).toBe('anthropic/claude-sonnet-5.6');
    expect(upgradeModelId('anthropic/claude-sonnet-4-6')).toBe('anthropic/claude-sonnet-5.6');
    expect(upgradeModelId('anthropic/claude-haiku-4-5-20251001')).toBe('anthropic/claude-haiku-5.5');
    expect(upgradeModelId('anthropic/claude-3-5-haiku-20241022')).toBe('anthropic/claude-haiku-5.5');
  });
  it('moves off OpenRouter models that are gone and leaves the rest alone', () => {
    expect(upgradeModelId('google/gemini-2.0-flash-001')).toBe('google/gemini-3.8-flash');
    expect(upgradeModelId('openai/gpt-4o-mini')).toBe('openai/gpt-4o-mini');
    expect(upgradeModelId('someone/else')).toBe('someone/else');
    for (const { id } of OPENROUTER_MODELS) expect(upgradeModelId(id)).toBe(id);
  });
  it('reads text from a reply that starts with a thinking block', () => {
    expect(textFromContent([{ type: 'thinking', thinking: '' }, { type: 'text', text: ' {"a":1} ' }])).toBe('{"a":1}');
    expect(textFromContent(undefined)).toBe('');
  });
});

describe('isUsableSummary', () => {
  it('rejects anything that must not replace saved memory', () => {
    expect(isUsableSummary({ content: 'Themes so far', stopReason: 'end_turn' })).toBe(true);
    expect(isUsableSummary({ content: 'From the CLI proxy' })).toBe(true);
    expect(isUsableSummary({ content: 'Claude declined to answer that one.', stopReason: 'refusal' })).toBe(false);
    expect(isUsableSummary({ content: 'half a summ', stopReason: 'max_tokens' })).toBe(false);
    expect(isUsableSummary({ content: '  ', stopReason: 'end_turn' })).toBe(false);
  });
});
