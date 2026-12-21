# Phase 7: the views as components

Research for step 1e of `docs/plan.md`, chat `research-1e-1221`, 2026-12-21. Nothing is built here, and `docs/plan.md` and `docs/open-items.md` are unchanged. This is the design page steps 3b, 4a and 4b build from. It says what each view is and what it is made of (a frame, its changes, and the pictures and log a run already keeps), gives each view's text form for agents, and lists what each one deletes. It also shows where held calls 77 and 78 and business entities (roadmap call 25) fit. The calls made here are listed at the end for Dan's review; the lead moves them into `docs/open-items.md`.

How it was checked: main at `f01a3ca`. I read these and compared them with the locked text in `docs/open-items.md` ("The run timeline", "The agent's glance"):

- picture mode and the Run view (`src/workbench/site/picture.js`);
- the Workbench's flip book (`openFlipbook` in `src/workbench/site/app.js`) and the dashboard's (`src/dashboard/site/flip.js`);
- `flip.json`'s writer (`src/records/evidence.ts`) and every reader;
- the viewer (`src/snapshot/viewer.ts`) and its writers;
- the Page tab and its Pick (`wb.mirror` in `src/workbench/ops.ts`), and `describeAction` (`src/workbench/collab.ts`);
- `snap` and lean sessions (`src/agent/ops.ts`), and a step's reply (`src/agent/drivestep.ts`);
- the frame store and its changes (`src/snapshot/frames.ts`, `src/snapshot/changes.ts`, `src/snapshot/diff.ts`);
- `runs.window` (`src/record-tools/window.ts`) and the entities page (`src/dashboard/entities.ts`, `src/dashboard/site/entities.js`).

`npx playblocks ops` and `grammar.read` were run for the operations and step lines this page names. No e2e test was run.

## In short

1. **Eight components, one input.** The eight are Picture, Outline, Marks, Drawable copy, Changes, Entries, Playhead and Pick. Each one works on a moment of a run or a session: the frame in force, the frame before it, the picture, and the log around it. All of that is kept already, and no view has a file of its own.
2. **Each component has a core and two forms.** The core is a function in the module that owns the data (`records` for the log, `snapshot` for frames, `steps` for naming an element). Agents read the text form. The drawn form is a component that the Workbench and the dashboard share. When the browser needs a core, the library serves it, as it serves the reference reader today; it is never copied.
3. **Five things are built from them:**
   - the flip book, which picture mode and the Run view fold into;
   - the viewer, which is the flip book at one moment;
   - the Page tab, which shows the live moment;
   - the Entries view with business entities;
   - the glance, the agent's text of one moment.
4. **Today the same jobs are done several times over:**
   - three flip books;
   - three ways of naming an element (picture mode, `describeAction`, the glance's own still to come);
   - two viewers of a stored page;
   - two sets of the same SQL questions about entities.
5. **Naming an element (held calls 77 and 78) is one engine,** and the recorder, the palette, `point`, the Page tab and picture mode all use it. It writes `the`, so the thing it writes must find exactly the picked element on that frame, inside the step's context.
6. **What goes:**
   - `flip.json` and the three players;
   - the viewer file, its own list of roles, `snapshot.viewer` and the setting part `timeline.viewer`;
   - picture mode's own naming, finding, sentence writing, markers, colours and block list;
   - `describeAction` and its role table;
   - `frames.steps`;
   - lean sessions, and the step reply's receipt line and `--diff` (the glance carries both);
   - the second copy of the entity questions.
7. **Facts to add to the master first:**
   - the element a phrase acted on, as its ref in the frame kept before it;
   - a picture's size, on its entry;
   - Chrome's `isClickable`, in the frame;
   - a frame (not an outline file and a viewer) for a desktop app at a failure;
   - page facts in the attention rules.
8. **The build:**
   - 3b: the Outline, Changes and the glance;
   - 4a: Playhead, Picture, Marks, Drawable copy and Pick, then the flip book and what folds into it;
   - 4b: Entries with business entities. It builds on 4a's Entries component, so it runs after 4a, not beside it.

## 1. What there is today

| What a person or an agent sees | Where it is | What it keeps of its own |
| --- | --- | --- |
| The dashboard's flip book | `src/dashboard/site/flip.js`, reading `flip.json` | a player, a marks list, change boxes, the pointer |
| The Workbench's flip book | `openFlipbook` in `src/workbench/site/app.js`, a dialog, reading `flip.json` through `runs.flip` | a second player, marks, boxes and pointer; inserting a typed step |
| Picture mode | `src/workbench/site/picture.js`, through `frames.steps` and `frames.page` | its own naming (`nameOf`), its own role-to-type table (`CONTROLS`, `categoryOf`), finding by text (`findTarget`), a sentence writer (`sentenceFor`), markers written into the drawn page with colours of their own, a third flip book (a timer over the steps), `STEP_TYPES` |
| The Run view | `src/workbench/site/picture.js`, through `runs.log` | finds a step's page by looking for the phrase's name in the step's title (`keptOf`) |
| The viewer | `src/snapshot/viewer.ts`. It is written by `src/steps/failurecopy.ts` at a page's failure, by `src/steps/run.ts` after each page interaction (`timeline.viewer: 'steps'`) and at a desktop app's failure, and by `snapshot.viewer` | a self-contained HTML file with its own copy of the picture and the tree, and its own list of roles a person can act on |
| A desktop app at a failure | `src/steps/run.ts` | an outline text file, a picture and a viewer, attached; no frame |
| The Page tab | `wb.mirror` and the outline in `src/workbench/site/app.js` | its Pick names through `describeAction` |
| The recorder, the palette, `point` | `describeAction` and `ROLE_CATEGORY` in `src/workbench/collab.ts` | a second role-to-type table and a second sentence writer |
| Agents' outline and changes | `snap`, `snapshot.outline`, `snap.diff` | `--under`, `--roles`, `--view`, `--max` and `--fp` are cut inside `snap`; a lean session changes their defaults |
| A step's reply | `step` (`src/agent/drivestep.ts`) | a receipt line, `--diff`, counters, `attention` |
| The log around a moment | `runs.window` (`src/record-tools/window.ts`), each player's marks list, the dashboard's Live page | each filters the log its own way |
| Business entities | `entities` (`src/dashboard/entities.ts`) and the dashboard's Entities page (`src/dashboard/site/entities.js`) | the same SQL questions, written once in each |

`flip.json` is an index over `log.jsonl`, and that log already holds everything in it but one fact:

| Part of `flip.json` | Where the log already holds it |
| --- | --- |
| frames | the `shot` entries: picture, step, change score, change boxes, "looks the same" |
| marks | the `delta`, `input` and `appeared:` entries |
| pages | the `frame` entries |
| pointer | the points on the input entries |

The one missing fact is the picture's size. `flip.json` is read by both flip books, `shots.at` and `visual.compare` (`src/record-tools/logtools.ts`), and `clip.make` (`src/steps/clips.ts`).

The two Lit files (`src/dashboard/site/vendor/lit.js` and `src/workbench/site/vendor/lit.js`) are the same file, byte for byte.

## 2. The input: a moment

A moment is a time on one timeline: a run, read from its record, or a session, which is now. A view needs these four things at a moment, and all are kept already:

- **The frame** in force, and the frame before it. A run keeps these as `frame` entries, stored as changes in the launch folder; a session keeps them in its own store.
- **The picture** in force: the `shot` entries and their files, or the live picture for a session.
- **The log** around the moment: `log.jsonl`, with the watch rows already in it as entries.
- **The step** the moment falls in, from the `step` entries.

Each view shows the latest item at or before the playhead's time, never a later one. A picture and a frame show the same state of the page only when nothing changed between them. Where the record cannot tell, the view says which one it shows and when each was taken. For the same reason, Pick works only on a frame (never guess).

Facts to add to the master before anything reads them, following each step's pattern: add the fact, switch the readers, delete the copies.

| Fact | Where it goes | Who needs it |
| --- | --- | --- |
| The element a phrase acted on, by its ref in the frame kept before it | the frame note (`FrameNote` in `src/steps/frames.ts`) and the `frame` entry (`src/records/entries.ts`) | Marks (picture mode's numbers), the Run view, the glance's head line. Today picture mode finds the element again by searching the target's text |
| A picture's width and height | the `shot` entry | Picture and Marks without `flip.json` |
| Chrome's `isClickable`, for an element with a click handler | the frame's markup, read with the rest of DevTools' DOMSnapshot (`src/driver-browser/domsnap.ts`) | the glance's controls with no name, and Pick on such an element |
| A desktop app's window at a failure, kept as a frame with its picture | the app's failure in `src/steps/run.ts`, through `keepFrame` | the viewer on a desktop. The outline file and the viewer file go |
| What makes something on the page shout | the attention rules, widened to page facts (section 5) | the glance |
| UI Automation's `LiveSetting` | the Windows driver's capture | the glance on a Windows desktop (needs a Windows run) |

## 3. The eight components

Each component below gives what it shows, its core, its text form for agents, its drawn form for people, and what goes when it is built.

### Playhead

- **Shows:** where on the timeline the views are: a time, the step it falls in, and the frame and picture in force. It is a slider with each picture's change as a bar, ticks for the steps, play and pause, and previous and next.
- **Core:** the moments of a run, worked out from its log. These are the steps, the pictures (with change score and boxes), the frames (with their step and the element acted on), the marks and the pointer's path, all on one clock; `at(t)` gives what is in force at a time. It is a pure function over entries, in `records` beside the entry format. It computes what `flip.json` holds, at the time it is asked. For a session the moment is now, and there is no slider.
- **Text form:** a pointer, written the way the record tools take it: `r1a2b/st4`, `r1a2b/e212`, a time range. There is no new syntax.
- **Drawn form:** the slider. Moving it moves every view beside it. Two linked playheads (the Run view's sides) move together by step.
- **Goes:** `flip.json`, the two players' sliders, picture mode's timer.

### Picture

- **Shows:** the picture of the moment, untouched, or the live picture for a session (the screencast the Page tab already shows).
- **Core:** the `shot` entry in force and its file. Where the failure recording kept the bell's small pictures, those are pictures of the moment too.
- **Text form:** a pointer and its facts (`img:<id>`, size, change score, step), as `shots.get` gives by default. It sends pixels only when asked.
- **Drawn form:** the picture scaled to its box. A "raw" switch hides every mark.
- **Goes:** the viewer's own copy of the picture.

### Drawable copy

- **Shows:** the page of the frame in force, drawn without scripts by `drawFrame` (`src/snapshot/frames.ts`) and served by `frames.page`. Pages only: a desktop has no drawable copy, and its Picture stands in for it.
- **Core:** `drawFrame`, unchanged. Every element keeps its `data-pb-id`, so a click on the copy gives its ref.
- **Text form:** none. An agent reads the Outline of the same frame, and `frames.page` writes the copy to a file when asked.
- **Drawn form:** a sandboxed frame with no scripts. Nothing is written into its document; marks lie over it.
- **Goes:** picture mode's style sheet and markers written into the drawn page.

### Outline

- **Shows:** the frame as lines, one for each element worth a line, as agents read it today.
- **Core:** `outline` (`src/snapshot/outline.ts`) with one slice. The slice has these options: `under` a ref or fingerprint, `roles`, a standing `view`, a `context` (held call 78), `max`, fingerprints on or off, and the mode. Today `snap` cuts these itself in `src/agent/ops.ts`. They move into the one function, so `snap`, `snapshot.outline`, the Page tab and the glance all cut the same way.
- **Text form:** the lines, unchanged.
- **Drawn form:** the lines, with each ref a link. A click puts the Marks' highlight on that element and shows its details.
- **Goes:** the slicing inside `snap`, and the outline text file of a desktop app's failure.

### Changes

- **Shows:** what changed between two frames: elements added, changed, moved and gone, by ref.
- **Core:** `changedRefs` and `snapshotChanges` (`src/snapshot/changes.ts`, `src/snapshot/diff.ts`), within one life of a page. Across runs (the baseline), elements are matched by identity (`src/snapshot/same.ts`), never by text. Pixel changes come from the `shot` entries' boxes and are kept apart and labelled as pixels, since structure owns the nodes and pixels only fill holes.
- **Text form:** the `+ ~ - >` lines of `snap.diff`, unchanged. Each line says which comparison it is: since the last step, or against the baseline.
- **Drawn form:** marks of the kind "change" over the Picture or the copy. Added and changed elements show with the later frame's boxes; gone elements with the earlier frame's.
- **Goes:** the step reply's `--diff`, since the glance carries the same lines.

### Marks

- **Shows:** boxes and numbers over a Picture or a copy. They mark:
  - the step's element, and the other steps on the same page with their numbers;
  - what changed;
  - where input was given, and the pointer;
  - the controls, numbered;
  - the picked element;
  - a context's slice, with everything outside it dimmed.
- **Core:** a list of marks for a moment, each with its kind, ref, box, number and label. The boxes come from the frame (`data-pb-box`, the composite's, which stay right even where the copy's layout differs from the screen) or from the `shot` entry.
- **Text form:** the numbered list `screenshot --marks` returns (`1 n44 button "Pay"`). An agent that asks for a marked picture gets a copy with the marks drawn into it, and the plain picture is kept beside it, as today.
- **Drawn form:** a layer above the Picture or the copy. It is never drawn inside the copy and never written into a stored picture. Its colours are roles in the one role sheet (`src/workbench/site/roles.css`), so no page script holds a colour.
- **Goes:** picture mode's markers and their colours, the viewer's boxes, and the two players' box and pointer layers.

### Entries

- **Shows:** the log around the moment: steps, phrases, calls, network and console rows, signals, saves and business entities. It filters by kind, step, text or time, and a click on a row moves the playhead to it.
- **Core:** the rows of a time window and their kinds, as `runs.window` gives them (`mergeWindow` and its table of kinds in `src/record-tools/window.ts`). This is a pure function over entries. It moves into a browser-safe file of `records`, beside the Playhead's core, and its table of kinds is the one place a kind gets its group.
- **Text form:** `runs.window`'s rows, unchanged.
- **Drawn form:** a list beside the player, kept in step with the playhead.
- **Goes:** the players' marks lists and, with 4b, the dashboard's second copy of the entity questions.

### Pick

- **Shows:** the element at a point of the copy, or at a point of a Picture whose frame is of the same moment, or a ref clicked in the Outline, together with how a step names it.
- **Core:** first it finds the element: top-most first at the point (`snapshot.at`), the smallest with a role or a name, as the Page tab picks today; or by the ref clicked on the copy. Then the naming engine (section 4) names it, inside the moment's context.
- **Text form:** the element's outline line and the thing a step would say: `n44 button "Pay" → the "Pay" Button`. Or, when nothing names it, why not, with the element's facts ready for a new type.
- **Drawn form:** a crosshair over the Picture or the copy. The host decides what a pick does: picture mode adds a step after the step at the playhead; the Page tab puts the element on the palette.
- **Goes:** picture mode's own naming, finding and sentence writing; `describeAction` and `ROLE_CATEGORY`.

## 4. Naming an element: held calls 77 and 78, fitted

Held call 77 sets this test: "the step's first match on that frame is the element clicked (`the` takes the first)". Dan's call of 2026-12-21 08:38 changes what `the` means: it now takes exactly one, two that fit stop the step, and `a` takes the first. So the test becomes:

> **The thing written, read by the grammar and found on that frame, finds exactly one element, and that element is the one picked.**

A pick never writes `a`, because a step that takes the first of two passes on a page where the wrong one comes first.

The engine tries these candidates in order; the first that passes the test wins:

1. **A defined type that fits,** most specific first: a variant before its parent, and the project's or a profile's type before PlayBlocks' own. It writes the element's name as that type's name match reads it: `the "Pay" Button`.
2. **`Element` with the first trusted key** that the grammar can write and the name match reads. The keys are tried in the order of the trusted list in `src/snapshot/same.ts`, with a profile's `attributes.trust` first: `the "pay-btn" Element`.
3. **Narrowed by where it sits.** Each of the above is tried in turn, three ways:
   - inside its nearest named container: `the "Pay" Button in the "Checkout" Form`;
   - beside a named neighbour, with a place word: `the "Save" Button below the "Email" Textbox`;
   - by its position among those that fit: `the 2nd "Save" Button`. Position comes last, because it is the first to break when the page changes.
4. **Nothing is written.** It says what it tried and offers to define a new type, with the type's query filled in from the element's facts.

The engine reads only through the grammar and finds only through the query on the frame, so it can write nothing that a step would read another way. It lives in `steps`, beside the finder, which already holds the grammar, the element types and the frame together. The recorder, the palette, `point`, the Page tab's Pick and picture mode all call it.

In human mode it names only by what a person sees: a name that only a screen reader hears is not used (`describeAction`'s rule today), and the keys it tries are the ones the name match reads in the mode in force.

Held call 78, fitted: **under a context, the views take its slice.** Say the playhead is on a step inside `in the "Orders" Table:`, or inside several nested contexts. The context's thing is found on the frame, and then:

- the Outline lists only that part of the page;
- the Marks dim everything else on the Picture or the copy (the copy is not cut, because a page cut out of its layout draws wrong);
- Pick refuses a point outside the context and says so ("outside the context: in the "Orders" Table");
- the test of 77 runs inside the context, so the step it writes is relative to it: `click the "Edit" Button`, not the whole path.

When the context finds nothing, or more than one, on that frame, the views say so and Pick picks nothing.

Example: the playhead is on step 6 of a test whose step 5 opened `in the "Orders" Table:`, and the person clicks the second row's Edit icon.

1. Candidate 1 gives `the "Edit" Button`, which finds 20 buttons inside the table, so it fails the test.
2. Candidate 2: the icon has no trusted key.
3. Candidate 3 gives `the "Edit" Button in the "1042" Row`, which finds exactly that icon. Picture mode writes it as the step after step 6.

## 5. What is built from the components

### The flip book, with picture mode and the Run view folded into it

There is one player, a tab in the Workbench and a page in the dashboard. It shows the Playhead; the Picture or the Drawable copy (a switch; the copy is offered where the moment has a frame); Marks; Changes; and Entries. It reads the record's own streams.

- **Picture mode is the flip book of a spec's latest run, with Pick on.**
  - It shows the copy of the frame kept before the playhead's step, with the numbered steps of that page as marks.
  - A pick adds a step after the playhead's step. Right-click "Mark as required" and the Frozen Page check stay, and the engine writes them too.
  - Selecting a step block moves the playhead to that step.
  - Its separate mode goes, and with it `frames.steps` and its own flip book.
- **The Run view is two flip books side by side:** this run and its baseline (the latest run, as today, or the last pass or the golden run by choice), with their playheads linked by step. A failed Frozen Page check shows the saved page on the other side, and Accept stays (`frozen.accept`). Matching a step to its page by its title goes, because the frame entry names its step.
- **"Flipbook of the last run"** on a test block's right-click opens this tab at that test. The dialog goes.

### The viewer

The viewer is the flip book opened at one moment: the failure, or any frame a person opens. Marks show every element's box, and a pick shows its role, name, states, level and why.

The record already keeps what the viewer needs (the frame at the failure and its picture), so nothing is written for it. What goes: the viewer file, `viewerHtml`, its list of roles, `snapshot.viewer` and the setting part `timeline.viewer`. Where the dashboard's run page and the Workbench's Diagnosis tab link to `diagnosis/viewer.html` today, they open the flip book at the failure. A desktop app's failure keeps a frame of its window and its picture, and opens the same way.

### The Page tab

The Page tab is the live moment, with no playhead. It shows:

- the Picture, the live picture it shows today;
- Marks of what is picked;
- Pick, onto the palette, through the engine;
- the Outline of the session's latest frame.

### The glance (text only)

The glance is the agent's text of one moment, as locked in `docs/open-items.md` ("The agent's glance"). It is put together from the components:

| Line of the glance | Made from |
| --- | --- |
| `page: Checkout, step 4` | the Playhead (the frame's title, the step) |
| `! new "Card declined" (error) since last step` | the attention rules over Changes and Entries |
| `- gone spinner since last step: page ready` | Changes since the last step, with the rules |
| `! missing "Order placed" (success) baseline: …` | Changes against the baseline |
| `~ changed n44 button "Pay" [disabled] baseline: …` | Changes against the baseline, significant elements only |
| `n31 textbox "Card number" ="4242 ••••"` | the Outline, cut to the controls (to an overlay's controls while one covers the page) |
| `n52 clickable "Use another card" (guessed from its text)` | the Outline's line for a clickable element with no name, named as the lock says |

How the glance is built:

- **What shouts comes from the attention rules, widened.** `src/agent/attention.ts` holds rules over watch rows today (a failed request, a page error). The glance also needs rules over the page: a role that shouts, a word, a look that changed, an overlay, a spinner. These become one kind of definition, `attention`. Each rule says what it reads (the page or the watch) and how it ranks when the thing appears and when it goes. The shipped words and ranks are defaults that a project overrides in `attention.json`, as today. A reply that carries a glance carries no `attention` pointers beside it, so no row is told twice.
- **Colour, and the principle about it.** `docs/principles.md` says "Colour alone never makes something a status message; once other clues have identified one, colour may decide its severity". So a text that turned red shows in the glance as what it is (`~ changed text "Email is invalid" (turned red)`) and ranks as a warning. It ranks as an error only when a word, a role or a field marked invalid beside it agrees.
- **A request the step started** is told apart from the background by its async stack, which only `dense` keeps. At any other density the glance says "during the step", never "started by".
- **One setting, `glance`,** is a row of the settings table. It is on by default, and its budget of 40 lines is a part of it. `--profile` on a call and `session.profile` turn it off, as the lock says, and a plain run reads nothing for it.
- **When it comes:**
  - with the reply of a call that gives input (`step`, `act`, `dialog`) when the page changed;
  - when something appears while a check waits;
  - when asked: `glance` on a session, or on a run at a step (`--run r1a2b --step 4`), worked out at that time from the frames the record kept. Where the record kept no frame after the step, it says so and gives the picture's pointer instead.
- **Lean sessions fold into it.** `session start --lean`, `session.lean` and the lean defaults of `snap`, `step` and `watch` go. The glance is the small reply, and `snap` gives the whole outline when asked. The step reply's receipt line and `--diff` go too: the glance's head line adds the ref acted on and its box, and its change lines are the diff. Counters stay a field of the reply.
- **On a Windows desktop** the glance is the same, made from UI Automation frames once the driver reads `LiveSetting`, with colours taken from the picture for what changed only.

### Entries and business entities (roadmap call 25)

- **Within a run,** the Entries view filtered to the `entity` kind lists the entities the run worked with, each with the step that recorded it. A click moves the playhead there.
- **Across runs,** the dashboard's Entities page is Entries over the index's entity rows. Today its questions are written twice: in Node (`src/dashboard/entities.ts`) and in the browser (`src/dashboard/site/entities.js`). They go into one browser-safe file of `dashboard` that both read.

## 6. Where the code lives

- **Cores stay where their data is.**
  - `records`: the run's moments and the entries of a window, in one browser-safe file over the entry format. `runs.window`, `runs.flip`, `shots.at`, `visual.compare` and `clip.make` read it.
  - `snapshot`: the Outline's one slice, Changes, `snapshot.at` and `drawFrame`.
  - `steps`: the naming engine.
  - `agent`: the glance, where replies are shaped.
- **The drawn components** are Lit components shared by the dashboard and the Workbench. They live in a new module, `views` (workbench side). It also takes over the server of browser modules: today `src/workbench/libserve.ts` serves only the template module's reader, and it widens to a list of browser-safe files. The hub then serves both sites the same files, and the dashboard's build copies them for a hosted dashboard.
- **Each component takes a source.** The hub's source asks operations, so every view works. The files' source reads the record directly; it is what a hosted dashboard has, and it gives the Playhead, the Picture, Marks of pixels and input, and Entries. There, the views that need a frame say to open the run where a hub answers (a local dashboard or the Workbench).
- **One Lit.** The module `views` holds the one copy both sites load.

## 7. What goes, with its guard

Each removal carries its guard in the same commit, and the builder adds a "Second pass" line for it to `docs/open-items.md`.

| What goes | Step | Guard |
| --- | --- | --- |
| The slicing inside `snap` | 3b | structure: the outline is cut in one function |
| Lean sessions (`--lean`, `session.lean`, `Session.lean` and their defaults), and their lines in `guide/README.md`, `guide/tools.md`, `src/cli/toolsguide.ts` and `src/mcp/server.ts` | 3b | the command line already refuses an unknown flag; nothing else is needed |
| The step reply's receipt line and `--diff` | 3b | structure: the reply's shape is the glance or the plain result |
| `flip.json`: its writer in `src/records/evidence.ts`, and its readers in `src/dashboard/site/flip.js`, `runs.flip` (`src/workbench/ops.ts`), `flipOf` (`src/record-tools/logtools.ts`) and `src/steps/clips.ts` | 4a | check: a test lists a run folder's files and fails on one the reporter does not name |
| The Workbench's flip dialog (`openFlipbook`, `#flip-dialog` in `src/workbench/site/index.html`) and picture mode's timer | 4a | structure: one player component |
| Picture mode's `nameOf`, `CONTROLS`, `categoryOf`, `findTarget`, `sentenceFor`, its markers and colours, `STEP_TYPES` and `frames.steps` | 4a | check: `src/workbench/site/picture.js` leaves `COLOURS_TO_MOVE` and `BLOCK_LISTS_TO_MOVE` in `scripts/check-page-words.ts`, and the page-words check refuses a page script that maps roles to type names |
| `describeAction` and `ROLE_CATEGORY` (`src/workbench/collab.ts`) | 4a | structure: only `steps` exports a function that names an element, and the module boundary check refuses another, as 3a and 3b refuse a second reader |
| The viewer: `src/snapshot/viewer.ts` with its list of roles; `snapshot.viewer`; the step viewer, the app failure's viewer and outline file (both in `src/steps/run.ts`); the viewer in `src/steps/failurecopy.ts`; and the part `viewer` of `timeline` in `src/settings/table.ts` | 4a | check: the reporter refuses an HTML attachment from a step (a view stored in a record), with a test |
| The second Lit | 4a | check: the package check refuses two copies of one vendored file |
| The second copy of the entity questions | 4b | check: the page-words check refuses a page script that holds SQL the served questions hold |

## 8. The build, part by part

Each part ends pushed, so a chat whose context grows long can stop between parts.

### Step 3b (phase 7a): Outline, Changes and the glance (L)

1. The Outline's one slice: `snap`, `snapshot.outline` and the Page tab cut through it.
2. Changes against the baseline: elements matched by identity, and the step lined up by its sentence through the lining up `runs.cause` already does. This reads `src/record-tools`; it changes nothing there.
3. `isClickable` in the frame, and the outline's line for a clickable element with no name.
4. The attention rules widened to page facts; the setting `glance`; the glance and the operation `glance`; the step reply.
5. What goes for 3b (section 7). `scripts/agent-tasks.ts` loses its lean way, since `--lean` is gone; step 5a adds the glance as a way of seeing.

Files: `src/snapshot/outline.ts`, `src/snapshot/diff.ts`, `src/driver-browser/domsnap.ts`, `src/agent/ops.ts`, `src/agent/drivestep.ts`, `src/agent/attention.ts`, `src/agent/sessions.ts`, `src/settings/table.ts`, `src/mcp/server.ts`, `src/cli/toolsguide.ts`, `guide/README.md`, `guide/tools.md`, `scripts/agent-tasks.ts`.

Overlap with 3d, in the same wave:

- 3d names `src/cli` and the operation `snapshot.outline`.
- 3b changes `src/cli/toolsguide.ts` (only the lean lines) and makes `snapshot.outline` cut through the slice.

Either the lead names 3d's files more narrowly (`src/cli/main.ts`), or 3b makes those two changes after 3d releases.

Tests:

- Unit tests for the slice and for the glance over stored frames; the pages in `scripts/agent-tasks/` serve as fixtures, the icon with no name among them.
- One e2e on Chrome for a step's reply carrying the glance.

### Step 4a (phase 7b): Playhead, Picture, Marks, Drawable copy, Pick, and the flip book (L to XL)

1. **The facts first:** the acted element's ref on the frame entry; the picture's size on the shot entry; a frame kept for a desktop app's failure.
2. **The moments of a run, worked out from its log.** `runs.flip` (it keeps its name), `shots.at`, `visual.compare` and `clip.make` read them, and `flip.json` goes.
3. **The naming engine and Pick.** `describeAction` and `ROLE_CATEGORY` go, and the recorder, the palette, `point` and the Page tab call the engine.
4. **The module `views`:** the components (Entries among them, since the player needs it), the browser modules it serves, and one Lit.
5. **The flip book** in the Workbench and the dashboard. Picture mode, the Run view and "Flipbook of the last run" fold into it, and `src/workbench/site/picture.js` leaves both lists of the page-words check.
6. **The viewer** as the flip book at a moment. The viewer file, `snapshot.viewer` and `timeline.viewer` go, and the guide says how to open a failure: `guide/running.md`, `guide/workbench.md` and the blocks chapter in `src/cli/blocksguide.ts`.

Files:

- records: `src/records/entries.ts`, `src/records/evidence.ts`, a new file of `records`;
- steps: `src/steps/frames.ts`, `src/steps/run.ts`, `src/steps/failurecopy.ts`, `src/steps/clips.ts`, a new file of `steps`;
- snapshot: `src/snapshot/viewer.ts`, `src/snapshot/ops.ts`;
- settings: `src/settings/table.ts`;
- Workbench: `src/workbench/collab.ts`, `src/workbench/ops.ts`, `src/workbench/libserve.ts`, `src/workbench/site/picture.js`, `src/workbench/site/app.js`, `src/workbench/site/index.html`, `src/workbench/site/vendor/lit.js`;
- dashboard: `src/dashboard/site/flip.js`, `src/dashboard/site/flip.html`, `src/dashboard/site.ts`, `src/dashboard/site/vendor/lit.js`;
- record tools: `src/record-tools/logtools.ts`;
- the rest: `scripts/check-page-words.ts`, `src/modules.json`, the guide pages above, and the new module `views`.

Overlap: 4b builds on the Entries component, so it cannot run beside 4a. 4c (coverage) adds tests and touches none of these files.

### Step 4b (phase 7c): Entries and business entities (M)

- the Entries view filtered to entities, in the flip book and on the dashboard's run page;
- the Entities page made from Entries;
- the entity questions in one file.

Files: `src/dashboard/entities.ts`, `src/dashboard/site/entities.js`, `src/dashboard/site/app.js` and the Entries component in `views`. It runs after 4a, beside step 5a, which touches none of them.

## 9. Calls made here, for Dan's review

Each one is a default a project or a later step can change.

1. **The cores stay in the modules that own their data.** Only the drawn components and the server of browser modules form a new module, `views` (workbench side).
2. **A hosted dashboard draws no frames in phase 7.** It shows pictures, marks of pixels and input, entries and the playhead. Frames need the hub; reading them in a browser would need a second frame reader, or the reader and `drawFrame` made browser-safe, and nothing measured yet asks for that.
3. **Picture mode has no mode of its own.** It is the flip book of a spec's latest run with Pick on.
4. **The Run view is two linked flip books.** The other side is the latest run, as today, or the last pass or the golden run by choice.
5. **The viewer is opened, never written.** The record keeps the frame and the picture it needs, and `timeline.viewer` and `snapshot.viewer` go.
6. **A desktop app's failure keeps a frame** of its window and its picture, like a page's.
7. **A pick never writes `a`.** The thing it writes must find exactly the picked element (`the`, as Dan's call of 08:38 reads it).
8. **The naming order is held call 77's:** a type, then a trusted key, then a place, then a position, with the position last.
9. **Under a context, the copy is dimmed outside the slice,** not cut.
10. **The naming engine lives in `steps`,** beside the finder.
11. **The attention rules are the one kind** for both the glance's shouting and a reply's pointers. A reply that carries a glance carries no pointers.
12. **Red text alone ranks as a warning.** It becomes an error only when a word, a role or an invalid field agrees (the principle on colour).
13. **"Started by the step" needs the async stack,** which only `dense` keeps. Otherwise the glance says "during the step".
14. **`glance` is a setting with one part,** its budget of 40 lines. The limit of ten lines of what shouts stays as locked until a real case asks to change it.
15. **When the glance comes:** with input calls that changed the page, when something appears during a check's wait, and from the operation `glance` on a session or on a run's step.
16. **Lean sessions, the receipt line and `--diff` go.** The glance's head line adds the ref acted on and its box. Counters stay.
17. **Step 3b deletes the lean way of `scripts/agent-tasks.ts`;** step 5a adds the glance's way.
18. **The pictures' change bars and pixel boxes stay,** as the Playhead's bars and as Marks of the kind "pixels", labelled apart from the element changes.
19. **`frames.steps` goes, and `runs.flip` keeps its name,** now read from the log.
20. **Step 4b runs after 4a,** beside step 5a: it builds on 4a's Entries component.
21. **One Lit,** held by `views`, for both sites.

## 10. Not covered here

- The Workbench's Log view (each phrase as it ran) is a view of entries too. It stays as it is until a step builds it from Entries.
- Queries across time and the failure's back-scan are not views (tech debt in `docs/open-items.md`).
- Screen blocks' thumbnails are a project's saved picture, not a run's.
- Frames in a hosted dashboard (call 2).
- How each component looks is Dan's to judge, in the Workbench.
