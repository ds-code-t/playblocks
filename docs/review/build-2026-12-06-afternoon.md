# Build report: the 2026-12-06 afternoon locks

Builder: Claude (session in the commit trailers). Branch: main. Judgment calls: `docs/review/judgment-calls-clean-sheet.md`, "Building the 2026-12-06 afternoon locks", 71 to 125.

## Not built, and why (first)

- **Area 6, remote machines (design part 7): not built here.** The coordinator moved it to a second builder working in its own clone (`/home/claude/pb-remote`) to go faster, before I started it. Nothing of it is in my commits: not the layer-cut investigation, the machine server, the lease and slots, priority, the maps, benching or the Machines page. Two facts I found while reading for it, for the other builder: a run-wide map exists today (the run store, `src/data/runstore.ts`: one file with a lock, shared by every worker on one machine), and paths are read by `parsePath` in `src/data/path.ts` for saves and lookups, while `{{ }}` references go through JSONata and `file:` uses `#` for the path inside a file (several places in `src/template/ops.ts` still split on `.` themselves). The data tree's name-clash check (`src/data/tree.ts`) ignores case and extension only, and fires when the clashing name is read, not at load.
- **The profile cluster (open item 10)** was left untouched, as asked (paused).
- **Area 3 and the ReportPortal repeated-picture detail were paused by Dan at 13:09** and unpaused at 13:20 when the research came back; both were then built.
- **Attended, not possible here:** a real VDI; Windows proxy settings (Internet Options, PAC, WinHTTP) on Casita; a real ReportPortal server (tested against a fake one on loopback); the six Casita fixes at 125% and 150% (round 4 prompt: `docs/review/grok-prompt-casita-retest-3-2026-12-06.md`).
- **Open item 46** (one APNG flipbook per failed test in ReportPortal) stays open: it asks Dan to try it on his instance.

## A mistake, fixed

While fixing CI in a separate worktree I linked `node_modules` into it and staged with `git add -A`, so commit 72f5181 carried a `node_modules` symlink. Rebasing then replaced my own `node_modules` with a link to itself. Fixed in ff92d8d (link removed, `/node_modules` in `.gitignore`), then a clean `npm ci`. Since then I stage named files in worktrees. Also: one push (3b04742) failed lint because I ran `npm run check` before the last edit; from then on the check ran on the exact staged tree before each commit.

## What was built, per area

1. **Re-finding, DOMSnapshot base, Pega torture page** (b639451): scoring re-find with a margin (a single exact match wins outright, no clear winner stops and names both); the browser snapshot reads DevTools' DOMSnapshot on ordinary pages and the walker on huge ones (recipe parts `base`, `huge`); `scripts/fixtures/pega/` with `scripts/pega-torture.ts` (10 of 10).
2. **Launch names, health checks, the two proxy entries, failure diagnosis** and **5. the ledger, crash-safe publishing, retention, the admin page, opt-in Pages publishing** (3b04742, CI fixes 31587b5, 72f5181, ff92d8d).
3. **Layered logs, signals, screens, the unified search and the analysis** (01e11d2): `log.jsonl` and deep entries, pictures stored once with change scores, signals and the failure scan, the log and search tools on a decoupled core (`src/search-core`), structure analysis after a run; design principle 21 (decoupling).
4. **The ReportPortal block** (c0a75f6): setting `reportPortal`; the official agent as an optional peer dependency; its wrapper reporter always in the default config and idle while off; the key from a secret by name, refused in settings, masked in everything printed; analytics off; only the test's own steps as items; pictures `failure` | `failureOnly` | `every` | `none`, each distinct picture once per launch, a repeat as a line of text; a test's own `pictures` wins. Judgment calls 117 to 125.
- **Grok's round 3 Casita retest, six fixes** (c7d8423): the CLI keeps `Fix:`; no 5 s graft wait when the DevTools port has no page or does not answer within about 1 s; a replaced first window is read again from the main window (with a log line); held finds say so once per page; `frame.scale`, `frame.screen`, `meta.dpi`, `meta.dpiAware`; PrintWindow pictures in the boxes' pixels and off-screen boxes marked in the viewer. Judgment calls 113 to 116. Windows-only parts are tested on Linux with fake backends; Casita checks them in round 4.

## Tests and CI

- `npm run check` exit 0 on the staged tree before each commit.
- Full `npm run test:e2e`: 143 of 143 after areas 1 to 3; 144 of 144 (with the new ReportPortal e2e) before c0a75f6.
- New tests: `src/driver-windows/graft.test.ts`, `src/driver-windows/window.test.ts`, `src/steps/capture.test.ts`, `src/config/runner.test.ts` (Fix line), `src/records/rppictures.test.ts`, `src/steps/reportportal.test.ts`, `src/steps/reportportal.e2e.ts` (fake ReportPortal server: the launch, step items, the key on every request and in no body, one picture per distinct image, a repeat as text, a test's own choice).
- CI (four jobs): 3b04742 and 31587b5 failed (lint formatting; Windows coverage of `admin.apply`), fixed by 31587b5, 72f5181 and ff92d8d, all green; 01e11d2 green; c7d8423 green; c0a75f6 green on all four jobs.

## Also fixed on the way

- `PLAYBLOCKS_RUN_PREPARED`, `PLAYBLOCKS_LAUNCH_NAME`, `PLAYBLOCKS_INITIATOR`, `PLAYBLOCKS_MACHINE` and a few other own variables were warned about as unknown (seen in the ReportPortal stream).
- `readSecret(name)` is exported from the template module (the `secret:` lookup as a function).
