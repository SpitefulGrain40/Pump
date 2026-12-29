import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { suggestTimes } from './reminders';
import {
  enableReminders, disableReminders, syncReminders, reportMealLogged, readState, readTimes,
} from '../services/reminders';

const meal = (day, hour, minute) => ({ timestamp: new Date(2026, 11, day, hour, minute).toISOString() });

describe('suggestTimes', () => {
  it('takes the usual time of each meal with enough entries', () => {
    const meals = [20, 21, 22, 23, 24].flatMap((d) => [meal(d, 8, 12), meal(d, 19, 41)]);
    meals.push(meal(24, 13, 0), meal(25, 0, 0));
    expect(suggestTimes(meals, new Date(2026, 11, 29))).toEqual(['08:10', '19:40']);
  });
  it('ignores old entries', () => {
    expect(suggestTimes([1, 2, 3, 4, 5].map((d) => meal(d, 8, 0)), new Date(2027, 2, 1))).toEqual([]);
  });
});

describe('this device', () => {
  let calls;
  let subscription;
  const sent = () => calls.map(([url, init]) => [new URL(url).pathname, JSON.parse(init.body)]);

  beforeEach(() => {
    localStorage.clear();
    calls = [];
    subscription = { endpoint: 'https://fcm.googleapis.com/x', unsubscribe: vi.fn() };
    const pushManager = { getSubscription: async () => subscription, subscribe: async () => subscription };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager }) } });
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: async () => 'granted' });
    vi.stubGlobal('fetch', vi.fn(async (...args) => { calls.push(args); return new Response('{"ok":true}'); }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('subscribes with the times and remembers it is on', async () => {
    await enableReminders();
    const [[path, body]] = sent();
    expect(path).toBe('/subscribe');
    expect(body).toMatchObject({ endpoint: subscription.endpoint, times: readTimes() });
    expect(body.deviceId).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(readState().enabled).toBe(true);
  });
  it('stays off when notifications are blocked', async () => {
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: async () => 'denied' });
    await expect(enableReminders()).rejects.toMatchObject({ code: 'blocked' });
    expect(readState().enabled).toBe(false);
    expect(calls).toHaveLength(0);
  });
  it('sends nothing while off, and reports meals once on', async () => {
    reportMealLogged(1);
    await syncReminders();
    expect(calls).toHaveLength(0);
    await enableReminders();
    reportMealLogged(123);
    expect(sent().at(-1)).toEqual(['/logged', { deviceId: readState().deviceId, at: 123 }]);
  });
  it('stops notifications even when turned off offline', async () => {
    await enableReminders();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await disableReminders();
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(readState().enabled).toBe(false);
  });
  it('replaces a subscription made with an older signing key', async () => {
    subscription.options = { applicationServerKey: new Uint8Array([1, 2, 3]).buffer };
    await enableReminders();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });
  it('tells the server the last logged meal when it re-registers', async () => {
    await enableReminders();
    reportMealLogged(456);
    await syncReminders();
    expect(sent().at(-1)[1].lastLogged).toBe(456);
  });
  it('removes the subscription when turned off', async () => {
    await enableReminders();
    await disableReminders();
    expect(sent().at(-1)[0]).toBe('/unsubscribe');
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(readState().enabled).toBe(false);
  });
});
