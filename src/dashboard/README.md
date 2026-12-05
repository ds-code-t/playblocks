# dashboard

One static web app over an index built from run records.

- `buildIndex(resultsDir, file)` writes `index.db` (SQLite via `node:sqlite`): launches, runs, steps, entities, errors, logs, calls, tags. Always rebuildable.
- The app (`site/`: plain HTML/JS/CSS) loads `index.db` in the browser with sql.js. Filters: text, status, tag, entity (`kind=id`), error scope and text, launch, commit, run, time range. Views: list with detail, and a rewindable timeline. `?src=<url>` adds more sources (for example a shared, published index); rows are merged.
- Agents ask the index directly: `dashboard query` (runs newest first with the total, filtered by status, title, entity, tag, error, or launch), `xref <element>` (every run, step, log line, error, and screenshot that touched an element), and `overlap` (runs that ran at the same time and share failure text). Each brings the index at `.playblocks/dashboard/index.db` up to date first.
- The index is updated incrementally (`updateIndex`): only launches whose files changed are re-indexed. `buildIndex` rebuilds it from scratch.
- `playblocks dashboard build [--out dir]` writes the static site, with copies of the records' screenshots. `playblocks dashboard` returns the link to the live dashboard, a page of the local hub (the session host, the Workbench, or an MCP server) under `/dashboard/`: it rebuilds the index as records arrive and announces them on the hub's event stream, so the page reloads without polling. `playblocks dashboard serve [--port]` is a standalone static preview that polls, as on GitHub Pages.
- Publishing to GitHub Pages: see `docs/recipes/dashboard-pages.md`.

- Triage (Phase 59, `triage.ts`): `triage "<title or error text>"` finds the test, reads its history (failing since when, flaky or not), compares the test's own code as it ran at its last pass, its first failure and now, names the commits, and lists what else failed in the same launch with the same message, environmental errors and services found down; a verdict (environment, the test changed, the app or its data, unclear) leads the lines.
- Services (Phase 59, `services.ts`): `services.list`, `services.harvest [--write] [--only ...]` (from the service calls and the servers seen in run records' watch rows), `services.check [names]` (now, read-only, no test run), `services.init` (writes `tests/health.spec.ts` and the list when missing). The site gains a Services view (`services.js`, data in `services.json` beside `index.db`, refreshed with the index): each service, its last pass and failure, a history of dots, the tests that use it, and servers seen but not listed; Rerun appears where the dashboard is served by the hub.

## Publishing

- `playblocks dashboard publish --to pages:owner/repo` (GitHub Pages) or `--to folder:path` adds this machine's run records to the target and rebuilds the dashboard there. The target keeps every machine's records under `records/`; a publish never replaces another's, trims the set by the retention limits (`--keepDays`, `--keepSize`; 3 days or 2 GB) and leaves traces and videos local. There is never a default target. The token is read by name from the environment (`--token NAME`; `GITHUB_TOKEN` in GitHub Actions).
- The publish block: the `publish` setting on any block (master, test, flow, step) publishes when that block finishes; the reporter does it once the record is written, by running this command. `localDashboard` (on for Workbench runs, `PLAYBLOCKS_LOCAL_DASHBOARD=true` for plain ones) rebuilds `.playblocks/dashboard` at the end of a run.
