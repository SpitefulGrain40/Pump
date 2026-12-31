// Satis food reminders: one Durable Object per device with an alarm for the next
// reminder. Stores only the push address, times, time zone and when a meal was
// last logged. Pushes carry no content: the app's service worker words them.

const ORIGINS = [
  'https://spitefulgrain40.github.io',
  'https://satis-test.spitefulgrain40.workers.dev',
  'http://localhost:5173',
  'http://localhost:4173',
];
// Contact claim for push services: the app's address, not anyone's email.
const CONTACT = 'https://spitefulgrain40.github.io/Pump/';
// Only real push services are ever called, whatever a caller sends.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const DEVICE_ID = /^[A-Za-z0-9_-]{32,64}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_TIMES = 4;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const LOGGED_WINDOW = 90 * MINUTE;
const MAX_LATE = 60 * MINUTE;
const UNUSED_AFTER = 60 * DAY;
const TEST_GAP = 30 * 1000;

const wallClock = (ms, timeZone) => Object.fromEntries(
  new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(ms).map((p) => [p.type, p.value]),
);

// Milliseconds the zone is ahead of UTC at that moment.
function offsetAt(ms, timeZone) {
  const c = wallClock(ms, timeZone);
  return Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute) - Math.floor(ms / MINUTE) * MINUTE;
}

// The first of the local "HH:MM" times strictly after `now`.
export function nextDue(times, timeZone, now) {
  const today = wallClock(now, timeZone);
  const candidates = [];
  for (let ahead = 0; ahead <= 2; ahead++) {
    for (const time of times) {
      const [hour, minute] = time.split(':').map(Number);
      const asUtc = Date.UTC(today.year, today.month - 1, Number(today.day) + ahead, hour, minute);
      // Correct twice so a change of clocks between the guess and the answer is allowed for.
      const guess = asUtc - offsetAt(asUtc, timeZone);
      candidates.push(asUtc - offsetAt(guess, timeZone));
    }
  }
  return Math.min(...candidates.filter((t) => t > now));
}

const base64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encode = (obj) => base64url(new TextEncoder().encode(JSON.stringify(obj)));

export async function vapidHeader(endpoint, env) {
  const key = await crypto.subtle.importKey(
    'jwk', JSON.parse(env.VAPID_PRIVATE_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT,
  })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${base64url(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

function validSubscription({ endpoint, times, timeZone } = {}) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.port !== '' || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return false;
    new Intl.DateTimeFormat('en-GB', { timeZone });
  } catch {
    return false;
  }
  return typeof timeZone === 'string' && Array.isArray(times) && times.length >= 1
    && times.length <= MAX_TIMES && times.every((t) => TIME.test(t));
}

export class ReminderDevice {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async forget() {
    await this.state.storage.deleteAlarm();
    await this.state.storage.deleteAll();
  }

  // Returns the push service's status; a device it no longer knows is deleted.
  async push(endpoint) {
    const res = await fetch(endpoint, {
      method: 'POST',
      // An empty body so the request states a length of zero.
      body: '',
      redirect: 'manual',
      headers: { Authorization: await vapidHeader(endpoint, this.env), TTL: '3600', Urgency: 'high' },
    });
    if (res.status === 404 || res.status === 410) await this.forget();
    return res.status;
  }

  // Remembers which reminder the alarm is for, so it is judged as that one.
  async schedule(times, timeZone, now) {
    const due = nextDue(times, timeZone, now);
    await this.state.storage.put('due', due);
    await this.state.storage.setAlarm(due);
  }

  async fetch(request) {
    const { storage } = this.state;
    const path = new URL(request.url).pathname;
    const body = await request.json().catch(() => ({}));

    if (path === '/subscribe') {
      if (!validSubscription(body)) return Response.json({ error: 'bad_subscription' }, { status: 400 });
      const now = Date.now();
      const [due, oldTimes] = await Promise.all([storage.get('due'), storage.get('times')]);
      await storage.put('endpoint', body.endpoint);
      await storage.put('times', body.times);
      await storage.put('timeZone', body.timeZone);
      await storage.put('lastSeen', now);
      if (Number.isFinite(body.lastLogged)) await storage.put('lastLogged', Math.min(body.lastLogged, now));
      // Leave a reminder that is due this moment (and not yet run) in place.
      const stillPending = due <= now && now - due <= MAX_LATE && String(oldTimes) === String(body.times)
        && (await storage.get('lastSent')) !== due;
      if (!stillPending) await this.schedule(body.times, body.timeZone, now);
      return Response.json({ ok: true });
    }
    if (path === '/unsubscribe') {
      await this.forget();
      return Response.json({ ok: true });
    }
    const endpoint = await storage.get('endpoint');
    if (!endpoint) return Response.json({ error: 'not_subscribed' }, { status: 404 });
    if (path === '/logged') {
      // A time in the future would silence reminders indefinitely.
      if (Number.isFinite(body.at)) await storage.put('lastLogged', Math.min(body.at, Date.now()));
      await storage.put('lastSeen', Date.now());
      return Response.json({ ok: true });
    }
    if (Date.now() - (await storage.get('lastTest') ?? 0) < TEST_GAP) {
      return Response.json({ error: 'too_soon' }, { status: 429 });
    }
    await storage.put('lastTest', Date.now());
    const status = await this.push(endpoint);
    return status < 300
      ? Response.json({ ok: true })
      : Response.json({ error: 'push_failed', status }, { status: 502 });
  }

  async alarm() {
    const { storage } = this.state;
    const [endpoint, times, timeZone, lastLogged, lastSeen, due, lastSent] = await Promise.all(
      ['endpoint', 'times', 'timeZone', 'lastLogged', 'lastSeen', 'due', 'lastSent'].map((k) => storage.get(k)),
    );
    if (!endpoint) return;
    const now = Date.now();
    if (now - lastSeen > UNUSED_AFTER) return this.forget();

    // Alarms can run more than once: `lastSent` stops a second push.
    const onTime = due <= now && now - due <= MAX_LATE && lastSent !== due;
    const logged = lastLogged && lastLogged > due - LOGGED_WINDOW;
    // Schedule first, so a failed push can't stop future reminders.
    await this.schedule(times, timeZone, now);
    if (onTime && !logged) {
      await storage.put('lastSent', due);
      try {
        await this.push(endpoint);
      } catch (e) {
        console.error('push failed', e.message);
      }
    }
  }
}

const sha256 = async (text) => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))),
  (b) => b.toString(16).padStart(2, '0'),
).join('');

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = ORIGINS.includes(origin);
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (allowed) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    }
    const reply = (body, status) => Response.json(body, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!allowed) return reply({ error: 'forbidden' }, 403);

    const path = new URL(request.url).pathname;
    if (request.method !== 'POST' || !['/subscribe', '/unsubscribe', '/logged', '/test'].includes(path)) {
      return reply({ error: 'not_found' }, 404);
    }
    const body = await request.json().catch(() => null);
    if (!DEVICE_ID.test(body?.deviceId ?? '')) return reply({ error: 'bad_device' }, 400);

    try {
      const stub = env.DEVICES.get(env.DEVICES.idFromName(await sha256(body.deviceId)));
      const res = await stub.fetch(new Request(`https://device${path}`, { method: 'POST', body: JSON.stringify(body) }));
      return reply(await res.json(), res.status);
    } catch (e) {
      console.error('request failed', e.message);
      return reply({ error: 'server' }, 500);
    }
  },
};
