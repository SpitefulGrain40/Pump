import { describe, it, expect, vi, afterEach } from 'vitest';
import { sendMessage } from './providers';

const settings = { provider: 'anthropic', anthropicKey: 'k', anthropicModel: 'claude-sonnet-4-6', enableWebSearch: true };
const reply = (content, stop_reason = 'end_turn') => new Response(JSON.stringify({ content, stop_reason, usage: {} }));
const text = (t) => ({ type: 'text', text: t });
const thinking = { type: 'thinking', thinking: '', signature: 's' };
const sent = (fetchMock, i = 0) => JSON.parse(fetchMock.mock.calls[i][1].body);
afterEach(() => vi.unstubAllGlobals());

describe('Anthropic requests', () => {
  it('uses the newest model of the saved family, with room to think', async () => {
    const f = vi.fn(async () => reply([thinking, text('Hello')]));
    vi.stubGlobal('fetch', f);
    expect((await sendMessage(settings, [{ role: 'user', content: 'hi' }], 'sys')).content).toBe('Hello');
    expect(sent(f).model).toBe('claude-sonnet-5-6');
    expect(sent(f).max_tokens).toBe(16000);
  });
  it('continues a paused web search, sending the blocks back unchanged', async () => {
    const paused = [thinking, text('Looking. ')];
    const f = vi.fn().mockResolvedValueOnce(reply(paused, 'pause_turn')).mockResolvedValueOnce(reply([text('Found it.')]));
    vi.stubGlobal('fetch', f);
    const out = await sendMessage(settings, [{ role: 'user', content: 'hi' }], null);
    expect(out.content).toBe('Looking. Found it.');
    expect(sent(f, 1).messages.at(-1)).toEqual({ role: 'assistant', content: paused });
  });
  it('says so instead of showing an empty reply', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply([], 'refusal')));
    expect((await sendMessage(settings, [{ role: 'user', content: 'x' }], null)).content).toMatch(/declined/);
    vi.stubGlobal('fetch', vi.fn(async () => reply([thinking], 'max_tokens')));
    expect((await sendMessage(settings, [{ role: 'user', content: 'x' }], null)).content).toMatch(/cut off/);
    vi.stubGlobal('fetch', vi.fn(async () => reply([thinking])));
    expect((await sendMessage(settings, [{ role: 'user', content: 'x' }], null)).content).toMatch(/No reply/);
  });
});
