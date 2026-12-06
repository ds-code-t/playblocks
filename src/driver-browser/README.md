# driver-browser

The Playwright implementation of the driver interface: `new BrowserDriver(page)`. Snapshots stitch child frames into their `<iframe>` with offsets; refs are `n12` (top frame) or `f1n3` (first child frame). Human-tier actions use real mouse and keyboard; `fill` is control tier. `reveal` uses the mouse wheel, clicks, window resizing, and Escape.

## The snapshot's base (2026-12-06)

On Chromium, `snapshot()` reads DevTools' DOMSnapshot from outside the page (`domsnap.ts`) on ordinary pages, and the in-page walker (`src/driver/capture.ts`) on huge pages (over 30,000 DOM nodes), in other browsers, and under print emulation. Both write the same markup. `pickBase(recipe)` says which and why; `lastBase` keeps it. Refs of a DOMSnapshot capture stay outside the page: `refOf(handle)` finds an element's ref by its path; `publishRefs()` hands them to the page for the Workbench's in-page tools (`refs.ts`).
