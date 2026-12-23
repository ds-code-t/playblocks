# record-tools

CLI/MCP/GUI operations over run records (workbench side; tests never import it).

`playblocks records list|launches|open <id> [--html]|entities [kind] [id]|errors [--scope]|rerun <id> [--keep]|rerun-cleanup <worktree>|branch <id> --name <file>|export <id|launchId>`

`runs.cause <run>` is one small reply for a failed run: the first failing step, the earlier step where it diverged from the last pass (the same comparison as `runs.diff`), and the first signal. Nothing else, plus the next call.

`runs.diff <run> --baseline last-pass|golden|rolling:N` names another definition and the first matched step that differs. `runs.baseline <run> set|clear` writes the golden tag on the record. `runs.trend <test> --last N` is the short table, with PlayBlocks' own work in each run (`own:`). `runs.own <run> --over 500` is what PlayBlocks' own work cost, a line for each step (`runCost` in `src/own` sums the log up), with the settings a block or a line changed on the way, by the step that did. `export.har` and `export.otel` write files beside the run; a launch's OTLP files are a list. `records.export` is still the zip.

`runs.window <run> --at failure` returns the timeline of the failing step, from 2 seconds before it starts to its error (logs, calls, signals, pictures, steps, and the page kept at the failure), ordered by time; an entry named by its pointer is covered the same way, from its start to its end. `--back` moves the anchor to the diverging step. `log.find --category error --sentence "<step>"` keeps one category and one step. The sentence is read by the grammar and matched by the hash in the step key.

A run is named the same way everywhere: by its pointer (`r1a2b`, `r1a2b.1` for a retry; the newest run of that test), its record id, or any unique part of the id (`runOf` in `src/records/store.ts`). A reply names each run by what leads to that very run (`ptrOf`): its pointer while it is the newest under it, else its id. `shots.get` gives a step picture (`img:<id>`) or the picture of the page kept at a failure (`snap:<run>.failure`). Relative paths in records use `/` on every OS (see the `records` README); the dashboard index is built from the same readers. `export` zips the record files byte for byte (records are immutable).

`rerun` makes a temporary Git worktree (`<tmp>/pb-rerun-XXXXXX/repo`) and links the project's `node_modules` into it (a junction on Windows, which needs no admin rights). Afterwards it removes every link in the worktree first (only the link, never its target), then runs `git worktree remove --force`, then removes the empty `pb-rerun-*` folder. Git for Windows deletes through junctions, so if a link cannot be removed the worktree is left in place and the reply's `cleanup.error` (or the error's `fix`) says so.

`rerun --keep` leaves the worktree; its reply has `kept` with the `worktree` path, the `link` path, its `linkTarget`, and a warning. Remove a kept worktree with `playblocks records rerun-cleanup <worktree>` (the `pb-rerun-*` folder works too), not by deleting the folder. `rerun-cleanup` accepts only a `pb-rerun-*` worktree in the temp folder that its repository still lists as a worktree, and refuses anything else without touching it. It runs the same safe removal and is idempotent: cleaning an already removed worktree reports `already: true`.
