# The composite as the one capture, and every view of it

Research for Dan, 2026-12-18 (chat research-composite-1218). Nothing is built here. It maps everything that captures, stores or shows a page or a desktop, answers the four questions of `docs/plan.md`, and lists what fits, what conflicts, the size of each change (small: an hour or two; medium: a session; large: several) and the questions only Dan can answer.

Three words used throughout, for where something runs:

- **from outside**: through DevTools (or the desktop's accessibility service) only. No script runs in the tab.
- **an isolated script**: a script in the tab, in a compartment of its own. It sees the same elements, but the page's scripts cannot see it, its names or its listeners. Playwright's own finding and clicking runs this way.
- **in the page**: a script in the page's own world, or a write to its elements. The page's scripts can notice it.

These are levels 1, 2 and 3 of principle 19; level 4 is "anything".

## 1. The answers in short

1. **One composite, every picture a view of it: yes**, and the live page fits as the timeline's "now" end. Two things are not views: the act itself (a click goes to the page as it is now) and records that are not pictures of the app (Playwright's trace, an audit), which sit on the timeline as entries. What stands in the way today: the page is kept in three different forms by three readers, and the one kept for every step is made in the page (section 3).
2. **Put together most efficiently**: one read from outside per moment, taken only when the page changed and something asks; pictures stored once; frames kept as changes against the frame before, keyed by the live element; everything derived (levels, outline, a copy that can be drawn, accessibility names, text read from pixels) made only when a view asks. A read may be reused while nothing changed, for at most 750 ms; the act always takes a last look at now, so an old read costs a retry and never a wrong click (section 6).
3. **What stays live**: the input and the last look before it, waiting, and the value a check compares. Everything else (naming, picking, explaining, evidence, diagnosis, the flip book, scripting from a past run) works on a frame (section 7).
4. **One setting.** The four levels are how far anything may reach into the app. `intrusiveness` (live, copy, quiet) is the same axis asked at three moments. Read from outside, copy and quiet are the same level; `never` is an ordinary pin of that one setting (section 8).

Three findings Dan should know before the rest:

- **A regular test is not passive today, locked or not.** Measured on a three-step test: the page can see two names PlayBlocks adds to it, a wrapped drawing call, a mark on its root element, about 850 reads made in its own world, and its server gets one request it did not make itself. With `intrusiveness: { never: true }` the result is identical (section 4).
- **The reader from outside is slow on big pages because of one loop, not because of DevTools.** On a page of 30,900 nodes it takes 2,494 ms against 692 ms for the reader in the page, which is why huge pages go to the reader in the page. With that loop fixed (tried on a copy; the markup comes out byte for byte the same) it takes 629 ms there, and 1,197 ms at 55,100 nodes against 1,291 ms in the page. The cut at 30,000 elements, and the lock's refusal of such pages, can go (section 6.1).
- **Scripting from a past run names elements with code of its own** (`src/workbench/site/picture.js`: its own naming, its own list of nine element types, its own finder), apart from the snapshot engine and the project's element types. As a view of the composite it uses the one engine (section 5.4).

## 2. How the numbers are measured

Chrome 158 headless, two cores, Playwright 1.65.2, the code on main at 2026-12-18. The page is an order desk written from scratch: a form, a toast and a table of N rows (a link, a status, a checkbox, a text box and a hover menu per row). Times are medians of 3 to 5 runs after a warm-up. The scripts are a few dozen lines each and sit outside the repo (research changes only `docs/review`); each number below says what it calls, so a build chat can take it again. "What the page notices" is a real test run through the built package, as the e2e tests do. Which compartment Playwright's own parts run in is read from its code (1.65.2 resolves selectors and prepares screenshots in its `utility` world) and checked against a page that wraps its own calls.

## 3. The map: what captures, stores or shows today

### 3.1 What reads the page or the desktop

Capture cost in ms, by page size (DOM nodes as DevTools counts them):

| DOM nodes | Outside reader today | Outside reader, labels listed once | Reader in the page | DevTools' call alone | Frozen page | Complete copy | Engine reads the file | Picture PNG / JPEG | Chrome's full accessibility tree |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1,200 | 42 | 40 | 34 | 9 | 14 | 16 | 33 | 33 / 16 | 17 |
| 5,600 | 170 | 143 | 125 | 43 | 59 | 71 | 105 | 32 / 16 | 108 |
| 22,100 | 1,484 | 470 | 512 | 197 | 265 | 287 | 494 | 35 / 15 | 763 |
| 30,900 | 2,494 | 629 | 692 | 283 | 337 | 392 | 624 | 33 / 15 | 1,296 |
| 55,100 | not run (its markup writer alone: 6,222) | 1,197 | 1,291 | 528 | 607 | 735 | 1,193 | 34 / 16 | 3,380 |

The first three columns are whole captures with the step recipe and the reader pinned; one run to the next differs by a few percent.

Sizes at 5,600 nodes: the snapshot's markup 370 KB (35 KB zipped); the frozen page 213 KB (21 KB zipped); a picture of a 1280 by 720 window 83 KB as PNG, 66 KB as JPEG.

Each reader, in the same four points:

- **The snapshot, read from outside** (`src/driver-browser/domsnap.ts`, DevTools' DOMSnapshot). *Captures* the whole tree with shadow roots (closed ones too) and same-process frames, boxes, paint order, 17 computed styles, field values; from these it works out hit tests, covers and levels. *Source* `domsnapshot`, plus the top layer and focus, the style sheets' hover rules, and per unnamed control Chrome's accessibility name. *Cost* in the table. *Touches the page*: almost not. A few reads still run in the page's own world: a text area's typed value (one call per text area, up to 200), the device pixel ratio, the window size when no viewport is set, and the canvas text notes (one call per canvas). The focused element is read by an isolated script. Section 6.1 shows what can come from outside.
- **The snapshot, read in the page** (`src/driver/capture.ts`, the walker). The same markup. Used over 30,000 nodes, under print emulation, when DOMSnapshot fails, and in browsers without DevTools. *Touches the page*: it runs in the page's own world, keeps a map of refs on `window`, and for closed shadow roots a second map (`src/driver-browser/closed.ts`).
- **The desktop snapshot** (`src/driver-windows`, `src/driver-mac`, `src/driver-linux`). The accessibility tree as the same markup, with an embedded web page grafted in. *Source* `uia`, `ax-mac` or `atspi`, with second opinions on roles. *Touches the app*: never; a desktop is always read from outside. Its time on a real Windows app is an open measurement (`docs/open-items.md`).
- **The frozen page** (the steps module's `frozen.ts`). A copy of the page that can be drawn: its markup without scripts, typed values, style sheets as text, pictures of canvases, videos and frames, and each image stored once by its content. Taken before every element action by default (the `freeze page` row), reused while the page's change counter says nothing changed, saved in the project under `frozen/` and attached to the run. *Source*: none of the registry; it is a walker of its own. *Touches the page*: yes. It runs in the page's own world (hit tests, every box, every style sheet's rules), takes element pictures with Playwright's default (which writes a style into the page for the instant of the shot), and asks the app's server again for each image it has not stored.
- **The complete copy** (`src/driver-browser/copy.ts`). Also a copy that can be drawn, with every frame and shadow root. Taken at a failure by default (`failureDiagnosis`), or with every step picture (`completeCopy: 'steps'`). *Source*: DevTools, its own second DOMSnapshot call. *Touches the page*: never.
- **The step picture** (`attachScreenshot` in `src/steps/run.ts`). A PNG of the window after each page interaction; the same picture twice is stored once; scored against the one before after the test. *Touches the page*: the shot itself does not (it passes `caret: 'initial'`). Before it, masked values are blanked on the live page and put back after (`src/steps/maskshot.ts`): a write to the page's text and fields, when the test holds a masked value. Other shots (the driver's `picture` and `screenshot`, screen blocks, the copy's self-check) use Playwright's default and write the caret style.
- **The change log** (`src/steps/tense.ts`). What appeared, changed or went away, for checks about the past (`was visible`, `has appeared`) and for the "delta" entries between pictures. *Touches the page*: an observer in the page's own world and a reader under a random name on `window`.
- **The watch stream** (`src/watch/watch.ts`). Console, errors, network, dialogs from Playwright's events (outside); the person's input and summarised page changes from a script in the page's own world, which also sets `__pbWatch` on the root element and reaches Node through the name `__pbWatchPush` on `window`. An element that "appeared" makes Node take a picture and, at most every 2 s, a whole snapshot (`src/steps/watching.ts`).
- **The change counter** (`changeKey` in `src/steps/capture.ts`). Decides whether a capture or a freeze may be reused. An observer and seven listeners in the page's own world.
- **Canvas text** (`src/steps/canvastext.ts`). Wraps the page's own `fillText`, `strokeText` and `clearRect` so text drawn on a canvas can be found. In the page by nature: on every test page, from before its first script.
- **The key book** (`src/snapshot/same.ts`, put into the page for an element a step holds). The identity check on live elements, with an observer of its own.
- **The failure recording** (`src/steps/recording.ts`, setting `diagnosis`, off by default). Slow frames and layout shifts from observers in the page; the screen's last seconds and Chrome's trace from outside.
- **The accessibility tree**. Per unnamed control in every snapshot; whole on `ax.query --full` and at a failure. From outside. Whole, it costs about as much as a snapshot.

One page can carry five PlayBlocks observers at once (watch, change log, change counter, key book, the selector engine's own counter), each watching the same changes for its own use.

### 3.2 What is stored, and where

- **In the run record** (`playblocks-results/`): the entry timeline `log.jsonl` (one stream per attempt, every source writing into it, with pointers such as `img:`), pictures once per launch by hash, `flip.json`, the frozen page of each element step, a snapshot for each thing that appeared, and at a failure the complete copy, the accessibility tree, the snapshot, the viewer and the watch stream. Playwright's trace is linked, never copied.
- **In the project**: `frozen/<spec>/` (the pages of the last run, for picture mode), `frozen/checks/`, `screens/<name>/` (a picture and `elements.json`), `clips/<name>/`.
- **In a session** (`.playblocks/snapshots/`): each `snap` as a whole file, the last 50.

So "the page at this moment" exists in three forms: the canonical tree (the only one the query language, identity and levels read), the frozen page and the complete copy. `flip.json` calls the frozen page "the composite kept before each element step" (`src/records/evidence.ts`); it is a different tree, turned into a snapshot when needed (`fromFrozen`). The principle says the canonical snapshot tree is the only stored tree.

### 3.3 What shows a page or a desktop

- **The flip book** (`src/dashboard/site/flip.js`; `runs.flip` in the Workbench). Plays a run's step pictures with a playhead; changed boxes, marks and the pointer's path are drawn over them as layers. From `flip.json` and the stored pictures. Touches nothing.
- **The run log and the dashboard**. The entry timeline (`runs.window`, `log.find`) and an index built from records. Derived, can be rebuilt, touch nothing.
- **Scripting from a past run's pictures** (picture mode, `src/workbench/site/picture.js`). Shows the frozen page of each step in a sandboxed frame; a click on an element adds a step. It finds and names elements with its own code on the frozen page's markup. Touches nothing live.
- **The viewer** (`src/snapshot/viewer.ts`). One self-contained page per moment: the picture with the tree's boxes over it. A view of a snapshot file already; each viewer file carries its own copy of the picture and the tree.
- **The Workbench's Page tab** (`wb.mirror` in `src/workbench/ops.ts`). On main it asks for a JPEG of the session's page about three times a second (a poll, not a stream) and passes the person's clicks, wheel and keys to the page as real input; Pick takes a fresh snapshot and names the smallest element at the point. In four seconds with four small changes on the page: 14 pictures, 2.2 MB, 242 ms of the page's main thread. DevTools' screencast over the same four seconds: 5 pictures (one at the start, one per change), 334 KB, 25 ms.
- **The agents' views**. `snap` (the outline of a fresh snapshot, with the step recipe), `snap.diff` and `snap --since` (two outlines compared by ref), `find`, `screenshot` and `screenshot --marks`, `evidence`, `state.digest`, the picture tools, `search`. All read a snapshot or a picture; none is live. After each `snap` the refs are also handed to the page (`publishRefs`, a map written in the page's own world) for the Workbench's overlay, whether or not an overlay is open.
- **The live locators** (`src/steps/pagequery.ts`). A step's query compiled to Playwright's locators, with PlayBlocks' own engine for what Playwright has no form for. Both run as isolated scripts (checked: a page that wraps its own `getAttribute` and `querySelectorAll` sees no call from either). The step's other reads do run in the page's own world: about 340 `getAttribute` calls for one click on a page of seven elements (section 4).
- **Steps on a driver** (`src/steps/ondriver.ts`). Desktop tests and the Workbench's `step` find the element in a fresh snapshot and act by ref. On a browser the act writes the ref into the page's own world, then clicks through Playwright.

## 4. What a page can notice today (measured)

A test of three steps (enter text, click, check a text) on a small page that watches its own world and whose server counts requests. With the default settings:

| What the page or its server sees | Where it comes from |
| --- | --- |
| The names `__pbWatchPush` and `playblocks.changes.<random>` on `window` | the watch stream, the change log |
| The registered symbols `playblocks.canvas` and `playblocks.changes` on `window` | canvas text, the change counter |
| `__pbWatch` on the root element | the watch stream |
| `CanvasRenderingContext2D.prototype.fillText` is not the browser's own | canvas text |
| In its own world: 655 `getAttribute`, 62 `getComputedStyle`, 60 `querySelectorAll`, 31 `getBoundingClientRect`, 28 `getClientRects`, 11 reads of a field's value, 6 `elementFromPoint`, 2 `document.styleSheets`, 2 `activeElement` | the steps' own reads, the observers, the frozen page |
| `/logo.png` asked for twice | the page, then the frozen page's own request |

With `whenever: { 'freeze page': 'off' }` the second request, the hit tests, the style sheet reads and the change counter go; 611 `getAttribute`, 54 `querySelectorAll`, 36 `getComputedStyle` remain. With no step at all: 45 `getAttribute`. One click alone: 387 `getAttribute`, 38 `querySelectorAll`. So most of the reads are the steps' own, not the capture: `src/steps/run.ts` alone holds 55 `evaluate` calls, and Playwright runs those in the page's own world.

With `intrusiveness: { never: true }` every number above is the same. The lock built on 2026-12-17 refuses the reader in the page and the in-page failure observers; the open-items note already says the fixture's scripts wait for this research. The measurement adds the steps' own reads and the frozen page to that list.

This conflicts with two lines of `docs/principles.md`: "Regular tests write nothing into the page" and "anything a page could notice is opt-in".

## 5. Answer 1: every one as a view of the one composite

### 5.1 The model

- **One timeline per session** (a test attempt, an agent's session, a Workbench session, a desktop app's). The entry timeline `log.jsonl` already is "one stream, every source writes into it"; the composite's frames become entries of that same stream.
- **A frame** is the composite at a moment: the canonical tree, and a picture when one is taken. Frames are kept as changes against the frame before (section 6.3).
- **Sources feed it**, as the registry in `src/snapshot/sources.ts` says: each declares what it can tell, its cost, its level and where it exists.
- **A view declares what it needs**: which facts (structure, boxes, pixels, names), at which moment or range, for which slice (the page, one element, a region). The composite picks the cheapest sources within the level in force and makes only that. `pickSources` does exactly this; today only the recipes call it, with one fixed list of facts and the level written as `page` in the code (`src/steps/capture.ts`). Lazy loading is this rule applied to capture: principle 23, nothing resolves until it is needed.
- **A view is a component**: it takes a timeline, a moment and a slice, and other views can hold it.
- **The "now" end**: while a session is open the last frame is the live page. It is shown live (pictures arrive as the screen changes) and stored only when something captures it. Acting happens only there. A pick works on any frame, now or past, and gives the element's identity and its wording, never an act.

### 5.2 The basic views

| View | What it shows | Needs |
| --- | --- | --- |
| Picture | the pixels at a moment; at now, live | pixels |
| Outline | the tree as lines, for a slice | structure, role, name, states |
| Marks | boxes, numbers, changed areas, the pointer's path, where a fact came from: drawn over a Picture by the viewer, never into it | boxes, the entry timeline |
| Drawable copy | the page drawn again without scripts, at any window size | structure, styles, assets |
| Changes | what differs between two moments | two frames |
| Entries | the log's rows in a range | the entry timeline |
| Playhead | a moment on the timeline | the timeline's times |
| Pick | the element at a point of a frame: its identity and its wording | boxes, hit, the identity keys |

### 5.3 Everything in the map, as a view

| Today | As a view of the composite | What changes |
| --- | --- | --- |
| Snapshot from outside, snapshot from the page, desktop snapshot | sources of the same frame | nothing in shape; the outside reader's reads in the page go (6.1) |
| Frozen page and complete copy | one Drawable copy, made from the same outside read when a view asks | the in-page freeze and its second request go; one copy format |
| Step picture, appeared picture, mirror picture, agents' screenshot | Picture | one pixel source, taken from outside |
| Change log, watch's page changes, change counter, key book's observer | one change feed between frames | one feed in place of five observers |
| Flip book | Playhead + Picture + Marks + Changes | reads frames; `flip.json` becomes a listing of them |
| Viewer | Picture + Marks + a panel for the picked node | a view over a frame, not a file with its own copy of both |
| Page tab | Picture at now + Outline at now + Pick, with the person's input passed through | pictures by screencast, sent when the screen changes |
| Picture mode | Playhead over a run's steps + Drawable copy (or Picture + Marks) + Pick | Pick and naming through the one engine |
| Run view (saved page beside the page a run saw) | two Drawable copies at two moments + Changes | the same parts |
| Agents' `snap`, `snap.diff`, `screenshot --marks`, `evidence` | Outline, Changes, Picture + Marks, the node panel, as text | refs that stay the same while the element lives (6.3) |
| Run log, dashboard | Entries; an index derived from records | frames are pointers in the same stream |
| Screen blocks, clips, frozen checks | a saved frame, or a stretch of frames, with one "same element" and one "how alike" | their own element check and likeness fold into `same.ts` and one comparison |

What is not a view:

- **The act.** A click, a key, a drag go to the page as it is now (section 7).
- **Entries that are not pictures of the app**: Playwright's trace (linked, never read by default), an audit's scores, a performance trace, a heap snapshot. They sit on the timeline as entries with pointers, as today.

### 5.4 Conflicts with what is built

- Three stored forms of the page (3.2) against "the canonical snapshot tree is the only stored tree".
- The per-step capture is the in-page freeze, against "default capture never touches the page".
- Picture mode's own naming and finding (`nameOf`, `categoryOf`, `findTarget`, `sentenceFor` in `src/workbench/site/picture.js`): a second copy of logic the engine has (`describeAction`), which knows the project's element types and profiles. Principle 25 names the same fault; `docs/review/2026-12-18-source-first-audit.md` does not list this one.
- Screen blocks compare elements by "same tag, and the same id or text" (`src/steps/screen.ts`); frozen checks and clips compare pages by a list of roles and names of their own. `same.ts` is the one identity check since 2026-12-17.
- `snap.diff` compares outlines by ref, and refs are numbered again in each snapshot. After a scroll of 400 pixels the diff of a 16 KB outline is 44 KB (levels and boxes shift, rows enter and leave the window). By live element with boxes in the document's own coordinates, the same scroll changes 5 nodes.
- The source-first audit finds how a state is detected written four times: for the live page, for the in-page filter, for a snapshot, and as a table. Two of the four exist because the same fact is read in two places, the page and a frame. When a step's reads come from the frame (change 6 in section 9), the reader for the live page goes with them.
- The setting text of `completeCopy` says every step keeps a composite. The code keeps a frozen page per element step, and a composite only when something appears and at a failure.

## 6. Answer 2: putting it together most efficiently

### 6.1 One reader from outside, and what it still asks the page

Each of these is tried on Chrome 158; the page's own world sees none of the outside forms.

- **A text area's typed value** is in the DOMSnapshot reply itself (`textValue`). The reader does not read that field and calls into the page once per text area instead.
- **The focused element**: DevTools' own selector matching, `DOM.querySelector` with `:focus`, with no script, also through a closed shadow root (the host matches, then its root is asked).
- **The device pixel ratio**: the only fact with no outside form on an emulated screen; an isolated script reads it unseen, or it comes with the picture's size.
- **The markup writer's time** is one loop: `labelsOf` walks every node of the document for each control it is asked about. Listing the document's labels once makes the same reply come out as the same markup, byte for byte, in 109 ms instead of 1,083 ms (22,100 nodes) and 250 ms instead of 6,177 ms (55,100 nodes). The whole capture is then level with the reader in the page at every size measured (the table in 3.1: a little slower on small pages, a little faster on huge ones), the cut at 30,000 has no reason left, and a locked run reads huge pages instead of refusing them. The reader in the page stays only for browsers without DevTools and print emulation.
- **Hover rules** cost 1 to 2 ms; the top layer and focus 2 to 3 ms. Not worth changing.

Size: small each; one session with tests.

### 6.2 What is captured by default, and what only when a view asks

Default, for every step of a regular test, all from outside:

- **the picture** after each page interaction (16 to 35 ms; the same picture stored once, as today);
- **the change feed** between frames (about 1 ms a read, 6.4);
- **the tree** of the page a step is about to act on, when the feed says the page changed since the last frame. In the step this is DevTools' call alone (9 ms per 1,000 nodes); writing the markup and the change against the frame before can wait until the attempt ends, where pictures are scored already. Whether the tree is kept for every step or only at failures is Dan's choice (question 4).

Only when a view asks:

- the engine's read of a frame (levels, labels, sections: 33 ms at 1,200 nodes, 105 at 5,600, 494 at 22,100), so never inside a step unless the step itself needs it (a reveal, `{{page: …}}`, a picture query, an explanation of a timeout);
- the Outline, the Marks;
- the Drawable copy: from the same read, with the style sheets' text DevTools hands over and assets taken from the browser's own cache, so the app's server gets no second request;
- accessibility names beyond the unnamed controls, the whole accessibility tree, text read from pixels, hit tests beyond the budget, other window sizes, a picture beyond the window.

The five recipes (light, step, big-page, agent, failure) become named sets of what views need, not five amounts of the same bundle.

### 6.3 How the changes between steps are kept

A frame is a keyframe (the whole tree) or a list of nodes changed, added and removed against the frame before. Measured on the 5,600-node page (keyframe 370 KB, 35 KB zipped):

| One action | Nodes that differ, by live element | As JSON |
| --- | --- | --- |
| tick a checkbox | 1 | 0.3 KB |
| type three letters | 1 | 0.2 KB |
| submit, a toast shows | 1 changed, 1 added | 0.4 KB |
| hover opens a menu | 3 | 0.6 KB |
| scroll 400 pixels | 5 | 0.6 KB |
| a row is added at the top | 4,006 | more than a keyframe |

Four rules make this hold:

- **Key by the live element**: DevTools' backend node id in a browser, the runtime id on a desktop. It is the same for the same element in every capture, and it is the first link `same.ts` already uses. Refs then stay the same while the element lives (today "until the next snapshot"), which also makes `snap.diff` exact and a stale ref rare.
- **Boxes in the document's coordinates, relative to the parent**, with the scroll as one fact of the frame. A row added at the top then changes 273 boxes, not 4,023; a banner that pushes the whole page down changes 7, not 4,051.
- **Paint order is not kept as a number.** A toast renumbers 750 nodes. What a view needs is the result (what covers what), worked out when the frame is read.
- **A new keyframe** on navigation, when the changes would be larger than about a third of a keyframe, and every so many frames, so a viewer never replays a long chain.

Sessions keep their snapshots the same way in place of 50 whole files.

### 6.4 The change feed, from outside

Three signals, none a script:

- **Chrome's counters** (`Performance.getMetrics`: nodes, layouts, style recalculations), about 1 ms a read. They move for a text change, a new row, typing, a tick, a toast, and also for two things the in-page counter misses: a menu opened by hover through CSS alone, and a field's value set by a script without an event. They do not move for an attribute with no effect on what is drawn (`aria-selected` nobody styles), nor for a scroll.
- **DevTools' DOM events**, once the document is handed over (`DOM.getDocument`, 25 ms on 4,800 nodes, once per document): each insert, removal, attribute and text change, naming the node. They cover the attribute the counters miss; they do not see a tick, a hover or a scroll. Their load on a page that changes thousands of nodes a second is not measured.
- **Scroll, window size and address**, from outside.

On a desktop the same feed is the accessibility service's own change events (the open item C7). Together the three caught every change tried. They say that and where the page changed; what a moment looked like still needs a read. For checks about the past (`was visible`, a toast that showed between two steps) the feed must also say whether the element was on show: an observer as an isolated script gives exactly what the in-page one gives today, unseen by the page (tried: it gets the mutations and the person's trusted input with values; the page finds no name, no mark and its observer untouched). `src/workbench/frameworld.ts` already installs scripts this way in child frames. Chrome only.

### 6.5 How old a read may be before a step acts

- A read is reused while the change feed says nothing changed, and for at most 750 ms (`CAPTURE_REUSE_MS` today), because an animation drawn by the compositor alone moves no counter.
- The act never trusts the read: it takes a last look at now (section 7). When the last look disagrees (the element is gone, moved, covered), the step reads again and retries within its wait time.
- So the 750 ms is a tuning number, not a safety one. On a desktop the same holds with the helper's own check ("refuses a point that another program's window covers").

### 6.6 Pictures

- One pixel source, from outside: DevTools' capture for a stored picture, its screencast for the live end. The live picture of another machine is screen sharing, so it stays off until that machine's own configuration switches it on.
- Masking painted onto the stored picture, over the boxes of the nodes whose text or value holds a masked value (the tree read at the same moment knows them). The live page is not written. What is drawn on a canvas stays unfound, as today. This is also what the principle says: the only change to a stored picture is masking secrets.

## 7. Answer 3: what stays live, and why

- **The input and its last look.** A click must land on the element as it is now: still there, where it is drawn now, on top now, enabled now. From outside this is three DevTools calls (scroll into view, the box, the element at that point) and takes 2.5 to 7 ms; the whole click 15 ms; a cover is named and nothing is clicked. Playwright's own click does the same from an isolated script, with its waiting.
- **Waiting.** "Until it shows" is a loop of looks at now. Playwright's locators do it in the tab; on a desktop and in a run from outside it is a fresh read each time, as `ondriver.ts` does.
- **What a check compares.** Plain words mean the live state a person sees; ordinals and members are read fresh each time (`docs/principles.md`). The value compared is read at now, never from a frame older than the phrase.
- **Reveals.** Content that shows only on hover or after a scroll exists only after the act.

Everything else can work on a frame: finding candidates, naming an element, a pick, levels and "why hidden", evidence, a failure's explanation, the flip book, scripting from a past run. After a soft failure the principle already says so: digging happens on the copy, never on the live page.

A pick on a past frame can never be acted on. It gives the element's identity (the trusted keys of `same.ts`) and its wording; at now the element is found again by that identity, a near tie is "could be either of two elements", and then the last look and the input follow.

On live pages the principle "queries compile to Playwright's own locators" keeps its place at level 2 and above: auto-waiting, strict mode and retries are worth more than one finder everywhere. At level 1 and on a desktop there is no script in the app at all, so the composite's own query finds and the last look acts; a browser at level 1 runs the way a desktop test runs.

## 8. Answer 4: the run levels and `intrusiveness`: one setting

### 8.1 What is built

- The four levels exist as a tag on composite sources only (`Tier` in `src/snapshot/sources.ts`). No setting carries a level; steps ask for sources at `page`, written in the code; no step records the level it ran at; no operation, step or hook item is tagged with one. Principle 19 asks for all four.
- `intrusiveness` is about diagnosis at three moments: `hardFailure` (live, copy, quiet), `softFailure` (copy, quiet), `agents` (any, quiet), and `never`.
- The lock reads `intrusiveness.never`.

### 8.2 Why they are one

Live, copy and quiet answer "how far may diagnosis reach into the page": live is anything (the test has stopped); quiet is from outside only. Copy means "dig on the offline copy": the copy is built from outside, and digging on it touches no app at all, so toward the app it is the same level as quiet. The only difference on main is that quiet leaves the composite out, with the comment that its capture runs in the page (`src/steps/failurecopy.ts`). On ordinary pages it is read from outside, so that difference has no ground left. How much is kept is already its own setting (`failureDiagnosis`, `completeCopy`).

So: **one setting, the level, with four values** (from outside, an isolated script, scripts in the page, anything), inherited like any setting (principle 18). The moments are places it can be set, not a second axis: the steps of a test, after a hard failure, after a soft failure, agents and the Workbench. `never: true` is that setting pinned to "from outside" at the master block, with the ordinary pin. Each source, operation, step and hook item says the level it needs; a step that needs more than the level in force fails and says so (principle 19: never raised quietly); each step's entry records the level it ran at.

Shipped defaults that match what Dan has locked: steps at "an isolated script" (Playwright's own finding and clicking, nothing in the page's own world); after a hard failure "anything"; after a soft failure "from outside"; agents and the Workbench "anything". The steps' default can be "an isolated script" only once changes 4 and 6 of section 9 are built; until then steps honestly need "scripts in the page", and the setting says so.

### 8.3 What each part needs today, and the lowest level it could run at

| Part | Today | Lowest possible |
| --- | --- | --- |
| Snapshot from outside | outside, with a few reads in the page and one isolated | outside |
| Snapshot in the page, closed roots handed over | in the page | in the page (browsers without DevTools only) |
| Desktop snapshot, pictures, input | outside | outside |
| Complete copy | outside | outside |
| Frozen page | in the page, and a request to the server | outside, as the Drawable copy |
| Step picture | isolated (Playwright prepares the shot in its own compartment); some shots write a style | outside |
| Masking for a picture | a write to the page | none: painted on the stored picture |
| Playwright's locators, clicks, checks; PlayBlocks' selector engine | isolated | isolated |
| A step's other reads (labels, names, sections, keys) | in the page, some 300 per step | outside, read from the frame |
| Acting by ref (`ondriver.ts` on a browser) | in the page (writes the ref), then isolated | outside |
| Refs handed to the page after each agent `snap` | in the page | only while an overlay is open |
| Change counter | in the page | outside |
| Change log, watch's input and page changes, key book | in the page | isolated (Chrome); outside with less detail |
| Canvas text | in the page | in the page, by nature |
| Dropping focus after a text field (`focus.normal`) | a script's `blur()` in the page | a real key or click, or leave the focus |
| Failure recording's observers | in the page (opt-in) | isolated |
| Workbench overlay, recorder, pointing; `eval`, `cdp`, mocks | anything | anything |

### 8.4 What a run locked to the most passive level then refuses

Dan locked that it refuses the in-page fallback. With one level setting the lock is the pin, and it refuses by the same rule everything above its level: the reader in the page, canvas text, the in-page freeze, masking on the page, a step's reads in the page's own world, the scripted blur, the in-page observers. Whether it also refuses isolated scripts, Playwright's own included, is question 1.

## 9. What fits, what conflicts, and the size of each change

Ordered so each step stands on its own; all Chrome first.

| # | Change | Fits | Conflicts with what is built | Size |
| --- | --- | --- | --- | --- |
| 1 | The outside reader's fixes: labels listed once, the typed value from the reply, focus by selector, the 30,000 cut gone, quiet keeps the composite, every shot without the caret style | "never touches the page"; the lock reads huge pages | none; markup is the same | small each, one session |
| 2 | One pixel source from outside; the Page tab by screencast; masks painted on stored pictures | "overlays are drawn by the viewer"; "the only change to a stored picture is masking" | `maskshot.ts`, the mirror's poll, five places that take shots their own way | medium |
| 3 | The Drawable copy from the outside read; the in-page freeze goes; assets from the browser's cache | one stored tree; nothing in the page | the frozen page's format and its users: picture mode, frozen checks, clips, `flip.json` | medium to large |
| 4 | One change feed from outside; the observers that remain run as isolated scripts | "anything a page could notice is opt-in" | five observers; the change log's and the watch's page scripts | medium |
| 5 | The level as one setting: values, inheritance, tags on sources, operations, steps and hook items, refusals, the level on each step's entry; `intrusiveness` takes this shape | principles 18 and 19 | `intrusiveness`'s four parts and their words; `passiveLock` | medium |
| 6 | A step's reads come from the frame, not from the page's own world | regular tests write and read nothing in the page | the `evaluate` calls around finding in `run.ts`; a Playwright element must be matched to its node without a call in the page | large |
| 7 | Frames kept as changes: keyed by the live element, relative boxes, keyframes; refs that live as long as the element; sessions and records use it | the composite timeline is the one capture | per-capture refs; whole files per snapshot; the outline diff by ref | large |
| 8 | Views as components: Picture, Outline, Marks, Drawable copy, Changes, Entries, Playhead, Pick; the flip book, viewer, Page tab, picture mode and Run view built from them; agents get the same as text | principle 1; "anything a human can do in the GUI, an agent can do" | each of those is its own page with its own code; picture mode's own naming | large |
| 9 | One "same element" and one "how alike" for screen blocks, clips and frozen checks | one identity check | their three comparisons | medium |
| 10 | A browser run from outside only: the composite's query, the last look and input through DevTools (the path desktop tests take) | principle 19's first level | Playwright's locators are not used there; checks about the past need the feed from outside | large; only if question 1 says so |

Canvas text stays a script in the page whatever is built; it becomes opt-in or stays on by question 2. Firefox and WebKit have no DevTools, so there every read is in the page: they run at level 3 or not at all, which is the tech debt already listed.

## 10. Questions only Dan can answer

One at a time, each with what it decides.

1. **How deep does the lock go?** When a run is locked to the most passive level, may PlayBlocks still run its own helper inside the tab, in a compartment the page's scripts cannot see? Playwright itself finds and clicks things this way. Example: a test against a live banking site. If yes, the lock sits at level 2: Playwright's locators keep working, and the page's own world sees nothing. If nothing at all may run in the tab, the lock sits at level 1: a browser test then runs as a desktop test does (read from outside, a last look, a click at the point), without Playwright's own waiting. Level 1 is change 10, the largest.
2. **Canvas text: on for every test, or switched on where needed?** Today every test page has its drawing calls wrapped, so `click the "Q3" Text` finds a label drawn on a chart; a page can see the wrap. Off by default keeps regular tests out of the page's own world, and a block that needs canvas text says so (it needs level 3).
3. **Checks about the past in a locked run.** `was visible` and `has appeared` need something watching between steps. In a run locked to level 1: refuse them with a clear message, or answer from the outside feed, which knows an element came and went but not always whether it was on show?
4. **The tree for every step, or only when asked?** Keeping it for every step means any step of any past run can be explained and scripted from, at about 35 KB zipped for a first frame of a 5,600-node page and well under 1 KB for most steps after it, and 9 ms per 1,000 nodes in the step. Keeping only pictures and changes is lighter still, and then picture mode has pages only for runs that asked for them.
5. **Where do a run's pages live?** Picture mode reads `frozen/<spec>/` in the project, written by the last run. As frames of the run record nothing is written into the project by a run; as project files they are in Git and a teammate sees them without running. Which one?
6. **The setting's name and words.** One setting named `intrusiveness` whose value is the level, with the four values written `outside`, `isolated`, `page`, `anything`, and parts for the moments (`steps`, `hardFailure`, `softFailure`, `agents`)? Live, copy, quiet and `never` then go.
