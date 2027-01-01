# Phone app

The separate layout Stack uses on a screen 640 px wide or less, and on a phone turned on its side (touch, 500 px tall or less).

## Sub-features

- `phone-fit` has no sideways scroll.
- `phone-tabs` opens every page from the bottom bar.
- `phone-add` logs to today from the sheet.
- `phone-landscape` keeps the phone layout when the phone is on its side.

## How to get to it (user POV)

- Open Stack on an iPhone held upright, then turn it on its side.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md).

- **All of it.** `node $V run phone`. Four `ok phone:` lines.
- **Fit.** Overview is no wider than the screen. Proof: `phone-overview.png`.
- **Tabs.** Each of the five tabs becomes the current page.
- **Add.** Tap `Log to today`, name it, tap `30 min`, tap `Add`. Overview says `Financial: 3 h of 4 h` and the API has the entry. Proof: `phone-sheet.png`.
- **Landscape.** Every tab opens at 926 x 428 with no sideways scroll, and the manifest doesn't lock the app upright. Proof: `phone-landscape.png`.

## Gotchas

- The phone app has its own components in `apps/web/src/mobile`. A desktop journey passing says nothing about it.
- The sheet opens on whichever of the four is missing, which is Financial in the demo data.
- The journey puts the day back through the API at the end. That is cleanup, not something it proves.
- Upright, only Overview is checked for sideways scroll.
- Chrome here has no Dynamic Island, so the side margins that clear it need a look on a real iPhone.
