# Win the day

Logging exercise, work and gratitude for today, and the moment the day is won.

## Sub-features

- `log-work` saves as you press.
- `win` turns the day green at 4 hours with the other two done.
- `unwin` reopens it when the work is taken back.

## How to get to it (user POV)

- Open Stack. Today is the panel on the right of Overview.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md).

- **All of it.** `node $V run day`. Four `ok day:` lines.
- **Start.** The panel says `1 to go: 1.5 h more work` and the top bar says `Today 2 of 3`.
- **Win.** Press `More` on the work entry until 4 h. The top bar says `Today won` and `/api/days/<today>` returns `won`. Proof: `day-won.png`.
- **Keep.** Reload. Still won, and the streak is 10.
- **Undo.** Press `Less` back to 2.5 h. The top bar says `Today 2 of 3`.

## Gotchas

- Today runs until 4 AM. Take the date from `/api/overview`, never from the clock.
- Saves happen as you press. Wait for the API to change, not for a fixed time.
- If the 4 hour rule changes, this journey should fail until it is updated.
- Not driven yet: rest days, fixing a locked day, diary, work timer.
