# PlayBlocks build plan (draft)

Status: agreed with Dan on 2026-12-01. Phases 0 to 11 were built on 2026-12-01; see `CHANGELOG.md` and the pending items below. The roadmap for Phases 12 to 21 was added on 2026-12-02. `AGENTS.md` holds the principles and `docs/design.md` holds the design decisions.

Build bottom-up. Each phase works and is tested on its own before a later phase depends on it. Each phase ends with its tests passing in CI and a line in `CHANGELOG.md`. Before each phase starts, its scope is written out in more detail here and reviewed with Dan.

## Before building

- The build workspace must be able to install npm packages.

## Phase 0: Repository foundation

- `package.json` for the `playblocks` package, TypeScript, ES modules, Node 22 or later.
- `@playwright/test` as a peer dependency with a supported range.
- Apache 2.0 `LICENSE`.
- Module layout under `src/<module>/`, each with `index.ts`, CLI commands, tests, and a README.
- Checks: type check, lint, unit tests, module boundary check, dependency license check.
- GitHub Actions workflow that runs every check on each push.

Done when: an empty module passes every check in CI, and a deliberate boundary or license violation fails it.

### Phase 0 detailed scope

- Tooling: TypeScript 5.9 (type check and build), Biome (lint and format, one dependency), Node's built-in test runner. Source files import each other with `.ts` extensions; Node 22 runs them directly through type stripping, and the build rewrites the extensions to `.js` in `dist/`. Only erasable TypeScript syntax is allowed (no enums, no parameter properties).
- `src/modules.json` lists every module with its side (`library` or `workbench`) and the modules it may import.
- `scripts/check-boundaries.ts` fails when a file imports another module's internals instead of its `index.ts`, when a module imports a module it has not declared, when a library module imports a workbench module, or when declared dependencies form a cycle.
- `scripts/check-licenses.ts` walks the installed production dependency tree and fails on any license outside MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, or a combination of those.
- Both checkers have unit tests that run them against fixture trees with a deliberate violation and expect failure.
- The first module, `registry`, starts empty with `index.ts`, `README.md`, and a test.
- `npm run check` runs every check. A GitHub Actions workflow runs it on every push and pull request on Node 22 and 24.

## Phase 1: Operation registry and CLI

- The registry: each operation is defined once with its schema and tags.
- The reply envelope and stable error codes.
- Surface filters (agent, human mode, library, CLI, MCP, GUI).
- The `playblocks` command: list operations with their tags, run an operation, `doctor`.

Done when: filter tests show each surface gets exactly the right operations, and every CLI reply matches the envelope.

### Phase 1 detailed scope

- `registry` module (library side, no dependencies): `defineOp`, `Registry`, a small parameter schema with validation (string, number, boolean, json, string list, enum), the reply envelope, `PbError` with the stable error code table (each code marked retryable or not), and `invoke`, which validates input, applies the caller's mode, times the call, and wraps the result or error in the envelope.
- Generic read options handled once in `invoke` for every read operation: `fields`, `where` (`key=value`, `key!=value`, `key~text`, joined with `,`), `limit` with a `next` cursor, and `budget` (maximum reply characters). When the budget cuts the reply, the full output is written to `.playblocks/out/` and `trunc` points to it.
- Surfaces: `surface({ availability, mode })` filters the registry. Presets: `agent` (CLI, full), `agentHuman` (CLI, human), `mcp`, `mcpHuman`, `gui`, `guiHuman`, and `library`. A human-mode surface only offers operations tagged `human` on both the input and view axes, and it rejects an explicit `mode: full` with `E_TIER`.
- `cli` module (workbench side): the `playblocks` command. Operation `a.b` is called as `playblocks a b`. Flags map to parameters; declared positional parameters can be passed without a flag. Global flags: `--mode`, `--verbose`, `--pretty`, `--fields`, `--where`, `--limit`, `--next`, `--budget`. Output is one compact JSON envelope line by default. Modules are loaded lazily from a catalog, so listing operations does not load heavy parts.
- Operations in this phase: `ops` (list operations with compact tags, filterable by surface), `run <op> --input <json>`, and `doctor` (Node version, Playwright installed and in the supported range, a usable browser, writable working directory).

## Phase 2: Zero-setup test running

- Default configuration inside the Library.
- `playblocks test` runs Playwright with the defaults when the project has no config, and with the merged config when it does.
- `playblocks config show` prints the merged configuration and where each value came from.

Done when: a fresh folder with only one spec file runs green, and a project setting overrides a default.

### Phase 2 detailed scope

- `config` module (library side): the default Playwright configuration, browser detection (Chrome, then Edge, then a downloaded Chromium), `defineConfig(project)` for a one-line `playwright.config.ts`, deep merge (objects merge, arrays and scalars replace), and a flattened view of every value with its source (`default`, `env`, or the project config file).
- `playblocks test [files...]`: finds `playwright.config.{ts,mts,js,mjs,cjs}` in the working directory, writes a small wrapper config under `.playblocks/` that merges the defaults with the project config (or uses the defaults alone), and runs the project's own Playwright (falling back to the PlayBlocks default). It adds a JSON reporter to a file and returns a compact summary (counts, duration, first line of each failure). `--stream` shows Playwright's own output live; it is on by default in an interactive terminal. Flags: `--grep`, `--project`, `--headed`, `--workers`.
- `playblocks config show`: the merged configuration as `{ key, value, source }` items, filterable with the usual read options.
- `PLAYBLOCKS_CHANNEL` overrides the browser channel from the environment.
- Tests: unit tests for merge and sources; an end-to-end test (`npm run test:e2e`, run in CI) where a temporary folder with only one spec file runs green, and another where a project config overrides a default.

## Phase 3: Data scoping

- Step, test, worker, and run scopes with innermost-first lookup.
- Components: named functions run as nested Playwright steps, optionally boxed, with step-scoped data.
- `test` and `expect` exported from `playblocks` with the data fixture.

Done when: tests cover parent and child step visibility, parallel workers, and read-only run values.

### Phase 3 detailed scope

- `data` module (library side): `Scope` (values, parent, read-only flag) with innermost-first lookup and dotted paths (`customer.address.city`, `orders[0].id`).
- Run scope: set with `runData.set()` in Playwright's `globalSetup` (main process). The values travel to workers through the `PLAYBLOCKS_RUN_DATA` environment variable and are read-only in workers (`E_STATE`).
- Worker scope: one per worker process. Test scope: one per test, found from `test.info()`, so plain `@playwright/test` code can use the module without the fixture. Step scope: `step(title, fn, { box })` wraps `test.step` and runs `fn` in a child scope tracked with `AsyncLocalStorage`. Outside a Playwright test, `step` just runs the function in a child scope (useful for unit tests and tools).
- `data` handle: `get`, `set` (current innermost scope), `has`, `require` (`E_NOT_FOUND` with candidates), `all` (merged view), and explicit `data.step`, `data.test`, `data.worker`, `data.run`.
- `component(name, fn, { box })`: a named function that runs as one step with its own scope; values stay inside unless returned or saved with `data.test.set`.
- `test` and `expect` exported from `playblocks`, extending Playwright's with a `data` fixture.
- Tests: unit tests for scope rules; an end-to-end suite with two parallel workers covering step visibility, worker isolation, components, and read-only run values. End-to-end projects link the built package, so `npm run test:e2e` builds first.

## Phase 4: Templating

- `{{...}}` references: paths, indexes, source prefixes, nested references, filters, defaults, and masking.
- `playblocks resolve` for testing templates from the CLI.

Done when: tests cover each feature, JSON and XML bodies, missing-reference errors, and masked output.

### Phase 4 detailed scope

- `template` module (library side, uses `data` for lookups): a small scanner (no regex-only parsing) for `{{ ref | filter | filter(args) }}` with nesting and `\{{` escapes.
- References: data paths with indexes (current scope, innermost first, or an explicit `values` object), and source prefixes `env:`, `config:` (the running test's config and project `use`, or a supplied object), `file:path#json.path` (JSON files parsed, other files as text, relative to the working directory), `secret:` (registered secret providers, then `PLAYBLOCKS_SECRET_<NAME>`, then the environment variable itself), and `entity:` (a pluggable source that run records fill in Phase 5). Projects can register more sources.
- Filters: `json`, `text`, `default(...)`, `mask`, `upper`, `lower`, `trim`.
- A template that is exactly one reference keeps the value's type; otherwise every part becomes text (objects as JSON).
- Missing references raise `E_TEMPLATE` naming the reference, with nearby keys as candidates.
- Masking: every resolved secret and `mask`ed value is remembered for the process, and `maskText()` replaces them with `******`. `resolve(..., { display: true })` returns the masked form for logs. Records and dashboards use `maskText`.
- `resolveDeep` walks objects and arrays (for JSON bodies). XML and HTML bodies are plain text and need no escaping.
- `playblocks resolve "<template>" [--values <json>]` prints the masked result.

## Phase 5: Reporter and run records

- The PlayBlocks reporter writes launch and test records automatically.
- Entity recording and error scopes.
- Commands to list, open, rerun, branch, and export records.

Done when: a sample suite produces records, and one record reruns the same test at the same commit.

### Phase 5 detailed scope

- `records` module (library side). Worker side: `entity(kind, id, attrs?)`, `log(message)`, `recordError(error, scope)`, and `recordEvent(event)` append JSON lines to a per-attempt event file under the project's output folder (`.playblocks-events/<testId>-<retry>.jsonl`). Each event carries the current step path from the data scopes, so entities link to launch, test, and step automatically.
- Reporter (`playblocks/reporter`, on by default through the config defaults): at the start of a launch writes `playblocks-results/<launchId>/launch.json` (commit, branch, uncommitted changes as `changes.diff` including untracked files, Node/Playwright/PlayBlocks versions, the merged config) and snapshots every spec file's text. At each test attempt's end writes one record folder: `record.json` (test identity, status, timing, steps with their nesting, errors with scope, entities, logs, attachments), `spec.ts` (the spec as it ran), copied screenshots, and a relative link to the Playwright trace. At the end it finalizes `launch.json` with counts.
- Error scopes: `environmental` (network, server, and browser-launch failures), `entity` (message mentions a recorded entity id), else `universal`; `recordError` can set the scope explicitly.
- Secrets: values from `PLAYBLOCKS_SECRET_*` are masked by the reporter directly; secrets resolved inside workers are reported as hashes, and the reporter masks any matching token. Records never hold secrets in clear text.
- Ops: `records list`, `records open <id> [--html]` (compact summary, or a self-contained HTML report), `records entities`, `records errors`, `records rerun <id>` (Git worktree at the recorded commit, applies the recorded diff, runs that one test; the new record links back with `rerunOf`), `records branch <id> --name <file>` (writes the spec as it ran to a new spec file whose records link to the parent), and `records export <id|launchId>` (one zip, written with Node's zlib, no dependency).
- Tests: unit tests for scoping of errors, masking, zip, and store queries; an end-to-end suite in a temporary Git repository that produces records with entities, steps, and errors, then reruns one record at the recorded commit with an uncommitted change applied.

## Phase 5b: Service calls

- The call module with one request and response shape and the adapter interface.
- REST adapter on Playwright's request client, SOAP over HTTP with XML parsing, and a first database adapter (others follow as optional installs).
- Declarative call definitions with `{{...}}` templates, the `call(...)` function, and responses saved into the data scope.
- Request and response capture in run records, with masking and size limits.
- `playblocks call <name>` to run a call from the CLI.

Done when: tests cover REST, SOAP, and database calls against local test services, error responses as results, bound SQL parameters, and masked records.

### Phase 5b detailed scope

- `calls` module (library side; no UI or driver dependency). One request shape (`protocol`, `endpoint`, `method`, `headers`, `query`, `cookies`, `body`, `timeout`, `action` for SOAP, `sql` and `params` for databases) and one response shape (`status`, `headers`, `body`, `rows`, `rowCount`, `error`, `ms`).
- Adapters behind one interface (`registerAdapter`): `http` (Playwright's `APIRequestContext`; pass `page.request` or a test's `request` to share cookies and login), `soap` (HTTP with an envelope and `SOAPAction`, response parsed by a small built-in XML reader), and `sqlite` (Node's built-in `node:sqlite`, no dependency). Other databases are optional adapters registered by the project.
- Call definitions: declarative `calls/<name>.call.json` files (folder overridable with `PLAYBLOCKS_CALLS_DIR`) with `{{...}}` templates, optional `expect.status`, and parameter defaults; `defineCall()` for TypeScript definitions, including functions.
- `call(nameOrRequest, params?, options?)`: resolves templates (parameters first, then data scopes), runs inside a `call <name>` step, saves the response into the current data scope under the call's name, and returns it. HTTP 4xx/5xx and database errors are results unless the definition declares an expected status.
- SQL templates always become bound `?` parameters.
- Records: each call adds a `call` event with request, response, and time. Secrets and the `authorization`, `cookie`, `set-cookie`, and `x-api-key` headers are masked; bodies over 8 KB are trimmed in the event, and the full body is attached to the test.
- Ops: `calls list` (each definition with protocol and its `read`/`write` effect) and `call <name> [--params <json>] [--read-only]`. The `call` operation is tagged `write`; `--read-only` refuses definitions that write.
- Tests against a local HTTP server (REST and SOAP) and a temporary SQLite file, plus an end-to-end Playwright run that checks the masked call capture in the record.

## Phase 6: Snapshot engine

- A standalone module with no Playwright or driver dependency.
- Canonical tree input (browser HTML and desktop HTML-like markup), with projections: node list, indexes, and pre-map (sections, labels, label-to-control scoring, colors).
- Three levels: visible, reachable (with reveal actions), and under the hood (full view only).
- CSS, XPath, role, and text queries, plus element descriptions, on the canonical tree.
- Identity lists for finding elements again.
- `playblocks snapshot query` against saved snapshot files.

Done when: fixture snapshots cover each level, reveal actions, label matching, identity replay, and desktop markup, all offline.

### Phase 6 detailed scope

- `describe` module (library side, no dependencies): the element description grammar shared by the snapshot engine and, later, reusable steps. `the 2nd "Save" Button`, `the last "View" Link in the "Orders" Table`, `the checked "Remember me" Checkbox`, `the "Email" Textbox near "Billing"`, `after`/`before`. Categories map to roles; projects can register categories.
- `snapshot` module (library side, so desktop steps can use it later; loaded only when used; depends only on `registry`, `describe`, and the `linkedom` DOM library; no Playwright, no drivers).
- Input: a snapshot file (JSON `{ kind, viewport, html, meta }`) whose canonical markup carries capture data as `data-pb-*` attributes: id, box, display state, hit-test count and covering element, scroll and overflow, colors, native desktop path, and image hash. Browser and desktop markup use the same attributes.
- Projections (pure functions of the tree): flat node list with role, accessible name, text, level, and section; indexes by role, name, text, id, and section; pre-map with sections and titles, label-to-control matching (explicit labels first, then scored on distance, alignment, role, and text), and colors with contrast.
- Levels: `visible` (inside viewport and every clipping ancestor, displayed, sized, not covered per the five-point hit test, readable contrast), `reachable` with ordered reveal actions (`scroll` a container or the page, `expand` a details or `aria-expanded` controller, `open` a select, `resize` the window, `dismiss` a covering element), and `hidden` (under the hood: full view only).
- Queries on the canonical tree: CSS (linkedom), an XPath subset (paths, `//`, `*`, `..`, indexes, `last()`, attribute and text tests, `contains`, `normalize-space`, `and`), `role=button[name="Save"]`, `text=Save` / `text="Save"`, and element descriptions. Human mode returns only visible and reachable matches; reachable ones carry their reveal actions.
- Identity: each node's ordered list (stable attribute, native path, visual fingerprint, structural path) and replay against another snapshot that reports which strategy matched; `E_STALE_REF` when nothing matches.
- Agent outline: a compact text view of interesting nodes with refs, used by agent `snap`.
- Ops: `snapshot query <file> <query> [--level]`, `snapshot outline <file>`, `snapshot node <file> <ref>`, `snapshot replay <old> <ref> <new>`, and `describe parse "<description>"`.
- Fixture snapshots (browser and desktop) for every level, reveal action, label match, and identity strategy; all tests offline.

## Phase 7: Browser driver and agent operations

- The driver interface (snapshot, find, act, wait, screenshot) and the Playwright browser driver feeding the snapshot engine.
- The `reveal` operation (scroll, expand, open, resize) as a human-tier action.
- Core agent operations: sessions (start, stop, list), open, snap, find, act, reveal, wait, screenshot, eval, cdp, network, logs.
- The MCP server as a thin surface over the registry.

Done when: an agent can open a page, snap it, find an element that starts off screen, reveal it, and act on it through both the CLI and MCP, and human-mode filtering is verified.

### Phase 7 detailed scope

- `driver` module (library side): the driver interface (`snapshot`, `find`, `act`, `wait`, `screenshot`, `close`), shared action names, and the in-page capture script that serializes the flat tree (shadow roots flattened, same-origin and cross-origin frames stitched with offsets) with all `data-pb-*` capture attributes, five-point hit tests, colors, scroll state, and current values (password values masked). Refs live in an in-page map, so capturing never changes the page's DOM.
- `driver-browser` module (library side): the Playwright driver. Human-tier actions use real mouse and keyboard input (click, double click, right click, hover, type, press, scroll with the wheel, select, check, uncheck); `fill` is control tier. Acting on a stale ref replays the element's identity in a fresh snapshot once before failing with `E_STALE_REF`.
- `agent` module (workbench side): sessions (start, stop, list), and the agent operations `open`, `snap`, `find`, `act`, `reveal`, `wait`, `screenshot`, `eval`, `cdp`, `network`, and `logs`, each tagged once. `reveal` performs the snapshot's reveal actions as a person would (wheel scroll, click to expand or open, window resize, Escape to dismiss) and confirms the element is visible. `act` reveals automatically. Snapshots are saved under `.playblocks/snapshots/` for offline queries.
- Sessions live in a session host. The CLI forwards session operations to a local host process (`playblocks host`, started on demand, bound to 127.0.0.1 with a random token stored in `.playblocks/host.json`); the MCP server and, later, the Workbench host sessions in their own process. Operations declare `host: 'session'` so every surface routes them the same way.
- `mcp` module (workbench side): `playblocks mcp [--human]`, an MCP server over stdio (JSON-RPC 2.0, no SDK dependency) whose tools are the registry filtered by the MCP surface; parameters become JSON Schema, replies are the envelope.
- End-to-end tests against a local page: through the CLI and through MCP, open, snap, find an off-screen button (reachable with reveal actions), reveal it, click it, and see the result; a human-mode MCP server lists no control operations and refuses them.

## Phase 8: Windows driver

- Windows UI Automation driver behind the same interface, as an optional install with a swappable backend.
- Desktop accessibility trees converted into the same canonical markup.

Done when: the same agent operations work on a Windows app such as Notepad.

### Phase 8 detailed scope

- `driver-windows` module (library side, no npm dependency; nothing loads unless a desktop session starts): `WindowsDriver` implements the driver interface over a swappable `UiaBackend` (tree dump, input, patterns, window resize, screenshot, launch).
- Converter from a UI Automation tree (JSON: control type, name, AutomationId, class, rectangle, enabled, offscreen, focus, toggle, expand/collapse, value, selection, scroll percentages, runtime id) into the canonical markup: control types become tags or roles, AutomationId becomes `automationid`, states become attributes, rectangles become `data-pb-box` relative to the window, scroll patterns become `data-pb-ov`/`data-pb-scroll`, and each node gets its native path (`/Window[@Name='...']/MenuBar/MenuItem[@Name='File']`) as `data-pb-path`. Password values are masked.
- Human-tier actions use real input (mouse at the element's center, keyboard, wheel); `fill` uses the Value pattern (control tier). Reveal uses the wheel, clicks to expand or open, window resize, and Escape.
- Backends: `PowerShellUiaBackend` (Windows; a long-lived PowerShell process using System.Windows.Automation and SendInput, JSON lines over stdio) and `RecordedUiaBackend` (replays recorded UI Automation fixtures and records input, for tests on any OS). Appium or a native helper can be added behind the same interface.
- Agent integration: `session start --app notepad.exe` or `--window "Untitled - Notepad"` starts a desktop session; `snap`, `find`, `act`, `reveal`, `wait`, and `screenshot` work unchanged. `PLAYBLOCKS_UIA_FIXTURE=<file>` selects the recorded backend.
- Tests: unit tests against recorded Notepad and list/tree/combo fixtures for conversion, levels and reveal, native-path identity, and every action; the agent operations run against the recorded backend through the registry.
- Real-Windows verification is **pending**: the PowerShell backend cannot be run on the Linux build machine. It must be checked on Windows with Notepad (start, snap, type, menu click, close) before the driver is called verified.

## Phase 9: Dashboard

- Index builder from records.
- Static dashboard with timeline and list views, and filters for tag, entity, error, run, launch, time range, and commit.
- `playblocks dashboard` serves it locally. A CI recipe publishes it to GitHub Pages.

Done when: the same build shows local records and a published GitHub Pages site.

### Phase 9 detailed scope

- `dashboard` module (workbench side). Index builder: reads every launch and record and writes one SQLite file (`index.db`, built with Node's `node:sqlite`) with tables for launches, runs, steps, entities, errors, logs, calls, and tags. The index is always rebuildable from records.
- One static web app (plain HTML and JavaScript, no framework) that loads `index.db` in the browser with sql.js (MIT, SQLite compiled to WebAssembly). Filters: tag, entity, error (scope and text), run, launch, time range, commit, status, and text. Views: a list with a detail panel (steps, errors, entities, logs, calls), and a rewindable timeline (lanes per test, a time cursor with play, events up to the cursor). Extra sources can be added with `?src=<url of another index.db>`, so a local dashboard can also read a shared one; rows from every source are merged.
- `playblocks dashboard build [--out dir]` (default `.playblocks/dashboard`, its page's path printed every time, built even with no runs yet) writes the static site (app, sql.js files, `index.db`). `playblocks dashboard serve [--port]` serves it locally, rebuilds the index when records change, and the page refreshes live. (Since Phase 15 the live dashboard is a page of the hub; `dashboard serve` is a static preview.)
- A GitHub Actions recipe (`docs/recipes/dashboard-pages.md` and a manually triggered workflow file) publishes the built site to GitHub Pages. Publishing is not run as part of this build: AGENTS.md requires Dan's explicit approval to publish to GitHub, and Pages must be enabled in the repository settings. The "published GitHub Pages site" check is therefore **pending**; the end-to-end test serves the exact build from a plain static file server, as Pages does.
- Tests: index contents from records; an end-to-end browser test of the built site (list, filters, detail, timeline, extra source, live refresh).
- Status: local build verified in CI. **Pending:** publishing a GitHub Pages site (needs Dan's approval and Pages enabled).

## Phase 10: Workbench

- `npx playblocks workbench` serves the GUI in a browser tab.
- Live sessions, recording, and agent access through the same registry.
- In-page editor overlay, two-way chat (in page or separate window), question cards, pointing and guiding overlays, demonstrations, and shared control.
- Blockly editor that round-trips with `.spec.ts` files, with custom code blocks for unrecognized code.

Done when: a spec opens as blocks, an edit saves back to the spec, and the saved spec runs without the Workbench.

### Phase 10 detailed scope

- `workbench` module (workbench side). Spec model: a small scanner splits a `.spec.ts` file into statements and recognizes the PlayBlocks shape (`pb(...)` sentences with optional "save as", `step` groups with `box`, `test`, `test.describe`, `component` definitions, `for`/`while` loops, `if`/`else`, JSON and XML data values). Everything else is a code block. Every block keeps its original text, and unchanged blocks are written back byte for byte; edited and new blocks are written in the predictable shape.
- GUI (`npx playblocks workbench`): a local server on 127.0.0.1 with a random token in the URL, opened in a normal browser tab. Blockly editor (vendored browser build) with one block type per shape element, collapse/expand (Blockly), a code view of the whole file, "View code" and "Edit text" on blocks, template reference pills, sessions, snapshots, recording, shared control, and chat. Every GUI action is a registry operation over the GUI surface (`gui`, or `gui-human` with `--human`).
- The Workbench is also the session host for the CLI in its folder, so a person in the GUI and an agent in the terminal or MCP share sessions.
- In-page overlay (shadow root, `data-pb-overlay`, skipped by capture): chat with unread badge and read receipts, question cards (choices, text, file), placements that follow their elements (highlight, border, label, arrow, spotlight, magnifier, badge, comment, checklist), pointing, recording, a live-step box, and the shared-control banner. A separate chat window (`/chat`) serves pages that should stay untouched and desktop apps.
- Operations: `spec list|open|save|emit|parse`, `overlay inject`, `chat send|wait|read`, `ask`, `guide catalog|place|clear|walkthrough`, `point`, `demo`, `control take|release|status`, `record start|stop|list`, and GUI-only `chat person|answer|seen|questions`. Collaboration tools are usable by human-mode agents; `overlay.inject` and the spec writers are control tier. None is available to finished tests.
- Recording turns a person's clicks, typing, selections, checks, and key presses into step sentences when an element has a role and name (with an ordinal when needed), and into Playwright code with role, text, or CSS locators otherwise.
- Tests: spec round trips (exact, edits, new blocks, unknown code); end to end in a browser: open a spec as blocks, edit, save, then run the saved spec without the Workbench; and the collaboration tools driven by an agent through the CLI while Playwright plays the person.

## Phase 11: Reusable steps

- The `pb(...)` grammar, parser, and structured plan.
- Built-in element categories, actions, and checks, plus project-registered categories.
- `playblocks parse` to show a sentence's plan.
- Step blocks in the Workbench.

Done when: the built-in vocabulary is covered by tests against a local test site, in both human mode and full mode.

### Phase 11 detailed scope

- `steps` module (library side): the sentence grammar and parser producing a structured plan (phrases for phrase rows, and actions), and the runtime `pb(sentence, options?)` that runs the plan on the current page inside a `test.step` titled with the sentence. It is an ordinary function call; the test stays a native Playwright test.
- Vocabulary: `navigate to`/`go to`/`open`, `click`, `double click`, `right click`, `hover`, `enter "x" into`, `overwrite ... with "x"`, `clear`, `select "x" from`, `check`, `uncheck`, `press "Key" [on ...]`, `scroll to ...`/`scroll down|up [by N]`, `attach "file" to`, `wait N seconds`, `wait for ... [to disappear]`, `ensure` (hard check) and `verify` (soft check) with `is visible|hidden|enabled|disabled|checked|unchecked|focused`, `contains "x"`, `has text "x"`, `has value "x"`, `the title is|contains`, `the URL is|contains`, `save ... as "name"`, chained phrases (`, then`, `and`), and `it` for the previous element. Values can hold `{{...}}` templates.
- Element descriptions use the shared `describe` grammar and map onto Playwright role locators (case-insensitive whole-name match by default, `containing` for substring, labels and placeholders for text fields), with `in` scoping, `near`/`after`/`before`/`above`/`below`/`left of`/`right of` resolved from positions and document order, ordinals, and states. Projects register categories (`registerCategory`) and their own sentences (`defineStep`).
- Human mode (default): real clicks and typing, and automatic reveal before acting (Playwright's scrolling, plus expanding a closed `details` or an `aria-expanded="false"` controller the way a person would). Full mode (`playblocksMode: 'full'` in a project's `use`, or `{ mode: 'full' }`): fills values directly and can act on elements a person cannot reach.
- The page comes from PlayBlocks' `test` (its `page` fixture is registered automatically); plain `@playwright/test` code passes `{ page }`. Saved values go into the caller's data scope and are returned. Each run records its plan in the run record.
- `playblocks parse "<sentence>"` prints the plan. Workbench step blocks gain a phrase editor (phrase rows split by the grammar and joined back) and a plan view, and live steps in the overlay run whole sentences.
- Tests: grammar unit tests; an end-to-end suite against a local test site that runs every built-in sentence in a `human` project and a `full` project.
- Later: reusable steps on desktop targets (the step's context selecting the Windows driver).

## Roadmap: Phases 12 to 21

Written 2026-12-02 from the review of PlayBlocks against pickleball 3.0.0 (used as a concept reference only, with nothing copied) and from the open bugs. Dan asked for the whole roadmap at once. As before, each phase gets its detailed scope here before it starts.

Testing approach: each phase runs only the targeted tests for what it changes (its new tests plus the existing tests of the modules it touches), so work moves quickly. Phase 21 runs the full regression (every check, unit and end-to-end test on both OSes in CI). CI still has to be green before each push.

The query language and the data model were added on 2026-12-02 as Phases 22 to 24, after Dan locked both proposals.

### Phase 12: Windows finish

Most Windows findings are already fixed on main: LF checkout, `/` paths in records, `windowsHide`, graceful `host stop`, link-safe cleanup, 8.3 names, and a Windows CI job.

- Remaining: none; the attended Notepad check passed on 2026-12-02 (PB-HCR-W01).
- Targeted test: the Notepad check itself (start, snap, type, menu click, close).

Done when: the Notepad check passes on Dan's PC.

### Phase 13: Overlay hardening and bug fixes

- Steps never match PlayBlocks' own UI. The step engine (`src/steps/run.ts`), text waits and change checks after an action exclude `[data-pb-overlay]`. Decided 2026-12-02: the shadow root is closed by default, with an open mode for PlayBlocks' own tests and debugging; the exclusion stays as a backup.
- The panel works over a modal `<dialog>`. The layer goes in the top layer with `popover="manual"` and is raised again when a dialog opens.
- Strict CSP and Trusted Types pages: no `innerHTML` and no inline `<style>`. The overlay builds DOM nodes and uses adopted stylesheets, and Workbench sessions may also use `bypassCSP`.
- Placements update only on change (scroll, resize, layout shift) instead of on every animation frame. When a page re-renders a target, the snapshot engine's identity replay finds it again, and the agent is told `lost` when that fails.
- Key events typed in the panel are stopped at the panel, so page shortcuts don't fire.
- Dashboard timeline bug: `renderTimeline` keeps the oldest 200 of the newest 500 runs. Fix: keep the newest 200, then sort.
- Built 2026-12-02. Decisions: the shadow root stays open, with exclusion at every reader; `guide.list` shows placements and `lost`; the dashboard timeline helpers live in `site/timeline.js` so they can be unit tested.
- Targeted tests (`src/workbench/overlay.e2e.ts`, `src/dashboard/timeline.test.ts`):
  - End to end, `pb('click the "Send" Button')` on a page with the panel open clicks only the page's button.
  - The panel works over an open modal dialog and on a page with a strict CSP and `require-trusted-types-for`.
  - A placement follows scroll, resize and a re-rendered target, and reports `lost` when the target is gone.
  - A page shortcut does not fire while someone types in chat.
  - A dashboard unit test with 250 runs shows the newest ones.

### Phase 14: Agent channel

- One event inbox: `events.wait --after <cursor>` returns chat messages, answers, guide steps, clicks and `lost` together.
- `ask`, `guide.walkthrough` and `chat.wait` return an id at once instead of holding the agent.
- Batch placements put missing targets in a `miss` list instead of failing. For each placement they report whether it is visible, why not (off screen, covered) and what it overlaps.
- Guide steps know their expected action (click, type, select, check) and advance by themselves.
- Values in password, card and one-time-code fields are never recorded.
- Built 2026-12-02. Decisions: `--wait` keeps blocking behavior for `ask` and `guide.walkthrough`; `chat.wait` stays blocking; `events.wait` takes `--until` and `--id` so one call covers a whole walkthrough; covered targets are placed and reported rather than missed.
- Targeted tests (`src/workbench/channel.e2e.ts`):
  - A five-step guided flow takes 3 agent calls with under 1.5 KB of replies.
  - A batch with one missing target.
  - A recording over a password field keeps no value.

### Phase 15: One hub

- Fold the dashboard server into the session host: one process with one token, one Server-Sent Events stream and one static-file route. MCP stays on stdio.
- One append-only event log with one cursor feeds records, collaboration state and live views. The SQLite index stays a derived view that can be rebuilt.
- When the hub serves the dashboard, it updates live through the event stream. When it is hosted statically, it keeps polling.
- Built 2026-12-02. Decisions: the hub lives in the `agent` module (which now depends on `dashboard` and `record-tools` to mount the dashboard); `playblocks dashboard` returns the hub's dashboard link and `dashboard serve` stays as a static preview; an MCP server becomes the hub when none runs; the Workbench GUI subscribes to topic `gui` and links to the dashboard.
- Targeted tests (`src/agent/hub.test.ts`, `src/dashboard/onehub.e2e.ts`):
  - The CLI, MCP, Workbench and dashboard all work against one process.
  - A new run appears in the dashboard without polling.

### Phase 16: Project library on DoltLite

Decided with Dan on 2026-12-02. It replaces the earlier idea of hidden Git commits on private refs. PlayBlocks never writes into the consumer's `.git`.

- Survey done 2026-12-02: DoltLite stays the choice. The others found were servers or separate programs (Dolt, DumboDB, HeliosDB Nano), browser or in-memory only (temporal-db), document stores with experimental Node support (GoatDB), or key/value version-control layers without SQL (Nuska). `@dolthub/doltlite` 0.51 installs prebuilt on Linux and has prebuilt Windows and macOS binaries.
- Prototype built 2026-12-02 (`src/records/library.ts`, `library` ops), on by default since 2026-12-02 (Dan's call, to be watched): `PLAYBLOCKS_LIBRARY=0` or the reporter option `library: false` turns it off. A launch that cannot write the library records `library.error` in its launch.json and the run carries on. DoltLite has no `AS OF` queries, so the files at a launch come from `dolt_history_files`, and a branch is read by checking it out.
- Step 0, before any code: survey the other options once more (embedded databases with history or branching that run in Node without a server, and ways to keep screenshots), and confirm DoltLite or report a better fit to Dan.
- Store: one DoltLite file per project (`@dolthub/doltlite`, Apache-2.0 plus SQLite's public domain). It is a SQLite fork with commits, branches, merges, and diffs built in; it needs no server, and its API matches `node:sqlite`.
- What it holds:
  - The project as it ran: spec files, data, and config as rows. Every launch is a DoltLite commit tagged with the real Git commit, so diffs and history come from the store.
  - Run history: records, logs, entities, and small screenshots (under about 100 KB) linked to that commit. Traces, videos, and larger files stay as files beside it, referenced by hash.
  - Branches: editing a test from a run makes a branch. Its runs record their branch commit, and promoting it is a DoltLite merge into the working project, checked first.
- The dashboard keeps its own index database, rebuilt from the library as today.
- Export packs the library and its side files into one portable bundle that can be dropped into a folder and rerun.
- A black box: only the `records` module opens the store; everything else goes through records operations.
- Fallback: when the native package cannot install, the same code runs on `node:sqlite` without branching. Today's commit-plus-diff records stay readable.
- Risks to watch: DoltLite went beta on 2026-08-31 and is a native module, so the prototype must pass CI on Ubuntu and Windows before it becomes the default.
- Targeted tests:
  - A launch becomes a commit whose diff shows the uncommitted changes.
  - A run reruns from the library.
  - An edit makes a linked branch that merges back.
  - A screenshot round-trips through the library and an exported bundle.
  - The plain-SQLite fallback works.
  - The user's `.git`, index, and working tree are untouched.

### Phase 17: Linked records and dashboard

- Link by keys: step id (file, line, sentence hash, and the `defineStep` id when matched), entity `use` (read, write, mention), and the run's commit in the index.
- Incremental index: each record is inserted as it arrives. `buildIndex` stays for repair.
- Dashboard:
  - Launch lanes: runs grouped under their launch, with pass, fail and skip counts and the elapsed span.
  - A better time axis: Live follows the clock, and recent time uses a log scale. Drag to pan, wheel or pinch to zoom, and shift-drag to select. Panning pauses Live.
  - Event-type toggles, shared by the list and the timeline.
  - A virtualized list and chart.
  - Run details grouped as Features, Data, Artifacts and Commit, with failed steps linked to their screenshots and entities.
- Ops:
  - `xref`: every run, step, log and screenshot that touched an element.
  - `overlap`: runs that overlapped in time and share failure text.
  - A lean `dashboard query` for agents.
- Built 2026-12-02. Decisions: `entity(kind, id, attrs?, use?)` with `mention` as the default; `step()` and `pb()` pass the caller's location to Playwright so step ids point at the spec; the dashboard module may use `describe` (to read element queries and format targets); screenshots are served from the records by the hub and copied into static builds.
- Targeted tests (`src/dashboard/query.test.ts`, `src/dashboard/dashboard.test.ts`, `src/dashboard/timeline.test.ts`, `src/dashboard/dashboard.e2e.ts`, plus step-id and entity-use checks in `src/records/records.e2e.ts` and `src/steps/steps.e2e.ts`):
  - Every step, entity, log and screenshot on a run page links by key.
  - `xref` and `overlap` on fixture records.
  - The list stays responsive with 2,000 runs.

### Phase 18: Editor and page toolkit

- Spec round trip on `@babel/parser` (MIT), keeping the byte-for-byte splice.
- CodeMirror 6 (MIT) for code blocks and JSON, XML and YAML data blocks.
- Overlay, chat, Workbench and dashboard move to Lit (BSD-3), with Floating UI (MIT) for placement tracking.
- Built so far (2026-12-02): the spec round trip on `@babel/parser`; CodeMirror 6 for the code view and the text editor (code, JSON, XML, YAML); Floating UI for overlay labels and comments, which flip and shift to stay on screen. Both browser libraries are vendored bundles built by `scripts/vendor.ts` with esbuild (dev dependencies only). Then (decided with Dan the same day: Lit is the standard for PlayBlocks' pages): the dashboard, the Workbench, and the chat window render every view with Lit templates (vendored `lit.js`; Lit escapes values, so no HTML strings are built by hand). The in-page overlay stays on its small DOM builder: Lit creates a Trusted Types policy, which strict pages refuse, and the overlay must keep working there (Phase 13).
- Approved by Dan on 2026-12-02, with `yaml` (ISC) for YAML data blocks. Lit, Floating UI, and CodeMirror run only in the Workbench's pages (vendored or bundled like Blockly); `@babel/parser` runs in the Workbench's server; `yaml` loads only when a spec uses YAML data.
- Targeted tests: the existing round-trip tests, plus new ones for generics, regular expressions and template literals.

### Phase 19: Workbench editor completion

- YAML data blocks beside JSON and XML.
- Component-call blocks: a call to a project `component` shows as a block with its arguments.
- The grammar's phrase table is exposed to the phrase-row editor, which reads it directly.
- Built 2026-12-02. YAML data blocks followed once Dan approved `yaml` (ISC): `const x = yaml\`...\``, parsed at run time by the `yaml` tag (the parser loads only when used, and shared indentation is removed), and checked by `spec.save`. Decisions: a call is a component-call block when it awaits a component defined in the file or imported from the project's own files (relative imports, aliases followed); the phrase table is `PHRASES` in the steps grammar plus project `defineStep` patterns, served by the `phrases` op.
- Targeted tests (`src/workbench/spec.test.ts`, `src/steps/grammar.test.ts`, `src/workbench/editor.e2e.ts`):
  - Round trips for each new block.
  - The phrase editor offers every grammar phrase.

### Phase 20: Browser as the interface, and desktop steps

- App windows: the Workbench and chat open with Chrome or Edge `--app=<url>`. Playwright's Chromium is the fallback.
- A Document Picture-in-Picture chat window that stays on top during desktop work.
- Screen sharing from the chat page with `getDisplayMedia`.
- Web Notifications when a question is waiting.
- Generated pages: an agent's one-off page is served under the session token, reads and writes only through registry ops, and is removed when the session ends.
- `pb()` steps on desktop targets: the step's context selects the Windows driver.
- More database adapters for service calls, each one behind the adapter interface, with permissive licenses only.
- Database adapters built 2026-12-02 (`src/calls/dbadapters.ts`): a database URL picks its adapter (`postgres://`, `mysql://`, `sqlserver://` or `mssql://`, `oracle://`, `mongodb://`); `?` placeholders become `$1`, `@p1`, or `:1`; pools are reused per URL and closed by `closePools()`. Postgres and MySQL run against real databases in the Ubuntu CI jobs (service containers); every adapter is also tested with fake drivers.
- Decided with Dan on 2026-12-02: adapters for all of Postgres (`pg`), MySQL and MariaDB (`mysql2`), SQL Server (`mssql`), Oracle (`oracledb`), and MongoDB (`mongodb`), each behind the call adapter interface with its driver as an optional package loaded only when a call uses it. Postgres and MySQL are tested against databases in CI; the others with tests of the requests they send, plus an attended check. Decisions: `playblocks workbench` opens an app window by default (`--window tab` for a tab); `chat.open` opens the chat window; the chat window floats with Document Picture-in-Picture, shares one frame of a window or the screen with the agent (`chat.share`, event `screen`), and notifies when a message or question arrives while it is in the background; generated pages (`page.publish`, `page.remove`) are sandboxed (an opaque origin) with a page token and a CSP whose `connect-src` allows only `/invoke` and `/events`; a page's token reaches only the ops it declared at publish time (by default `chat.person`, `chat.answer`, `chat.seen` and `chat.questions`; `--ops` adds human-mode ops) and the topics `person` and `page.<name>` (never `gui`) (Phase 27, locked by Grok Bot); sentences run on any driver through the snapshot engine with the `step` op (`runOnDriver`), which is how `pb()` sentences run on desktop targets.
- Targeted tests (`src/workbench/window.test.ts`, `src/workbench/browserui.e2e.ts`); the desktop checks below are attended:
  - A desktop session guided from the floating chat.
  - A generated page cannot reach a non-registry URL.
  - A desktop `pb()` step on the Windows driver (attended check on Dan's PC).

### Phase 21: Full regression

- Run 2026-12-02 after Phases 13 to 20: every check and unit test, and all 38 end-to-end tests (including real Postgres and MySQL), pass locally and in CI on Ubuntu (Node 22 and 24) and Windows. Still open: the attended Windows checks, and making the project library the default (Phase 16).

- Run every check, unit test and end-to-end test in CI on Ubuntu (Node 22 and 24) and Windows, plus the attended Windows checks on Dan's PC.
- Fix anything found, then update `README.md`, `docs/design.md` and `CHANGELOG.md`.
- Publishing the dashboard to GitHub Pages stays pending until Dan approves it.

## Roadmap: Phases 22 to 24

Added 2026-12-02 when Dan locked both proposals (Phase 25, reusable steps, was added the same night and runs first). The decisions at the end of each proposal are the source; where a proposal's earlier rollout section disagrees with its decisions, the decisions win. Same testing approach: targeted tests per phase, then Phase 24 runs the full regression. Each phase gets its detailed scope here before it starts.

### Phase 22: Query language (`docs/proposals/query-language.md`, decisions 1 to 8)

- Built 2026-12-02 overnight (steps 1 to 7), with targeted unit and end-to-end tests; judgment calls in `docs/review/overnight-2026-12-02.md`. Pending: the attended Windows check for desktop picture operands.


1. A standalone `select` module: parser for AND/OR/NOT and `>>`, planner by cost, explain output naming the engine and the reasons. Existing kinds (role, text, css, test id) become operands. Tests: offline fixtures per operator, precedence, cost order, explain.
2. Category `query` field beside roles/css (roles and css translate to a simple query; setting both is an error); `pb()` and `drivestep` call `select`. Tests: grammar and parse output; existing step e2e unchanged.
3. The `pb=` engine for DOM queries and computed color, running isolated. Tests: e2e for auto-waiting, strict mode, frames, shadow roots, `expect` retries.
4. Picture operands (image with SSIM, painted color): threshold order query, selector, project, 90%; each use logged with cost, slow or failing matches flagged; the match walks back through the snapshot to an ordinary locator, with `pbref=` only as the fallback. Tests: fixture icons at several DPIs, threshold edges, a detached node, walk-back strategies.
5. XPath 3.1 via optional fontoxpath, chosen by syntax, with `xpath1=`/`xpath3=` to force; the homemade subset follows XPath 3 rules. Tests: function coverage and parity.
6. Desktop: color and image on UI Automation snapshots. Tests: offline fixtures, then an attended Windows check.
7. Query and category blocks (decisions 7 and 8): AND NOT / OR NOT with the size warning, the fixed binding order, and Workbench blocks for operands, AND/OR groups, NOT and `>>` stages with live counts, writing the same text query; categories and named selectors edited as blocks. Tests: precedence table, the warning, a typed query round-tripping through blocks byte-for-byte, live counts on a fixture page.

### Phase 23: Data model (`docs/proposals/data-model.md`, decisions 1 to 20)

- Built 2026-12-02 overnight (steps 1 to 9), with targeted tests. Not built yet: `keys rename`, dragging layers into a custom order in the pill editor, level-by-level resolution of nested pills and comparison with an earlier run in the log view, a nested workspace dropping down under a run step (it opens the flow's file instead), and restoring the actor at the end of groups and components.


1. Key catalog: any YAML/JSON file is data keyed by file name (ignore list; `.call`, `.flow`, `.selectors`; in-file `key:`; duplicate-key error naming both files). Tests: discovery with moved folders, duplicates, a plain `npx playwright test` with no `.playblocks/` resolving a file key.
2. The value expression and lookup: one store through the layers (override, step and parents, test, run, files, template default); layer prefixes and custom layer lists; typed values (text, number, true/false, null, list, object, reference, function) that nest; pipe modifiers as shorthand for functions; history picks (latest by default, `all`, positions, non-empty, first number, `default`); one escaping rule; errors for unknown modifiers, bad escapes and failed conversions at save or check time. Tests: parser table, layer order, history, escaping, conversions, explain naming the answering layer.
3. Saving and step references: explicit save targets (step, parent, test, run, override); top-level saves keep history, a saved list is one entry, nested paths replace; automatic step keys, with permanent IDs or names written only when a step is referenced or bookmarked (Workbench or CLI); finished steps as their own layer. Tests: save targets, history across a loop, ID assignment leaving other steps untouched, name clash error.
4. Run records: every resolved value with its layer and modifiers, and every save with the step that made it; secrets masked; large values cut short (full copy in the library when on). Tests: records complete with the library off.
5. Pills in the Workbench: one pill block for data (references open locked with unlock or local copy; own-data pills open unlocked and can become a file key); compact color-coded pills by type that expand to type, return form and layers. Tests: `editor.e2e.ts` cases, and an unchanged spec saved byte-for-byte.
6. Log view: the run shown with the spec's blocks, each pill toggling between template and resolved value, live during a run, jump to the step that set a value, earlier entries and an earlier run for comparison. Tests: e2e on a recorded run and a live run.
7. Editing data files (YAML/JSON writers keeping comments; `keys rename` with a dry run) and key usage and history in the dashboard and library. Tests: byte-for-byte untouched files, rename across specs and data.
8. Steps chosen at run time and the flow map (decisions 18 and 19): the built-in "run" step with a target value (run and come back, checked before it runs), the drop-down nested workspace, fork blocks, and the toggled flow map (Cytoscape.js, vendored) with a Mermaid export. Tests: a target picked by a data value, an unknown-target error, the log view filling the drop-down, the map drawing a fixture project and highlighting a run's path.
9. Step metadata (decision 20): `kind` (one of plain, `service`, ...), free `tags`, and `name` as the one address for saved values, bookmarks and run targets; kind and tags recorded only on the step that declares them, with filters listing those steps and an explicit "inside" option for searching their nested steps; `service` styled and grouped in Blockly; filters in the dashboard, Workbench and `dashboard.query`. Tests: the kind filter lists the service component and not its nested steps, the "inside" option finds a nested failure, a tag filter, a name used as both value address and run target, a plain component unchanged.

### Phase 25: Reusable steps, actors and the phrase block (`docs/proposals/reusable-steps.md`)

- Built 2026-12-02 overnight (R1 to R6), with targeted tests. Not built yet: desktop actors inside Playwright tests (open question 8), drag, tabs and dialogs on the desktop driver.


Added 2026-12-02 when Dan asked for the reusable steps to be built overnight. The phases are R1 to R7 of the proposal (section 5); the 19 recommendations in its section 6 were adopted and are listed for Dan's review in `docs/review/overnight-2026-12-02.md`.

1. R1 grammar as data (one phrase schema drives the parser, writer, phrase table and block dropdowns; lossless aliases; bug fixes).
2. R2 vocabulary batch 1 (checks, negation, value comparisons, text match modes, counts, history verbs, durations, key sequences, save targets).
3. R3 vocabulary batch 2 (leading context, frames, tabs, dialogs, drag, every, custom dropdowns, Loading).
4. R4 `pb.test()` boolean checks; R4A/R4B actors (registry, grammar, per-actor browser contexts, login reuse, `actingAs`).
5. R5 the phrase-step block in the Workbench.
6. R6 desktop parity and desktop actors.
7. R7 regression (folded into Phase 24).

### Phase 24: Full regression

- Run 2026-12-02 overnight after Phases 22, 23 and 25: every check and unit test, and all 44 end-to-end tests (42 pass, 2 skipped without database servers locally; the database tests run in CI), pass locally; CI on Ubuntu (Node 22 and 24) and Windows is green. Windows CI found one path-separator bug (the data view), fixed. A review of pickleball's regression suites produced `docs/regression/hcr.md` (PB-HCR) and three new end-to-end tests; one bug it found (the agent's own input counted as the person's) is fixed. Still open: the attended Windows checks.
- Second pass the same night: a fresh-eyes review of the whole change set found 16 defects (actor secrets, prototype keys in `keys.write`, history indexing across tests, shared layer objects, apostrophes and backslashes, the log view picking the wrong run, and others), all fixed with tests (review doc items 56–71). The full regression was rerun green locally and in CI.

- Run every check, unit test and end-to-end test in CI on Ubuntu (Node 22 and 24) and Windows, plus the attended Windows checks on Dan's PC.
- Fix anything found, then update `README.md`, `docs/design.md` and `CHANGELOG.md`.

## Roadmap: Phases 26 to 30 (the combined build of the 2026-12-02 review)

Dan, 2026-12-02 evening: build everything locked in `docs/review/overnight-2026-12-02.md` as one implementation, in the merged-roadmap order. Not in scope (still open with Dan): expressions inside `{{ }}` beyond plain JSONata, the get-and-save chaining proposal, smaller calls 56, 57, 39 and 47 as touched by the JSONata decisions, and pickleball's data-table steps. Page tokens: locked by Grok Bot on 2026-12-02 as Claude recommended (an allow-list declared at publish time).

### Phase 26: Windows reliability

Status: built and pushed 2026-12-02 evening; CI green. Windows retest in round 6.

Round 5 typing fixes (grapheme counting, catch-up wait from the measured rate, 64-character chunks growing to 256 after three clean ones, a human-tier `paste` action and `paste "..." into ...` sentence, cancel on client disconnect), code-review findings C1, C2, C7 (dead session with E_STATE, no silent re-attach), C3 (a session does not own windows it did not start), C8, C9, C10, a fake child-process harness for the helper, Windows e2e for emoji-dense text and lock keys, browser key names F13 to F24 and any-case lock keys, hcr.md round 5 results and the round 6 scope.

### Phase 27: Hub and page safety

Status: built and pushed 2026-12-02 evening.

C4 (page tokens, locked by Grok Bot: an allow-list of ops declared at publish time, by default `chat.person`, `chat.answer`, `chat.seen` and `chat.questions` plus the topics `person` and `page.<name>`, never `gui`; `--ops` opts in to more human-mode ops), C5, C16, C11 (`screenshot` tagged `write`), C6 (a queue per session; queued ops whose client disconnected are dropped; waits stay outside the queue), C12, C13.

### Phase 28: The language and the data model

Status: built and pushed 2026-12-02 evening (parts 1 to 6); judgment calls listed in the review doc.

1. Entities: users as information only, browsers as their own entities (`open a new Browser [as "X"]`, switch by name, title, order, previous or owner, `... in Alice's Browser`), AGENTS.md principle 16 (decoupled entities), call 18 (navigation opens a browser when none is open), login and navigation name their target, reuse as an option on any named step, user scope by level (call 6).
2. Data root and kinds: `data/` by default (config or environment variable), kind folders (`users/`, `apps/`, `pages/`, `calls/`, `flows/`, `selectors/`, `categories/`) mounted wherever they live, the kind word only picks the folder, name clashes are a hard error (case-insensitive for file and folder names only), TypeScript data files, data files store references that resolve at use time (loops are errors), quotes mean text, typed `$VALUE` / `$TEXT` / `$NUMBER` / `$BOOLEAN` objects, YAML and XML rules.
3. References on JSONata: one engine for every `{{ }}` reference (plain paths, filters, `$` functions), prefixes `key:`, `file:` (strict, from the data root, `#` to reach in), `step:` (an inline sentence) read first; awkward names backticked by the writer only; bad syntax is an error; no match gives the pill's default (null unless changed); first-of functions; key lookups exact with an ignore-case option and a case-only clash error; `$regex(...)` for stored patterns; snapshots queryable as data.
4. Saving: flat history, `save ... as one entry`, `insert into`, `overwrite`, single and constant names, marks on top-level names or exact paths, filter rules that skip and log, writing into every match of a query (all or nothing), an empty query saves nothing, the run store shared by all workers with locking (cleared when the next run starts; reading an unsaved value suggests reuse).
5. Steps: templates are values, dynamic steps marked `{ dynamic: true }`, a first pass that seals primitives, `[[ ]]` pill markers, two defaults per pill, `$RETURN` on every step, `key:` running a step, flow or call by key, inline service calls, compare modes from the quote style (`"` normal, `'` ignore case, `` ` `` exact, `~` letters only) with number and date comparison first, margins, line breaks kept and full-match `matches`, explicit list slots with all / any (no implicit carrying forward), optional parentheses for grouping, log steps with levels (error fails), soft checks and `softly` groups, run-condition groups (`always`, `on failure`, `on soft failure`, `on hard failure`, `on pass`), step records (status, error, parent, children) reachable by key, the `try` block, `defineFunction` and the `blocks/` folder, the shared step model.

### Phase 29: The Workbench

Status: built and pushed 2026-12-02 evening (parts 1 to 3); judgment calls in the review doc.

Pills (grey and live, kind dropdown with value types, reference tree, file selector, defaults, layer order by dragging with a changed marker, compare dropdown, rules on the key-name pill, list pills, position and reach-into blocks, red on bad syntax), call 2 (source read with Babel, custom function blocks with argument pills, C-shaped blocks, title fallback, text and blocks toggle, built-in steps read-only outside a sandbox), the builder for new steps and functions, the add-step picker (`+`, `/`, Enter), the data view (locked, unlock warning, copy key handling, rename everywhere), the log view (run selector, compare, resolution trace, replay with step and phrase stepping), the run step bubble and split view (call 53), info icons with help from the schema, C14.

### Phase 30: Demo consumer project, docs and regression

Status: built 2026-12-02 evening; full regression green locally and in CI; round 6 retest list in `docs/regression/hcr.md`. C17's text was not kept, so it is asked of Grok Bot in round 6.

`examples/consumer/`, using PlayBlocks only through its public package, with a self-explaining test for every syntax decided in the review; C15, C17; READMEs, `docs/design.md`, AGENTS.md, CHANGELOG; full regression locally and in CI, then a round 6 retest list for Grok Bot.

## Roadmap: Phases 31 to 35 (the build of the 2026-12-02 night review)

Dan, 2026-12-02 22:42 (voice): build everything locked since Phase 30 (`docs/review/overnight-2026-12-02.md`, from "Expressions inside {{ }}" on), in this order, each phase with a full regression and a push. Judgment calls go into the review doc.

### Phase 31: References (done)

How a typed reference is read (a literal; raw JSONata when it starts with `(` or `$`; else a path whose names are backticked automatically), the old reader's fallback dropped, pipes replaced by PlayBlocks' own `$` functions (`$default`, `$ifEmpty`, `$required`, the history picks), the false-values rule for conditions, and the demo project, tests and docs to match.

### Phase 32: Steps (done)

Every phrase returns a light record, the full result kept until the next phrase (`it`, a bare `save as`), the get step, "if it fails" on every step (`softly`, `try to`), the C-shaped log step, and "true when" for conditions (is true, has a value, has no value, works).

### Phase 33: Data (done)

Tables (blank cells save nothing, special values are their own pills, headers along the top or down the side, a save-table step), long text literal by default with encoding settings, tests run once for each row of a table, and suites (each test run as its own clean test).

### Phase 34: The Workbench (done)

Blocks for all of it: pill dropdowns that write `$` functions, the raw JSONata pill, the hidden "if it fails" setting, the log container, the if block's "true when", the table block, the get block, and suites.

### Phase 35: Docs, regression and research (done; Grok Bot's round 7 results still to come)

READMEs, `docs/design.md`, AGENTS.md, CHANGELOG; full regression locally and in CI; Grok Bot's round 7 results; the research write-up on pickleball's special steps (repeat, waits, chains, lists, running tests together) for a final pass with Dan.

## Phases 36 to 40: collaboration tools, the consumer-project regression, and the HCR (Dan, voice, 2026-12-02 23:40)

Dan asked (voice): the chat panel draggable, resizable, and able to pop out of the page entirely and back in; more pointing tools (a draggable magnifying glass, picking elements into a palette of element pills with their attributes for later steps, a fake cursor that moves to a target and shows a click ripple in a loop while explaining the action, and a "do it for me" button on instructions); every overlay and the chat panel responsive, with clicks on them never reaching or breaking the page (seen in older versions); the agent able to drive every part of the Workbench as a GUI and bring up logs, dashboard views and queries while it talks in the chat panel; all of it in the HCR; and the whole regression (service calls, nested flows and tests, everything) run through the consumer project, with one shared test server that starts once and is safe for parallel workers, and a test page that exercises every component. "Implement it in whatever schedule or roadmap you feel is appropriate. Just do it."

### Phase 36: The chat panel and overlay isolation (done)

The panel is dragged by its title bar, resized from its corner, and remembers both for the session; a drag never toggles it. "Pop out" moves the panel into a separate always-on-top window (Document Picture-in-Picture where the browser has it, else the Workbench's chat window), and "Back into the page" (or closing that window) returns it. Every pointer, mouse, touch, wheel, focus and context-menu event on PlayBlocks' own UI stops at the overlay, so page handlers (close-on-outside-click menus, drag libraries, analytics) never see it; an e2e test with a page that throws on foreign events proves it. Responsiveness numbers (message round trip, placement redraw) are measured in the e2e test and kept as budgets.

### Phase 37: Pointing tools (done)

A tools row in the panel: the magnifier (a draggable lens that shows the page under it at 2x, from a fresh screenshot of that spot), "Pick elements" (each click adds the element to the palette as an element pill: its category, name and attributes such as text, value, id, class and role, with "copy as a step phrase" and "copy an attribute reference"), and the palette itself (kept per session; the Workbench lists it and inserts a palette pill into a step). For the agent: `guide.cursor` shows a fake cursor that glides to an element, shows a click ripple, and repeats with a caption until cleared; walkthrough steps and instruction cards get a "Do it for me" button that runs that step for the person.

### Phase 38: The agent drives the Workbench and the dashboard (done)

Ops for the Workbench as a GUI (`wb.open` a spec, `wb.view` blocks, code or the log view with a run, `wb.select` a block and point at it, `wb.dashboard` a dashboard view or query, `wb.state`), so an agent can show the person things while they talk; the Workbench follows them and the person sees each change.

### Phase 39: The consumer project as the regression (done)

The demo project becomes the regression's home: a kitchen-sink page with every component the step language covers (forms and every control, custom dropdowns, tables, dialogs, frames, shadow DOM, tabs, loading spinners, drag and drop, uploads), service-call endpoints (REST, SOAP, a SQLite file) served by the same server, nested flows and tests, and parallel workers sharing one server that Playwright starts once. Existing e2e coverage that a consumer would use moves there.

### Phase 40: The HCR and the full regression (done)

New HCR tests for everything in Phases 36 to 38 (panel drag, resize, pop-out and back; isolation; responsiveness; magnifier; picking into the palette; the fake cursor; "Do it for me"; the agent driving the Workbench and dashboard from the chat). The automated parts run in the e2e suite; the HCR stays a manual catalog that is run only when Dan asks. Full regression locally and in CI, docs and CHANGELOG.

## Phases 41 to 50: the build of the 2026-12-03 locks (Dan, voice, 01:40: "start the full build of what we already locked in")

Every decision is in `docs/review/overnight-2026-12-02.md` ("Final pass on the research"). Judgment calls made while building go in `docs/review/build-2026-12-03.md`.

### Phase 41: Flows (rename and sealed inputs) (done)
`component()` becomes `flow()` everywhere (code, docs, Workbench, data keys), with no alias. A flow declares its defaults; the caller passes an explicit map; nothing leaks from the caller except through an explicit parent reference; the browser and user pass explicitly unless global; the page is never positional.

### Phase 42: True and false (done)
The false-values rule is the default everywhere a value is read as true or false; "as written" stays a choice; a boolean pill carries its own rule. Inline ifs in sentences with else if and else.

### Phase 43: Repeat, waits and combined elements (done)
The repeat block and `repeat()` (number, while, until; top or bottom; counter; safety limit). Running out always throws; "or N seconds" ends a wait without failing. Elements joined by "or" and "and" in one pill. The chained joiner.

### Phase 44: Settings (done)
Cascading settings (defaults, project, test or flow, any block) and the settings panel; the log block's type dropdown; the screenshot phrase and the illustrated report.

### Phase 45: Tables and values (done)
Tables on any block, repeat for every row, standalone keyed tables (duplicate key is an error), "as JSON text", and iconv-lite encodings.

### Phase 46: Categories (done)
Built-in categories as editable project blocks with reset, Loading's defaults, and "where to look" (here only, anywhere on the page).

### Phase 47: Suites, run blocks and background runs (done)
The suite map with tallies, exit conditions and acceptable failures; starting values from the suite; one run block (test, flow, service call) with follow-up steps; run in the background; live step status as values.

### Phase 48: Data files as blocks (done)
YAML and JSON files shown as blocks in the Workbench (tables as table blocks, nested data folding, irregular data in a code editor), saved with only the edits changed.

### Phase 49: Where tests live (done: steps.e2e and phrases.e2e moved into the consumer project as tests 28 and 29, 2026-12-03)
Functional end-to-end tests still in `src/` move to the consumer project and run through the public package only.

### Phase 50: Docs, HCR and the full regression (done: HCR-54 to 58)

## Overnight queue after Phase 50 (Dan, voice, 2026-12-03 02:34-02:35: "don't wait for me ... implement it fully, make your own judgment calls, keep track of them")

Order: Phase 51, then Phases 49-50, then 52-54. Each in its own commit; calls go in `docs/review/build-2026-12-03.md`.

### Phase 51: Watching the browser, logs for AI agents, and sandboxes (done)
Research pickleball's browser-event stream, push channel, reply envelope, control bridge and copy-on-write sandboxes (`docs/research/watch-and-sandboxes.md`), then build: one event stream per session and per test (console, page errors with stacks, network with timings, WebSockets, dialogs, downloads, navigation, human input and DOM changes pushed at once through a page binding), NDJSON spill, cursors, filters, field projection, a compact lines format, redaction, a diagnosis summary for agents, and sandboxes inside `.playblocks/` (create, write, run, diff, promote, drop, expiry).

### Phase 52: The pickleball list (`docs/research/pickleball-features.md`) (done for keys, mouse, network, clock, downloads, dates, conversions, endings, tabs, cleanup, throttle; the rest listed in the review file)
Held keys and nesting, the mouse in the same language, and the other items in order of usefulness.

### Phase 53: Screen blocks (`docs/research/screen-blocks.md`) (done: screenshot-based; the frozen DOM is the follow-up)

### Phase 54: Polish and debug pass (done)

### Phase 55: The morning review's locks (Dan, 2026-12-03; `docs/review/build-2026-12-03.md`, "Locked in the morning review")
Done:
- Repeat over any list: `repeat({ forEvery | forAny, context })` and `repeat for every|any <what>[:] ...` in a sentence; `{{$current}}`, `{{$loop}}`; the Workbench's "for every" / "for any" with "use as context", the current-item and loop-count pills, a named table shown read-only with a local copy on request.
- Flows: the flows folder (found by name, no import), full paths (`run "flows/x.ts > Name"`, a test by path as its own run), named sets of defaults (`sets`, `run "X" with "admin"`), `passing the parent's map`, `test: true` with `flowTests()` and `flows.tests`; the Workbench shows and edits sets and the test mark.
- The run block (flow, test or service call; set, map, parent's map, background) and nesting under any step (`pb(sentence, opts, async () => {...})`; a slot opens under every step while a block is dragged).
- `skip: true` on steps, groups and repeats.
- Phase 49's move.
- The frozen page engine: `freezePage`, assets by content in `frozen/assets/`, a frozen page per element action in `frozen/<spec>/<test>/` (setting `frozenPages`), `checkPage(name, { closeness }, fn?)` by meaning.
- Rows to run (`PLAYBLOCKS_ROWS`, `test --rows`, the Workbench's rows field); table rows switched off (`table(rows, { off })`); disabling in the Workbench (`skip: true`, `test.skip`).
- Passkeys (`add a passkey device to the browser`, `save the passkeys as`, `use the passkeys`).
- Breakpoints for Workbench runs ("Pause here"; Continue, Step, Stop; `pause.state`, `pause.resume`).
- "Make into…": steps into a flow or a test, a seen request into a service call (`make.values`, `make.into`, `make.requests`).
- The Workbench in graphite and amber (Dan: "too white, washed out").
- Picture mode and the Run view (mockups approved 15:54): Steps | Picture switch; the saved page of each page step with numbered markers; click an element to add a step after the shown one, right-click "Mark as required"; the flip-book; the Run view, view only, saved beside live, accepting a failed frozen-page check (`frozen.steps`, `frozen.page`, `frozen.accept`). Run records keep byte attachments as files.
- Reserved objects: `{{$SYSTEM...}}` (constant, frozen in the main process for every worker), `{{$BROWSERS}}` and `{{$BROWSER}}` (live, setting `liveCache`, read afresh after each phrase), `defineConstant` and `defineLive`; reserved pills and the `reserved.list` op.
- Saving rules: "if" on an action (`click ... if visible`, `save ... if non-blank`; a miss skips it); rules on a key throw (`requiring non-blank`) unless ignored (`keeping non-blank only`); keep N (`keeping the last 3` rolls, `keeping the first 3` ignores, `keeping 3 at most` errors); single and constant unchanged; secret keys (`as a secret`: masked in logs, records, frozen pages, the watcher). Test 34.
- Commas: a phrase with no verb of its own after a comma carries the verb before it (with its actor); "... and the X ..." with no comma is an error giving the fixed sentence. Commas inside parentheses and quotes, and get's item list, stay. Test 35.
- Lists in parentheses (`(A, B, or C)`, two items `(A or B)`) for elements and for compared values; check chains under ensure, verify, if and else if (`(A is visible, or {{x}})`); `not` on any condition; a phrase as a condition (true when it works); context lists (`in (A, or B)`, `(in A, and not in B)`), `not in`, and under (below), above and near with their opposites. Plural "are" in state checks. Test 36.
- The end step: `end this flow | the test | "Block"` `as passed [anyway] | failed | soft failed`, `returning ...`, `because ...`, `without cleanup`; caught by the flow or the named block (pb names, log containers, flows), the run going on after it. Records: `$passed` is false after a soft failure inside (status `soft-failed`, `$error.soft`), unless forced; `$error.kind` is not-found, not-visible, not-enabled, covered, timed-out, check-failed or error. `ensure(title, fn)` and `verify(title, fn)` around steps, also as the log block's type in the Workbench. Test 37.
- Folding: a step block, or a run of them, dropped on a pill becomes `{{step: a, then b, then return ...}}` (an inline group: its return phrase's value, else its last phrase's); a step pill dragged onto the board becomes blocks again (`folding.e2e.ts`).
- Field suggestions: the schema holds every step's base record fields (`RECORD_BASE`, `ERROR_KINDS`) and each action's result shape (`VERB_RESULT`); run records keep each named step's final record (`step-record` events); `fields.suggest` merges the two, with samples, and the pill editor shows them as chips when reaching into a named step.
- The browser's properties: `set the browser's "Screen size" | "Colour scheme" | "Location" | "Reduced motion" | "Media" | "Offline" to ...`; open-time ones (`Device`, `Time zone`, `Language`, `User agent`, `Scale`, `Mobile`, `Touch`) given as `open a new Browser as "X" with "Device" "iPhone 13" and ...`, read-only after; storage: set / save / clear the browser's cookie (current site, or `for "url"`), local storage, session storage; `$BROWSER.properties`, `.fixed`, `.cookies`, `.localStorage`, `.sessionStorage`. Test 38. Still to do: showing fixed properties greyed out in the Workbench.
- Profiles: `projects.list` shows the config's Playwright projects and what each sets; the Workbench's Profiles panel picks the ones its runs use and keeps your own preferences (headed, base URL, pace) in `.playblocks/prefs.json` (`prefs.get`, `prefs.set`; ignored by git); `test --project a,b`, `--baseUrl` (PLAYBLOCKS_BASE_URL), `--pace` (PLAYBLOCKS_PACE) (`profiles.e2e.ts`).
- The frozen-page check as a step: `check the frozen page "Receipt" at least 70% alike`, with steps nested under it like any step (they run when it holds; `softly` lets them run after a soft failure); picture mode's right-click offers "Mark as required" (an ensure step) and "Check this page here". Test 39.
- The value-style dictionary (Dan, voice, 18:16): pills show where a value comes from and whether it can change, on top of their colour: external reference (dashed, ↗: a data-file key or a file pill, edited in that file), run constant (◆: $SYSTEM, defineConstant), constant (◇: saved as a constant in this spec), fixed at opening (dotted, 🔒: browser properties given when it opens; setting one later is flagged on the block), live (∿: $BROWSER, defineLive), secret (•••). A legend under References lists them; `browserProps` in the schema; browser phrases edit as rows (`valuestyles.e2e.ts`).
- Agents and responsiveness (Dan, voice, 15:58), the last phase: the MCP server lists 43 core tools plus `op` (about 4.4k tokens instead of 13.5k; `PLAYBLOCKS_MCP_TOOLS=all` for every tool) with seven lines of instructions; `agents.guide` (and `playblocks agents guide --write` into a project's AGENTS.md); page issues (CORS, mixed content, cookies) in the watch stream; `vitals`; a blinking caret where to type in walkthroughs; a role-play test timing each hand-off (`handoffs.e2e.ts`; all under 0.15 s in the cloud); research and measurements in `docs/research/devtools-for-agents.md`.
Next:
- On Dan's Windows PC: the same role-play timed there, and an agent connected over MCP rather than CLI calls (each CLI call starts Node, about 0.4 s).
- Built (Dan, voice, 18:20 to 18:31): one set of match modes everywhere, with whitespace tidied under double and single quotes and the line-break rule (test 40); required dropdowns check their options, with an options editor in picture mode (test 41).
- Lighthouse (Dan approved axe-core's MPL-2.0 as a named exception, 19:22): bundled; the `audit` tool (CLI, MCP, API) and the Workbench's "Audit page" give scores, the main metrics, what to fix first and the full report (`audit.report`); `audit the page [for ...]` runs only in sandbox runs, is flagged on its block, and spec.save refuses to keep it (`src/agent/audit.e2e.ts`).
- From the research, after that: a trace summary for one step, an element's event listeners in find_explain.

## Phases 56 to 59: hooks, failure recordings, the audit toggle, and the agents' guide (Dan, voice, 2026-12-03 21:00 to 22:15)

Source: `docs/proposals/diagnosis-hooks-audit.md`, sections 7 and 8 (the decisions). Dan: build on main.

### Phase 56: Groundwork and hooks (done 2026-12-03; judgment calls in `docs/review/build-2026-12-03.md`)
`runKind()` (`PLAYBLOCKS_RUN_KIND=workbench` for every run the Workbench starts, sandbox or not), capability probes with `diag` rows, the cascading `hooks` setting (beforePhrase, afterPhrase, beforeStep, afterStep; items by name; add, switch off, `inherit: false`), `{{$HOOK}}`, the built-in item catalog with both flags (where: everywhere or Workbench only; effect: passive or active), screenshots and frozen pages as default hooks (the `screenshots` and `frozenPages` settings go), the settings panel's Before and After sections and the hook badge. Passive hook items never fail a test; active ones fail like any step.

### Phase 57: Failure recordings (done 2026-12-03; measured on the demo project, 191 tests on 4 workers: off 99 s, light 96 s, full 114 s)
`diagnosis: off | light | full` (off everywhere by default), the recorders (in-page slow frames, accessibility snapshot, screencast ring, CDP continuous performance trace, Playwright trace snapshots per level, event listeners), the failure's `diagnosis/` folder, `diagnose --perf` with the DevTools trace engine, the Run view's Diagnosis tab. Measure the demo project at each level.

### Phase 58: The audit toggle (done 2026-12-03; the spike passed: Lighthouse attaches to the test's own browser in about half a second)
Spike (a debugging port per worker in Workbench runs, `puppeteer-core` attaching to the test's tab), then `audit` by block (innermost block that set it owns the moment; submenu: performance, accessibility, best practices, SEO, end snapshot, all on), the flow report, scores in the record but never readable by steps; the `audit the page` step, its grammar and its save refusal removed.

### Phase 59: The agents' guide, triage and services (done 2026-12-03)
`playblocks init` (a pointer in the consumer's AGENTS.md and CLAUDE.md, the MCP entry), the layered guide shipped in the package (first page plus chapters), `triage`, `machine`, the standard health test and its starter, `data/services.yaml` with `services.harvest`, the dashboard's Services page with Rerun (live dashboard only); a test fails when an op is missing from the guide.

## Phases 60 to 64: desktop steps everywhere, tests for everything, agent field trials (Dan, voice, 2026-12-04 00:12 to 00:27)

Source: `docs/proposals/desktop-coverage-trials.md` (decisions 1 to 8). Dan: build it all unattended, make the judgment calls and list them (`docs/review/build-2026-12-04.md`); after that Mac, then Linux, then polish (the dashboard, the query language, how entities link).

### Phase 60: The gap audit (done 2026-12-04)
`docs/review/gaps.md` (every written-down gap with its status, checked by a test). Built: disabling groups and log blocks (G13), `bookmark` over several lines (G15). Found already built: layer order (G8), user scope by level (G7).

### Phase 61: Windows apps as contexts in tests (done 2026-12-04; judgment calls in `docs/review/build-2026-12-04.md`)
Sentences on any driver from the Library (`src/steps/ondriver.ts`); apps as entities like browsers (open, find by title, switch, close, `in the "X" App, ...`, `on the desktop, ...`, `$APPS`, `$APP`); desktop steps take turns per machine; drag, tabs and dialogs on the desktop driver; desktop diagnosis (the app's outline and window on failure) and the failing element's event listeners (G18); the built-in apps with version branches and a WinForms test app compiled on the spot for CI's Windows machine. Tests: `src/steps/apps.test.ts`, consumer tests 44 (a recorded Notepad, every machine) and 45 (real Notepad, Calculator and the test app, Windows only).

### Phase 62: The coverage map and the missing tests (done 2026-12-04)
`playblocks coverage` (`--write` saves `docs/regression/coverage.md`, `--missing`): every phrase form, operation and setting with the test files that exercise it (consumer, Workbench, other), read from the test sources. `src/cli/coverage.test.ts` fails on any feature with no test unless `docs/regression/coverage-exceptions.md` gives a reason. The 31 gaps it found are tested (consumer test 46, `src/cli/opsurface.e2e.ts`, the Workbench and records e2e).

### Phase 63: Agent field trials (done 2026-12-04)
`trial init` (the kit: `trials/README.md` with the three scripts, `trials/report.schema.json`), `trial start --agent --script`, `trial report --answers`, `trial stop`, `trial list`; every CLI and MCP call logged while a trial runs; the report (fixed JSON plus a page: time to the first useful action, dead ends with the exact call and reply, per-tool time and size with slow and wordy flagged, channel round trips, the agent's own words); the dashboard's Trials page; the person-side input path (`--as person`, `mcp --person`: human-mode tools whose input the Workbench takes as the person's). Tests: `src/record-tools/trial.test.ts`, `trial.e2e.ts`, the Workbench e2e.

### Phase 64: Mac, Linux, and polish (Mac and Linux done 2026-12-04; polish below)
One desktop driver over three accessibility APIs: Windows (UI Automation), Mac (`src/driver-mac`: JavaScript for Automation through System Events, Core Graphics input) and Linux (`src/driver-linux`: AT-SPI through a Python helper, X11 input). Each platform's tree is mapped into the one shape the driver reads; apps as contexts and the Workbench's desktop sessions pick the platform's backend. Linux runs on real apps in CI (`linux-desktop` job: gedit on a virtual display); the Mac backend is checked on recorded trees and waits for a real Mac. Instructions: `docs/desktop-mac.md`, `docs/desktop-linux.md`. The first field trial's findings were fixed where they were plain bugs (`docs/trials/`).

## Roadmap in progress (Dan, voice, 2026-12-04 from 10:42)

Built from the test bot's three investigation reports and round 10 (the open items are listed in the session of 2026-12-04 10:42), one topic at a time with Dan.

Status (built unattended 2026-12-04 17:51 onwards; every judgment call in `docs/review/build-2026-12-04-roadmap.md`): built: start-up timing, the trial cleanups, settings and keys, the master and launch blocks, remember and the value map, masking, triggers and the tracked map, locks, human mode, the style dictionary, picked blocks, tense on checks, element types and quantities, colons and periods, named selectors as flows, apps as folders and the one run block, memory while paused, deltas on references and the payload editor's patch-back, the dashboard's versions, one search, links and timeline, obscured content (closed shadow roots through DevTools, steps acting inside them, canvas text), and in the Workbench: hints, quantities and plurals on the element pill, "since the last block", the running block, triggers in the log, the run list, the E-shaped master block with Playwright's config, the launch block. Still open from the locked items: the recorder and shield in an isolated world in every frame; trigger, lock and remember blocks of their own in the Workbench; the Workbench side of deltas (pill colour, the three-way choice, the tree); the master block framing the main editor.

- Masking: decided (`docs/design.md`, Templating, "Masking"). To build: the mask map with fixed ids, values walked down, the screenshot part, the short-value setting, and the mark on values typed into steps.
- Obscured content and the passive detector: investigated (`docs/research/obscured-contexts.md`: DevTools reaches closed shadow roots and every kind of frame; an isolated world records and shields passively, also in sandboxed frames without scripts). Build order (Dan, voice, 16:55: left to Claude): recording and the shield in every frame first (a person's clicks are never lost), then the snapshot through DevTools, then human mode on top of it, canvas text last.
- One composite for every surface (Dan, voice, 23:21): researched in `docs/research/composite-universal.md` (first pass) and in depth in `docs/research/composite-deep-research.md` (one merge engine over pluggable sources, provenance per field, the UFO2 fusion rule with OCR as a cross-check, bulk sources per surface, weighted re-identification, a 10-step build order and 10 open questions). Waiting for Dan.
- Compositing in general (Dan, 00:17): `docs/research/compositing-principles.md` surveys browsers, scene graphs, USD, GIS, document formats, fusion theory, pixel grounding and lazy computation, then ranks 13 ideas for PlayBlocks. It flags a possible bug: `locatePicture` crops a device-pixel screenshot with page-unit boxes. Waiting for Dan.
- Existing features as views of the composite (Dan, 00:48): locked with the rest of the composite rebuild below.
- The composite as the default for human-mode steps: investigated (`docs/research/composite-as-default.md`). Agreed in talk (Dan, voice, 12:44 to 12:53), to build after the order is set: human mode is a filter on what the query finds (the query finds candidates, the human view keeps only what a person could see or scroll to; an element that exists but cannot be seen fails with why); a query that is plain Playwright runs on Playwright, with the human check on top; the composite is the offline copy queries (XPath included) run on, captured again only when the page changed (the change watcher; the screenshot compared for canvas and animations).
- Human mode and full mode (Dan, voice, 17:00 to 17:10, locked):
  - Reach: human mode covers everything that touches the screen: finding, checking and acting on elements (`is displayed` included), limited to what a person could see and do. Service calls, running flows and data steps are not affected, since a person would not do those by hand. It is a way of testing, not a limit: some scripts want it, some do not, and agents choose either mode freely.
  - When human mode cannot see an element (covered, hidden): a setting with three choices, `human, strict` (the step fails; the default), `human with fallback` (full mode for that step, with a warning or soft failure in the log) and `full`. It is an ordinary setting: on the master block, inherited, overridden or pinned on any step, with the usual reach (this step, its nested steps by default, the steps after it).
  - How full mode shows: every block running in full mode has a coloured outline, whether it set full mode or inherited it; the block that sets it has a stronger outline, so the start is visible. The block's info says it runs in full mode, why, and where that came from.
- Keys by system (Dan, voice, 17:15 to 17:20, locked; settles this morning's open question on "Control" on a Mac): `Control` always means the real Control key, on every system, and `MacControl` goes. One key block has a slot each for Mac, Windows and Linux and presses the one for the system it runs on. The built-in shortcuts (`Select all`, `Copy`, `Paste` and the like) are made from that block, so opening one shows exactly which keys it presses, and people make their own the same way.
- Locks and throttling (Dan, voice, 17:10 to 17:22, locked; settles this morning's open question on desktop input taking turns per action):
  - One lock block, the only special part; everything it locks on is ordinary logic. The block wraps the steps it guards (a login, a service call, a whole test) and holds its place while they run; other runs reaching it wait their turn.
  - Its key is any ordinary expression built from normal blocks (the host of the current page, the login, a URL matched by a pattern, a port, the machine). Everyone passing through who works out the same value shares one pool; a different value gets its own pool, without anyone listing values up front. Pools are shared across all runs by default (parallel workers, and runs on other machines).
  - Its rules: how many at once (slots), or fully exclusive (one); the gap between entries; a weight (a heavy block takes two of the five slots); and, under advanced, a longer gap once more than a given number of slots are in use. Shown as just the slots by default.
  - Common cases are ready-made combinations of the lock block and ordinary logic, not blocks of their own: the shared desktop is a lock keyed by the machine, fully exclusive, held for the whole test (replacing today's turn per action); "at most 5 browsers on this VDI" is a lock keyed by the machine with 5 slots; a weak QA portal is a lock keyed by its host.
  - A new read-only value: the machine where the action takes place (where the browser or the desktop runs), separate from where the run started (`$SYSTEM`).
  - For after this build (Dan, voice, 17:20; noted, not to investigate now): timing and timestamps as values ordinary blocks can read and compare (how long a response took, when something last happened), so adaptive throttling, such as slowing down when a server answers slowly, can be built from normal blocks.
    Locked (Dan, voice, 2026-12-05 02:15); built the same night for named blocks (`$startedAt`, `$endedAt`, `$runs`, `$took`, `$since` on the step record; unnamed blocks have no name to read them by): every block keeps fixed times, when it started and when it ended, plus how many times it has run; worked out only when read: how long it took and how long since it ended (or since it started, while running). Read-only values any block can use (a lock's gap that adapts to how long the last login took). Light: the log already records starts and ends.
- A test called by path (Dan, voice, 17:25 to 17:28, decided): it stays its own Playwright run in a new process, with its own pass or fail and records; no running it inside the caller. Its start is made as cheap as possible instead (done: a lighter import; Node's compile cache was tried and removed, since saving it at exit cost Windows more than it saved; measured per step in `timing.json`).
- The desktop dialog wait (Dan, voice, 17:30, locked): `accept/dismiss the next Dialog` keeps how it works, and its 3 seconds become an ordinary setting on the master block (dialog wait), inherited and overridable like any other, and settable for one run through a `PLAYBLOCKS_` variable in the launch block.
- The coverage check (Dan, voice, 17:35, locked): the everyday check stays as it is (every feature has at least one test somewhere). A strict full-coverage mode, run only when Dan asks and never on every build, also requires each feature to have a test in the demo project (written as a user would) and in the Workbench.
- Cleanups from the agent field trial (Dan, voice, 17:37 to 17:45, locked):
  - Listing what PlayBlocks can do: the default is a short index of broad groups (sessions, steps, records, dashboard, data …), one line each on what they are for; an agent asks for a group to see its operations, and for one operation to see its full help. Nothing is read all at once.
  - How a sentence is read: a quoted part is reported as a `value`, never `exact`, with its quote kind (double, single, backtick), the matching rule that applies (for double quotes: case and extra spaces ignored), and its role (an element's text, one of its attributes, or a value standing on its own).
  - The static dashboard: built into one fixed folder inside `.playblocks`, its path printed every time; with no runs yet it is still built, with a clear "no runs yet" page.
  - A run's record and its failure diagnosis are one command: opening a failed run's record includes its diagnosis.
- Attended regression (Dan, voice, 17:46, locked): checks that need a real desktop and a person (the Windows checks waiting for a real PC, and the Mac desktop checks: GitHub's Mac runners cannot grant the accessibility permission) are a separate regression, run only when Dan asks, apart from CI. Who runs the first Mac check is held for next time.
- Cleanup and retention of run data (Dan, voice, 2026-12-04 17:42; locked 2026-12-05 02:10; built 2026-12-05: `src/records/prune.ts`, run by the first worker of a launch, since the reporter cannot read the master block; `records pin`): local run records are pruned at the start of each run, oldest first, when either limit is passed: 3 days or 2 GB (master-block settings `keepRunsDays` and `keepRunsSize`). The newest run and pinned runs are never pruned. The published dashboard is not affected.
- Shared selection and a style dictionary (Dan, voice, 17:10 to 17:14, locked): the blocks a person selects in the Workbench, one or several, are part of what agents see of it, so "what is going on here", "test this block" or "what is in this log" refer to them directly. Every visual style in the blocks (the full-mode outline, the inherited look, a trigger's colour …) has one entry in a shared dictionary with its meaning; the block's info shows it and agents read the same entry, so both always explain a style the same way.
- Brief content (Dan, voice, 12:53): the change watcher catches an element that shows for a moment (a toast, a pop-up) and keeps a small snapshot of it, so a check can ask about the past. Every check gets a tense, as one option beside its negation (Dan, voice, 12:56 to 13:01), not only visibility: `has value`, `contains`, `is enabled` and the rest. Present: `is visible`, `has value "x"` (now, as today). Past: `was visible`, `had value "x"` (at some moment since the last block; it may still be so now, since what shows now also showed a moment ago). New: `has appeared`, `has become "x"` (not so when the last block started, so at some moment after: a second "Saved" toast, not the old one still fading). Negation is the other option, and combines with every tense: `is not visible` (now), `was not visible` (at no moment since the last block: no error flashed even briefly), `has not appeared`. "Was there and is gone now" is two checks: `was visible, and is not visible`. The time window is a third option on every check (Dan, voice, 13:06): by default "since the last block", shown on the block next to the tense (a small "since last block" label, so nobody reads `was` as all time); it can be set on the check (`was visible in the last 5 seconds`), and then reaches as far back as the change log keeps. Otherwise nothing older than the last block counts. Cost: a sentence is read whole before it runs, so a past-tense check's target is known in advance and watched closely from the start of the last block (look-ahead); a check that opens a new step relies on the change log and the last snapshot, which catch toasts and value changes. Steps without a past tense pay nothing. No new setting. In the blocks: a dropdown on the check (is, was, has appeared); in code, an option on the check.
- To investigate (Dan, voice, 13:06): one predicate language under selection filters and checks. Today selection has its own filters (`the Link starting with "Enter"`, `containing`, `ending with`, states such as `the disabled Button`, and `where "<query>"`), and checks have theirs (`has value`, `contains`, `is enabled`). The idea: each is a predicate on an element, with the same options (negation, tense, time window); a selector is "the elements for which it holds", a check is "this element holds it", and a condition (`if ...`) is either. So any check could filter (`the Textbox that had value "a"`) and any filter could be checked. Blocks keep the two looking different, so people do not mix them up. Dan's model (voice, 13:15): everything is a filter on a set. `the Link starting with "A" is displayed` is links, then starting with A, then displayed: a node set, maybe empty. On its own it is just a value; an empty set is false, like zero or an empty string, never an error by itself. Only what uses it decides: `ensure` / `verify` fails on false (as it already does for a template that resolves to nothing), `if` takes it as a condition, `save` keeps the set, `click` needs exactly one. An error names the filter that emptied the set ("3 links start with "A", none of them is displayed"). Two points to settle: (1) "not" on the whole statement and "not" as a filter differ when nothing matches: `the "Error" Text is not displayed` should hold when there is no error at all (no element of the set is displayed), while `the Links that are not displayed` is a filter (the hidden ones); (2) with several matches, a plain statement means at least one, `every` means all of them, and `exactly N` / `none` are counts. To find out: which predicates and options each side has today, what past tense costs in a selector (history for every candidate, not one target), and how the sentences and blocks would read.
- To investigate, the same thread (Dan, voice, 13:25 to 13:37): every form is a filter that gives back a set. `containing` / `contains` / `contained` (and every other check) are one predicate; `contained` keeps what matched at any moment since the last block, now included; whatever uses the set (ensure, verify, if) reads it as true or false. The structure under a sentence is explicit and language-free: a check wrapping a chain of filters, with any / all / none / a count as its judgement; English word order is one way to write it, other languages get theirs (the grammar is already data in one place). Ordinals become filters too ("keep only the 2nd"), and every filter is its own pill nested in the one it applies to, which makes the order visible: `2nd of (Links containing "A")` differs from `(the 2nd Link) containing "A"`. A pill sees only the set handed to it, so an empty set stays empty and nothing else needs context; a later pill can add to a set (`or`). The blocks show a chain as one line by default and open into the full nesting on a click, with pills that can be dragged in and out. Added (Dan, voice, 13:37 to 13:48): how the division between pills shows in the text and the blocks (parentheses around every pill, or something lighter such as colour or spacing) is a detail to tune; the logic comes first. Actions are the last step that uses a set too: `click` needs exactly one element, and zero (or several where one is expected) is PlayBlocks' own clear error naming the filter that emptied the set, the same on every driver; `click all (...)` clicks each; `click any (the Button, or the Link, or the Dropdown)` succeeds when one is found and clicked, and fails when one was found but the click failed; `none` does nothing. Context phrases are filters as well: `in the "Orders" Table, ...` gives a set that the following phrases and steps filter within, evaluated only when something uses it (open: what a context that matches several elements means: all of them, or an error as today). Conditions and errors: every branch of an if block has one dropdown, `if`, `try` or `softly`, on `if`, `else if` and `else` alike (`else try`, `else softly`); `try` swallows an error and is false, `softly` records the failure and goes on; the body is optional, so a lone `try` just swallows the error (an `if` with no body gets a hint). One mechanism underneath for every error, the one each block's "if it fails" setting already uses for flows and service calls. To find out: whether the sentence text can always be written back from any nesting without parentheses in common cases (and with them otherwise), what today's single element pill (category, name, states, ordinal and context in one) turns into, and the cost of applying filters one after another.
- Dashboard, versions (Dan, voice, 14:00, agreed): each run records the Node, Playwright and PlayBlocks versions it used (`launch.json` has them; the index gets them too, so the dashboard and `dashboard query` can show when an error started, for example after an upgrade), beside the Git commit it already records. The application's own version: an app's definition says where its version lives (a meta tag, footer text, a version endpoint); when a test opens or logs into that app, PlayBlocks reads it once and records it as run metadata, which tests never use and the dashboard and agents do. No guessing from the HTML; at most a Workbench hint suggesting a likely spot.
- Dashboard, one search (Dan, voice, 14:23, agreed): the search lives in one module owned by the dashboard, written to run in the browser and in Node (no file access, no browser-only features). The page uses it on its own, also on GitHub Pages where nothing runs behind it; the CLI and MCP load the same file directly (no page, no browser). Today's two copies differ (`src/dashboard/query.ts` and the page's `KEYS` in `app.js`: `run`, `scope`, `kind`, `steptag`, `test` versus `text`); they become one, plus a `log:` key for log messages. The browser and Node use different SQLite engines, so tests run every query on both.
- Dashboard, links and polish (Dan, voice, 14:24, agreed): a run's parent, its reruns and its launch become links when the target is in the index; a run's trace opens directly when the hub serves the dashboard, and stays a copyable command on GitHub Pages. Beyond that, a polish pass on the dashboard and the Workbench, linking and the GUI as a whole, so they read and feel like a finished commercial application: consistent links between runs, launches, tests, entities and steps, clear empty states, and the graphite-and-amber look applied throughout. Emphasis (Dan, 14:25): the timeline and finding things with the search, and how everything links together. Clicking any item (a run, a test, a step, a business entity, a launch) highlights it and what it links to on the timeline, where bars are as wide as the time they took, and opens a panel at the bottom with all its details. The tree (launch, test, steps) and the links (entities shared between tests and scripts, reruns, parents) are shown visually and respond at once, so a person can follow how a test, its scripts and the business entities they touched connect.
- Tracked values, triggers and one shared cascade (Dan, voice, 14:26 to 14:38, agreed):
  - A tracked map: one global map of things saved to the run's log for later analysis, such as case IDs, account numbers, or anything else worth following (not only business entities, which become one use of it). Not scoped to a test or a step; tests can read it; the dashboard links runs through it (the same ID seen in two runs, two scripts). Roles can mostly come free: an ID seen for the first time was likely created in that run, one seen before was reused; a step can still say the role outright (created, reused, modified, closed).
  - Triggers: a flow attached to a test, a flow or any block, which runs when something happens instead of at a fixed point. Its first step is one cheap condition (a URL change, a page load, a change on the page, after each step or phrase, or every so many seconds); only when it passes does the rest run, with ordinary blocks (checks, conditions, reads), typically saving what it finds to the tracked map. Built to stay cheap: one condition per trigger, a value recorded once and again only when it changes. Agents can write triggers by studying where the values show. Hooks run at fixed points, triggers when something happens; they share one machinery. In a run's log (Dan, 14:40), a trigger that fired shows as a block of its own colour, inserted where its condition was met, with what it did inside; it is not replayed as part of the test. Replaying or rerunning: the old trigger blocks are skipped and greyed, marked "fired here last time", and the new run's log shows wherever triggers fire this time, if at all. Limits and running alongside (Dan, voice, 14:41 to 14:48, locked): besides its condition, a trigger has built-in limits: fire at most once, a minimum gap between firings, a delay before it starts checking. A trigger can run alongside a step that is still going (a step running 30 seconds, a loop past 50 passes), look at the page, and stop the step; it chooses what follows: fail the test with a clear "took too long" error, or end just that step, run a cleanup and continue. Stopping a step ends it cleanly, never with the browser half-acting. Triggers that run alongside show in the log as a side lane branching off the step they watch; a whole-test one (the test's total time) runs beside the whole test. The default time and repeat limits become built-in triggers on the master block, inherited, overridable and removable like any other, separate from the limits a block sets itself (`repeat until`, a repeat's maximum). Reach is one small option on any hook or trigger, tucked away until opened: this step only, its nested steps (the default), the steps after it, or a combination.
  - One shared cascade for everything that cascades: the waits, the focus rules, hooks, triggers, audit and diagnosis. Global items apply everywhere and can be switched off lower down. Opening a step shows everything that applies to it, in two states only: defined on this step, or inherited from above (with a subtle look and a link to the step where it is defined). Changing or removing an item on a step applies to that step and its descendants, unless one of them overrides it again. "Pin here" is an action, not a state: it copies an inherited item onto the step, which from then on is defined there and no longer follows changes above. Same look and wording everywhere.
- The value map and "remember" (Dan, voice, 14:52 to 15:06, locked):
  - One value map for the run and one for the current test (no third map across runs: a value that must outlast the run is saved to an ordinary data file, on purpose and in Git; the dashboard stays for analysis). The masking plan's mask map is this map.
  - Each entry has its fixed id, its value, when it was saved, where it was saved from (the step or flow), for the run map which test saved it last, and attributes: masked in logs, masked in screenshots, masked regardless of case, remembered, and later ones as they come.
  - "Remember" is a toggle on any block that works out a value (a GUID, say): the value is worked out once and reused. Options: within which block (a loop, a parent step, or the whole test, which acts as the top step); it is reused while inside that block and worked out fresh the next time the block starts (within the loop: one GUID for all passes of that loop, a new one when the loop runs again; within the test: one for the whole test). An optional maximum age: a value older than that is worked out again and saved with a new timestamp. No refresh rules driven by flows.
  - Separate from the save options, not folded into them. Today's save options stay as they are: `as a single value` (replace), `as a constant` (the first write wins and a later one is an error; there is no quiet constant), `keeping the last N` (roll), `keeping the first N` (later saves ignored quietly, so `keeping the first 1` is the quiet "first write wins"), `keeping N at most` (error when full), `keeping … only` / `requiring …`, and where it is saved (`to the step`, `to the parent step`, `to the test`, `to the run`). Those say where a value lives; "remember within" says when it resets.
- Element types (Dan, voice, 15:07 to 15:28; draft, not locked, Dan still thinking): "category" is renamed "element type" (Button, Textbox, Window …). An element type is a flow that receives the whole description (the quoted text, `containing`, `starting with`, `ending with`, `matching`, states, attributes, values) and returns a query, or a node set, for wherever the step is: DOM elements, browser-level things (Window, Tab, Alert: a Window "containing" text means its title), or an operating system's controls. Each type has a base (a tag, a role, an attribute, an image, a colour, combined with the usual AND / OR / NOT) giving a node set; then default modifiers apply: quoted text before the type is the whole text (quote rules for case and whitespace as everywhere), `containing`, `starting with`, `ending with`, `matching` (a pattern; it exists today as `matching "…"`). A type overrides only what differs for it (for a Textbox the quoted text is its label and `with value` what is typed in it; a custom "Toast" matches its message, a "Card" its heading), with blocks and conditions. Position (`the 2nd`), context (`in the 2nd Row`) and reading an attribute (its `href`) are outer pills, the same everywhere. A named selector is an element type with nothing passed in, so the two merge. Element categories group the defaults: page elements (the DOM), browser elements (Window, Tab, Alert; few enough to define one by one), operating-system elements (Windows, Mac, Linux); a type inherits its category's defaults, like the settings cascade. Categories are flows too. What they read is passed in implicitly: the operating system (`$SYSTEM`, fixed for the run), the browser in focus (`$BROWSER`, live, read after each phrase), the app (`$APP`), and the step's current context (the frame, app or element a context phrase scoped it to), all of which exist today. Locked (Dan, voice, 15:34): with no position given, a visual category (page, browser, desktop) takes the first match in reading order, as people speak ("the Last name Textbox" though another sits further down), and the data category takes the last one, the most recent; a category may instead always give the whole list. Several matches with the first taken is not flagged in an ordinary run, only shown in trace and diagnosis mode for whoever is troubleshooting. Draft: alternate names and plurals (Dan, 15:34). One definition per type, with its alternate names listed on it (Toggle, Checkbox; Dropdown, Select; Text box, Textbox), so a type that looks different but is found the same way is one definition under several names; today aliases are separate copies in `categories.ts` (`textbox` and `text box`, `dropdown` and `select`) and there is no Toggle. Plurals: `s` and `es` work today; a type may name an irregular plural. Locked (Dan, voice, 15:36 to 15:45), and it revises the quantifier item above: `every` and `all` mean the same everywhere and are interchangeable (no warning, since nothing goes wrong either way); the blocks steer to the natural form by shape: `every` is a dropdown on the action (`click, every`: once per item, each with its own log line), `all` sits on the filter and hands over the whole set (`click all Buttons` clicks each one, so it is allowed too); checks read either (`ensure all Buttons are enabled` = `ensure every Button is enabled`). The quantity belongs to each item, not to a list: `click (all Buttons, the Dropdown, and the 2nd Link)` keeps each item's own quantity, so plurals mean something; the type underneath stays Button, and the quantifier decides the grammar in the block and the saved sentence alike (`all Buttons`, `no Buttons`, `exactly 3 Buttons`; `any Button`, `every Button`, `exactly 1 Button`); reading a typed file accepts either form. A plural with nothing to say how many gets a hint. Loops: `for every Row` and `for all Rows` loop the same way, over elements or data; without a colon the nested steps repeat, with a colon each item becomes their context (the locked colon rule). Aliases, inheritance and declared plurals (Dan, voice, 16:01 to 16:07, locked for the next build): an alias is an extra name on the same element type (Text box for Textbox), one line, nothing else changes. Inheritance is for a close relative: Toggle calls Checkbox's flow like a function, passing on the quoted text and the modifiers, gets its query back and adds filters before or after (for example also matching switches); it may do so only for page elements and define desktop toggles separately; copies never drift, since one definition serves several names. Each element type declares its singular and its plural name; the Workbench pre-fills the plural with an "s" or "es" suggestion that can be changed; nothing is guessed afterwards: the blocks show the declared word and a typed file is matched against exactly those names.
- Status 2026-12-07 (batch 5, `docs/review/build-2026-12-07-batch-5.md`): element types are definition blocks as data (routes, a routing slot per comparison word, variants with references and conditionals; `extends`/`also`/`only` refused), the default catalog ships, the words-first locator is each type's default route; sub-composites of a region are not built yet.
  Locked (Dan, voice, 15:59), and it revises the plural part just above: choosing the plural is a deliberate act and means more than one, as in plain English. `ensure Buttons are displayed` means at least two, all displayed; `ensure any Button is displayed` at least one; `no Buttons` zero. `click Buttons` clicks every one (and fails with fewer than two); `click any Button` clicks one if there is one and does not fail when there is none. The plural shows in the block with an "s" and a slightly different colour, so it is never missed. A plain plural needs no `all` in front. Lists (Dan, voice, 16:01, locked for the next build; plurals, lists and the meanings of all, any and every as a whole are to be looked at again closely after that build): a list is marked by "of": `any of (...)` (at least one item is true), `all of (...)` (every item), `none of (...)` (no item), each item keeping its own quantity: `ensure any of (the Link, Buttons, the Dropdown) are displayed` passes on one Link, or two or more Buttons, or one Dropdown, and a single Button alone fails. `any` with no "of" belongs to a single element type only (`any Button`). For actions: `click Buttons` / `click every Button` clicks each one; `click any Button` clicks one if there is one and does not fail on none.
  Reviewed after the build (Dan, voice, 2026-12-05 02:13): kept as is. In a list, `any`, `all` and `none` apply to each item, and a plural item still means at least two (`any of Link, Buttons, Dropdown`: the Buttons item counts only with two or more; write `Button` when one is enough). The `plural-means-two` hint covers a plural that matched one.
- Global settings in the master block (Dan, voice, 16:10 to 16:17, locked): `playblocks.settings.yaml` goes away (nobody uses PlayBlocks yet, so nothing to migrate). The global settings are the master block, a real custom Blockly block saved as a flow in a `pb_settings` folder at the project root, found by plain Playwright runs and by the Workbench alike. Its header holds the settings (the waits, focus, `liveCache` …); inside it go hooks, triggers and conditions. Every test and flow runs as if nested inside it, so settings, hooks and triggers cascade from it like from any parent block. `byOs` and `byDriver` go: a different value on Windows or for a desktop app is an ordinary condition inside the master block or any step, reading `$SYSTEM`, `$BROWSER` or `$APP`. A called flow is not nested in the step that calls it (it is a separate definition run with the map passed), so it sits under the master block; the run block has two toggles: "bring my settings" (on by default: the caller's settings, hooks and triggers reach the flow, its saved values stay sealed) and, tucked away and off by default, "run as if nested" (everything passes, saved values included, exactly as if the flow were a nested block); so data passes only explicitly unless someone deliberately turns that on.
  No exceptions (Dan, voice, 16:22, locked): every PlayBlocks setting is a setting in the master block or on a block (`liveCache` too, one more row beside the wait times, under "advanced"), saved in those flows, editable as text without the Workbench and as blocks in it, read the same way by plain Playwright runs, sandboxes and the Workbench, and part of the one cascade (inherited, overridden, pinned). Nothing PlayBlocks reads as a setting lives outside that. The launch block (Dan, voice, 16:23 to 16:33, locked; named so because "run block" already names the block that runs a flow or a test): a special block that always exists between the master block and every test, and is never saved to any file. Each run fills it from outside: the `PLAYBLOCKS_*` environment variables in CI (`PLAYBLOCKS_DIAGNOSIS`, `PLAYBLOCKS_OVERRIDE`, …), and in the Workbench the person's choices (headed, base address, pace …), which the Workbench edits in that block directly (so `.playblocks/prefs.json` goes too). Its values override the master block's defaults through the ordinary inheritance; one mechanism, and nothing temporary leaks into files. A value pinned on a step beats it, as a pin beats everything above it; where CI should still win, a condition does it ("if the run says diagnosis is on, turn it on here"), with no second kind of pin. Every run starts with it empty; only variables starting with `PLAYBLOCKS_` are read into it (the prefix stays long so it can clash with nothing); one set system-wide (in Windows, say) reaches Workbench runs too, since the Workbench passes its own environment on; the operating system and the like come from the read-only system values instead. Layers, each overriding the one before: the master block's values, then the environment, then the Workbench's choices. It shows one row per setting with its final value and a small tag saying where it came from (master, environment, Workbench); a click opens the layers underneath in order, the overridden ones crossed out. Editing a row in the Workbench changes only the Workbench layer. Playwright's config (Dan, voice, 16:33 to 16:39, locked): `playwright.config.ts` stays exactly as Playwright expects (plain `npx playwright test` reads it before PlayBlocks loads), and is not merged into the master block's file. The master block is E-shaped: its top slot holds the Playwright config as a fixed block of its own colour that cannot be dragged out; its header holds the PlayBlocks settings, hooks and triggers; its lower slot holds all the tests and flows, which inherit from it. Playwright's values behave as constants: editable in that block (simple values such as workers or headed as form fields, which rewrite the file in place, keeping its layout and comments; anything complex, or worked out in code, opens as text in its own window, like other data), never overridden by a step or a flow (Playwright reads them once, before any test), and settable for one run by the launch block where Playwright accepts that at start (workers, headed …).
- Memory while paused (Dan, voice, 16:40 to 16:42, locked): at a breakpoint (Workbench runs only, as today), a special block shows the value maps as a tree (the data editor that already exists), layer by layer, masked values still masked, and lets the person edit them. A paused test waits for the Workbench's resume file (`.playblocks/resume.json`, written beside `paused.json`); the edits ride along in it, and the test saves them into the current step's map before it continues, so they inherit downward like any other save. Each edit goes into the run's log as a change the person made. No new channel is needed. For agents: small reads and writes of named keys, masked, never a full dump.
- Deltas on references, call overlays included (Dan, voice, 16:43 to 16:46, locked): any referenced data (by key, path or file; a call's example payload is one case) is edited the same way. Editing a reference asks what to do: change it just here as a delta (the default), make one's own copy, or edit the original. A delta keeps the pill a reference, in a different colour, with the changes (set, delete, blank, required, linked fields) layered on top, shown as a tree; it is reconciled with the original whenever that changes, so nothing stale comes back. A set of changes several tests need can be saved as its own named piece and reused. Each delta also records what it was built on: the Git commit of the original file at that moment and the file's content hash (so an uncommitted original is pinned too). It is not used to sync anything; when the original changes later, people and agents see which version the delta was made against, and can adapt the delta to the new version or go back to the old one.
  The payload editor (Dan, voice, 16:47 to 16:50, locked): one tree editor for JSON, YAML and XML bodies alike, built on the existing data editor. For deltas nothing is ever rewritten (the changes are kept apart and applied when the request is sent). For editing an original, the tree holds what plain data cannot (comments, CDATA, processing instructions, declarations, attributes) as special nodes with names that cannot collide with real ones (`_comment` and the like), and only the parts that were touched are patched back into the original text, so everything else stays byte for byte. This needs a parser that remembers where each piece sits in the file (today's XML parser drops those details); to be done without adding a heavy library.
- Named selectors (Dan, voice, 14:50, agreed): no `.selectors.yaml` file type, as for apps (no special suffixes; everything is data or flows). A named selector is a small flow that returns a query, reached by key or path like anything else, editable in blocks, free to choose a different query by app, browser or environment. Not cached: it runs each time it is used (well under a millisecond), so it stays dynamic.
- The master block (Dan, voice, 14:39, for the Workbench design pass): the global settings are the outermost block, framing the whole editor, with every test nested inside it, so the cascade looks the same at every level. Normally a slim frame round the editor; opening the global settings opens it into a full block header holding the global configuration.
- Folders, the run block and apps (Dan, voice, 14:00 to 14:18; locked at 14:18; it replaces the kind folders of Phase 31 (`data/` with `users/`, `apps/`, `calls/`, `flows/` … mounted by kind) and apps as plain YAML data):
  - Folders are plain organisation. There is no difference in kind between a service call, a navigation and any other flow; the Workbench suggests a layout (`calls/<app>/…` and so on) and offers to put a new flow there, but nothing is required or fixed by environment variables.
  - A pattern, not a restriction: plain JSON, YAML and XML files stay reachable everywhere, by path, by key or through the data tree, from these flows or anywhere else. Service calls stop being a kind of their own and are ordinary flows.
  - One run block for everything: run a flow (part of this test, sealed, gets its map) or a test (a standalone run), chosen by path, by key, or from a list the Workbench fills by reading the folders as they are (no running needed): `calls`, then the app, then its named flows. Waiting for it is the default; it can run in the background instead.
  - An app is a folder: its flows (log in, navigate, read the version, log out …) and its data. Data can be typed in as values, or be a flow that works values out when it runs (for example the address and user for the current environment: qa, dev), with side effects allowed; reached by key from anywhere (`{{Portal.url}}`), its stacks run as steps (`log into the "Portal" App`). Plain Playwright runs all of it; the Workbench only shows and edits it. While editing, field names come from reading the flow's save steps; a value worked out by a flow shows as "worked out when run".
- Colons and periods (Dan, voice, 13:48 to 13:55, locked): a colon passes the set the phrase before it found as the element context to what follows, whether that is the rest of the sentence or the steps nested under it (as the repeat's colon already does for its rows); a colon mid-sentence is shorthand for nesting. It belongs to sentence steps whose phrase finds something (a context phrase, a repeat over elements, later perhaps data steps); a step that runs a flow takes none, since the flow is sealed and gets only its map, and steps under it are ordinary follow-ups. Values are unchanged: nested steps inherit every ancestor's saved values, nearest first, and a parent never sees a child's; the colon only adds the element context. Periods have no meaning: none in the sentence text, a stray one at the end is ignored, and the blocks may show where a sentence ends.
- Quantifiers and loops (Dan, voice, 13:15 to 13:24; decided for now, Dan still thinking): checks on a whole set use `any` (at least one; the plain statement's meaning), `all`, `none` and `exactly N`: `ensure all Links starting with "A" are displayed`; in the blocks, a dropdown at the front of the element pill. Under the hood `all` is set-level: the set, filtered by NOT the predicate, must be empty (one operator on top of an ordinary query). `every` stays only for doing something per item (`repeat for every Row`, `click every Checkbox`) and has no minimum: zero items means zero passes. `repeat for any` goes away (it is the form that allowed zero today, while `every` required at least one). Needing at least one is a check before the loop, with a count: today `ensure the number of Rows in the "Orders" Table is at least 1` (Dan suggested a form with `count` after what it counts, for elements and for data, which is still open). The Workbench, never a plain run, offers it: dropping a `repeat for every` without such a check shows a suggestion to add one before it, filled in. This is the first hint of a general hint system (below), not a one-off.
- A general hint system (Dan, voice, 13:25), alongside the info each block already has: a hint is a rule with a condition on a block, a sentence or a setting (here: a `repeat for every` with no count check before it), a short message, and optionally a fix applied with one click (the sentence to add, filled in). Hints live in one registry, like block info, so later ones (other syntax, steps, configurations) are added the same way; the Workbench shows them on the block they concern, each can be dismissed (and turned off by kind), and the agents' tools return the same hints with `parse` and `spec` checks. Plain test runs never see them.
- The running block, highlighted (Dan, voice, 12:56): in the Workbench, the block running now has a highlighted border that moves along as a run goes, live, and when a past run's log is replayed or rewound (every phrase and step is already logged with its time).
- Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness.

## Composite rebuild (Dan, 2026-12-05 00:49: "lock anything you recommend regarding the composite snapshot")

Status 2026-12-05 02:00: C1 to C5 done (C5 Windows only), C6 first part, C9, C12 override layer; all four CI jobs green at 1b28517. Waiting: C6 per-node check and C7 desktop events (a real desktop), C8, C10, C11, the rest of C12.

Locked from `docs/research/composite-deep-research.md`, `docs/research/compositing-principles.md` and the Grok cross-check (chat, 00:44). Design in `docs/design.md`, "Composite snapshots", "The rebuild". Built in this order; each step ships only with `npm run check` and all 4 CI jobs green. Steps marked (desktop) need a real Windows, Mac or Linux desktop to confirm beyond CI.

- C1 (done 2026-12-05: `src/snapshot/corpus/`, `scripts/composite-metrics.ts`, baseline 44/46 queries and 175/176 re-finds; known misses: a WinForms label named a far slider, a generic text, one structural re-find). Fixture corpus and baseline metrics: real dumps (WinForms Pane case, Notepad, Calculator, browser pages, a Mac and a Linux dump when available); per-source ms; not-located and wrong-element %. No runtime change.
- C2 (done 2026-12-05: `src/snapshot/frame.ts`, `frame` and `frames` on snapshots, `BrowserDriver.picture`; the wrong crop at ratio 2 confirmed and fixed, `src/steps/picture.e2e.ts`). Frame of reference: every snapshot and picture records viewport, scroll, device pixel ratio, window origin, monitor scale, and capture times; nested frames keep offset and scale to their parent with a cached inverse. Picture queries take CSS-scale shots and crop with the recorded frame (fixes the likely wrong crop in `locatePicture`).
- C3 (done 2026-12-05: `src/snapshot/sources.ts`, `policy.ts`, `merge.ts`; drivers report their source with time, nodes and cuts; label pairing one-to-one). Source records and one merge engine in `src/snapshot`: drivers emit records; merge by native id then geometry; classifiers run once (role refinement, secret field, label pairing); `from`, `suspect` (with a numeric residual: box overlap and fill, threshold gives the boolean), `cut`; `sources[]` with ms, nodes, budgets; one per-field policy table holding source precedence, conflicts kept as alternatives (full view and run records; a short reason in human view); a source registry with derivation edges; cascades answer yes, no or unknown.
- C4 (done 2026-12-05 for the live readers: picture queries, closed-root and canvas-text stand-ins and page data share one capture per phrase, `src/steps/capture.ts`; judgment call: the frozen page, screen blocks and masked screenshots keep their own capture code, since each needs something the composite does not hold (styles and assets; a full-page picture for likeness; pixels to blank), and they now share the frame of reference instead). Existing features become views or exports of one capture: frozen page, screen blocks, picture queries, masked screenshots, closed-root and canvas-text stand-ins, the tense change log, the watch stream, the human view levels. Behaviour unchanged.
- C5 (Windows done 2026-12-05: one cache request per tree with the walk as fallback; on CI it returns the same Character Map tree as the walk, and on CI's tiny trees it is no faster (101 and 111 ms against 40 and 102 ms): the win needs a large tree, to be measured on a real desktop; cut marks on every helper. Linux `GetItems` waits for a Linux desktop to develop against: the bindings are missing in this workspace, and geometry still needs a call per node; the Mac helper needs a Mac). Bulk fetching: UIA `CacheRequest` in the PowerShell helper; AT-SPI `GetItems` with a walk fallback; a native Mac helper spike (desktop).
- C6 (first part done 2026-12-05: pixel verdicts, and reduced desktop trees look at the window's picture before failing; window capture and the covered check already existed in the Windows helper. Still to do with a real desktop: the per-node "pixels agree" check inside visibility, which needs a desktop to tune the blank threshold). Desktop pixels and hit tests: window capture, covered check, empty-tree check; "pixels agree" (agree, blank, covered, text mismatch) joins visibility lazily, only for nodes a step acts on or checks (desktop).
- C7. Change counter, dirty subtrees and generations; facts cached lazily with a dirty bit, generation and early cutoff (hand-written, no signals library).
- C8 (done 2026-12-05 except DOMSnapshot as the base: the point query `at`; cross-origin frames confirmed captured, `src/driver-browser/oopif.e2e.ts`; the top layer marked and painted first in `at()`; unnamed controls named by Chromium's accessibility tree per candidate. Waiting: DOMSnapshot as the base). Chromium base: `DOMSnapshot` on ordinary pages (device-pixel boxes scaled), the viewport walker on huge ones; top layer every capture; partial accessibility tree and `DOM.getNodeForLocation` per candidate; paint order kept; point query `at(x, y)`; check that capture covers every frame, cross-origin ones included.
- C9 (done 2026-12-05: `scoreNode`, `replay` with margin; corpus re-finds 204/204, was 197 right and 7 wrong). Scored re-identification: exact unique stable hits first, then a weighted score with a margin, tracking states (tracking, lost, gone). Replaces first-hit replay (design point changed by Dan's lock).
- C10 (Windows part built 2026-12-05: the helper's `ocr` command through WinRT, tried first on reduced trees; to confirm on Casita, since the CI runner may have no OCR language; macOS Vision and the PP-OCR download wait). OCR as a plugin: OS engines first (Windows OCR best effort, never required; macOS Vision), PP-OCR ONNX as an optional download; cached by crop hash and engine version.
- C11 (built 2026-12-05: `src/snapshot/graft.ts`, `src/steps/graft.ts`, the desktop driver's graft; tested with Chrome as the app; a real Electron and WebView2 app wait for Casita; the Mac launch path later). Embedded web graft for Electron and WebView2 apps PlayBlocks launches: debugging port on 127.0.0.1, random port, child environment only, noted in the run record.
- C12 (done 2026-12-05: override layer, reading order, boxes in the outline, subtree hashes; the ID map, visible fraction and spatial index wait for C6 and C8 to show the need). Override layer (data files next to `*.selectors.yaml`, marked as overrides in provenance); reading order from geometry; agent output with inline boxes; per-node hashes; ID map and visible fraction if C6 and C8 show the need; spatial index only if a linear scan profiles too slow.
- Mac probe (Dan, 2026-12-05 01:52; `.github/workflows/mac-probe.yml`, started by hand; run 47501466747 on macOS 26.7): GitHub's Mac runner is already trusted for Accessibility and can take screenshots, so the Mac desktop driver ran on a real Mac for the first time: it opens and attaches to TextEdit and Calculator, reads their trees (45 and 35 nodes, about 6.5 s each: the JXA helper is slow, as the research said) and takes window pictures; Chromium and WebKit run. Two helper gaps found and fixed the same night, confirmed on the runner (run 47509997699): Calculator's digit buttons are named from their identifiers ("Seven"), and TextEdit's typed text is read back (AXValue read directly). Both trees are in the corpus (`desktop-mac-*.uia.json`). Next: run the Mac desktop e2e tests there.
- Casita retests 1 to 3 and the deep test's open items (Dan, 2026-12-05 09:30: close every open gap): built the same day, judgment calls 18 to 35; what stays open is listed in `docs/review/gaps.md` (G26 to G36).
- Later (spikes or research): reliability learnt from run outcomes; Wayland, Firefox BiDi, Mac CI permissions; Java Access Bridge and terminal grids.
- Skipped: sheaf or category machinery, a Salsa-style engine, APTED tree-edit matching, LayerTree and tracing on the default path, BiDi as the main path, OmniParser or SAM detectors, full 3x3 projective matrices.

## Overnight order (Dan, voice, 2026-12-05 02:23 to 02:26)

- Finish everything locked tonight, testing only what each change touches, then full CI.
- When Grok's reports come back (`docs/review/casita-2026-12-05.md`, `docs/research/zero-matches-grok.md`, `docs/research/unfilled-templates-grok.md`), validate them against ours and fully implement the conclusions as judgment calls, recorded for Dan to review the next day.
- Then do not stop (Dan, 02:27): review the whole project against its guiding principles (decoupled modules, CLI first with everything under the hood, parts testable on their own, every block distilled to its essence, one idea serving many forms the way if/try/while are one shape): where complexity can come out, where things can be more elegant, extendable, resilient and less brittle. Write the review up and carry out the safe refinements as judgment calls.
- Then (Dan, 03:27): a deep, focused test and analysis of the composite snapshot and all its views and functions (queries, levels, outline, identity, picture queries, the frozen page, screen blocks, stand-ins, overrides, provenance): what can be improved, refined or added. First pass done 2026-12-05: nine fixes and four questions for Dan in `docs/review/composite-deep-test-2026-12-05.md`; Casita retest items in `docs/review/judgment-calls-2026-12-05.md` (18 to 24).

## One condition block (Dan, voice, 2026-12-05 02:28 to 02:50; agreed, to build after the composite rebuild)

- `if`, `try` and `verify` are one chainable block: a yes-or-no question (a condition, or for `try` whether the steps inside ran without failing) with the steps nested under it, which run on yes. Only what a no does differs: `if` goes on to the next link, `verify` records a soft failure and goes on, `try` goes on quietly with the error on the record. Each link can take `else` or `else if`, and any link can switch form (`else verify ...`, `else try ...`).
- `ensure` stays its own block and has no else: when it fails, the test stops; the steps nested under it run only when it passes.
- In the Workbench: one C-shaped block with a dropdown (if, try, verify) and the ensure block beside it. Sentences and code stay as they are.
- Built 2026-12-05: the Workbench's if block has the dropdown (if, try, verify). Try and verify ask with steps in a "when these work" slot, under a title; the code is `if (await attempt('title', async () => { ... })) { ... } else { ... }` and `if (await verify(...))`. `attempt(title, fn)` is new in the package: true when the steps work, false with the failure on the record. An else link holds another condition block (`else verify ...`). Ensure stays the log block's type. Tests: `src/workbench/spec.test.ts`, `src/workbench/blocks43.e2e.ts`.

## Publish block (Dan, 2026-12-05 01:59, locked; design in `docs/design.md`, "Index and dashboard")

- Built 2026-12-05 as the `dashboard.publish` operation (`src/dashboard/publish.ts`): GitHub Pages or a folder, off without a target, token by name from the environment, no force push. Decided (Dan, voice, 2026-12-05 10:18): there is never a default target, not even the project's own GitHub Pages; consumer projects use it, so a target must always be named, and without one publishing is off (as built). Locked (Dan, voice, 10:20 to 10:27; design "Publishing at any level"): the publish block at any level, publishing when what it covers finishes, adding to the target's feed rather than replacing it; local records always kept (retention decides how long); live reporting a separate block, later. The local dashboard is a launch-block setting: on in the Workbench layer (Workbench runs update it by default), off for plain runs unless a `PLAYBLOCKS_` variable turns it on (Dan, 10:28). Built 2026-12-05 (tests: `src/dashboard/publish.test.ts`, `src/records/records.e2e.ts`, `src/workbench/settings44.e2e.ts`, `src/workbench/profiles.e2e.ts`): the `publish` setting at any level, publishing when the covered part finishes, the additive publish, the local dashboard as a launch-block setting, and the end footer on blocks (Dan, 10:30).
- Switch pills (Dan, 02:01, locked): built 2026-12-05 (`drawSwitch_`, `toggleSwitch_` in the Workbench; `src/workbench/switchpill.e2e.ts`).

## Missing references (Dan, 2026-12-05 02:03, locked; `docs/design.md`, Templating)

- Built 2026-12-05 (judgment call, after Grok's `docs/research/unfilled-templates-grok.md`, which agrees with the locked rule and gives the design): a missing reference inside text stays as written and is noted from the parse (`takeHoles`), never by scanning for braces; typing, filling, selecting and navigating fail on unfilled templates and name them (`textOut`), and so does a service call's request; the `unresolved` setting (`error` by default, `allow`) switches it off per block. Steps 4 to 6 built the same night (saved text keeps its unfilled list on the value-map entry and is resolved again when read; flow inputs carry it). The "is fully resolved" check phrase and the `unknown-key` hint built too. Open for Dan (from Grok): the same-name collision after joining marked and unmarked text, and whether braces in a data-tree payload count as templates.

## Profiles, the upgrade check and the profile-making protocol (Dan, voice, 2026-12-05 10:39 to 11:00)

Agreed in talk; the shape of the definition block is still being worked out with Dan.

- **Profiles, shipped with PlayBlocks.** A profile is a folder of element types, verb overrides and flows for a platform or framework: a general one used when nothing more specific is set (what a button, a loading spinner or a dropdown usually is), and ready-made ones such as Pega. Pega is defined once; each Pega app's definition (Claims, Billing) references it and may add or override a few definitions of its own. An app's definition is the context: which profile it uses, its login address, where its version is read, its own flows (login). Lookup goes from the most specific to the least: element variant, app, profile, project, PlayBlocks' built-ins.
- **Copies, never live deltas.** A shipped profile is used as is (it changes only when PlayBlocks is upgraded, which is a deliberate step), or copied whole into the project. A copy records the profile and version it came from. After an upgrade PlayBlocks says which copies have upstream changes, shows what changed, and lets the person take or skip each change. Nothing changes without the person choosing it.
- **The upgrade check (opt-in).** After an upgrade, a person or an agent asked to do so lists everything that changed (phrases, settings, shipped profiles, and the rest), finds the project's tests and flows that use those things, runs only those, and reports what passed and what needs a look. The consumer project's agents' guide holds the same steps, so an agent can carry them out when asked. Profile copies are one part of it.
- **The profile-making protocol, for agents.** For an application with no shipped profile (or one that changed): explore it along the known scenarios or the happy path with every tool there is (the composite snapshot, page sources, XPath, pictures, colours), and write the most general definitions that hold: one button definition with the label as text, not one per button; human-visible cues before structure, so a change in nesting does not break a match. Tools that make this easier are built as needed.
- **Acting depends on what matched.** Playwright's select works only on a real `<select>`; a custom dropdown (React, Angular, Pega) is opened and its option clicked. An element type lists variants (each a way to match: a query, an XPath, a picture), and a variant can override a verb ("on select", "on click") when its element needs it. Verbs keep one default each, which a project, a profile or an app can override, the most specific winning; element variants carry most overrides. All of it is ordinary blocks in plain flow files.
- An override can hand back to the next level down with "do the usual" (the verb's inherited behaviour), so a variant can add a step before or after the default, not only replace it.
- A "depending on" block (a switch): the branch is picked by a value or by which variant matched. Agreed in talk as a general block, not only for profiles.
- Open with Dan: whether a profile's definitions are many small flows or one definition block per element type that reads like a switch (the variant that matched picks the branch for each verb, through a "depending on" block).
- Agreed in talk, not locked (Dan: "keep it open, I just want to review it"): profiles, the upgrade check, the profile-making protocol, variants with their own actions, the verb override cascade with "do the usual", and the "depending on" block.
- Locked 2026-12-07 02:00 (batch 5, item 10) and built the same day: profiles as folders (`profiles/<Name>/`, its settings block `profile.yaml` with `includes`, `ordered`, `winners`), the setting `profile`, an unsettled clash a hard failure shown red in the Workbench's Profiles dialog, one definition block per type whose variants do verbs their own way ("depending on"), the profile builder's catalog map (`profile map`, rerun with `--again`) and the coverage report (`report coverage`). Not built: the upgrade check as an operation of its own.
- Batch 6 (CS 46, built 2026-12-07): what a profile learns about attributes is the setting `attributes: { trust, distrust }` on its block (evidence under `learned:`), no `structure.yaml`; identity fallbacks are logged, warnings for review with `profileEvaluation`.
- Batch 7 (built 2026-12-07): `Possible cause:` replaces `Fix:` (texts of the steps' errors reworded; operations' texts still to do), `secretFields` (off by default), the utilities block's clean-up rules and triggers (`pb_settings/utilities.yaml`, `records clean`).
- Batch 8 (built 2026-12-07): no step-down (CS 45), the visibility floors in the live checks (CS 50, 51), auto-opening warned and logged (CS 54, 55); the big-page stopgaps measured and kept.
- Batch 9 (built 2026-12-07): the guide's advice on network entries (CS 39); only a real template counts, unfilled templates fail at use, health checks too, keys trimmed (D5 8, 9, 12).

## The composite from a clean sheet (locked, Dan, 2026-12-05 21:00: build, test, fix, Grok check; no permission needed)

Design: `docs/design.md`, "The composite from a clean sheet". Research: `docs/research/composite-clean-sheet.md`. Judgment calls: `docs/review/judgment-calls-clean-sheet.md`.

- Status 2026-12-05 22:00: K0 done (52/52, was 30); K4 first part (visibility chain, reasons, hover and tab reveals); K1 done (claims kept in merge, the AX names and overrides); K6 first part (`evidence`, failures say why and what was not checked); K2 done (`spacesOf`, `mapBox`; grafts record their space); K3 contract and picker done; K5 done for light, step, big-page, agent, failure (judgment call 14); K7 first part done (completeCopy, failureCopy setting, diagnosis copy.html and snapshot.json) (the capture keeps its fixed recipe until K5 recipes choose sources, judgment call 8).
- Locked 22:42 from the judgment-call review (calls 1 to 6; `docs/design.md`, "Decisions from the review of the clean-sheet judgment calls"), to build:
  - the needs-investigation marker;
  - the reveal permissions setting (scroll on, the rest off);
  - the visibility thresholds setting;
  - inert in messages;
  - states as checks and filters, with per-type detection and named parts;
  - "displayed" as a filter, with the full-mode ranking;
  - "every" with group matching and the count clue.
  Built 2026-12-05 about 23:00: the reveal setting, the visibility setting, inert in messages, the needs-investigation marker. Built the same night: states as checks and filters (per-type detection), full-mode ranking, "every" by identity with group matching and the count clue (browser and desktop). Still to build: error/warning/info markers as checkable things; Firefox closed roots (BiDi).
  Locked 2026-12-06 00:12, to build (`docs/design.md`, "Decisions from the review, part 2"):
  - context after the element;
  - group, parent and grandparent groups, Section, item;
  - the profile builder learning structure and attribute reliability;
  - the arrow joiner;
  - mouse paths;
  - proxy and certificate maps, with "system" as the default;
  - the network doctor and root-cause flagging.
  Call 7 kept. Locked 00:22 (call 8, `docs/design.md`, "Decisions from the review, part 3"): steps choose sources together with the recipes; the default capture is rich within a per-step time budget and non-intrusive; a diagnosis-intrusiveness setting group (hard failure live and deep, soft failure on the copy only, the Workbench anything, a never-intrusive switch); grouped settings panels with change markers. Locked 00:44 (call 9, part 4): the composite records only what sources report; definitions and overrides are a separate layer on top; provenance per node and per fact; to build: overrides as a layer, not merged into the facts. Locked 01:47 (calls 10 to 20, part 5). To build:
  - the desktop and report viewer;
  - other-size and one-component views;
  - agent resizing and device modes;
  - reading the page's variants;
  - research on OS modes;
  - visible-only names in human mode;
  - slide-out menus aligned with call 3;
  - "every" without page tags in regular tests;
  - error/warning/info markers and "filled" as a filter;
  - live state proven on the torture page;
  - explicit under-the-hood references allowed and tinted;
  - hint types from profiles.
  Gaps: name sources versus comparison words; Firefox closed roots. All 20 calls reviewed.
  Built 2026-12-06 from 02:00 (judgment calls 25 to 40): error, warning and info markers as checks (browser and snapshot); "filled" and "empty" as filters; live state proven on the torture page (5 of 5 in Chromium, Firefox and WebKit, beside 62 of 62 visibility cases); the HTML attribute named explicitly, under-the-hood references noted in the log and tinted in the blocks; hint types from profiles; slide-out menus following call 3; the arrow joiner; mouse paths (Menu item horizontally first); "between"; group, parent and grandparent groups, Section by label, item (browser and snapshot); the intrusiveness setting group with the never-intrusive switch and copies at soft failures; proxy and certificate maps with "system", strict, the variables for started programs, service calls and browsers; the network doctor (`settings network`) and root-cause flagging; grouped settings panels with change markers. Built later the same night (judgment calls 41 onwards): the desktop and report viewer (setting `viewer`; `snapshot viewer`); other-size and one-component views of the copy (in the failure diagnosis for the element that failed); agent `resize`, `device` and `variants` (the page's media conditions read through DevTools and tried); the copy recording its browser, version and viewport and reopening in the same engine; steps choosing their sources with the recipe, within a per-step budget that steps slow pages down; the OS-modes research (`docs/research/os-modes.md`). Still to build: the profile builder learning structure and attribute reliability. Locked 2026-12-06 12:19, to build: remote machines (design part 7: machine server, initiator and machines, desktop lease and slots, priority, global and cross-test maps, name-clash check, benching, the Machines page), the ReportPortal block, agent logs and signals (design part 6). First: the layer-cut investigation for the machine server. Built 2026-12-06 afternoon (`docs/review/build-2026-12-06-afternoon.md`): agent logs and signals (design part 6) with the unified search, the ReportPortal block (setting `reportPortal`), batch 2 (health, ledger, admin, launch names, proxies), re-finding by score and the DOMSnapshot base, and the six fixes of Grok's round 3 Casita retest. Remote machines went to a second builder and were built the same evening (`docs/review/build-2026-12-06-remote-machines.md`; attended: real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner).
- K0. Torture test: `scripts/fixtures/visibility/index.html` and `scripts/visibility-torture.mjs`; baseline of today's composite, then every fix measured against it.
- K1. Claims beside resolved values (the markup view unchanged byte for byte).
- K2. Spaces (wrap the frame of reference and nested frames; the graft and the copy use them).
- K3. The source contract (fields, spaces, tier, cost, availability); the engine picks sources by query and tier.
- K4. Derived levels: the visibility filter chain, reasons, multi-step reveals (scroll, expand, open, tab, hover), "can't tell yet" shown in failures.
- K5. Recipes for the kinds of composite (step, failure, agent, big-page, component, responsive, archival) as inherited settings.
- K6. The evidence view (failure explanation and agents).
- K7. The complete copy build (G37, G38) on the new model; design session done by Claude (Dan, 21:00).
- K8. Grok functional check, back and forth until it holds. Prompt: `docs/review/grok-prompt-composite-check-2026-12-05.md` (given to Dan 2026-12-05 about 22:10).
  Round 1 (Grok, PR #5, tested `e67acd3`): every finding fixed 2026-12-06 (map: `docs/review/grok-composite-check-response-2026-12-06.md`; judgment calls 50 to 59). Torture page 74 of 74 in three engines. Retest prompt for Casita: `docs/review/grok-prompt-casita-retest-2026-12-06.md` (Windows, desktop, VS Code, recipe timings; real OS scaling only with Dan's permission to sign out).
  Round 2 (Grok, PR #6, Casita retest of `014c0f1`): A, B, C, D.1, F.2, F.3 and H held; the closed-tab fix missing from records, the desktop viewer's boxes, the missing budget line, 22 s clicks on a big page, desktop finds failing before a window finished drawing, and the case-only name hint fixed 2026-12-06 (judgment calls 60 to 70; map: `docs/review/grok-casita-retest-response-2026-12-06.md`). Round 3 prompt: `docs/review/grok-prompt-casita-retest-2-2026-12-06.md`. Still not run: real OS display scaling (needs Dan's sign-out).
- Also locked as a general rule: AGENTS.md principle 20 (built-in definitions are references; editing makes a copy; version stamps). To build after the composite.

## The complete offline copy (locked, Dan, 2026-12-05 15:56)

- Locked: a complete offline copy of any page (every frame, cross-origin included; every shadow root, closed included; the test's state; scripts removed; built from outside), and human levels for every element (visible, covered, reachable by scrolling, hidden), worked out on the live page and on the copy and kept with the snapshot. See `docs/design.md`, "The complete offline copy". Gap G37.
- Locked with it: explaining a failure with the complete copy (on by default, inherited, with a time budget; plain runs use the copy's views and probes, the Workbench and agents anything at a declared tier). Gap G38.
- Next: design the build with Dan (where the copy lives in the run record, when hooks make it, how levels show in the snapshot and the Workbench). Research prototype: `scripts/full-copy.mjs`.

## Non-intrusive capture and page-access settings

To build when Dan locks the levels: record the tier on every step; tag operations and steps with the tier they need; fail with a clear message when the effective tier is too low.
 (Dan, voice, 2026-12-05 11:38 to 11:48; research, not locked)

- Research: `docs/research/non-intrusive-capture.md`, with the probe `scripts/nonintrusive-probe.ts`. A DevTools-only capture (DOMSnapshot, `DOM.getNodeForLocation`, screenshots) matched today's in-page capture on role, name and level for every element of the test page (up to 32,038 elements), was somewhat faster, and left nothing the page could see; today's capture runs in the page's main world. Locked as a general rule (Dan, voice, 14:21): tiers of intrusiveness and control, and Workbench-only capabilities never saved (AGENTS.md principle 19, `docs/design.md`). Still proposed, not locked: one inherited `pageAccess` setting (outside, isolated, page, any), with `outside` the default for plain runs on Chromium. A second probe (`scripts/replay-probe.ts`, Chrome, Firefox and WebKit) found that a static copy of the page (serialized DOM, assets from a HAR, scripts off) keeps the test's state and can be unfolded into one tall picture in any browser. Offline replay with scripts gives only the first-load state. Chrome's full-page screenshot fires `resize` on the live page. Everything learned so far is summarized in `docs/research/composite-compendium.md`. A Grok cross-check is under way.

## Build of batches 3 and 4 (Dan, voice, 2026-12-06 21:11: build now; design in `docs/design.md`, "batch 3" and "batch 4")

Scope, in build order (gaps rows say what each holds; judgment calls go to `docs/review/build-2026-12-07-batches-3-4.md`):

1. Small and separate: G96 (no Playwright defaults), G87 (setting labels, the stale `visual` help), G82 (single-test export carries its pictures), G88 (worked search example), G86 (pictures of part of the screen), G85 (the two switches: step pictures, change scoring).
2. Agent tools: G89 (`log cut`), G83 (perceptual hash library in `index.db`), G84 (style fingerprint), with plain-word replies.
3. The timeline: G90 (deltas, capture on a notable appearance, one clock), G91 (the input track), G32's C7 (desktop events; tuned attended), G76 (readers on `log.jsonl`), G95 (raw switch, overlays as layers).
4. One capture: G92 (the frozen page, screen blocks and masked screenshots read the timeline), G93 (clips), G37 and G38 (the complete copy and failure diagnosis on it), G94 (the flipbook block). Research and testing first, as Dan asked.
5. The rest of batch 4: G97 (every Playwright option in the master block), G98 (trace research), G99 (settings blocks of a project's own), G100 (stream-back), G101 (picture reach; desktop video research), G102 (screen sharing), G103 (the agent trial set).
6. Check everything (`npm run check`, the e2e suite, the gaps test), the report, the docs.

A part that can't be finished says so first in the report (AGENTS.md: no locked item left unbuilt silently).

Status (2026-12-07): built, with the report `docs/review/build-2026-12-07-batches-3-4.md`. G76 is not built (still to build on its own); G92, G101 (desktop video), G98 (response bodies) and G32's C7 (live desktop events) are in part; screen sharing, the `screen` reach and the efficiency trial with real agents are attended.

## Value-type pass: written units become variants (held, Dan, voice, 2026-12-11 09:30)

Go through every value type and make each unit that says how a value is written a variant of that type (duration: milliseconds, seconds, minutes, hours, days; then sizes, lengths, money, percentages and the rest), each mapping to its parent; keep the default-unit slot only for margins (how far apart two values are). Update the value-type catalogue, the profile examples, the sandbox and the lexicon to match. Design: `docs/design.md`, "Units that say how a value is written are variants".

## Phases 65 to 70: agent control (Dan, voice, 2026-12-14: "Make your own judgment calls and implement everything fully")

Detailed scope: `docs/proposals/agent-control-roadmap-2026-12-14.md`; judgment calls A1 to A43: `docs/review/judgment-calls-agent-control-2026-12-14.md`; research: `docs/research/agent-control-synthesis-2026-12-14.md`. Direct, dynamic agent control through the Workbench, MCP and CLI is the top build priority; the full regression stays on hold.

- **Phase 65 (built):** one-call combinations (`snap.diff`, `runs.cause`, `batch`), opt-in key=value replies on MCP, the `step` receipt.
- **Phase 66 (built):** a persistent connection on the hand-written MCP server (concurrent requests, progress, cancellation, an opt-in subscription stream, the poll fallback), and a faster CLI path (no daemon, A15). DevTools items in the same phase: Lighthouse snapshot mode for `file:` and `about:blank` (item 1), one persistent CDP session with subscribe, describe and methods (item 2), iframe and worker rows plus frame-size caps (item 12), and per-step counters on the live `step` reply (item 5, capture half). Saved-test counter records wait on `src/steps/run.ts` (another chat's claim).
- **Phase 67 (built):** breadcrumb attention flags, `runs.window`, category, time-range and step-sentence queries, standing views. DevTools in the same phase: finished-request timings (item 3, the rows), attention rules for crash, cookies, bfcache and related issues (item 4), `state.digest` and `state.diff` (item 8), and source-mapped error frames (item 10). No new grammar template (A25).
- **Phase 68 (built):** scoped-region diff (`shots.diff --box`, `screenshot.diff`), image matching (`search.exact --box --min`, `shots.similar --against`), OCR (`shots.text`), composite snapshots as queryable logs (`img:<hash>` on `log.find` and `runs.window`), stable element identity (`fp:`), delta snapshots (`snap --since`, still opt-in), the marked screenshot. DevTools in the same phase: `net.get` and `net.search` (item 3, pointers and search), `perf.trace` and `perf.insights` (item 6), `emulate` (item 7), `styles` and `listeners` (item 9), `ax.query` (item 16). `ax-cdp` is derived from the DOM (A28). Writing the full tree into a saved failure record still waits on `src/steps/run.ts`.
- **Phase 69 (built):** golden and rolling baselines (`runs.baseline`, `runs.diff --baseline`), script-version hashes (index column `script`, schema 6), divergence by step-key sequence diff, `runs.trend`, `export.har` and `export.otel`, MCP `2026-07-28` beside the three older versions. DevTools in the same phase: the trend of a test (item 5, from the record) and `export.har` (item 15). Per-step counter columns and insight-score columns wait: those numbers are not on the record while another chat holds `src/steps/run.ts` (A31).
- **Phase 70 (built):** dense exception values that resume (item 10), `net.mock|block|throttle|rules|clear` over Playwright's route (item 11), `logpoint.set|list|drop` (item 13), `mem.snapshot|diff|counters` (item 14), and `eval --pure` (item 17). WebMCP, a webauthn family, JS coverage, an animations flag and Recorder import are not built (A34). No new grammar template.
- **Final step (built):** `guide/tools.md` (the layered map, also named from `guide/README.md` and `src/cli/agentguide.ts`), which layer to start in and its cost in `guide/strategies.md`, and the leak-tracing protocol in `guide/debugging.md`. The efficiency summary is in `docs/review/agent-efficiency-audit-2026-12-14.md`. The build report stays in progress until the board additions (the dogfood loop, Workbench menus from the grammar, the fuller handover, attention rules as definitions).
- **Open items built (2026-12-14, 9:40 to 10:30 AM MST, `claude-1214`, calls A37 to A43):** attention rules as definitions with a project's `attention.json` and a check that a row meets one narrowest rule; a cause on every `E_NOT_FOUND` (A35); a page dialog as a blocking state and `dialog accept|dismiss`; the failure composite as one timeline entry; per-phrase counters at the deep log depth, audit scores and state digests as index tables (schema 7), a state digest at every test's start and end, `diagnosis/ax.json`, `state.clear`; async frames, media and Reporting API rows, `audit.forms`, `net.resend`, `emulate --sensor` (durable messages declined); a pre-existing window is never closed and the Notepad tests own their window or skip; the compare and path menus from the binder's adverbs; `npm run check`'s lint and boundary errors. **Still open:** the desktop reruns, the real Windows runs of Phase 69, dogfood round 3 and the first run of the new e2e cases (Windows and Chrome, for Grok); `letters only` in the menus (needs Dan). See `docs/review/grok-build-2026-12-14-agent-control.md` and `docs/review/gaps.md` (G207, G212, G213).

## Tech debt

- Step wordings the grammar has no template for yet (Dan, voice, 2026-12-13 20:58: removed from the tests and docs, listed here to decide later whether a wording is wanted; the runner still does each through its code API or the blocks):
  - **Letters-only comparing** (the older `~x~`: everything but letters dropped, case kept). Code: `compare: 'letters'` / match mode `letters` (`src/describe/match.ts`). Removed from `examples/consumer/tests/3-checks-and-lists.spec.ts`.
  - **The ledger in steps** (the older `record "…" in the ledger as "key"`, `ensure the ledger has "key" in the last "1h"`). Code: `recordInLedger` and `ledger` (public). `src/steps/runlevel.e2e.ts` now uses them.
  - **A `while` loop** (the older `repeat while <claim>`): the grammar has `until <claim>` only. Code: `repeat({ while: … })` and the blocks' loop row.
  - **Running a flow as if nested** (the older `run "X" as if nested`). Code: `{ asIfNested: true }` and the run block's toggle. Removed from `src/steps/README.md`.

- Investigate (Dan, voice, 2026-12-05 02:20; parked until after the composite rebuild): `any`, `all` and `none` with zero matches, and where the list pill's brackets sit. Dan's question: does `any` around a set that comes out empty count as true? Cases to settle: `ensure any (Checkbox) is checked` with one unchecked box (false), and `ensure any (Checkbox is checked)` with one unchecked box (today false, since an empty result is false; Dan's reading was true: "the unchecked one is not one we look for"). Today: everything is a filter, `contains` and `containing` are one filter, a check passes when something is left, and `every X is Y` passes with no X. Written up 2026-12-05 in `docs/research/zero-matches.md`; Grok's independent answer in `docs/research/zero-matches-grok.md` agrees on the main point. Built as a judgment call (Dan, 02:26: implement the conclusions, review next day): `every` and `all` need at least one element, in checks (after waiting out the timeout, so an undrawn page never passes) and in actions, with a fix that says how to write "none is fine" (`no ... not`). Left for Dan: case 6 (a plural after `any`: both reports say English reads `any Buttons` as one or more), and the `if any` phrase (the comma form clashes with the phrase splitter; needs a wording). Noted: `no X` still passes at once on a page that has not drawn, and inside a context that matches nothing. Found: the grammar reads a plural after `any` as agreement only (`any Buttons` = `any Button`), unlike Dan's 02:13 reading; part of the decision.

- Investigate in depth (Dan, 2026-12-05 02:09): tracking which templates are real when checking for unfilled ones. The rule is locked (only templates parsed from the step and not filled are flagged; double braces from data, payloads or pages are not), but whether tracking survives text being saved, joined, passed to flows and read back, without getting too complicated, is not known. Settle before building the `unresolved` check.

- Mac and Linux desktop drivers brought to 100% (Dan, 2026-12-04): the backends are built (Phase 64); still to do: the Mac backend's first run on a real Mac, the full desktop regression on both (a Mac and a Linux test app like the WinForms one), Wayland, paste on both, and CI on a Mac. Windows is the only desktop platform tested to 100% for now. Missing equivalents on a platform are accepted and listed in `docs/desktop-mac.md` and `docs/desktop-linux.md`.

- Two packages when PlayBlocks is published (Dan, 2026-12-03): one codebase, a small core (steps, data, runner) and full PlayBlocks wrapping it with the Workbench, AI tools and Lighthouse.

## Proposals under discussion

Each is a research write-up with Dan's decisions recorded at the end.

- `docs/proposals/query-language.md`: a standalone selector module (query in, node set plus explanation out) with AND/OR/NOT and `>>`, color and image operands, XPath 3, and snapshot-to-locator walk-back. Dan answered all six of its questions on 2026-12-02. In the roadmap as Phase 22.
- `docs/proposals/data-model.md`: one key catalog for data, calls, flows, and selectors; one store looked up through layers (override, step, test, run, files, template default); named steps whose results are data; pills that open into their own data workspace. Locked (Dan, 2026-12-02): decisions 1 to 17 in the file, including typed nesting values, escaping, and the log view with resolved values. In the roadmap as Phase 23. Decisions 18 (steps chosen at run time), 19 (flow map view) and 20 (step kind, tags and name) are included.

## Pending verification

- Phase 8: done 2026-12-02 on Dan's PC (PB-HCR-W01 passed at 453b02c; results in `docs/regression/hcr.md`). Retest after the follow-up fixes listed there.
- Phase 9: publish the dashboard to GitHub Pages (needs Dan's approval and Pages enabled in the repository settings).
- Phase 20: floating chat guiding a desktop session passed 2026-12-02 (W04). Still to check: the `step` sentence as rewritten in W02 (`... into the "Text editor" Textbox`) and notifications with the chat in the background (W06).

## Later

- macOS and Linux drivers.
- Shared dashboard sync with `node:sqlite` changesets, lazy loading of a large hosted index over HTTP range requests, and a Perfetto trace export.
- A CRDT (Loro) only if two people or agents need to edit one spec at the same moment.
- Optional query pipelines for templating.
- npm name and trademark check, then publishing, only with Dan's approval.
