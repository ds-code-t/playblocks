# Build: the roadmap of 2026-12-04 (started 17:51)

Dan's request (17:51): build everything locked in the plan ("Roadmap in progress"), start to
finish, without asking; judgment calls listed here; targeted tests as fixes go in; the full
regression once at the end.

## Done, in order

1. Trial cleanups: `ops` is a short index of groups (`ops <group>`, `ops <op>` with its
   parameters, `ops --all`); parse reports a quoted part as a `value`; `records open` includes the
   diagnosis (`records.diagnosis` removed); the static dashboard in `.playblocks/dashboard`.
2. `coverage --strict` and `npm run regression:coverage`; `docs/regression/attended.md`.
3. The dialog wait as a setting (`dialogWait`, 3000 ms).
4. Keys by system: `Control` is Control everywhere, the built-in shortcuts, the key block.

5. Settings architecture: the master block (`pb_settings/master.ts`), the launch block (environment
   and Workbench layers), "bring my settings" and "as if nested" on flow runs.

## Judgment calls

- **Op groups.** Eleven groups (page, sessions, sentences, running, records, dashboard, data,
  calls, audit, trials, tools), assigned by the first word of an operation's name; a test fails
  when an operation has no group. `ops page` now lists the page group (which includes the two
  `page.*` operations) rather than the `page.` prefix.
- **`ops <op>`** shows that operation's parameters only when the word is an operation's full
  name; any other word is still a prefix.
- **parse's value.** `compare` says whole text, contains, starts with, ends with or matches the
  pattern; `role` is "element text" for element descriptions. Values of actions (`enter "Ava"`)
  stay plain strings in the reply. `--raw` (the blocks' shape) is unchanged.
- **records open** reads the diagnosis only when a record has `diagnosis.md` or a `diagnosis/`
  folder, so a passed run's reply is as before.
- **The SQLite notice** that Node prints on every dashboard call is left out by the CLI (a
  field-trial complaint, not in the locked list; a one-line filter).
- **Strict coverage for operations** asks for a Workbench (or agent or MCP) test only: demo tests
  do not call operations. Phrase forms and settings need both.
- **Dialog wait** no longer shrinks with a shorter step timeout (it was `min(timeout, 3 s)`); it
  is the setting alone.
- **The key block's sentence**: `press "Meta+A" for Mac, "Control+A" for Windows and Linux`, and
  `for others` for the systems not named ("otherwise" already starts a phrase). A system with no
  slot presses nothing. A shortcut name is the whole key expression (`press "Select all"`), not
  one part of a sequence. The system is the machine the step runs on (`process.platform`), which
  for a browser is where Playwright's browser runs.
- **Built-in shortcuts**: Select all, Copy, Cut, Paste, Undo, Redo, Save, Find, Reload, New tab,
  Close tab, Next tab, Previous tab. `defineShortcut` (public API) adds a project's own; in the
  next steps of this build shortcuts become data in the master block.
- **Node's compile cache removed again.** Two Windows CI runs with it: the whole demo took 127 s and
  130 s (90 to 96 s before) and a nested run's end grew from 2 s to 6 to 11 s, while its start
  shrank. Saving the cache at exit costs Windows more than it saves; the lighter import stays.
- **The Workbench's picker** asks `parse` for the raw shape (`raw: true`), since the default reply
  is now the readable one; CI caught it (`builder.e2e.ts`).
- **The master block's file** is `pb_settings/master.ts`: `export default master(header, body?)`.
  The header must be plain values (literals, lists and maps), so the Workbench and the settings op
  read and write it without running it; a worked-out value belongs in the body. Writing the header
  replaces the first argument's text and keeps everything else (the body, comments around it);
  comments inside the header itself are not kept.
- **The body** runs once per test, before the test's steps, inside a "master block" scope that is
  the test scope's parent. It is given `{ system: { os } }`. Values it saves are read in the test like
  values from a parent block. It runs in plain Playwright runs, sandboxes and Workbench runs alike;
  it does not run for the Workbench's live steps on a session (they read the header only).
- **Flows** hang from the test's master block scope (they used to hang from the worker), so the
  master block's body values reach them; `bringSettings` makes the caller's scope chain the flow's
  settings chain (`Scope.settingsParent`) without letting values through.
- **Environment variables** are one per setting, `PLAYBLOCKS_` plus the name in upper snake case
  (`dialogWait` → `PLAYBLOCKS_DIALOG_WAIT`, `focus.normal` → `PLAYBLOCKS_FOCUS_NORMAL`); numbers,
  true/false and JSON maps are read as such. A bad value is `E_CONFIG` naming the variable.
  `PLAYBLOCKS_DIAGNOSIS` keeps its name. `PLAYBLOCKS_PACE` is gone: the pace is `stepPause`
  (`PLAYBLOCKS_STEP_PAUSE`, or the Workbench's own choice).
- **The Workbench's layer** lives in the hub while the Workbench runs (no file), and the `test` op
  adds it to every Workbench run: settings through `PLAYBLOCKS_LAUNCH`, and projects, headed, base
  URL and workers as the run's options unless the call gives its own. It is lost when the
  Workbench stops.
- **Order of layers**: defaults, the master block's header, the master block's body, the
  environment, the Workbench, then the test, flows, blocks and steps. A value set on a test or step
  beats the launch block, as a pin would; there is no second kind of pin.
- **Sources** read `master`, `environment (PLAYBLOCKS_X)`, `Workbench`, or the scope as before.
- **`settingsWithSources`** is now public: tests use it to check where a value came from.
- **The sentence forms** for the run block's toggles: `run "X" without my settings` and
  `run "X" as if nested`, after the other options.
- **"Pin here"** is a button on every inherited row and inherited hook in a block's settings
  dialog: it copies the inherited value (or hook item) onto the block, which then shows it as set
  here. It is not shown in the master block's own dialog (nothing is above it).
- **Remember** is a step option, `pb(sentence, { remember: { within: 'loop' | 'parent' | 'test',
  maxAge } })`. A remembered step does not run again inside its block: its saves are made again
  (into the same kind of scope) and its result is returned. Its key is the step's id, else its name,
  else its sentence. "The loop" is the nearest repeat block; a step in no loop with `within: 'loop'`
  is an error. `$uuid()` is new, for the GUID case. The Workbench block toggle for it is still to
  come with the other block UI work.
- **The mask map** keeps each masked value under a fixed id (`m1`, `m2` …); its listing never shows
  values. Values saved under a secret key while a test runs belong to that test and leave the map
  when it ends; run and worker values stay for the run. Records (in the reporter's process) keep
  masking every value they were told about, so a record never shows one later.
- **Text masking stays always on** (logs, records, the dashboard); only the screenshot part is a
  setting (`maskScreenshots`). Switching text masking off was in the design ("either part can be
  switched off") but would need the setting in two processes at once; left out for now.
- **The screenshot part** covers the screenshots PlayBlocks takes (`attachScreenshot`: the
  default after-phrase hook, the screenshot step, a log step's screenshot). Values are replaced by
  `●●●●●●` in text nodes, input and text area values, open shadow roots and every frame.
- **`maskShortValues`** cascades like any setting; it is read where the masking happens.
- **The pill option** "Mask this value" wraps a pill in `{{$mask(...)}}` (the function existed) and
  unwraps it again.
- **The value map** is metadata beside the values that already exist: each scope keeps an entry per
  name (fixed id `v1`, `v2` …, kept when the name is saved again; when; from which step or flow;
  which test; attributes), and the run store keeps the same for the run map. `valueMap()` (public)
  gives the test's map (its master block's values and its own) and the run's, masked values
  masked. A secret key's values get "masked in logs" and "masked in screenshots"; a remembered
  step's saves get "remembered". "Masked in any case" is set with `addSecret(v, { anyCase: true })`
  only for now; no sentence form yet.
- **The tracked map** is a list in the run store (`$tracked`), shared by every test and worker, and
  each tracked value is also an entity event in the run's log, so the dashboard's entity pages and
  links already show it. `track "{{id}}" as an "order" [that was created|reused|modified|closed]`
  and `track(kind, value, role?)`; `trackedValues(kind?)` reads it. Without a role the event's use
  is "mention"; telling created from reused by first sighting across runs is left to the dashboard
  (not built yet).
- **Triggers** are a cascading setting, `triggers`, merged by name like hooks, with a hook item as
  their action (`step`, `run`, `do`). Conditions: each phrase, each step, url change, page load,
  page change (a cheap fingerprint: title, text length, element count), every N seconds. They fire
  only at safe points, after a phrase or a step, never mid-phrase; `every` fires at the first
  safe point after its time. A trigger's action never fires other triggers. In the record a
  firing is a step titled `trigger: <name>` plus a `trigger` event.
- **Watchdogs**: `step time` and `test time` (`over` ms, `onLimit: fail | end step`, `cleanup`).
  A stop happens at the next phrase or loop pass; the step that was stopped then fails with
  "took too long: the "<name>" trigger stopped it after N s", or ends and runs its cleanup.
  `onLimit` is not called `then`, since an object with `then` looks like a promise to JavaScript.
- **The loop limit** (`loop limit`: 1000 passes, 10 minutes) is a default trigger; a repeat's own
  `max` and `maxTime` still win; `'loop limit': 'off'` removes the limit.
- **Reach**: `this` applies only on the step that defines it, `nested` (default) on it and inside
  it. `after` is accepted but acts like `nested` for now (a step's settings ending with the step;
  carrying them to the following siblings needs the block UI's notion of siblings).
- **Replay of a log with triggers** (skipped and greyed old trigger blocks) belongs to the
  Workbench's log view and is in the UI batch.
- **Locks** are files: a pool is a folder named by a hash of the key, a holder a file with its
  weight, kept alive by a heartbeat every 5 s and dropped after 30 s without one; a short mutex
  (a folder) guards each check. Default folder: this machine's temp, shared by every worker and run
  on it; `PLAYBLOCKS_LOCK_DIR` points machines at a shared folder. No lock service.
- **The lock block** is `lock(options, fn)` in code for now; its Workbench block and a sentence
  form come with the block UI work. Waiting, holding and releasing are `lock` events in the record.
- **The shared desktop**: a test that gives desktop input holds `desktop:<machine>` until it ends;
  outside a test (Workbench sessions) one action holds it. The person-busy check stays per action.
- **`$MACHINE`** = `{ name, here }`: name is a remote browser's host (from `connectOptions`) or
  this machine's name; `here` is always this machine.
- **Human mode** is the `humanMode` setting (strict, fallback, full; strict by default). It is read
  per phrase, so a step's or block's own setting applies to its phrases. Fallback retries a phrase
  that failed with a "could not see or reach" error (not found, not visible, hidden, covered,
  intercepted) once in full mode, and logs a warning plus a `humanFallback` event; a wrong value
  still fails. Only element actions and checks are affected; navigation, data, calls and flows are
  not. A project's `playblocksMode: 'full'` or a step's own `mode` still wins.
- **The full-mode outline**: amber outline on every block whose own setting or an enclosing
  block's (else the master block's or the launch block's) is full; thicker on the block that sets
  it. The info icon of a phrase block lists the styles the block shows, from the dictionary.
- **The style dictionary** is `src/workbench/site/styles.js`, which the server runs in a sandbox, so
  the page and the server read the same file. It holds the value styles of pills (moved out of
  `pills.js`) and the block styles (full mode, full mode starts here, hooked, picked, inherited,
  switched off). `wb.styles` gives it to agents.
- **Picking several blocks** is shift-click (Blockly selects one block at a time); picked blocks
  get a dashed blue outline. `wb.state` now carries `selectedStyles` and `picked` (each block's text
  and styles).
- **Tense** reads `was`/`were` + a state, `had text|value`, `did not have …`, `contained`, `has
  appeared`, `has become "x"` and their negations, plus `in the last N seconds|minutes` as the
  window; it is written back the same way. A tensed check must name an element (the title, a value
  comparison and so on stay present only); a window without a tense is an error.
- **The change log** runs in every page PlayBlocks watches (an init script with a
  MutationObserver): it notes an element appearing, changing (text or value) and going away, with
  its text, accessible name and role, capped at 2000 entries and 200 elements per batch, reading
  textContent so it forces no layout. This always-on log is what lets a check in a new step look
  back; the look-ahead of the plan (watching a known target closely) is not needed separately.
- **"Since the last block"** begins when the step before the current one started (each pb step
  notes its start). A past check is true when the log has a matching entry in the window or the
  present check holds now; a new check needs an "appeared" entry (for visibility) or a change to the
  value in the window. Elements are matched on text or accessible name and the category's roles.
- **States in the past** (`was enabled` …) read the present only, since the log does not keep
  states yet; visibility, text, contains and value look back.
- **Blocks**: the check's dropdown gains was visible, was not visible, has appeared, has not
  appeared. The "since last block" label next to the tense is still to come with the block UI work.
- **Element types**: built-in duplicates became aliases (Text box, Number field, Radio button,
  Select, menuitem, Icon, Modal, iframe). `plural` is declared; for built-ins and aliases the
  suggestion (s, es, ies) is filled in when the type is defined; a typed word is matched only
  against those names (no more stripping a trailing s). `extends` with `also` (OR) and `only` (AND)
  folds the base type's query in at lookup, so a change to the base reaches its relatives. Toggle
  now extends Checkbox, also matching switches and pressed buttons (it used to match only those
  two). `categories.set` takes aliases, plural, extends, also and only; the selectors file reads
  them.
- **Quantities**: `every`/`all` (same), `any`, `no`, `exactly N` lead a description; a declared
  plural sets `plural`. Writing back follows the quantity's grammar (all Buttons, any Button …) and
  the verb agrees (are, have, do, contain, exist). Actions: every/all act on each (none at all is
  fine, as decided at 13:15), a plain plural needs two or more, any uses one if there is one and
  never fails on none, exactly N checks the count first, no is an error for an action. Checks: each
  element is checked on its own, then the quantity judges (every: all of them, vacuously true when
  there are none; plural: two or more, all; any; no; exactly N), looking again until the wait runs
  out. `none of (...)` is a new list for checks.
- **First match**: with no position, a single description takes the first match in reading
  (document) order, after areas and exclusions are applied; the old "N elements match" error for
  relation filters is gone too. "The data category takes the last" has nothing to apply to yet:
  there is no data element type until element types become flows.
- **Still to come with the block UI**: the quantifier dropdown at the front of the element pill and
  the plural shown with its s in another colour, and the "since last block" label on tensed checks.
- **Colons**: after a context phrase (in, inside, within, under, above, below, near, next to,
  after, before, left of, right of) the colon joins like the comma did, and is kept as typed; at
  the end of a sentence it hands the context to the steps nested under it
  (`pb('in the 2nd Row:', async () => { ... })`). A colon after a run step, or after a phrase
  that finds nothing to pass, is an error that says why. `writeSentence` from actions alone writes
  the context's joiner as a comma (same meaning); the blocks keep the colon through their raw text.
- **Periods**: one stray period at the end of a sentence is left out (two or more, an ellipsis,
  stay).
- **Named selectors as flows**: `selector(name, () => query)` registers a small function that
  returns the query and runs every time `@name` is used (never cached). Flow files that define
  them load when a sentence names an unknown `@name`. The `*.selectors.yaml` files still load: the
  project's element types (categories) live there, and removing the file type would leave them
  nowhere until element types become flows (still a draft).
- **Apps as folders**: `apps/<Name>/` at the project root (the suggested layout; a one-file app in
  `data/apps/` still works). Every `.yaml`/`.json` in it is merged into the app's values; a flow
  named `values` in it works values out once per test, before the first step that names the app;
  both are reached as `{{Name.…}}`. `log in to the "Name" App` runs the folder's `log in` flow
  (with the values) after going to `url`, when there is one; else the old `login.steps`. App
  flows are registered under their own names, so two apps with a `log in` flow share that name in
  the flows list; each app's own is still found through its folder.
- **The one run block** now also runs a call kept as data by its path (`run "data/calls/x.yaml"
  with …`), in the background too. `targets` lists calls, app folders with their flows and data,
  flows and tests, read from the files without running anything (names found by reading
  `flow('…')` and `test('…')` in the source). The kind folders (`data/calls/`) still work; the
  Workbench's run block list is to be wired to `targets` with the block UI work.
- **Memory while paused**: `paused.json` now carries the value maps (masked values masked, and
  marked `masked`). The Workbench pause bar has a "Values" table: the test's values are editable,
  the run's and masked ones are not; changed boxes go with Continue/Step/Stop as `edits` in
  `resume.json` and are saved into the current step before it goes on, each logged as a
  `personEdit` event. A box is read as JSON when it parses, else as text. For agents:
  `pause.values` gives names, ids and attributes only; with keys, just those values (masked
  stay masked); `pause.resume --edits` writes. Edits to the run map are not offered (the run
  store is shared across tests; a person changing it mid-test is out of scope for now).
- **Deltas on references**: written in data as `{ $delta: "<reference>", changes, use, base }`,
  worked out wherever data is resolved (`resolveDeep`), so a call body, a step value or a data
  file can hold one. Changes: `set`, `delete`, `blank`, `required` (checked after the rest; a
  missing or blank required field fails with its path), `link` (`to` a reference; it becomes a
  `{{ }}` that resolves when used). Named sets live in `data/deltas/<name>.yaml` (`changes:` or a
  bare list), laid on first. `base` holds the file, its last commit, `uncommitted` when it had
  changes, and its sha256. Stale changes (deleting or blanking what is gone) are skipped at run
  time and reported by `delta.status`; `delta.adapt` drops them and re-pins; `delta.original`
  reads the old text from Git. Ops: `delta.make/status/adapt/original`.
- **The payload editor's patch-back** (`payload.tree`, `payload.patch`): small readers that keep
  positions, for JSON (own reader) and XML (own reader: comments, CDATA, PIs, the declaration,
  the doctype, attribute value ranges); YAML uses the `yaml` package's node ranges. A scalar set
  on a scalar changes only its characters (quote style kept); in YAML anything bigger (adding or
  removing keys, objects) goes through the `yaml` document, which keeps comments but can reflow
  the touched part. JSON additions follow the surrounding style (inline or one per line); XML
  additions go after the last sibling element on its own line. XML paths use local names,
  `@attr`, `#text`, and `_comment`/`_cdata`/`_pi`/`_declaration`/`_doctype` (first one; an index
  after for others). Setting an element to an object rebuilds its content; attributes in that
  object are not touched (set them with `@name` paths). The Workbench side (the delta pill
  colour, the "just here / own copy / original" choice and the tree) is built with the UI items.
- **Dashboard versions**: the index (schema 4) keeps each launch's Node, Playwright and PlayBlocks
  versions and an `appversions` table. An app says where its version lives with `version:` in its
  definition (`"2.4.1"`, `{meta}`, `{text: <CSS selector>, pattern}`, `{url, path, pattern}`); it is
  read once per test after navigating to or logging into the app, never fails the step, and is
  recorded as an `appVersion` event. The run details show the versions as chips that search for
  runs with that version.
- **One search**: `src/dashboard/site/search.js` builds the SQL for the page (sql.js) and for
  `dashboard query` (node:sqlite, loaded with a side-effect import that sets `globalThis.PbSearch`).
  Keys: status, test/title/text, tag, entity, kind, steptag, error, scope, log, launch, commit,
  run, version, since, from, to. Where the two copies differed: `launch:` and `commit:` match a
  start (prefix), `status:failed` also takes timed out and interrupted, words search the title,
  file and title path, `-key:` is NOT of the same condition for every key. A test runs 23
  searches on both engines and compares.
- **Links and the timeline**: a run's parent, what it reruns and its reruns/branches are links
  when the index has them (a link outside the current search sets `run:`). Clicking a run on the
  timeline picks it: it opens into its steps (bars as wide as each step took), the runs it links
  to light up with why (parent, rerun, the shared entity), the rest dim; an entity chip on the
  timeline picks the runs that touched it; Escape clears. On the timeline the details open as a
  panel along the bottom. In the list a click only selects (picking is the timeline's).
- **Trace**: "Open the trace" posts to the hub (`/dashboard/open-trace`), which starts
  Playwright's trace viewer for a `.zip` inside the project; on GitHub Pages (no hub) the command
  is copied instead.
- **Look**: the dashboard takes the Workbench's graphite-and-amber palette (dark), links in teal.
- **Root `apps/` vs `data/apps`** (a CI failure after "apps as folders"): the project's `apps/`
  folder holds app folders and is no longer mounted into the data tree when `data/` has its own
  `apps`; before, the two clashed and every app step failed.
- **Obscured content, the snapshot through DevTools**: before each capture (Chromium), DevTools
  lists every closed shadow root (nested, declarative, in same-process frames; out-of-process
  frames through their own session) and hands each to the capture through a WeakMap on its window
  under `Symbol.for('playblocks.closed')`, keyed by host. The capture walks closed roots like open
  ones, marks what is inside `data-pb-closed="1"`, hit-tests through them, and now stitches frames
  that sit in closed roots. Judgment: the map lives in the page's own world, not an isolated world
  (a page could find it under the registered symbol); moving capture into an isolated world would
  mean moving the ref store and every handle lookup with it, which is the recorder/shield work
  still open below.
- **Human mode on top of it**: when a step's element is not found the ordinary way, the page is
  asked (cheaply, cached two seconds when there is nothing) whether it has closed roots or canvas
  notes; if so the description is looked up in the snapshot among only those elements, and the
  step gets a stand-in locator over element handles (real input, through Playwright's handle
  actions). Checks on a stand-in are polled (visible, hidden, exists, text, contains, value);
  anything else says it is not available there. `PLAYBLOCKS_OBSCURED=0` turns the fallback off.
  The demo took the same time with it on and off (89 s and 92 s locally).
- **Canvas text**: an init script (on the test page before its first load, and on every new
  browser context) notes `fillText`/`strokeText` per canvas with the transform in force, replaces
  a note drawn again at the same place, drops notes under `clearRect`, keeps 500 per canvas, and
  always calls the page's own drawing. The capture adds `pb-canvas-text` children with boxes; a
  step can find, read, check and click/double-click/hover the text where it is drawn. Text drawn
  before the script was on the page is not known.
- Not built in this pass: moving the recorder and the shield into an isolated world in every frame
  (the research's step 4). The fallback above covers acting; recording a person's clicks inside
  a no-script sandbox still misses them.
- **Hints**: one registry (`src/steps/hints.ts`, `defineHint`), two rules so far:
  `repeat-without-count` (a `repeat for every` with no count check just before it; the fix
  inserts `ensure the number of <plural> is at least 1`, the plural from the type's declared
  plural) and `plural-means-two` (a plain plural with no quantity; not on count checks, where the
  plural is how people say it). The `hints` op takes steps in order; `parse` includes the hints
  for its one sentence. In the Workbench hints show on the block's warning icon (their own id, so
  the log view's failure text and hints sit side by side) with a soft amber edge; the block's menu
  applies the fix, dismisses the hint there, or turns its kind off (kept in the browser).
- **The quantity on the element pill**: the dropdown at its front now has every, any, no, more
  than one (a plain plural) and exactly 1 to 3 beside the positions; with a plural the type
  dropdown shows the declared plural word (from `phrases.schema`'s new `plurals`) in its own
  colour (amber, italic). A type written in the plural loads as the singular type with "more
  than one".
- **Past and new checks** show "since the last block" (or "in the last N s") on the block.
- **The running block**: a marching amber border on the block running now (live) and on the
  replayed or rewound step; cleared when the run ends.
- **Triggers in the log**: `runs.log` returns each test's trigger firings; in the log view a step
  where one fired last time is greyed (dashed), its warning says "fired here last time; not
  replayed"; during a run, a trigger firing marks its step in teal.
- **The run block's list**: a picker next to the name lists calls, each app folder with its
  flows, flows and tests from `targets`; a project flow is written by its name, anything else by
  its path.
- **The master block**: a "Master block" toolbar button opens it in its own canvas: E-shaped,
  Playwright's config fixed in the top slot (its own colour, not movable or deletable), the
  master settings as fields in the header, the lower slot standing for every test and flow.
  Judgment: it is shown in a dialog rather than framing the main editor (the slim-frame look
  round the editor is left for the design pass); the main canvas is unchanged. Plain config
  values are fields that rewrite `playwright.config.ts` in place (`pwconfig.show` / `pwconfig.set`:
  top-level keys and `use.<name>`; only the value's characters change, quote style kept; a new key
  goes after the last one); code-worked values are shown as text with where to edit them.
- **The launch block** was already shown in the Profiles dialog (rows, source tags, overridden
  layers crossed out); unchanged.
- Not built in this pass: trigger, lock and remember blocks of their own (they are written as code
  and sentence options today, and show as code blocks), and the Workbench side of deltas (the
  delta pill colour, the "just here / own copy / original" choice and the tree). Both need the spec
  scanner to read them back as blocks; left for the next Workbench pass.
- **The locks demo on Windows**: the gap between entries read inside the guarded block came out
  at 88 ms and then 76 ms for a 100 ms gap (the lock measures at its own entry; the block starts
  a varying moment later). The test now asks for at least 50 ms each and 160 ms across two gaps.
