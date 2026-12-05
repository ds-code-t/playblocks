# Composite snapshot: deep test, 2026-12-05

Dan asked (03:27) for a deep, focused test of the composite snapshot and all its views and functions: queries, levels, outline, identity, picture queries, the frozen snapshot, overrides and provenance. What can be improved, refined or added.

Method: probe pages in real Chrome through the browser driver (`.tmp-probe/`, not committed), the composite corpus (`node scripts/composite-metrics.ts`), and the Casita retest from Grok. Each finding below was reproduced first, then fixed with a test, or left open with a reason.

## Fixed

| # | Area | Finding | Fix |
|---|---|---|---|
| 1 | Human view | Content in a frame ignored a modal dialog over the page: the frame's own hit tests cannot see it. | A frame's content is only as visible as the frame. Frames get the hit test. (b5458ab) |
| 2 | Frozen page | Shadow roots in a frozen page (`<template shadowrootmode>`) were not read. | The snapshot flattens declarative shadow roots into their host. (8d8d44d) |
| 3 | Boxes | Content of a closed `<details>` had a box that sat on top of the next element, so `at()` returned both. | Content the browser lays out but does not paint gets no box (`checkVisibility`). It stays reachable by expanding. (12e51cb) |
| 4 | `at()` | Containers are not hit-tested, so a section under a fixed band read as visible at that point. | A cover hides what lies under it at that point, unless `all`. (12e51cb) |
| 5 | Human view | An open modal dialog was only seen where it covered a node. A node off screen or in a scroller was told to scroll, not to close the dialog. | Everything outside an open modal (`:modal`) needs the dialog closed first. (fbd284b) |
| 6 | Names | Names from content ran cells together: a table row was "AnnDelete". | Block parts and cells are spaced, as a browser names them. (c6096f9) |
| 7 | Identity | A "Delete" button in every row was found again by place. After a row was inserted it matched another row's button, and after its row was removed it matched the one that moved up. | Lookalikes keep their row, list item or card text in the fingerprint. (38ed65e) |
| 8 | Frozen snapshot | A frozen page had no geometry, so it had no human view. A stylesheet-hidden element (`data-pb-hidden` with no value) read as visible. | Frozen pages keep boxes, window size and scroll; snapshot commands read `.page.gz`. Any `data-pb-hidden` counts. (87964a0) |
| 9 | Provenance | The outline showed nodes a source added (`@override`) but not fields a source corrected. | `@role=override,name=override`. (4a6e114) |

Casita retest fixes are listed in `docs/review/judgment-calls-2026-12-05.md` (18 to 23).

## Checked and sound

- Passwords never reach the snapshot (`******`).
- Scaled and zoomed elements get their painted boxes.
- RTL text is found by `text=`.
- Closed shadow roots are read through DevTools.
- Far-below and in-scroller elements get the right scroll steps.
- Overrides by query and by box both apply, and `where` filters them.
- The corpus re-find is 295 right, 0 wrong, 0 missed (renamed, shifted, ids gone, renamed and shifted, removed).

## Open: for Dan

1. **Rows named by a cell.** `in the "Bob" Row` matches nothing, since names match whole: the row's name is "Bob Delete". `in the row containing "Bob"` works. Should a row (and a list item) also answer to its first cell or row header? Playwright matches a role's name by substring unless asked for exact; PlayBlocks matches whole, by design.
2. **Text drawn on a canvas** is found only when the fixture's canvas recorder ran before the page drew. A page opened outside the fixture has no canvas text. OCR on the canvas's picture would close this, at a cost per capture.
3. **Frozen pages and hit tests.** A frozen page now has boxes but no hit tests, so a cover over an element is not seen on it. Adding hit tests to the freeze would cost about as much as a live capture.
4. **Context that changes.** A lookalike whose row text changes completely (a rename) is now reported gone rather than guessed. Rows that show live counters or times could trip this; none seen yet.

## Open: needs a real desktop

- C6 per-node pixels and C7 desktop events.
- The `paint~` match count on a scaled screen: Grok to run with and without `PLAYBLOCKS_DPI_AWARE=1`.
- Foreground failures while Settings or Explorer is in front.
