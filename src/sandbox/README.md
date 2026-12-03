# sandbox

Throw-away branches of the project's files (Phase 51), kept inside the project at `.playblocks/sandboxes/<name>/` so they are easy to find and to clean (pickleball's copy-on-write store sandboxes, as the idea).

- A sandbox keeps only what changed (`files/`; a deleted file is a tombstone), the hash of each project file when it was first changed, an owner and a time to live (24 hours by default).
- `sandbox.create <name> [--owner --ttl]`, `sandbox.write <name> <path> --text|--from`, `sandbox.read`, `sandbox.delete` (tombstone), `sandbox.diff` (add, update, delete, and `projectMoved` when the project changed the file since), `sandbox.run <name> [files] [--grep]` (rebuilds `tree/`: the project with the changes applied, `node_modules` linked; runs the tests there with `PLAYBLOCKS_SANDBOX` set; copies the run's records into the project's results), `sandbox.promote <name> [--force]` (copies the changes into the project; refuses conflicts unless forced), `sandbox.drop`, `sandbox.list`, `sandbox.clean` (drops expired ones).
- The project's own files are never touched except by `promote`.
