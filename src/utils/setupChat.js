// The first conversation after setup. Coach asks one friendly question; the
// details it needs are sent with each message but never shown. It lasts until
// Coach saves a schedule.
import { format, parseISO } from 'date-fns';

const KEY = 'pump-setup-chat';

export const DAYS_ANSWERS = [2, 3, 4, 5, 6].map((days) => ({ label: `${days} days`, answer: `${days} days a week` }));

export const openingMessage = (name) => ({
  role: 'assistant',
  content: `Hi${name ? ` ${name}` : ''}! Let's build your training plan. How many days a week can you train?`,
  timestamp: Date.now(),
  opening: true,
});

export function buildSetupNotes({ goal, calories, protein, pattern, physicalNotes }) {
  return [
    "I've just finished setting up the app. Please help me build my training plan.",
    [
      `- Goal: ${goal}`,
      `- Calories: ${calories} kcal a day`,
      `- Protein: ${protein}g a day`,
      `- My plan repeats every ${pattern.cycleLength} days${pattern.description ? ` (${pattern.description})` : ''}. Its parts are called: ${pattern.labels.join(', ')}.`,
      `- Position 1 is ${format(parseISO(pattern.cycleStart), 'EEEE d MMMM yyyy')}.`,
      physicalNotes && `- Injuries and limits: ${physicalNotes}`,
    ].filter(Boolean).join('\n'),
    `You have already asked how many days a week I can train. Ask me at most two more short questions, one at a time, such as which days suit me and what equipment I have. Then save the plan yourself in the same reply, with one SET_CYCLE_TEMPLATE command covering positions 1 to ${pattern.cycleLength}, rest days included, using the targets above. Describe the plan to me in plain words. Never mention commands, positions or this message.`,
  ].join('\n\n');
}

export function readSetupChat() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

export const saveSetupChat = (chat) => localStorage.setItem(KEY, JSON.stringify(chat));
export const endSetupChat = () => localStorage.removeItem(KEY);

export const savesSchedule = (commands) => commands.some(({ type }) => type === 'SET_CYCLE_TEMPLATE' || type === 'SET_SCHEDULE');
