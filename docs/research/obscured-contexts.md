# Obscured content and the passive detector (investigation, 2026-12-04)

Asked by Dan (voice, 10:51): a broad look at everything that hides page content from PlayBlocks
(closed shadow roots, sandboxed and cross-origin frames, canvas, dynamic content), and whether a
passive "detector" can see every click and key without interfering with the page. Not a build;
input for the roadmap. Measured in real Chrome (`channel: 'chrome'`, Playwright 1.65) with the
fixture and probes in `docs/research/obscured/` (`node server.mjs 47811`, then
`node probe1.ts` … `probe4.ts` from that folder).

## The short answer

- **DevTools (CDP) sees everything our in-page code cannot**: closed shadow roots (also nested and
  declarative), frames inside closed shadow roots, and out-of-process frames (cross-origin, and
  sandboxed frames without scripts) through their own sessions.
- **Real mouse and keyboard input at a mapped position reaches all of it.** Every closed-shadow
  button clicked by its DevTools box was really clicked, typing into a closed field worked, a
  no-script sandbox's checkbox ticked, and values read back through DevTools.
- **The passive detector does not need an overlay.** A script in our own *isolated world* (a
  separate JavaScript world DevTools creates in any frame, invisible to the page) can listen to
  every click and key, also in sandboxed frames with scripts turned off, where nothing of ours
  runs today. Listeners there are passive (they never call `preventDefault`) and the page cannot
  see or remove them. The same world can block input when the agent drives (the shield).
- **Closed shadow roots can be handed to that world**: DevTools resolves each closed root into our
  world, where a walker descends into it as into an open one. The page never sees it.
- **Canvas stays opaque** to every DOM path: we get the canvas element and the exact point.

## What each path sees (probe 1)

| Content | Playwright locators | Our capture today | CDP DOM (pierce) | CDP DOMSnapshot |
|---|---|---|---|---|
| Top page, open shadow, declarative open shadow | yes | yes | yes | yes |
| Closed shadow, nested closed, declarative closed | **no** | **no** | yes | yes |
| Iframe inside a closed shadow root | yes (as a frame) | **no** (not stitched) | yes | yes |
| Closed shadow inside a same-origin frame | **no** | **no** | yes | yes |
| Same-origin, `srcdoc`, `about:blank`, `data:` frames, 5 levels deep | yes | yes | yes | yes |
| Cross-origin frame (out of process) | yes | yes | own session | own session |
| Sandbox, no flags (no scripts) | yes | yes | own session | own session |
| Sandbox `allow-scripts` (opaque origin) | yes | yes | own session | own session |
| Sandbox `allow-scripts allow-same-origin` | yes | yes | yes | yes |
| SVG text and links, popover, content added later | yes | yes | yes | yes |
| Text drawn on a canvas | no | no | no | no |

"Own session": the frame runs in another process; DevTools reaches it through a session attached to
that frame (Playwright opens one with `newCDPSession(frame)`). Its boxes are in the frame's own
coordinates; adding the iframe element's box gives page coordinates.

## Acting by position (probe 2)

For each element in a closed shadow root (plain, nested, declarative, inside a frame, inside a
closed root in a frame): its centre from `DOM.getBoxModel`, `DOM.getNodeForLocation` at that point
returned the element itself, and a real `page.mouse.click` there clicked it. A closed field took
typed text, read back with `DOM.resolveNode` + `Runtime.callFunctionOn`. In the no-script sandbox
and the cross-origin frame, the top page's hit test gives the iframe and the frame's own session
gives the element; the click ticked the checkbox and clicked the button. A canvas gets the click
at the right offset (`60,25`), and nothing tells us what it means.

The hit test right before the click is what makes coordinates safe: if the page moved, the node
under the point is not the one we meant, and we take a fresh look instead of clicking.

## The detector (probes 2 to 4)

| Approach | What it sees | Notes |
|---|---|---|
| Our current overlay listeners (page's own world) | top page and frames where page scripts may run | not in no-script sandboxes; the page can see `window.__pbOverlay` and our flags |
| Listener added by Playwright's `frame.evaluate` in a no-script frame | **nothing** (it installs, never fires) | measured |
| Listener in **our isolated world** (`Page.createIsolatedWorld`, or `Page.addScriptToEvaluateOnNewDocument` with `worldName`) | every click, key and input in that document, **including no-script sandboxes**, with the real target | passive; invisible to the page; registered per frame target, survives that frame's reloads; same-process frames (blank, data, srcdoc, deep, in closed shadow) all got it from the main session |
| Document listener, event from inside a closed root | the host element (retargeted), with the real key and position | enough with a hit test at the point |
| Listener on the closed root itself, attached through DevTools | the exact inner target | DevTools resolves the closed root into our world |
| Shield from our isolated world (`preventDefault` + `stopImmediatePropagation` in capture) | blocked the page's own `onclick` and a no-script checkbox | the shield can move there too |
| Transparent overlay over the page | would catch clicks but steal focus and hover; cannot pass a click on and still receive it | not needed |
| Operating-system input hooks | every click and key on the screen, coordinates only | the most passive of all, but per-OS native code; worth it only for desktop apps, not the browser |

Keys: a key's target is the focused element; inside a closed root the document sees the host, our
root listener sees the field. Text typed by an input method arrives as `input` events, seen the same
way.

## What this means for the composite snapshot (Dan's idea)

Make the composite snapshot the one map of everything, built from our isolated world in every frame
with DevTools filling the gaps:

1. **Capture** runs in our isolated world instead of the page's (via `Runtime.callFunctionOn` with
   that world's context). Before it runs, DevTools hands every closed shadow root to the world
   (`DOM.resolveNode` into it), so the walker descends into closed roots exactly like open ones.
   New closed roots show up as `DOM.shadowRootPushed` events. Frames in closed roots get stitched
   because the walker now sees their `<iframe>`.
2. **Every frame target** gets the world at creation (`Page.addScriptToEvaluateOnNewDocument` with
   `worldName`, per target as Playwright attaches them): out-of-process and no-script frames
   included. Each snapshot node keeps which context it is in (document, open root, closed root,
   frame kind: same-origin, cross-origin, sandboxed, `about:blank`, `data:`), so the map says what
   kind of context everything lives in.
3. **Acting** on a node our locators cannot reach (closed roots, and anything else only the map
   sees): its box, a hit test at the centre that must return that node, then real mouse and keys
   there, and the value read back through DevTools. That is human mode already.
4. **Recording and the shield** move into the isolated world: passive listeners for recording, the
   blocking ones only while the agent drives. The page can no longer see or disturb them, and
   no-script frames are covered.
5. **Canvas**: the recording says "the canvas at x, y"; replay clicks that point. Meaning comes from
   PlayBlocks' picture operands (`image=`, `paint~`), or from what the app exposes (some canvas apps
   keep an accessible DOM beside the canvas).

Chromium only. Elsewhere (Firefox, WebKit) the snapshot falls back to what it sees today and says
which contexts it could not enter; a test run there that needs them fails with a message naming the
browser and the context.

## Other obscured content (catalogue, not all measured yet)

Measured above: open, closed, declarative and nested shadow roots; frames of every origin and
sandbox kind; frames in shadow roots and shadow roots in frames; deep nesting; SVG; popover;
content added later; canvas.

Not measured yet, for the next probe round: the browser's own shadow DOM in inputs (date and range
pickers, `includeUserAgentShadowDOM`), the native `<select>` popup and native date picker (drawn by
the browser, not the DOM), `::before`/`::after` text (in DOMSnapshot's layout, not the DOM),
`<object>`/`<embed>`, Chrome's PDF viewer (an extension frame), Document Picture-in-Picture windows
of the page, `window.open` popups (new targets), virtual lists and infinite scroll (content not in
the DOM until scrolled), `inert` and `aria-hidden` regions, transformed and zoomed frames
(coordinate mapping), and browser UI: alert, confirm and prompt (`Page.javascriptDialogOpening`),
HTTP auth (`Fetch.authRequired`), permission prompts, file choosers, downloads and print.

## Open questions for Dan

- Should moving the overlay's recorder and shield into an isolated world come first (it closes the
  no-script frame gap and hides our flags from the page), before the snapshot work?
- When a test runs in Firefox or WebKit and meets a closed root: fail with a message, or warn and
  carry on with what can be seen?
