# Journey

A week's recap on desktop: good, bad and next week in thirds, then a card per project with what shipped.

- Run: `verify.mjs run journey` and `verify.mjs run journey-phone`
- Proves: the newest recap opens first, each shipped thing is on its project's card, things with no project go under
  "More", the recap shares its left and right edges with the top section, and recaps saved before projects still show.
- Demo data: last week has 7 shipped things in 5 projects plus one with none. The week before has no projects saved.
- Health: body, nutrition and focus for weeks with full, partial and no meals, and this week's numbers against the
  Health page's API. The phone run checks the same three weeks fit the screen.
- Demo data: last week has meals every day, the week before three days, older weeks none.
- Not covered: writing the recap (`apps/worker/src/recap.ts`, unit tests only) and ticking objectives.
