# Stack

Win the day. A day is **won** only when all four are done:

- **Physical**: 20+ minutes of any movement (gym, run, walk), across one or more sessions.
- **Mental**: 20+ minutes of reading, writing or creating.
- **Financial**: 4+ hours of business, job or investing, summed across sessions.
- **Spiritual**: at least one (gratitude, prayer, meditation, visualization, time with loved ones, helping someone).

Mental counts from January 1, 2027. Days before it needed the other three and keep their results.

Miss one and the day is **lost**. A past day with nothing logged is a loss too.

## How it works

- Log each day with quick chips, steppers and a diary. It saves as you type.
- Logging after midnight counts for the day before, until 4 AM. Then the day locks.
- Locked days can still be fixed with "Fix this day". They are marked as edited.
- 2 rest credits a month. Cash one in and that day's workout is off; the other wins still decide the day.
  Sick or travelling? The same credit can make it a full rest day, which is neither a win nor a loss.
- Every night a short bullet summary of each day is written from your log and diary.
  The summary is words only. Wins and losses are always computed in code (`packages/core`).
- The database is backed up every night to `data/backups` (last 30 kept).

## Ideas

- Save any idea (Content, Build, Business, Life, Random) to the day you had it. As many as you like a day.
- Add one from the Ideas page (saves to today) or from any day's panel. Press `i` anywhere to capture, `/` to search.
- The Ideas page has search, tag filters, Hide used, pinned ideas on top, and "Out of ideas?" to pull a random one.
- Ideas are words only. They never change a day's result, the record or a streak.

## Content

- A whiteboard of sticky notes for every idea tagged Content. Each note shows the date, title and the start of its description. Click one to open it in full.
- Stages: Idea (red), Making (blue), Posted (green). Posted is the same as "used" on the Ideas page.
- Notes stay where you drop them. Drag the board to look around, ctrl/⌘ + scroll to zoom, Fit to see everything, Tidy to line them up newest first.
- Press `n` on the Content page for a new note. A new note saves once it has a title.
- Tag colours mean something: Content purple, Build blue, Business green, Life amber, Random grey.

## Layout

| Path            | What it is                                                             |
| --------------- | ---------------------------------------------------------------------- |
| `packages/core` | The rules: days, wins, streaks, rest days, edge cases. Pure and tested |
| `packages/db`   | SQLite (Drizzle + better-sqlite3) at `data/stack.db`                   |
| `apps/api`      | Fastify server on port 8788. Also serves the built web app             |
| `apps/web`      | React + Vite UI                                                        |
| `apps/worker`   | Nightly summaries, Last call alerts, backups, launchd, health check    |

## Commands

```sh
pnpm install
pnpm check            # typecheck, lint, tests
pnpm start            # build the UI and run the app at http://localhost:8788
pnpm dev              # API + Vite dev server (http://localhost:5174)
pnpm schedule install # run the app and nightly jobs with launchd (macOS)
pnpm health           # check jobs, last nightly run, summaries and the app
pnpm summary [date] [--force]
pnpm backup
pnpm lastcall setup   # print the private ntfy topic to subscribe to on your phone
pnpm lastcall test    # send today's Last call to your phone now
pnpm brief test [shield]  # send the morning brief (or the weekend shield) now
pnpm threads          # pick up finished Claude threads now (the Mac does it every 10 min)
pnpm widget setup <topic>   # link the iPhone widget (what's left to win today); the Mac then updates it every 10 min
```

Last call: at 8 PM and 11 PM, if today isn't won, your phone gets one line saying what's left (free [ntfy](https://ntfy.sh) app, no account). Won days and rest days get nothing.

Morning brief: at 9 AM your phone gets yesterday's result, the record and today's Top 3. Weekend shield: at 5 PM on Friday it gets the weekday vs weekend record, since weekends are where days leak. Same ntfy topic as Last call.

Threads: at 12:45 AM a Claude scheduled task saves the threads finished or worked on in the last 3 days to the `threads-data` branch (`threads/<project>/<day>.json`: titles and times, no messages). The Mac picks up new files every 10 minutes while it's awake, so a sleeping Mac catches up by itself. Each thread shows on Today beside the plan, on the day it finished, in green. One that's still open shows in orange on each day it was worked on, and turns green once it's finished. They're a record only: never hours, wins or streaks. The file format is checked in `apps/worker/src/threads.ts`.

Schema changes: edit `packages/db/src/schema.ts`, then `pnpm --filter @stack/db generate`. Never edit generated SQL.
