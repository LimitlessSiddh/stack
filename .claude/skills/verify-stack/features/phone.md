# Phone app

The separate layout Stack uses on a screen 640 px wide or less.

## Sub-features

- `phone-fit` has no sideways scroll.
- `phone-tabs` opens every page from the bottom bar.
- `phone-add` logs to today from the sheet.

## How to get to it (user POV)

- Open Stack on an iPhone held upright.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md).

- **All of it.** `node $V run phone`. Three `ok phone:` lines.
- **Fit.** Overview is no wider than the screen. Proof: `phone-overview.png`.
- **Tabs.** Each of the five tabs becomes the current page.
- **Add.** Tap `Log to today`, name it, tap `30 min`, tap `Add`. Overview says `Work: 3 h of 4 h` and the API has the entry. Proof: `phone-sheet.png`.

## Gotchas

- The phone app has its own components in `apps/web/src/mobile`. A desktop journey passing says nothing about it.
- The sheet opens on whichever of the three is missing, which is Work in the demo data.
- The journey puts the day back through the API at the end. That is cleanup, not something it proves.
- Only Overview is checked for sideways scroll.
