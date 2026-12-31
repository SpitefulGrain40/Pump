// Stateless relay between Satis and Garmin's Personal API (which refuses browser
// calls). The caller's own key is passed through; nothing is stored or logged.

const GARMIN = 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const ORIGINS = [
  'https://spitefulgrain40.github.io',
  'https://satis-test.spitefulgrain40.workers.dev',
  'http://localhost:5173',
  'http://localhost:4173',
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 31;

class Failure extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function headersFor(request) {
  const origin = request.headers.get('Origin');
  const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'Authorization';
    headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

async function garmin(path, options) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(GARMIN + path, options);
      if (res.status === 401 || res.status === 403) throw new Failure(401, 'key_rejected');
      if (res.status === 429) throw new Failure(429, 'rate_limited');
      if (!res.ok) throw new Failure(502, 'garmin_unavailable');
      return await res.text();
    } catch (e) {
      if (e instanceof Failure) throw e;
      if (attempt >= 3) throw new Failure(502, 'garmin_unavailable');
    }
  }
}

const toDay = (row) => ({
  date: row.calendarDate,
  resting: row.calories?.burnedResting ?? 0,
  active: row.calories?.burnedActive ?? 0,
  total: row.calories?.burnedTotal ?? 0,
  coveredHours: (row.wellnessChronology?.totalDurationInMillis ?? 0) / 3.6e6,
  asOf: row.wellnessChronology?.endTimestampLocal ?? null,
  hasData: !!row.includesWellnessData,
});

const toActivity = (a) => ({
  id: a.activityId,
  name: a.activityName ?? '',
  type: a.activityType?.typeKey ?? 'other',
  start: a.startTimeLocal,
  durationSec: Math.round(a.duration ?? 0),
  calories: Math.round(a.calories ?? 0),
  avgHr: a.averageHR ?? null,
  maxHr: a.maxHR ?? null,
});

function parseRange(url) {
  const from = url.searchParams.get('from') ?? '';
  const to = url.searchParams.get('to') ?? '';
  if (!DATE.test(from) || !DATE.test(to)) throw new Failure(400, 'bad_range');
  const days = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
  if (!(days >= 1 && days <= MAX_DAYS)) throw new Failure(400, 'bad_range');
  return { from, to };
}

export default {
  async fetch(request) {
    const headers = headersFor(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    try {
      const url = new URL(request.url);
      if (request.method !== 'GET' || url.pathname !== '/data') throw new Failure(404, 'not_found');
      const key = /^ApiKey (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
      if (!key) throw new Failure(401, 'key_rejected');
      const { from, to } = parseRange(url);

      const token = (await garmin(TOKEN_PATH, {
        method: 'POST',
        headers: { Authorization: `ApiKey ${key}`, Accept: '*/*' },
      })).trim();
      const auth = { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
      const [daily, activities] = await Promise.all([
        garmin(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, auth),
        garmin(`/activitylist-service/activities/search/activities?start=0&limit=100&startDate=${from}&endDate=${to}`, auth),
      ]);

      return Response.json({
        days: (JSON.parse(daily).data ?? []).map(toDay),
        // An activity without a start time can't be placed on a day.
        activities: JSON.parse(activities).filter((a) => a.startTimeLocal).map(toActivity),
      }, { headers });
    } catch (e) {
      const failure = e instanceof Failure ? e : new Failure(502, 'garmin_unavailable');
      return Response.json({ error: failure.code }, { status: failure.status, headers });
    }
  },
};
