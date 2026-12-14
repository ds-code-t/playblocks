# Tools, in layers

Start at the top layer that can answer. Each line is one tool and the call that comes next. Every operation of this version is the `operations` chapter. The `devtools` group is last: the computer returns a summary, not a body or a heap to read.

## Index

- `ops` is the groups and how many operations each has. Next: `ops <group>` for one group, or `ops <name>` for one operation's parameters.
- `ops --all` is every operation, one line each. Next: that call, or `batch` when you already know several.

## Look

- `search_find "<words>"` searches every kept log, snapshot and picture text. Next: `search_narrow` on the pointer it returns.
- `search_narrow <pointer>` stays inside that one pointer. Next: `search_exact` when you need a field, a role or a box.
- `search_exact` is one composite query. Next: the call the pointer names (`log get`, `snap`, or `shots get`).

## Isolate

- `session_start`, then `step "<sentence>"`. The receipt says whether the outline changed. Next: `snap_diff --since <id>` when you need the lines.
- `runs_cause <run>` is the failing step, where it diverged from the last pass, and the first signal. Next: `runs_window <run> --at failure --back`.
- `runs_window` is the logs, calls, signals, pictures and steps around that moment. Next: `state_digest` or `signals_first` when the question is what an earlier step left behind.
- `snap_diff` is the outline lines that appeared, changed or vanished. Next: `find` or `act` on a ref from those lines.
- A page dialog (alert, confirm, prompt) blocks the page. `snap` then returns `blocked: dialog` and one line, `dialog confirm "..." [blocking]`; a `step` that opened it says so in its reply, and any other call that needs the page fails at once with `E_STATE`. Next: `dialog accept` or `dialog dismiss` (`--text` for a prompt).

## See

- `screenshot_diff` reports the percent changed, a shift or a new region, and the boxes. It does not return the picture. Next: `shots_text` when the question is the words.
- `shots_text` reads words and boxes (Windows OCR; another platform says it cannot). Next: `find` the control those words name.
- `screenshot --marks` returns the picture pointer and a numbered list of the controls. Next: `find` or `act` on that control's name.
- `shots_diff --box x,y,w,h` limits a comparison to one region. Next: `screenshot_diff` on the live page when the session is still open.

## Compare

- `runs_diff <run> --baseline last-pass` names the first matched step that differs. Next: `runs_window --back` on that step.
- `runs_baseline <run> set` marks a known-good run (a tag on the record). Next: `runs_diff --baseline golden`. `clear` takes the mark off.
- `runs_trend <test> --last 8` is result, duration, script version and commit. Next: `runs_diff` on the first fail in that table. A line that says the baseline is of another definition means the sentences changed.

## Control

- `events_wait` reads the next hub events. A listen request on MCP is the same stream, pushed. Next: the operation the event names. `watch --since <seq>` is the cursor when you subscribed with `cdp_subscribe`.
- `view_set <name> "click the \"Save\" Button"` keeps one element. Next: `snap --view <name>` or `watch --view <name>`. A view is opt-in. The full outline stays the default.
- `batch` runs an ordered list of `{op, input}` and stops on the first error. Next: any `attention` pointers on the reply. A pointer is not an instruction.
- `attention_rules` lists the rules that raise those pointers and any problem with the project's `attention.json` (it overrides a shipped rule's fields, adds a rule, or removes one; a set where two rules could name the same row is refused).

## DevTools

These are the `devtools` group. Ask for the summary. Do not ask for a raw body or the text of a heap snapshot.

- `cdp_subscribe` writes rows of kind `cdp` on `watch`. Next: `watch --since <seq>`. `cdp describe` lists one command's parameters before you send it.
- `net_get <id>` returns redacted headers, timing and `body:<hash>`, never the body text. Next: `net_search "<words>"` (at most eight lines).
- `net_mock`, `net_block` and `net_throttle` install a route. Next: `net_rules`, then `net_clear` when you are done. A step receipt names the rules still active.
- `state_digest` and `state_diff` name cookies, storage and databases by hash. They do not return the values. Next: `step` the sentence that should have cleared them.
- `perf_insights` is at most five lines. The trace file stays on disk. Next: open that file only when the five lines are not enough.
- `emulate` sets colour scheme, motion, contrast, viewport, locale, offline, CPU rate or a named network, and says what it replaced. Next: `emulate --reset`.
- `styles <ref>` is the cascade that won. `listeners <ref>` lists the handlers and their lines. Next: `ax_query` when the question is the accessibility tree.
- `logpoint_set <script url> <line> <expression>` logs the expression and does not pause. Next: `logpoint_list`, then `logpoint_drop`.
- `mem_counters` reads heap, nodes, documents and listeners. Next: `mem_snapshot` for the eight largest classes and retainers, then `mem_diff` against an earlier class list. A snapshot over 48 MB is left on disk and not summarised.
- `eval --pure` reads a value and refuses a write. Next: `step` when you meant to change the page.
- `ax_query --role button --name Keep` asks Chrome's accessibility tree. `ax_query --full` writes the tree to a file and returns a count. Next: `find` when you need to act.
- `export_har <run>` and `export_otel <run>` write a file beside the run and return its path. Secret headers are redacted. No network call.
- `state_clear` clears the session's cookies and every storage type of the page's origin, and names what it removed. Next: `state_digest` to see it is empty. A saved test records the same names, never values, at its start and end (`k: state` entries on the log).
- `net_resend <id>` sends that request again with the session's cookies and returns its status, time and size, not the body. A request that had a body needs `--body`. Next: `net_get` on the new row when you need its headers.
- `audit_forms` is Chrome's form check on the live page (a field without a label, a bad autocomplete, a duplicate id), one short line each.
- `emulate --sensor accelerometer:0,9.8,0` (also gyroscope, magnetometer, gravity, linear-acceleration, or `ambient-light:300`) overrides a device sensor. `--geolocation lat,lon` sets the position. Next: `emulate --reset`.
- `session_start --dense` also records async frames behind an uncaught error (on the page error row, after `async:`), media player errors (`log`/`media` rows) and Reporting API reports (`log`/`report` rows). A Chrome without one of these leaves one `log`/`dense` note.
- A `console` row on `watch` keeps up to three non-text arguments as JSON previews in `args`, 80 characters each. Read `args` before you reach for `eval`.
