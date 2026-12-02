# record-tools

CLI/MCP/GUI operations over run records (workbench side; tests never import it).

`playblocks records list|launches|open <id> [--html]|entities [kind] [id]|errors [--scope]|rerun <id>|branch <id> --name <file>|export <id|launchId>`

Record ids can be shortened to any unique fragment.

`rerun` links the project's `node_modules` into a temporary Git worktree (a junction on Windows, which needs no admin rights) and removes the link before removing the worktree, because Git for Windows deletes through junctions. After `rerun --keep`, delete that `node_modules` link before running `git worktree remove` yourself.
