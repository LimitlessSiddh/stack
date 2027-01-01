---
name: verify-stack
description: Prove a Stack change works by driving a throwaway copy of the app in Chrome, on desktop and phone size, with made-up days. Use after changing Stack's day log, schedule, ideas, health, phone app or API, before opening a PR, or to reproduce a UI bug. Never touches Siddh's real Stack record.
---

# Verify Stack

Starts a throwaway copy of Stack with made-up data, drives it in Chrome the way a user does, and saves proof.
Run everything from the repository root. `V` below is `.claude/skills/verify-stack/scripts/verify.mjs`.

**Never drive the real app.** Siddh's own Stack runs on port 8788 (and 5174 in dev) with real data in `data/`. The script picks free
ports and its own database, so don't point it, a browser or `curl` at those ports to prove a change.

## Launch

```sh
pnpm install          # once per checkout
node $V up            # prints: UP stack http://127.0.0.1:<port> (run <id>)
```

`up` seeds `data/verify/<id>/demo.db`, builds the web app, and starts the API and the page. It returns once the
page can reach the API. Today starts at 3 of 4, needing 1.5 more Financial hours. The web build is made once, so after any code edit run `down`, then `up`.
Needs Google Chrome installed and Node 22 or newer.

## Doctor

```sh
node $V doctor
```

Read-only. Checks that both processes are ours, the API has the demo database open, the page reaches the API, and
the code hasn't changed since `up`. `run` does this first and refuses to go on if a check fails.

## Drive

```sh
node $V run all            # every journey
node $V run day            # one journey: day, schedule, threads, threads-phone, ideas, health, journey, journey-phone, phone
node $V look "Health"   # open a page, print its roles and names, save a screenshot
node $V look --phone       # the same at iPhone 12 Pro Max size
```

Pick journeys from [features/README.md](features/README.md). Changing a screen no journey covers: run `look` to get
the real names, then add a file to `scripts/journeys/`. It exports one async function and gets `page`, `step`,
`shot`, `api` and `url`. Use roles and names, never CSS position. Put back whatever the journey changes.

## Evidence

Everything lands in `data/verify/<id>/evidence/` (ignored by git): a screenshot plus an `.aria.txt` of the page for
each `shot`, and `<journey>-FAILED` when a step breaks. Server output is in `api.log` and `web.log` beside it.

- A change is proven when its journey passes **and** you have looked at the screenshot.
- Saved data counts only when the API returns it too. A message on screen is not proof.
- An uncaught error on the page fails the journey even if every step passed.
- `pnpm check` is separate. Passing unit tests don't prove the screen works, and this doesn't replace them.

## Cleanup

```sh
node $V down
```

Stops only the two processes that run started and deletes its database and build. Evidence stays. With several runs
up, `VERIFY_RUN=<id>` picks one; otherwise commands use the newest.

## What this does not cover

- Nightly summaries, recaps, backups, Last call phone alerts and the iPhone widget (`apps/worker`).
- Content. `look` opens it, but no journey drives it yet. The phone journey only opens the Journey tab.
- Safari on a real iPhone. Phone size here is Chrome at 428 x 926, so check Safari-only problems on the phone.
