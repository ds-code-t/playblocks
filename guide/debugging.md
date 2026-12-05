# Debugging a failure

1. Read before guessing: `records_open <record>` gives the record with the failure's `diagnosis.md` (page errors with their first frame, failed requests, console errors, the person's last input, the last steps) and any failure recording.
2. Live: `watch` (console, errors, network with bodies, page issues such as CORS, dialogs, DOM changes, input; filter by kind, level, text) and `diagnose` on a session.
3. Why an element isn't found or clicked: `find_explain` (what each part of the description matched).
4. Hard to reproduce: run again with the failure recording on (`PLAYBLOCKS_DIAGNOSIS=full`, or `settings({ diagnosis: 'full' })` on the block). A failing test then keeps the screen's last seconds (`diagnosis/screen.html`), slow frames and layout shifts (`slow-work.json`), the accessibility view (`aria.yaml`) and Chrome's performance trace (`perf-trace.json.gz`; `records_open <record> --perf` reads it with the DevTools trace engine). Light keeps all but the screen and the trace. Off by default; switch it off again after.
5. Slow or inaccessible: `vitals` (load timings, LCP, CLS, INP so far, long tasks), `audit` for one page, or the audit toggle on the block in a Workbench run.
6. Try the fix in a sandbox (`sandbox_create`, `sandbox_write`, `sandbox_run`), then promote it.
7. When the person is there, ask rather than guess (`ask`, `chat_send`).
