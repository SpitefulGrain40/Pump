// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import relay from '../../relay/index.js';

const ORIGIN = 'https://spitefulgrain40.github.io';
const SATIS_TEST = 'https://satis-test.spitefulgrain40.workers.dev';
const req = (query = 'from=2026-12-01&to=2026-12-02', { method = 'GET', origin = ORIGIN, key = 'k' } = {}) =>
  new Request(`https://relay.test/data?${query}`, {
    method,
    headers: { Origin: origin, ...(key ? { Authorization: `ApiKey ${key}` } : {}) },
  });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

const DAILY = { data: [{ calendarDate: '2026-12-01', includesWellnessData: true,
  calories: { burnedResting: 2450, burnedActive: 493, burnedTotal: 2943 },
  wellnessChronology: { endTimestampLocal: '2026-12-02T00:00:00.0', totalDurationInMillis: 86400000 } }] };
const ACTS = [{ activityId: 1, activityName: 'Strength', startTimeLocal: '2026-12-01 15:00:38',
  activityType: { typeKey: 'strength_training' }, duration: 7008.5, calories: 562, averageHR: 92, maxHR: 156,
  ownerFullName: 'Someone', ownerProfileImageUrlLarge: 'https://x' }];

function mockGarmin({ tokenStatus = 200, dropFirst = false } = {}) {
  let dropped = false;
  const fetchMock = vi.fn(async (url) => {
    if (dropFirst && !dropped) { dropped = true; throw new TypeError('reset'); }
    if (url.includes('/token')) return new Response('jwt', { status: tokenStatus });
    if (url.includes('dailysummaries')) return json(DAILY);
    return json(ACTS);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
afterEach(() => vi.unstubAllGlobals());

describe('relay', () => {
  it('allows the live origin on preflight and no other', async () => {
    const ok = await relay.fetch(req(undefined, { method: 'OPTIONS' }));
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const bad = await relay.fetch(req(undefined, { method: 'OPTIONS', origin: 'https://evil.example' }));
    expect(bad.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('allows the Satis test site', async () => {
    const res = await relay.fetch(req(undefined, { method: 'OPTIONS', origin: SATIS_TEST }));
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(SATIS_TEST);
  });
  it('rejects a missing key and an over-long or malformed range without calling Garmin', async () => {
    const fetchMock = mockGarmin();
    expect((await relay.fetch(req(undefined, { key: null }))).status).toBe(401);
    expect((await relay.fetch(req('from=2026-11-01&to=2026-12-02'))).status).toBe(400);
    expect((await relay.fetch(req('from=nope&to=2026-12-02'))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('reports a rejected key and rate limiting distinctly', async () => {
    mockGarmin({ tokenStatus: 401 });
    const rejected = await relay.fetch(req());
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toEqual({ error: 'key_rejected' });
    mockGarmin({ tokenStatus: 429 });
    expect((await relay.fetch(req())).status).toBe(429);
  });
  it('returns only the fields the app uses', async () => {
    mockGarmin();
    const res = await relay.fetch(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = await res.json();
    expect(body.days).toEqual([{ date: '2026-12-01', resting: 2450, active: 493, total: 2943,
      coveredHours: 24, asOf: '2026-12-02T00:00:00.0', hasData: true }]);
    expect(body.activities).toEqual([{ id: 1, name: 'Strength', type: 'strength_training',
      start: '2026-12-01 15:00:38', durationSec: 7009, calories: 562, avgHr: 92, maxHr: 156 }]);
  });
  it('retries a dropped connection', async () => {
    mockGarmin({ dropFirst: true });
    expect((await relay.fetch(req())).status).toBe(200);
  });
});
