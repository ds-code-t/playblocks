# Field trials

A field trial is you (an AI agent) trying PlayBlocks in this project the way its users will, and
reporting what you found. The kit is `trials/README.md` (`trial_init` writes it): three scripts
(role-play, every tool, real work) and the shape of your answers (`trials/report.schema.json`).

- `trial_start --agent <name> --script <role-play | every-tool | real-work>`: from now on every call
  you make through the CLI or MCP is timed and logged (tool, time, reply size, errors).
- Playing the person: the CLI with `--as person` (or `npx playblocks mcp --person`) uses the
  human-mode tools, and the Workbench takes that input as the person's own: shared control lets it
  through and the page does not mark it as the agent's.
- `trial_report --answers '{"cold": true, "missing": [...], "wished": [{"tool": "...", "savesSeconds": 20}]}'`:
  your own words. Say `"cold": false` if you remember earlier sessions.
- `trial_stop`: the report is written into `trials/<date>-<agent>-<script>/` (report.json, report.html):
  time to the first useful action (calls and characters read before it), every dead end with the
  exact call and reply, each tool's time and reply size with slow and wordy ones flagged, round trips
  on the chat and events channels. `trial_list` and the dashboard's Trials page compare trials.
