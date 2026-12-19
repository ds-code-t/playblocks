# driver-browser

The Playwright implementation of the driver interface: `new BrowserDriver(page)`. Snapshots stitch child frames into their `<iframe>` with offsets; refs are `n12` (top frame) or `f1n3` (first child frame). Actions with human input use the real mouse and keyboard; `fill` is control input. `reveal` uses the mouse wheel, clicks, window resizing, and Escape.

## The snapshot's base

On Chromium, `snapshot()` reads DevTools' DOMSnapshot from outside the page (`domsnap.ts`), whatever the page's size: the tree with open and closed shadow roots, every frame, boxes, styles, typed values (a text area's too), the window's size, the screen's scale and, by DevTools' own `:focus` matching, the element that has the focus. Boxes, scroll and page size come in the screen's pixels for every document of the reply and are written in CSS pixels. The in-page walker (`src/driver/capture.ts`) reads the page in browsers without DevTools, under print emulation, and when DOMSnapshot fails; it needs the level page, and `snapshot(recipe, { reach })` refuses it below that by the one rule (`mayRun` in the registry), saying why. Both write the same markup. `lastBase` says which reader built the last snapshot, and why. Refs of a DOMSnapshot capture stay outside the page: `refOf(handle)` finds an element's ref by its path; `publishRefs()` hands them to the page for the Workbench's in-page tools (`refs.ts`), which the session manager calls only while such a tool (the overlay) is open in the page.

`fixtures/reader.html` is the reader's kept page: `fixtures/reader.reply.json` is DevTools' reply for it and `fixtures/reader.markup.html` the markup written from that reply; `domsnap.test.ts` checks they still agree, byte for byte (`node scripts/reader-fixture.ts` makes them again).

## Pictures

The module is the one pixel source for a browser page, a shared utility (`docs/reference/shared-utilities.md`).

- **A stored picture** is `shot(page, options)`. A picture of the window is DevTools' capture taken from outside, on PlayBlocks' own session and with no clip, so the page cannot notice it: no script, no style, no resize. It comes in the screen's pixels. A `clip` (a part of the window) is cut from it on this computer; `cover` paints over what must not show (`boxesShowing(page, holds)` finds where a text or a typed value shows, from outside, in shadow roots and frames too; the cover is asked before and after the picture, so a value that moved is covered in both places); `scale: 'css'` resizes it to CSS pixels where the screen is scaled. A picture that was cut, painted or resized is a PNG. A clip is never sent to Chrome on that session: it would put a page under an emulated pixel ratio back to the screen's own, which the page can see.
- **A picture beyond the window** (`fullPage`) is the one a page can notice: Chrome lays the page out at that size for the instant of the shot, which fires the page's resize event. Playwright takes it, on its own session (which holds the page's emulation), with the text caret left as it is so nothing is written into the page. A browser without DevTools is pictured the same way.
- **The live picture** is `livePicture(page, after)` and `watchPictures(page, each)`: DevTools' screencast, which sends a picture when the screen changes and none while it does not. It starts when first asked and stops a few seconds after the last ask.
- `windowOf(page)` says where the window is in the page and how large both are, from outside.

The driver's `picture` and `screenshot`, the step pictures and their masking, screen blocks, clips, the copy's self-check, the failure recording's last seconds and the Workbench's Page tab and magnifier all use it. `shot.test.ts` fails on a `.screenshot(` call, a DevTools capture or a screencast that goes past it, and the module boundary check refuses one in another module.
