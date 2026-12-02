# PlayBlocks build plan (draft)

Status: draft, agreed with Dan on 2026-12-01. Nothing is built yet. `AGENTS.md` holds the principles and `docs/design.md` holds the design decisions.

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

## Phase 2: Zero-setup test running

- Default configuration inside the Library.
- `playblocks test` runs Playwright with the defaults when the project has no config, and with the merged config when it does.
- `playblocks config show` prints the merged configuration and where each value came from.

Done when: a fresh folder with only one spec file runs green, and a project setting overrides a default.

## Phase 3: Data scoping

- Step, test, worker, and run scopes with innermost-first lookup.
- Components: named functions run as nested Playwright steps, optionally boxed, with step-scoped data.
- `test` and `expect` exported from `playblocks` with the data fixture.

Done when: tests cover parent and child step visibility, parallel workers, and read-only run values.

## Phase 4: Templating

- `{{...}}` references: paths, indexes, source prefixes, nested references, filters, defaults, and masking.
- `playblocks resolve` for testing templates from the CLI.

Done when: tests cover each feature, JSON and XML bodies, missing-reference errors, and masked output.

## Phase 5: Reporter and run records

- The PlayBlocks reporter writes launch and test records automatically.
- Entity recording and error scopes.
- Commands to list, open, rerun, branch, and export records.

Done when: a sample suite produces records, and one record reruns the same test at the same commit.

## Phase 5b: Service calls

- The call module with one request and response shape and the adapter interface.
- REST adapter on Playwright's request client, SOAP over HTTP with XML parsing, and a first database adapter (others follow as optional installs).
- Declarative call definitions with `{{...}}` templates, the `call(...)` function, and responses saved into the data scope.
- Request and response capture in run records, with masking and size limits.
- `playblocks call <name>` to run a call from the CLI.

Done when: tests cover REST, SOAP, and database calls against local test services, error responses as results, bound SQL parameters, and masked records.

## Phase 6: Snapshot engine

- A standalone module with no Playwright or driver dependency.
- Canonical tree input (browser HTML and desktop HTML-like markup), with projections: node list, indexes, and pre-map (sections, labels, label-to-control scoring, colors).
- Three levels: visible, reachable (with reveal actions), and under the hood (full view only).
- CSS, XPath, role, and text queries, plus element descriptions, on the canonical tree.
- Identity lists for finding elements again.
- `playblocks snapshot query` against saved snapshot files.

Done when: fixture snapshots cover each level, reveal actions, label matching, identity replay, and desktop markup, all offline.

## Phase 7: Browser driver and agent operations

- The driver interface (snapshot, find, act, wait, screenshot) and the Playwright browser driver feeding the snapshot engine.
- The `reveal` operation (scroll, expand, open, resize) as a human-tier action.
- Core agent operations: sessions (start, stop, list), open, snap, find, act, reveal, wait, screenshot, eval, cdp, network, logs.
- The MCP server as a thin surface over the registry.

Done when: an agent can open a page, snap it, find an element that starts off screen, reveal it, and act on it through both the CLI and MCP, and human-mode filtering is verified.

## Phase 8: Windows driver

- Windows UI Automation driver behind the same interface, as an optional install with a swappable backend.
- Desktop accessibility trees converted into the same canonical markup.

Done when: the same agent operations work on a Windows app such as Notepad.

## Phase 9: Dashboard

- Index builder from records.
- Static dashboard with timeline and list views, and filters for tag, entity, error, run, launch, time range, and commit.
- `playblocks dashboard` serves it locally. A CI recipe publishes it to GitHub Pages.

Done when: the same build shows local records and a published GitHub Pages site.

## Phase 10: Workbench

- `npx playblocks workbench` serves the GUI in a browser tab.
- Live sessions, recording, and agent access through the same registry.
- In-page editor overlay, two-way chat (in page or separate window), question cards, pointing and guiding overlays, demonstrations, and shared control.
- Blockly editor that round-trips with `.spec.ts` files, with custom code blocks for unrecognized code.

Done when: a spec opens as blocks, an edit saves back to the spec, and the saved spec runs without the Workbench.

## Phase 11: Reusable steps

- The `pb(...)` grammar, parser, and structured plan.
- Built-in element categories, actions, and checks, plus project-registered categories.
- `playblocks parse` to show a sentence's plan.
- Step blocks in the Workbench.

Done when: the built-in vocabulary is covered by tests against a local test site, in both human mode and full mode.

## Later

- macOS and Linux drivers.
- Optional query pipelines for templating.
- npm name and trademark check, then publishing, only with Dan's approval.
