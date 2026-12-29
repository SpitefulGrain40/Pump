// The newest Claude model in each family (checked against Anthropic's docs,
// Dec 2026). Update the ids here when new ones ship: saved choices are matched by
// family, so they follow. Check the model's migration guide first; new
// generations can change how replies are shaped.
export const CLAUDE_MODELS = [
  { family: 'sonnet', id: 'claude-sonnet-5-6', label: 'Latest Sonnet (5.6): recommended' },
  { family: 'opus', id: 'claude-opus-5-6', label: 'Latest Opus (5.6): 2x Sonnet price' },
  { family: 'haiku', id: 'claude-haiku-5-5', label: 'Latest Haiku (5.5): fastest, cheapest' },
  { family: 'fable', id: 'claude-fable-5-2', label: 'Latest Fable (5.2): 4x Sonnet price' },
];

export const latestModel = (family) => (CLAUDE_MODELS.find((m) => m.family === family) ?? CLAUDE_MODELS[0]).id;

// Older Anthropic ids move to the newest of their family. OpenRouter ids
// (vendor/model) and anything unrecognised are left as they are.
export function upgradeModelId(id) {
  if (!id) return latestModel('sonnet');
  if (id.includes('/')) return id;
  const family = /^claude-.*?(fable|opus|sonnet|haiku)/.exec(id)?.[1];
  return family ? latestModel(family) : id;
}

// Whether a reply is safe to save as memory: never a refusal notice, a truncated
// summary or nothing. (The CLI proxy gives no stopReason.)
export const isUsableSummary = ({ content, stopReason } = {}) =>
  !!content?.trim() && stopReason !== 'refusal' && stopReason !== 'max_tokens';

// Replies can start with a thinking block, so never read content[0].
export const textFromContent = (content) =>
  (content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
