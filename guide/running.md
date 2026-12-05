# Running tests

- `npx playwright test` runs any spec, with or without PlayBlocks' CLI. `npx playblocks test [files...]` runs with PlayBlocks' defaults merged into the project's config and returns a short summary (counts, the first line of each failure).
- Options: `--grep`, `--project a,b` (the config's Playwright projects; `projects_list` shows them), `--workers N`, `--headed`, `--rows "1 2 5 7-11"` (only those rows of table-driven tests; also `PLAYBLOCKS_ROWS`), `--baseUrl`, `--pace` (ms between steps).
- `--workbench` marks the run as a Workbench run: Workbench-only hooks and the audit toggle take part. Runs the Workbench starts are always Workbench runs; a plain run (CLI, CI) is not.
- How many workers: `machine` reports cores, free memory and load and suggests a number. It is a suggestion; nothing changes unless you pass `--workers`.
- Suites: `data/suites/<name>.yaml`; `suite_list`, `suite_show`, `suite_run` (each test on its own, in order, with a suite map later tests can read).
- Sandboxes try changes without touching the project: `sandbox_create`, `sandbox_write <file>`, `sandbox_run`, `sandbox_diff`, then `sandbox_promote` or `sandbox_drop`.
- Results: every run writes `playblocks-results/<launch>/<test>/` (record.json, the spec as it ran, attachments, diagnosis). `records_list`, `records_open <id>`, `records_rerun <id>` (at the recorded commit), `records_branch`.
- The failure recording (off by default): `PLAYBLOCKS_DIAGNOSIS=light|full` for one run, or `settings({ diagnosis: 'full' })` on a test or block. Switch it on only to chase a failure that is hard to reproduce.
- Setup and health of the tools: `doctor` (Node, Playwright, a browser, a writable folder); `host_stop` stops the hub (the Workbench or the session host) gracefully.
- The launch block, between the master block (`pb_settings/master.ts`) and every test, never in a file: `PLAYBLOCKS_` variables set any setting for one run (`PLAYBLOCKS_DIALOG_WAIT=5000`, `PLAYBLOCKS_DIAGNOSIS=full`), and a person's own choices for Workbench runs (headed, base URL, pace, which Playwright projects): `launch_show` gives each setting with the layer it comes from, `launch_set` changes the Workbench's own layer.
