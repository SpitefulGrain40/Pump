# Food reminders — plan
Spec: `specs/2026-12-29-food-reminders-design.md`. Native execution, one Opus review.
1. `reminders/` Worker + Durable Object (tests: src/utils/remindersWorker.test.js).
2. `src/utils/reminders.js` (suggested times), `src/services/reminders.js` (subscribe, report, test) with tests.
3. Settings section, `public/sw.js` push handlers, open-logger-from-notification, backup keys.
4. Deploy Worker + VAPID secret, test site, user tests on Android.
Ruling: no separate spike; "Send a test" covers Android. iPhone delivery stays unverified.
