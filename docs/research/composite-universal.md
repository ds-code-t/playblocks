# One composite for every surface: what is missing, and a cleaner design (research, 2026-12-04)

Asked by Dan (voice, 23:21): research the composite snapshot again, with the operating systems in
view. The idea is one map of what is on screen: the screenshot, the page source or the
accessibility tree, and the paths into them, all fused, probed where needed, universal across
browsers and operating systems, light by default and as deep as a query needs. Many recent bugs
sat in this area. This is research for Dan to lock or change, not a build. It builds on
`composite-as-default.md` (the browser side, measured) and `obscured-contexts.md` (closed roots,
frames, canvas).

## The short answer

The composite is two separate pipelines that share an output format, not one composite:

- **Browser**: an in-page DOM walk, plus a five-point hit test, plus colours, plus (since today)
  closed roots handed over by DevTools and canvas notes.
- **Desktop**: one accessibility tree per platform (UI Automation, macOS AX, Linux AT-SPI)
  converted to the same markup, with nothing checking it.

Neither side checks one source against another. When a source is weak, nothing notices. On Windows
the accessibility tree is the only source, so every gap in it becomes a bug. Round 15 is the
clearest case: every Windows Forms control came through as a "Pane", while the screenshot taken in
the same failure showed ordinary buttons.

A universal composite would be one model with **sources**, **layers** and **cross-checks**:

- **Sources** are pluggable and the same idea on every surface: structure, accessibility, geometry,
  pixels, text from pixels, and native hints such as window classes and process names.
- **Layers** are filled lazily, from cheapest to deepest, only as far as the query in hand needs.
- **Cross-checks** compare sources wherever they overlap: role against window class, a node's
  box against the pixels inside it, accessible text against text read from the image. A
  disagreement is reported on the node (`suspect`). It is never silently trusted.

## What went wrong, and which part of the design it points at

| Bug (round) | What happened | What was missing |
|---|---|---|
| R14-5 / R15 | WinForms controls all "Pane"; "the Save Button" never matched; outline empty | Client-side UIA providers not loaded; no second source for the role (window class, screenshot); an empty outline did not raise an alarm |
| R15-2 | A 900-character value looked cut at 500 | The cap was silent: the node had no mark saying its value was cut |
| R13-3 / R14-5 | Opening an app took 30 s or picked a window too early | Attaching and the tree are separate from the composite; nothing scored candidate windows or checked "is this the window I mean" against pixels or title |
| CI runner trees | The runner's session gives a window without its controls | No signal that the tree is reduced (a big window with no children, while its pixels show controls) |
| Obscured content | Closed shadow roots, frames in them, canvas | Added as side channels, each with its own fallback, not as sources of one composite |
| R12-6 / R13-3 | Steps stalled with nothing to show for it | No per-source timing in the snapshot, and no deadline per source |
| Secret field rule | Three copies of one rule (capture, overlay, change log) | Classification (secret, role, kind) should run once, in the engine, on every source's output |
| Notepad UIA costs | FindAll about 200 ms a pass; the tree walked property by property | UI Automation's bulk fetching (cache requests) is not used |

## Sources, by surface

| Source | Browser (Chromium) | Browser (Firefox, WebKit) | Windows | macOS | Linux |
|---|---|---|---|---|---|
| Structure | DOM walk in page; `DOMSnapshot.captureSnapshot` (flattened shadow trees, frames in process, boxes, paint order, chosen computed styles, in one call) | DOM walk; Firefox: WebDriver BiDi serialisation (spike) | UI Automation tree (raw / control / content views) | AX tree | AT-SPI tree |
| Accessibility | `Accessibility.getFullAXTree` (roles and names as the browser computes them) | in-page role and name rules | the same UIA tree; **client-side providers** for Win32/WinForms; MSAA (`IAccessible`) as a fallback | AX roles and subroles | AT-SPI roles and states |
| Geometry | DOMSnapshot boxes; hit test (`elementsFromPoint`, `DOM.getNodeForLocation`) | page boxes and hit test | `BoundingRectangle`; `WindowFromPoint` / `ElementFromPoint` for the hit test | AX frame; `AXUIElementCopyElementAtPosition` | component extents; `getAccessibleAtPoint` |
| Pixels | page screenshot (CDP `Page.captureScreenshot` with a clip) | Playwright screenshot | window capture (`PrintWindow` / BitBlt; Windows.Graphics.Capture) | `CGWindowListCreateImage` / ScreenCaptureKit | X11 `XGetImage`; Wayland portal |
| Text from pixels | canvas notes (drawn text) first; then OCR | OCR | **Windows OCR** (`Windows.Media.Ocr`, part of Windows; to check from an unpackaged helper) | **Vision** (`VNRecognizeTextRequest`, part of macOS) | Tesseract (to check: licence and install) |
| Native hints | tag, id, `data-*` | the same | window class (`WindowsForms10.BUTTON...`, `Edit`), process name, `LocalizedControlType` | AX subrole, bundle id | toolkit (GTK/Qt), object path |
| Embedded web content | — | — | Electron / WebView2 / CEF apps: their own **DevTools endpoint** gives the real DOM instead of a flat accessibility tree | Electron, WKWebView | Electron |

Two new sources stand out:
- **Embedded web content**: a large share of desktop apps are web apps inside a window (Teams,
  VS Code, Slack, and many internal tools on WebView2). Through the accessibility tree they are
  flat and poorly typed. Through DevTools they are a page, and the browser composite already
  handles pages. Detecting this (the process's window classes, `Chrome_WidgetWin_1`, a WebView2
  child) and offering it as a source would turn a weak desktop tree into a strong one.
- **The OS's own OCR**: Windows and macOS ship OCR engines, so the composite could read text from
  pixels without a heavy download where the tree has none (canvas, images, custom-drawn controls,
  reduced runner trees). Linux would need Tesseract.

## One model

```
Snapshot
  surface: browser | windows | mac | linux | embedded-web
  sources:  [{ name, cost ms, complete?, limits }]       which sources answered, how fast, and what they could not see
  nodes:    one tree; each node keeps
            role       + where the role came from (accessibility, class, pixels) and how sure
            name/text  + where from (a11y, DOM text, OCR), with a mark when a value was cut
            box        + whether the pixels agree something is there
            level      visible / reachable / under the hood (as today)
            ways back  (as today: stable attribute, native path, visual fingerprint, structure)
            suspect    a reason, when sources disagree
```

What changes for the code:
- Every surface emits **source records**, never markup directly. One engine merges them into the
  tree, runs the classifiers once (role from class or subrole when the accessibility role is
  generic; secret fields; label pairing), runs the cross-checks, and writes the markup the queries
  already use. `uiaToMarkup`, the AX and AT-SPI converters, and the browser capture become thin
  emitters, so the fixes of rounds 13 to 15 live in one place.
- Cuts are explicit: a value longer than the cap carries `data-pb-cut="900"`; a reader that wants
  the rest asks the live source.
- Reduced trees are detected rather than assumed. A window bigger than a few hundred pixels with no
  children, or a pixel check that finds controls where the tree has none, marks the snapshot as
  `reduced`. The step's error then says so, instead of "nothing matches".

## Light by default, deep on demand

Layers, from cheapest up. A query climbs only as far as it needs to.

1. **Cached and unchanged**: a change counter (page: mutation count; Windows: UIA structure-changed
   events; macOS: AX notifications; Linux: AT-SPI events). Nothing changed means no new snapshot.
2. **Viewport structure**: the elements on screen, fetched in bulk. On Windows that means UIA
   **cache requests** (one cross-process call for a whole subtree's properties, instead of one per
   property per element, which is what makes the dump slow today). In browsers, DOMSnapshot.
3. **Geometry checks**: a hit test only for the candidates a query found, not for every element.
4. **Pixels**: a screenshot clip of the candidates' area, only when a query needs colour, an image,
   a visibility the tree cannot answer, or a cross-check on a suspect node.
5. **Text from pixels**: OCR of a clip, only when the query's text is not found in any structure
   source; cached by image hash.
6. **Reachable**: off-screen content summarised (role, name, how to reveal it), not walked in full.

Each layer has its own deadline and reports its time, so a slow source shows up as "OCR 1.8 s" or
"UIA tree 4.2 s (Notepad)". A test can no longer stall without saying where.

## The cross-checks worth having first

- **Role check**: the accessibility role is generic (Pane, Group, Custom, AXGroup, filler) and the
  class, subrole or toolkit says more → use that role, and note the source.
- **Empty-tree check**: a window larger than about 200×200 px with no controls, or an outline
  with no interactive node → take a pixel clip, and OCR it if needed. If text or controls show up
  there, mark the snapshot `reduced` and offer those nodes, with boxes, as `from: pixels`.
- **Value-cut check**: mark cut values; never compare a cut value as if it were whole.
- **Window-identity check** (attach): the chosen window's title, process and pixels must match
  what was asked for. A window that changes handle shortly after (WinForms) is followed, not lost.
- **Covered check** (desktop): a hit test at the node's centre (`ElementFromPoint`) must return the
  node or a child, as the browser's five-point test does.

## Universality and the guiding principles

- **One query language, one tree.** Already true. This proposal keeps it, and makes "where did this
  come from" visible on every node, so agents and people can judge a match.
- **Human mode**: what a person can see is a pixel question as much as a tree question. Pixel
  checks then become part of the composite itself, used only when the tree is unsure, instead of a
  separate picture-operand path.
- **No silent fallbacks.** Every fallback (class instead of role, OCR instead of name, pixels
  instead of a missing subtree) is marked on the node and listed in the snapshot's sources.
- **Licences**: the OS OCR engines come with the system; Tesseract (Apache-2.0) only on Linux and
  only when asked for. No new runtime dependency on Windows or macOS.

## Proposed order (for Dan to lock or change)

1. **Source records and one merge engine**, with the Windows, Mac and Linux converters as emitters.
   The role classifier (accessibility → class / subrole / toolkit), explicit cut marks, the
   empty-tree and reduced-tree checks. Fixture tests per surface from real dumps (Casita's
   WinForms dump, Notepad, Calculator, a Mac and a Linux app).
2. **UI Automation bulk fetching** (cache requests) and per-source timing in every snapshot. Measure
   Notepad and the Test App before and after.
3. **Pixels as a source** on the desktop: window capture plus a clip per candidate, and the
   covered check.
4. **OS OCR** (Windows, then macOS), only for queries no structure source answers. Tesseract on
   Linux later.
5. **Embedded web content**: detect Electron / WebView2 windows and offer their DevTools page as the
   source. Spike first (needs the app started with a debugging port, or WebView2's environment
   variable).
6. **Browser side**: DOMSnapshot as the structure source where DevTools is available. The in-page
   walk stays for Firefox and WebKit, and the change counter gives reuse. (These are the
   measurements in `composite-as-default.md`.)

## Open questions for Dan

- Should a node found only through pixels or OCR (no tree node behind it) count as found in human
  mode? It is what a person sees. Acting on it is a click at a position, with no element to check
  afterwards.
- Should a `reduced` snapshot fail a step at once ("this window shows no controls to UI Automation
  here"), or try pixels and OCR first and only then fail?
- Embedded web apps: start them with a debugging port when PlayBlocks opens them (it can, for
  Electron and WebView2), or only use it when it is already there?
