import { afterEach, describe, expect, it } from 'vitest';
import { clearSetupDraft, readSetupDraft, saveSetupDraft } from './setupDraft';

afterEach(() => localStorage.clear());

describe('setup draft', () => {
  it('keeps the step and answers, but never the API key', () => {
    saveSetupDraft(3, { apiKey: 'made-up-key', name: 'Sam' });
    expect(readSetupDraft()).toEqual({ step: 3, answers: { name: 'Sam' } });
    expect(JSON.stringify({ ...localStorage })).not.toContain('made-up-key');
  });

  it('starts from the beginning when there is none, or it is damaged', () => {
    expect(readSetupDraft()).toEqual({ step: 0, answers: {} });
    localStorage.setItem('pump-setup-draft', '{oops');
    expect(readSetupDraft().step).toBe(0);
  });

  it('can be cleared', () => {
    saveSetupDraft(2, { name: 'Sam' });
    clearSetupDraft();
    expect(localStorage.length).toBe(0);
  });
});
