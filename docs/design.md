# PlayBlocks design decisions

Status: agreed direction, being implemented phase by phase (see `docs/plan.md`). `AGENTS.md` holds the guiding principles and wins where this file disagrees. `docs/plan.md` holds the build order.

Pickleball (`3.0.0` at `7f2abc0`) was used only as a concept reference. Each section notes what was kept and what was deliberately dropped.

## Naming, license, and dependencies

- The npm package is `playblocks` (plain name). Availability on npm and the overlap with Check Point's "Playblocks" product are still to be checked before any publish. Nothing is published without Dan's explicit approval.
- License: Apache 2.0.
- Dependencies must use permissive licenses only (MIT, Apache-2.0, BSD, ISC). Copyleft licenses (GPL, AGPL, LGPL) are not allowed. CI fails the build when a disallowed license appears.
- `@playwright/test` is a peer dependency with a supported version range. A project may bring its own version within that range. Otherwise npm installs the PlayBlocks default.
- Desktop drivers and other heavy parts are optional installs, so browser-only projects stay light.

## Package layout

- One published package, built from separate internal modules under `src/<module>/`.
- Each module has a small public interface (`index.ts`), its own CLI commands, its own tests, and a short README.
- An automated boundary check fails the build when a module imports another module's internals instead of its public interface.
- Dependencies point one way: Workbench → Library, never the reverse.
- TypeScript, ES modules, Node 22 or later.

## Operation registry and replies

- Every operation is defined once with its schema and its tags (input tier, view, availability, side effects; see `AGENTS.md`).
- The CLI, MCP, the Workbench GUI, and the Library are surfaces that filter the registry.
- One reply envelope for every operation: `ok`, `op`, `ms`, `items`, `next` (continuation cursor), `trunc` (whether output was cut, and where the full output is), `err` (`code`, `msg`, `fix`, `candidates`).
- Stable error codes, each marked retryable or not, for example `E_NOT_FOUND`, `E_AMBIGUOUS`, `E_STALE_REF`, `E_TIER`, `E_TIMEOUT`.
- Output is compact by default. `--verbose` opts in to more. Reads accept `--fields`, `--where`, `--limit`, and `--budget`.
- A command lists every operation with its tags.

Dropped from pickleball: roughly 330 separate verbs, verbose-by-default replies, and per-verb special cases.

## Zero-setup configuration

- Default configuration ships inside the Library. A project can install PlayBlocks, write a test, and run `playblocks test` with no configuration file.
- A project's `playwright.config.ts` can extend the defaults in one line. Anything the project sets wins.
- `playblocks config show` prints the merged configuration and where each value came from.
- Defaults prefer browsers already installed on the machine, such as Chrome or Edge, so nothing extra downloads.

## Data scoping

- Four scopes, looked up innermost first: step → test → worker → run.
- A child step sees its parent step's values. A parent does not see values a child set.
- Run-scope values are set during setup and are read-only afterwards, because Playwright runs tests in parallel worker processes.
- Tests import `test` and `expect` from `playblocks`. These extend Playwright's own and add the scoped data fixture. Plain `@playwright/test` code can still use the data module directly.

Dropped from pickleball: default, override, singleton, and root-scenario maps.

## Templating

- Syntax: `{{customer.name}}`. Valid JSON never contains `{{`, so JSON bodies do not need escaping. XML and HTML bodies do not clash either.
- Paths and indexes: `{{customer.address.city}}`, `{{orders[0].id}}`, `{{orders[-1].id}}`.
- Source prefixes: `config:`, `env:`, `file:`, `entity:`, `secret:`.
- Nested references: `{{orders[{{index}}].id}}`.
- A string that is exactly one reference keeps the value's type (object, number, list). A reference inside other text becomes text.
- A missing reference (Dan, 2026-12-05 02:03 to 02:08, locked; settles the clash with "Nothing found is `null`" below):
  - A reference that is the whole value (`{{user.email}}`) reads as `null`, so a step can check whether it exists, and a `null` field is left out of a payload.
  - A reference inside text stays as written (`Hi {{name}}`) instead of becoming blank, so text can be built and saved now and filled in later.
  - Nothing fails while text is built, saved or passed around. It fails where the value leaves PlayBlocks: typed or selected in the app, navigated to, or sent in a service call. The error names each template still unfilled. This check is on by default and can be switched off per block for the rare case that means to send the braces (the `unresolved` setting: `error`, the default, or `allow`).
  - Only real templates count (Dan, 02:09, locked, to investigate in depth before building): PlayBlocks remembers which templates it parsed from the step and failed to fill, and flags only those. Double braces that arrive in data, a payload or page text (JSON, Angular, Handlebars) are never taken for templates. See `docs/plan.md`, Tech debt.
  - A check phrase asks for it explicitly anywhere (`ensure "{{message}}" is fully resolved`), and a hint marks a step that reads a key that does not exist and never checks it (likely a typo).
  - `$default(...)` fills a value in; `$required(...)` fails at once.
- `\{{` writes literal braces.
- Secret and masked values show as `******` in logs, records, and dashboards, and are blanked on the page for the instant of each PlayBlocks screenshot (the `maskScreenshots` setting, on by default). Screencasts, Playwright's own screenshots and traces, and canvas text still show the page as it was, so a shared trace can show them.

Masking (Dan, voice, 2026-12-04 11:06 to 11:58; decided; built 2026-12-04: the mask map in `src/template/resolve.ts` (`addSecret`, `maskMap`, `dropMasks`), the screenshot part in `src/steps/maskshot.ts`, the settings `maskScreenshots` and `maskShortValues`, and the Workbench pill option "Mask this value" (`{{$mask(...)}}`)):

- Masking has two parts, both on by default: text (logs, records, frozen pages, the watch stream, the dashboard's index: what `secret` does today) and screenshots. Either part can be switched off.
- The mark goes on a key (the existing `secret`, which becomes masking) or on a value typed into a step, a literal or a reference (a pill option).
- One mechanism: every value that gets the mark is put in a mask map under its own fixed, generated id, and stays there. A masked key is live: each value saved under it later is added too, and its old values stay masked. A masked literal is locked to that one value.
- Lists, maps and nested values are walked down: each single value goes in on its own, so each is found wherever it shows alone or inside text. (Today `addSecret` takes only single text or numbers, so a list saved under a secret key is not masked at all; this closes that.)
- How long and how widely a masked value lives is not part of masking: it follows the key's own scope. A value saved for the test is masked in that test; one saved for the run is masked in every test of the run. The two attributes are independent and combine.
- Screenshots: just before each shot (the default `afterPhrase.screenshot` hook, the explicit screenshot step, a log step's screenshot), the page's text and field values are searched for the masked values, blanked for that instant, and restored after the shot. Masking works by value, not by where it was typed: a value submitted in one field and shown elsewhere later is blanked there too. No OCR; canvas is the one place text cannot be found.
- Values shorter than 3 characters stay out of free-text masking by default (masking every "4" would wreck the logs); a setting, off by default and cascading like the others, turns it on.
 the details and every judgment call are in `docs/review/overnight-2026-12-02.md`):

- Every reference inside `{{ }}` is a JSONata query (version 1.8.7, synchronous) over the data tree and the saved values; a plain path is a lookup, filters and `$` functions just work, and a name JSONata can't take bare is backticked. Prefixes are read first: `key:` (a key a file declares with `$key`), `file:` (a strict path from the data root, `#` to reach in), `step:` (run a sentence inline), `page:` (the page's snapshot as data), `env:`, `secret:`, `config:`, and layer pins (`{{run,test:x}}`).
- The data tree is `data/` (configurable): folder and file names make the path, kind folders are mounted wherever they live, names that differ only by case are an error, TypeScript data files are read, and references inside data resolve when used (loops are errors).
- Nothing found is `null`, not an error; `$required(x)` makes it fail, `$default(x, v)` fills a missing or null value and `$ifEmpty(x, v)` an empty one. Bad syntax is always an error.
- Saving: a name keeps its history (a plain read gives the latest; a saved list adds each item), `as one entry`, single values, constants, filter rules, `insert ... into`, `overwrite`, `set ... to` (into every match of a query, all or nothing), and a run store shared by every worker.
- In XML bodies every inserted value is escaped.

Updated by Phase 31 (locked 2026-12-02 night): pipes are gone. Inside `{{ }}` a literal is a value, text starting with `(` or `$` (or `[`, `{`, a quote) is raw JSONata, and anything else is a path whose bare names are backticked for you (`{{2fa.code}}`, `{{order-items.first}}`); `(a - b)` is subtraction, `a-b` is a name. Defaults, picks and required are `$` functions; a source prefix can take an expression (`{{key:$default(x, "Guest")}}`). The resolution trace lists the names each reference read.

Dropped from pickleball: about 20 `~DIRECTIVE;` conversions, merge and unresolved modes, special null and infinity markers, XML-safe bookends, and Java collection types. Pickleball-style query pipelines may come later as an optional module.

## Reusable steps

- A step is a sentence passed to `pb(...)`, for example `pb('click the 2nd "Save" Button')`.
- PlayBlocks parses the whole sentence with its own grammar into a structured plan, runs it, and wraps it in Playwright's `test.step` so reports show the sentence.
- Grammar kept from pickleball concepts:
  - elements described as a person sees them: category, quoted text, ordinal, and state (`the last "View" Link`, `the checked "Remember me" Checkbox`)
  - context phrases (`in the "Orders" Table`, `near "Total"`, `after "Billing"`)
  - core actions (navigate, click, double click, right click, hover, enter, overwrite, clear, select, press, scroll, attach, wait)
  - checks (`ensure`, `verify`)
  - `save "x" as "name"`
  - chained phrases and `it`
- The spec stores each reusable step as its plain sentence (Dan, 2026-12-02); the Workbench blocks are a view of it and write unchanged phrases back exactly as typed.
- ` _ ` (an underscore with spaces around it) is an optional separator that always ends a phrase, for where two phrases could run together. Inside quotes or `{{ }}` it is text. A sentence is split before its templates resolve, so a resolved value (even an empty one) never becomes syntax.
- The grammar's symbols live in one place in code (`SYMBOLS` in `src/steps/grammar.ts`, served by `phrases.schema`), not per project, so a spec means the same thing in every project.
- Element categories map onto Playwright role locators. Projects can register their own categories.
- Conditions and loops are ordinary TypeScript, which is also what the visual editor generates. Pickleball's in-sentence conditions and block conditionals are dropped.
- `playblocks parse "<sentence>"` prints the structured plan. The visual editor shows the same plan when a step block is expanded.
- Added by the 2026-12-02 review (Phase 28): the quote style sets how text compares (`"` normal, `'` ignore case, `` ` `` exact, `~` letters only) with numbers and dates compared as values first and margins (`within 0.01`); explicit lists (`all of (...)`, `any of (...)`); `log` steps with levels (error fails); `return` and every step's record (`$RETURN`, `$status`, `$error`, `$parent`, `$children`); `key:` running a named step, flow or call; soft checks, `softly`, `walk` with run-condition groups (`always`, `onFailure`, `onSoftFailure`, `onHardFailure`, `onPass`) and `attempt` (try); dynamic steps (`{ dynamic: true }`); users as data and browsers as entities; `defineStep` with typed slots and `defineFunction`, loaded from `blocks/`.


Updated by Phase 32 (locked 2026-12-02 night):

- Every phrase gives back a value that fits it (a check true or false, a save what it saved, an element action a short reference to the element, a get what it collected) and keeps a light record in the run log (status, time, a value only when small). The full value lasts until the next phrase: `{{it}}` reads it and a bare `save as "x"` saves it.
- `get` collects matches (typed or from the pattern library), properties wherever they are nested, JSONata query results, or frozen copies of elements; each list is saved under its own name by the normal save rules unless a key is given.
- "If it fails" on every step: stop (default), soft (`softly ...`), ignore (`try to ...`, true or false, the error on the record). The C-shaped log container `log(message, fn, opts)` replaces the try block; "true when" is `isTrue`, `hasValue`, `hasNoValue` or `works`.
- True and false (Dan, 2026-12-03, locked): every place that reads a value as true or false uses the false-values rule by default (`false`, 0, text that reads as 0, null, empty lists and objects, blank text, and no/false/null/nil are false); new if blocks start on "is true", and "as written" (plain JavaScript) stays a choice. A value can carry its own rule wherever it goes: `$truthy(x)`, `$hasValue(x)`, `$hasNoValue(x)`, `$asWritten(x)` (the pill editor's "True or false" choice).
- Inline ifs: `if <check or value>, <phrases>[, else if <check or value>, <phrases>][, else <phrases>]` (`otherwise` = `else`). Phrases before the `if` always run; the if covers the rest of the sentence; one `if` per sentence (ifs inside ifs use the if block). A check is read like `ensure ...` and looks once (about a quarter second), so a false condition costs no wait; a value is read by the false-values rule, or by `is false`, `has a value`, `has no value` after it. Branches not taken are never resolved, so a missing reference in them is not an error; a condition that can't be read (an unknown category) is an error, not false.
- One condition block (Dan, 2026-12-05, agreed; built the same day): if, try and verify are one chainable block, a yes-or-no question with the steps nested under it running on yes. If asks a condition; try and verify ask whether the steps in their "when these work" slot work, and differ only on a no: try goes on quietly with the failure on the record (`attempt(title, fn)`), verify records a soft failure (`verify(title, fn)`). Each link can take an else, and an else can hold another link of any form. Ensure stays its own block with no else. In the Workbench it is one C-shaped block with a dropdown; sentences and code are unchanged.
- `repeat(slot, fn)` (Dan, 2026-12-03, locked): a number of times (`repeat(3, fn)`, or a reference `repeat('{{rounds}}', fn)`), or `{ while }` / `{ until }` with a function, a value (`'{{done}}'`) or a check phrase (`'the "Next" Button is enabled'`, which looks once). `check: 'bottom'` checks after each pass, so the steps run once first; a number counts down (2 runs twice either way; 0 runs nothing at the top, once at the bottom). Each pass saves its number as `{{pass}}` (or `counter: 'row'`); passes share the repeat's own scope. A safety limit (`max`, default 1000 passes; `maxTime`, default 10 minutes) turns a loop that never ends into an error: running out always throws. Gives back how many passes ran.
- Waits: running out of time is an error, unless the wait says what time ends it: `wait for the "Done" Text or 20 seconds` ends on either and gives back true (it appeared) or false (time ran out), never failing; also `wait for loading to finish or 30 seconds`.
- Combined element pills: `the "Accept" Button or the "OK" Button` watches every item at once and uses the first one ready (a wait ends when the first appears; a check passes when one does); `the "A" Checkbox and the "B" Checkbox` acts on each in order. One joiner per pill (`all of (...)` / `any of (...)` remain for mixed lists).
- The chained joiner `;`: `hover over the "File" Menuitem; hover over the "Export" Menuitem; click the "PDF" Menuitem` runs each next phrase at once, with no pause between phrases and focus kept where it is (the pause and the focus rule of the normal joiner are settings, Phase 44).
- Settings that cascade (Dan, 2026-12-03, locked): PlayBlocks' defaults, the master block (`pb_settings/master.ts`, 2026-12-04: `export default master({ ...settings }, async ({ system }) => { ... })`; its header holds plain values and is written by the Workbench's settings panel or `settings.set`, its body runs at the start of every test inside the master block, for conditions such as `if (system.os === 'windows') settings({ ... })`, and values it saves are read in every test), the launch block (never in a file: `PLAYBLOCKS_` variables, one per setting, `PLAYBLOCKS_DIALOG_WAIT=5000`, maps as JSON, then a Workbench run's own choices), a test (`settings({ ... })`), a flow (`flow(name, fn, { settings })`), any block with steps inside (`log(msg, fn, { type: 'container', settings })`, `repeat({ ..., settings }, fn)`), and a single step (`pb(sentence, { settings })`, for its own phrases and anything nested under it). The nearest wins. Settings: `phrasePause` (50 ms after a page interaction, normal joiner), `chainedPause` (0), `stepPause` (0), `waitTime` (unset: Playwright's), `conditionLook` (250 ms), `focus.normal` (`text`: drop focus after text fields) and `focus.chained` (`never`), `hooks` (Phase 56, below) `dialogWait` (3000 ms). `settings.show` gives the defaults, the master block's settings, the launch block's rows and help. A flow run brings its caller's settings, hooks and triggers (on by default; `fn(input, set, { bringSettings: false })` or `run "X" without my settings` turns it off); `{ asIfNested: true }` (`run "X" as if nested`) also passes saved values, as if the flow were a nested block.
- Match modes (Dan, 2026-12-03, locked at 18:31): `src/describe/match.ts` is the one place text is matched: value checks (`compareText`), element names (`namePattern` for Playwright locators, `textMatches` for snapshots and desktop drivers). A description keeps the mode of its text's quotes (`mode`) and is written back with the same quotes. Normalized modes turn every run of whitespace, unusual spaces included, into one space and trim; when the expected text has a line break, each line is tidied and runs of line breaks count as one. Raw selector syntaxes (`role=`, `text=`) keep their own rules.
- The end step (Dan, 2026-12-03, locked at 15:00): ending a flow or a named block throws `EndSignal` (data module); `step()` keeps the chain of block names around it (pb's `name`, log containers by name or title, flows) and catches a signal aimed at itself: pass returns the value, soft adds a soft failure first, fail turns into an assertion error. Guards (`guarded`, softly, try) let the signal through, and the step that ended is recorded as passed. Ending the test uses the existing skip-the-rest mechanism; "without cleanup" marks the test's cleanups skipped. An unknown block name is an error listing the blocks around. Error kinds come from the error's message (Playwright's call log included): covered, not-enabled, not-visible, not-found (also a wait that never resolved its locator), timed-out, check-failed, error.
- Lists, conditions and context (Dan, 2026-12-03, locked at 15:00): `parenList` reads `(A, B, or C)` (two items may skip the comma); a target list keeps `paren` to be written back the same way. A compare with a list keeps `valueList` and joins the per-item results. A condition is a value with a rule, a check, a chain (`chain`), a phrase (`works`: run with the condition look, failure recorded, never thrown) or any of those with `negate`. ensure/verify with a chain polls the items every 100 ms until the wait time. Context: `in` lists combine areas with `or()` (and) or take the first that exists (or); `not in` marks the left-out areas with a token (`data-pb-not`) and every search of the step is `and`-ed with a `:not(...)` selector (an ordinal is counted before that filter).
- Commas (Dan, 2026-12-03, locked at 14:59): the splitter also cuts at a comma followed by an element ("the", "a", "an", "all of", "any of", "every", "no"), outside parentheses and quotes and not inside a get; such a phrase takes the shortest leading words of the phrase before it (its verb, with an actor) that make it parse. A phrase that fails to parse but would as two phrases split at "and the ..." is reported as a missing comma, with the fixed sentence as the fix.
- Saving rules (Dan, 2026-12-03, locked at 13:29, secret at 15:58): a key's marks are single (keep 1, roll), constant (keep 1, error, frozen), keep N with whenFull roll/ignore/error, rules that throw (`rules`) or skip quietly (`ignore`, "keeping X only"), and secret (each saved value goes to `addSecret`, so `maskText` hides it in records, frozen pages and the watcher; it works as usual in steps). "if" on an action is parsed off the end of a phrase before the browser tail: a state of its element is checked with the condition look (no wait); a rule is checked on the value (for a save, the value about to be saved).
- Reserved objects (Dan, 2026-12-03, locked): JSONata variables in capitals, so they never clash with data. `$SYSTEM` (os, user, host, ip, ci, vars with secret-looking names masked, run.tags/project/startedAt/trigger) is worked out once in the main process and passed to workers; `$BROWSERS` (every open browser: name, owner, type, version, session, current, tab, tabs) and `$BROWSER` (the one in focus) are live, read afresh after each phrase, kept `liveCache` ms (250) otherwise. Projects add `defineConstant(NAME, fn)` and `defineLive(NAME, fn, { cache })`; a name is in capitals and defined once, and PlayBlocks' own can't be redefined. Expressions are synchronous, so a step works out what it reads before it runs (`refreshReserved`). The Workbench shows them as reserved pills (teal) and finds a project's own by reading its code (`reserved.list`).
- Picture mode and the Run view (Dan, 2026-12-03, mockups approved): picture mode shows each page step's saved page (`frozen/<spec>/<test>/`, read with `frozen.steps` and `frozen.page`, assets inlined) in a sandboxed frame without scripts; markers find a step's target by its quoted name (label, aria-label, placeholder, text). The Run view reads a run's own copies (attachments `frozen: <phrase>` and `frozen check: <name>`) beside the saved pages; `frozen.accept` makes a run's page a check's new saved page.
- Hooks (Dan, 2026-12-03, locked at 21:24; Phase 56; `docs/proposals/diagnosis-hooks-audit.md`): a cascading setting with four moments (before and after each phrase and each step), each a map of named items that a nested level adds to, merges into, switches off (`off`) or empties (`inherit: false`). Every item carries two flags (principle 17): where it can run (everywhere or Workbench only) and whether it affects the test (passive or active); every Workbench-only item is passive and is skipped quietly on plain runs. Passive hook items never fail a test; active ones (a sentence, a wait) fail like any step. The screenshot after each page interaction and the frozen page before each element action are the two default hooks (the `screenshots` and `frozenPages` settings are gone). `{{$HOOK}}` tells a hook where it is (first, last, only, the verb, the status after). A run is a Workbench run when the Workbench starts it (`PLAYBLOCKS_RUN_KIND=workbench`, sandbox runs too).
- The failure recording (Dan, 2026-12-03, locked at 21:24; Phase 57): setting `diagnosis`, off everywhere by default (it records the whole test just in case, which parallel runs and remote browsers pay for; screenshots usually say enough). `light` keeps slow frames, layout shifts, slow interactions and the accessibility view at failure; `full` adds the screen's last seconds and Chrome's performance trace in Chrome's own ring buffer. Saved only when a test fails, into `diagnosis/` in its run record; `records diagnosis <id> --perf` reads the trace with the DevTools trace engine (`@paulirish/trace_engine`, BSD-3, already installed with Lighthouse); the Workbench's Run view has a Diagnosis button. Every part is passive and switches itself off quietly when it can't run (another browser, an older Playwright, no CDP).
- The audit toggle (Dan, 2026-12-03, locked at 21:24; Phase 58): the cascading setting `audit` replaces the `audit the page` step. A block that switches it on is audited by Lighthouse from its own start to its own end, nested blocks included; every moment belongs to the innermost block that set it (a nested `off` or `on` pauses the outer audit, which goes on as a new part); a snapshot at the block's end audits the page as it stands (all on by default, untickable in the submenu: performance, accessibility, best practices, SEO, the end snapshot). Workbench runs only, so it is safe to save; scores go to the run record, the report and agents, never to steps. Lighthouse attaches to the test's own browser through a debugging port that only Workbench runs give each worker.
- Agents in consumer projects (Dan, 2026-12-03, locked at 21:58 to 22:14; Phase 59): the guide ships inside the package (`guide/`), so it always matches the installed version; a consumer's AGENTS.md and CLAUDE.md hold only a pointer to it (`playblocks init`, which also adds the MCP server to `.mcp.json`). It is layered: a first page read every time (what PlayBlocks is, the Workbench boundary, a task-to-first-tool table) and chapters read only when needed (running, writing, design, blocks, workbench, debugging, triage, strategies, and operations, generated from the registry). A unit test fails when a family of operations is missing from the chapters or the guide names a tool that doesn't exist. Strategies are chosen by goal, never automatic: wide runs and the dashboard for patterns, one test for one failure; `machine` suggests a worker count. `triage` does the plumbing routine in one call (history; the same test or not, by its code as it ran; the commits; what else failed with it, the error's scope, services down). Services are a plain data file, `data/services.yaml`, edited by people and filled by agents (`services.harvest`); `checkServices()` is the standard health test's body (one step and one `service` entity per service, read-only calls, one failure naming every service down); the dashboard's Services page shows them with their history, the tests that use them and servers seen but not listed, with Rerun (`services.check`) where the dashboard is live.
- Screenshots: by default one after each page interaction, attached to the test as `after: <phrase>` (PNG since 2026-12-06, the visible page; exact repeats stored and attached once). `take a screenshot as "Cart before checkout"` (always taken) and `log('Cart', { screenshot: true })` attach `screenshot: <caption>`; a test with captioned screenshots gets `illustrated.html` in its run record (the illustrated report).
- The log block's type: `log(message, fn, { type })` is a log at a level (trace, debug, info, warn, error; plain log is info) or a `container`, which logs nothing itself (unless done or failed are set) and only holds steps and passes its settings on.
- Tables on blocks (Dan, 2026-12-03, locked): a step (`pb(sentence, { table: table([...]) })`), a log or container block (`log(..., { table })`) carries its own table; its values go into the block's map: each column reads the first row (`{{name}}`), `{{row}}` is that row and `{{rows}}` the whole table. `repeat({ forEveryRow: table([...]) | 'key' }, fn)` runs once per row, each pass reading that row's columns. A standalone table with a key (`table([...], { key: 'shoppers' })`) is read by key or path from any step: at the top of a spec file it belongs to every test in the file, inside a test to that test. A key used twice, or one a data file already has, is a hard error.
- `$jsonText(x)` ("as JSON text"): data sent as one string of JSON text, for a field that needs an object as text.
- Long text in code pages: `longText(text, { encoding })` takes any iconv-lite encoding (windows-1252, shift_jis, euc-kr, gb18030, ...); a character the code page can't hold is an error, never a silent "?".
- Categories (Dan, 2026-12-03, locked): built-in categories are editable in the project. `categories.list` shows every category with its query, where it looks and where it comes from; `categories.set <name> <query> [--where anywhere]` writes the project's own copy into `categories.selectors.yaml` (a selectors file's `categories:` map takes a query or `{ query, where }`); `categories.reset <name>` removes it, so a built-in one is back to PlayBlocks' defaults. Loading's defaults: `aria-busy`, progress bars, `data-loading`, and the `spinner` and `loading` classes (`wait for loading to finish` uses the Loading category).
- Where a category looks: here only (the current frame or context, the default) or anywhere on the page (here first, then outwards to the top document, then every other frame; open shadow roots are searched everywhere), and the step stays in its own context. Loading, Dialog, Modal, Alert and the new Popup category look anywhere.
- Running in the background (Dan, 2026-12-03, locked): `run "Upload" in the background` (a flow or a named step), or `inBackground('Upload', () => upload({ file }), { ifItFails })` in code, starts it and moves straight on. Every named step's record is live: `$status` is running while it runs, then passed, failed or soft-failed, and `$runs` counts how many times it ran. `wait until the "Upload" step has finished` (or `is running`, `has passed`, `has failed`) and `waitFor('Upload')` wait on it. A background failure follows its own "if it fails": with the default it is thrown when something waits on it, and at the latest when the test ends.
- Ordered suites: a suite file's `run:` lists run steps in order (`test:` a title, `ifItFails`, `if:` read against the suite map, `with:` starting values), with `stopAfter` (failures) and `acceptableFailures` (default 0). Each runs as its own Playwright run, in order; the suite is never a test result itself. Later tests read the suite map: `{{suite: tests.<step>.status}}`, `{{suite: tests.<step>.saved.token}}` (what a test saved), and the tallies `{{suite: ran}}`, `passed`, `failed`, `skipped`; `{{suite: (failed > 2)}}` takes an expression.
- Keys (Phase 52): `press "..."` takes a key expression: a space is one key after another, `+` is together, and `KEY[ ... ]` holds a key or a chord down while the keys inside run; holds nest (`press "Control+Shift[A Alt[B]]"`). A single character is that key; a longer word is a key name in any case (Enter, Tab, Escape, Backspace, Delete, Space, ArrowDown or arrow_down, Home, End, PageUp, F1 to F24, Control, Shift, Alt, Meta). An unknown name is an error listing the names. Keys held when something fails are released. On an element, the element is focused first.
- The mouse (Phase 52): `click the "Row 3" Cell holding "Shift"` or `shift-click ...` / `control-click ...` (any of Shift, Control, Alt, Meta joined by + or -), `middle-click ...`, `press the mouse on ...`, `move the mouse to ...` / `by 40, 0`, `release the mouse [on ...]`, and `drag ... by 40, 0` (pressed at the centre, moved in steps, released).
- The network in steps (Phase 52): `when the page calls "/api/orders", answer with "{{orders}}"` (data goes as JSON, text as text; `answer with status 503`; readable from any origin), `block requests to "analytics"`, `stop answering "/api/orders"`, `go offline` / `go online`, and `wait for the request to "/api/save"` (started before the phrase in front of it, so `click the "Save" Button, then wait for the request to "/api/save", then save it as "resp"` catches it; gives `{ url, status, body }`). A pattern is a part of the URL, a glob with `*`/`**`, or `re:` a regular expression.
- The page's clock (Phase 52, Playwright's clock): `set the clock to "2026-01-01T09:00:00Z"` (stops it there), `pause the clock at ...`, `move the clock forward 2 hours`, `let the clock run`. Durations take ms, seconds, minutes and hours.
- Downloads (Phase 52): `click the "Export" Link, then wait for the download` keeps the file in the test's output folder and gives `{ name, file, url }`.
- Dates and times (Phase 52): `$time(x)` (ISO text, epoch ms, now, today, tomorrow, yesterday), `$addTime(t, "2 days 3 hours")` (months and years move the calendar, so a month after 31 January is the end of February; negative goes back), `$formatTime(t, "EEE d MMM, h:mm a", "America/Phoenix")` (tokens yyyy yy MMM MM M dd d EEE HH H hh h a mm ss SSS XXX, 'quoted text'; "iso" with the zone's offset; "epoch"), `$duration("1.5 hours")`, `$humanDuration(ms)`, `$timeBetween(a, b)`, `$withinTime(a, b, "5 minutes")`, `$isBusinessDay(t, holidays)`, `$addBusinessDays(t, n, holidays)`, `$businessDayOnOrAfter(t, holidays)`.
- Ending a test on purpose (Phase 52): `end the test here [because "..."]` skips every later PlayBlocks step and the test passes; `fail the test with "..."` fails it with that message (`softly fail the test ...` keeps going). `forget "token", "orderId"` removes saved names (and their history) from the step and test levels. `attach a new file "notes.txt" with "{{notes}}" to the "Upload" Input` makes the file in the test's output folder first (data is written as JSON) and gives `{ name, file }`.
- Tabs (Phase 52): `switch to the 2nd Tab` (in the order they opened), and `switch to the "checkout" Tab` matches a tab's title or its address.
- Cleanup from inside a step (Phase 52): `when the test ends, run "Delete the order" with "{{ {"id": order} }}"` (the values as they are now) or `afterTest('title', fn)` in code; cleanups run when the test ends, whatever happened, last registered first, each on its own (a failing one is reported and the rest still run).
- `throttle(key, '2 seconds')` (Phase 52): calls with one key at least that far apart, across every worker of the run (for rate-limited services).
- Screen blocks (Phase 53; `docs/research/screen-blocks.md`): `screen('Open account', async () => { ...steps... }, { look })` holds ordinary steps written against a picture of the page, kept in `screens/<name>/` (`screen.png` and `elements.json`). The steps stay the truth and run as always; the picture adds checks: `elements` (default) each step must still act on the element it was written against (same tag, and the same id or text), `layout` also within 48 px of where it was (`tolerance`), `looks` also the whole page alike (structural similarity at least `likeness`, 0.9), `none` nothing. The first run records; `PLAYBLOCKS_SCREENS=update` records again. `capture.screen <name>` saves a session's page as a screen's picture; `screen.picture <name>` gives it (and the elements) to the Workbench, whose screen block shows the picture above its steps.
- Data files as blocks (Dan, 2026-12-03, locked): the files stay YAML or JSON; the Workbench shows them as blocks (tables as tables, simple nested data as folding blocks with key and type labels, irregular data as JSON in a small editor) and saves only what changed (`keys.write` patches changed values in place).

Updated by Phase 33 (locked 2026-12-02 night):

- Tables: `table(rows, { header: 'top' | 'side' })` gives records; a blank cell means nothing at all (no key), `null` and empty text are values. A table or long text goes to one step with `pb(sentence, { with: { ... } })` and is saved by the normal rules (`save "{{users}}" as "users"`).
- Long text is literal by default; references, escapes, line endings (LF or CRLF), Unicode normalization and an encoding (UTF-8, UTF-16 LE or BE, Latin-1 built in) are settings. The normal compare mode treats the two Unicode forms of a letter as one.
- `eachRow(rows, title, fn)`: a test per row of a list, a table or a data key, each its own Playwright test at the line that made it, `{{row.x}}` inside.
- Suites: `data/suites/<name>.yaml` (tests, tags, folders); `suite.run` runs each picked test on its own under one launch named for the suite.
## Flows

- Playwright tests are independent and cannot call each other. A reusable piece is a flow instead (called "component" until 2026-12-03; renamed because the word clashes with Playwright's component testing and UI components): a named function whose body is a mix of steps, other flows, and custom code.
- A flow runs as one Playwright step (`test.step`) with its sub-steps nested inside it, at any depth. Reports show it as one named step that folds open.
- Optionally, a flow can be boxed, using Playwright's step `box` option, so a failure points at the flow call instead of inside it.
- A flow is sealed (Dan, 2026-12-03, locked): it declares its own defaults; the caller passes one explicit map of named values that overrides or adds to them, and every step inside sees them. Nothing else from the caller leaks in: the flow's scope hangs from the worker and run scopes, not the caller's test or steps. The caller is reachable only on purpose, through `parent` (`parent.get(key)`, `{{parent: key}}`). A browser (a `page`) or a user set in the caller's own context is passed in the map when the flow should use it; what is global (the test's browser in focus, the test's user, run and project settings) applies as usual. The page is never a positional argument. Its own values stay inside unless it returns them or saves them on purpose; once it finishes they are reachable by its name.
- Finding and calling flows (Dan, 2026-12-03, locked): a plain name (`run "Checkout"`) looks in the flows folder (`flows/`, `PLAYBLOCKS_FLOWS_DIR`), with no import needed; a path reaches any flow or test (`run "flows/x.ts > Name"`, `run "tests/a.spec.ts > Title"`). A test called by path runs as its own run (Playwright cannot start a test inside another): its own summary, wrapper config and output folder under `.playblocks/nested/`, the outer web servers reused; the call waits and gives back what the test saved. A flow can have named sets of defaults (`sets: { admin: {...} }`; `run "Checkout" with "admin" [and {{map}}]`; the first set when none is named; the call's map goes over the set, the set over `defaults`). `passing the parent's map` (run and call) passes the values of the step the call is nested in (a repeat's row), under the call's own map. A run step never loops: a call per row is a run nested in a "repeat for every row". `test: true` makes a flow also a top-level test, once per set, registered by `flowTests()` in `tests/flows.spec.ts` (which imports every flows file; written by `flows.tests`).
- The run block (Dan, 2026-12-03, locked): one Workbench block runs a flow, a test or a service call that lives elsewhere; it starts it and waits, or runs it in the background. Nothing of the called thing is nested in it; steps nested under it are ordinary nesting.
- Nesting under any step (Dan, 2026-12-03, locked): `pb(sentence, opts, async (result) => {...})`; the nested steps run after the sentence inside its step and scope, with its result as "it" and `{{$RETURN}}`. In the Workbench every step is a plain line that opens a slot under it (an upside-down L) while a block is dragged; an empty slot closes again.
- Repeat over any list (Dan, 2026-12-03, locked): `repeat({ forEvery | forAny: what, context })` and `repeat for every|any <what>[:] ...` in a sentence (the rest of the sentence runs per item; one repeat per sentence). What: a list, a `{{reference}}`, a saved key or path, elements (`Row in the "Orders" Table`), or what a get reads. "every" needs at least one item; "any" allows none. Each pass saves `{{$current}}` and `{{$loop}}` (from 1); with context (the colon) a map's properties are saved by name and element queries search inside the current element (taken once at the start, marked so a changing page does not shift them). In blocks: "current item" and "loop count" pills, a "use as context" tick, a named table shown read-only.
- Disabled (Dan, 2026-12-03, locked): `skip: true` on a step, a group or a repeat keeps it in the code and skips it with everything inside; reports show it as skipped. A test uses Playwright's `test.skip`.
- The frozen page (Dan, 2026-12-03, locked): `freezePage(page)` copies the page without scripts, handlers or network, its styles inlined, typed values kept (passwords masked), hidden and focused saved as attributes (`data-pb-hidden`, `data-pb-focused`), canvas, video and frames as pictures. Images, fonts and styles go to `frozen/assets/` once each, by content (sha256); a page is gzipped JSON (`.page.gz`) with its HTML (`pb-asset:` references), title, URL, meaning items and a structure hash. Each element action freezes the page it acts on (setting `frozenPages`: `actions` or `never`) into `frozen/<spec>/<test>/NNN.page.gz` with `index.json` (updated only when the page changed) and attaches a copy to the run. `checkPage(name, { closeness }, fn?)` compares the page now with `frozen/checks/<name>.page.gz` by meaning (roles and names of controls and key text, in order: twice the longest common run over both lengths; ids, classes and attributes play no part), freezing it on the first run or with `PLAYBLOCKS_FROZEN=update`; never automatic.

- Flows are defined in ordinary TypeScript files and imported by tests. Shared setup, such as logging in once, uses Playwright fixtures or setup projects.

## Service calls

Service calls are steps of their own, alongside UI steps. They live in a separate module with no UI or driver dependency.

### One shape for every protocol

- Request: protocol, endpoint, method, headers, query parameters, cookies, body, timeout, and (for databases) SQL with parameters.
- Response: status, headers, body (parsed when JSON or XML), rows, row count, error, and time taken.
- Protocol adapters sit behind one interface, the same pattern as drivers:
  - **REST/HTTP** uses Playwright's built-in request client, so there is no extra dependency, and calls can share cookies and login state with the browser when wanted.
  - **SOAP** is HTTP with an XML envelope and SOAP action, using the same templating, with the response parsed into an object. WSDL-based generation can be an optional add-on later.
  - **Databases** use thin adapters over the standard Node driver for each database (for example PostgreSQL, SQL Server, Oracle, MySQL, SQLite). Each database driver is an optional install.
  - More protocols (for example GraphQL, gRPC, or message queues) can be added later as adapters without changing anything else.

### Reusable call definitions

- A named call is defined once in a small declarative file with `{{...}}` templates, so the Workbench, the visual editor, and agents can read and edit it. A TypeScript definition is also allowed when code is needed.
- Tests call it with parameters, for example `call('createCustomer', { name: 'Ava' })`, or as a reusable step sentence.
- The response is saved into the current data scope under the call's name, so later steps and templates can read it.
- HTTP 4xx and 5xx responses and database errors are results, not automatic failures. Tests check them explicitly, or a definition declares the expected status.

### Safety and records

- Templates in SQL always become bound parameters, never text pasted into the SQL, to prevent SQL injection.
- Every call is captured in the run record: request, response, and timing. Secrets are masked and large bodies are trimmed with the full body kept as an attachment.
- Service calls are control tier (they are not something a person does on screen). They are available to scripts, the CLI, MCP, and the Workbench. Read-only calls (such as GET or SELECT) are tagged `read`, and everything else `write`.

Kept from pickleball: reusable named calls, one request and response structure, a database endpoint using the same call pattern, and error responses treated as results. Dropped: Gherkin scenario tables as the call format, and run-type tables.

## Targeting language for agents

- Agents use the same element descriptions as steps (`find 'the "Save" Button'`), plus raw Playwright selectors, plus full-access options such as CDP.
- Anything an agent finds can be written as a step. Agents still have capabilities that scripts do not.

## Drivers

- One driver interface for every target: snapshot, find, act, wait, screenshot. A driver produces snapshot input for the snapshot engine and performs actions. Querying, human view, and identity live in the engine, not in drivers.
- The browser driver uses Playwright.
- One desktop driver (built as the Windows driver) over a backend per platform (Phase 64): Windows UI Automation (a PowerShell helper), macOS accessibility (a JavaScript for Automation helper through System Events) and Linux AT-SPI (a Python helper). Each backend dumps its platform's tree and maps it into UI Automation's shape, so the driver, the snapshot and the queries have no platform branches. Input is always real (mouse and keyboard events), never a pattern call, except fill in full mode.
- Desktop apps are contexts like browsers in saved tests (Phase 61): `open the "X" App`, `switch to`, `in the "X" App, ...`, `on the desktop, ...`, `$APPS` and `$APP`. Sentences run on an app's driver through the Library's runner (`src/steps/ondriver.ts`), the same runner the Workbench's `step` tool uses. Desktop input takes turns per machine (a lock file every worker shares) and waits while the person has control in the Workbench.
- The step's context selects the driver. Steps, agent operations, and snapshots never know which driver is underneath.
- Desktop drivers are optional installs.

## Tiers of intrusiveness and control (locked, Dan, 2026-12-05)

AGENTS.md principle 19 is the rule. In practice:

- **Two axes, kept apart.**
  - **Tier**: how far an action or capture reaches into the app. It is a setting on the blocks, and saved tests may use any tier their blocks allow.
  - **Where it can run**: everywhere, or only in the Workbench and agent tools (principle 17). Workbench-only capabilities are never saved into a test.
- **Tiers so far:**
  - human and full mode (input and view);
  - page access (outside, isolated, page, any): proposed in `docs/research/non-intrusive-capture.md`, levels and defaults not locked.
  Further tiers follow the same pattern: one inherited setting each, with the least intrusive working default.
- **Explicit only.** A test goes beyond the default tier only where a block sets it. A step that needs more fails with a message naming the setting; it never raises the tier on its own. A raised tier is scoped to the block that set it.
- **Always recorded.** Every step's record carries the tier it ran at, for plain runs and agents alike, and `settings.show` gives where each value came from.
- **From agent tool to block.** An agent may use anything to explore. When something only an agent tool can do is needed in a real test, it is built as a Library block with a tier tag, so the saved test runs without the Workbench.

## The complete offline copy, and human levels on live and copy (locked, Dan, 2026-12-05 15:56)

Dan: "definitely lock it. This is important." The exact build is still to be designed; this records what is locked and what the research found (`docs/research/own-experiments-2026-12-05.md`, round 7; `scripts/full-copy.mjs`).

- **A complete offline copy of any page.** It includes every frame, same- and cross-origin, nested to any depth, and every shadow root, closed ones included. It keeps the state the test reached: typed values, ticks and selections, scroll positions of the page, frames and boxes. Canvases become pictures. Scripts are removed. Everything is built from outside the page (DevTools on Chromium), so making it never changes the live page. In the copy, every shadow root is open and every frame is same-origin, so anything can be measured there.
- **Human levels for every element, on both.** Every element gets a human level:
  - **visible**: on screen and on top;
  - **covered**: on screen but under something;
  - **reachable by scrolling**: the page, a frame or a box;
  - **hidden**: no box, or not shown.

  It is worked out on the live page (from outside only: boxes, styles, ancestor clips, hit tests) and on the copy (measured freely), and the two are compared. They are kept track of on the copy and in the snapshot, so a person, an agent or a later step can see what was humanly visible or scrollable at that moment.
- **A self-check.** The copy is compared with a screenshot of the live viewport. When they differ beyond a threshold, the copy is marked unreliable for positions and pictures.
- **Ordinary settings (Dan, 15:57).** Everything about the copy is a setting like any other (principle 18):
  - when it is made (never, on failure, before each element action, every step);
  - its time budget and limits (depth of frames, size, how many canvases pictured);
  - which parts and lenses it includes.

  Each is set on the master block, inherited, and overridden on any block or step. To look closely at one failing step, set it on that step. To cover a step's nested steps and its siblings, wrap them in a block and set it there.
- **Laziness and tiers.** The copy is made on request or by a hook, not on every step unless set. Building it is `out` tier (principle 19), so it is allowed in plain runs. The heavier lenses and probes on the copy (viewport shapes, 3x renders, click-everything) are Workbench and agent tools unless a saved test asks for one through a Library block.

Measured on the test page (round 7): 52 ms to build the copy from outside, 13 ms to classify 19 elements on the live page, 0.24% of pixels different from the live viewport. The live and copy levels were 19 of 19 right, including elements inside a cross-origin frame and inside closed shadow roots in both documents.

Known caveats (to handle in the build):
- **Secrets:** DOMSnapshot returns passwords as plain text, so masking happens in our process before the copy is stored or shown.
- **Size and time:** a copy carries the page's markup and inline pictures; retention follows the run-record settings. The full copy took 7.5 s with a 50,000-row table (research round 9). A budget mode cuts any container with very many children and copies it as plain markup, without its typed values or closed shadows. It took 0.8 s with values read in an isolated world, or 2.1 s with values read from outside through the accessibility tree. The plainly copied container is marked as such and can be read fully on request. The cut size, the budget and how values are read (by tier) are the copy's settings.
- **Same-process frames:** DevTools' hit test can stop at a same-process child frame's root. Paint order inside that frame decides then (built into the probe).
- **Holes:**
  - lazy images never loaded;
  - virtual-list rows never drawn;
  - canvases inside frames (pictured only when on screen);
  - external style sheets and fonts (from the run's recorded network, or fetched).

  All are noted on the copy.
- **Firefox and WebKit:** no DevTools outside access through Playwright, so their copy comes from Playwright's utility-world reads (`content({ includeShadow })`, value reads). Research since (M51): on Firefox, raw WebDriver BiDi `locateNodes` with `maxDomDepth` and `includeShadowTree: "all"` returns closed shadow roots' contents from outside, so Firefox's copy can include them. It works beside Playwright's own connection (Firefox launched with `--remote-debugging-port`), provided Playwright has run a script in the page before the BiDi read; otherwise Playwright's scripting in that page breaks (M57). WebKit's closed roots still need a page-tier script. The copy says what it is missing.
- **Experimental protocol:** DOMSnapshot and parts of DOM are experimental, so a test on each new Chrome stable guards them.

## Explaining a failure with the complete copy (locked, Dan, 2026-12-05, voice, about 16:00)

When a step fails because an element is not found, can't be clicked or is not as expected, PlayBlocks escalates on its own to find out why. It does this on the complete offline copy (the section above), so the live page is not touched.

- **A setting like any other.** It is on by default on the master block. It can be switched off, or changed, on any block or step, and it covers hard and soft failures. It has its own time budget, so a run with many failures does not slow down much; the budget is inherited and can be overridden too. Its name is `failureDiagnosis` ("Failure diagnosis", locked 2026-12-06 13:06, batch 2; it sits beside `diagnosis`, the failure recording, which stays as it is).
- **Plain runs (no Workbench).** On failure, take the complete copy and run every view and probe that is allowed there:
  - all levels;
  - the accessibility tree;
  - the lenses (viewport shapes, 3x, device and accessibility modes, CSS stripped);
  - lifted frames and shadow roots;
  - hit tests;
  - click-everything in a replayed copy.

  The error then says what is true. For example:
  - "found in the accessibility tree, but covered by the cookie banner";
  - "off screen at this window size; visible at 1280 wide";
  - "inside a closed shadow root in a cross-origin frame";
  - "exists but hidden; shown after clicking the Returns tab";
  - "a lookalike: two elements match equally".

  Only `out`-tier work touches the live page (principle 19); everything else happens on the copy.
- **Workbench and agents.** Everything is allowed for troubleshooting, at a declared tier: probing the live page, raw CDP or BiDi, re-clicking live, copying the snapshot. That is also the default there. None of it is saved into a test unless it becomes a Library block (principle 19).
- **Viewing the copy at other zoom levels** is safe, because the copy runs in its own browser context, away from the live page. Positions found there are mapped back to the live page before they are reported or used.
- Builds on gap G37 (the complete copy). Gap G38.

## The composite from a clean sheet (locked, Dan, 2026-12-05 20:37 to 21:00)

Locked from `docs/research/composite-clean-sheet.md` and Dan's answers to its open questions (voice). Dan, 21:00: build it fully, test it, fix bugs, have Grok check the functionality at the end; make judgment calls and list them, and stop only for a call so fundamental that everything else cascades from it.

- **One platform-neutral snapshot.** A browser page, a Windows, Mac or Linux app, later a phone or tablet, or any of them combined, all give the same structure: spaces (screen, window or app, viewport, frame, scroll box, shadow root, the copy, lens variants) in one tree with transforms; nodes with one snapshot id and every source's native id; facts per field held as claims (value, source, time) with a per-field rule that picks the resolved value; human levels derived from the facts, with a reason. Today's markup becomes one view of it (the markup view), so CSS, XPath, role and name queries and descriptions keep working unchanged on every surface.
- **Extensibility is a guiding principle.** Any future input, even one nobody knows of yet, plugs in as a source by declaring what it can tell (fields, spaces), its cost, its tier and where it is available. Queries, views, levels and identity read only the facts, never a source directly, so they never change when a source is added. A design choice that ties the model to one known input is wrong by this principle.
- **Roles.** The shared W3C roles (Core-AAM, the mapping Windows, Mac and Linux accessibility already share) are the default base role on every surface. A role is one more thing an element type can match on, beside XPath, text or a picture: the default Button matches "role is button" everywhere, and consumer projects, profiles and apps customize it through the usual overrides, as with DOM defaults. Not all or nothing.
- **Honest unknowns.** When PlayBlocks cannot tell something (no screenshot in a light step, a budget ran out, a source that does not exist on this surface or tier), the answer is "can't tell yet", never a guess. It is shown in plain test failures too, not only to agents and the Workbench, so a person or an agent reading the failure later knows what was and was not checked.
- **Accessibility data is never evidence that something is visible.** Accessibility trees (and screen-reader text) are a strong source for names, roles and states, but they hold things a sighted person never sees: screen-reader-only labels, one-pixel clipped text, zero-size, transparent or off-page elements. Whether a person can see something comes from computed style, size and position, clipping, what is drawn on top, and the screenshot. PlayBlocks aims at what a sighted person sees on a regular monitor.
- **Visibility is a filter chain per element,** worked out from computed style and geometry along the ancestors, then confirmed by pixels where a screenshot exists. It follows the real inheritance rules: `display: none` hides every descendant; `visibility: hidden` is undone by a descendant that says `visible`; opacity multiplies down (zero, or near zero, hides everything inside); a zero-size ancestor hides its descendants only if it clips its overflow; `clip`, `clip-path`, `content-visibility: hidden`, scale-to-zero transforms, positions off the page, clipping by any overflow-clipping ancestor, and covers on top. Each node keeps the reason it is hidden or what reveals it.
- **Human mode levels include multi-step reveals.** Reachable means a person can make it visible: scroll (the page or any scroll box, nested), expand (details, aria-expanded, collapsed panels), open (a select, a dialog behind a button), select a tab, hover a menu, or several of these in order (scroll, then select a tab, then expand). Content not in the DOM at all (rendered only when chosen) is absent, not hidden.
- **A torture-test page** checks all of this: `scripts/fixtures/visibility/index.html` with every hiding trick, the reachable cases one and several steps deep, and React, Vue and Angular variants (kept-mounted hidden panels, height-zero collapses, conditionally rendered content), each element labelled with what a sighted person can see or do. Run by `scripts/visibility-torture.mjs`.
- **Build order.** First keep every source's claims beside the resolved values (the foundation the levels, scored identity and failure explanation read), then spaces, then the source contract, then derived levels with reasons and "can't tell yet", then recipes for the kinds of composite, then the evidence view; later surfaces add sources only. Each step ships with `npm run check` and all four CI jobs green. Plan: `docs/plan.md`, "The composite from a clean sheet".

## Decisions from the review of the clean-sheet judgment calls (locked, Dan, voice, 2026-12-05 22:01 to 22:42)

Dan reviewed calls 1 to 6 of `docs/review/judgment-calls-clean-sheet.md` and locked these at 22:42. Calls 7 to 17 are still to review. To build.

- **Unlinked reveals stay "hidden" (call 1).** When nothing in the page links a control to what it shows, the content is labelled hidden, with no guessing in failure messages. The run record keeps enough (the complete copy, the composite, the evidence) for an agent to analyze later. In a Workbench run, a built-in routine gives a basic explanation of the failure, and an agent that started the run or is present is alerted to look further right away. Plain runs never click everything to find out.
- **A "needs investigation" marker, for every failure in PlayBlocks (general rule).** A structured entry in the run record, separate from the error text: what is known, what could not be explained, and where the evidence is. A simple rule sets it, with no intelligence needed: the diagnosis tries a fixed list of known causes (covered, off screen, hidden by a style, behind a modal, and so on). If none explains the failure, or the sources disagree, or something could not be checked, that gap is flagged. Agents search the markers across runs; the Workbench shows them as a flag.
- **Hidden twice stays hidden (call 2).** One toggle undoes only one of the two hiding causes. Failure diagnosis confirms by actually expanding the element on the complete copy, since some frameworks un-hide the child in the same click.
- **What a step may do on its own to reach its target is an inherited setting (call 3).** One switch per kind of reveal:
  - scrolling is on by default (a person scrolls without thinking);
  - expanding a panel, opening a list or dialog, selecting a tab, hovering, closing a cover and resizing the window are off by default (deliberate actions the test should say);
  - any of them can be switched on at any scope.
  When a step cannot reach its target, it fails with a hint naming the likely control. The "expand button just before a hidden panel" rule stays only as that hint and as the snapshot's label, and diagnosis confirms it on the copy. This replaces the earlier rule that reusable steps reveal automatically.
- **Visibility thresholds are one inherited setting group (call 5).** Defaults:
  - opacity (multiplied down the tree) under 5% is transparent;
  - a size under 1 px has no size;
  - a sliver under 8 px at the screen edge is off screen;
  - text contrast under 1.05 has no ink.
  - text drawn under 4 px (font size times any scaling) is too small to read (added 2026-12-06, judgment call 50).
  What counts toward these (judgment calls 50 to 52, after Grok's composite check): filter opacity multiplies into opacity; separable blend modes are applied before the contrast test; a background image's average colour is the background (decoded off the page within the step's budget); `contain: paint` clips like `overflow: clip`; `zoom: 0` is `zoom: 1`, as all three engines compute it.
- **Reveals and failures after Grok's check (judgment calls 53 to 56).** A closed popover is revealed by its `popovertarget` opener; tabs pair with panels up to two levels above the panels' container. A step whose target is reachable does the composite's reveal when the reveal setting allows it, and otherwise fails at once naming the control. A timed-out step adds the composite's reason on its second line (covered by what, hidden why, or not shown yet). Human mode refuses to act on a transparent element after waiting the step's timeout for a fade-in.
- **After Grok's Casita retest (judgment calls 60 to 70).**
  - A failure's fix is part of its message (`Fix: ...` under the first line).
  - Desktop boxes, grafted web boxes and the window's picture are all relative to the window; nothing subtracts the window's place on the screen.
  - Desktop steps wait for a description to match, on a fresh snapshot every 250 ms, until the step's timeout; a launched window is read until its tree stops growing (3 s at most). A failure in an app with embedded web content waits up to 5 s for that content before its capture.
  - On a big page a step finds its element once and holds it (in the isolated selector world, never in the page) when finding took over 500 ms; a replaced element is taken from the same place if its tag matches. Finding counts toward the step budget, and the first slow find logs one line per page. On a document over 15,000 elements, names are compared in PlayBlocks' engine (the snapshot engine's rules) instead of Playwright's, whose accessible names read Chromium's slow `element.labels`.
  - The frozen page is reused while the page has not changed (focus alone does not count on a page whose freeze is slow).
- **Inert content is "visible but not interactive (inert)" (call 6).** A click or typing on it fails, saying it is inert.
- **States, for all of PlayBlocks (general rule).**
  - **The list.** Element states, named as the W3C names them, each with its opposite:
    - checked, selected, expanded, required, disabled, inert, visible;
    - focused, pressed, read-only, invalid (has an error), busy, current, open, empty (has a value or not).
    Error, warning and info markers attached to an element (and what they say) are checkable too: "the Email Textbox has an error".
  - **Detection.** Each state is detected from the standard attributes and the platform accessibility states by default, the same way on web pages, browser controls and desktop apps. How a state is detected lives in the element type definition. It is inherited from the default above, and a profile, an app, an element type or one element can override it, as with element types and profiles. A definition can also name parts, such as its close button.
  - **Operation words use named parts.** "close" clicks the close button and falls back to Escape; "dismiss" means cancel, also falling back to Escape.
  - **States in steps.** States are ordinary checks and filters in the same blocks as "is displayed", with a state dropdown and "not" built in: "ensure the Checkbox is checked", "is required", "is not inert", "has no value", "click every checked Checkbox". A state word can come before or after the element name; the exact word-order rules are parked with every/all/any.
- **"Displayed" is a filter.** Human mode adds it invisibly, so writing it changes nothing there. In full mode it is a real filter. Full mode ranks matches visible, then reachable, then hidden (page order within each group), both for a single pick and for numbering ("the 2nd Checkbox"). Acting on something not visible in full mode logs a warning. Ordinals always describe the page as it is now, in either mode; nothing remembers earlier picks.
- **"Every" over a page that changes as it goes (any element kind, not only rows).**
  - "every X" picks its set once at the start and keeps a signature per element (scored identity: text, position among siblings, attributes, nearby labels), not its position.
  - IDs rank highest, including an ID on an ancestor, but only up to the container (the table), never beyond.
  - After each action, the whole set is matched again as a group.
  - The count is a clue: one fewer right after acting on an element, with the rest alike, points to that element having gone.
  - An element gone before its turn is skipped, with a note. When the clues do not settle which element is which, it stops and says so rather than guessing.
  - For truly identical items there is the explicit form "repeat: click the first Row, until no Row is left".
  - Next with Dan: a "group" keyword (elements that contain siblings, the container that bounds IDs and sets).

## Decisions from the review, part 2 (locked, Dan, voice, 2026-12-05 23:45 to 2026-12-06 00:12)

Locked at 00:12. To build. Call 7 of `docs/review/judgment-calls-clean-sheet.md` was kept as it is: hover menus are read from the page's style rules, or through DevTools from outside, which also reads style sheets from other sites (the in-page fallback cannot, a browser security rule). A step never hovers on its own unless the setting allows it; "hover over the ..." always works.

- **Context inside the element's own words.** A context written right after an element ("every Row in the Table", "every Row after the "Totals" Heading", and every other relation PlayBlocks has: before, after, between, near, ...) filters only that element and ends with the phrase. The leading form ("in the Table, ...") sets the context for the rest of the step, and a colon passes it down. Both stay; they mean different things.
- **group** (lowercase, a modifier, never found in the page by itself).
  - A group is the matches that share their closest container: for each match, the nearest container that holds more than one match. Rows of two tables are two groups.
  - Example: "every Row in the first group".
  - The group's container is also the limit for looking up an element's ID.
- **Parent and grandparent groups.** A parent group is the nearest container that takes in a second group, however many it holds, two or ten. The grandparent is the next container up that takes in another parent group. It is the same step repeated, and the same works for parent and grandparent Sections. This is an escape hatch for badly nested pages.
- **Section** (capitalised, an element type, found by its label).
  - It starts from its label text and climbs the ancestors. It keeps the biggest container where that text is still the first visible text, nothing interactive comes before it, and real content follows it.
  - It stops before an ancestor that would also take in a neighbouring section's label (the same stopping rule as group).
  - A Section can hold anything, including several groups. It is overridable like any element type (see the pickleball project's flexible section).
- **item** (lowercase, a modifier). An item is the highest wrapper of one match that still holds only that match: climb from the match and stop just below its group container.
  - It is the match's own entity. Its ID, its signature, and whether it disappeared or moved are judged at that level, which handles the wrapped-in-a-div case and drag and drop.
  - Example: "drag the item of the 2nd Row".
- **The profile builder also learns structure.** Pointed at an app, the agent's analysis finds:
  - what an item, a group and a Section are where the app breaks the usual rules;
  - which attributes are truly unique and stable.
  The results are saved to the profile with their evidence. Group, Section and item stay automatic by default; the profile only adds hints.
- **Attribute reliability.** A default ranking of attributes, adjustable per app. The profile records which environments each key was seen in, so a test ID seen only in dev is flagged as unsafe for QA. A signature never rests on one attribute: when a strong key is missing, matching falls back to text, labels and position, and the log says so.
- **Three joiners**, all defaults from the master block and overridable anywhere through inheritance scope:
  - **comma** (the normal joiner): it pauses, drops focus after text fields, and every hook runs;
  - **semicolon** (the chained joiner, locked 2026-12-03): no pause and focus kept, but the per-phrase hooks (screenshot, page snapshot) still run, so the record stays detailed;
  - **arrow `->`** (new, the most immediate): one unbroken gesture, with nothing at all between the phrases. A failure inside it is logged as one unit, with a snapshot before and after. The Workbench draws arrow-joined phrases linked by an arrow.
- **Mouse paths.** A modifier on any action that moves the mouse (hover, move, drag): straight (the default, from A to B), horizontal first, or vertical first. In Blockly it is a small path dropdown. A Menu element type may set horizontal first as its own default, overridable as usual.
- **Proxy and certificate maps.**
  - **Named maps, referenced by name, not inherited.** The master block (or any block) holds a proxy map and a certificate map, plus a no-proxy list, client certificates and a browser download host. Certificates are PEM files (`NODE_EXTRA_CA_CERTS`), referenced by name or by something inside them (subject, fingerprint).
  - **Where they are used.** An app, a browser context or a service call names the entry it uses.
  - **Passwords and other programs.** Passwords go through secrets. PlayBlocks passes the chosen entries to any program it starts, Java included, through the standard environment variables (`HTTPS_PROXY`, `NO_PROXY`, `NODE_EXTRA_CA_CERTS`, `PLAYWRIGHT_DOWNLOAD_HOST`).
  - **The default entry.** Each map's default entry is "system": the machine's own proxy settings and trusted certificates (a VDI or another machine can be another source). "system" can be switched off or deleted, and a strict option uses only named entries. Every run's log says which source was used.
- **Network doctor and root cause.**
  - At run start, cheap checks: certificates expiring soon, hostname mismatches, an unreachable proxy.
  - A doctor check lists machine-wide proxy and certificate variables that quietly override the project's own, tests each target, and says plainly what to fix.
  - Certificate and proxy errors ("unable to get local issuer certificate", "self-signed certificate in chain", proxy timeouts) are recognised and flagged as the likely root cause above the timeouts that follow. The message names the host, the missing issuer, the proxy used and where that setting came from.
  - PlayBlocks gathers facts and agents reason; there is no fixed library of advice.
  - Reading the machine's settings and fetching the chain a site serves are read-only agent tools. Trusting a fetched certificate always needs a person's approval and is recorded.

## Decisions from the review, part 3 (locked, Dan, voice, 2026-12-06 00:12 to 00:22)

Call 8 of `docs/review/judgment-calls-clean-sheet.md`, locked. To build.

- **Steps choose their sources together with the recipes, not before.** The source contract (K3) already picks sources. Switching everyday step captures to choosing them automatically happens in one change, when the kinds of capture (step, failure, agent, big page) are finished, and is tested once, because it changes what happens under every running test.
- **The default capture is as rich as possible within a time budget per step, and non-intrusive.**
  - Ordinary pages make a rich capture affordable (about 50 ms for the complete copy).
  - A huge page can take seconds, which a budget per step stops from being paid on every step.
  - Sources that touch the page (probes, anything a page could notice) are never on by default. Deeper reading in normal steps is opt-in, carefully, like full mode, so PlayBlocks never breaks the page or creates an unnatural test (a false pass, an unexpected behaviour).
- **Diagnosis intrusiveness is a setting group with inheritance scope:**
  - **hard failure:** the diagnosis may go as deep and as live as it likes, since the test has stopped;
  - **soft failure:** the test carries on, so the digging happens on the complete offline copy only, never live;
  - **the Workbench and agents:** anything, at a declared tier (principle 19);
  - **never intrusive:** one switch turns all of it off, for real automation on production sites: no probing, no alerts triggered, nothing changed, even when a step fails. Diagnosis then uses only what can be read quietly from outside.
- **Settings are grouped.**
  - The master block shows a few headline settings. Related settings sit in named groups that open in their own panel (for example "Intrusiveness and diagnosis", "Network and certificates", "Visibility cut-offs", "Reveal").
  - The same groups exist on every block, out of sight until its settings panel is opened.
  - A group shows a small marker when anything in it was changed on that block, so an override is never hidden by being tucked away.
  - Every setting inside keeps its inheritance scope.

## Decisions from the review, part 4 (locked, Dan, voice, 2026-12-06 00:22 to 00:44)

Call 9 of `docs/review/judgment-calls-clean-sheet.md`, locked with a firm restatement of the composite's guiding principles.

- **The composite records only what sources report.**
  - It is neutral data, the same in shape for every surface: browser pages in any browser, Windows, Mac and Linux apps, later phones.
  - Definitions (element types, profiles, overrides, fixes a project writes) are a separate layer on top. They match against the composite, or correct how it is read, but are never written into its facts. The raw readings always stay as the sources gave them.
  - Between definitions, the usual inheritance scope decides. Against the page's own readings, a definition the project wrote is applied in the layer above. The facts are left alone.
- **Provenance stays visible.** Every node keeps the space it belongs to (screen, window, page or frame, and so the platform it came from), and every fact keeps the source that reported it (the page's DOM, an OS accessibility tree, a screenshot, OCR). The shape is neutral; where each piece came from can always be asked.
- **Decoupling first** (the project's top principle). When this batch is built, the code is checked against this rule, and anything that mixes the layers is pulled apart. A finding at locking time: overrides were merged into the snapshot's stored facts. Fixed the same night: `applyOverrides` attaches them as `layer.overrides`, the stored `html` stays as the sources gave it, and a Snapshot lays them on when it reads the file.
- **The web-content source** (`cdp`) is used only for Electron and WebView2 apps, as before.

## Decisions from the review, part 5 (locked, Dan, voice, 2026-12-06 00:45 to 01:47)

Calls 10 to 20 of `docs/review/judgment-calls-clean-sheet.md`, locked at 01:47. To build.

- **Positions and order (call 10).** Every position is measured from the main window or page. Frames, shadow roots and web content inside desktop apps are converted when a driver needs their own units. Order is how things appear on screen (top to bottom, left to right): a frame's contents slot in where the frame sits. Context and filters decide what is in a set.
- **Three levels (call 11):** visible, reachable, hidden, as general definitions. "Covered by ..." and what could not be checked are reasons and evidence, not levels.
- **The failure copy (call 12).**
  - Every failed Chromium test (Chrome, Edge) saves the copy and the snapshot. Visibility on the copy is worked out lazily, when it is opened.
  - Firefox may follow through BiDi; WebKit gets a partial copy that says what it lacks.
  - Desktop failures keep the snapshot: tree, screenshot and levels.
  - New: **a desktop and report viewer.** The untouched screenshot, with the captured accessibility tree drawn over it as removable boxes; interactable elements are highlighted, and a click shows the name, role, states and level. It is a still picture and never touches the app; unselected tabs say "not captured" unless captured live at a deeper diagnosis tier.
- **Built-in browser parts (call 13).** Video controls, slider thumbs and date arrows are left out of the copy, since the browser rebuilds them; the element's own value and state are kept. The copy records the browser and version and reopens in the same engine (ideally the browser that ran the test); elsewhere the closest match is used, with the difference flagged.
- **Views of the copy and device modes (call 14).**
  - **Build now:** an other-sizes view ("off screen at this size, visible at 1280") and a one-component view, run on request or after a failure, never on normal steps.
  - **For agents:** free resizing to any width and height; device modes (desktop, tablet, phone: size, touch, browser identity); and reading the page's own list of variants from its style sheets through DevTools from outside (every media condition: widths, orientation, pointer, colour scheme, motion, print), then trying exactly those. Server-chosen versions (user agent, client hints) are tried through device identities.
  - **Research:** unusual and OS-automatic modes (high contrast, forced colours, dark mode, reduced motion, contrast, text scaling and zoom, right to left, foldables, TV, print, OS-version differences) and special browsers or tools. Screen readers do not change rendering and need no simulation.
  - **Agent sessions** keep the normal step snapshot, saved and openable on its own, and take a screenshot when asked.
  - **The viewer in reports** is a toggle with inheritance scope: on for failures, off for every step unless switched on.
  - **Masking** is flattened into the stored image; every other pixel stays as captured.
- **Names in human mode are what a person sees (call 15).**
  - An element type definition may use anything under the hood to decide what counts as a Button.
  - The words a step gives (its text) must be text a person can see. A button whose text is pushed away is visible ("the 3rd Button" works), but "the Submit Button" fails in human mode.
  - An icon button with only a hidden label is not "the Settings Button" in human mode unless a profile says so.
  - Full mode keeps hidden names.
  - Open gap: where an element type's name comes from and how the comparison words (is, starts with, contains, matches) apply, including what "contains" means for a Section.
- **Slide-out menus (call 16)** follow the expandable-panel rule (call 3): not visible, never opened on their own by default, and a button linked in code is only a hint in the failure message. Reachability comes from the page's state at that moment, never from a profile; profiles define what elements are, not their state.
- **Closed shadow parts (call 17)** stay Chromium only. A gap records the known way for Firefox (BiDi `locateNodes` from outside, which works once Playwright has run something in the page) and that WebKit cannot for now.
- **"every" writes nothing into the page in regular tests (call 18).** It re-finds elements by signatures and group matching. Tags in the page (today `data-pb-every`, and `data-pb-each` for "repeat for every") are only for agents troubleshooting and the Workbench, under the intrusiveness settings.
- **Live state, and naming what is under the hood (call 19).**
  - Build error, warning and info markers as checkable things, and "filled" as a filter.
  - Plain words (value, checked, filled, selected) mean the live state a person sees, never the HTML attributes, which are only starting values; the torture page proves it. "The value attribute" means the HTML attribute. The snapshot keeps both, each with its source.
  - Anything named explicitly as under the hood is allowed anywhere, human mode included: in checks, conditions and filters. When a step clicks or types, the element must still be one a person could see and reach.
  - Such a phrase gets a subtle tint or outline in the blocks and a note in the run log; the block's mode and settings do not change.
- **Hint wording (call 20).** A collapsible toggle is named as Text in hints (click the "Shipping" Text). When a profile defines a more specific type (a Toggle), the hint uses that.
- **How the batch is written (built 2026-12-06; judgment calls 25 to 40 in `docs/review/judgment-calls-clean-sheet.md`).**
  - Markers: `the "Email" Textbox has an error "is required"`, `has no error`, `has a warning`, `has info`. A marker is linked (`aria-errormessage`, `aria-describedby`) or placed next to the field, and belongs to the nearest field before it. Element types Error, Warning and Info set the look.
  - The HTML attribute: `has the value attribute "Old"`, `has the checked attribute`, `has no data-busy attribute`. "filled" and "empty" are filters too.
  - Under the hood: an attribute check, a page query (`where "..."`) or a named selector; noted in the run log, tinted "under the hood" in the blocks.
  - The arrow joiner: `hover over the "File" Menuitem -> hover over the "Export" Menuitem -> click the "PDF" Menuitem`; actions on the page only.
  - Mouse paths: `hover over the "Export" Menuitem horizontally first` (`vertically first`, `straight`); the built-in Menu item type goes horizontally first.
  - Descriptions: `between A and B`; `in the 2nd group`, `in the 1st parent group`, `in the last grandparent group`; `the "Returns" Section`; `the item of the 2nd Row`.
  - Settings: `intrusiveness` { hardFailure, softFailure, agents, never } and `network` { proxies, certificates, proxy, certificate, strict, downloadHost }; the doctor is `playblocks settings network`.

## Decisions from the review, part 6 (locked, Dan, voice, 2026-12-06 11:52 to 12:17)

- **ReportPortal block.** A ReportPortal setting like any other: set on the master block, inherited, overridable on any block or step, and settable per machine through `PLAYBLOCKS_` variables. It takes every option of the official Playwright agent (endpoint, project, launch, attributes, description, mode, rerun, and the rest); the API key comes from a secret, never a file, and is masked. Results stream live: each PlayBlocks step nested under its test as it runs. Screenshots, an inherited setting: by default nothing for passing steps; on a failure the picture after the failure, plus the step before only if it looks different (a loose comparison: a blinking cursor or a ticking clock is no difference); other choices are every step or the failure picture only. Traffic is not optimized until measured (Dan: "first run it streamlined, then I'll evaluate"). Built 2026-12-06 afternoon (judgment calls 117 to 125): the setting `reportPortal` (off, or `{ endpoint, project, apiKeySecret, launch, pictures, includeTestSteps, ... }`, any other key passed to the agent), `PLAYBLOCKS_REPORT_PORTAL_*` one part at a time; the agent an optional peer dependency; its reporter always in the default config and idle while off; only the test's own steps as items; pictures `failure` (default), `failureOnly`, `every` or `none`, each distinct picture sent once per launch and a repeat sent as a line naming where it was first (Grok's measured research: dedupe before sending); the key from a secret by name, refused in settings, masked in everything printed; the client's analytics off. A test's own `pictures` choice wins for that test.
- **Layered logs for agents and people.** A thin top level says what happened; the dense detail sits in indexed JSON Lines, fetched through reusable MCP query tools (PlayBlocks' MCP server, extended). Raw access stays possible, but the tools should make it rarely needed. The Workbench and dashboard drill down the same layers. Diagnostic depth is switched on for a run, a block or a step through inheritance scope.
- **Signals.** One registry of things to flag, matched as on-screen text (OCR or the page, with the step quoting rules: double quotes keep case, single quotes ignore it), on-screen images or cropped sub-images, and under-the-hood log matches (an error code, class or message, at any level, trace included). PlayBlocks ships universal defaults (a 404, "something went wrong", a red error icon, ...); a project adds or removes signals through blocks, with inheritance scope. Each signal has a description for people and agents. Signals are passive: scanned in the background or after the run, switchable, never slowing a test; a hit is a log entry of type "signal" pointing at a place (the log entry's ID, its time, the screenshot or line that matched). Hits are tracked entities on the dashboard timeline, counted, linked to runs, tests and machines, and queryable through MCP.
- **Triggers are separate:** a live, global registry that may react to a signal (stop the run, alert someone). A signal never changes what a test does unless a trigger is attached to it.
- **On a failure** PlayBlocks scans that test's earlier screenshots for signals and reports where each first appeared, so an agent starts from an answer.
- **Screenshots are kept light.** Pictures identical as a person sees them are stored and sent once; later steps reference them (above all from remote machines). Every step has a visual-change score against the step before (step by step, so leaving a screen and coming back counts as two changes); the timeline shows unchanged, small change or big shift. The sequence is a rough visual fingerprint per test, compared across runs as information, not an alert.
- **Research:** `docs/research/agent-logs-and-signals.md`: pickleball's `master` and `3.0.0` branches studied for this aspect only, as inspiration (Dan: take nothing else from pickleball; PlayBlocks stays decoupled and clean).
- **Built 2026-12-06 afternoon** (judgment calls 90 to 112; design from `docs/research/ai-efficient-logs-deep-research.md`, corrected by Grok's measured sessions, `review/grok-ai-logs-and-screens-2026-12-06`):
  - **The entry timeline** (`src/records/entries.ts`): `log.jsonl` per test attempt, one entry per line with an id, a parent, the step index, a source (`console`, `pageerror`, `net`, ...), a template id and folded repeats (`n`, `last`), errors with a signature and a folded stack. An offset table every 64 entries is in `record.json` (`files.log.offsets`). `logDepth` (normal, deep, trace) and `keepDeep` (onFailure, always) are settings; deep entries (finding, hooks) go to `deep.jsonl.gz` in gzip members of 256, kept on failure. Workbench runs default to deep.
  - **Templates** are a regex mask plus a same-length merge at similarity 0.5 (no package). **Change detection** is three rules against the last passes, each named when it fires: a new template, a count above the baseline's highest, an unseen pair of templates. History across launches: `.playblocks/history.db` (node:sqlite), baseline the last 10 passes of the same test; `analysis.json` per attempt (spans of agreement, changes, slow steps, steps that look different).
  - **Pictures** (`src/records/shots.ts`): step screenshots are PNG, stored once per launch by the hash of their bytes (`shots/<id>.png`); an exact repeat is not attached again. The 64 by 36 grid (brightness 24, colour 36) says whether a picture looks the same; every step carries its change share and up to 4 changed boxes. No noise drop and no "big change" flag by default (Grok measured both hiding changes a person sees); `visual.bigChange` and `visual.noiseCells` turn them on. Areas that change step after step at the same place are learned and ignored, and the log says so. `flip.json` is the flipbook: a manifest over the kept pictures, played by the dashboard's still viewer with a playhead (`flip.html`).
  - **Signals** (`src/records/signals.ts`): setting `signals` (PlayBlocks' defaults: error pages, server and client errors, page errors, console errors, certificate and proxy problems, a red error icon, a warning triangle, a blank screen), `signalScan` (passed tests later, failed ones at the end, 2 s budget). Matched on log entries, on the text a person saw (the pages kept before element actions, the failure's copy) and on the changed areas of new pictures; `signals.jsonl` per attempt. The back-scan writes the first sign into the summary. A trigger can react to a signal (`on: signal`), checking it live at each step.
  - **The summary** (L1) in `record.json` (`summary`), printed for failed tests: the failing step and entry, first signs, the difference from the last pass, the failure group, a visual line, what was not checked, and the next calls. L0 in `launch.json` (`overview`).
  - **The tools** (`src/record-tools/logtools.ts`): `runs summary|diff`, `log find|get|tree|deep|patterns|files`, `search text|first|across|similar`, `failures groups`, `shots timeline|at|find|diff|get`, `signals first|list|registry|scan|try`, `visual compare`, `index rebuild`. Replies are lines with pointers, a size and the next call; the core ones are in the MCP server's short list.
  - **The dashboard** keeps sql.js (it cannot open FTS5, and the first build has no FTS5 file): the index gains `signals` and `sigs`; new pages `signals.html` (signals and failure groups) and `flip.html` (the flipbook).

## Unified search for agents (Dan, 2026-12-06 14:44 and 14:46)

- **One search core, three tiers, everywhere.** Every MCP tool, the Workbench and the dashboard search through one core, over every kind of data: composite snapshots (the universal form; the live page through a snapshot), logs and deep logs, and screenshots.
  - Tier 1, **find anywhere** (Ctrl+F): a flat, normalised text view (lower case; whitespace, punctuation and accents folded; quote styles still apply) searched by a scan, answering with a count and a pointer per hit with a few words, within a budget, repeats folded. Pictures are searched by their text: OCR of the kept pictures (cached by hash) where an engine exists, and the text a person saw at that step; never pixels.
  - Tier 2, **narrow**: a query inside one pointer: a snapshot subtree, a log span, one step or test, a time range, a picture region.
  - Tier 3, **exact**: the source's own matcher inside that scope: composite queries, log entry fields, the grid change test, a sub-image template search inside candidate boxes only.
- **Decoupled core (a design principle; AGENTS.md principle 21).** The core functions (`src/search-core`) know nothing about snapshots, logs or screens. They take generic inputs: text (lines), a tree (nodes with text, attributes, children), a sequence (timestamped entries, for timelines and ranges), an image (pixels with regions), each item with its own pointer. Thin adapters (`src/search/adapters.ts`) turn each source into those inputs; thin wrappers expose source-specific tools. The core is reusable and tested with plain inputs.
- **One pointer format** (the logs'): `r1a2b`, `r1a2b/e212`, `r1a2b/e10..e40`, `r1a2b/st9`, `r1a2b/t1000..5000`, `r1a2b/d4`, `snap:<key>/n12`, `img:<id>@x,y,w,h`.
- **Tools:** `search find`, `search narrow`, `search exact` (MCP `search_find`, ...); the log, picture and signal tools sit on the same core. The agents' guide starts with "How to look": tier 1 first, never raw files first, own tools only after a pointer isolated something.
- **Analysis, classic, no neural network:** template mining, the three change rules against the baseline, failure grouping across tests, visual change sequences; after each scenario (the reporter, off the test path, within a budget) and on demand (`analyze run`). The same for snapshots: across the pages a run kept, repeating structures and stable versus unstable attributes, with the profile builder's structure code (`learnStructure`) as a shared library (`analyze structure`; `structure.json` beside each launch). Information only: no profile decision changes (that cluster is paused).
- **Neural models: none now**, by both research reports. The seam for a later Workbench-only provider is the OCR and similarity hooks (`registerOcr`; `search similar` is MinHash today). (Open item 44: held by Dan, 2026-12-06 19:57; not yet confirmed.)

## Decisions from the open-items list, batch 4: capture, video, reporting (locked, Dan, voice, 2026-12-06 20:14 to 21:11)

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`, with the judgment calls; what is missing or partial is listed first there).

The items that shape one build with batch 3 (Dan: close the related ones first, then build): 21, 16, 46, 15, 24, 45 and 47.

- **Three levels of capture, one format** (item 21, G37; Dan, 20:15 to 20:23). (1) **Deltas** between captures: elements added, changed or removed, with their text and attributes. (2) **The composite snapshot** at every step and every notable appearance, with its picture: a record of what PlayBlocks measured (the element tree mapped on the picture: boxes, key styles, text, values, closed shadow roots, every frame), as built today on the DOMSnapshot base. There is no "light" version. (3) **The complete copy**: the composite plus the raw page itself (every tag, attribute and style rule, images and fonts packed in, canvases as pictures, scripts removed) that a browser can lay out again, so questions nobody measured can still be asked later (a new locator, an attribute not recorded); heavier for its packed assets, up to seconds on huge pages. Defaults: deltas between, the composite at every step and notable appearance, the complete copy on failure (what failure diagnosis needs). Every part follows inheritance scope: the complete copy, the deltas and the capture on appearance can be forced on the master block, a scenario, a block or one step. The failure explanation setting is `failureDiagnosis` (batch 2).
- **Playwright's own settings are the project's** (item 16; Dan, 20:30 to 20:43). PlayBlocks never sets a Playwright option by default: the two it set (`use.trace: 'retain-on-failure'`, `use.screenshot: 'only-on-failure'`, `src/config/defaults.ts`) go; Playwright's video, trace and screenshots stay off as Playwright has them unless the project turns them on. The plumbing PlayBlocks needs to run at all (its reporter, global setup and teardown, the browser it found) stays and is listed as such. (G96.)
- **Every Playwright option, findable** (Dan, 20:33 to 20:36): the master block's Playwright slot lists every option the installed Playwright version supports, read from that version's own type definitions (so it is right for that version and carries Playwright's own description: from 1.50 to 1.65 the top-level options grew from 35 to 39, the browser options from 35 to 40, video modes from 4 to 7), grouped, each with its value and where it comes from (Playwright's default, PlayBlocks, the project's file); unset ones greyed; setting one writes one line into the file in place, "reset" removes it; the CLI shows the same (`config show --all`). (G97.)
- **Overlaps run side by side** (Dan, 20:39 to 20:43): where PlayBlocks has its own version of a Playwright feature (failure pictures, the timeline against the trace), PlayBlocks' own is the main one; if the project also turns on Playwright's, both run (two failure pictures are fine) and the master block notes the overlap. When one of Playwright's captures is on and the project has secret values, the master block warns: Playwright's screenshots, trace and video are not masked. Nothing of PlayBlocks ever reads inside a trace (its format is Playwright's own and changes between versions); a run record links a trace when one exists. Video is lined up on the timeline's clock. The raw rule (batch 3) covers what PlayBlocks draws; a cursor Playwright draws into its own video (`video.show.actions`, 1.65) is the project's Playwright setting, and by default the cursor comes from PlayBlocks' input track as a layer.
- **What the trace has that we don't: research** (Dan, 20:45 to 20:46): Playwright's waiting log for every action, passing ones too (why a slow click waited); every Playwright call, including plain Playwright code outside PlayBlocks' steps; full responses with bodies; the source line of each action. Get each through public Playwright APIs where possible; where only the trace has it, an optional reader that reads a trace if one exists, checks its version, imports what it understands and notes what it skipped, never required. (G98.)
- **ReportPortal gets nothing special** (item 46; Dan, 20:47 to 20:51): ReportPortal has its own reporter, structure and design; failures send their pictures as ordinary attachments plus a link back to the run in the dashboard, where the flipbook lives. No animated image, no flipbook attachment.
- **Settings blocks of a project's own** (Dan, 20:50 to 20:51): any project can define a settings block for any service it uses (its own reporting tool, say): fields with a type, description, default and a secret flag (secrets only from environment variables, always masked), values inherited like every setting and readable by the project's own reporter or hook code, shown in the master block like any other. The ReportPortal block is rebuilt as one built-in made this way (principle 20). There is no general block factory today; this is it for settings. (G99.)
- **Shared views update per run; live watching is on the Machines page** (item 15; Dan, 20:53 to 20:56): the dashboard is one page, the same locally and shared, for keeping track and long-term statistics; it and the ledger publish once per run (per step would mean constant commits and GitHub's limits). Other reporting tools: their own Playwright reporter plus a project's settings block. Live watching is the flipbook playing a running test's timeline as it grows (a second or so behind, not a video stream), opened from the Machines page, wherever the test was started and in either remote mode.
- **Whole-run mode streams its timeline back** (Dan, 20:58 to 21:00): the run on the machine sends its timeline (entries, deltas, composites, each picture once by its hash) to the initiator's results folder as it is written, over the connection the initiator already holds for the run map, so the record is always local and the live view is the local flipbook in every mode; the GitHub Actions artifact stays as the backup; if the connection drops, the machine keeps writing and the rest arrives at the end. (G100.)
- **How much a picture covers** (Dan, 20:58 to 21:00): browser steps picture the page and desktop steps the app's window, so a native file picker, a notification, other windows and the taskbar are missed. An inherited setting sets the reach: `page`, `window` or `screen` (all monitors); headless runs fall back to the page with a note. Desktop video (Windows' own screen capture, X11, Mac) is research, on the timeline's clock. (G101.)
- **Screen sharing for troubleshooting** (Dan, 21:00): a view-only live share of a machine's whole screen to the Machines page. Only on a machine running the machine server (a plain install opens no port at all); off by default and switched on only by the machine's own configuration, never by a caller; through the existing guards (internal network, allowlist before TLS, pinned TLS, the GitHub organisation or team check) plus its own permission; no input; a notice on the machine while shared; each share logged (who, when); it ends when the viewer leaves or after a time limit; the Machines page warns that a share cannot mask secrets. (G102.)
- **Firefox's closed shadow roots are tech debt** (item 24, G73; Dan, 21:02), like Mac and Linux. The plan for when it is built: raw WebDriver BiDi `locateNodes` beside Playwright's connection after Playwright's own warm-up script, only where the effective tier allows an isolated script, nodes without boxes marked unknown, a check on each Firefox release. Until then Firefox and WebKit snapshots say what they could not read.
- **Related gaps folded in** (21:03 to 21:04): G32's desktop events (C7) are built with the timeline, for changes and pop-ups in desktop apps, and tuned on a real desktop; G76 (readers moved to `log.jsonl`) is built in the same pass; G19 (the trace per failure level) is superseded by item 16.
- **Plain-text replies to agents** (item 45; call 105 confirmed), with Dan's addition (21:06): agent efficiency, communication, control and collaboration are tested thoroughly with a repeatable trial set (building on Phase 63's field trials): the same tasks each time (why a test failed, find a value, follow a pop-up, fix a selector) by Claude and Grok through MCP, measuring tokens, calls, time and right answers; plain against structured replies, with and without `log cut`; Casita only for desktop and real-machine tasks. The results set the defaults. (G103.)
- **The baseline is the last 10 passing runs** of the same test, any branch, any machine (item 47; call 99 confirmed): a default; an agent or a person can compare with another count, a branch, a machine or one run.
- **For the next build: long-term history per test** (Dan, 21:11): each run compressed to a short summary (pass or fail, the failing step, a failure signature from the error's type and place, timing, the screen hash), kept for years, compared by summary rather than step by step: "this exact failure happened three times in eight months", "slower since March", intermittent failures followed over the long term. (G104, after this build.)

## Decisions from the open-items list, batch 3: logs, pictures and the timeline (locked, Dan, voice, 2026-12-06 17:28 to 18:55, locked 19:57)

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`, with the judgment calls; what is missing or partial is listed first there).

Items 32 to 43 reviewed one at a time (item 44 held, 45 to 47 not yet reviewed). The build of the afternoon had already taken them by judgment calls 90 to 112 (`docs/review/judgment-calls-clean-sheet.md`); Dan confirmed those choices, with the changes and additions below.

- **Pictures are PNG** (items 32 and 40; judgment call 91 confirmed). JPEG would only pay off on photo-like images, and was not smaller on flat app screens.
- **Exact repeats are stored and attached once** (item 33; call 92 confirmed). Only a byte-for-byte repeat counts as the same picture; there is no near-duplicate analysis for storage. One copy per launch (`shots/<hash>.png`, shared by every test of the run); each run stays self-contained in the results folder and the dashboard; the project library stores by hash across launches.
- **Anything taken out of a run carries its own pictures** (Dan, 17:32): an export of one test, a report or any later export format copies in every picture it points to. `records export` of a whole launch already does; of a single test it does not yet (gaps G82).
- **Log depth follows inheritance scope** (item 34; call 101 confirmed): `logDepth` (normal, deep, trace) is set on the master block, a launch, a test, a flow, a block or a step, the nearest wins; Workbench runs start at deep. `keepDeep` is decided per test when it ends.
- **Passed tests are scanned for signals only later** (item 35; call 102 confirmed); a failed test is scanned at its end, within 2 s.
- **No noise drop and no "big change" flag by default** (item 36; call 93 confirmed, Dan 18:00): a tiny change gets a tiny score and is never reported as "unchanged" (only an exact duplicate is no change); the score always shows the real share (a banner at 6% shows as 6%), and "big change" would only be an extra label. Both stay settings (`visual.noiseCells`, `visual.bigChange`).
- **Three different picture comparisons, each for its own job** (Dan, 17:50):
  1. **exact duplicate**: yes or no, by the bytes' hash, for storage only (built);
  2. **change along a test's timeline**: each step against the one before, the change share and the changed boxes (built; `visual compare` also compares a test's steps with its last pass);
  3. **perceptual hash**: closeness, not identity, a few bytes per picture, worked out in place on the machine that took it (the picture never has to travel for it). Kept in a library of every screenshot in the history, inside the dashboard's index (`index.db`, rebuilt from the run records, so the local and the shared dashboard both have it). Agents ask it while investigating: "a screen like this was seen in these runs and tests". It is coarse, so it finds similar screens and never replaces comparison 2 (it would miss a focus ring). (G83.)
- **Style fingerprint** (Dan, 18:07), automatic, knowing nothing of the app: the picture's colour palette and background, ignoring layout, and the sampled styles of the common controls (fonts, button and field colours, scroll bars, navigation and task bars), each hashed into a few bytes. It says "same app or theme" when the perceptual hash says two pages look nothing alike, and flags a theme that quietly changed. Same flow as the perceptual hash: worked out in place, kept in the dashboard's index. (G84.)
- **How agents see these, without junk** (Dan agreed, 18:08): each step's log line carries only its change share, as a labelled number (`changed 6%`). Hashes and fingerprints are never printed as raw values: they are metadata the tools use, answering in plain words ("a screen like this appeared in 3 earlier runs: ...", "the theme differs from the last pass from step 4"). Only a notable result enters the log (a screen never seen before, a new theme), as a signal-style line. The agents' guide explains each kind once: exact = storage, change share = this step against the one before, perceptual = seen before across the history, style = same app or theme.
- **Two switches, both inherited settings, both on by default** (Dan, 18:03): keeping step pictures (the screenshot hook) and change scoring (metadata: change share, boxes, perceptual hash, style fingerprint). Pictures off with scoring on is "score only": each picture is taken, scored in memory on the run machine and dropped; only the picture is lost. (G85.)
- **Pictures of part of the screen** (Dan, 18:00 to 18:03): an element, a cropped area or a zoom, wherever a screenshot is taken on purpose: the screenshot sentence (`take a screenshot of the "Save" Button as "..."`), the log step's screenshot, and the agents' screenshot tool. They are extra attachments only: never in place of the step's own picture, never in the step-to-step comparison, and still taken when step pictures are off. (G86.)
- **Signals read only what passes through PlayBlocks** (item 37; Dan, 17:53): its own log and the browser's watch stream, on the machines it runs on (the machine that runs the test and the one that started it). "Server logs later" is dropped for good: PlayBlocks is never a store for other systems' logs; an agent that needs the app's server logs is given them separately.
- **Setting names kept** (item 38): `logDepth`, `keepDeep`, `signals`, `signalScan`, `visual` (`noiseCells`, `bigChange`, `ignore`), inherited like every setting. Wherever people set them (the master block, the Workbench's settings panel) each setting shows a plain label and its description beside the code name. (G87.)
- **The dashboard keeps reading its SQLite file with `sql.js`, and there is no search index at all** (items 39 and 41; call 96 confirmed, Dan 18:16 to 18:27). The dashboard is one SQLite file written with Node's own SQLite (`node:sqlite`) and read in the browser with `sql.js`; the question was only which browser build of SQLite reads it. Searching scans the text: it finds any part of a word ("error" inside "TimeoutError", which a word index misses), supports words, "exact case", 'any case' and /regex/, and is fast enough at these sizes (200,000 lines in about 25 ms). Dan: no index, not even as a later item.
- **Search, then narrow: documented and on MCP** (Dan, 18:26): the quick search says where and how many; the structured tools then work from its pointers (an entry with its parent and neighbours, filters by kind, step, level and time, entities such as account numbers, errors, the dashboard's SQL query). The agents' guide gains one short worked example: a regex search, then the entry's parent and neighbours, then the entity. (G88.)
- **`log cut`: rough isolation first** (Dan, 18:28 to 18:29): troubleshooting by elimination, like a plumber, rather than going straight to one spot. One tool, on the MCP short list: `log cut --around <anchor>`, where the anchor is a shortcut (`errors`, `failure`, `signals`, `calls` for any service call) or any search (text, /regex/, one error signature, one service call by name, an entity value such as an account number, an earlier pointer); a window in entries or seconds before and after, overlaps merged; `--drop same-as-pass` (spans that went as in the last passing runs) and `--drop noise` (folded repeats, sources known to be noisy). The reply lists the kept spans as pointers with counts of what was cut and why, so it can be widened again; nothing is deleted. Every later search and filter can work inside the cut, and the guide says to start with a cut. (G89.)
- **The flipbook grows into one timeline per test** (item 42; Dan, 18:30 to 18:49). One clock for: the step pictures; deltas between steps (elements added, changed or removed, with their text and attributes, so the page can be rebuilt at any moment; the change log behind past-tense checks is the start of it); a picture and a full composite snapshot taken at once when something notable appears (a dialog, overlay, toast or alert, and hover pop-ups: tooltips, menus, anything floating on top), capped at a few a second; the input track; and screen-recording frames when that is on. A pop-up that stays a second or two is caught as a picture (the page reports it at once, a screenshot takes tens of milliseconds, beside the running step). Accepted gaps: purely visual changes outside the page structure (canvas, animation, video) and flashes under about a tenth of a second; the screen recording (on failure or when asked) and full video (item 16) are the backup. Dan: research and test this heavily (the Pega-style page, brief pop-ups, hover menus, canvas, real desktops through Grok), and make the judgment calls, listed for his review. (G90.)
- **The input track** (Dan, 18:37): every mouse and keyboard input with its exact time: the pointer's path (moves, not only clicks), position, button, wheel, each key and typed chunk (secrets masked). PlayBlocks sends these inputs itself, so it logs them at the source, for scripts and people alike, on the desktop driver too. The cursor and the click and key marks are drawn on the flipbook, the screen recording and video, and lined up with the page and network rows. (G91.)
- **One capture, many views: the composite timeline** (Dan, 18:48 to 18:49, "a single unified theory of the composite snapshot"). The timeline of composite snapshots and deltas is the one capture; everything else is a view mode of it: the human view, the accessibility view, the frozen view, report pages, the flipbook and past-tense checks. The separate capture code the C4 judgment call kept (the frozen page, screen blocks, masked screenshots) folds into it. (G92.)
- **Clips** (Dan, 18:49; the name is Claude's): a short stretch of the timeline taken from a run and kept as plain data in the project, editable. A clip becomes a Blockly step in later tests: it compares the live screen with the clip as a percentage (structure closeness and the perceptual hash), and shows how the data was entered and what is expected on screen. `checkPage` and screen blocks become clips. (G93.)
- **The flipbook block** (Dan, 18:48): a Workbench block that plays the timeline as an interactive video, frame by frame, each frame labelled with its step and input; at any frame a step can be written or inserted ("the pop-up shows here: press OK"). It also turns a recorded session into a test. Workbench only and passive (principle 17): the script keeps ordinary steps. (G94.)
- **A raw switch on every picture view** (Dan, 18:38): the flipbook, replays, the viewer with tree boxes and the composite views can show the untouched picture with nothing drawn on it. Overlays (tree boxes, cursor, click and key marks, changed boxes, pop-up marks) are layers the viewer draws, never burned into a stored picture. The one change made in a stored picture is masking secret values, by design; the viewer says when a picture was masked. (G95.)
- **Areas that change by themselves** (item 43; call 94 confirmed): learned from repeated small changes at the same place across steps, reported in the log; the score still shows them; a project lists known ones in `visual.ignore`.

## Decisions from the open-items list, batch 2 (locked, Dan, voice, 2026-12-06 12:29 to 13:06)

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`, with the judgment calls; what is missing or partial is listed first there).

- **Later, each a small experiment** (item 4): Wayland on Linux, Firefox's newer remote protocol (WebDriver BiDi), Mac CI permissions.
- **No installed helpers, for now** (item 5): nothing that needs installing or a permission prompt. Saved tests use only what runs with plain Playwright; heavier tools stay in the Workbench and with agents, never in saved scripts. **Mac and Linux desktop control is tech debt:** nothing built is undone; it is marked unfinished, above all its security and permissions (macOS asks for a one-time Accessibility approval for any program that controls other apps; IT can pre-approve it through device management).
- **"Failure diagnosis"** (item 6) is the name of the setting that explains a failure from the complete copy (G38): inherited, on by default, with its own time budget, in the Intrusiveness and diagnosis group.
- **Two proxy entries** (item 7, G75): the proxy map has "system" (the Windows network settings and automatic proxy script; Mac later) and "environment" (the standard variables), chosen by name like any entry, with no hidden precedence. The health check notes when they differ, as information.
- **Health checks** (item 7): the network check becomes a general health check. Built-in checks (network, browsers installed, Playwright and PlayBlocks versions, remote machines reachable) and a project's own as blocks ("the account retrieval service is up") sit in one registry and are attached by an inherited setting at any level: master block, test, flow, step. The master block (E-shaped: Playwright's config and the launch settings, the setup, the suites and tests) runs checks at three moments: before the setup resolves anything, after the launch settings and outside variables apply, and at the end of the run as a post-mortem. Each check passes, warns or stops the run, set per check. End checks can read the run's signal counts (many "account not found" hits: run the account service check), and feed a run summary above the test results ("38 failures, likely cause: account service down at 10:42").
- **The ledger** (item 7): a light, global, persistent store that tests may read and write; the dashboard stays a passive record no test reads. Entries are text only; each records its time, the initiator with its user, the machine, local or remote, and the run, test and flow it came from. Keys are registered globally and reused (a new key joins the shared list). Flows are referenced by their folder path. Writing is mostly through a business-style block, "if this flow fails, record it", which records once where the failure happens, not at every level it bubbles through. Blocks query it ("has the account service failed in the last hour?"), and a timeline view shows outages. Each run writes its entries as one new file at its end, through the dashboard's own publishing path (live sharing within a run is the cross-test map).
- **Crash-safe publishing** for the dashboard and the ledger: entries go to a local file as they happen; a run that dies is published by the next run on that machine, marked interrupted.
- **Retention and admin:** each store has its own retention (maximum age, maximum size dropping the oldest first, a manual clear), configured in a file on main, so changing it needs an approved pull request. The data lives on a separate branch, so uploads need no approval. One admin page serves both stores: filter by initiator, machine, user, tag or launch name (views never change data); deletions picked there open a pull request, applied by a workflow once merged to main.
- **Launch name:** every run has one (as in ReportPortal), set in the master block and recorded on everything.
- **Playwright's trace** (item 8): already editable in the master block's top slot, written back into `playwright.config.ts`; it cannot change partway through a run.
- **Publishing the dashboard to GitHub Pages** (item 9) is opt-in, off by default, switched on in the master block, with a warning when the repository is public. The local and published dashboards keep one layout, each marked by a coloured strip with a label ("Local, this machine only", "Published, shared").
- **Built 2026-12-06 afternoon** (judgment calls 79 to 89):
  - `failureDiagnosis` is the setting (on, off, or `{ budgetMs, cut }`), in the Intrusiveness and diagnosis group; `failureCopy` still works, with a one-time note.
  - `launchName` (default: the project's folder name; `PLAYBLOCKS_LAUNCH_NAME` for one run) is on `launch.json` (`name`), every run record (`launchName`), every ledger entry and the dashboard index (search `name:`, `initiator:`, `machine:`). The launch also records its initiator (computer, user, OS) and each record its machine.
  - The proxy map has `system` and `environment` (`src/config/sysproxy.ts`). On Windows `system` reads Internet Options (an automatic proxy script, else the server and its bypass list) and then WinHTTP; on Linux the standard variables, which is where Linux keeps a machine-wide proxy; macOS is read the same way until its settings are read (tech debt). `environment` is always this process's standard variables. Service calls get `system` per address (the script runs in a sandbox, DNS helpers answer from the name only). The network check says when the two differ.
  - Health checks (`src/steps/health.ts`): setting `health`, named items (built in: network, browsers, versions, machines; or `url`, `call`, `step`), `onFail: warn | stop`, `at: start | launch | end`, `ifSignals`. The master block's run in PlayBlocks' own global setup and teardown (`src/steps/runsetup.ts`, `runteardown.ts`), added by `defineConfig` beside a project's own. Below it, a block's checks run once per test before its first step. The end writes the run summary (`launch.json` `summary`).
  - The ledger (`src/steps/ledger.ts`): `.playblocks/ledger/` (open files while a run goes, one file per run at its end, `shared/` from publishing, `keys.json`). Sentences `record "..." in the ledger as "..."`, `ensure the ledger has "..." in the last "1h"` (and `has no`); a flow's `ledger: 'key'` records its failure once; `ledger()` and `recordInLedger()` in code.
  - Crash-safe publishing (`src/steps/runrecover.ts`): the next run on the machine marks a dead run interrupted, closes its ledger file and publishes it where the master block publishes.
  - Retention and admin (`src/dashboard/admin.ts`): `pb_settings/retention.json` on main (dashboard 3 days or 2 GB, ledger 90 days or 200 MB by default); publishing carries the ledger beside the records on gh-pages; the admin page (`admin.html`) filters by initiator, machine, user, tag and launch name and proposes deletions as a pull request (GitHub's new-file page); `playblocks admin request|apply|retention`; workflow template `examples/workflows/playblocks-admin.yml`.
  - Publishing to GitHub Pages stays opt-in; a public repository is said plainly (`warning` on the result and a process warning). The local and published dashboards carry a green or purple strip with their label.

## Decision from the open-items list (locked, Dan, voice, 2026-12-06 12:21)

- **One way to bring a window to the front ("j2", held item 8).** The Windows helper sends its own zero-distance mouse move (`SendInput`), then calls `SetForegroundWindow`, then checks; three tries 50 ms apart. Only when that check fails (Dan, 12:23: j2 is untested over RDP, on a locked session, with elevated or full-screen windows) the earlier tiers follow as a fallback: joining the focused window's input, an Alt tap, a minimize and restore. The check runs anyway, so the fallback costs nothing in the normal case. Grok's Casita run: 300 of 300, the typed character landing 300 of 300, median 7 ms, no taskbar flash, also from a windowless process. When it fails, the message names the program, its process and window class in front. Before typing, the helper checks the keyboard focus is inside the session's window (a child window of another process, as a Store app's content, counts as inside).

- **Finding an element again scores, never takes the first fit** (open item 2, 12:24). Wherever PlayBlocks finds an element again (a redraw during `every`, a re-render between finding and acting, identity replay), every candidate is scored with the signature clues (the group and item rules: IDs inside the item, the whole set compared together, the count as a clue). One is taken only when it clearly beats the runner-up; a single exact match still wins outright; with no clear winner the step stops and says so.
- **The browser snapshot's base** (open item 3, 12:24): DevTools' DOMSnapshot on ordinary pages, PlayBlocks' viewport walker on huge ones.
- **A Pega-style torture page** (Dan, 12:24): a fixture of the deeply nested, role-less, constantly re-rendering enterprise UI that Pega and similar platforms produce, built from public knowledge of such UIs (nothing proprietary), to prove re-finding, scoring and the composite against it. It also covers improper UIs in general (Dan, 12:27): two elements with the same `id` (false positives), lookalike elements in different iframes, lookalike groups, the same group nested at different depths, generated IDs that change per load, role-less divs, sections that reload under the step, busy covers and grids that redraw. Each case states the element a person means and the wrong ones a first-fit rule would take.
- **Built 2026-12-06 afternoon** (judgment calls 71 to 76 in `docs/review/judgment-calls-clean-sheet.md`):
  - Re-finding: `src/describe/refind.ts` (`chooseAgain`) scores every candidate on the signature clues: the nearest id up to the set's container, text, tag, role, name, label, link, test id, placeholder, type, the text of its row or item, and its place. An id held by several candidates (duplicate ids), or by none of them (generated ids that changed), is no clue. The only exact match wins outright; otherwise the best needs a score of 3 and a lead of 1.5. Identical lookalikes are settled by the count alone. "every" uses it (`steps/run.ts`), the held element on a big page uses the same rule in the isolated engine (`steps/pagequery.ts`), and the snapshot's replay takes a single exact match before scoring (`snapshot/identity.ts`).
  - The browser snapshot's base: `src/driver-browser/domsnap.ts` turns DevTools' DOMSnapshot into the same canonical markup the walker writes, from outside the page: boxes, paint-order hit tests, styles, live values, closed shadow roots, same-process frames, the top layer, focus, hover rules from the style sheets, and the colour behind text over a background image (DevTools' own 8 by 8 picture). Out-of-process frames are read in their own DevTools session. The walker reads pages over 30,000 DOM nodes (DevTools' own counter), browsers without DevTools, and print media (DOMSnapshot reads the screen's layout). Recipe parts `base` (`auto`, `domsnapshot`, `walker`) and `huge` set it, inherited like the rest of `composite`. Every snapshot's source list says which base and why. Refs: kept outside the page (`refOf` finds a held element's ref by its path through DevTools); the Workbench's in-page tools get them handed over (`publishRefs`).
  - The torture page: `scripts/fixtures/pega/index.html`, run by `scripts/pega-torture.ts` and `src/steps/pega.e2e.ts`: 10 of 10 (duplicate ids, generated ids, role-less divs, a list refreshed in full, a busy cover, a grid that re-sorts, lookalikes in two frames, lookalike tables, the same group at another depth, and identical buttons where the right answer is to stop). The visibility torture page is 74 of 74 on both bases.

## Decisions from the review, part 7: remote machines (locked, Dan, voice, 2026-12-06 11:00 to 12:19)


- **Open checks (not decisions):** where exactly to cut the layers for the machine server (an investigation after this batch); whether a run-wide map exists in the build today; whether one shared path selector is used everywhere.

- **Two modes on one machine.** Remote mode: the script runs on the initiator and drives the machine's lowest layer (raw drivers and capture sources) through one PlayBlocks server on the machine; element types, profiles, sentences and custom blocks stay with the script. Whole-run mode: a GitHub self-hosted runner on the machine pulls the branch or commit and runs everything there. One installer sets up both. The server checks the PlayBlocks version on connect and refuses a mismatch.
- **Access.** Internal network, its own configurable port (beside a Selenium Grid on 4444 during the move; VDIs move over gradually, dedicated to PlayBlocks), TLS, an IP allowlist, a GitHub token checked once on connect against the allowed org or team, driver commands only, a log of who sent what, the test user's rights. A relay (machines dial out) is the fallback where no port is allowed.
- **Names.** "initiator" (the computer that starts the run; replaces "system") and "machine" (where a test executes), the same shape (name, OS and version, IP, screens, scaling, session). "machine" and "browser" are the current context; "machines" and "browsers" list everything in use, read-only and readable across the run. The control page is "Machines".
- **Desktop lease.** On the controlled machine, kept by its server and saved to a small file: taken automatically by any flow with a block that controls the desktop, refreshed by each desktop step, released at the end, expiring after an inherited time (1 hour). It records run, user and machine; anything in the same run does not wait on itself, and inside any lock coordination is the run's own (asynchronous branches and order included). A conflict waits with a warning, then fails naming the holder. A flow can force or ignore it. Across separate runs the machine's server hands out slots (how many at once, exclusive use) and the lease, in one queue.
- **Desktop detection.** A scan only warns ("may touch a desktop app through a called flow"); a test that reaches a desktop step on a machine with no desktop reserved fails fast, saying how to mark it.
- **Priority.** A number on a test's top block, inherited: higher starts first among the tests that run.
- **Maps.** The global map mirrors the project's folders, read-only for the run (copy to change). A hard error, at load and before a push, when names in one parent clash after dropping extensions and ignoring case, spaces and punctuation (a file and a folder too). One selector for every path into it. The cross-test map is read-write, held by the initiator (reached over the existing connection in whole-run mode), with the usual key kinds (unique, constant, arrays, rolling windows) plus one new kind everywhere: an ordered linked map whose entries are keyed by who wrote them by default, read as the last, all, or by key. A block waits until a value is set, with a timeout naming the missing value. The dashboard is never read by test logic.
- **Benching.** Three machine problems in a row (failed connections, browsers that do not start, hung desktop steps; not ordinary test failures; plain timeouts only when repeated across tests on that machine) take a machine out of rotation, an inherited setting; shown on the Machines page with a button to put it back; a machine can also be paused centrally or locally (reachable, takes no new tests). Load balancing with a minimum per machine and requirements such as "Windows 11 with Edge".
- **Heavy files.** Not optimized until measured (Dan, 11:54).
- Research: `docs/research/remote-machines.md` (its four questions are answered above).
- **Built 2026-12-06 evening** (judgment calls 126 to 151 in `docs/review/judgment-calls-clean-sheet.md`; report `docs/review/build-2026-12-06-remote-machines.md`):
  - The open checks (written up in the research file): the cut is the desktop backend (`UiaBackend`), the graft's launch side and Playwright's server; a run-wide map existed (the run store) for one computer; one path selector did not exist (several places split on dots).
  - `src/remote` (library module): the machine server (`playblocks machine.serve`: port 4460, TLS with a pinned self-signed certificate or the organisation's, the allowlist before TLS, the GitHub org or team check once per connection and cached, the version check, driver commands only, `log.jsonl` of who sent what, run as the test user), the client and its TLS tunnels for Playwright and an app's DevTools port, the relay (`machine.relay`), the queue of slots and the desktop lease (saved, refreshed by desktop steps, 1 hour, run-aware, force and ignore, a Selenium Grid's sessions counting as taken), benching and load balancing, the installer and the whole-run workflow (`machine.install`), `machine.status|pause|resume|log`.
  - In tests (`src/steps/remote.ts`): settings `machines`, `runOn`, `desktop`, `desktopLease`, `priority`, `exclusive`, `bench`; browsers on the machine through its Playwright server, apps through its backend; the slot and lease per test; the desktop scan (`desktop.scan`) and the fail-fast; `$INITIATOR` (`$SYSTEM` its alias), `$MACHINE`, `$MACHINES`; the `machines` health check; `machines.list|add|remove|pause|resume|bench|unbench|pick|run`.
  - Maps: the tree's names compare without extension, case, spaces and punctuation, checked at load and by `data.names` (pre-push hook); `selectPath` and `selectTreePath` are the one selector; the ordered linked map in every read-write map; the run map reached through the machine in whole-run mode; `wait until the value "x" is set`.
  - The Machines page (Workbench toolbar), the "Remote machines" settings group.
  - Attended: real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner.

## Composite snapshots

- Obscured content (2026-12-04): before a capture, DevTools hands every closed shadow root (and those in frames) to the capture, which walks them like open ones and marks what is inside; frames inside closed roots are stitched. Text drawn on a canvas is noted as it is drawn and appears as `pb-canvas-text` children with boxes. When a step cannot find its element the ordinary way, it looks there, and acts through element handles or at the drawn text's position. Chromium only for closed roots.

The composite snapshot is the shared foundation that every target maps into, so one query language and one human view work on browser pages and desktop apps alike. The snapshot engine is its own module. It does not depend on Playwright or on any driver, and it can be tested entirely offline from fixture files.

### One canonical tree

- A browser page becomes canonical HTML serialized from the captured DOM, one document per frame, including shadow roots and iframes. It is not the page's own `outerHTML`.
- A desktop window's accessibility tree (Windows UI Automation first, macOS and Linux later) is converted into HTML-like markup. Roles become tags (a button becomes `<button>`, a text field becomes `<input type="text">`), an AutomationId becomes `id`, states such as checked, expanded, and disabled become attributes, and the native accessibility path is kept as an attribute.
- Each snapshot fuses several sources captured together: structure, layout boxes, paint order when available, accessibility data, and a screenshot.
- The canonical tree is the only stored tree. The flat node list, indexes, and pre-map are pure projections of it: the same input always produces the same output.

### Pre-map

Built once at capture so later queries are fast:

- sections and their titles
- labels, and which label belongs to which control, scored on distance, alignment, role, and text
- foreground and background colors and contrast
- indexes by role, name, text, id, and section

### Human view: two levels

Human mode is a view over the same tree, computed only from captured state and geometry. Computing it never scrolls, clicks, expands, or resizes anything.

1. **Visible:** what a person sees right now, across the viewport and every visible frame. An element is visible when it is inside the viewport, displayed, and not covered by something on top of it. Checks run cheapest first: inside the viewport, then a five-point hit test (center and four inset corners), then clipping, size, and text-to-background contrast, and OCR only as a last resort.
2. **Reachable:** what a person could bring into view without leaving the page, by scrolling the page or a scrollable area, opening a dropdown, expanding a collapsed section, or resizing or zooming the window. Each reachable element carries how to reveal it: the ordered human actions needed, such as scroll this container down, or expand this section.

3. **Under the hood (full view only):** everything a person can never see or reach by scrolling, expanding, or resizing: hidden inputs, `display:none` content, attributes, scripts, metadata, and other page source. It is never part of human mode.

Full view includes all three levels. Snapshots label every node with its level, so agents and humans can always tell the levels apart.

- Queries default to the visible level in human mode. A reachable element is reported with its reveal actions instead of being treated as missing.
- A `reveal` operation performs those reveal actions the way a person would (scroll, expand, open, resize) and then confirms the element is visible. It is human tier. Reusable steps use it automatically before acting on an element that is reachable but not visible, so scrolling and screen-size differences do not break tests.
- Agents see both levels, so they can tell "not on screen yet" apart from "not on this page".
- Changing the viewport through emulation (for example CDP device metrics) is control tier. Resizing or zooming the window the way a person would is human tier.

### Finding an element again

Built 2026-12-05 (composite rebuild C9, Dan's lock). Each node's identity keeps its ways to be found and a fingerprint (role, tag, name, text, ids, native path, box, section, structural path, whether it was on screen). Replay:

1. an exact, unique, stable hit: `id`, test id, AutomationId (`attr`), or the native desktop accessibility path (`native`);
2. otherwise every node that shares something identifying (`identifies`: a similar name or text, an equal id or native path, or the same role at the same place and tree position; never a hidden copy of an element that was on screen) is scored on the fingerprint's weighted features (`scoreNode`), and the best is the element when it scores at least `SCORE_MIN` and leads the next by `SCORE_MARGIN`; a near tie is reported as "could be either of two elements", never guessed (`scored`, with score and margin);
3. identities saved before scoring replay their strategies in order, first unique hit.

The corpus (`scripts/composite-metrics.ts`) measures it on changed copies (renamed, shifted, ids gone, both, and removed, where "not found" is right): first hit found 197 of 204 right with 7 wrong; scoring finds all 255 right.

### Offline queries and OCR

- A saved snapshot can be queried without a live browser or app. Run records can include snapshots that stay queryable later.
- CSS, XPath, role, and text queries run on the canonical tree, including desktop markup, through a small permissively licensed DOM library.
- OCR is an optional plugin for images and icons. It is gated by the human view and cached by image hash.

Dropped from pickleball: dual v1/v2 schema support, multiple coordinate-space fields (one box plus the frame of reference is enough), the Java XPath and CSS engines, and a built-in OCR runtime.

### The rebuild (Dan, 2026-12-05, locked)

Build order and steps in `docs/plan.md`, "Composite rebuild". The decisions:

- Layers stay separate and are joined explicitly: native ids, one recorded frame of reference per snapshot (viewport, scroll, pixel ratio, window origin, monitor scale, capture times), nested frames as offset and scale to their parent, and explicit orders (paint order, reading order).
- Drivers emit source records; one merge engine in `src/snapshot` merges them, runs classifiers once, and writes provenance (`from`, `suspect` with a numeric residual, `cut`, `sources[]` with timing and budgets).
- Source precedence lives in one per-field policy table. A disagreement is kept as alternatives with their sources in full view and run records, and as a short reason in human view. Sources derived from each other do not confirm each other.
- Structure owns the nodes. Pixels and OCR fill holes and cross-check; they never rebuild hierarchy.
- A node found only by pixels or OCR counts as found in human mode, marked `from: pixels`, acted on by position with a hit test and a fresh look afterwards.
- A reduced snapshot tries pixels and OCR first, then fails with the named reason.
- "Pixels agree" is part of human-mode visibility, computed lazily for nodes a step acts on or checks.
- The frozen page, screen blocks, picture queries, masked screenshots, the closed-root and canvas-text stand-ins, the tense change log, the watch stream and the human view are views or exports of one capture. A frozen page is also a snapshot (2026-12-05, deep test): it keeps boxes and the window's size, and the snapshot commands read a `.page.gz` as a snapshot file.
- Finding an element again changes from first hit to scoring: exact unique stable hits first, then a weighted score with a margin (built; see "Finding an element again").
- OCR is a plugin, OS engines first. Embedded web content in launched Electron and WebView2 apps is grafted in through a local DevTools port.
- Provenance shows in agent and full views and as colours in the Workbench overlay, not in the default human view.
- Test authors get an override layer for bad trees, as data files next to `*.selectors.yaml` (built): an `overrides:` list in a selectors file, each with `find` (a query) or `at` (x, y, w, h), and `role`, `name` or `value`, optionally `where` (text in the window title or URL). Laid on every snapshot through the merge engine as the source `override`, first in the policy table; never suspect, and the replaced values stay as alternatives.

  ```yaml
  overrides:
    - where: Character Map
      find: 'css=[automationid="108"]'
      role: grid
      name: Characters
    - at: [28, 253, 90, 23]
      role: button
      name: Save
  ```
- Licences: BlueOak-1.0.0 stays allowed as AGENTS.md says; caches are still hand-written to keep dependencies few.

### Relationship to finished tests

Finished Playwright tests use Playwright's own locators for speed. The snapshot engine powers agents, the Workbench, desktop steps, the `reveal` behavior, and snapshots stored in run records.

## Run records

- A launch is one invocation of a test run. Each test attempt in a launch produces one run record.
- Local layout: `playblocks-results/<launchId>/launch.json` (commit, uncommitted changes as a Git diff, versions, merged config) and one folder per test attempt (the spec text as it ran, an event log, attachments, and a link to the Playwright trace).
- The event log holds steps (sentence, parsed plan, status, time), logs, entity usages, and errors (with scope: universal, environmental, or entity-specific).
- A PlayBlocks reporter writes records automatically. Consumers add no code.
- Retention (Dan, 2026-12-05, locked): local records are pruned at the start of each run, oldest first, past 3 days or 2 GB, whichever comes first (master-block settings `keepRunsDays`, `keepRunsSize`). The newest run and pinned runs are kept.
- Records are immutable. A record can be opened as a report, rerun (check out the commit, apply the diff, run that test), branched into a new spec version linked to its parent, or exported as one zip.
- Business entities are recorded with one call or step and link automatically to the current launch, test, and step.

Dropped from pickleball: the rolling 100-change history, and database copies of every project file.

## Index and dashboard

- A query index is built from records and can always be rebuilt.
- The dashboard is one static web app. The same build runs locally and on GitHub Pages, and it can be published from CI.
- The dashboard loads the index in the browser and queries it with SQLite compiled for the browser. It filters by tag, entity, error, run, launch, time range, and commit.
- Views: a live, rewindable timeline and a list, sharing the same filters; Services (Phase 59); Entities (each business entity with how often its runs failed, and everything linked to it: tests, runs, steps, other entities in the same runs, calls, errors); Trials (agents' field trials).
- One search, one module (`src/dashboard/site/search.js`, plain JavaScript that runs in the browser and in Node and only builds SQL): `dashboard query` and the search box use the same file. Keys: status, test, tag, entity, kind, steptag, error, scope, log, launch, commit, run, version, since, from, to; `-key:value` is NOT of the same condition; plain words search the title, file and title path. Tests run every search on node:sqlite and sql.js and compare.
- Versions: each launch keeps its Node, Playwright and PlayBlocks versions; an app's own version is read where its definition says (`version:` with `meta`, `text`, `url` and `pattern`, or written down) once per test, and kept as run metadata.
- Links: a run's parent, reruns and launch are links when the index has them. On the timeline, clicking a run picks it: it opens into its steps (bars as wide as the time taken), what it links to lights up with why (parent, rerun, shared entity), the rest dims; the details open along the bottom. A trace opens directly when the hub serves the dashboard, and is a copyable command elsewhere.
- No server for now. A server can be added later on the same code if it is ever needed.
- Publishing (Dan, 2026-12-05 01:59, locked; built 2026-12-05): a publish block sends the built dashboard to a target: a repository's GitHub Pages, or a plain folder for any static host. Off until switched on, so nothing is published by accident. The token is read by name from a local secret (an environment variable, or a file Git ignores), never written into the project; in GitHub Actions the run's own token is enough for the same repository. Published pages are public unless the host says otherwise. There is never a default target, not even the project's own GitHub Pages: consumer projects use PlayBlocks, so the target is always named explicitly, and without one publishing stays off (Dan, voice, 2026-12-05 10:18). Publishing at any level (Dan, voice, 2026-12-05 10:20 to 10:27, locked; to build): the publish block sits at the start of what it covers and follows the one inheritance: on the master block it covers the whole run; on a test, a flow, a step and its nested steps, or a single step, it covers that. When the covered part finishes, its results are published: not live. Each publish adds to what the target already holds (a run's results join the shared feed, trimmed by the retention limits), never replacing what other machines or runs sent. The same block works locally and in GitHub Actions; targets are a GitHub Pages repository or a folder. Run records are always kept locally, whether or not anything is published: they are the source of truth that the dashboard and every publish are built from, and the retention settings already decide how long they stay, so there is no separate toggle for the local copy. Live reporting (results sent to an always-on dashboard server, such as one on a VDI, as they happen) is a separate reporting block, for later. The local dashboard (Dan, voice, 10:27 to 10:28, locked; to build): publishing to the local dashboard is a setting of the launch block. Its Workbench layer turns it on, so runs started from the Workbench update the local dashboard by default; a plain run (`npx playwright test`, CI) leaves it off unless its environment layer turns it on with a `PLAYBLOCKS_` variable, like any other setting set for one run. Blocks are C-shaped logically (Dan, voice, 10:30, locked): settings sit in a block's header, and what runs when the block finishes (the publish block) shows in a footer, only when there is something to run, so a block without end actions keeps its compact look. Built 2026-12-05: the `publish` and `localDashboard` settings, the reporter publishing through the `playblocks` command once a record is written, the additive `dashboard publish`, and the footer. Like any block, it can be switched off and left in place with its settings (the Workbench's existing switch-off, saved as `skip`). Workflows as blocks (GitHub Actions jobs) are parked for later.

## Workbench

- Started with `npx playblocks workbench`, served locally, opened in a normal browser tab.
- Blockly editor. The `.spec.ts` file is the single source of truth. Specs written in the PlayBlocks shape open back into blocks. Other code is kept as a custom code block.
- Blocks show a friendly label and expand to show and edit their real code.
- A flow is a C-shaped block, like an if/else block, with a slot for its body. The body is a sequence of blocks in the same order as the code: a sub-step block, then a custom code block for any lines in between, then the next sub-step, and so on. Conditions and loops inside become their own C-shaped blocks. A step whose result is used later shows "save as" on its block.
- A flow block has three views: collapsed (one labelled block), expanded (its inner steps as full blocks with their own labels), and code (the raw source). Collapsing and code view are separate toggles on any block.
- Code that cannot be split cleanly, such as a step call buried inside a larger expression, stays as one custom code block, so nothing is lost. This rule is to be revisited once the editor exists.
- **Data blocks:** JSON, YAML, and XML values are blocks of their own with a built-in text editor. Small data can optionally be shown as a tree. The text editor stays the main view, because deeply nested data gets cluttered as blocks.
- **Block timings** (Dan, 2026-12-05 02:15, locked; built 2026-12-05): every block has read-only values: when it started and when it ended (fixed once set), how many times it has run, and, worked out when read, how long it took and how long since it ended. Any block can read them.
- **Switch pills** (Dan, 2026-12-05 02:01, locked; built 2026-12-05): a true-or-false value drawn as a switch, flipped by clicking, labelled true or false. It is an ordinary value with no special rules: it goes anywhere a value goes ("if publish is on: publish the dashboard"), and a colon passes it down to the nested blocks like any condition. Separate from switching a whole block off, which greys it and everything inside it out and skips it with its settings kept.
- **Template pills:** references such as `{{customer.name}}` are rounded, draggable value pills that drop into any slot, including inside quoted text and inside data blocks.
- **Phrase rows:** a reusable step is a horizontal row of phrase blocks snapped side by side (action, target, context, and so on) that together form one sentence. The code still holds the plain sentence string. The editor splits it into phrases using the step grammar and joins the phrases back into the sentence on save.
- Agents reach every Workbench capability through the CLI and MCP.
- Hints (2026-12-04): one registry of rules over steps in order, each a message and optionally a one-click fix; shown on the block, dismissable and switchable by kind; the same hints come back from `hints` and `parse`. Plain runs never see them.
- The master block is E-shaped (Playwright's config fixed in its top slot, PlayBlocks' settings in the header, tests and flows inside). Playwright's plain values are fields written back into `playwright.config.ts` in place; the rest is text.
- Deltas on references: `{ $delta: "<reference>", changes, use, base }` anywhere a value goes; laid on the original when used; `base` pins the original's Git commit and hash. The payload editor patches only what was touched in JSON, YAML and XML originals.

### In-page editor and recording

- The editor can also be injected as an overlay into the real page under test, so a person builds the test on the working page itself.
- **Recording:** as a person clicks and types, each action is recorded as a reusable step sentence when the grammar can describe it, and otherwise falls back to plain Playwright code using role or text locators.
- **Live steps:** writing or dropping a step in the overlay runs it on the page straight away and highlights what it found, so the person sees the result before saving.
- The overlay lives in its own isolated layer (for example a shadow root) so it does not change the page's styles or behavior. It is excluded from snapshots, from the human view, and from recording.
- Injecting the overlay is control tier and Workbench only. It never appears in finished tests.
- Agents can drive the same overlay through the CLI and MCP, so a person and an agent can build a test together on the same page.

### Human and agent collaboration

A person and any AI agent in the consumer project (any agent that can use a CLI or MCP) work together on the same page: they write tests, write automation, debug, and the agent can instruct and demonstrate. Every tool below is a registry operation, so agents reach it through the CLI and MCP and the person reaches it in the UI.

**Two-way chat**

- A chat panel injected into the page under test, or a separate small chat window when the page should stay untouched or the target is a desktop app.
- The agent can send a message, wait for the person's reply, and see whether a message was read. The person sees an unread count.
- Waiting for a person never blocks the agent's other operations.

**Questions**

- Question cards with choice buttons, or with a text field, that return the person's answer to the agent.
- A file request, where the person asks the agent to attach a file, or the agent asks the person for one.

**Pointing and guiding**

- Highlight, border, label, arrow, spotlight (dim everything else), magnifier, numbered step badges, and pinned comment cards placed on elements. Placements follow their element as the page scrolls or changes.
- A checklist card the person ticks off.
- Guided walkthroughs: the agent highlights one step at a time, the person performs it, and the agent sees that the person did it.
- Pointing: the person clicks an element to say "this one", and the agent receives that element's identity from the snapshot engine.
- Demonstration: the agent performs actions visibly, step by step, so the person can watch and learn, or the person demonstrates while recording.

**Shared control**

- A person and an agent never send input at the same time. Whoever drives takes control, and the other watches until it is handed back.
- Agents can be limited to human mode while collaborating, or given full access, using the same tagging and surface filters as everything else.

**Rules for all injected tools**

- One catalog lists every page tool with its options, and many placements can be applied in one batch call, to save agent tokens.
- All injected UI lives in its own isolated layer, is excluded from snapshots, the human view, and recording, and is control tier and Workbench only.
- Text shown to the person quotes concrete values (for example, enter "Ava" in this field).
- Desktop apps use the separate chat window first. Overlays on desktop apps come later through a transparent overlay window driven by the desktop driver.

Blocks, pills and the log view (2026-12-02 review, built in Phase 29): every slot is a pill (grey plain text, a live `[[ ]]` variable, a typed value, a reference with its layers, defaults and position, a file, a key, or the page as data), edited in one pill editor with the click-in data tree and the file selector; a changed lookup is marked and bad syntax turns a pill red. Steps are added from one searchable picker (`+`, `/`, Enter), new steps and functions are made in the builder and saved as ordinary code in `blocks/`, and the project's own code is read with Babel, never run. Shared data opens locked. The log view picks one run for the whole view, compares two runs, traces how a pill resolved, and replays a run by step or by phrase. A run step's flow opens beside it, and two files can be edited side by side. `src/workbench/README.md` lists the details.

Kept from pickleball: chat in the page or a popup, question cards, read receipts, the visual placement components, guides, checklists, a UI catalog with batch apply, and one actor driving input at a time. Dropped: separate channels and cursors per surface, and per-component special cases.

## Implementation decisions

Decisions made while building, recorded here so they stay reviewable.

### Phase 0: tooling

- TypeScript 5.9 for type checking and the build. Source imports use `.ts` extensions, Node 22.18+ runs source directly through type stripping (tests need no build or loader), and `tsc` rewrites the extensions to `.js` in `dist/`. Because of this, only erasable syntax is allowed (`erasableSyntaxOnly`): no enums, namespaces, or parameter properties. The minimum Node version is therefore 22.18.
- Biome is the linter and formatter: one dependency instead of ESLint plus plugins.
- Unit tests use Node's built-in `node:test`. No test framework dependency.
- `src/modules.json` is the module manifest: each module's side (`library` or `workbench`) and its allowed imports. `$root` is the package entry `src/index.ts`. The boundary check enforces it.
- The license check reads `package-lock.json`, which records each package's license, and checks every non-dev package.
- `package.json` is marked `"private": true` so nothing can be published by accident. Removing it is part of the future publish step that needs Dan's approval.

### Phase 1: registry and CLI

- Operation names are dotted (`config.show`); the CLI joins leading words (`playblocks config show`). Positional parameters are declared with `pos`; the last positional text parameter takes the remaining words, so sentences need no quoting.
- The availability tag is called `on` in code (`on: ['library', 'cli', 'mcp', 'gui']`).
- An operation is human-mode capable when its tags include `human` on both the input and view axes. A full surface runs such an operation in human mode unless `mode: full` is requested, so human mode stays the default.
- The error envelope adds `retry` (boolean) next to `code`, `msg`, `fix`, and `candidates`, from the stable code table.
- `where` supports `key=value`, `key!=value`, and `key~text` (case-insensitive contains), joined by commas. `next` is an offset cursor. `budget` counts reply characters; when it cuts the reply, the full items go to `.playblocks/out/<op>-<time>.json` and `trunc.file` points there.
- The CLI surface defaults to `agent` (full). `--surface agent-human` or the `PLAYBLOCKS_SURFACE` environment variable locks a caller to human mode.
- The `cli` module is on the workbench side: tests never import it.

### Phase 2: zero-setup test running

- `playblocks test` writes `.playblocks/playwright.config.mjs`, a generated wrapper that imports the project config (if any) and merges it with the defaults, with `testDir` and `outputDir` made absolute relative to the project folder. Playwright itself is run from the project's own install when present.
- `defineConfig()` stores the project's raw values on a hidden symbol, so the merge can be repeated (by the wrapper or `config show`) and still attribute each value to the right source.
- `config show` loads the project config with Node's own import (type stripping for `.ts`). A config that Node cannot load reports `E_CONFIG` with a fix.
- Failing tests make `playblocks test` return `E_ASSERT` with counts and the first line of up to five failures; the full JSON report path is in `fix`.
- End-to-end tests (`*.e2e.ts`, `npm run test:e2e`) run real Playwright in temporary folders and run in CI after the build.
- The generated wrapper matches the project's module type (`.mjs` for ES module projects, `.cjs` otherwise) and loads the project config before PlayBlocks, so a CommonJS config that requires `playblocks` never mixes with ES module imports. It loads the project's own installed `playblocks`. Relative `globalSetup`, `globalTeardown`, `snapshotDir`, and per-project `testDir`/`outputDir` are made absolute too.
- A project that uses `defineConfig` also runs with plain `npx playwright test`; PlayBlocks' CLI is never required to run finished tests.

### Phase 3: data scoping

- Run values are set with `runData.set()` in `globalSetup`, which runs in Playwright's main process. They reach workers through the `PLAYBLOCKS_RUN_DATA` environment variable (JSON), and are frozen in workers. Setup projects run inside workers, so they share data through files or storage state instead.
- The test scope is keyed by Playwright's `TestInfo`, so `data` works in plain `@playwright/test` code without the fixture. Step scopes use `AsyncLocalStorage`, so the innermost scope follows async code without passing a context around.
- `data.set` writes to the innermost scope. Explicit scopes are `data.step`, `data.test`, `data.worker`, `data.run`. Keys are plain names; paths are for reading.
- `flow(name, fn, { defaults, box, kind, tags })` returns a function that takes one map of named values and runs `fn` as one `test.step` with its own sealed scope; `fn` gets the merged values plus `parent`. The return value passes through unchanged.
- Test files may import any module's `index.ts` without declaring the dependency; production code may not.
- End-to-end projects get a copy of the built package inside `node_modules` (not a link), so Playwright treats it like a real install.

### Phase 4: templating

- Lookup order for a plain reference: the explicit `values` object (when its first key matches), then the data scopes.
- `file:` takes `path#json.path`; `.json` files are parsed, other files are text.
- `secret:name` asks registered secret providers first, then `PLAYBLOCKS_SECRET_<NAME>` (camelCase becomes SNAKE_CASE, so `apiKey` reads `PLAYBLOCKS_SECRET_API_KEY`), then the environment variable `name` itself.
- Masking is value based: every secret or `mask`ed value resolved in a process is remembered, and `maskText`/`maskDeep` replace it wherever it appears (logs, records, request captures). Values shorter than 3 characters are not tracked, to avoid masking everything.
- `config:` defaults to the running test's config with the project's `use` options under `use`.
- A small tag function `` t`...` `` resolves a template inline.

### Phase 5: run records

- Split into two modules: `records` (library side: worker events and the reporter) and `record-tools` (workbench side: list, open, query, rerun, branch, export). Tests only load the small library part.
- Workers and the reporter share no channel: workers append JSON lines to `<project outputDir>/.playblocks-events/<testId>-<retry>.jsonl` and the reporter reads that file when the attempt ends.
- Kept steps are Playwright `test.step` steps and failed `expect` steps, with their nesting path (`outer > inner`). Fixture, hook, and API steps are left to the Playwright trace, which the record links to.
- Record ids are `<launchId>/<test-slug>-<testId prefix>-r<retry>`; CLI commands accept any unique fragment and return `E_AMBIGUOUS` with candidates otherwise.
- Masking in the reporter: `PLAYBLOCKS_SECRET_*` values directly, plus tokens whose SHA-256 prefix matches a hash a worker reported when it resolved a secret. Text attachments (such as Playwright's error context) are masked when copied. Images are copied as is.
- `records rerun` makes a temporary Git worktree at the recorded commit, applies `changes.diff` (tracked and untracked changes), links the project's `node_modules`, runs the one test (`--grep` on its title), and writes the new records into the original results folder with `rerunOf` set. The worktree is removed afterwards unless `--keep`: links inside it are removed first (never their targets, since Git for Windows deletes through junctions), and the worktree stays when a link cannot be removed. `records rerun-cleanup <worktree>` removes a kept worktree the same way and accepts only registered `pb-rerun-*` worktrees in the temp folder.
- Relative paths in records (test file, its title path entry, error locations, trace, attachments, project `testDir`) are stored with `/` on every OS; readers convert the `\` of older Windows records. Absolute paths (`rootDir`, `cwd`, `git.root`) stay native.
- `records branch` writes the spec as it ran to a new file whose first line is `// playblocks-branch-of: <record id>`; records of that file carry `parent`.
- `records export` writes `playblocks-results/exports/<name>.zip` with a small built-in zip writer (deflate from `node:zlib`).
- Consumers who do not use `defineConfig` can add the reporter manually: `reporter: [['list'], ['playblocks/reporter']]`.

### Phase 5b: service calls

- Declarative call definitions are JSON (`calls/<name>.call.json`), not YAML, to avoid a parser dependency. TypeScript definitions use `defineCall()`, and may provide a `run` function.
- The first database adapter is SQLite through Node's built-in `node:sqlite` (no install). PostgreSQL, SQL Server, Oracle, and MySQL adapters are left to optional packages registered with `registerAdapter()`; the interface is `{ protocol, effect(req), send(req, opts) }`.
- The protocol is inferred when not given: `sql` means `sqlite`, `action` means `soap`, otherwise `http`.
- SOAP responses are parsed with a small built-in XML reader (local names, `@attr`, arrays for repeats). The response `body` is the SOAP Body content; a Fault sets `error`.
- HTTP connection failures are results too (`status: 0`, `error`), like 4xx/5xx.
- The response is saved into the caller's scope (not the call's own step scope), under `saveAs` or the call name.
- Each definition's effect (`read` for GET/HEAD/OPTIONS, SELECT/WITH/PRAGMA, and SOAP actions starting with get/find/list/search/query/read) is shown by `calls list`. The single `call` operation is tagged `write`, and `--read-only` refuses definitions that write, so an agent can explore safely.

### Phase 6: snapshot engine

- The element-description grammar lives in its own `describe` module so the snapshot engine (agents, desktop) and reusable steps share one grammar without depending on each other.
- `snapshot` is a library-side module (so finished desktop tests can use it) that is only loaded when used; it depends on `registry`, `describe`, and `linkedom` (ISC).
- Capture data lives in the canonical markup as attributes: `data-pb-id` (ref), `data-pb-box` (`x,y,w,h` in viewport pixels at capture), `data-pb-display="none"`, `data-pb-hidden="1"` (visibility hidden or zero opacity), `data-pb-hit` (how many of the five hit-test points landed on the element) and `data-pb-cover` (ref of what covers it), `data-pb-ov` and `data-pb-scroll` (`scrollLeft,scrollTop,scrollWidth,scrollHeight,clientWidth,clientHeight`), `data-pb-page-scroll` on the root, `data-pb-fg`/`data-pb-bg` (`r,g,b`), `data-pb-path` (native desktop path), `data-pb-hash` (image hash), `data-pb-value`, and `data-pb-checked`. Desktop markup uses `pb-*` tags for roles HTML lacks (window, menubar, menuitem, tree, statusbar, ...).
- An element counts as visible when any part of it is inside the viewport and every clipping ancestor. Elements clipped by `overflow: hidden` cannot be brought into view by a person, so they are hidden. A covered element is reachable with a `dismiss` action only when the capture names the covering element; otherwise it is hidden.
- Text whose foreground and background contrast is below 1.05 is hidden (white on white).
- Label scoring: explicit labels score 1. Otherwise nearby text scores on distance (within 250 px), alignment (same row to the left, or above with aligned left edges), a trailing colon, and the element kind; without geometry, document order within 6 nodes. A score of 0.5 or more assigns the label, and it becomes the control's name when the control has no other name than a placeholder.
- Text matching in descriptions is exact (case-insensitive, whitespace-normalized) against the name, label, text, or value; `containing` switches to substring. Without an ordinal, `near` returns the nearest element only.
- XPath is a documented subset implemented in the module (linkedom has no XPath).
- Visual identity matches tag and text, then the nearest box within 40 px when it is clearly the closest.

### Phase 7: browser driver, agent operations, MCP

- The capture script runs in the page and keeps refs in a map on `window` under `Symbol.for('playblocks.refs')`; it never adds attributes to the live DOM. Shadow roots are flattened (slots replaced by their assigned nodes). Child frames are captured separately with their offsets and stitched inside their `<iframe>` as `<pb-frame>`/`<pb-body>`; their refs are prefixed (`f1n3`). Password values are always captured as `******`. Elements marked `data-pb-overlay` (PlayBlocks' own injected UI) are skipped, so overlays never appear in snapshots or the human view.
- A hit count is written only when at least one of the five points falls inside the viewport. A sliver at the viewport edge (under 8 px and under half the element) counts as off screen, so it gets a scroll reveal.
- Reveal steps that expand or open a target that is itself off screen are prefixed with that target's own reveal steps. `reveal` repeats up to four rounds, because expanding can push content below the fold.
- Page scrolling uses the mouse wheel with the pointer at the viewport's top-left corner, so a scroll container under the cursor does not take the scroll. `dismiss` presses Escape. `resize` sets the viewport size.
- `act` refuses non-human actions (`fill`) in human mode with `E_TIER`. If the page changed after the snapshot, `act` replays the element's identity once in a fresh snapshot before failing.
- Operations carry `host: 'session'` when they need live sessions. The CLI forwards them to a session host process (`playblocks host serve`), started on demand, listening on 127.0.0.1 with a random token in `.playblocks/host.json`, and stopping after 30 idle minutes without sessions. `host stop` asks the host to exit (`POST /stop` with the token); a recorded pid is signalled only after `/health` with the token confirms it, and a refused connection means the host is gone (its stale `host.json` is removed, nothing is signalled). MCP holds sessions in its own process. The Workbench is the session host for the CLI in its folder and answers the same token-protected `/health` and `POST /stop`, so `host stop` ends it gracefully too. An `already: true` reply says why: `not-listening`, `other-process`, or `exited`.
- The MCP server is implemented directly on JSON-RPC 2.0 over stdio (no SDK dependency). Tool names use underscores (`records_list`). Read options (`fields`, `where`, `limit`, `next`, `budget`) are accepted as extra tool arguments.
- `snap` returns a header item followed by one outline line per item, so `limit` and `budget` trim it naturally.
- Listing operations (`ops`, `run`) loads every module; any other command loads only the module that owns it. A unit test checks that every operation prefix has an owner.

### Phase 8: Windows driver

- The Windows driver talks to UI Automation through a `UiaBackend` interface. The first backend is a long-lived PowerShell process (System.Windows.Automation for the tree and patterns, `SetCursorPos`/`mouse_event` and `SendKeys` for input), chosen because it needs nothing installed on a stock Windows machine and no npm dependency. An Appium or native-helper backend can replace it without touching the driver.
- `RecordedUiaBackend` replays recorded trees (advancing to the next state after each input) and records every input call, so the driver, the converter, and the agent operations are tested on Linux. `PLAYBLOCKS_UIA_FIXTURE=<file>` selects it outside tests too.
- Converter rules: rectangles are made relative to the window, so the window is the viewport. Children of a `Collapsed` item are wrapped in a hidden container controlled by the item (`aria-expanded="false"` plus `aria-controls`), so the engine reports them as reachable with an `expand` step. Scroll patterns become scroll data (content size from the view-size percentage). Offscreen elements that still have a rectangle keep it, so the engine can compute the scroll. Password values are masked.
- Native paths use `AutomationId` when present, then `Name`, then a 1-based index among siblings of the same control type.
- The snapshot engine never lets a generated ref collide with a ref the capture wrote, and any existing ref can be used directly as a query.
- Real-Windows verification is pending: the PowerShell backend has not been run on Windows yet.

### Phase 9: dashboard

- The index is a SQLite file built with Node's `node:sqlite` (no dependency on the server side). The browser reads it with sql.js (MIT), the only new runtime dependency. The build writes to a temporary file and renames it, so a reader never sees a half-written index.
- The app is plain HTML, CSS, and JavaScript in `src/dashboard/site/` (copied to `dist/` by `scripts/copy-assets.ts`); no framework and no bundler.
- Filters live in the URL, so a filtered view can be shared as a link.
- Live updates poll `index.db` with `HEAD` and compare the `ETag` (modification time and size), which is finer than `Last-Modified`.
- Several sources (`?src=`) are queried one by one and their rows concatenated; the static server and GitHub Pages both allow cross-origin reads.
- The timeline shows up to 200 runs as lanes; the cursor hides everything after it, counts running, passed, and failed runs at that moment, and lists the latest steps before it.
- Publishing to GitHub Pages is documented as a recipe (`docs/recipes/dashboard-pages.md`) but not run, because AGENTS.md requires Dan's explicit approval to publish to GitHub and Pages must be enabled in the repository settings.

### Phase 10: Workbench

- Blockly is vendored (browser build, Apache 2.0, with its LICENSE and a NOTICE) under `src/workbench/site/vendor/blockly/` instead of installed from npm: Blockly 13 declares `jsdom` as a required peer dependency, which npm installs automatically and whose tree includes a CC0-licensed package outside the allowed list. The Workbench only needs the browser files.
- Specs are parsed with a small purpose-built scanner (strings, template literals, comments, brackets, and statement ends) instead of the TypeScript compiler, to avoid a large runtime dependency. Recognition is deliberately narrow: anything outside the PlayBlocks shape becomes a code block, so nothing is lost. Each block keeps its original text and a signature of its fields; on save, a block whose fields did not change is written from its original text, and a container whose own fields did not change keeps its original head and closing text even when its children changed.
- Top-level blocks keep file order; new top-level blocks go to the end. Blocks inside containers follow their position in the container.
- Data blocks support JSON and XML. YAML data blocks would need a YAML parser dependency, so they are left out for now.
- Flow calls (`await login({ user })`) are run blocks (below); the flow definition is the C-shaped block.
- The overlay talks to the Workbench through a Playwright binding (`window.__pbToHost`) and page evaluation, not through network calls, so it works on any origin, including HTTPS pages.
- Shared control is enforced on both sides: while the person drives, agent input operations fail with `E_STATE`; while the agent drives, the overlay holds back the person's pointer and keyboard events on the page and in every frame (the Workbench tells each frame who drives; round 9), takes back text an input method composed, and agent input is marked in every frame so it passes. What a frame records while the agent acts is the agent's own and is dropped; a field the agent typed into is not recorded when it loses focus later unless the person changed it.
- PlayBlocks' own overlay is skipped by capture and looked through by the hit test, so it never hides page elements from the human view.
- Every reader ignores PlayBlocks' layer: step locators are intersected with `:not([data-pb-overlay], [data-pb-overlay] *)`, so `pb()` sentences, text waits, and checks never match the panel. The shadow root is closed by default (decided with Dan on 2026-12-02), so neither the page's scripts nor locators can reach inside; PlayBlocks' own tests and debugging open it with `PLAYBLOCKS_OVERLAY=open` or the Workbench option `overlay: 'open'`. The step exclusion stays as a backup.
- The overlay works on strict pages: it builds its DOM with `createElement` and `textContent` (no HTML strings, so Trusted Types pages accept it) and uses an adopted stylesheet (no inline `<style>`, so a strict CSP accepts it).
- The overlay host is a manual popover in the top layer. While a modal `<dialog>` is open, the host moves inside the topmost one, so the dialog neither covers the panel nor makes it inert, and it moves back when the dialog closes.
- Placements are redrawn only when something changed (scroll, resize, target resize, DOM changes, or a cheap 250 ms check for animations), not on every frame. When a target leaves the page, the overlay reports `lost` once; the Workbench finds the element again with the snapshot engine's identity replay, or marks the placement `lost: true` (shown by `guide.place` and `guide.list`). A placement belongs to the page's document (round 9): script changing the address (pushState, a new query) keeps it; a page is its origin and path (round 10), so a reload or a new query finds it again; on a new document with another path it is kept but not drawn and `guide.list` marks it `away: true`; back on its own page it is found again by its identity. Covers and overlaps are measured after Floating UI has moved labels and comments.
- Key, input, and clipboard events typed in the panel stop at the panel, so the page's own shortcuts do not fire.
- One event inbox for agents: the Workbench logs what the person did (chat messages, answers, `guide.step`/`guide.done`, pointing, checklist ticks, recorded steps, taking control, `lost`/`found` targets) with one increasing `seq`. `events.wait --after <cursor>` returns as soon as there is something new (or, with `--until <type> [--id]`, once that event arrives, with everything before it), and returns what it has at its timeout with `timedOut: true` instead of failing. Replies carry no timestamps, to stay small.
- `ask` and `guide.walkthrough` return an id at once and report through the inbox; `--wait` keeps the old blocking behavior. `chat.wait` stays as a blocking convenience for chat only.
- Walkthrough steps name the action they expect (`click`, `type`, `select`, `check`; default `click`), and a step ends only when the person does that action on its target.
- `guide.place` and `guide.list` report, for each placement, whether it can be seen and why not (`offscreen`, `covered` with `by`, `hidden`, `gone`) and which other placements it `overlaps`. A target that cannot be found goes in a `miss` list instead of failing the batch; a target that stays covered after revealing is placed anyway and reported as covered.
- One hub per project folder: the session host, the Workbench, or an MCP server with no hub to join. It serves registry ops (`POST /invoke`), one event stream (`GET /events`, Server-Sent Events with `id: <seq>` and resume through `Last-Event-ID`, filtered by `?topics=`), and the dashboard under `/dashboard/`. Every route needs the token: the `x-pb-token` header, `?t=`, or the `pb_t` cookie (HttpOnly, SameSite=Strict) that a page opened with `?t=` receives.
- The hub's event log is one in-memory, append-only list with one `seq` for every topic: `person` (what the person did; read by `events.wait`), `gui` (Workbench state for the GUI), and `records` (new run records). Run records stay the durable log on disk; the dashboard index is a derived view rebuilt from them.
- An MCP server joins a running hub (forwarding session ops to it) or, when none runs, becomes the hub itself for as long as its client is connected, writing `host.json` so CLI calls in the folder share its sessions and removing it on exit.
- The dashboard served by the hub reloads on `records.changed` events instead of polling; hosted statically (GitHub Pages, `dashboard serve`) it polls as before.
- Keys, not paths (agreed with Dan on 2026-12-02; detailed proposal to follow): data sets, service calls, reusable flows, and selectors register under namespaced keys (`users.admin`, `orders.create`, `checkout`), found by file-naming convention anywhere in the project. Tests, `pb()` sentences, templates, and the Workbench refer to keys only. Data may be TypeScript (for types or logic) or YAML/JSON. Real code with imports stays ordinary TypeScript.
- The project library (`.playblocks/library.db`, Phase 16; on by default, `PLAYBLOCKS_LIBRARY=0` turns it off): on DoltLite each launch makes two commits, the project files at the Git commit and then the working tree, so the diff between them is exactly the uncommitted changes the launch ran with. Run records follow as commits; screenshots up to 100 KB are stored inside (by hash), larger files stay beside the library and are referenced by hash. Branches start at a launch; edits are committed on the branch and read back by checking it out. Without DoltLite the same module runs on `node:sqlite`, keeping one copy of the files per launch and no branches. `.playblocks/` and the results folder are never part of the snapshot, and Git-ignored files are skipped. `library export` zips the library with its side files into one portable file.
- Records link by keys, not text: a step's `id` is its spec file, line, and sentence hash; `def` names the `defineStep` that ran it; entities carry `use` (`read`, `write`, `mention`); every run row in the index carries its launch's commit. The index also keeps the elements `pb()` steps acted on (`targets`), so `xref` can answer "what touched this element".
- The index is updated launch by launch (a signature of each launch folder), written to a copy that replaces the file, so a reader never sees a half-written index; an index of an older schema is rebuilt.
- Dashboard: runs grouped under their launch (counts and elapsed span); a time axis with Live (follows the clock), an optional log scale for recent time, drag to pan, wheel or pinch to zoom, and shift-drag to select a range (it becomes the From/To filter); panning pauses Live. Event-type toggles (steps, errors, logs, entities) apply to the list, the timeline, and the details, and travel in the URL. The list and the timeline draw only the rows on screen. Run details are grouped as Features, Data, Artifacts, and Commit; a failed step links to the run's screenshots and the entities it touched.
- Spec round trip on Babel: `@babel/parser` (TypeScript plugin) splits a spec into statements and pairs its brackets from real tokens, so regular expressions, generics, and template literals cannot confuse it; the block shapes are still recognized from each statement's text, and the hand-written scanner remains the fallback for text Babel cannot parse (a spec being typed).
- Lit is the standard for PlayBlocks' own pages: the dashboard, the Workbench, and the chat window render their views as Lit templates into light DOM, so page styles and test selectors apply. New views use Lit too. The one exception is the overlay injected into pages under test, which builds its DOM directly, because Lit needs a Trusted Types policy that strict pages refuse.
- Vendored browser libraries: CodeMirror 6 (the Workbench's code view and text editor, with JavaScript/TypeScript, JSON, XML, and YAML modes; the text areas keep the value) and Floating UI (injected with the overlay, so labels and comments flip and shift to stay on screen). They are bundled by `scripts/vendor.ts` (esbuild) into `src/workbench/site/vendor/`, like Blockly, so finished tests and the package's runtime dependencies do not change.
- Database calls: one request shape for every database. SQL databases take `sql` and bound `params` (from `{{...}}` references); MongoDB takes `body: { collection, op, filter, doc, update, pipeline }`. Drivers (`pg`, `mysql2`, `mssql`, `oracledb`, `mongodb`) are the project's own optional packages, loaded only when used; a missing one is an `E_UNSUPPORTED` error naming the package to install.
- YAML data blocks: `const users = yaml\`...\`` (the `yaml` tag from `playblocks`) sit beside JSON and XML data blocks; the YAML may be indented with the code.
- Flow-call blocks: `await name(args)` (optionally `const x = await ...`) becomes a "run" block when `name` is a flow defined in the spec or imported from the project's own files; other calls stay code blocks. A flow's call shows one pill per key of its map (the keys read from the flow's destructured input). Unchanged calls are saved byte for byte.
- The steps grammar has a phrase table (`PHRASES`): one example of every sentence form, by verb, checked by a test that each parses. The `phrases` op returns it with the project's `defineStep` patterns, and the Workbench phrase editor offers them as "Add a phrase".
- The browser is the interface: the Workbench and the chat open as Chrome or Edge app windows (`--app`, a profile of their own), with Playwright's Chromium as the fallback, and a normal tab as the last resort. The chat window can float on top of other apps (Document Picture-in-Picture), send the agent a picture of a window or the screen (`getDisplayMedia`, with the browser's own consent prompt), and raise system notifications. Desktop highlight boxes over other apps still need the native helper.
- Generated pages: an agent publishes a one-off page through the hub (`page.publish`). It is served sandboxed, so it has an opaque origin and no cookies, with its own page token and a CSP that lets it connect only to `/invoke` and `/events`. Its token reaches only the ops it declared at publish time (by default `chat.person`, `chat.answer`, `chat.seen` and `chat.questions`; `--ops` adds human-mode ops) and the event topics `person` and `page.<name>`, never `gui`; those ops run in human mode. Pages go when the hub stops or on `page.remove`.
- Sentences on any driver: the `step` op parses a sentence with the steps grammar and runs each phrase by finding its element in a fresh snapshot and acting by ref, so the same sentences drive desktop apps through the Windows driver.
- Secret fields are never recorded or captured: password inputs, `autocomplete` card, security-code, one-time-code and password fields, and fields whose name, id, label or placeholder says card number, CVV/CVC, security code, OTP/one-time code, passcode, verification code, or PIN. Recording writes `{{secret:value}}` for them and snapshots show `******`.
- Collaboration tools (chat, questions, guides, pointing, walkthroughs, demonstrations) are tagged human and control, so a human-mode agent can still collaborate; they are never available to finished tests. Injecting the overlay explicitly (`overlay.inject`) and writing specs are control tier.
- Live steps typed in the overlay find and highlight the element until reusable steps exist (Phase 11 runs the whole sentence).

### Phase 11: reusable steps

- `pb()` finds its page through PlayBlocks' `test`, which registers the `page` fixture for the test. Playwright creates fixtures only when something requests them, so a test that never asks for `page` (in its body or a hook) gets a clear `E_STATE` error instead of a hidden browser launch; plain `@playwright/test` code passes `{ page }` or calls `usePage(page)`.
- The mode comes from the project's `use.playblocksMode` (`human` by default), or `pb(sentence, { mode })`. Human mode types with real key presses and clicks; full mode fills values and can click elements a person cannot reach (dispatching the event).
- Element text matches case-insensitively and as a whole name (`containing` for substring), the same rule as the snapshot engine. Text fields also match by label and placeholder.
- Human-mode reveal: before acting, collapsed ancestors (a closed `details`, or an element controlled by an `aria-expanded="false"` control) are opened by clicking them, the way a person would; Playwright's own actionability handles scrolling. Content that is hidden from the accessibility tree is found with hidden elements included only to reveal it.
- Chained phrases split at `, then`, `then`, `and then`, and `and` followed by a verb, never inside quotes. `it` is the previous phrase's element.
- `ensure` is a hard check (`expect`), `verify` a soft check (`expect.soft`).
- Saved values go into the scope where `pb()` was called (not the step's own scope), and `pb()` returns them.
- `pb()` boxes its step by default, so a failure points at the sentence in the spec.
- Each run adds a `plan` event to the run record.
- Phrase rows in the Workbench are a phrase editor on step blocks (right-click → Phrases…): the grammar splits the sentence into action, value, joiner, target, and check phrases, and OK joins them back. The spec keeps the plain sentence.
- Later: steps on desktop targets (the step's context choosing the Windows driver) are not built yet; desktop automation is available through the agent operations.

### Phase 22: query language

- A standalone `select` module evaluates queries over node sets through a small `Backend` interface (`all`, `inside`, `order`, `label`, `cost`, `operand`). Backends: the snapshot (`snapshot/select.ts`, offline, agents, desktop) and live pages (`steps/pagequery.ts`).
- Live pages compile to native Playwright locators (AND is `locator.and`, OR is `locator.or`, `>>` chains) so auto-waiting, strict mode and `expect` retries keep working. NOT and colour run in a `pb=` selector engine registered with Playwright in an isolated world, built from the same role, name and colour code the snapshot uses.
- Picture operands and XPath 3 never run in the page: the page is captured (snapshot plus full-page screenshot), the query runs there, and each match walks back to an ordinary locator (unique attribute, then role and exact name, then a structural path).
- Categories can be defined by a query (`registerCategory(name, { query })` or a `categories:` map in a `*.selectors.yaml` file); roles and CSS are shorthand for a simple query. Named selectors live in `*.selectors.yaml` files or `registerSelector`.

### Phase 23: data model

- The key catalog lives in `data` and is scanned lazily per project root. Lookups fall through to it, so plain Playwright runs see file data with no setup. Two files with one key are reported when the key is used.
- Lookup layers, highest first: override, the step and its parents, test, run (worker and run scopes), finished named steps, files, then a template default. `{{ }}` can pin one layer or a custom list.
- Each scope keeps the history of each top-level key; the latest is what a plain read returns. Picks (`$all`, `$first`, `$lastNonEmpty`, ...) are JSONata functions PlayBlocks adds (Phase 31); `template/reading.ts` decides how a reference is read (literal, raw expression or path), and `template/expr.ts` now only reads a source prefix's plain key.
- Named steps and flows publish their saves as a layer by name when they finish; permanent IDs are written into the spec only by `playblocks bookmark`.
- Run records keep `resolve` events (reference, layers, value) and `save` events (key, layer, value), each with its step path, and `step` events for kind, tags, names and IDs, which the dashboard index stores in `stepmeta`.
- The Workbench edits values as pills inside phrase blocks, opens file data locked (unlock writes the file through `keys.write`, which changes only differing values so YAML comments stay), shows the last run on the spec's blocks (`runs.log`), and draws a flow map (`flows.map`, Cytoscape.js, Mermaid export).

### Phase 25: reusable steps, actors, and the phrase block

- The grammar is data (`VERBS`, `CHECK_STATES`, `OPS`, `SAVE_TARGETS`); the parser reads its words from it and the writer writes canonical words, and every parsed sentence keeps its raw phrases and joiners, so an unedited phrase is written back byte for byte.
- A sentence is a phrase step if and only if the built-in grammar reads it; anything else is a project step (`defineStep`) or fails. A project pattern that also matches a built-in step is an error unless it overrides.
- Actors are written with the keyword `User` and the actor's capitalized name: `User Alice clicks the "Save" Button`, `User Mary Ann ensures ...` (Dan, 2026-12-02). A plain `User` (or `I`) is the test's own default actor. Without the keyword a capitalized first word is never an actor. Under the hood `User` is a context kind of element: it resolves through the actor registry to a profile (browser, settings, login) instead of a node on the page. An unknown name is an error that lists the known actors.
- Actors are per-test browser contexts created on first use from `actors.yaml`/`defineActor`, with logins fresh in every test by default (every test starts clean, AGENTS.md principle 15); an actor with `reuse: run` shares one login across the tests of a run, checked before each reuse, saved under the results folder and deleted when the next run starts; a lock file serializes those logins across workers. The current actor sticks for the test; `actingAs` restores the previous one.
- Dialogs are armed before the action they follow, because Playwright dismisses unhandled dialogs at once; each page keeps one dialog listener that records the message.
- The `step` op runs the same sentences on any driver through snapshots; verbs a driver cannot do are refused by name.
