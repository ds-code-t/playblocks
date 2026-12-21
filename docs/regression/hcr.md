# PlayBlocks HCR: human collaboration regression

The HCR is a set of instructions an AI agent carries out by hand on a live, headed Chrome page (and, in its last section, on Dan's Windows desktop). The agent plays both sides of a collaboration: the **agent** that works in human mode through the CLI or MCP, and the **person** who works only through what is on screen. Each test checks one way the two sides work together.

The idea comes from pickleball's PKB-HCR. Only the concept was taken: the tests below are written for PlayBlocks as it exists today, with its own operation names. Pickleball tests for other browsers, mobile, Java, Cucumber, Maven, jar packaging, and pickleball-only verbs are left out (see the mapping table at the end).

## 1. Purpose and how to run it

The HCR proves, end to end on a real page, that a person and an agent can talk, ask, guide, point, record, and hand control back and forth, and that human mode holds. Automated end-to-end tests (`src/**/*.e2e.ts`) cover much of this headless; the HCR covers what those tests cannot: a headed browser, real timing, the person's view, and the Windows desktop.

How to ask for it:

| Request | What the agent does |
|---|---|
| "Run the PlayBlocks HCR" | The whole catalog. Only when Dan asks for it explicitly. Finishing a phase or a full regression does not trigger it. |
| "Run PB-HCR-12" (any id) | That one test. An agent may also run a few single tests without asking when a change may have affected what they cover; it records why it picked each one. |
| "Run the HCR cases an agent can run alone" | `npm run build`, then `node scripts/hcr-run.ts`: PB-HCR-35, 36, 40 and 74 to 76, headless, with P played through real input (section 3, "Run by the agent alone"). |
| "Run the PlayBlocks HCR, Windows section" | PB-HCR-W01 to W08, attended, on Dan's PC. Part of the attended regression (`attended.md`). |

Failures: let the run finish and collect every failure. Fix them together, each with a reproducing automated test where one can exist, then rerun only the tests that failed.

Results go in `docs/regression/runs/<yyyy-mm-dd>.md` (add `-2`, `-3` for a second run on the same day). The file starts with a short header (date and time, commit, machine and OS, Chrome version, who played the person: the same agent or a second one) and then the scoreboard:

| ID | Title | Result | Evidence | Notes |
|---|---|---|---|---|
| PB-HCR-01 | Human mode keeps collaboration tools, not control tools | pass | `eval` → `E_TIER`; `chat send` → `ok`, id `m3` | |
| PB-HCR-20 | Steering a running walkthrough | blocked | | gap: no op to move a walkthrough |

- **Result** is `pass`, `fail`, or `blocked` (could not run: a gap, a missing tool, or the environment). Write the reason for `blocked` in Notes, starting with `gap:` or `env:`.
- **Evidence** names what was observed: the op and its key reply fields, event types and ids from `events wait`, and screenshot file names. A pass needs evidence; "looked fine" is not evidence.
- Keep the person's notes and the agent's notes apart in the Notes column (prefix `P:` and `A:`).

## 2. Setup

### Roles

| Role | Who | Tools |
|---|---|---|
| **A** (agent) | The agent working in human mode | Every op with `--surface agent-human` (or `PLAYBLOCKS_SURFACE=agent-human` in A's shell, or the MCP server `playblocks mcp --human`). That surface offers only ops tagged `human`, which include all collaboration ops (`chat.*`, `ask`, `events.wait`, `guide.*`, `point`, `demo`, `record.*`, `control.*`) and the human-tier page ops (`snap`, `find`, `act`, `reveal`, `wait`, `screenshot`, `step`). Some tests also use a full-access agent (**A-full**, the default `agent` surface) for setup or for a control-tier check; the test says so. |
| **P** (person) | The same agent (or a second agent) playing Dan | Only what a person has: what is on screen and the mouse and keyboard. See "Playing the person" below. |

When one agent plays both, it keeps two notes and never lets P use what A learned: a P assertion uses only P's own observations.

A wait is never answered by the side that started it. A starts `ask` or `guide.walkthrough`; P answers or follows. P never calls `events wait`, and A never clicks the person's controls.

### Playing the person

PlayBlocks has no person-side driver yet (see gap G1 at the end). Until it has one, P uses these, through the same session:

- **P's eyes.** `npx playblocks screenshot <file>` (what is on screen), and `snap`/`find` with `--surface agent-human` for the page itself. The overlay (panel, cards, placements) is left out of snapshots by design, so P reads the panel from screenshots. When a test needs the exact panel text, start the Workbench with `PLAYBLOCKS_OVERLAY=open` and let P read the open shadow root with `eval` (read only, for aiming and reading, never to change anything). Record in Notes whenever P used `eval`.
- **P's hands.** Real input that PlayBlocks does not mark as the agent's: the `cdp` op with `Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`, and `Input.insertText` at viewport coordinates. This input goes through the page exactly like a person's mouse and keyboard: shared control holds it back while the agent drives, recording and walkthroughs see it, and it is never refused because the person has control.
- **Aiming.** P gets an element's center with `eval`, for example `(() => { const r = document.querySelector('#go').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`. Panel controls are inside `document.querySelector('[data-pb-overlay]').shadowRoot` (only with `PLAYBLOCKS_OVERLAY=open`). Their ids: `#pb-bar` (opens and closes the panel), `#pb-badge` (unread count), `#pb-log` (messages), `#pb-text` and `#pb-send` (the composer), `[data-answer="<choice>"]` (choice buttons on a card), `[data-submit]` (a text or file card's submit), `#pb-live` and `#pb-run` (a live step), `#pb-point`, `#pb-rec`, `#pb-take` (take control), and checklist checkboxes `[data-pid]`.

P's actions, as commands (`X`, `Y` from aiming):

```sh
# click
npx playblocks cdp Input.dispatchMouseEvent --params '{"type":"mousePressed","x":X,"y":Y,"button":"left","clickCount":1}'
npx playblocks cdp Input.dispatchMouseEvent --params '{"type":"mouseReleased","x":X,"y":Y,"button":"left","clickCount":1}'
# type into the focused field
npx playblocks cdp Input.insertText --params '{"text":"Ava"}'
# press Enter
npx playblocks cdp Input.dispatchKeyEvent --params '{"type":"keyDown","key":"Enter","code":"Enter","windowsVirtualKeyCode":13,"text":"\r"}'
npx playblocks cdp Input.dispatchKeyEvent --params '{"type":"keyUp","key":"Enter","code":"Enter","windowsVirtualKeyCode":13}'
# scroll the page
npx playblocks cdp Input.dispatchMouseEvent --params '{"type":"mouseWheel","x":10,"y":10,"deltaX":0,"deltaY":600}'
```

`act` (human tier) also works on page elements, but PlayBlocks marks it as the agent's input. P may use `act` only where a test says so; never in tests about shared control, demonstrations, or what gets recorded.

On Windows (section W), Dan plays P by hand unless the test says otherwise.

### Fixture site

Write these files into a scratch folder outside the repository (for example `C:\pb-hcr\site` or `/tmp/pb-hcr/site`) and run the server from there. The run folder is also the PlayBlocks project folder for the run (any folder works; PlayBlocks needs no config).

`server.mjs` (serves the folder on 127.0.0.1:8765; `strict.html` gets a strict CSP with Trusted Types):

```js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
createServer(async (q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1) || 'hcr.html';
  try {
    const body = await readFile(join(import.meta.dirname, name));
    const h = { 'content-type': types[extname(name)] ?? 'application/octet-stream' };
    if (name === 'strict.html')
      h['content-security-policy'] = "default-src 'self'; script-src 'self'; require-trusted-types-for 'script'";
    r.writeHead(200, h).end(body);
  } catch {
    r.writeHead(404).end();
  }
}).listen(8765, '127.0.0.1');
```

`hcr.html`:

```html
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>HCR</title><script src="hcr.js" defer></script></head>
<body>
<h1>HCR test page</h1>
<label>Email <input id="email" name="email"></label>
<label>Password <input id="pw" type="password"></label>
<label>One-time code <input id="otp" autocomplete="one-time-code"></label>
<label><input id="agree" type="checkbox"> Agree</label>
<label>Size <select id="size"><option>Small</option><option>Large</option></select></label>
<label>Attachments <input id="files" type="file" multiple></label>
<button id="go">Go</button> <p id="went">Went: none</p>
<button id="send">Send</button> <p id="sent">Sent: no</p>
<button id="add">Add row</button> <div id="rows"></div>
<button id="load">Load data</button> <p id="data">Data: none</p>
<button id="boom">Throw</button> <button id="log">Log</button> <button id="alert">Alert</button>
<button id="modal">Open dialog</button>
<dialog id="dlg"><p>Modal dialog</p><button id="close">Close</button></dialog>
<label>Search <input id="search"></label> <p id="shortcut">Shortcut: no</p>
<div style="position:relative"><button id="covered">Covered</button>
  <div id="cover" style="position:absolute;inset:0;background:#fff"></div></div>
<button style="display:none">Hidden</button>
<details><summary>More</summary><button id="inside">Inside</button></details>
<div id="card"><button id="rerender">Rerender</button> <span id="target">Target</span></div>
<iframe id="frame" title="Inner" srcdoc="<button onclick=&quot;this.textContent='Inner clicked'&quot;>Inner</button>"></iframe>
<div id="shadow-host"></div>
<div style="height:1600px"></div>
<button id="deep">Deep</button>
</body></html>
```

`hcr.js`:

```js
document.addEventListener('DOMContentLoaded', () => {
  const $ = (id) => document.getElementById(id);
  $('go').onclick = () => { $('went').textContent = 'Went: ' + $('email').value; };
  $('send').onclick = () => { $('sent').textContent = 'Sent: yes'; };
  $('add').onclick = () => setTimeout(() => {
    const b = document.createElement('button'); b.textContent = 'New row'; $('rows').append(b);
  }, 500);
  $('load').onclick = () => fetch('data.json').then((r) => r.text())
    .then((t) => { $('data').textContent = 'Data: ' + t; }, () => { $('data').textContent = 'Data: failed'; });
  $('boom').onclick = () => { throw new Error('hcr-boom'); };
  $('log').onclick = () => console.log('hcr-log');
  $('alert').onclick = () => alert('hcr-alert');
  $('modal').onclick = () => $('dlg').showModal();
  $('close').onclick = () => $('dlg').close();
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== $('search')) { $('shortcut').textContent = 'Shortcut: yes'; }
  });
  $('rerender').onclick = () => {
    const old = $('target'); const n = document.createElement('span');
    n.id = 'target'; n.textContent = 'Target'; old.replaceWith(n);
  };
  $('shadow-host').attachShadow({ mode: 'open' }).innerHTML = '<button>Shadow</button>';
});
```

`next.html` (same origin, has a Go button but no Email field):

```html
<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HCR next</title></head>
<body><h1>Next page</h1><button>Go</button><a href="hcr.html">Back</a></body></html>
```

`strict.html`: a copy of `hcr.html` with the title `HCR strict` (the server adds the CSP). `data.json`: `{"v":"real"}`. `hand-off.txt` (one line of text, for file hand-off).

### Start

Run each line in the run folder. A's lines carry `--surface agent-human`; it is left out below. Lines marked A-full use the default surface.

1. Start the fixture server in its own shell: `node server.mjs`.
2. Start the Workbench, which is the hub for every CLI call in this folder: `PLAYBLOCKS_OVERLAY=open npx playblocks workbench --open=false` (PowerShell: `$env:PLAYBLOCKS_OVERLAY='open'; npx playblocks workbench --open=false`). It prints its URL on stderr. Collaboration ops fail with `E_STATE` "collaboration tools need the Workbench" when it is not running.
3. A: `npx playblocks session start http://127.0.0.1:8765/hcr.html --headed --width 1280 --height 800`. Pass: `ok`, a session id (`s1`). Use `npx playblocks session list` to check.
4. A-full: `npx playblocks overlay inject --open`. The panel shows in the bottom right corner (P screenshot).
5. A: `npx playblocks snap`. Pass: the header item has title `HCR`.

Teardown: `npx playblocks host stop` (pass: `graceful: true`; the browser window closes; `.playblocks/host.json` is gone), then stop the fixture server. Between tests that leave state behind, reload the page with A's `open http://127.0.0.1:8765/hcr.html` and clear placements with `guide clear`.

Event cursor: A keeps the `cursor` from each `events wait` reply and passes it as `--after` next time. Every person event has an increasing `seq`; nothing older than the hub's start is ever returned.

## 3. Catalog: Chrome

Each test lists its pickleball source (`from HCR-nn`) for the mapping table. "A→P" means A acts and P checks with P's own eyes; "P→A" means P acts and A checks.

### Modes and views

**PB-HCR-01 Human mode keeps collaboration tools, not control tools (A)** — from HCR-01, 02, 04, 74
- Proves: the human surface is a filter that cannot be widened, and collaboration still works inside it.
- Steps (A): `eval "1"`, `cdp Browser.getVersion`, `overlay inject`, `spec save x.spec.ts --model '{}'`, `act fill 'the "Email" Textbox' --text x`, `snap --mode full`. Then `chat send "Mode check"`, `ask "Ready?" --choices Yes,No`, `guide place --items '[{"kind":"highlight","target":"the \"Go\" Button"}]'`, `control status`. Then the same `eval "1"` with `PLAYBLOCKS_SURFACE=agent-human` set and no flag.
- Pass: each of the first six fails with `E_TIER` (the last with "a human-mode surface cannot widen to full mode"); `act fill` names "use type" as the fix; the four collaboration ops succeed; the environment variable locks the same way as the flag. `npx playblocks ops --for agent-human` lists no op whose input tag is `in:c` only.

**PB-HCR-02 Human input forms (A→P)** — from HCR-03, 41
- Proves: every human action works through the human surface and lands on the page.
- Steps (A): `act type 'the "Email" Textbox' --text ava@example.com`, `act select 'the "Size" Dropdown' --values Large`, `act check 'the "Agree" Checkbox'`, `act hover 'the "Go" Button'`, `act press page --key Tab`, `act scroll page --dy 400` (`page` is the page itself: press, type and scroll), `act upload 'the "Attachments" Textbox' --files hand-off.txt` (use the target `find` shows for the file input), `act click 'the "Go" Button'`, `act dblclick`, `act rightclick`, `act focus`, `act clear` on the Email field. Then `act click 'the "Deep" Button'` (far below the fold).
- Pass (P): screenshots show the typed email, Large, the ticked box, `Went: ava@example.com`, and the page scrolled. P's `snap` shows the Agree checkbox checked. The Deep click succeeds without a manual scroll (A's reply). A records any action whose reply is `ok` but whose effect P cannot see.

**PB-HCR-03 Hidden, covered, and reachable elements (A, P check)** — from HCR-05
- Proves: the human view reports what a person can see, what they can bring into view, and leaves out the rest.
- Steps (A): `snap`, `find 'the "Covered" Button'`, `find 'the "Hidden" Button'`, `find 'the "Deep" Button'`, `find 'the "Inside" Button'`, `act click 'the "Covered" Button'`. A-full: `find 'the "Hidden" Button' --mode full`.
- Pass: Covered is not reported as visible (it is hidden, or reachable with a `dismiss` step only when the capture names the cover); Hidden is absent in human mode and present in full mode; Deep is reachable with a scroll step; Inside is reachable with an expand step; the Covered click fails or reports the cover, and `Went:` is unchanged (P screenshot).

**PB-HCR-04 PlayBlocks' own UI is invisible to snapshots, steps, and text waits (A, P check)** — from HCR-06, 09, 35; pickleball's wait-matches-own-panel bug
- Proves: the overlay never leaks into what the agent reads or acts on, while the person sees it.
- Steps: A runs `chat send "Press Send when the Go label shows"` and `guide place --items '[{"kind":"label","target":"the \"Go\" Button","text":"Ready to load"}]'`. A runs `snap`, `find text="Ready to load"`, `wait "Ready to load" --timeout 2000`, then `npx playblocks step 'click the "Send" Button'`.
- Pass: no snap line or find result contains the chat text or the label; the `wait` times out; the step clicks the page's Send (`Sent: yes` in P's screenshot) and not the panel's. P's screenshot shows the chat message and the label.

**PB-HCR-05 The person's view: screenshot (P)** — from HCR-08
- Steps (P): `screenshot p-view.png`, then `screenshot p-full.png --full`.
- Pass: both files open; the first shows the viewport with the panel, the second the whole page. Note: screenshots go to the path given, relative to the run folder.

**PB-HCR-06 The human MCP server (A)** — from HCR-75
- Steps: start `npx playblocks mcp --human` in the run folder (it joins the Workbench hub) and send `tools/list`, then call `snap`, `chat_send`, and `eval`.
- Pass: the list has `chat_send`, `ask`, `events_wait`, `guide_place`, `point`, `snap`, `act`, and not `eval`, `cdp`, `overlay_inject`, `spec_save` (the human list is the human-tier ops among `CORE_TOOLS` in `src/mcp/server.ts`, plus `op`); `snap` and `chat_send` work on the same session as the CLI; `eval` is refused with `E_TIER` (not `E_UNKNOWN_OP`).

### Chat

**PB-HCR-07 Agent writes, person reads and replies (A→P→A)** — from HCR-11, 47
- Steps: A: `chat send "Type your email, then tell me done"`. P: screenshot (unread badge on the panel bar), click `#pb-bar` to open the log. A: `chat read`. P: click the Email field, type `ch@example.com`, click `#pb-text`, type `done`, press Enter. A: `events wait --after <cursor> --types chat --timeout 30000`.
- Pass: P sees the badge before opening and the message after; `chat read` shows the agent message with `read: true` only after P opened the panel; the wait returns one `chat` event with `{ text: "done" }` without A polling; P's screenshot shows the reply in the log.

**PB-HCR-08 Person writes first; each message arrives once (P→A)** — from HCR-12
- Steps: A starts `events wait --after <cursor> --timeout 60000`. P types "hello from the person" in the composer and clicks `#pb-send`. A then runs `events wait --after <new cursor> --timeout 2000`, `chat wait --timeout 2000`, and `chat read --since <id of the agent's last message>`.
- Pass: the first wait returns one `chat` event; the second returns no events and `timedOut: true`; `chat read` lists the message once.

**PB-HCR-09 The chat window shows the same conversation (A, P)** — from HCR-13, 70
- Steps: A: `chat open` (default `--window app`). P: in the chat window, read the earlier messages and send "from the window". A: `events wait --after <cursor>`, `chat read`. P: check the in-page panel log.
- Pass: the window opens as a Chrome or Edge app window (reply `opened`), shows the same history, and P's message arrives as one `chat` event; the panel shows it too; read marks agree in both places. If the window opened as a tab, note it.

**PB-HCR-10 File hand-off both ways (A↔P)** — from HCR-40
- Steps: A: `chat send "Here is the file" --file hand-off.txt`. P: screenshot of the message; open the file from the panel. A: `ask "Please send me a file" --input file`. P: pick `hand-off.txt` on the card and submit. Picking a file goes through the operating system's file chooser, which P cannot drive with `cdp` Input; Dan picks it by hand, or P sets it with `cdp DOM.setFileInputFiles` on the card's input and records that in Notes.
- Pass: P can open the file A sent; A's `events wait --until answer --id <qid>` returns `value.file` under `.playblocks/uploads/`, and that file has the same text.

### Questions

**PB-HCR-11 Choice card (A→P→A)** — from HCR-14, 47
- Steps: A: `ask "Which size?" --choices Small,Large` (returns an id at once). P: screenshot of the card, click `[data-answer="Large"]`. A: `events wait --after <cursor> --until answer --id <qid> --timeout 30000`.
- Pass: `ask` returns `{ id }` without waiting; the event is `answer` with `{ value: "Large" }` (no extra quotes); the card closes (P screenshot). With `--wait`, the same flow returns `{ answer: "Large" }`.

**PB-HCR-12 Text card, submitted by button and by Enter (A→P)** — from HCR-16
- Steps: A: `ask "Your order number?"` (a text card is the default without choices). P: click the card's field, type `A-1001`, click its submit. Repeat with a second card and submit with Enter. Then a third card: P clicks submit with the field empty.
- Pass: two `answer` events with `{ value: "A-1001" }`; Enter submits like the button; record what the empty submit does (an answer with an empty value, or nothing), since no rule is written down for it.

**PB-HCR-13 A question times out (A, P check)** — from HCR-15
- Steps: A: `ask "Still there?" --choices Yes,No --timeout 3000`, then waits 4 s and runs `events wait --after <cursor>`. Then `ask "Still there?" --choices Yes,No --timeout 3000 --wait`. Then a new `ask` that P answers.
- Pass: a `timeout` event with the question id; the `--wait` form fails with `E_TIMEOUT` and a fix; P sees the timed-out card leave (screenshot); the new question (new id) is answered normally. There is no way to re-ask under the same id; that is by design.

**PB-HCR-14 Several open questions (A→P)** — from HCR-14; pickleball's two-cards-at-once ambiguity
- Steps: A asks two choice questions in a row without waiting. P answers the second first, then the first.
- Pass: two `answer` events in P's order, each with its own id and value; neither card's buttons answer the other.

### Placements and walkthroughs

**PB-HCR-15 Every placement kind in one batch (A→P)** — from HCR-24, 25, 28
- Steps: A: `guide catalog`, then one `guide place` with highlight, border, label, arrow, spotlight, magnifier, badge (`n: 1`), comment, and checklist items on the Email field and the Go button, plus one item whose target is `the "Nope" Button`. Then `guide list`. P: screenshot, then click Go through the spotlight. A: `guide clear`.
- Pass: the catalog lists every kind with its options; the reply has one `placed` row per real target with visibility (`offscreen`, `covered` with `by`, `hidden`, or visible) and `overlaps`, and one `miss` row for Nope (the batch does not fail); P sees each placement and P's click reaches Go (`Went:` changes); after `guide clear`, P's screenshot shows none.

**PB-HCR-16 The person ticks a checklist (A→P→A)** — from HCR-27
- Steps: A places a checklist `Todo` with items `Fill email`, `Press Go`. P ticks the second item, then unticks it.
- Pass: two `check` events with the placement id, `i: 1`, and `done: true` then `false`.

**PB-HCR-17 Placements follow the page; lost and found (A, P)** — from HCR-29
- Steps: A places a label on `the "Target" Text` and a highlight on Go. P scrolls the page (wheel), resizes the browser window by hand (Dan) or skips that part, then clicks Rerender. A: `guide list`. A-full: `eval "document.getElementById('card').remove()"`. A: `events wait --after <cursor>`, `guide list`.
- Pass: P's screenshots show both placements staying on their elements after the scroll, the resize, and the re-render (a `found` event may appear for the label); after the removal, a `lost` event names the label, and `guide list` shows it with `lost: true`.

**PB-HCR-18 The person follows a walkthrough with every action kind (A→P→A)** — from HCR-20
- Steps: A: `guide walkthrough --steps '[{"target":"the \"Email\" Textbox","text":"Type your email","action":"type"},{"target":"the \"Size\" Dropdown","text":"Pick Large","action":"select"},{"target":"the \"Agree\" Checkbox","text":"Agree","action":"check"},{"target":"the \"Go\" Button","text":"Press Go"}]'`. P: on each step, first do something else (click the Send button), then do the asked action; for the typing step, type then press Tab.
- Pass: the call returns `{ id }` at once; A's single `events wait --until guide.done --id <id>` returns four `guide.step` events and one `guide.done` with `steps: 4`; a wrong action never advances a step; P's screenshots show the spotlight, badge, and comment move from step to step and leave at the end.

**PB-HCR-19 A walkthrough with a missing target ends clearly (A)** — from HCR-23
- Steps: A starts a walkthrough whose second step targets `the "Nope" Button`; P does the first step.
- Pass: `guide.step` for step 1, then `guide.done` with `steps: 1` and a `failed` code; P's screenshot shows the placements gone.

**PB-HCR-20 The agent steers a running walkthrough** — from HCR-21. **Gap:** there is no op to move a walkthrough forward or back or to end it early; it ends only when the person finishes or a step times out.

**PB-HCR-21 The panel and placements after reload and navigation (A, P check)** — from HCR-22, 33, 43
- Steps: A sends a chat message and places a label on Go and a comment on Email. A: `open http://127.0.0.1:8765/hcr.html` (reload), then `open http://127.0.0.1:8765/next.html`, then `open http://127.0.0.1:8765/hcr.html`. After each, A runs `guide list` and P takes a screenshot.
- Pass: after each load the panel is back and the chat history is kept (P). The rule (round 8, R8-9; round 9, R9-4): a placement stays while the page keeps its document, also when script changes the address (`history.pushState`, a new query); a page is its origin and path (round 10, R10-2: the query and hash are left out), so after a reload, also right after pushState, or coming back with another query, it is found again by its identity (`lost: true` when it is not there); on a new document with another path it is kept but not drawn, and `guide list` marks it `away: true`. Check once with A-full: `eval "history.pushState({}, '', '?tab=2')"`, then `eval "location.reload()"`: the label is drawn (P).

### Pointing, demonstration, live steps, recording

**PB-HCR-22 The person points at an element (A→P→A)** — from HCR-17
- Steps: A: `npx playblocks point "Click the button you mean"`. P: screenshot (crosshair cursor, the prompt in chat), click Go.
- Pass: A's reply has `role: "button"`, `name: "Go"`, a ref, and a non-empty `identity`; a `point` event matches; the click did not reach the page (`Went: none` stays).

**PB-HCR-23 A demonstration the person watches (A, P)** — new (PlayBlocks `demo`)
- Steps: A: `demo --steps '[{"action":"type","target":"the \"Email\" Textbox","text":"demo@example.com"},{"action":"click","target":"the \"Go\" Button"}]' --pause 1500`. While it runs, P clicks Send.
- Pass: P's screenshots show a highlight and a label naming each action before it happens; `Went: demo@example.com`; P's click during the demo is held back (`Sent: no`); `control status` afterwards is what it was before.

**PB-HCR-24 A live step typed in the panel (P)** — from HCR-37
- Steps: P types `click the "Go" Button` into `#pb-live` and clicks `#pb-run`; then types a sentence that matches nothing, `click the "Nope" Button`, and runs it.
- Pass: the first runs at once (`Went:` changes); the second shows an error in the panel and changes nothing.

**PB-HCR-25 Recording the person (A→P→A)** — from HCR-36, 39
- Steps: A: `record start`. P: click Go, type `rec@example.com` into Email and press Tab, select Large, tick Agree, click Inner inside the iframe, then type `noise` in the chat composer and send it. A: `record list`, then `record stop`. A then reloads the page and replays each returned sentence with `npx playblocks step '<sentence>'`.
- Pass: the steps are sentences such as `click the "Go" Button` and `enter "rec@example.com" into the "Email" Textbox` (Playwright code only where no sentence fits); nothing from the panel is recorded; the iframe click is recorded as `click the "Inner" Button` (round 8, R8-12); the replay reproduces the page state (P screenshot). P can also start and stop recording with `#pb-rec`; check once that it does.

**PB-HCR-26 Secret fields are never recorded or shown (A, P)** — from pickleball's masking checks
- Steps: A: `record start`. P types `hunter2` into Password and `123456` into One-time code, then `94107` into a numeric Zip code field if the page has one. A: `record stop`, `snap`, `find 'the "Password" Textbox'`.
- Pass: the recorded steps use `{{secret:...}}` instead of the password and the code; snapshots show `******`; neither value appears in any reply or in `.playblocks/`. A field is secret by whole words in everything that names it: its name, id, `aria-label`, placeholder and `title`, its `<label>` text and what `aria-labelledby` points at (`otp_code`, `pinCode`, `api_key`, `<label>Verification code</label>`; round 9, R9-1, round 10, R10-1): the zip code keeps its value, and so do `secretary`, `tokens`, `boarding_pass`, `pass`, `secret_santa`, `password_hint` and a card's type or holder name. An Indian postal "PIN code" field is masked (it reads like a PIN). Masking covers text (recordings, snapshots, records, logs, the dashboard's index); a screenshot or trace of the page still shows what was on screen.

**PB-HCR-27 The agent's own input is not taken for the person's (A)** — from HCR-40's agent-acting rule
- Steps: A: `record start`, then `act click 'the "Go" Button'`; `record stop`. Then a one-step walkthrough on Go, and A clicks Go itself with `act`.
- Pass: the recording is empty and the walkthrough does not advance (fixed 2026-12-02, G2). Also (round 9, R9-3, R9-8): A types into Search with `act`, P then clicks elsewhere on the page, and the recording still has no step for A's text; P then adds to that text and presses Tab, and that is recorded with the whole value, the agent's part included (by design: the step must give the field the value the person left). A's clicks inside the iframe are not recorded either, also in a frame from another origin.

### Shared control

**PB-HCR-28 The person takes control (P→A)** — from HCR-73, 74
- Steps: A: `control take`. P: screenshot (banner with Take control), click `#pb-take`. A: `events wait --after <cursor>`, `control status`, `act click 'the "Go" Button'`. P clicks Go. A: `control take` (should fail), then P's turn ends with A asking in chat; A: `control release`, `act click 'the "Go" Button'`.
- Pass: a `control` event with `who: "person"`; status `person`; A's act fails with `E_STATE` and the fix "ask them to hand it back…"; A's `control take` fails the same way; P's click works; after release, A's act works.

**PB-HCR-29 The agent drives; the person is held back (A, P)** — new (PlayBlocks shared control)
- Steps: A: `control take`. P clicks Send and types in Search. A: `act click 'the "Go" Button'`. A: `control release`. P clicks Send again.
- Pass: while A drives, P's click and typing have no effect (`Sent: no`, Search empty) and the page shows the shield; A's act works; after release, P's click works. The same holds inside the iframe (round 9, R9-2: P clicks Inner and types there, nothing happens), and for text from an input method (a Japanese or Chinese IME, or dictation): it may show while composing, and is taken out when it ends.

**PB-HCR-30 Human mode and shared control are separate (A)** — from HCR-74
- Steps: with `--surface agent-human`, A runs `control take`, `control status`, `control release`; A-full runs the same.
- Pass: both surfaces can take and release control; taking control does not widen the human surface (an `eval` from A still fails with `E_TIER` while A holds control).

### Page conditions

**PB-HCR-31 The panel over a modal dialog (P)** — new (PlayBlocks overlay hardening)
- Steps: P clicks Open dialog, then opens the panel, types a message, and sends it; then closes the dialog.
- Pass: the panel stays on top and usable while the dialog is open (P screenshot); the message arrives (A `events wait`); the panel is still there after the dialog closes.

**PB-HCR-32 The overlay on a strict page (A, P)** — new
- Steps: A: `open http://127.0.0.1:8765/strict.html`, `chat send "strict"`, place a label on Go. P: screenshot, reply in chat. A-full: `logs`.
- Pass: the panel, the message, and the label show; P's reply arrives; `logs` has no CSP or Trusted Types violation from PlayBlocks.

**PB-HCR-33 Frames and shadow roots in the human view (A→P)** — from HCR-69
- Steps: A: `snap`, `act click 'the "Inner" Button'`, `act click 'the "Shadow" Button'`, and a placement on each. P: screenshot.
- Pass: both buttons appear in `snap` (frame refs are prefixed, such as `f1n3`); both clicks land (`Inner clicked` in P's screenshot); record whether placements show on an element inside the iframe.

**PB-HCR-34 Typing in the panel does not trigger page shortcuts (P)** — new
- Steps: P types `a/b` in the chat composer and sends it.
- Pass: `Shortcut: no` stays (P screenshot); the message text is `a/b`.

**PB-HCR-35 A page alert during a session (A, P)** — from HCR-62
- Steps: P clicks Alert. A: `snap`, `chat send "after alert"`. A: `npx playblocks step 'accept the next Dialog'`.
- Pass: record what P sees. Playwright dismisses dialogs that have no handler, so the alert most likely closes at once and the person never sees it; the session keeps working. `npx playblocks step 'accept the next Dialog'` on a session returned `E_UNSUPPORTED` in the agent e2e test. **Likely gap:** a person cannot see or answer a page's alert during a session.

**PB-HCR-36 What the person does on the page reaches the agent (P→A)** — from HCR-44, 48, 49, 53
- Steps: P clicks Load data, Throw, Log, and Add row. A-full: `logs`, `network`. A: `npx playblocks wait "New row"`.
- Pass: `network` lists `data.json` with status 200; `logs` has `hcr-log` and a `pageerror` with `hcr-boom`; the `wait` returns when the row appears.

### The hub and the person's pages

**PB-HCR-37 One hub for CLI, MCP, Workbench, and dashboard (A)** — from HCR-73 (sessions), and pickleball's shared-session checks
- Steps: A: `session list` from the CLI and `session_list` from `mcp --human`; `dashboard --surface agent` (returns the link; `dashboard` is a control-tier op, so A uses the agent surface for it); A sends a chat message from MCP and reads it from the CLI.
- Pass: one session, seen by both; the dashboard link uses the Workbench's port; the message is in both histories.

**PB-HCR-38 A page made for the person (A→P→A)** — new (PlayBlocks `page.publish`)
- Steps: A-full writes `form.html` with a field and a button that calls `pb.call('chat.person', { text: value })`, then `page publish form --file form.html` (A may use `--surface agent-human` for this op; it is tagged human). P opens the link, types "from the form", and submits. A: `events wait --after <cursor>`. A: `page.remove form`, and P reloads the link.
- Pass: the link is `/pages/form?pt=…`; the message arrives as a `chat` event; after removal the page returns 403.
- Page token allow-list (code review C4, locked by Grok Bot): A publishes a second page without `--ops` whose buttons call `pb.call('act', ...)`, `pb.call('eval', ...)` and `pb.call('chat.send', ...)`, and open `events` with `topics=gui`. Pass: each call replies `E_TIER` naming the op ("this page may not call ..."); the event stream for `gui` delivers nothing; `chat.person` from the same page still works. Then `page publish ... --ops act`: `act` works in human mode, `eval` is still refused at publish (control tier) with `E_TIER`, and `--topics gui` is refused at publish.

**PB-HCR-39 The dashboard while a session is up (P)** — from pickleball's "dashboard while the page is up"
- Steps: P opens the link from `dashboard`. A-full writes a one-line spec in the run folder and runs `npx playblocks test`.
- Pass: the new run appears in P's open dashboard without a reload.

**PB-HCR-40 Unclear: the person closes the browser window (P→A)** — from pickleball's browser-lost checks
- Steps: P closes the session's browser window by hand. A: `snap`, `chat send "still there?"`, `session list`.
- Pass: record the replies. Expected at least: a clear error on `snap` (not a hang), and `session list` tells the closed session apart. No written rule covers this yet.

### The chat panel, pointing tools, and the agent driving the Workbench (Phases 36 to 38)

Setup for 41 to 52: the HCR page (or `examples/consumer/site/kitchen.html`, served by the consumer project's `serve.mjs`) open in a session with the overlay, and the Workbench open in a second Chrome window for 49 to 52. P works only with the mouse and keyboard; A uses the human surface.

**PB-HCR-41 Moving and sizing the panel (P)** — new (Phase 36)
- Steps: P opens the panel, drags it by its title bar to the top left, then past the screen's edge; resizes it from its bottom-right corner to about twice its size; types a message; reloads the page and opens the panel again.
- Pass: the panel follows the drag and stays on screen at the edge; a press that does not move opens or closes it, a drag never does; the size holds and the chat log grows with it; after the reload it is in the same place at the same size (P screenshots before and after). Typing still works after the resize.

**PB-HCR-42 Popping the panel out and back (P, A)** — new (Phase 36)
- Steps: P types a half-written message, then clicks ⧉. A: `chat send "while popped out"`. P reads it in the pop-out window and replies from there. P clicks ⤓ (or closes the window). Then P pops it out again and A runs `chat dock`.
- Pass: the panel leaves the page and appears in an always-on-top window with the half-written message kept; the page shows no panel (or, without Picture-in-Picture, a chip saying the chat is in its own window and the Workbench's chat window opens); A's message arrives there and P's reply reaches A (`events wait`); ⤓, closing the window, or `chat dock` brings the same panel back into the page. Record which way the browser popped it out.

**PB-HCR-43 PlayBlocks' UI never reaches the page (P)** — new (Phase 36); Dan's report of clicks on the panel and overlays breaking the page in older builds
- Steps: on a page with a menu that closes on any outside click, a drag library, and a focus trap (the kitchen sink's modal works for the trap): P opens the menu, then clicks the panel, types in it, scrolls its log with the wheel, right-clicks it, drags it, uses the magnifier, and clicks a comment card's button. A-full: `logs`.
- Pass: the menu stays open, nothing on the page moves or reacts, the modal keeps focus only when P clicks the page; `logs` shows no page errors. Then P clicks the page itself: the page reacts as usual.

**PB-HCR-44 The panel keeps up (P, A)** — new (Phase 36)
- Steps: A sends 20 messages in a row (`chat send` in a loop). P scrolls the page fast with a highlight and a label placed, then types and sends five messages quickly.
- Pass: every message shows, in order, without the page stuttering; the highlight stays on its element while scrolling (P screenshots mid-scroll); A receives P's five messages in order within a second or two each (`events wait` timestamps). Note any lag P can see.

**PB-HCR-45 The magnifier (P)** — new (Phase 37)
- Steps: P turns on Magnifier, drags its red square over small text, a coloured box and an image, then near each edge of the window.
- Pass: the lens beside the square shows the spot under it, enlarged and readable, updating while P drags (P screenshot); the lens never covers the square and flips to the other side near an edge; turning it off removes both.

**PB-HCR-46 Picking elements into the palette (P→A)** — new (Phase 37)
- Steps: P turns on Pick elements and clicks a button, a text box with text in it, a password field, and a table cell; then turns it off. P hovers a palette entry, clicks Copy, and pastes into the chat composer; removes one entry with ×. A: `palette list`, then `palette add 'the "Submit" Button'`.
- Pass: each pick adds an entry and does not press the button or change the page; entries read as steps say them (`the "Buy" Button`); hovering shows the attributes (text, value, id, class…), and the password's value shows as `(hidden)`; Copy puts the phrase on the clipboard; `palette list` matches what P sees; A's added entry appears in P's palette. In the Workbench, P selects a step and clicks a palette entry: the step's first row now uses that element.

**PB-HCR-47 The pretend cursor (A→P)** — new (Phase 37)
- Steps: A: `guide place --items '[{"kind":"cursor","target":"the \"Buy\" Button","text":"Click Buy to finish"}]'`. P watches for ten seconds, then scrolls. A: `guide clear`.
- Pass: a cursor glides to the button's middle, a ripple shows the click, and it repeats, with the caption next to the button (above it when there is room, below when not); it follows the button when P scrolls; it never clicks anything (the page does not react); `guide clear` removes it.

**PB-HCR-48 "Do it for me" (A→P→A)** — new (Phase 37)
- Steps: A starts a walkthrough of three steps: type an email (with a `value`), pick a size (`select`, with a `value`), press Submit. P does the first step by hand, clicks "Do it for me" on the second and third.
- Pass: the first step advances when P types; on the others the Workbench does the step (the field and the page change as if a person did it) and the walkthrough moves on; `events wait` shows `guide.do` for steps 2 and 3 and `guide.done` with 3 steps. A step whose element is gone answers in the chat instead of hanging.

**PB-HCR-49 The agent shows the person a spec (A→P)** — new (Phase 38)
- Steps: A (human surface): `wb open <spec>`, `wb select '#3'`, `chat send "this is the step I mean"`; then `wb view code`, `wb view blocks`.
- Pass: P sees the spec open, the third step selected and flashing, and the message; then the code, then the blocks again. `wb state` says what P sees at each point.

**PB-HCR-50 The agent shows the person a run (A→P)** — new (Phase 38)
- Steps: A-full runs the spec (`test <spec>`). A: `wb view log`, then `wb dashboard --text "<test title>"`, then `wb dashboard --view timeline`, then `wb dashboard --close`.
- Pass: P sees the log view with resolved values on the steps; then the dashboard beside the blocks, filtered to that test; then the timeline; then it closes. P can open the dashboard in its own tab from the panel's ↗.

**PB-HCR-51 The agent shows the person a query (A→P)** — new (Phase 38)
- Steps: A: `wb query 'Button AND text~Save'`. P reads the counts on the query blocks, changes the query, and clicks OK.
- Pass: the query builder opens with the query as blocks and counts from the session; P's change is P's own (A's next `wb state` is unaffected by it).

**PB-HCR-52 The agent and the person talk while the agent drives the Workbench (A↔P)** — new (Phase 38); a full conversation
- Steps: P asks in the page's chat panel: "why did the last run fail?" A answers in the chat while it runs `wb view log`, `wb select` on the failing step, `wb dashboard --status failed`, and `guide place` a highlight on the element on the page; P asks a follow-up; A pops the answer's evidence into the chat (`chat send --file` a screenshot).
- Pass: every change shows in the Workbench and on the page as A says it; the chat stays responsive throughout; nothing A does in the Workbench changes the page under test. Record the time from each of P's questions to A's first visible change.

### The consumer project (Phase 39)

**PB-HCR-53 The regression through the consumer project (A)** — new (Phase 39)
- Steps: A-full runs `npm test` in `examples/consumer` twice in a row, then once with `--workers 8`.
- Pass: every test passes each time (the soft-failure test is expected to fail); one test server is started per run (one `serve.mjs` process while it runs); no run reads another's orders or saved values.

**PB-HCR-54 The settings panel (P)** — new (Phase 44)
- Steps: P opens a spec in the Workbench, clicks Settings (Settings menu, or the "▸ Master block" frame line above the canvas), sets "Pause between phrases" to 300 and OK; then right-clicks a step inside a container, Settings…, and sets Screenshots to never.
- Pass: `profiles/default/profile.ts` holds the pause; the step's dialog shows 300 faintly with "project"; the step's code gains `profile: { screenshots: 'never' }`; running the test is visibly slower between phrases.

**PB-HCR-55 The repeat and screen blocks (P)** — new (Phases 43 and 53)
- Steps: P opens the block menu (Blocks… beside the canvas, or a block group of the profile editor's blocks), drags in a repeat block, flips "checked at the bottom", sets "until" with a check; drags in a screen block named after a page and runs the test twice.
- Pass: the slot row moves below the steps; the saved code reads `await repeat({ until: ..., check: 'bottom' }, ...)`; after the first run the screen block shows the page's picture; changing the page so a step's description finds another element fails the second run naming both elements.

**PB-HCR-56 Categories and data as blocks (P)** — new (Phases 46 and 48)
- Steps: P clicks Loading under Categories (Tests mode of the Explorer), removes the `.loading` marker block, keeps "anywhere", OK; opens a data file under Data, unlocks it, edits one table cell, saves; then in the Explorer's Data mode opens the same file's tree and changes one value in place (Enter).
- Pass: `categories.selectors.yaml` holds the edited Loading with `{ where: anywhere }`, and Reset brings the defaults back; the data file changes only in that cell (comments and spacing unchanged), and the tree edit changes only that value the same way.

**PB-HCR-57 Watching what the person does (A + P)** — new (Phase 51)
- Steps: A starts a session on a page, runs `playblocks watch --lines` once and notes the last row's `seq`, then runs `playblocks watch --human --since <seq> --wait 60000 --lines` (without `--since` the wait returns the whole backlog at once); P clicks a button and types in a field on that page; A runs `playblocks diagnose --lines` after the page logs an error.
- Pass: A's wait returns within a second of P's click, as one line (`kind=input sub=click target=...`); typing shows as one `type` row with the character count, never the text; `diagnose` lists the page error with its first stack frame.

**PB-HCR-58 Sandboxes (A)** — new (Phase 51)
- Steps: A runs `sandbox.create try-fix`, `sandbox.write try-fix tests/x.spec.ts --from fixed.ts`, `sandbox.run try-fix tests/x.spec.ts`, `sandbox.diff try-fix`, then `sandbox.promote try-fix` and `sandbox.drop try-fix`.
- Pass: the project's file is unchanged until promote; the run's launch in the dashboard names the sandbox; promote refuses when the project's file changed meanwhile (until `--force`); `.playblocks/sandboxes/try-fix` is gone after drop.

**PB-HCR-59 The agent arranges the window (A + P)** — new (GUI plan W1)
- Steps: A runs `wb.layout --chat '{"collapsed":true}' --explorer '{"size":320}'`, then `wb.command view.picture`; P reloads the page.
- Pass: Chat collapses and the Explorer widens at once, with an outline cue and "Agent: layout" in the status line; after the reload the same layout is back; `wb.state` reports it; Settings ▸ Reset layout brings the defaults.

**PB-HCR-60 The control chip (A + P)** — new (W1)
- Steps: A runs `control.take`, then `control.release`, with the Inspector collapsed.
- Pass: the chip in the top bar says who drives within a second each time; P's Take works from the chip.

**PB-HCR-61 The agent opens a file over the person's unsaved edits (A + P)** — new (W2, W6)
- Steps: P edits a step in an open test and does not save; A runs `wb.open` on another test, then `wb.tab --close` on the first; then `profile.new Pega` and `wb.explorer --reveal defs:project/Pega/type` (a fresh project has no `profiles/default` folder).
- Pass: the first tab keeps a dirty dot and its edit comes back when P selects it; the close is refused ("the person decides"); P closing it asks Save, Discard or Cancel; the profile editor shows the kind.

**PB-HCR-62 A question while Chat is collapsed (A + P)** — new (W1, W9)
- Steps: P collapses Chat; A runs `ask "Which account?" --choices A,B`.
- Pass: the question chip shows in the top bar; clicking it opens Chat on the question; the answer reaches A (`events.wait`).

**PB-HCR-63 The agent's search, seen by the person (A + P)** — new (W3)
- Steps: A runs `wb.search checkout --scopes tests,data`, then `wb.search --open 1`.
- Pass: the search box shows the query and the hits P sees match the reply; the first hit opens; `project.search checkout` returns the same order.

**PB-HCR-64 First edit of an inherited definition (P, A)** — new (W6, Dan 2026-12-14 1:47 PM)
- Steps: in Definitions ▸ The project ▸ a profile ▸ type (Show inherited), P selects an inherited type, Copy to the profile and edit; A runs `defs.usage project/<above>/type/<type>`; on the profile's row P sets a meaning `mode:verify` to `{"ifItFails":"stop"}`, and under relation takes out `near`.
- Pass: the copy shows ✎ own in the profile and the original is unchanged; the usage lists the profiles reached; `profiles/<name>/grammar.json` holds the meaning and the removal; a step with `near` does not read under that profile and still reads elsewhere; a change that would clash is refused with nothing written.


**PB-HCR-65 Block selection persists (P, A)** — new (W10)
- Steps: P selects a block, clicks into the Explorer, then the chat, then outside the browser window, and returns; P switches to another tab and back.
- Pass: the block stays drawn as selected each time, labelled "selected by you"; `wb.state` still reports it under `selection.canvas`.

**PB-HCR-66 Multi-select, shared and set by the agent (P, A)** — new (W10; Dan t222u)
- Steps: P clicks one block, Shift+clicks another, Ctrl+clicks a third. A runs `wb.state`, then `wb.select "#4" --add` and `wb.highlight --blocks "#2"`. P clicks a block. A runs `events.wait --types selection`.
- Pass: Shift+click selects the range from the anchor in file order (nested blocks inside included) and Ctrl+click toggles; every selected block has the same strong outline and the anchor is labelled; A's read matches what P sees (`picked` lists the same blocks); P sees "selected by agent" on A's block and a dashed "highlighted by agent" outline that does not change the selection; the status line counts the selection; A gets P's change as a `selection` event.

**PB-HCR-68 The agent marks and guides inside the Workbench window (A, P)** — new (W12; Dan, 5:29 to 5:33 PM; A74 to A76)
- Steps: A reads `wb.state` (`markable`), then `wb.mark block:<id> --style warn --note "Check this step"`, `wb.mark palette:pb_if --style point --note "Drag this in"`, `wb.mark button:file.save --style done`, `wb.mark row:users/admin --reveal`; P scrolls and zooms the canvas and collapses the block. A collapses the Inspector and marks `itab:info` without and then with `--reveal`. A runs `guide.place` with `wb:block:#1` (highlight) and `wb:control:file.save` (arrow), `guide.list`, `guide.clear`, `ask "Save now?" --choices Yes,No --near wb:control:file.save`, and `point --in workbench`; P answers on the Save button and clicks a step. A runs `wb.snap` and `wb.unmark --all`.
- Pass: each mark is on the real element (the block's own outline, the row, the button) with its word and note inside it, never colour alone; the block's note moves, zooms and hides with it; the palette block is marked in the open toolbox category; `itab:info` without `--reveal` fails saying it is not showing and how to show it, with `--reveal` the Inspector opens; only the arrow is drawn over the window; `guide.list` marks the window's items `{ in: workbench }`; the card's Yes answers the question and the card goes; `point` returns `wb:block:#2`; `wb.snap` lists the marks (`mark`, `word`); after `wb.unmark --all` nothing of a mark is left; the test file is unchanged.

**PB-HCR-69 The Chat panel floats, anchors and docks (P, A)** — new (W13)
- Steps: P drags the Chat by its title bar onto the canvas, resizes it from an edge and a corner, types a message and sends it; A asks a question (the chip and unread count show). A runs `wb.layout --chat '{"anchor": "wb:block:#1"}'`; P scrolls and zooms the canvas. P reloads the Workbench. P unpins with 📌, drags it again, then runs View ▸ Dock the Chat (A: `wb.command view.chat-dock`).
- Pass: the Chat moves and resizes anywhere in the window and its title bar stays reachable; `#chat`, `#questions`, `#chat-text`, `#chat-send`, the unread count and the question chip work while it floats; anchored, it sits beside block 1 without covering it and follows it on scroll and zoom; `wb.layout` reports `floating`, `x`, `y`, `w`, `h` and `anchor`; after the reload it is where it was; dragging it by hand unpins it; one command docks it back at its docked size; nothing is written into the project.

**PB-HCR-71 The built-in tutorial without an agent (P)** — new (W14, Dan t220u)
- Steps: with no agent connected, P opens Help ▸ Tutorial: build your first test and follows it: the top bar, the Explorer modes, opening the scratch area, the canvas tabs and views, placing a typed step, writing `click the "Save" Button`, trying it on an open page, the Inspector tabs. P checks `git status` in the project.
- Pass: each step is a card beside its outlined target (no popup); a step that asks P to do something waits and goes on once P has done it; the cards name and explain Tests, Data, Files, Definitions, the canvas tabs, Steps and Picture, and the five Inspector tabs; the project's tests are unchanged and `git status` is clean.

**PB-HCR-72 An agent triggers a predefined tutorial (A, P)** — new (W14)
- Steps: A runs `tutorial.list`, then `tutorial.start workbench`; P follows two steps; A runs `tutorial.state`, `tutorial.next` on a step that waits for P, then `tutorial.start block:pb_loop` (a block's mini tutorial); P also opens one with right-click ▸ Show me how. A looks for an op to change a tutorial's content.
- Pass: the tutorials run as shipped; `tutorial.state` shows the step P is on and that it waits for P; `tutorial.next` is refused while the step waits; every block kind has a mini tutorial; no op writes a tutorial (`tutorial.*` are list, start, state, next, back, stop).

**PB-HCR-73 The scratch work area (P, A)** — new (W14; Q23 as A-call)
- Steps: P opens Help ▸ Scratch area, places a typed step, writes a click, presses Try on the page with a session open, then reloads the Workbench and opens the scratch area again; A runs `scratch.state`; P presses Clear.
- Pass: the area is marked "not saved", sits below the canvas tabs and is separate from the project's tests; the step runs on the page; after the reload the blocks are still there; A's read lists the same blocks and sentences P sees; after Clear it is empty; nothing was ever written under the project (`git status` clean).

### Direct control and the reviewed Workbench (2026-12-14; Phases 65 to 70 and the GUI plan's build)

Cases 74 to 76 run on their own with `node scripts/hcr-run.ts` (below, "Run by the agent alone"); 77 to 84 are covered by the e2e files named, and P's eyes on them are a headed check.

**PB-HCR-74 Direct control in human mode: batch and --diff on the form (A)** — new (Phases 65 to 70)
- Steps: A: `open <hcr.html>`, `batch '[["step","enter \"ada@x.io\" into the \"Email\" Textbox"],["step","click the \"Go\" Button","--diff"]]'`, `state.digest`. P reads `#went`.
- Pass: the batch is `ok` with both steps' receipts and the click's diff; P sees `Went: ada@x.io`; `state.digest` in human mode holds only `page` (url, title, text) and `fields` (the Email textbox), never the typed value, and no storage.

**PB-HCR-75 The panel is not recorded: typing in the chat during a recording (A, P)** — new (section 5's "own UI is not recorded")
- Steps: A: `record start`. P clicks Email, types `ada@x.io`, clicks the panel's composer, types a note, clicks `#pb-send`, clicks Go. A runs `record stop` at once, with no wait.
- Pass: the steps are `enter "ada@x.io" into the "Email" Textbox` and `click the "Go" Button`; nothing from the panel.

**PB-HCR-76 CLI replies while another client works (A)** — new (section 5's "CLI reply time while other clients run")
- Steps: A-full runs 10 `snap --max 5` while A sends 20 `chat send`.
- Pass: every `chat send` answers within 1.5 s.

**PB-HCR-77 One test per work area (P, A)** — new (Dan, 2026-12-14 8:18 PM) — `src/workbench/testbar.e2e.ts`
- Steps: open a file with a hook, a test and a group of two tests. P reads the test bar, switches to the group's second test and edits it; A: `wb.open <file> --test one`, then `--test setup`, `wb.state`; P saves.
- Pass: the canvas holds only the current test; the bar lists "one", "group › two", "group › three", "File setup"; the setup view shows each test as one locked line; the saved file has the edit and the rest byte for byte; an unknown test name is refused with the list.

**PB-HCR-78 Play from a block, play a selection, Pause, Stop and the trail (P, A)** — new (Q19) — `src/workbench/playhead.e2e.ts`
- Steps: P selects one step (only "Play from here" shows), plays from it; selects two of three steps and plays the selection; during a slow run presses Pause, Continue, Stop. A: `trail.state`, `test --only`, `pause.request`.
- Pass: the steps before the playhead and after the selection do not run; the run reports passed; the current step is drawn strongest and the two before it dimmer; A's reads agree.

**PB-HCR-79 The project overview (P)** — `src/workbench/overview.e2e.ts`, `masterblock.e2e.ts`
- Steps: P opens a test, then View ▸ Project overview.
- Pass: the test opens on its own, with no master block around it; the overview is a tab of its own with PlayBlocks' defaults above the master block, Playwright's options in its top slot and one line per test inside it; the Profile tab shows Playwright's options; the test file is never written with any of it.

**PB-HCR-80 Steps as lines of phrase blocks; the examples gallery (P)** — new (Dan, 2026-12-15) — `src/workbench/sentence.e2e.ts`
- Steps: P opens a test with an `if … then:` line, a query with a part clipped on and a check; clicks the folded query; clicks "+ else" at the foot of the if's C; picks another claim on the check; saves; opens Build a step from the profile editor's blocks and drags an `if` onto the canvas; opens the Gallery and runs "An if over nested steps (the colon)".
- Pass: each sentence is one line of phrase blocks; the folded query opens in place; the else line appears under the if; only the edited lines change in the file; the dropped if becomes a step line; the gallery's log says the if did not hold and the else ran, and nothing is written into the project.

**PB-HCR-81 Given lines (P, A)** — `src/workbench/fused.e2e.ts`
- Pass: `given` lines show on top of the next step; saving writes them byte for byte; a thing is found only when first used.

**PB-HCR-82 A definition shipped with PlayBlocks is copy-only (P)** — new (Dan, 5:36 PM) — by hand
- Steps: P opens Definitions, shows inherited entries, picks a shipped element type and presses Edit.
- Pass: the only choices are "Copy to <profile> and edit" and Cancel; the shipped file is never written (`git status` clean).

**PB-HCR-83 What the person sees, read by the agent (A)** — new (W11, G220) — `src/workbench/wbsnap.e2e.ts`
- Pass: `wb.snap` lists the window's tagged parts with the selected step marked; `--since` answers "same" while nothing changes; a `--deep` reply without `--max` is at most about 50 KB and its `cut` says how to read the rest (`--save` and `snapshot.query 'css=…'`).

**PB-HCR-84 The agent marks and points inside the Workbench (A, P)** — new (W12) — `src/workbench/wbmark.e2e.ts` (and PB-HCR-68)
- Pass: `wb.mark` puts a word and a style on a block, a toolbox block, a row and a button; `wb.state --markable` lists the names; `point --in workbench` returns the step the person clicked.

### Run by the agent alone

`npm run build`, then `node scripts/hcr-run.ts [--only 35,40] [--json out.json]` runs PB-HCR-35, 36, 40 and 74 to 76 in headless Chromium: A through `--surface agent-human`, P only through real input (`cdp Input.*`) and the page as P sees it. It writes the fixture site above itself, times and sizes every call, and prints the scoreboard and the slowest calls. A call that does not answer in 20 s fails that case with `E_TIMEOUT` instead of stopping the run.

## 3b. Catalog: Windows desktop (attended, Dan's PC)

Dan plays P. Run in a normal (non-elevated) PowerShell in a scratch folder. The Workbench is the hub as in Setup step 2 (no fixture server needed for W01 to W04). Notepad is Windows 11 Notepad unless noted. These are the pending verifications in `docs/plan.md` (Phases 8, 12, and 20).

Record of the first attempt (2026-12-02, Casita PC, Windows PowerShell 5.1): `session start --app notepad.exe` failed with "PSObject does not contain a method named 'FromHandle'". Cause: the helper script named the UI Automation type `$A` and the request arguments `$a`, which PowerShell treats as one variable. Fixed. Windows 11 Notepad also hands its start to another process or opens a tab in a window already open; the helper now takes the new window of that program, or its open one. Norton's Behavioral Protection flagged the helper script (`IDP.Generic`) and stopped it; the script now lives in one fixed folder, `%LOCALAPPDATA%\playblocks\uia`, so it can be trusted once (Dan excluded `%LOCALAPPDATA%\playblocks` in Norton; the session then started).

W01, second attempt (same day): `session start`, `snap` (Notepad 11.2609: "Text editor" is a textbox, File/Edit/View menu items, tab strip, formatting buttons), the File click (by description, with PowerShell 5.1's `\"` escaping), the snap with the menu's 13 items, Escape, the screenshot and `session stop` all replied ok. **Failed:** `act type n2 --text hello` replied ok but no text arrived (the next snap still said "0 characters"). Likely cause: the helper could not bring Notepad to the front (Windows refuses that to a background process), so the click hit whichever window covered that point (the PowerShell window running the commands) and the keys went there. Fixed: every input first brings the session's window to the front (joining the input of the current foreground window) and refuses a point another program covers, with an error naming that program; the program's own popups (open menus) count as its window. `session stop` closed Notepad (unmodified document, no prompt); that is the intended behaviour for an app the session started. Rerun W01 after the fix.

## 4. Mapping from pickleball HCR

| Pickleball | PlayBlocks | Notes |
|---|---|---|
| HCR-01 | PB-HCR-01, W03 | |
| HCR-02 | PB-HCR-01 | skipped in part: no owner override; a human surface cannot be widened at all |
| HCR-03 | PB-HCR-02, W03 | |
| HCR-04 | PB-HCR-01 | `PLAYBLOCKS_SURFACE` and `workbench --human` instead of a locked start |
| HCR-05 | PB-HCR-03 | |
| HCR-06 | PB-HCR-04 | inverted: the overlay is never in snapshots by design |
| HCR-07 | skipped | no separate accessibility-tree view; `snap` is the page view |
| HCR-08 | PB-HCR-05 | |
| HCR-09 | PB-HCR-04 | |
| HCR-10 | skipped (gap) | no snapshot deltas (`snap --since`) |
| HCR-11 | PB-HCR-07 | |
| HCR-12 | PB-HCR-08 | |
| HCR-13 | PB-HCR-09 | chat window instead of a pop-out |
| HCR-14 | PB-HCR-11, 14 | |
| HCR-15 | PB-HCR-13 | no re-ask under the same id |
| HCR-16 | PB-HCR-12 | no confirm kind (use choices) and no sensitive card (gap) |
| HCR-17 | PB-HCR-22 | `point` instead of an element watch; no watch op (gap) |
| HCR-18 | skipped | the agent cannot answer its own card (`chat.answer` is GUI only), by design |
| HCR-19 | skipped (gap) | no value chip; the design asks that text quote concrete values, but nothing renders them specially |
| HCR-20 | PB-HCR-18 | |
| HCR-21 | PB-HCR-20 (gap) | |
| HCR-22 | PB-HCR-21 | |
| HCR-23 | PB-HCR-19 | steps are inline JSON, so a missing target instead of a missing file |
| HCR-24, 25 | PB-HCR-15 | |
| HCR-26 | skipped (gap) | no blocking overlay or free HTML overlay |
| HCR-27 | PB-HCR-16 | no toast or progress card (gap); `comment` stands in for a pin |
| HCR-28 | PB-HCR-15 | no time-to-live on placements (gap) |
| HCR-29 | PB-HCR-17 | |
| HCR-30, 31 | skipped | no HTML injection ops; `eval` is control tier |
| HCR-32 | skipped | not collaboration; `eval` is covered by `agent.e2e.ts` |
| HCR-33 | PB-HCR-21 | no panel tabs or `panel-state` op (gap: the agent cannot ask whether the panel is open) |
| HCR-34 | skipped (gap) | the panel has no close confirmation |
| HCR-35 | PB-HCR-04 | the overlay is not in the human view at all |
| HCR-36 | PB-HCR-25, 27 | |
| HCR-37 | PB-HCR-24, 25 | the step editor is the Workbench's Blockly editor (covered by `editor.e2e.ts`) |
| HCR-38 | skipped | no editor pop-out |
| HCR-39 | PB-HCR-25 | `record stop` returns the sentences |
| HCR-40 | PB-HCR-10, 27 | no "ask the agent to fill this file input" offer (gap) |
| HCR-41 | PB-HCR-02 | |
| HCR-42 | skipped | drag is a step phrase (`phrases.e2e.ts`), not collaboration |
| HCR-43 | PB-HCR-21 | |
| HCR-44, 45, 46 | PB-HCR-36, 04 | no DOM mutation stream or watch op (gap); `wait` for text only |
| HCR-47 | PB-HCR-07, 11 | push is the hub's event log; no wake fields to record |
| HCR-48, 49 | PB-HCR-36 | no follow streams, logpoints, or source locations (gap) |
| HCR-50 | PB-HCR-01 | `cdp` exists (control tier) |
| HCR-51 | skipped | PlayBlocks is Playwright; no separate Playwright-over-CDP path |
| HCR-52 | skipped | Selenium BiDi |
| HCR-53 | PB-HCR-36 | `network` reads requests; no body capture or HAR (gap) |
| HCR-54 to 61, 63 to 67 | skipped | network control, emulation, clock, permissions, contexts and tabs, storage, downloads, input chains, WebAuthn, perf, audits, add-ons: no agent ops; finished tests use Playwright for these |
| HCR-62 | PB-HCR-35 | |
| HCR-68 | skipped | no attach to a running browser |
| HCR-69 | PB-HCR-33 | |
| HCR-70 | PB-HCR-09, W04 | |
| HCR-71 | PB-HCR-W08 (gap) | |
| HCR-72 | PB-HCR-W01, W02 | |
| HCR-73 | PB-HCR-28, 37 | control instead of a lease; no separate overlay session |
| HCR-74 | PB-HCR-30 | |
| HCR-75 | PB-HCR-06 | |

New in PlayBlocks (no pickleball source): PB-HCR-23, 29, 31, 32, 34, 38, 40, W05, W06.

### Gaps found

- **G1** No person-side driver: an agent playing the person needs `cdp` Input and `eval` workarounds (Setup). A small test helper that clicks and types as the person, aimed through the overlay's own element ids, would make the HCR and the e2e tests simpler.
- **G2 (fixed 2026-12-02)** The agent's own clicks counted as the person's in recording, pointing, and walkthroughs (PB-HCR-27). The overlay now ignores input marked as the agent's; covered by `channel.e2e.ts`.
- **G3** No way to steer or cancel a running walkthrough (PB-HCR-20).
- **G4** A page alert is dismissed before the person sees it, and the agent cannot answer one on a session (PB-HCR-35).
- **G5** Placements across navigation have a rule now (PB-HCR-21; rounds 8 and 9). Still none for a browser the person closed (PB-HCR-40).
- **G6** Desktop: no placements, pointing, walkthroughs, highlight boxes, or input shield (W07, W08).
- Smaller, from the mapping table: sensitive text cards, toast and progress cards, placement time-to-live, a blocking overlay, a panel-state read, snapshot deltas, DOM mutation and console follow streams, an element watch, and the file-input offer.

## 5. Scripted regression checks

Checks from pickleball's scoreboards (`3.0.0-regression-scoreboard.md`, `3.0.0-windows-regression.md`, `3.0.0-field-report-regression.md`, `3.0.0-spine/final-regression-scoreboard.md`, and the 2026-11-29 HCR reports) that apply to PlayBlocks in Chrome or on Windows, and whether an automated test covers them today. Everything about Java, Maven, Gradle, Cucumber, jar packaging, Selenium, Firefox, Edge-only, Linux or macOS desktops, and pickleball's store is left out.

| Check | PlayBlocks coverage |
|---|---|
| Human mode refuses control ops and actions; hidden content stays out | covered by `src/agent/agent.e2e.ts`: "CLI: open, snap, find off screen, reveal, act; human mode filtering" |
| The human MCP server lists and runs only human tools | covered by `src/agent/agent.e2e.ts`: "MCP: same flow; human-mode server lists and runs only human tools" |
| Human-mode agents keep collaboration tools | covered by `src/workbench/workbench.e2e.ts`: "human-mode agents keep collaboration tools but not control-tier ones" |
| Chat, questions, placements, pointing, recording, shared control, demo, walkthrough | covered by `src/workbench/workbench.e2e.ts`: "collaboration: chat, questions, guides, pointing, recording, demo, walkthrough, shared control" |
| One cursor for answers and chat; no replay of old events | covered by `src/workbench/channel.e2e.ts`: "questions return an id at once; the answer and chat come through one cursor" |
| A guided flow advances on typing, select, and check; replies stay small | covered by `src/workbench/channel.e2e.ts`: "a five-step guided flow takes 3 agent calls and under 1.5 KB of replies" |
| A batch with a missing target does not fail; visibility and overlaps | covered by `src/workbench/channel.e2e.ts`: "a placement batch reports missing targets, visibility, and overlaps instead of failing" |
| Secret values never recorded or captured | covered by `src/workbench/channel.e2e.ts`: "values in password, card, and one-time-code fields are never recorded or captured" |
| Steps and text checks never match PlayBlocks' own UI | covered by `src/workbench/overlay.e2e.ts`: "steps never match the overlay: the page button is clicked, not the panel one" (for `pb()`); and for the agent `wait` op by `src/workbench/overlay.e2e.ts`: "the agent's wait for a text is not satisfied by the panel's chat or a label (R8-5)" |
| Placements follow scroll, resize, re-render; lost target reported | covered by `src/workbench/overlay.e2e.ts`: "placements follow scroll, resize, and re-render, stay still otherwise, and report a lost target" and "a placement finds its element again after a re-render, and is marked lost when it is gone" |
| The overlay over a modal dialog and on strict CSP pages | covered by `src/workbench/overlay.e2e.ts`: "the panel works over an open modal dialog and goes back when it closes" and "the overlay works on a page with a strict CSP and Trusted Types" |
| Typing in the panel does not reach the page | covered by `src/workbench/overlay.e2e.ts`: "typing in the panel does not trigger page shortcuts" |
| The overlay comes back after a reload or navigation, with chat and placements | covered by `src/workbench/overlaypanel.e2e.ts`: open questions come back after a reload and a navigation; a comment and a label are drawn only on their page and found again on returning (R8-9); one panel in the top frame only (R8-3) |
| Own UI is not recorded (panel clicks, chat typing during recording) | covered by `scripts/hcr-run.ts` (PB-HCR-75): the person types in the composer and sends while recording; only the page steps are recorded |
| The agent's own input is not taken for the person's | covered by `src/workbench/channel.e2e.ts`: the agent's own input is not recorded and does not advance a walkthrough |
| A JavaScript dialog does not hang the session or the overlay | covered by `scripts/hcr-run.ts` (PB-HCR-35): `snap` names the dialog, `chat send` answers at once (it hung for 20 s before 2026-12-14 evening), `dialog accept` closes it and the panel catches up; and `src/agent/dialog.test.ts` |
| The browser closes under a session (the person closes it, or it crashes) | covered by `scripts/hcr-run.ts` (PB-HCR-40): `snap` fails at once with "the page of session s1 was closed" and `session list` marks it `closed`; and `src/agent/dialog.test.ts` |
| A second `record start` returns only the new steps | covered by `src/workbench/overlaypanel.e2e.ts`: the agent records, then the person starts again with the panel's Record button: the old steps are gone, and a click inside an iframe is recorded (R8-12) |
| Shadow roots, frames, masked passwords, act by ref | covered by `src/driver-browser/driver.e2e.ts`: "capture flattens shadow roots, stitches frames, masks passwords, and acts by ref" |
| One process for CLI, MCP, Workbench, and dashboard | covered by `src/dashboard/onehub.e2e.ts`: "the CLI, MCP, the Workbench, and the dashboard share one process" and "an MCP server with no hub running becomes the hub, and CLI calls use it" |
| Generated pages reach only registry ops | covered by `src/workbench/browserui.e2e.ts`: "a generated page reaches registry ops and the stream, and nothing else" |
| Chat window notifications, floating, screen share | covered by `src/workbench/browserui.e2e.ts`: "the chat window notifies in the background, floats, and shares a picture of the screen" (stand-ins for the browser APIs; W05 and W06 check the real ones) |
| Stopping the host closes its sessions and browsers (Windows: no signal before browsers close) | covered by `src/workbench/workbench.e2e.ts`: "host stop ends a running `playblocks workbench` gracefully…" and `src/agent/host.test.ts` (identity checks before any signal); **not covered**: no test checks that no browser or Node process is left behind; suggest one that records the browser's pid and asserts it is gone after `host stop` (pickleball's Windows process-tree finding) |
| The host and helpers start without a console window on Windows | covered by `src/agent/host.test.ts`: "the session host starts detached and silent, without a console window on Windows" and `src/driver-windows/windows.test.ts`: "the Windows helper is its own program: started directly, over stdio pipes, without a console window" |
| Links and junctions are never followed when deleting | covered by `src/record-tools/worktree.test.ts`: "removing a rerun worktree unlinks node_modules first and keeps the link target" and the other worktree tests |
| Records rerun at the recorded commit (Windows paths, worktrees) | covered by `src/records/records.e2e.ts`: "a sample suite produces records; a record reruns at the same commit" (runs in the Windows CI job) |
| App windows use installed Chrome or Edge | covered by `src/workbench/window.test.ts`: "app windows use the installed Chrome or Edge with --app and their own profile" |
| Desktop ops on a recorded Notepad tree | covered by `src/driver-windows/windows.test.ts`: "the same agent operations work on a desktop session (recorded Notepad)" and the other driver tests (offline, recorded trees); the live PowerShell backend is **not covered** by any automated test: W01 to W03 stand in until a Windows CI test can drive Notepad |
| A desktop `pb()` or `step` sentence | covered by `src/workbench/browserui.e2e.ts`: "step sentences run through the driver (the way desktop steps run)" (browser driver); live Windows is W02 |
| The panel is dragged, resized, popped out and back; nothing on it reaches the page; it answers quickly | covered by `src/workbench/chatpanel.e2e.ts` (headless: the Picture-in-Picture path runs where the browser has it, else the chat-window path); HCR-41 to 44 check them headed |
| Magnifier, palette, pretend cursor, "Do it for me" | covered by `src/workbench/pointingtools.e2e.ts`; HCR-45 to 48 check them with a person's eyes |
| The agent drives the Workbench and the dashboard | covered by `src/workbench/agentwindow.e2e.ts`; HCR-49 to 52 |
| The consumer project as the regression (every control, service calls, nesting, parallel workers) | covered by `src/config/consumer.e2e.ts` (runs the whole project); HCR-53 |
| CLI reply time while other clients run | covered by `scripts/hcr-run.ts` (PB-HCR-76): 20 forwarded `chat send` calls while 10 `snap` calls run, each under 1.5 s (median 27 to 48 ms on the 2-core Linux workspace) |

Added on 2026-12-02: the overlay after a reload, agent input not taken for the person's, and panel text kept out of the page (all in `channel.e2e.ts`). Still suggested: the overlay after reload and navigation; agent input not taken for the person's (G2); a JavaScript dialog during a session; a closed browser under a session; no process left after `host stop` on Windows; own UI not recorded; the agent `wait` op ignoring panel text.
| One test per work area; play, selection and the trail; the master block; the pill magnifier; given lines; what the person sees; marks in the Workbench | covered by `src/workbench/testbar.e2e.ts`, `playhead.e2e.ts`, `masterframe.e2e.ts`, `pills.e2e.ts`, `stepblocks.e2e.ts`, `fused.e2e.ts`, `wbsnap.e2e.ts`, `wbmark.e2e.ts` (HCR 77 to 84) |
