# record-tools

CLI/MCP/GUI operations over run records (workbench side; tests never import it).

`playblocks records list|launches|open <id> [--html]|entities [kind] [id]|errors [--scope]|rerun <id> [--keep]|cleanup <worktree>|branch <id> --name <file>|export <id|launchId>`

Record ids can be shortened to any unique fragment.

`rerun` makes a temporary Git worktree (`<tmp>/pb-rerun-XXXXXX/repo`) and links the project's `node_modules` into it (a junction on Windows, which needs no admin rights). Afterwards it removes every link in the worktree first (only the link, never its target), then runs `git worktree remove --force`, then removes the empty `pb-rerun-*` folder. Git for Windows deletes through junctions, so if a link cannot be removed the worktree is left in place and the reply's `cleanup.error` (or the error's `fix`) says so.

`rerun --keep` leaves the worktree; its reply has `kept` with the `worktree` path, the `link` path, its `linkTarget`, and a warning. Remove a kept worktree with `playblocks records cleanup <worktree>` (the `pb-rerun-*` folder works too), not by deleting the folder. `cleanup` accepts only a `pb-rerun-*` worktree in the temp folder that its repository still lists as a worktree, and refuses anything else without touching it. It runs the same safe removal and is idempotent: cleaning an already removed worktree reports `already: true`.
