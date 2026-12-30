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

// OpenRouter writes the same models as anthropic/claude-sonnet-5.6
const openRouterId = (id) => `anthropic/${id.replace(/-(\d+)-(\d+)$/, '-$1.$2')}`;

// Checked against OpenRouter's own list, Dec 2026
export const OPENROUTER_MODELS = [
  ...CLAUDE_MODELS.map(({ id, label }) => ({ id: openRouterId(id), label })),
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini: cheap' },
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash: fast' },
  { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B: free, with limits' },
];

// OpenRouter models we used to offer that it no longer lists
const RETIRED = {
  'google/gemini-2.0-flash-001': 'google/gemini-3.8-flash',
  'minimax/minimax-m2.5:free': 'google/gemma-4-31b-it:free',
  'meta-llama/llama-3.3-70b-instruct:free': 'google/gemma-4-31b-it:free',
};

export const latestOpenRouterModel = (family) => openRouterId(latestModel(family));

// Older Claude ids, direct or through OpenRouter, move to the newest of their
// family. Anything unrecognised is left as it is.
export function upgradeModelId(id) {
  if (!id) return latestModel('sonnet');
  const family = /^(?:anthropic\/)?claude-.*?(fable|opus|sonnet|haiku)/.exec(id)?.[1];
  if (!family) return RETIRED[id] ?? id;
  return id.includes('/') ? latestOpenRouterModel(family) : latestModel(family);
}

// Whether a reply is safe to save as memory: never a refusal notice, a truncated
// summary or nothing. (The CLI proxy gives no stopReason.)
export const isUsableSummary = ({ content, stopReason } = {}) =>
  !!content?.trim() && stopReason !== 'refusal' && stopReason !== 'max_tokens';

// Replies can start with a thinking block, so never read content[0].
export const textFromContent = (content) =>
  (content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
