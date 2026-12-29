// @vitest-environment node
/* global Buffer */
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker, { ReminderDevice, nextDue, vapidHeader } from '../../reminders/index.js';

const at = (iso) => Date.parse(iso);
const iso = (ms) => new Date(ms).toISOString();
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const ORIGIN = 'https://spitefulgrain40.github.io';
const SATIS_TEST = 'https://satis-test.spitefulgrain40.workers.dev';
const DEVICE = 'd'.repeat(43);

async function keys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { env: { VAPID_PRIVATE_KEY: JSON.stringify(jwk), VAPID_PUBLIC_KEY: 'PUB' }, publicKey: pair.publicKey };
}

function fakeState() {
  const data = new Map();
  let alarm = null;
  return {
    data,
    get alarm() { return alarm; },
    storage: {
      get: async (k) => data.get(k),
      put: async (k, v) => { data.set(k, v); },
      deleteAll: async () => { data.clear(); },
      setAlarm: async (t) => { alarm = t; },
      deleteAlarm: async () => { alarm = null; },
    },
  };
}
const post = (path, body) => new Request(`https://r.test${path}`, { method: 'POST', body: JSON.stringify(body) });
const sub = { endpoint: ENDPOINT, times: ['08:30', '13:00'], timeZone: 'Europe/London' };
const pushed = (status = 201) => {
  const f = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal('fetch', f);
  return f;
};
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('nextDue', () => {
  it('picks the next of the times, today or tomorrow', () => {
    expect(iso(nextDue(['08:30', '13:00'], 'Europe/London', at('2027-01-05T09:00:00Z')))).toBe('2027-01-05T13:00:00.000Z');
    expect(iso(nextDue(['08:30'], 'Europe/London', at('2027-01-05T09:00:00Z')))).toBe('2027-01-06T08:30:00.000Z');
  });
  it('keeps local time across the clocks changing', () => {
    expect(iso(nextDue(['08:30'], 'Europe/London', at('2027-03-27T12:00:00Z')))).toBe('2027-03-28T07:30:00.000Z');
    expect(iso(nextDue(['08:30'], 'Europe/London', at('2027-10-30T12:00:00Z')))).toBe('2027-10-31T08:30:00.000Z');
  });
});

describe('vapidHeader', () => {
  it('signs a short-lived token for the push service with no personal details', async () => {
    const { env, publicKey } = await keys();
    const header = await vapidHeader(ENDPOINT, env);
    const [, token] = /^vapid t=([^,]+), k=PUB$/.exec(header);
    const [h, p, sig] = token.split('.');
    const claims = JSON.parse(Buffer.from(p, 'base64url'));
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.sub).toBe('https://spitefulgrain40.github.io/Pump/');
    expect(claims.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey,
      Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${h}.${p}`))).toBe(true);
  });
});

describe('a device', () => {
  const setup = async (now = '2027-01-05T07:00:00Z', body = sub) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(now));
    const state = fakeState();
    const { env } = await keys();
    const device = new ReminderDevice(state, env);
    const res = await device.fetch(post('/subscribe', body));
    return { state, device, res };
  };
  const fire = async (device, state, when) => { vi.setSystemTime(at(when ?? iso(state.alarm))); await device.alarm(); };

  it('schedules the next reminder, keeping only what it needs', async () => {
    const { state } = await setup(undefined, { ...sub, food: 'cake' });
    expect(iso(state.alarm)).toBe('2027-01-05T08:30:00.000Z');
    expect([...state.data.keys()].sort()).toEqual(['due', 'endpoint', 'lastSeen', 'timeZone', 'times']);
  });
  it('refuses unknown push hosts, bad times and too many of them', async () => {
    for (const body of [{ ...sub, endpoint: 'https://fcm.googleapis.com:8443/x' }, { ...sub, endpoint: 'https://evil.example/x' }, { ...sub, endpoint: 'http://fcm.googleapis.com/x' },
      { ...sub, times: ['25:00'] }, { ...sub, times: ['1:00', '2:00', '3:00', '4:00', '5:00'] }, { ...sub, timeZone: 'Mars/Base' }]) {
      expect((await setup(undefined, body)).res.status).toBe(400);
    }
  });
  it('pushes with no content, then schedules the following one', async () => {
    const { state, device } = await setup();
    const f = pushed();
    await fire(device, state);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(init.body).toBe('');
    expect(init.redirect).toBe('manual');
    expect(init.headers.TTL).toBeDefined();
    expect(iso(state.alarm)).toBe('2027-01-05T13:00:00.000Z');
  });
  it('skips a meal already logged in the last 90 minutes', async () => {
    const { state, device } = await setup();
    vi.setSystemTime(at('2027-01-05T07:45:00Z'));
    await device.fetch(post('/logged', { at: Date.now() }));
    const f = pushed();
    await fire(device, state);
    expect(f).not.toHaveBeenCalled();
    expect(iso(state.alarm)).toBe('2027-01-05T13:00:00.000Z');
  });
  it('judges each of two close times on its own, and never pushes one twice', async () => {
    const { state, device } = await setup(undefined, { ...sub, times: ['12:00', '12:30'] });
    const f = pushed();
    await fire(device, state);
    vi.setSystemTime(at('2027-01-05T12:10:00Z'));
    await device.fetch(post('/logged', { at: Date.now() }));
    const second = iso(state.alarm);
    expect(second).toBe('2027-01-05T12:30:00.000Z');
    await fire(device, state, second);
    await fire(device, state, second);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('does not lose a due reminder if the app re-registers just before it fires', async () => {
    const { state, device } = await setup();
    vi.setSystemTime(at('2027-01-05T08:30:01Z'));
    await device.fetch(post('/subscribe', sub));
    expect(iso(state.alarm)).toBe('2027-01-05T08:30:00.000Z');
  });
  it('accepts the last logged time when the app re-registers', async () => {
    const { state, device } = await setup();
    await device.fetch(post('/subscribe', { ...sub, lastLogged: at('2027-01-05T06:00:00Z') }));
    expect(state.data.get('lastLogged')).toBe(at('2027-01-05T06:00:00Z'));
  });
  it('limits test notifications', async () => {
    const { device } = await setup();
    const f = pushed();
    expect((await device.fetch(post('/test', {}))).status).toBe(200);
    expect((await device.fetch(post('/test', {}))).status).toBe(429);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('drops a reminder that fires more than an hour late', async () => {
    const { state, device } = await setup();
    const f = pushed();
    await fire(device, state, '2027-01-05T10:00:00Z');
    expect(f).not.toHaveBeenCalled();
  });
  it('forgets a device the push service no longer knows, or one unused for 60 days', async () => {
    let { state, device } = await setup();
    pushed(410);
    await fire(device, state);
    expect(state.data.size).toBe(0);
    ({ state, device } = await setup());
    const f = pushed();
    await fire(device, state, '2027-03-20T08:30:00Z');
    expect(state.data.size).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });
  it('sends a test on request and deletes everything on unsubscribe', async () => {
    const { state, device } = await setup();
    const f = pushed();
    expect((await device.fetch(post('/test', {}))).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
    await device.fetch(post('/unsubscribe', {}));
    expect(state.data.size).toBe(0);
    expect(state.alarm).toBeNull();
  });
});

describe('the worker', () => {
  const env = () => {
    const stub = { fetch: vi.fn(async () => Response.json({ ok: true })) };
    return { stub, DEVICES: { idFromName: vi.fn((n) => n), get: () => stub } };
  };
  const call = (e, { origin = ORIGIN, path = '/logged', body = { deviceId: DEVICE }, method = 'POST' } = {}) =>
    worker.fetch(new Request(`https://r.test${path}`, { method, headers: { Origin: origin },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }), e);

  it('serves only the app, and addresses a device by a hash of its secret', async () => {
    const e = env();
    expect((await call(e)).headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(e.DEVICES.idFromName.mock.calls[0][0]).toMatch(/^[0-9a-f]{64}$/);
    expect((await call(env(), { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call(env(), { body: { deviceId: 'short' } })).status).toBe(400);
    expect((await call(env(), { path: '/other' })).status).toBe(404);
  });
  it('serves the Satis test site', async () => {
    const res = await call(env(), { origin: SATIS_TEST });
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(SATIS_TEST);
  });
});
