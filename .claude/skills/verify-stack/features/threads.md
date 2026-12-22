# Threads

Claude threads finished or left open on a day, beside that day's schedule. A record only.

## Sub-features

- `threads-day` shows a past day's threads at their real times: what to pick back up first, then what got finished.
- `threads-open` shows one thread's times and a link back to it.
- `threads-still-open` shows what was worked on but not finished, in orange.
- `threads-empty` tells a day with none from a day that was never read.
- `threads-locked` keeps a finished day read only.

## How to get to it (user POV)

- Press `Today` in the top bar, then the `Previous day` arrow.
- On the phone, a past day opens on `Threads`; `Planned` shows its schedule.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md).

- **Desktop.** `node $V run threads`. Eight `ok threads:` lines. Proof: `threads-day.png`, `threads-open.png`.
- **Phone.** `node $V run threads-phone`. Two `ok threads-phone:` lines. Proof: `threads-phone-day.png`.

## Gotchas

- Nothing is saved or changed, so there is nothing to put back.
- Crossing 640 px wide swaps the desktop and phone apps and returns to today. A full-page screenshot can do that
  too, so use a tall window instead.
- Not driven here: the pickup itself (`apps/worker/src/threads.ts`). Its tests cover repeats, bad files and backups.
