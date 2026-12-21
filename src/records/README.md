# records

Library side of run records.

- In tests: `entity(kind, id, attrs?, use?)` (`use` is `read`, `write`, or `mention`, the default), `log(msg)`, `recordError(err, scope)`, `recordEvent(event)`. Events go to a per-attempt file in the project output folder and carry the current step path.
- Steps carry stable keys: `id` is `file:line:hash` (the spec file and line of the step call, and a hash of its title or sentence). `step()` and `pb()` locate their Playwright step at the test's call. `scriptVersion` is 12 hex of the ordered `key|hash`. `diverge` aligns those keys by a longest common subsequence. `harOf` and `otelOf` build a HAR 1.2 and OTLP-JSON from plain rows. No network call.
- Reporter: `playblocks/reporter` (on by default via the config defaults) writes `playblocks-results/<launchId>/launch.json`, `changes.diff`, and one folder per test attempt with `record.json`, `spec.ts`, attachments, and a link to the trace. Secrets are masked, in the test's own output folder too.
- Paths: relative paths in records (`test.file`, the spec file entry of `test.titlePath`, error `loc`, `trace`, attachment `file`, and `config.projects[].testDir` in `launch.json`) use `/` on every OS. Absolute paths (`rootDir`, `cwd`, `git.root`) are stored as the OS gives them, because tools open them as real paths. The writer makes them with the shared path utility (`src/paths`).
- The density: every record states the density its test was kept at (`timeline`: `light`, `onFailure` or `dense`, from the test's settings event). Deep log entries are kept for a failed test, or always where `timeline.keepDeep` is `always`; step pictures are dropped after scoring where `timeline.keepPictures` is off.
- Links (`links.ts`), written as fields on the entries they belong to: a request whose address an element of the frame of that moment names (`src`, `href`, or a form's `action` with any query) carries that element's ref, the attribute and the frame (`d.el`, `d.attr`, `d.frame`), at every density; the frame is the first one kept at or after the request, else the last before it. At the density dense a request's finished row carries who started it (`d.cause`: `step` or `background`) and its async stack (`d.stack`), from the watch. A linked entry is never folded into a count.

Tooling (list, open, rerun, branch, export) lives in the `record-tools` module.
