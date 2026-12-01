# PlayBlocks design decisions

Status: agreed direction, not implementation. `AGENTS.md` holds the guiding principles and wins where this file disagrees. `docs/plan.md` holds the build order.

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
- A few filters: `{{payload | json}}`, `{{value | text}}`, `{{name | default('Guest')}}`, `{{token | mask}}`.
- A string that is exactly one reference keeps the value's type (object, number, list). A reference inside other text becomes text.
- A missing reference is an error, never a silent blank. Use `default(...)` when blank is acceptable.
- `\{{` writes literal braces.
- Secret and masked values show as `******` in logs, records, and dashboards.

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
- Element categories map onto Playwright role locators. Projects can register their own categories.
- Conditions and loops are ordinary TypeScript, which is also what the visual editor generates. Pickleball's in-sentence conditions and block conditionals are dropped.
- `playblocks parse "<sentence>"` prints the structured plan. The visual editor shows the same plan when a step block is expanded.

## Targeting language for agents

- Agents use the same element descriptions as steps (`find 'the "Save" Button'`), plus raw Playwright selectors, plus full-access options such as CDP.
- Anything an agent finds can be written as a step. Agents still have capabilities that scripts do not.

## Drivers

- One driver interface for every target: snapshot, find, act, wait, screenshot.
- The browser driver uses Playwright.
- A Windows driver comes next, using Windows UI Automation through a swappable backend (for example an Appium Windows driver or a small native helper). macOS and Linux drivers come later on the same interface.
- The step's context selects the driver. Steps, agent operations, and snapshots never know which driver is underneath.
- Desktop drivers are optional installs.

## Composite snapshots

- One JSON format for browser pages and desktop windows.
- Header: schema version, source (`browser` or `desktop`), platform, time captured, viewport or window, and a screenshot reference.
- A flat list of nodes. Each node has: id, parent, role, name, text, value, states, box, whether a person can see or reach it, and an ordered list of ways to find it again (stable attribute, accessibility path, visual fingerprint, structural path).
- Human view is a filter over the same nodes.

Dropped from pickleball: separate v1/v2 schemas, multiple coordinate-space fields, and a bundled OCR runtime.

## Run records

- A launch is one invocation of a test run. Each test attempt in a launch produces one run record.
- Local layout: `playblocks-results/<launchId>/launch.json` (commit, uncommitted changes as a Git diff, versions, merged config) and one folder per test attempt (the spec text as it ran, an event log, attachments, and a link to the Playwright trace).
- The event log holds steps (sentence, parsed plan, status, time), logs, entity usages, and errors (with scope: universal, environmental, or entity-specific).
- A PlayBlocks reporter writes records automatically. Consumers add no code.
- Records are immutable. A record can be opened as a report, rerun (check out the commit, apply the diff, run that test), branched into a new spec version linked to its parent, or exported as one zip.
- Business entities are recorded with one call or step and link automatically to the current launch, test, and step.

Dropped from pickleball: the rolling 100-change history, and database copies of every project file.

## Index and dashboard

- A query index is built from records and can always be rebuilt.
- The dashboard is one static web app. The same build runs locally and on GitHub Pages, and it can be published from CI.
- The dashboard loads the index in the browser and queries it with SQLite compiled for the browser. It filters by tag, entity, error, run, launch, time range, and commit.
- Views: a live, rewindable timeline and a list, sharing the same filters.
- No server for now. A server can be added later on the same code if it is ever needed.

## Workbench

- Started with `npx playblocks workbench`, served locally, opened in a normal browser tab.
- Blockly editor. The `.spec.ts` file is the single source of truth. Specs written in the PlayBlocks shape open back into blocks. Other code is kept as a custom code block.
- Blocks show a friendly label and expand to show and edit their real code.
- Agents reach every Workbench capability through the CLI and MCP.
