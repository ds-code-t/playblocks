# watch

One event stream per page (Phase 51), shaped for agents: every row is one flat JSON object with `seq` (the cursor), `at`, `kind`, `sub`, the kind's own fields and the step that was running.

- Kinds: `console` (level, text, where), `error` (message and up to 20 stack frames), `net` (request, response with status and time, finished with size, failed; joined by `id`; an EventSource message is `sub: eventsource`), `ws` (opened, sent, received, closed), `dialog`, `download`, `nav`, `popup`, `input` (the person's own trusted clicks, keys, typing summarised, changes and submits, with `person: true`; pushed at once through a page binding), `dom` (mutations summarised four times a second: added, removed, attributes, where), `log` (Chromium's violations, interventions and deprecations, through CDP, including a cross-site iframe long task and a worker CORS issue), `cdp` (events asked for with `cdp.subscribe`), `step` (which step started).
- WebSocket and EventSource text is cut to `frameBytes` (default 200). `bytes` is the full length. A log or audit issue that the page and a child both report within a second is kept once. A worker does not support violation reports; those rows are the issues the worker does send.
- Redaction before a row is kept: authorization and cookie headers, secret-named headers, query parameters and `name=value` pairs, bearer and basic credentials; secret fields' typed values; `redacted` lists what was replaced.
- A ring (5000 rows) and an optional NDJSON spill file rotated once at 8 MB.
- `read({ since, kinds, match, level, limit, fields, human })` and `wait(query, ms)` (a long poll that returns as soon as a matching row arrives).
- `diagnose(rows, failure)`: a short plain-lines summary for an agent (page errors with their first frame, failed and 4xx/5xx requests, console errors and warnings, the person's last input, the last steps).
