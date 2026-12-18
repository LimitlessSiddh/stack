# Health

Bodyweight, workouts and progress.

## Sub-features

- `weigh-in` saves today's weight.
- `progress` charts a lift.

## How to get to it (user POV)

- Press `Health` in the top bar.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md). Today already has a weigh-in.

- **All of it.** `node $V run health`. Three `ok health:` lines.
- **Weigh in.** Type a weight, press `Save`. The page says `Weighed in today` with the new number and `/api/fitness` has it. Proof: `health-weight.png`.
- **Chart.** Press the `Bench press` tab. The chart is there and the tab is selected. Proof: `health-bench.png`.

## Gotchas

- The chart check proves the tab switches, not that every point is right. Look at the screenshot.
- Not driven yet: logging a workout, focus sessions, body settings.
