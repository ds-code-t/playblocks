# dashboard

One static web app over an index built from run records.

- `buildIndex(resultsDir, file)` writes `index.db` (SQLite via `node:sqlite`): launches, runs, steps, entities, errors, logs, calls, tags. Always rebuildable.
- The app (`site/`: plain HTML/JS/CSS) loads `index.db` in the browser with sql.js. Filters: text, status, tag, entity (`kind=id`), error scope and text, launch, commit, run, time range. Views: list with detail, and a rewindable timeline. `?src=<url>` adds more sources (for example a shared, published index); rows are merged.
- Agents ask the index directly: `dashboard query` (runs newest first with the total, filtered by status, title, entity, tag, error, or launch), `xref <element>` (every run, step, log line, error, and screenshot that touched an element), and `overlap` (runs that ran at the same time and share failure text). Each brings the index at `.playblocks/dashboard/index.db` up to date first.
- The index is updated incrementally (`updateIndex`): only launches whose files changed are re-indexed. `buildIndex` rebuilds it from scratch.
- `playblocks dashboard build [--out dir]` writes the static site, with copies of the records' screenshots. `playblocks dashboard` returns the link to the live dashboard, a page of the local hub (the session host, the Workbench, or an MCP server) under `/dashboard/`: it rebuilds the index as records arrive and announces them on the hub's event stream, so the page reloads without polling. `playblocks dashboard serve [--port]` is a standalone static preview that polls, as on GitHub Pages.
- Publishing to GitHub Pages: see `docs/recipes/dashboard-pages.md`.
