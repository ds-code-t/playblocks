# dashboard

One static web app over an index built from run records.

- `buildIndex(resultsDir, file)` writes `index.db` (SQLite via `node:sqlite`): launches, runs, steps, entities, errors, logs, calls, tags. Always rebuildable.
- The app (`site/`: plain HTML/JS/CSS) loads `index.db` in the browser with sql.js. Filters: text, status, tag, entity (`kind=id`), error scope and text, launch, commit, run, time range. Views: list with detail, and a rewindable timeline. `?src=<url>` adds more sources (for example a shared, published index); rows are merged.
- `playblocks dashboard build [--out dir]` writes the static site; `playblocks dashboard [--port]` serves it and rebuilds the index as records arrive (the page refreshes live).
- Publishing to GitHub Pages: see `docs/recipes/dashboard-pages.md`.
