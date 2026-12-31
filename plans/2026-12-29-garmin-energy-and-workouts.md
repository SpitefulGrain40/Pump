# Garmin energy and workout views — implementation plan

> REQUIRED SUB-SKILL: superpowers:executing-plans (native), then one Opus review.

**Goal:** Show real calorie burn, weekly deficit and Garmin sessions in Satis.
**Architecture:** A stateless Cloudflare Worker forwards one user's Garmin key and
returns slimmed data; the app caches it in localStorage; pure functions do the maths.
**Tech:** React 19, Vite, Vitest, Cloudflare Workers.
**Spec:** `specs/2026-12-29-garmin-energy-and-workouts-design.md`

## Global constraints
- The Garmin key is never logged, stored by the relay, committed or backed up.
- CORS origins: `https://spitefulgrain40.github.io`, `http://localhost:5173`, `http://localhost:4173`.
- No key set ⇒ no new UI outside Settings and no requests.
- Deficit defaults: cut 500, recomp 250, maintain 0 (±200), bulk −300.

## Review focus
1. A day that synced only partly must not count as finished (would show a false deficit).
2. A day with no food logged must not count (would show a huge deficit).
3. Failed refresh / expired key keeps old data and says why.
4. Two sessions on one day match the right Satis log, never both.
5. Date handling: local dates, not UTC (`toISOString` is wrong near midnight).

## Task 1: Relay (`relay/index.js`, `relay/wrangler.toml`, `src/utils/relay.test.js`)
Produces `export default { fetch(request) }` and the response shape in the spec.
Tests (mock `globalThis.fetch`): preflight from the live origin echoes it, other
origins get no allow header; missing key → 401; 32-day range → 400; Garmin token
401 → `{error:'key_rejected'}`; 429 → 429; success returns only the spec fields
(no `ownerFullName`), `coveredHours` = totalDurationInMillis/3.6e6; dropped
connection is retried (3 attempts).

## Task 2: Energy maths (`src/utils/energy.js` + test)
- `DEFAULT_DEFICIT: {cut:500, recomp:250, maintain:0, bulk:-300}`
- `deficitTargetFor(profile) -> number` (`profile.deficitTarget` if a finite number)
- `isFinishedDay(day, todayStr) -> boolean` (date < today, hasData, coveredHours ≥ 23)
- `todayOutlook(day, days, todayStr) -> {burned, likely, asOf} | null`
- `weekSummary({days, todayStr, eatenFor(dateStr), excluded[]}) -> {rows:[{date,burned,eaten,deficit,excluded,logged}], average, counted}` — newest first, max 7 finished days
- `isOnTarget(deficit, target, intent) -> boolean`

## Task 3: Session matching (`src/utils/garminSessions.js` + test)
- `matchLogsToActivities(activities, logs) -> Map<activityId, log[]>`
- `weekByType(activities, todayStr) -> [{type, label, count, minutes, calories}]`
  (last 7 days including today)
- `typeLabel(typeKey) -> string`

## Task 4: Client and refresh (`src/services/garmin.js`, `src/hooks/useGarmin.js` + test)
- `fetchGarmin(apiKey, {from,to}, fetchImpl) -> {days, activities}`; throws
  `GarminError(code)` with `key_rejected|rate_limited|garmin_unavailable|offline`;
  retries network failures 3 times.
- `useGarmin() -> {hasKey, settings, updateSettings, data, error, isLoading, refresh(force), removeKey}`
  over `pump-garmin-settings` / `pump-garmin-cache`; one request in flight at a time.
- `useGarminAutoRefresh()` used once in `App.jsx`: on mount and on visibility, when
  `fetchedAt` is older than 5 minutes.
- Backup export/import must not contain either key (test `useSettings` export list).

## Task 5: Screens
- Create `src/components/garmin/{TodayEnergyCard,WeekEnergyCard,TrainingCard,GarminSettings}.jsx`.
- `Dashboard.jsx`: Today card above the nutrition trackers. `Progress.jsx`: a
  "Garmin" section before Records. `Settings.jsx`: render `GarminSettings`.
- Each card returns null without a key. Verify: `npm test`, `npm run build`.

## Task 6: Coach tool
- `GARMIN_TOOL` in `providers.js` (`get_garmin_summary`, `{days?: number ≤ 28}`);
  `summariseForCoach(data, days)` in `utils/energy.js` (tested); `Coach.jsx` adds the
  tool and its case only when `shareWithCoach && hasKey`.

## Task 7: Deploy to test
Deploy the relay (`wrangler deploy --config relay/wrangler.toml`), call it once with
the real key, then `npm run deploy:test`. Production only after approval.
