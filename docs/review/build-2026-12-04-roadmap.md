# Build: the roadmap of 2026-12-04 (started 17:51)

Dan's request (17:51): build everything locked in the plan ("Roadmap in progress"), start to
finish, without asking; judgment calls listed here; targeted tests as fixes go in; the full
regression once at the end.

## Done, in order

1. Trial cleanups: `ops` is a short index of groups (`ops <group>`, `ops <op>` with its
   parameters, `ops --all`); parse reports a quoted part as a `value`; `records open` includes the
   diagnosis (`records.diagnosis` removed); the static dashboard in `.playblocks/dashboard`.
2. `coverage --strict` and `npm run regression:coverage`; `docs/regression/attended.md`.
3. The dialog wait as a setting (`dialogWait`, 3000 ms).
4. Keys by system: `Control` is Control everywhere, the built-in shortcuts, the key block.

## Judgment calls

- **Op groups.** Eleven groups (page, sessions, sentences, running, records, dashboard, data,
  calls, audit, trials, tools), assigned by the first word of an operation's name; a test fails
  when an operation has no group. `ops page` now lists the page group (which includes the two
  `page.*` operations) rather than the `page.` prefix.
- **`ops <op>`** shows that operation's parameters only when the word is an operation's full
  name; any other word is still a prefix.
- **parse's value.** `compare` says whole text, contains, starts with, ends with or matches the
  pattern; `role` is "element text" for element descriptions. Values of actions (`enter "Ava"`)
  stay plain strings in the reply. `--raw` (the blocks' shape) is unchanged.
- **records open** reads the diagnosis only when a record has `diagnosis.md` or a `diagnosis/`
  folder, so a passed run's reply is as before.
- **The SQLite notice** that Node prints on every dashboard call is left out by the CLI (a
  field-trial complaint, not in the locked list; a one-line filter).
- **Strict coverage for operations** asks for a Workbench (or agent or MCP) test only: demo tests
  do not call operations. Phrase forms and settings need both.
- **Dialog wait** no longer shrinks with a shorter step timeout (it was `min(timeout, 3 s)`); it
  is the setting alone.
- **The key block's sentence**: `press "Meta+A" for Mac, "Control+A" for Windows and Linux`, and
  `for others` for the systems not named ("otherwise" already starts a phrase). A system with no
  slot presses nothing. A shortcut name is the whole key expression (`press "Select all"`), not
  one part of a sequence. The system is the machine the step runs on (`process.platform`), which
  for a browser is where Playwright's browser runs.
- **Built-in shortcuts**: Select all, Copy, Cut, Paste, Undo, Redo, Save, Find, Reload, New tab,
  Close tab, Next tab, Previous tab. `defineShortcut` (public API) adds a project's own; in the
  next steps of this build shortcuts become data in the master block.
- **Node's compile cache removed again.** Two Windows CI runs with it: the whole demo took 127 s and
  130 s (90 to 96 s before) and a nested run's end grew from 2 s to 6 to 11 s, while its start
  shrank. Saving the cache at exit costs Windows more than it saves; the lighter import stays.
- **The Workbench's picker** asks `parse` for the raw shape (`raw: true`), since the default reply
  is now the readable one; CI caught it (`builder.e2e.ts`).
