# Food-logging reminders — design

**Date:** 2026-12-29 · **Status:** awaiting approval

## Intent
A notification at the times the user usually eats, to prompt logging, without
nagging once the meal is already logged.

## Approaches
1. **Web Push from a small Cloudflare Worker (chosen by the user).** Real app
   notifications, works with the app closed, can skip logged meals.
2. Calendar reminders: no server, cannot skip logged meals.
3. Reminders scheduled inside the app: a closed web app cannot do this reliably.

## Behaviour
- Settings → Food reminders: on/off, up to 4 times (default 08:30, 13:00,
  19:30), "Suggest from my log" (median logging time per meal, last 28 days),
  "Send a test".
- A reminder is skipped if a meal was logged in the 90 minutes before it.
- A reminder more than 60 minutes late is dropped.
- Notification: "Time to log your breakfast/lunch/dinner?" (chosen by local
  time). Tapping it opens the meal logger.
- Same times every day (v1).

## Design
- **New Worker `pump-reminders`**, separate so the Garmin relay stays stateless.
  One SQLite-backed Durable Object per device, using an alarm for the next time.
- **Stored per device, and nothing else:** push subscription address, reminder
  times, time zone, time of the last logged meal. No food, weight or Garmin data.
- **Deleted** when reminders are turned off, when the push service says the
  subscription is gone, or after 60 days without the app being opened.
- **Identity:** a random secret made on the device; no account. One
  subscription per device (re-registering replaces it, so no duplicates).
- **Pushes carry no content.** The app's service worker writes the message.
- **VAPID:** private key as a Worker secret; contact claim is the app's URL, not
  an email address.
- **Abuse limits:** app origins only; only known push-service hosts are ever
  called; at most 4 times per device.
- App: `useNutritionLogs.logMeal` reports the time (covers manual and Coach
  logging) and again on open; `sw.js` gains `push` and `notificationclick`.
- Backups include the times, never the device secret.

## Constraints and unknowns
- iPhone: iOS 16.4+, only once added to the Home Screen, permission asked from a
  tap. If refused, iOS does not ask again.
- Free plan: SQLite Durable Objects are included (100k requests/day, 5 GB);
  expected use is a few requests per person per day.
- **Unverified: whether Apple delivers a push with no content.** If not, the
  content must be encrypted (RFC 8291). Test this first.

## Build order
1. Throwaway test: one empty push to an Android phone and an iPhone.
2. Worker with tests. 3. App settings and service worker. 4. Test site, approval,
   live.
