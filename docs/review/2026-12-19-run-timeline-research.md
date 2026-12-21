# The run record as a composite over time

Research for Dan, 2026-12-19 night (chat talk-1219, a planning talk). Nothing is built here. The question: one run record that is itself a composite of every useful source (the live picture, a composite read of the page at each capture, DevTools, Playwright, the logs), each used as a source of data, as a bell that says "capture now", or both. Light by default, denser for failure analysis, dense on request for debugging and flip steps. The composite snapshot stays what it is: the composite of one moment, for the query language, human mode, the levels, lazily made views and desktops in the same shape.

Companion pages: `docs/review/2026-12-18-composite-one-capture-research.md` (the one capture, the timeline's "now" end), `docs/review/2026-12-19-composite-off-the-shelf.md` (Playwright's trace and rrweb against ours).

## 1. In short

1. **Two composites, one shape.** The moment composite (the composite snapshot) stays the unit. The run timeline is a composite over time: streams of pictures, frames, log entries, network and console rows, input and counters, joined by time and by keys (the step, the frame, the element's live ref, the request). The timeline holds frames of the moment composite and never a second kind of page.
2. **Most streams exist already.** One run record keeps a layered log (`log.jsonl`), the watch rows, frames stored as changes, pictures with change scores and, when switched on, the failure recording's ring. A run even captures on change already: when something notable appears, it takes a picture and a frame. What is new is a better bell, one setting for density, links between streams, and views on it.
3. **The bell: measured (section 3).** The live picture is the only tripwire that sees every visible change, inside closed shadow roots and cross-site frames included. The bell a run uses now (the observer's "something notable appeared") sees neither shadow roots nor frames. Chrome's counters, read on the top page, miss a change inside a cross-site frame. The outside read sees all of it, in about 20 ms on the test page.
4. **Noise is judged by the page, not the pixels.** A picture that arrives where the page's stamp did not move, or where only a running CSS animation moved (DevTools' Animation domain says so, from outside), or where the only changed element has changed over and over, is not captured. An empty change against the last frame is dropped.
5. **Density is one setting.** About ten settings each decide a slice of what a run keeps today. One setting with three values (light, failure, dense), set on any block like every setting, would be their master.
6. **Links between streams can be exact, not only by time.** A request started by the page's markup matches an element's address in the frame. A request started by a script carries its async stack: measured, a Save's request leads back to the click handler, a poll's to a timer.
7. **Off the shelf:** Chrome's own domains (screencast, counters, Animation, DOMSnapshot, Network, async stacks, the trace ring) do the work, from outside. Playwright's trace stays beside the record (its waits are read already). rrweb is not used. On Windows, Desktop Duplication's changed rectangles are the live picture and the bell, and UI Automation events are bells (needs a Windows run).

## 2. What a run keeps today

| Stream | Where | By default | What starts it | Level |
|---|---|---|---|---|
| Steps, phrases, calls, saves, errors, signals | `log.jsonl`, one layered timeline per attempt: each entry with its time, its parent and its step index | on | the runner | none |
| The page before each element action | a frame of the run record, stored as changes (`frames/`) | on (the "keep page" whenever row) | each element action | outside |
| A picture after each page interaction | the pictures, stored once, with a change score against the step before | on (the "screenshot" whenever row) | each page interaction | outside |
| Something notable appeared | a picture (at most one per 300 ms) and a frame (at most one per 2 s), from outside (`src/steps/watching.ts`) | on | the observer's rule: a dialog, alert, status, tooltip, menu or list box, a popover, or a fixed or absolute element over z-index 100 | isolated (the bell), outside (the capture) |
| Network, console, page errors, WebSockets, dialogs, downloads, navigations, popups, input | `watch.ndjson`, and into `log.jsonl` as entries with their source; each row with the step that ran | on (`PLAYBLOCKS_WATCH=0` turns it off) | the page's events | outside, the input rows isolated |
| What finding, waiting, hooks and triggers did, and full values | `deep.jsonl.gz` | `logDepth` normal; deep in the Workbench; kept per `keepDeep` (on failure) | the runner | none |
| The failure recording | the diagnosis | `diagnosis` off; light keeps slow frames and layout shifts; full also the screen's last seconds (at most 5 pictures a second, 30 s) and Chrome's trace ring | a ring in memory, written on failure | isolated and outside |
| The failure explained | the diagnosis | `failureDiagnosis` on | the failure | outside, more after a hard failure |
| Playwright's trace | beside the record, when the project keeps it | the project's choice | Playwright | Playwright's own |

Settings that each decide a slice of what is kept: `diagnosis`, `logDepth`, `keepDeep`, `viewer`, `visual`, `pictureReach`, `composite`, the `whenever` rows (keep page, screenshot), `failureDiagnosis`, `audit`, `liveReport`.

## 3. Which tripwire sees which change (measured)

Chrome 158 (Playwright 1.65.2), headless, 800 by 600, a page served on 127.0.0.1 with a frame served on localhost (another site, so another process). Each change made once; one second watched; the stamp sampled every 50 ms (so a spinner's count is capped by the sampling). Two runs, the same counts. The scripts live outside the repository; each row below is one function call on the page.

| The change | Live picture: pictures sent | Chrome's counters (the feed's stamp on the top page): changes | The observer's log: entries | Animation domain: CSS animations started | The outside read sees it (time) |
|---|---|---|---|---|---|
| nothing (idle) | 0 | 0 | 0 | 0 | |
| a toast in the document | 1 | 1 | 4 | 0 | yes (19 to 21 ms) |
| a toast in an open shadow root | 1 | 1 | **0** | 0 | yes (20 to 22 ms) |
| a toast in a closed shadow root | 1 | 1 | **0** | 0 | yes (18 to 21 ms) |
| a toast in a cross-site frame | 1 | **0** | **0** | 0 | yes (17 to 20 ms) |
| an attribute nothing draws | 0 | 1 | 0 | 0 | |
| a change below the window | 0 | 1 | 3 | 0 | |
| a CSS spinner turning | 61 to 63 | 19 to 20 | 0 | 1 | |
| a script spinner turning | 62 to 63 | 19 | 0 | 0 | |

What it shows:

- **The live picture sees every visible change and nothing else.** Closed shadow roots and cross-site frames included; nothing when idle; nothing for a change off screen or one that is not drawn. A spinner sends a picture every frame (about 60 a second).
- **The observer's log, and so the bell a run uses now, sees only the document itself.** A change inside a shadow root (open or closed) or a frame is missing. A toast in a web component or in a cross-site frame is neither logged nor captured today.
- **Chrome's counters, as the feed reads them, miss a cross-site frame.** The frame runs in another process with counters of its own. The stamp says "unchanged" while that frame changed; a reused capture is capped at 750 ms (`CAPTURE_REUSE_MS`), so the cost is a stale read, never a wrong click.
- **The counters see what the picture cannot:** a change off screen, or one nothing draws.
- **DevTools' Animation domain names a CSS animation once, when it starts,** from outside. A spinner driven by a script raises no such event.
- **The outside read sees everything here,** at about 20 ms a read on this small page (9 ms per 1,000 nodes in the step, measured on 2026-12-18).
- Taking a snapshot, a stored picture or one of Playwright's screenshots while the live picture runs does not stop or slow it (measured: about 60 pictures a second before and after each).

What the live picture costs to send (Chrome 158, 1280 by 800, one second each):

| Asked for | Idle | One toast | A spinner turning |
|---|---|---|---|
| full size, JPEG quality 60 (the Page tab, the failure recording) | 0 | 1 picture, 68 KB | 59 pictures, 3.8 MB |
| 160 by 120, quality 30 | 0 | 1 picture, 1 KB | 60 pictures, 57 KB |
| the same, each picture acknowledged 250 ms late | 0 | 1 picture, 1 KB | 12 pictures, 11 KB |
| the same, `everyNthFrame: 6` | 0 | **0** | 10 pictures, 10 KB |

A small picture is enough for a bell; a late acknowledgement caps the rate without losing a change (Chrome sends the newest picture once acknowledged); `everyNthFrame` skips a lone change, so it is no use for a bell.

## 4. The design

### 4.1 Streams, as sources and as bells

| Stream | Source of | Bell for | Level | Where |
|---|---|---|---|---|
| Live picture (DevTools' screencast) | pictures | any visible change | outside | Chrome; Windows: Desktop Duplication |
| Chrome's counters, scroll, size, address | the stamp | changes off screen or not drawn | outside | Chrome, per process |
| Animation domain | noise: a CSS animation is running | (filter only) | outside | Chrome |
| Frame (the moment composite, read from outside) | the page at that moment | | outside | every surface |
| Watch rows: network, console, errors, dialogs, navigations | the rows | a dialog, a navigation, an error, a response after the step's input | outside | Chrome |
| The observer | the person's trusted input; exact change counts | (today: notable appearances) | isolated | Chrome |
| Step boundaries | the step entries | before an element action, after a page interaction | none | the runner |
| A heartbeat | | every few seconds while the counters move | none | the runner |
| Chrome's trace ring | performance at the failure | | outside | Chrome |
| Async stacks on requests | who started a request | | outside | Chrome |
| UI Automation events (structure, property, notification) | | a desktop change | outside | Windows (C7) |
| Playwright's trace | the waiting log of each call (read now) | | Playwright's | beside the record |

rrweb is not among them: its recorder runs in the page and cannot see closed shadow roots or cross-site frames; what it records, the frames and the bell above cover from outside.

### 4.2 When to capture

1. **A bell rings:** a picture arrives, a step boundary, a dialog, a navigation or an error, or the heartbeat.
2. **Has the page itself changed?** The feed's stamp against the last kept frame. Unchanged: keep the picture only, or nothing. (For a picture from a cross-site frame the top page's stamp says unchanged: see 6.1.)
3. **Is it noise?** A CSS animation is running (Animation domain) and the picture changed only inside that element's box; or the only changed element has changed in each of the last few kept frames (keyed by its live ref): mute it for a while.
4. **Capture:** read the frame from outside, keep it as changes against the last frame. An empty change is dropped.
5. **Caps:** at most one frame per so many milliseconds, a ring of so many seconds, as today's `appeared` capture already caps itself.

### 4.3 Density: one setting

One setting, set on any block, inherited, overridden or pinned (principle 18); the level (principle 19) still caps what each value may use.

- **light** (default): what a run keeps today (steps, a frame before each element action, a picture after each page interaction, notable appearances, the watch rows), with the live picture as the bell for appearances once the gap in 6.1 is fixed.
- **failure**: light, plus a dense ring in memory (frames on change, pictures up to 5 a second, the deep log, Chrome's trace ring) for the last stretch, written only when the test or the block fails. Today's `diagnosis: full` and `keepDeep: onFailure`, made one thing.
- **dense**: everything written as it comes: frames on every change, the pictures, the deep log, the async stacks for links. For debugging, recording a walk through, and flip steps.

The settings in section 2 that decide only what is kept for after the run become this setting's parts, as `diagnosis` holds `{ level, screen, window }` today; none stays a second way to say the same thing. `composite` and `level` change what a step reads, so they stay their own (section 9).

Size, from the 2026-12-18 measurements on a 5,600-node page (not measured as a whole): a whole frame 35 KB zipped; a tick 0.3 KB, three letters typed 0.2 KB, a toast 0.4 KB, a hover menu 0.6 KB; a whole frame again every 25 frames or on navigation. A dense two-minute test with 300 changes would keep roughly 150 KB of changes and a dozen whole frames, about 600 KB, plus its pictures.

### 4.4 Links between streams

Keys the record has: the time, the entry's parent and step index, the frame's id, the element's live ref (DevTools' backend node id, the same while the element lives, phase 5c), the request's id, the picture's id. Links written as fields on the entries they belong to (records stay the source of truth; the timeline view is derived):

- **A request and the element that asked for it.**
  - Started by markup (an image, a style sheet, a form): its address against the `src`, `href` or `action` of the elements in the frame of that moment. Exact.
  - Started by a script: its async stack (DevTools' `Runtime.setAsyncCallStackDepth`, from outside). Measured: a Save's request reads `(fetch) ← setTimeout ← onSaveClick`, a poll's `pollTimer ← setInterval ← (page start)`, an image's `← Image ← the function that made it`. A request whose stack leads back into the step's own input is caused by the step and its target element; any other is background. Without async stacks, all three read only their last function. Untested: the cost on a busy page, and apps whose framework listens once at the root (the link is then to the step's input, which is what is wanted).
- **Input and its element:** the step's target (known), and the person's own input rows against the frame at that point (Pick).
- **Console messages and errors:** their script line and step (kept now).
- **An appearance and its element:** its ref in the frame taken then.
- **A response and what it changed:** the first frame after it whose change shows values from the response body. An idea only.

### 4.5 Views on it

- **Flip steps** (Dan's held name): the flip book's slider over frames (their Drawable copies) rather than pictures, with the network calls, console messages and links of that moment beside the page.
- **Queries across time** (tech debt): the query language over a range of frames, "in any frame between step 3 and step 5".
- **The failure's back-scan** over the ring.
- **Exports:** HAR and OTLP are built from plain rows now. A Playwright trace export is not worth it while its format is internal.

Phase 7 builds the views as components (Picture, Outline, Marks, Drawable copy, Changes, Entries, Playhead, Pick); the timeline is their data.

## 5. The moment composite stays

It is a composite of sources about the same things (elements, windows), at one moment: the query language reads it, human mode and the levels are its facts, its views are made lazily, and a desktop's tree is written in the same shape. Network calls, console messages and input are things that happened, not things on show; they live beside it on the timeline, joined by time and keys, and never inside a frame.

## 6. Gaps found on the way

1. **A toast inside a shadow root or a frame is neither logged nor captured today** (measured, section 3). The observer listens on the document only, and the bell for notable appearances is the observer's.
2. **The stamp misses a cross-site frame's changes** (measured). The feed reads Chrome's counters on the top page's session only.
3. **About ten settings decide density** (section 2).

## 7. Where it touches the build

Lane B's files (`src/watch`, the capture files in `src/steps`, the flip book and the viewer), the records' entries, the settings table (lane C) for the one setting, and phase 7's views. Nothing here changes them.

## 8. Dan's answers (2026-12-19 23:59)

All five recommendations, locked, with two requirements of his own: `light` must be very light, above all with the browser on another machine (a VDI), and agents in a consumer project control the density as freely as people do, for the steps and actions they run themselves and for parts of the tests they write. What is to build, and the judgment calls left for review, are in `docs/open-items.md` (Locked, to build: the run timeline; and three bugs).

- One setting, `timeline`: `light`, `onFailure`, `dense`; plain runs `light` until a measurement says `onFailure` costs little; Workbench runs `dense`. The `keep page` and `screenshot` rows stay rows.
- The live picture is the bell on every run, small and acknowledged late (the table in section 3), measured for CPU on a parallel run and for bytes on a remote run first.
- Links by async stack in `dense` only; links by address at every density.
- Both gaps of section 6 are bugs.
- No "flip steps": the view is the flip book, and steps written from it are ordinary steps.

On a remote browser every picture and every page read crosses the network (remote mode tunnels Playwright's server; `src/remote`). A page read before each element action sends DevTools' whole reply each time, since the changes are worked out on the initiator. `light` is then set by a budget per step, in time and in bytes over the network, measured on a remote run; where the bell's bytes pass it, the bell runs beside the browser and only "changed, here" crosses.

## 9. Dan's rules on function (2026-12-20 08:44)

- The density changes only what is kept for after the run, never what a step sees, waits on or decides; the same test gives the same result at every density, on every machine. Different results on a VDI must never come from a different capture.
- Nothing sets the density by itself: not the machine, not a budget, not anything during the run. Where the bell runs on a remote machine is a design decided once from the measurement, never a switch at run time, and keeps the same data either way.
- A step that needs more capture to work (a check on a toast, a query over the past) gets it from its own need at every density; the density stays as set, so what runs keep stays comparable. What a step read to decide is kept with its entry at every density.
- Only the settings that decide what is kept for after the run become the density's parts (`diagnosis`, `logDepth`, `keepDeep`, `viewer`, `pictureReach`, `visual`'s keeping of pictures, `failureDiagnosis`). `composite` (which sources a step reads) and `level` change function and stay their own.
- Capture is not free for the page; every run record states its density, the dashboard shows it when two runs are compared, and a difference between runs of different densities is flagged as possibly the capture's.
- `dense` in the Workbench is a switch shown there, on by default, not a hidden default.

## 10. What a check's read costs (measured 2026-12-20, chat build-capture-1220)

The question of `docs/plan.md` (frame reads): once a check reads the frame, what does each look cost, in time and in bytes, with the browser here and with the browser on another machine, and where is the read worked out. Measured on the build machine (Linux, Chrome, headless, 1280 by 800) on a page of 6,020 elements (an order table of 600 rows, eight cells each), once still and once with a CSS spinner turning. A check looks as `lookUntil` does (`src/steps/checks.ts`): the page's read (`pageRead` in `src/steps/capture.ts`: the stamp, a new read where it moved, else the last one for at most 750 ms), a snapshot built once per read, its query, 100 ms, again, for 5 seconds. "Remote" is the same browser served by Playwright's server (`launchServer`, as remote mode tunnels it, `src/remote`) through a local relay that adds 30 ms each way and caps the link at 20 Mbit/s; "local" is the same relay with no delay and no cap, so the bytes are counted the same way. The scripts live outside the repository.

| | local, still | local, spinner | remote, still | remote, spinner |
|---|---|---|---|---|
| one stamp | 3 ms, 2.2 KB | 2 ms, 2.2 KB | 76 ms, 2.3 KB | 63 ms, 2.2 KB |
| one read | 339 ms, 202 KB | 268 ms, 201 KB | 615 ms, 202 KB | 559 ms, 201 KB |
| DevTools' reply alone | 169 ms, 196 KB (1.8 MB as JSON) | 167 ms | 309 ms | 291 ms |
| the snapshot built and queried | 230 ms | 235 ms | 225 ms | 222 ms |
| looks a second | 4.2 | 2.0 | 2.5 | 1.1 |
| reads a second | 1.0 | 1.6 | 0.8 | 1.1 |
| bytes a second | 208 KB | 331 KB | 161 KB | 225 KB |

What it shows:

- **A spinner makes every look read again.** Chrome's counters move all the time, so the stamp never matches; on a still page a read is reused for 750 ms (`CAPTURE_REUSE_MS`), so even a still page is read about once a second while a check waits.
- **The bytes are not the cost.** DevTools' reply is 1.8 MB as JSON, but Playwright's connection compresses it to about 200 KB: 80 ms of a 20 Mbit/s link. With a spinner a waiting check uses about 9% of that link.
- **The round trips were.** Before this measurement a read asked DevTools 21 questions one after another (the tree, the window, the DOM domain three times, the top layer, the focus, the invalid fields, each style sheet): 1,450 ms a read through the relay, 0.5 looks a second with a spinner. The read now sends its questions together, in the order they must be answered (`domRoot` in `src/driver-browser/domsnap.ts`): four round trips (the stamp, the tree with the window and the DOM, the questions on it, the stamp after), 560 ms a read through the relay, and the same answers.
- **Locally the time is the reader's own work:** turning the reply into the tree and the snapshot (about 100 ms) and building the snapshot to query (about 230 ms on 6,000 elements), not the browser.

**Decided** (Dan's rule: decided once from the measurement, the same for every run): the read and its changes stay on the initiator. Working them out beside the browser would save at most the 80 ms of transfer a read and would need a program of ours running beside every remote browser; the round trips it would also save are now four. A run Dan attends on a real VDI confirms the remote numbers (`docs/open-items.md`, "Waits on a Windows run (attended)").

## 11. What the bell costs (measured 2026-12-20, chat build-frame-1224)

The two measurements the lock asks for before the live picture is the bell on every run (`docs/open-items.md`, Locked, to build: the run timeline). The bell is DevTools' screencast at 160 by 120, JPEG quality 30, each picture acknowledged 250 ms late. Measured on the build machine (Linux, two cores, Chrome, 1280 by 800). The scripts live outside the repository.

**CPU on a parallel run.** Four browsers at once, as four workers, one page each; the CPU of the browsers' processes over 10 seconds, in percent of one core.

| The four pages | No bell | The bell |
|---|---|---|
| still | 1% | 1% |
| two still, two with a CSS spinner turning (headless) | 7 to 8% | 53 to 58% |
| each with a CSS spinner (headless) | 14% | 113% |
| the same, each picture acknowledged 1 s late | | 107% |
| each with a CSS spinner (headed, on a virtual display) | 16% | 115% |

The test process itself: 0% without the bell, 3 to 5% with four spinners.

**Bytes on a remote run.** One page of Chrome served by Playwright's server (`launchServer`, as remote mode tunnels it, `src/remote`), reached through a relay that counts the bytes both ways, for 10 seconds; beside the bell, the feed's stamp read four times a second.

| The page | The bell | The stamp, 4 a second | Nothing |
|---|---|---|---|
| still | 0 KB/s (one picture, at the start) | 10 KB/s | 0 |
| one toast, shown for 3 s | 0.3 KB/s (3 pictures) | 10 KB/s | 0.1 KB/s |
| a spinner turning | 13.4 KB/s (124 pictures) | 10 KB/s | 0 |

What it shows:

- **The bytes are small.** A spinner costs 13 KB a second through Playwright's connection, under 1% of a 20 Mbit/s link; a still page nothing; a toast about 3 KB. **Decided** (decided once from the measurement, the same for every run): the bell runs on the initiator, like the read. Running it beside the browser would save at most 13 KB a second and would need a program of ours beside every remote browser.
- **On a still page the bell costs nothing**, and while nothing moves Chrome sends no picture.
- **While something animates the bell costs about a quarter of a core per page.** Without it, Chrome draws a compositor animation without copying it out; with it, Chrome copies out and encodes every frame it draws. A late acknowledgement caps the pictures sent, not the drawing: acknowledged a second late it costs about the same. Four workers each waiting on a spinner take more than one of this machine's two cores, where they took a seventh of one.
- **The stamp as a bell** sees what the picture sees in a shadow root, open or closed, and in a cross-site frame (`src/steps/capture.e2e.ts`), and more (a change off screen, an attribute nothing draws, with the observer); read four times a second it costs about 1 ms a read here and 10 KB a second on a remote run, also while the page is still. It moves all the time while anything animates, as the picture does.

So the bell passes the measurement for bytes and fails it for CPU wherever a page animates: whether it is on by default waits on Dan (`docs/open-items.md`, "Waits on Dan: decisions").
