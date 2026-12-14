# records

Library side of run records.

- In tests: `entity(kind, id, attrs?, use?)` (`use` is `read`, `write`, or `mention`, the default), `log(msg)`, `recordError(err, scope)`, `recordEvent(event)`. Events go to a per-attempt file in the project output folder and carry the current step path.
- Steps carry stable keys: `id` is `file:line:hash` (the spec file and line of the step call, and a hash of its title or sentence), and `def` is the hash of the project step definition (`defineStep`) that ran a `pb()` sentence. `step()` and `pb()` locate their Playwright step at the test's call. `scriptVersion` is 12 hex of the ordered `key|hash|def`. `diverge` aligns those keys by a longest common subsequence. `harOf` and `otelOf` build a HAR 1.2 and OTLP-JSON from plain rows. No network call.
- Reporter: `playblocks/reporter` (on by default via the config defaults) writes `playblocks-results/<launchId>/launch.json`, `changes.diff`, and one folder per test attempt with `record.json`, `spec.ts`, attachments, and a link to the trace. Secrets are masked.
- Paths: relative paths in records (`test.file`, the spec file entry of `test.titlePath`, error `loc`, `trace`, attachment `file`, and `config.projects[].testDir` in `launch.json`) use `/` on every OS. Absolute paths (`rootDir`, `cwd`, `git.root`) are stored as the OS gives them, because tools open them as real paths. Readers use `posixRecord`/`posixLaunch`, which also turn the `\` of records written on Windows by older versions into `/` (so a `\` in those fields is always read as a separator).

Tooling (list, open, rerun, branch, export) lives in the `record-tools` module.
