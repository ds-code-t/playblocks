# records

Library side of run records.

- In tests: `entity(kind, id, attrs?)`, `log(msg)`, `recordError(err, scope)`, `recordEvent(event)`. Events go to a per-attempt file in the project output folder and carry the current step path.
- Reporter: `playblocks/reporter` (on by default via the config defaults) writes `playblocks-results/<launchId>/launch.json`, `changes.diff`, and one folder per test attempt with `record.json`, `spec.ts`, attachments, and a link to the trace. Secrets are masked.

Tooling (list, open, rerun, branch, export) lives in the `record-tools` module.
