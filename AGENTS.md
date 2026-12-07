# PlayBlocks Agent Contract

This repository is the source of truth for PlayBlocks. Read this file first.

PlayBlocks is being implemented phase by phase following `docs/plan.md`. The "Current state" section below describes what exists. Do not invent architecture beyond the design documents. The guiding principles below were agreed with Dan and govern every design decision.

## What PlayBlocks is

PlayBlocks is a Node.js project with two parts:

- **Library.** Utilities that consumer repositories import into their `@playwright/test` suites: reusable steps, mapping and templating, and data sharing scoped to a run, a test, or a step.
- **Workbench.** A separate application where humans and AI agents build, debug, investigate, collaborate on, and teach tests. Agents can drive browsers, read page structure, take screenshots, and control desktops.

Composite snapshots (browser pages, page structure, and desktops in one format) are shared by both parts and are optional.

## Guiding principles

1. **Modular, decoupled components everywhere.** This is the top principle, and it covers every component, not only the Library/Workbench split. Each component works on its own, can be replaced, and connects to others only through small, explicit interfaces. Decouple as far as is practical without losing functionality or efficiency.
2. **Turnkey first.** Adopting PlayBlocks in a Playwright repository takes about one dependency and no ceremony.
3. **Finished Playwright tests are the product.** They run with `@playwright/test` and the Library alone. They never need the Workbench to run.
4. **The Workbench only produces finished tests.** It is for building, debugging, investigating, collaborating, and teaching. Everything it creates runs without it.
5. **Human mode is the best-effort default, not a fence.** Human mode means seeing only what a person could see or reach, and acting only as a person could (real clicks, typing, keys, scrolling). Reusable steps default to it. A finished test is still an ordinary Playwright test and may use anything, including network mocking, in-page scripts, or CDP, when the test needs it.
6. **Full access lives outside the scripts.** The Workbench, AI agents, and consumer projects may use CDP, BiDi, devtools, logs, and every other low-level capability for meta-testing: investigating and experimenting in order to build a test. Agents have more capabilities than scripts. Human mode is a subset of full access. Nothing is withheld from agents because it is tagged human.
7. **Composite snapshots are shared but optional.**
8. **Pickleball is a reference for concepts only.** Take only the concepts Dan names. Do not copy its internals or structure. Dependencies point one way: the Workbench depends on the Library, never the reverse.
9. **CLI first, per component.** Every component accepts input and returns output through its own CLI commands, so it can be tested in isolation. MCP tools and the Workbench GUI are thin layers that forward to the same operations. Anything a human can do in the GUI, an agent can do through the CLI or MCP. Playwright tests call the Library directly in code; CLI-first applies to how components are built and tested, not to every script interaction.
10. **Built for agent efficiency.** Fast, responsive, and conservative with tokens and context, both for agents building PlayBlocks and for agents in consumer projects.
11. **One linked record of script, run, logs, and entities.** A run record joins the script as it ran, its logs, screenshots, business entities, and errors, all linked by real keys. Records are the source of truth. Indexes and dashboards are derived views that can be rebuilt from records.
12. **Plain runs never depend on the hands-on layer.** A test run from the CLI, CI (such as GitHub Actions), or plain `npx playwright test` needs only Playwright, the Library, and the plain run records in the results folder. Those records alone feed the dashboard, local or hosted. The project library on DoltLite is an optional, hands-on layer for people, agents, and the Workbench (history, branches, sandboxes, export). The reporter writes to it when it is available; when it is missing or fails, the run carries on, the plain records are complete, and the error is noted in that run's `launch.json`.
13. **Plain files are the source of truth; everything is referenced by key.** Specs, data, service calls, and reusable flows live as plain files in the consumer's repository (TypeScript, YAML, or JSON), so Git shows every change and tests run without PlayBlocks' stores. Reusable items are referenced by key, never by file path. The DoltLite library mirrors them and records how each run used them. Data is data everywhere: a file holds plain data, and what an entry means (a user, a destination, a service call, a payload) comes from the step that uses it, not from the file's name or type (Dan, 2026-12-02; references by tree path, `key:` and `file:` are being reworked, see docs/review/overnight-2026-12-02.md).
14. **Blocks for everything practical.** Specs, data, service calls, flows, queries, category and selector definitions, and logs are all viewable and editable as Blockly blocks in the Workbench, so the project stays organized, visual and draggable. The blocks are a view: each writes the same plain text or file that principle 13 makes the source of truth, a typed edit opens as blocks, and nothing ever needs the Workbench to run (principle 3). Text that the blocks cannot represent opens as a read-only code block rather than being changed.
15. **Every test starts clean.** By default nothing carries from one test to the next: no login, no saved value, no session. Sharing across tests is something a test opts in to by name (a named step's `reuse: 'run'`, a save `to the run`), and even then it lasts one run at most. (Dan, 2026-12-02.)
16. **Decoupled entities, inside tests too.** Users, browsers, tabs, steps and data are separate entities. They may refer to each other (a browser remembers which user and step opened it) but none requires another: a user is information only (no browser, no login of its own), a browser is opened and switched on its own, and logging in is ordinary steps that name their app. (Dan, 2026-12-02.)
17. **The Workbench is a tool, never a requirement.** The Library (steps, data, sentences, the runner's utilities) is part of ordinary Playwright tests started by plain `npx playwright test`. The Workbench is a separate application for building, debugging, investigating and working with AI agents. Nothing saved in a script may need the Workbench to run. Anything only the Workbench can do (audits, its diagnosis tools) is passive: in a saved script it is a harmless stub that does nothing on a plain run and is noted once in the record. Every hook item, step and operation is flagged on two separate axes: where it can run (everywhere or Workbench only) and whether it affects the test (passive or active). Anything Workbench only must be passive. (Dan, 2026-12-03.)
18. **PlayBlocks is one block, all the way down.** The global settings are the master block, a real block that every test and flow runs inside; tests, flows, steps and phrases nest beneath it. Every setting, hook and trigger, whether global, per run, per test or per step, lives on a block and follows one inheritance: set higher up, inherited below, overridden or pinned at any level. No setting lives outside the blocks or works by a different rule; each is saved in the plain flow files (principle 13), editable as text or as blocks (principle 14), and read the same way by plain runs and the Workbench (principle 17). (Dan, 2026-12-04.)
19. **Tiers of intrusiveness and control, and what can be saved.** How far PlayBlocks reaches into an app is a tier, not a fixed behaviour. Human mode and full mode are two tiers; how far capture and other tools reach into the page (from outside only, an isolated script, scripts in the page, anything) is the same kind of tier. Every operation, step and tool is tagged with the tier it needs. The tier is an ordinary setting (principle 18): set on the master block or any block below, inherited, overridden or pinned, and the same for people, agents and plain runs. Defaults are the least intrusive tier that works; a test may go further only when its blocks say so explicitly, as with turning human mode off. A step that needs more than its effective tier fails with a clear message and never raises the tier quietly. Every step records the tier it ran at, so intrusiveness is never hidden, also for agents. Agents and the Workbench may go as far as they need (principle 6), but they work at a declared tier like everything else. Separately, some capabilities exist only in the Workbench or agent tools (raw CDP or BiDi calls while exploring, the Workbench's own probes). These are never saved into a test, because a saved test must run when the Workbench is deleted (principles 3 and 17). If such a capability is needed in a real test, it becomes a proper Library block with its own tier tag. (Dan, 2026-12-05.)
20. **Built-in definitions are references; editing makes a copy.** Every built-in definition (element types, profiles, flows, blocks shipped with PlayBlocks) is available as a locked block that can be placed anywhere, even inside an if, and expanded to read how it works. Editing it never changes the original: the edit makes the project's own copy, and the original is always there to use again ("do the usual" is a reference to it). Every reference is stamped with the PlayBlocks version it was made against; every copy keeps a short history (copied from which definition, which version, when) as metadata in the saved file, shown in the Workbench. A plain reference follows the installed PlayBlocks version, and the upgrade check lists what changed and runs the tests that use it; a reference can be pinned to a version, and PlayBlocks keeps older definitions shipped so a pinned one always resolves and stays a readable block; copies never change. Nothing fails hard or freezes into code that is not blocks; a warning from the upgrade check is enough. (Dan, 2026-12-05.)
21. **Cores take generic inputs; adapters know the sources.** A reusable core (search first of all) knows nothing about snapshots, logs or screens: it takes generic inputs (text, a tree, a timestamped sequence, an image, each item with its own pointer). Thin adapters turn each source into those inputs, and thin wrappers expose source-specific tools. The core is reusable on its own and tested with plain inputs. (Dan, 2026-12-06 14:46.)

## Operation tagging

Each operation is defined once in one registry and carries tags on four axes. An operation lists every tag that applies to it.

- **Input tier:** how it acts. `human` (as a person would) or `control` (CDP, BiDi, in-page scripts, network, files).
- **View:** what it sees. `human` (only what a person could see or reach) or `full` (everything).
- **Availability:** who can call it. Any combination of `library`, `cli`, `mcp`, and `gui`.
- **Side effects:** `read` (only reads) or `write` (changes something).

Tiers are nested. A `human` tag means "allowed in human mode", not "humans only". Every wider mode includes it.

Each surface is a filter over the registry. An agent surface takes everything. A human-mode surface takes only operations tagged `human`. Tests get only operations tagged `library`. The filter also fixes the mode, so a human-mode caller cannot widen its view. An operation that works in both modes is one operation with a mode setting, not two. A separate operation exists only when the behavior is truly different.

## Agreed design decisions

These decisions follow from the principles. See "Current state" for which parts are built.

### Packaging and setup

- PlayBlocks is built as separate internal modules and published as one npm package, so a consumer has one dependency to approve and scan. Heavy Workbench parts load only when used.
- One package serves both roles: tests import the Library from it, and its command (for example `npx playblocks workbench`) starts the Workbench.
- The Workbench GUI runs in a normal browser tab served locally. No Electron.
- Zero setup. Default configuration lives inside the Library, so a consumer can install PlayBlocks, write a test, and run it without creating any configuration. Anything the project defines overrides the default. A command shows the final merged configuration and where each value came from.
- A consumer may bring its own Playwright version within the supported range, or use the PlayBlocks default. Defaults prefer browsers already installed on the machine.

### Library layers

Each layer works and is testable without the layers above it.

1. **Data scoping:** values shared per run, per test, or per step, built on Playwright's own per-test setup.
2. **Mapping and templating:** references such as `<customer.name>`, usable from plain Playwright code as well as from reusable steps.
3. **Reusable steps:** a self-contained module, built last.

Reusable steps are sentences passed to a PlayBlocks function, for example `pb('click the "Save" button')`. PlayBlocks parses the whole sentence with its own grammar, runs the matching code, and wraps it in Playwright's `test.step` so reports show the sentence. This is an ordinary function call. It does not hook into Playwright, and the test stays a native Playwright test.

### Visual editor

- The Workbench uses Blockly for a drag-and-drop editor.
- The `.spec.ts` file is the single source of truth. There is no separate block file.
- The Workbench writes specs in a predictable shape: `pb(...)` sentences plus a small set of structures such as loops, conditions, groups, and template references. That shape opens back into blocks.
- Code outside that shape appears as a custom code block and is kept unchanged.
- Each block shows a friendly label and expands to show its real code, which can be edited there. A reusable step block shows its sentence as the label and expands to show what was parsed, such as the action, target, and template values.

### Run records and dashboard

- A run record holds the test as it ran (Git commit plus any uncommitted changes), its steps, logs, screenshots, business entities, and errors. It can be opened as a report, rerun, or branched into a new test version with its own runs.
- A PlayBlocks Playwright reporter captures run records automatically, without extra code in the consumer's tests. Records link to Playwright traces instead of duplicating them.
- Business entities (account numbers, case IDs, test users) are recorded with one call or step and are linked automatically to the current run, test, and step. Errors are queryable entities too. Secrets are never stored in clear text.
- There is one dashboard. The same code runs locally against the user's own records and hosted (for example on GitHub Pages or a shared server) against records sent by many users. Nothing is implemented twice. A local dashboard can also read from a shared one. The dashboard includes a live, rewindable timeline and filtering by tag, entity, error, and run.

## Current state

Phases 0 to 15 and 17 to 64, and most of 16, of `docs/plan.md` are built and tested (Phases 41 to 59 on 2026-12-03, judgment calls in `docs/review/build-2026-12-03.md`; Phases 56 to 59 are hooks, the failure recording, the audit toggle, and the agents' guide with triage and services, from `docs/proposals/diagnosis-hooks-audit.md`; Phases 60 to 64 on 2026-12-04, the gap audit, Windows apps as contexts in tests, the coverage map, agent field trials, and the Mac and Linux desktop backends, from `docs/proposals/desktop-coverage-trials.md`, judgment calls in `docs/review/build-2026-12-04.md`) (Phase 12 finished the Windows work, Phase 21 was the full regression after Phases 13 to 20) (see `CHANGELOG.md`). Most of the 2026-12-04 roadmap (`docs/plan.md`, "Roadmap in progress": settings in the master and launch blocks, keys by system, the value map and masking, triggers, locks, human mode, tense, element types and quantities, apps as folders, memory while paused, deltas, the dashboard's search and links, obscured content, hints and the Workbench pieces) was built unattended on 2026-12-04 evening, judgment calls in `docs/review/build-2026-12-04-roadmap.md`; what is still open is listed in the plan. Phases 22, 23 and 25 were built overnight on 2026-12-02 from the locked proposals in `docs/proposals/`; Phases 26 to 30 (Windows reliability, hub and page safety, the language and the data model, the Workbench, the demo project) were built as one implementation of everything locked in `docs/review/overnight-2026-12-02.md` the next evening. Every judgment call from both builds is listed there for Dan's review. `examples/consumer/` is a demo project that uses PlayBlocks only through its package, with a test for each part of the language; it runs in the e2e suite. The Windows driver is verified on Dan's PC through six attended rounds (`docs/regression/hcr.md`, PB-HCR-W01 to W15). Typing there is real key presses in the window's keyboard layout, read back after each chunk and repaired (counted in whole characters, Unicode packets sent one at a time); long text can be pasted instead; a client that goes away cancels its call. `session stop` closes only a window the session launched (C3), also when the helper has died, and leaves a window it attached to open. Attended checks still open: the round 7 retest, the W02 step sentence as rewritten (`... into the "Text editor" Textbox`), W06 (notifications with the chat window in the background), and W13 to W15 (display scaling, an elevated window, a hard-killed host). Desktop apps (Windows; Linux on X11; Mac built, not yet run on a Mac) are contexts like browsers in saved tests (`open the "Calculator" App`, `in the "X" App, ...`, `$APPS`), run by the same Library runner the Workbench's `step` tool uses, taking turns per machine. Several chats may work at once: before any work, read `docs/board/README.md` and follow it: check access, name the chat, and use `scripts/board.mjs` to start, claim, message, release and end. Remote machines (design part 7) were built on 2026-12-06 evening (`docs/review/build-2026-12-06-remote-machines.md`): one machine server per machine (driver commands only, TLS, allowlist, GitHub check, version check), remote mode (`runOn`), whole-run mode (installer, runner, workflow), the desktop lease and slots, the desktop scan, priority, `$INITIATOR`/`$MACHINE`/`$MACHINES`, the name-clash check and one path selector, the ordered linked map, benching and the Machines page; real VDIs are attended. Everything still open is in one list, `docs/open-items.md`, in groups by area, ordered by what builds on what, each reviewed, locked and built in turn (Dan, 2026-12-06 21:27; keep it current in the same commit as each decision). Pending besides: publishing the dashboard to GitHub Pages, and the topics still open with Dan (expressions beyond plain JSONata, get-and-save chaining, smaller calls 39, 47, 56 and 57, pickleball's data-table steps). Phase 16 is a project library on DoltLite; the overlay's shadow root is closed by default (open for PlayBlocks' own tests). Runtime dependencies: `linkedom` (snapshot engine), `sql.js` (dashboard), and `yaml` (YAML data); optional: `@dolthub/doltlite` (project library) and `fontoxpath` (XPath 3); Blockly, CodeMirror, Floating UI, Lit and Cytoscape.js are vendored in the Workbench site. `@playwright/test` is a peer dependency.

What exists, by module (each has a README in `src/<module>/`): `registry` and `cli` (operations and the `playblocks` command), `config` (zero-setup test running), `data` (scopes, `step`, `flow`, the key catalog and lookup layers), `template` (`{{...}}` expressions), `select` (the query language), `records` and `record-tools` (reporter and run records), `calls` (REST, SOAP, SQLite), `describe` and `snapshot` (element descriptions and the snapshot engine), `driver`, `driver-browser`, `driver-windows`, `agent` and `mcp` (agent operations), `dashboard`, `workbench`, `steps` (`pb()`), `watch` (one event stream per page), `sandbox` (throw-away branches of the project files) and `remote` (remote machines: the machine server, client, relay, queue and lease, benching, installer). An agent debugging a failing test: `docs/recipes/agent-debugging.md`. The guide for agents in consumer projects ships in `guide/` (keep it up to date with every new operation; `src/cli/agentguide.test.ts` checks it).

Working rules for this repository:

- Node 22.18 or later. `npm install`, then `npm run check` runs type check, lint (Biome), the module boundary check, the license check, and unit tests (`node:test`, run straight from TypeScript source).
- Every module lives in `src/<module>/` with `index.ts` (its only public interface), `README.md`, and `*.test.ts` files. `src/modules.json` declares each module's side (`library` or `workbench`) and the modules it may import. Import other modules only through their `index.ts`, with `.ts` extensions.
- `npm run test:e2e` runs end-to-end tests (`src/**/*.e2e.ts`) that launch real browsers through the installed Chrome.
- Keep everything working on Windows and POSIX: text files are LF (`.gitattributes`), tests build paths with `node:path`, links use the `'junction'` type, tests make temporary folders with `tempDir`/`freshProject` from `scripts/testkit.ts` (removed when the test ends, links first so nothing is deleted through a junction), and e2e tests register cleanup (`t.after`) as soon as they start a server, browser, or process (`test:e2e`'s `--test-force-exit` and `--test-timeout` are only a backstop).
- Only erasable TypeScript syntax: no enums, namespaces, or parameter properties.
- Operations: define each operation once with `defineOp` from `src/registry/index.ts` (schema plus tags), export it in the module's `ops` array, and add the module to `src/cli/catalog.ts`. `npx playblocks ops` lists them; every reply is the JSON envelope.
- Run records: the default config adds the PlayBlocks reporter, which writes `playblocks-results/`. Inspect with `npx playblocks records list|open|entities|errors`.
- Agents drive browsers with `npx playblocks session start <url>`, `snap`, `find`, `act`, `reveal`, `wait`, `screenshot` (human tier) and `eval`, `cdp`, `network`, `logs` (full access), or through `npx playblocks mcp [--human]`. Every reply is one JSON envelope; use `--fields`, `--limit`, and `--budget` to keep replies small.
- The Workbench (`npx playblocks workbench`) is also the session host for CLI calls in its folder; `npx playblocks host stop` stops it gracefully (sessions and their browsers too). Agents collaborate with the person through `chat send|wait|read`, `ask`, `guide place|walkthrough`, `point`, `demo`, `record start|stop`, and `control take|release`.
- Reusable steps: `await pb('click the "Save" Button')` with PlayBlocks' `test` (request the `page` fixture in the test or a hook). `npx playblocks parse "<sentence>"` shows the plan, `npx playblocks phrases` lists every form, and `npx playblocks check` finds sentences the grammar does not read and bad templates. Projects add sentences with `defineStep`, element categories with `registerCategory` or a `*.selectors.yaml` file, and actors in `actors.yaml`.
- Data: the data tree is `data/` (folders and file names make the path: `data/users/alice.yaml` is `{{users.alice}}`), and every `{{ }}` is a JSONata query over it and the saved values (a literal is a value, text starting with `(` or `$` is raw JSONata, anything else is a path with names backticked for you; no pipes: `$default`, `$required`, `$all` and the other `$` functions); a file declares its own key with `$key`. `npx playblocks keys.list|show|where|explain|write|rename`, `data.tree` and `data.files` work with it. The project's own steps and functions live in `blocks/` (`defineStep` with typed slots, `defineFunction`). Queries: `npx playblocks select <snapshot> "<query>" --explain` or `find.explain` on a session.
- No locked item is left unbuilt silently (Dan, 2026-12-04): `docs/review/gaps.md` lists everything written down as not built with its status, and a build that can't finish a locked item says so in the first lines of its report. `src/cli/gaps.test.ts` checks every row has a status.
- Runtime dependencies must be MIT, Apache-2.0, BSD, or ISC (BlueOak-1.0.0 and 0BSD are permissive too); `npm run check:licenses` enforces it. Keep them few. Named exceptions, each approved by Dan, are listed in `scripts/check-licenses.ts`: axe-core (MPL-2.0), which comes with Lighthouse (2026-12-03).

## Design and plan documents

- `docs/design.md` records the detailed design decisions: naming, license, dependencies, package layout, operation registry, configuration, data scoping, templating (`{{...}}`), reusable steps, drivers (Windows first), composite snapshots, run records, the static dashboard, and the Workbench.
- `docs/plan.md` records the bottom-up build plan. Before each phase starts, write out its detailed scope there. Dan pre-approved the scopes for the 2026-12-01 build of Phases 0 to 11; later changes in scope are reviewed with him.
- `docs/research/composite-compendium.md` is the one running summary of all composite research: our experiments, Grok's findings, the master list of protocols, interfaces and approaches, results, contradictions and dead ends. Every new composite finding (ours or Grok's) updates it in the same commit, alongside the detailed record in `docs/research/composite-findings-ledger.md` (Dan, 2026-12-05).
- This file wins where those documents disagree with it.

## Component reference

The component reference is the pickleball branch `3.0.0` at commit `7f2abc073b84444c5acd98492a1937e558eceef2`:
https://github.com/ds-code-t/pickleball/tree/3.0.0

Do not copy pickleball into this repository unless Dan asks.

## Version control

- The default branch is `main`.
- Never force-push the default branch.
- Do not create tags or publish to GitHub or npm unless Dan explicitly authorizes that exact action.
- Fetch before pushing.
