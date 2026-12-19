# Field trials

A field trial is you (an AI agent) trying PlayBlocks in this project the way its users will, and
reporting what you found. The kit is `trials/README.md` (`trial_init` writes it): three scripts
(role-play, every tool, real work) and the shape of your answers (`trials/report.schema.json`).

- `trial_start --agent <name> --script <role-play | every-tool | real-work | efficiency> [--variant "<what you compare>"]`: from now on every call
  you make through the CLI or MCP is timed and logged (tool, time, reply size, errors).
- Playing the person: the CLI with `--as person` (or `npx playblocks mcp --person`) uses the
  human-mode tools, and the Workbench takes that input as the person's own: shared control lets it
  through and the page does not mark it as the agent's.
- `trial_report --answers '{"cold": true, "missing": [...], "wished": [{"tool": "...", "savesSeconds": 20}]}'`:
  your own words. Say `{"cold": false}` if you remember earlier sessions.
- `trial_stop`: the report is written into `trials/<date>-<agent>-<script>/` (report.json, report.html):
  time to the first useful action (calls and characters read before it), every dead end with the
  exact call and reply, each tool's time and reply size with slow and wordy ones flagged, round trips
  on the chat and events channels. `trial_list` and the dashboard's Trials page compare trials.

## The efficiency trial

The same four tasks each time, on the same small demo project, so agents and choices can be
compared by what they cost. `trial_start --script efficiency` writes the demo into
`trials/efficiency-demo/` and returns the tasks:

- `why-failed`: the test "checkout" fails; say why in one line.
- `find-value`: which account number did the test "transfer" use?
- `brief-message`: what did the message that shows for about a second in the test "save" say?
- `fix-selector`: the test "search" fails because a button was renamed; give the corrected sentence.

Answer each with `trial_answer <task> "<answer>"` (it returns the next task). `trial_stop` scores
them: right or wrong, and the calls, tokens (characters / 4) and time each took. Use `--variant` to
name what a run compares ("structured replies", "without log cut") and compare the reports.

