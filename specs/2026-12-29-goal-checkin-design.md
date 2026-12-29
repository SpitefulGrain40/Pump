# Goal check-in — design

**Date:** 2026-12-29 · **Status:** approved in chat ("yes, start on the goal check-in")

## Intent
Every two weeks Coach reviews the data, asks a few questions, and recommends
changes. Nothing changes until the user taps Apply.

## Behaviour
- **Home card** when due: never done, or 14+ days since the last one, and food is
  logged on at least 5 days. Start (opens Coach, message pre-filled) or Later
  (3 days). A "Goal check-in" quick prompt starts one at any time.
- **While active** (until a day passes with no message) Coach gets check-in instructions (also when a custom
  system prompt is set): gather data with tools (including Garmin if shared),
  summarise, ask one question at a time, then propose.
- **Consent is enforced by the app:** profile, schedule, cycle and template
  commands are held, never executed. They appear under the reply with Apply / Not
  now. Profile proposals are limited to calorieTarget, proteinTarget, tdee and
  deficitTarget. Logging commands and memories run as usual.
- **Ends** on Coach saying no change is needed (`[CHECKIN_COMPLETE: {}]`), after a day with no message,
  or the Finish button. Not now keeps it open for discussion.
- A proposal expires after 24h; a newer one replaces older pending ones.

## Approaches
1. **Hold write commands and confirm in the app (chosen).**
2. Ask Coach in the prompt to wait for a yes: nothing enforces it.
3. A separate form-based wizard: rigid, and duplicates what Coach can do.

## Not included
Notifications for a due check-in (belongs with food reminders).

## Changed after review
A check-in cannot rearrange training days; it can change a day's calories and protein (merged, never
replacing workouts). Apply marks the fortnight reviewed but keeps the check-in open.
