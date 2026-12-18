# Ideas

Saving an idea to the day you had it, and finding it again.

## Sub-features

- `idea-capture` saves from anywhere with one key.
- `idea-search` narrows the list.
- `idea-delete` removes it.

## How to get to it (user POV)

- Press `i` anywhere, or `Ideas` in the top bar.
- Press `/` to jump to search.

## Driving it with verify.mjs

Preconditions: the baseline in [README.md](./README.md).

- **All of it.** `node $V run ideas`. Three `ok ideas:` lines.
- **Capture.** Press `i` on Overview, type, press Enter. It is on the page and in `/api/ideas`. Proof: `ideas-added.png`.
- **Search.** Type its text in `Search ideas`. Only it is left. Proof: `ideas-search.png`.
- **Delete.** Press `Delete`. The API no longer has it.

## Gotchas

- `i` types a letter when a text box has focus.
- Not driven yet: tags, pin, Mark used, Hide used, weekly pick, the Content board.
