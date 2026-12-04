# The composite snapshot as the default way steps find elements (investigation, 2026-12-04)

Asked by Dan (voice, 12:20 to 12:44). Not a build; input for the roadmap. Follows
`docs/research/obscured-contexts.md`. Measured in real Chrome with `docs/research/composite/cost.ts`
and `lazy.ts` (the demo server on 47900, the obscured fixture on 47811).

## Dan's questions, answered

**Is the composite universal and free of the Workbench?** Yes. It lives in the Library
(`src/snapshot`, `src/driver`, `src/driver-browser`, `src/select`); none of it imports the
Workbench. The Workbench uses it, not the other way round. A plain Playwright test can already use
it like any other utility, and does when a step uses a picture operand.

**Are the queries canonical over it?** The composite is: browser pages and desktop apps (Windows,
Mac, Linux) map into one tree, and `query` / `queryOne` run on it without knowing where it came
from. But browser steps in tests use a second engine: the same query language compiled to
Playwright locators (`candidates` and `pick` in `src/steps/run.ts`). So there are two engines for
one language today:

| Part of the query language | Live browser steps (tests) | Composite (agents, desktop, human view) |
|---|---|---|
| Categories, names, text, states | Playwright locators (`getByRole`, `getByLabel`, `getByText` …) | the tree |
| CSS, XPath, `@selector` | Playwright locators | the tree |
| Relative words (`near`, `above`, `below`, `left of`, `right of`, `after`, `before`) | live: each candidate's box read one by one (`boundingBox`) | the tree's boxes |
| Colour and image (`paint~`, `image=`) | **the composite**: a snapshot with its screenshot, then back to a locator | the tree and the screenshot |
| Human-mode visibility | approximate: Playwright's visibility plus revealing collapsed parents | the composite's levels (in viewport, displayed, not covered, five-point hit test) |

So colour and image matching already need the composite, and already build it inside plain tests,
only when a step asks for them. That is the lazy pattern to extend.

**Should the Playwright-locator path stay?** Yes: as the fast path where the composite adds
nothing, as the full mode ("find it however you can"), and as the only path in browsers where
DevTools is not available (Firefox, WebKit).

## What a composite costs (median of 7, headless Chrome)

| Page | Elements | Our composite today | DevTools DOMSnapshot | DevTools DOM tree | Accessibility tree | Viewport screenshot | Playwright `getByRole` count | … and its box |
|---|---|---|---|---|---|---|---|---|
| Demo kitchen page | 131 | 18 ms | 1.9 | 2.4 | 6.2 | 36 | 1.8 | 5.7 |
| Obscured fixture (14 frames, shadows) | 31 + frames | 67 ms | 2.5 | 2.4 | 3.0 | 37 | 1.4 | 5.2 |
| 3000-row table | 18,006 | 299 ms | 108 | 142 | 721 | 101 | 83 | 106 |

- On ordinary pages the composite costs less than the screenshot the default hook already takes
  after every page step (18 ms against 36 ms).
- On the frame-heavy page most of the time is round trips per frame, not capture: capturing all 14
  frames one after another takes 28 ms, all at once 16 ms; the rest is reading each frame's element
  and box separately. Batched and in parallel it would be about 20 ms.
- DevTools' own snapshot is 5 to 10 times cheaper than our in-page capture on small pages, and
  includes closed shadow roots and every frame in the process.
- On a very big page everything is slow, Playwright's own locators included (83 to 106 ms).

## How lazy it can get (`lazy.ts`)

- **Nothing changed, no new capture.** A change counter kept by a MutationObserver costs 0.7 ms to
  read. A sentence's later phrases, checks and waits on an unchanged page reuse the last composite.
- **A person sees the viewport.** On the 3000-row table, 196 of 18,005 elements are on screen. Human
  mode needs the viewport in full and, for what is off screen, only enough to scroll to it (role,
  name and position). Capturing that way would make the big page cost about what a small one does.
- **Only when asked.** Full mode, and steps that need nothing the locators cannot do, skip it.
- **Frames in parallel, batched.**

Together: on typical pages a human-mode step would pay roughly 5 to 20 ms more, about what one
`boundingBox` call costs, and far less than the screenshot after it.

## What "human mode by default" would mean

Today human mode means: real mouse and keyboard, hidden content left out, collapsed parents opened.
With the composite behind it, a human-mode step would find only what a person can see: in the
viewport or reachable by scrolling, not covered (the hit test), big enough to see, in any frame or
shadow root, open or closed. Then it acts with the real mouse and keys at that point, after a hit
test right before. Full mode (any locator, events dispatched, hidden elements) stays as the opt-in,
and Dan asked for it to look clearly different in the blocks and the sentence.

Where the two disagree (the locator finds it, the composite says a person cannot see it), human mode
should fail with the reason: "covered by the "Cookies" Dialog", "off screen in a scroll area".
That is the point of human mode.

## Other browsers

- **Firefox**: WebDriver BiDi, the standard successor protocol, can serialise shadow trees with
  `includeShadowTree: "all"`, which takes in closed roots too, and Firefox's own tests cover open
  and closed roots. Playwright drives Firefox through its own protocol, though, so using this would
  mean a second connection; worth a spike before promising anything.
- **WebKit / Safari**: no known way into closed roots.
- In both, the composite falls back to what our page code sees, and a step that needs a context it
  cannot enter fails saying so: "this element is inside a closed shadow root, which Firefox does not
  let PlayBlocks reach; the same step works in Chromium."

## Canvas and OCR

PlayBlocks has no OCR today (the design left it as an optional plugin). Dan wants the composite
complete, not optional pieces, so the composite would read canvas text itself, from the screenshot
it already takes, and add the words as text nodes with their boxes inside the canvas node. Then a
step finds "the "Save" Button" drawn on a canvas like any other. Candidate: tesseract.js (Apache-2.0;
check the licence and size at build time), run only on canvas areas, only when a step's query is not
found elsewhere, so ordinary pages never pay for it.

## Proposed order

1. Recording and the shield in an isolated world (Workbench only; from the first investigation).
2. The composite through DevTools: closed shadow roots and every frame, parallel and batched, with
   the change counter for reuse.
3. Human-mode steps on the composite, viewport first, with the locator path kept for full mode and
   for Firefox and WebKit; clear errors where a browser cannot reach a context.
4. Canvas text in the composite.
5. The Firefox BiDi spike.

Each step would be measured on the demo project's 201 tests before and after; the target is that
the whole run gets no more than a few percent slower.

## Open questions for Dan

- Human mode by default for every sentence step, including checks and waits, or only for actions?
- When human mode cannot see an element that full mode would find: fail (my suggestion), or warn
  and fall back?
- How full mode should look: a marker in the sentence (`click (any way) the "Save" Button`) and a
  different block colour, or something else?
