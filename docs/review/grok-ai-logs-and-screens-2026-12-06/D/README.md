# Session D experiments

Rerun from the repo root `C:\pb\gcc\ai\D\repo`. Node is v22.18.0. The miners have no packages.

```
node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-all.mjs
```

That writes `D/results/summary.json` (seed `20261206`, 40,000 lines). `mine.mjs` is the library it imports. It is an independent implementation of the Drain control flow, written from the papers, not a copy of logpai or IBM source.

Browser pixels need Playwright outside the repo:

```
npm i --prefix C:\pb\gcc\ai\scratch-D playwright@1.65.2
npx --prefix C:\pb\gcc\ai\scratch-D playwright install chromium
node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-browser.mjs
```

That opens the local file `D/page.html`, writes `D/results/browser.json`, and calls `browser.close()`. Playwright 1.65's client has no `browser.process()`. The script records descendant pids of its own Node process.

Library probe:

```
npm i --prefix C:\pb\gcc\ai\scratch-D ml-kmeans@7.0.1 brain.js@2.0.0-beta.24 onnxruntime-web@1.21.0
node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-libs.mjs
```

That writes `D/results/libs.json`. `ml-kmeans` 7 is ESM-only, so the script imports its `lib/index.js` by file URL. The k-means number in that file is an easy blob sanity check. The log-data k-means number is in `summary.json`.

Do not install these into the PlayBlocks repo. Delete `C:\pb\gcc\ai\scratch-D` when finished.
