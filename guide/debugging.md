# Debugging a failure

Isolate before you read a whole log. The failure shows in one place. Ask whether it started earlier, rule out the places it cannot be, and name the step that is left. Each question has one call.

- Where does it show? `step "<sentence>"` on the open session (its receipt line names the ref, the box and whether the outline changed), or `runs_summary --run <r…>` for a finished test. Read `err.cause` first.
- Did it start earlier? `runs_cause <run>` (the failing step, the earlier divergence and the first signal), or `runs_summary` (the launch) and `signals_first <run>`. A step that passed is not the cause.
- What was on screen? `snap --max 40`, then `find "<the control>"`. A ref from that snap is what `act` clicks. If the head says `window=minimized`, the window is parked: maximize it, then snap again.
- What changed? `snap_diff --since <id>` on the live session (only the lines that appeared, changed or vanished), or `shots_diff` and `runs_diff` against the last pass. A small reply that names the first diverging step is enough.
- Narrow. `search_find "<words>"`, then `search_narrow` on the pointer it gives. Do not open the raw log.

1. Read before guessing: `records_open <record>` gives the record with the failure's `diagnosis.md` (page errors with their first frame, failed requests, console errors, the person's last input, the last steps) and any failure recording.
2. Live: `watch` (console, errors, network with bodies, page issues such as CORS, dialogs, DOM changes, input; filter by kind, level, text) and `diagnose` on a session.
3. Why an element isn't found or clicked: `find_explain` (what each part of the description matched).
4. Hard to reproduce: run again with the failure recording on (`PLAYBLOCKS_DIAGNOSIS=full`, or `settings({ diagnosis: 'full' })` on the block). A failing test then keeps the screen's last seconds (`diagnosis/screen.html`), slow frames and layout shifts (`slow-work.json`), the accessibility view (`aria.yaml`) and Chrome's performance trace (`perf-trace.json.gz`; `records_open <record> --perf` reads it with the DevTools trace engine). Light keeps all but the screen and the trace. Off by default; switch it off again after.
5. Slow or inaccessible: `vitals` (load timings, LCP, CLS, INP so far, long tasks), `audit` for one page, or the audit toggle on the block in a Workbench run. `audit --mode snapshot` reads a `file:` or `about:blank` page (navigation mode is for http(s), chrome and chrome-extension, and it says so). `cdp.subscribe Network.requestWillBeSent` keeps one DevTools session and writes rows of kind `cdp` on `watch`. `cdp.describe Network.getResponseBody` lists the parameters from the installed protocol.
6. Try the fix in a sandbox (`sandbox_create`, `sandbox_write`, `sandbox_run`), then promote it.
7. When the person is there, ask rather than guess (`ask`, `chat_send`).


## Looking through a run (search, the log ladder, pictures, signals)

Rule things out before looking closely: `log cut <r…>` keeps a window round each error (or `--around failure|signals|calls`, or any search: words, `/regex/`, an account number, a pointer), `--drop same-as-pass,noise` cuts what went as in the last pass and the repeats, and the reply lists the spans it kept and what it cut and why. Search and read inside those spans. Then start with `search find "<words>"` (or `runs summary --run <r…>` for one failed test) and follow the `next:` line of each reply. The log ladder: `runs summary` → `log tree`, `log find`, `search text`, `search first` → `log get` → `log deep`. Repeats come folded; stacks show the project's own frame first. `log patterns` lists the log's repeated shapes; `runs diff` compares a run with its last pass (which steps agree, where it diverges, and which of the three change rules fired: a new template, a count above the baseline, an unseen pair); `failures groups` and `search across --sig` find the same failure in other tests.

A worked example: cut, find, then narrow, and read as little as you can.

0. `log cut r1a2b --around errors --drop same-as-pass`: 2 spans kept of 240 entries; the rest went as in the last pass.
1. `search text "/Timeout\d+ms|TimeoutError/" --run r1a2b` (a regex between slashes; plain words, `"Exact case"` and `'any case'` work too): two hits, each a pointer such as `r1a2b/e212`, with a few words. Nothing else is read yet.
2. `log get r1a2b/e212 --around 3`: that entry with the three before and after it; `log tree r1a2b` shows which step holds it, so you see its parent ("Submit the order") without reading the whole log.
3. `search narrow r1a2b/st9 --q "account"`: inside that one step only, the line with the account number it used.
4. `records entities account 4417`: every run and test that touched that account, to see whether the failure follows the account or the test.

Every Playwright call a test made, plain code included, is in the log as a `pw` entry with its source line (`log find --run <r…> --kind pw`); when the project keeps Playwright's trace, each call also carries its waiting log (why a click waited: not visible, not stable, covered), read from the trace, which PlayBlocks never needs. The timeline's own kinds: `input` (the pointer's path, presses, keys, with times), `delta` (what appeared, changed or went away between pictures), and pictures named `appeared: ...` for something that showed for a moment.

Pictures: `shots timeline` (how much each step changed the screen), `shots at --step 9` (the picture and the text a person saw), `shots find --q "<text>"`, `shots diff`, `shots get`; `visual compare` checks the pictures against the last pass (information only). `shots similar img:<id>` (or `<run> --step 4`) says where a screen like it was seen before across the history, where only its colours match (the same app or theme on another screen) and whether the page style is the same; it reads the dashboard's index, `--index` another one. Each step's change share is the number to read in the log; the hashes behind `shots similar` are never shown. Signals: `signals first <run>` (where each flag first appeared), `signals list`, `signals registry`, `signals scan` (passed tests too), `signals try` (a new signal on old runs). Analysis on demand: `analyze run <run>` and `analyze structure` (repeating groups and stable attributes across kept pages). `index rebuild` rebuilds the history the baselines come from.
