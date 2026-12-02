# agent

Agent operations over live sessions: `session start|stop|list`, `open`, `snap`, `find`, `act`, `reveal`, `wait`, `screenshot` (human tier, usable in human mode), and `eval`, `cdp`, `network`, `logs` (control tier, full access only). Operations marked `host: session` run where sessions live: the CLI forwards them to a local session host (`playblocks host serve`, started on demand, 127.0.0.1 with a token in `.playblocks/host.json`; `playblocks host stop` asks it to stop its sessions and exit, and waits until it has); MCP and the Workbench hold sessions in their own process.

`act` and `reveal` accept a ref from the latest `snap`, or any query (`the "Save" Button`, `role=button[name="Save"]`, `css=...`). Reachable elements are revealed first, the way a person would.
