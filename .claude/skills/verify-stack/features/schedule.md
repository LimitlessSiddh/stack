# Schedule

Planning a day by hand with blocks of time.

## Sub-features

- `block-add` adds a block.
- `block-move` moves it with the arrow keys.
- `block-delete` removes it.

## How to get to it (user POV)

- Press `Today` in the top bar, then pick the `Today` or `Tomorrow` tab.
- Press `New block`, or drag on open time.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md). Tomorrow has no plan.

- **All of it.** `node $V run schedule`. Four `ok schedule:` lines.
- **Add.** Tomorrow, `New block`, type a title, `Add block`. It shows on the grid and `/api/plan/<tomorrow>` has it. Proof: `schedule-added.png`.
- **Move.** Focus the block, press Down. Its time changes on screen and in the API.
- **Keep.** It is still there after a reload.
- **Delete.** Press Delete on the block. It is gone from both.

## Gotchas

- Uses tomorrow so the result does not depend on the time of day.
- The API can answer a few milliseconds before the screen changes. Wait for the screen first, then check the API.
- Not driven yet: dragging with a mouse, undo, top 3, ticking a block done, the phone schedule.
