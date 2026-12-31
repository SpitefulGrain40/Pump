// Setup answers, saved as people go so a reload doesn't lose them. The API key
// is never part of this: it has its own place in the AI settings.
const KEY = 'pump-setup-draft';

export function readSetupDraft() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? { step: 0, answers: {} };
  } catch {
    return { step: 0, answers: {} };
  }
}

export function saveSetupDraft(step, { apiKey, ...answers }) {
  localStorage.setItem(KEY, JSON.stringify({ step, answers }));
}

export const clearSetupDraft = () => localStorage.removeItem(KEY);
