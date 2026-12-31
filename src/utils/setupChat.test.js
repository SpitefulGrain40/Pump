import { afterEach, describe, expect, it } from 'vitest';
import { parseAICommands } from '../services/ai/context';
import { buildSetupNotes, endSetupChat, openingMessage, readSetupChat, saveSetupChat, savesSchedule } from './setupChat';

const details = {
  goal: 'Cut. Lose about 0.75 kg a week',
  calories: '1,819–2,019',
  protein: '147–179',
  pattern: { cycleLength: 14, cycleStart: '2027-01-04', labels: ['A', 'B'], description: '' },
};

afterEach(() => localStorage.clear());

describe('setup chat', () => {
  it('opens with a question and no commands', () => {
    expect(openingMessage('Sam').content).toMatch(/^Hi Sam!.*How many days a week can you train\?$/);
    expect(openingMessage('').content).not.toMatch(/\[|undefined/);
  });

  it('tells Coach the plan details', () => {
    const notes = buildSetupNotes(details);
    expect(notes).toContain('Position 1 is Monday 4 January 2027');
    expect(notes).toContain('positions 1 to 14');
    expect(notes).not.toMatch(/undefined|false/);
  });

  it('lasts until it is ended', () => {
    saveSetupChat({ notes: 'x' });
    expect(readSetupChat()).toEqual({ notes: 'x' });
    endSetupChat();
    expect(readSetupChat()).toBeNull();
  });

  it('knows when a schedule was saved', () => {
    expect(savesSchedule([{ type: 'SAVE_MEMORY' }])).toBe(false);
    expect(savesSchedule([{ type: 'SET_CYCLE_TEMPLATE' }])).toBe(true);
  });
});

describe('unfinished commands', () => {
  it('are never shown', () => {
    const { cleanContent, incomplete } = parseAICommands('Here you go.\n[SET_SCHEDULE: {"2027-01-04": {"lunch": {"type": "push"');
    expect(cleanContent).toBe('Here you go.');
    expect(incomplete).toBe(true);
    expect(parseAICommands('Use [SET_SCHEDULE: ...] for that.').cleanContent).toBe('Use  for that.');
    expect(parseAICommands('Done.\n[SET_SCHEDULE: {"2027-01-04": "push"}]')).toMatchObject({ cleanContent: 'Done.', incomplete: false });
  });
});
