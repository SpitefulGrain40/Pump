import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchGarmin, refreshGarmin, readCache, saveSettings, removeKey } from './garmin';

const ok = { days: [{ date: '2026-12-01' }], activities: [] };
const respond = (body, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe('fetchGarmin', () => {
  it('sends the key in a header and the range in the query', async () => {
    const f = respond(ok);
    expect(await fetchGarmin('k1', { from: '2026-12-01', to: '2026-12-02' }, f)).toEqual(ok);
    const [url, opts] = f.mock.calls[0];
    expect(url).toContain('/data?from=2026-12-01&to=2026-12-02');
    expect(url).not.toContain('k1');
    expect(opts.headers.Authorization).toBe('ApiKey k1');
  });
  it('names the failure', async () => {
    await expect(fetchGarmin('k', {}, respond({ error: 'key_rejected' }, 401))).rejects.toMatchObject({ code: 'key_rejected' });
  });
  it('retries a dropped connection three times, then reports offline', async () => {
    const f = vi.fn(async () => { throw new TypeError('reset'); });
    await expect(fetchGarmin('k', {}, f, 0)).rejects.toMatchObject({ code: 'offline' });
    expect(f).toHaveBeenCalledTimes(3);
  });
});

describe('refreshGarmin', () => {
  it('does nothing without a key', async () => {
    const f = respond(ok);
    await refreshGarmin({ fetchImpl: f });
    expect(f).not.toHaveBeenCalled();
  });
  it('asks for 28 local days and caches the answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 29, 0, 30)); // just after local midnight
    saveSettings({ apiKey: 'k' });
    const f = respond(ok);
    await refreshGarmin({ fetchImpl: f });
    expect(f.mock.calls[0][0]).toContain('from=2026-12-02&to=2026-12-29');
    expect(readCache()).toMatchObject({ days: ok.days, error: null });
  });
  it('skips a fresh cache unless forced', async () => {
    saveSettings({ apiKey: 'k' });
    const f = respond(ok);
    await refreshGarmin({ fetchImpl: f });
    await refreshGarmin({ fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(1);
    await refreshGarmin({ fetchImpl: f, force: true });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('keeps old data and records why a refresh failed', async () => {
    saveSettings({ apiKey: 'k' });
    await refreshGarmin({ fetchImpl: respond(ok) });
    await refreshGarmin({ fetchImpl: respond({ error: 'key_rejected' }, 401), force: true });
    expect(readCache()).toMatchObject({ days: ok.days, error: 'key_rejected' });
  });
  it('backs off after a failure instead of calling on every app switch', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 29, 12, 0));
    saveSettings({ apiKey: 'k' });
    const limited = respond({ error: 'rate_limited' }, 429);
    await refreshGarmin({ fetchImpl: limited });
    await refreshGarmin({ fetchImpl: limited });
    vi.setSystemTime(new Date(2026, 11, 29, 12, 10));
    await refreshGarmin({ fetchImpl: limited });
    expect(limited).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(2026, 11, 29, 12, 20));
    await refreshGarmin({ fetchImpl: limited });
    expect(limited).toHaveBeenCalledTimes(2);
  });
  it('never retries a rejected key by itself', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    saveSettings({ apiKey: 'bad' });
    const rejected = respond({ error: 'key_rejected' }, 401);
    await refreshGarmin({ fetchImpl: rejected });
    vi.setSystemTime(Date.now() + 7 * 864e5);
    await refreshGarmin({ fetchImpl: rejected });
    expect(rejected).toHaveBeenCalledTimes(1);
    await refreshGarmin({ fetchImpl: rejected, force: true });
    expect(rejected).toHaveBeenCalledTimes(2);
  });
  it('drops cached data when the key changes or is removed', async () => {
    saveSettings({ apiKey: 'mine' });
    await refreshGarmin({ fetchImpl: respond(ok) });
    saveSettings({ apiKey: 'brother' });
    expect(readCache()).toBeNull();
    await refreshGarmin({ fetchImpl: respond(ok) });
    removeKey();
    expect(readCache()).toBeNull();
  });
});
