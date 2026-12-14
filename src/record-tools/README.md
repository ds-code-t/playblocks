# record-tools

CLI/MCP/GUI operations over run records (workbench side; tests never import it).

`playblocks records list|launches|open <id> [--html]|entities [kind] [id]|errors [--scope]|rerun <id> [--keep]|rerun-cleanup <worktree>|branch <id> --name <file>|export <id|launchId>`

`runs.cause <run>` is one small reply for a failed run: the first failing step, the earlier step where it diverged from the last pass (the same comparison as `runs.diff`), and the first signal. Nothing else, plus the next call.

`runs.diff <run> --baseline last-pass|golden|rolling:N` names another definition and the first matched step that differs. `runs.baseline <run> set|clear` writes the golden tag on the record. `runs.trend <test> --last N` is the short table. `export.har` and `export.otel` write files beside the run; a launch's OTLP files are a list. `records.export` is still the zip.

`runs.window <run> --at failure` returns the timeline around that moment (logs, calls, signals, pictures, steps), ordered by time. `--back` moves the anchor to the diverging step. `log.find --category error --sentence "<step>"` keeps one category and one step. The sentence is read by the grammar and matched by the hash in the step key.

Record ids can be shortened to any unique fragment. Records are read through `posixRecord`/`posixLaunch` (see the `records` README), so relative paths come back with `/` on every OS, also for older records written on Windows; the dashboard index is built from the same readers. `export` zips the record files byte for byte (records are immutable); they are normalized whenever they are read.

`rerun` makes a temporary Git worktree (`<tmp>/pb-rerun-XXXXXX/repo`) and links the project's `node_modules` into it (a junction on Windows, which needs no admin rights). Afterwards it removes every link in the worktree first (only the link, never its target), then runs `git worktree remove --force`, then removes the empty `pb-rerun-*` folder. Git for Windows deletes through junctions, so if a link cannot be removed the worktree is left in place and the reply's `cleanup.error` (or the error's `fix`) says so.

`rerun --keep` leaves the worktree; its reply has `kept` with the `worktree` path, the `link` path, its `linkTarget`, and a warning. Remove a kept worktree with `playblocks records rerun-cleanup <worktree>` (the `pb-rerun-*` folder works too), not by deleting the folder. `rerun-cleanup` accepts only a `pb-rerun-*` worktree in the temp folder that its repository still lists as a worktree, and refuses anything else without touching it. It runs the same safe removal and is idempotent: cleaning an already removed worktree reports `already: true`. (It was called `records cleanup` before; that name is left free for a later feature that removes old records, and is not kept as an alias.)
