# Garmin energy and workout views — design

**Date:** 2026-12-29 · **Status:** approved in chat ("write up the Garmin design and start building")

## Intent
See real calorie burn against food eaten, the deficit target against the actual
deficit, and Garmin workout data beside Satis's sets. Data refreshes when the app
opens. Works for Mike and Mike's brother (each with their own Garmin key);
friends without Garmin see no change.

## Goals
- Today: burned so far, likely burn by midnight, eaten, left to eat.
- Last 7 finished days: burned, eaten, deficit per day and average, against target.
- Sessions from Garmin (time, duration, kcal, average/max HR) with Satis sets alongside.
- Sessions and time by type for the last 7 days.
- Optional: Coach can read Garmin data (off by default).

## Non-goals
- No moving calorie target (food target stays steady; deficit judged over the week).
- No writing to Garmin. No sleep/HRV/body battery yet. No APK. No reminders or
  goal check-in (separate pieces of work).

## Approaches considered
1. **Stateless Cloudflare relay (chosen).** Garmin refuses browser calls (CORS
   preflight 403, tested). The relay forwards one person's key and stores nothing.
2. Android APK calling Garmin directly: no server, but excludes iPhone users and
   adds a second thing to release.
3. Scheduled job writing data into the site: would publish health data. Rejected.

## Evidence (tested 2026-12-29 with a real key)
- Token: `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token`,
  header `Authorization: ApiKey <key>`; response body is the JWT as plain text; 24h life.
- `GET /usersummary-service/v2/dailysummaries?startDate&endDate` → `{ data: [ {
  calendarDate, includesWellnessData, calories: { burnedResting, burnedActive,
  burnedTotal }, wellnessChronology: { endTimestampLocal, totalDurationInMillis } } ] }`
- `GET /activitylist-service/activities/search/activities?start&limit&startDate&endDate`
  → array of `{ activityId, activityName, startTimeLocal "YYYY-MM-DD HH:mm:ss",
  activityType.typeKey, duration (s), calories, averageHR, maxHR }`
- Watch strength sessions carry no sets (category UNKNOWN, 0 reps): sets come from Satis.
- 36/36 requests from a Cloudflare Worker reached Garmin.

## Design

### Relay (`relay/`)
`GET /data?from=YYYY-MM-DD&to=YYYY-MM-DD`, `Authorization: ApiKey <key>`.
Range 1–31 days. Returns only what the app uses:
```json
{ "days": [{ "date", "resting", "active", "total", "coveredHours", "asOf", "hasData" }],
  "activities": [{ "id", "name", "type", "start", "durationSec", "calories", "avgHr", "maxHr" }] }
```
Errors: 400 bad range, 401 `key_rejected`, 429 `rate_limited`, 502 `garmin_unavailable`.
CORS: the live site and localhost dev/preview only. No storage, caching or logging;
observability off. Name, photo URLs and other profile fields are dropped.

### App data
- `pump-garmin-settings` `{ apiKey, shareWithCoach }` and `pump-garmin-cache`
  `{ fetchedAt, days, activities }`. **Neither goes into backups.**
- `pump-energy-excluded`: dates left out of the weekly deficit.
- Refresh on open and on return to the app when older than 5 minutes, plus a
  manual button. 28 days per request. 3 attempts on network failure.
- A failed refresh keeps the last data and shows why.

### Energy rules
- Likely by midnight = burned so far + (typical full-day resting − resting so far),
  never below burned so far. Typical resting = median of up to 7 finished days.
  Future activity is not guessed.
- A day is **finished** when it is before today, has wellness data and covers ≥23h.
- A day **counts** when finished, has food logged and is not excluded.
- Deficit = burned − eaten.
- Deficit target (profile `deficitTarget`, blank = from goal): cut 500, recomp 250,
  maintain 0, bulk −300 (a surplus).
- On target: cut/recomp deficit ≥ target; bulk deficit ≤ target; maintain within ±200.
- Food target is unchanged (today's schedule calories, else profile target).

### Screens
- **Home:** "Today's energy" card, only when a key is set.
- **Progress:** "Energy" (7 days, tap a row to exclude) and "Training (Garmin)"
  (last 14 days of sessions; Satis sets under matching strength sessions; 7-day totals).
- **Settings:** Garmin section: key, refresh/status, deficit target, "Let Coach see
  Garmin data", remove key.
- **Coach:** `get_garmin_summary` tool, offered only when sharing is on (Anthropic
  provider, like the other tools).

### Matching a Satis log to a Garmin session
Same local date and a strength-type session; if several, the one whose time window
(start to end + 3h) contains the log's `completedAt`. Each log is shown once.

## Decisions made by the builder (check these)
- "This week" is the last 7 finished days, not Monday–Sunday.
- Deficit target defaults above.
- Garmin's own nutrition log is ignored; "eaten" is Satis's food log.

## Constraints
- Garmin Personal API: personal, non-commercial use. Keys expire (30 days–1 year).
- Sending Garmin data to an AI is not expressly covered by Garmin's FAQ: hence
  the off-by-default switch.
- CLAUDE.md's "No backend, ever" must be amended when this ships.
