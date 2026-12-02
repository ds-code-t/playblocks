# Changelog

## Unreleased

- Phase 0: repository foundation (TypeScript, Biome, node:test, Apache 2.0 license, module manifest with boundary and license checks, CI).
- Phase 1: operation registry (tags, surfaces, reply envelope, error codes, read options) and the `playblocks` CLI with `ops`, `run`, and `doctor`.
- Phase 2: zero-setup test running (`config` module with defaults, `defineConfig`, `playblocks test`, and `playblocks config show` with sources).
- Phase 3: data scoping (`data` module with run, worker, test, and step scopes, `step`, `component`, and `test`/`expect` with the `data` fixture).
- Phase 4: templating (`template` module: `{{...}}` paths, sources, nesting, filters, defaults, masking, and `playblocks resolve`).
- Phase 5: run records (`records` reporter and worker events with entities, logs, scoped errors, and masking; `record-tools` ops to list, open, query, rerun at the recorded commit, branch, and export).
- Phase 5b: service calls (`calls` module with REST, SOAP, and SQLite adapters, declarative and code definitions, bound SQL parameters, masked and trimmed capture in records, `playblocks calls list` and `playblocks call`).
- Phase 6: snapshot engine (`describe` element-description grammar; `snapshot` module with canonical tree, levels and reveal actions, pre-map, CSS/XPath/role/text/description queries, identity replay, agent outline, and CLI ops).
- Phase 7: browser driver and agent operations (`driver` interface and in-page capture, `driver-browser` Playwright driver, `agent` sessions and ops with automatic reveal, local session host for the CLI, and the `mcp` stdio server with human-mode filtering).
- Phase 8: Windows driver (`driver-windows`: UI Automation to canonical markup, human-tier input, PowerShell and recorded backends, desktop sessions in the agent operations). Real-Windows verification is pending.
- Phase 9: dashboard (`dashboard` module: SQLite index built from records, one static app with sql.js, list and rewindable timeline views, all filters, extra shared sources, `playblocks dashboard build` and live `playblocks dashboard`, GitHub Pages recipe). Publishing to Pages is pending Dan's approval.
- Phase 10: Workbench (`workbench` module: spec files as blocks with exact round trips, Blockly GUI, session host shared with the CLI, in-page overlay, chat, questions, guides, pointing, recording, demonstrations, walkthroughs, and shared control).
- Phase 11: reusable steps (`steps` module: sentence grammar and plans, `pb()` on Playwright role locators with human and full modes, automatic reveal, `defineStep`, `playblocks parse`, phrase rows and plan view in Workbench step blocks, live steps in the overlay).
- `playblocks ops --for <surface>` lists the operations another surface gets (`--surface` stays the caller's own surface).
- Windows fixes: `.gitattributes` keeps text files LF on every platform; tests build paths with `node:path`; end-to-end projects and `records rerun` link `node_modules` with junctions (no admin rights needed), and `records rerun` removes that link before removing its worktree; end-to-end tests close servers and browsers even when they fail early, so `npm run test:e2e` always exits (with `--test-force-exit` and a 120 s per-file and per-test `--test-timeout` as a backstop); the `save` step's deliberate `innerText` has a scoped lint suppression.
- `records rerun` removes the links in its worktree (never their targets) before `git worktree remove`, leaves the worktree in place and reports why when a link cannot be removed, and removes its empty `pb-rerun-*` folder; `rerun --keep` replies with the worktree, its `node_modules` link and target, and a warning; `records cleanup <worktree>` removes a kept worktree safely (registered `pb-rerun-*` worktrees only, idempotent).
- Run records store relative paths (test file, its title path entry, error locations, trace, attachments, project `testDir`) with `/` on every OS; record tools and the dashboard index read older Windows records with `\` as `/`. Absolute paths stay native.
- Child processes started for user-facing flows (the session host, the PowerShell UI Automation helper, `playblocks test`'s Playwright run, Git calls, and the Workbench's browser opener) use `windowsHide`, so no console window flashes on Windows; the option is ignored elsewhere.
- `playblocks host stop` asks the session host to stop its sessions and exit (a token-protected request instead of a signal, which on Windows killed the host at once and left its browsers running and its `host.json` behind) and waits until the process has exited.
- Tests remove their temporary folders when they end (`tempDir` and `freshProject` in `scripts/testkit.ts` remove links first, so nothing is deleted through a `node_modules` junction); the dashboard tests keep their built sites and index inside those folders; `closeDatabases()` (calls) closes the SQLite files that `sqlite` calls keep open; the PowerShell UI Automation helper removes its `pb-uia-*` script folder when it exits.
- `spec open|save` refuse files in a sibling folder whose name starts with the project's name (the inside-the-project check was a plain prefix test); the dashboard's static server and the Workbench's site files use the same `relative()`-based check.
- `spec list` returns spec paths with `/` on every OS.
- `records rerun` finds the project inside its worktree when the project path holds Windows 8.3 short names (such as a CI runner's `RUNNER~1` temp folder): Git reports long names, so both paths are compared as real paths.
- CI also runs every check, the build, `doctor`, and the end-to-end tests on `windows-latest` (Node 22, Git Bash steps, preinstalled Chrome), and checks that text files are checked out with LF although the runner's Git uses `core.autocrlf=true`. The Ubuntu jobs (Node 22 and 24) are unchanged.
- Recorded the agreed guiding principles and operation tagging model in `AGENTS.md`.
- Recorded the agreed design decisions (packaging, setup, Library layers, visual editor, run records, dashboard) and open questions in `AGENTS.md`.
- Added `docs/design.md` (design decisions) and `docs/plan.md` (draft build plan), and linked them from `AGENTS.md`.
- Expanded the composite snapshot design (canonical tree, pre-map, three view levels with reveal actions, identity) and added a snapshot engine phase to the plan.
- Added service calls (REST, SOAP, database) to the design and a service-call phase to the plan.
- Added components (nested reusable steps) and their C-shaped block representation to the design.
- Added data blocks, template pills, and phrase rows to the visual editor design.
- Added the in-page editor overlay, recording, and live steps to the Workbench design.
- Added human and agent collaboration tools (chat, questions, guiding overlays, pointing, demonstration, shared control) to the Workbench design.
