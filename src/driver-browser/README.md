# driver-browser

The Playwright implementation of the driver interface: `new BrowserDriver(page)`. Snapshots stitch child frames into their `<iframe>` with offsets; refs are `n12` (top frame) or `f1n3` (first child frame). Human-tier actions use real mouse and keyboard; `fill` is control tier. `reveal` uses the mouse wheel, clicks, window resizing, and Escape.

## The snapshot's base

On Chromium, `snapshot()` reads DevTools' DOMSnapshot from outside the page (`domsnap.ts`), whatever the page's size: the tree with open and closed shadow roots, every frame, boxes, styles, typed values (a text area's too) and, by DevTools' own `:focus` matching, the element that has the focus. The in-page walker (`src/driver/capture.ts`) reads the page in browsers without DevTools, under print emulation, and when DOMSnapshot fails; a run locked to the most passive level refuses it. Both write the same markup. `lastBase` says which reader built the last snapshot, and why. Refs of a DOMSnapshot capture stay outside the page: `refOf(handle)` finds an element's ref by its path; `publishRefs()` hands them to the page for the Workbench's in-page tools (`refs.ts`), which the session manager calls only while such a tool (the overlay) is open in the page.

`fixtures/reader.html` is the reader's kept page: `fixtures/reader.reply.json` is DevTools' reply for it and `fixtures/reader.markup.html` the markup written from that reply; `domsnap.test.ts` checks they still agree, byte for byte (`node scripts/reader-fixture.ts` makes them again).

## Pictures

`shot(target, options)` is the one way a picture is taken with Playwright, of a page, a locator or an element: with the text caret left as it is, so nothing is written into the page for it (Playwright's default writes a style onto every field to hide the caret). It is a shared utility (`docs/reference/shared-utilities.md`): the driver's `picture` and `screenshot`, the step pictures, screen blocks, clips, the copy's self-check and the Workbench's mirror and magnifier all use it, and `shot.test.ts` fails on a `.screenshot(` call that goes past it.
