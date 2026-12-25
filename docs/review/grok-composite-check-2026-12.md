# Composite check, Windows, 2026-12-05

Tested commit: `e67acd39f9d383339ef6a616d579211ce4c77ce0` on `review/grok-composite-check-2026-12` (the clone was already on that commit; `main` was not checked out, pulled, or pushed). Machine: Windows, Node v22.18.0, Playwright 1.65.2. Times below are MST (UTC-7). Playwright's chromium, firefox, and webkit were installed for this check with `npx playwright install chromium firefox webkit`. `npm ci` completed (205 packages) and printed `EBADENGINE`: lighthouse wants Node `>=22.19`, this PC has 22.18.0. No PlayBlocks source was edited.

## Short answer

What holds: with the page actually loaded, the torture fixture is 62 of 62 exact on chromium, firefox, and webkit, including the React, Vue, and Angular rows. Browser-emulated 125% and 150% scaling, and viewports 1366x768 and 1920x1080, change no row. A failed Chromium test keeps `diagnosis/copy.html` and `diagnosis/snapshot.json` in 5 to 10 ms; the copy opens offline in Chrome with no scripts, shows the typed text, and stores passwords as `******`. `failureCopy: 'off'` keeps neither file. An agent session reports a visible button, a `display: none` button, and a button inside closed `details`. On 20,000 rows the light recipe took 796 ms with no picture and the agent recipe took 1512 ms with a picture. Notepad's text editor and File item have evidence. VS Code's grafted page maps back to its own units.

What breaks: the unmodified torture script crashes on this PC before any score. Nine of 27 new cases are wrong on all three engines, all of them about effects the capture does not read (`filter`, `mix-blend-mode`, `zoom`, an image background), or about a closed popover, a `contain: paint` clip, and tabs that are not in the panel's parent. A `pb()` click does not carry out the reveal the composite already computed, and a button at opacity 0.01 is hidden and still gets clicked. The raw desktop dump is not a snapshot.

The three most important problems:

1. `node scripts/visibility-torture.mjs` dies with `EISDIR` on Windows, so the project's "62 of 62" cannot be reproduced here with the script as it is. The cause is the fixture server, not a visibility miss: rxjs imports `./internal/Observable` with no extension, and on a case-insensitive disk that path is the directory `observable`. Linux would open `Observable.js`. A review copy that serves `Observable.js` when the path is a directory then scores 62 of 62.
2. Effects a sighted person cannot see are scored visible, with an empty reason: `filter: opacity(0)`, a parent `filter: opacity(0)`, `mix-blend-mode: screen` of white on white, `zoom: 0`, `zoom: 0.01`, and text the same colour as an image. CSS `opacity` and a flat background colour are handled (`no ink`, `transparent`).
3. The failure a person reads is usually Playwright's timeout. The composite already knows the reason (covered, so dismiss; in a closed tab, so select; opacity 0.01, so transparent), and `snapshot evidence` prints it, but `diagnosis.md` does not quote it because the Playwright message contains no ref. The click does not run that reveal: the closed-tab button stays unselected until the 2500 ms timeout, and the opacity 0.01 button is clicked.

## 1. The torture test

Frameworks were installed with `npm i --prefix C:\pb\gcc\scratch\fw` for React 18, Vue 3, Angular 19 (`core`, `common`, `compiler`, `platform-browser`), rxjs, tslib, and Bootstrap 5. `FW` pointed at that `node_modules`.

The unmodified script, chromium only: exit 1. The log is `raw/original-chromium.log` (pid 60648, Node v22.18.0). It throws `EISDIR: illegal operation on a directory, read` at `scripts/visibility-torture.mjs:31` inside the static server. No tally. That is a harness bug on Windows. The product files were not changed. The scores below are from `docs/review/grok-composite-check-2026-12/visibility-torture-variants.mjs`, the same runner plus one server difference: when the requested path is a directory, it serves `path.js` or `path.mjs` if that file exists. The log line is `DIR /fw/rxjs/dist/esm/internal/Observable -> ...\Observable served ...\Observable.js` (and the same for `Scheduler`). Every run then printed `angular: ok`.

Default viewport 1280x720. Capture time is one snapshot of the loaded page.

| Run | Engine | Scale | Viewport | Exact | Level only | WRONG | Reveals that became visible |
| --- | --- | --- | --- | --- | --- | --- | --- |
| engine-chromium | chromium | unset | 1280x720 | 62 | 0 | 0 of 62 | 19 of 20 |
| engine-firefox | firefox | unset | 1280x720 | 62 | 0 | 0 of 62 | 18 of 19 |
| engine-webkit | webkit | unset | 1280x720 | 62 | 0 | 0 of 62 | 18 of 19 |
| scale-125 | chromium | 1.25 | 1280x720 | 62 | 0 | 0 of 62 | 20 of 20 |
| scale-150 | chromium | 1.5 | 1280x720 | 62 | 0 | 0 of 62 | 19 of 20 |
| viewport-1366 | chromium | unset | 1366x768 | 62 | 0 | 0 of 62 | 19 of 20 |
| viewport-1920 | chromium | unset | 1920x1080 | 62 | 0 | 0 of 62 | 19 of 20 |

Capture times: chromium 29 ms, firefox 21 ms, webkit 26 ms, scale 1.25 21 ms, scale 1.5 23 ms, 1366x768 21 ms, 1920x1080 22 ms. Page errors: none. There is no WRONG row. No row's `expect` / `got` pair changed between the default chromium run, either scale, or either viewport.

`deviceScaleFactor` 1.25 and 1.5 is browser-level emulation inside Playwright's `newPage`. OS-level 125% and 150% display scaling was NOT RUN: this is a live two-monitor desktop, and changing `LogPixels` needs a sign-out.

Engine difference that the fixture already encodes: V74 "in a closed shadow panel" is `expand` on chromium and the reveal made it visible in 1 round; on firefox and webkit it is `absent`. That matches judgment call 17.

Reveals that are exact and then stay not visible, on every chromium run including both scales and both viewports: V19 and V76 are `dismiss`, and after 4 rounds the harness records `n/a (a plain cover: Escape cannot remove it)`. V37 is `open` and stays `n/a (native list)`. Same on firefox and webkit.

One reveal re-check per some runs did not finish. The error is `page.goto: Timeout 30000ms exceeded` while reloading the fixture, and the row's level was already exact:

- engine-chromium: V34
- engine-firefox: V30
- engine-webkit: V31
- scale-150, viewport-1366, viewport-1920: V31
- scale-125: none (20 of 20, including V30, V31, and V34, became visible)

Inference: those timeouts are the seven browsers loading the fixture at once, not a scale or viewport change. The evidence for that inference is the error text (`page.goto`) and scale-125, which revealed the same rows.

## 2. Break the visibility rules

Twenty-seven buttons, W01 to W27, in `docs/review/grok-composite-check-2026-12/extra/index.html`. W21 is not in the DOM (`#absent-expect`). Expectations are what a sighted person can do at 1280x720. Bootstrap's CSS and bundle were loaded from the scratch `node_modules`. The same table came back from chromium (capture 28 ms), firefox (13 ms), and webkit (12 ms): exact 18, level only 0, wrong 9 of 27. Page errors: none.

`got` is the level, or the reveal steps. `select` is printed as `tab`. "After reveal" is a fresh page doing those steps, up to 4 rounds.

| Id | Expect | Got | Why | After reveal | Verdict |
| --- | --- | --- | --- | --- | --- |
| W01 mix-blend screen, white on white | hidden | visible | empty | not run (got is not a step) | bug: blend mode is not read |
| W02 `filter: opacity(0)` on the button | hidden | visible | empty | not run | bug: `filter` is not the opacity property |
| W03 SVG foreignObject in view | visible | visible | | | holds |
| W04 foreignObject outside the svg | hidden | hidden | outside the clipping box n17 | | holds |
| W05 under a sticky header | dismiss | dismiss | dismiss n22 | n/a, plain cover, 4 rounds | holds (call 4). The reveal did not make it visible |
| W06 `position: fixed` inside a transformed parent translated off the page | hidden | hidden | off the page | | holds |
| W07 the same, transform on screen | visible | visible | | | holds |
| W08 dialog opened with `show()` | visible | visible | | | holds |
| W09 dialog never opened | hidden | hidden | display none | | holds |
| W10 closed popover behind `popovertarget` | open | hidden | display none | not run | bug: `popovertarget` is not an open step |
| W11 popover opened with `showPopover()` | visible | visible | | | holds |
| W12 child outside a `contain: paint` box | hidden | dismiss | dismiss n7 | still reachable after 4 rounds | bug: a clip is treated as a cover, and Escape does not show it |
| W13 child inside `contain: paint` | visible | visible | | | holds |
| W14 `zoom: 0` | hidden | visible | empty | not run | bug: `zoom` is not in the box |
| W15 `zoom: 2` | visible | visible | | | holds |
| W16 RTL, `inset-inline-end: -4000px` | hidden | hidden | off the page | | holds |
| W17 RTL button in view | visible | visible | | | holds |
| W18 Bootstrap dropdown item | expand | expand | expand n61 | visible in 1 round | holds. The reveal made it visible |
| W19 Bootstrap unselected tab | tab | tab | select n70 | visible in 1 round | holds. The reveal made it visible |
| W20 virtual list row in view | visible | visible | | | holds |
| W21 virtual row 500, not drawn | absent | absent | | | holds |
| W22 text the same colour as an SVG image background | hidden | visible | empty | not run | bug: the capture has no image colours. A flat colour works (W26) |
| W23 mix-blend multiply, still readable | visible | visible | | | holds |
| W24 parent `filter: opacity(0)` | hidden | visible | empty | not run | bug: parent `filter` is not multiplied |
| W25 `zoom: 0.01` | hidden | visible | empty | not run | bug: same as W14 |
| W26 text the same colour as its background | hidden | hidden | no ink | | holds |
| W27 tab panel, no `aria-controls`, tabs not in the panel's parent | tab | hidden | display none | not run | judgment call 3, at its stated boundary. See part 6 |

The two reveals that were exact steps (W18, W19) made the element visible. W05's dismiss did not. W12's dismiss did not: after 4 rounds it was still reachable on all three engines.

## 3. Failures explain themselves

Project: `docs/review/grok-composite-check-2026-12/fail`, copied to `C:\pb\gcc\scratch\fail` and run with `node dist/cli/bin.js test` from that directory. `playblocks` is `file:` this repo. The scratch install had its own `@playwright/test`, and Playwright then refused to load the tests (`Playwright Test did not expect test() to be called here`). The scratch copy was replaced with a junction to `C:\pb\gcc\repo\node_modules\@playwright\test`. The run after that is the one below: 6 failed, 0 passed, 22160 ms for the whole run.

`settings({ diagnosis: 'off' })` on every test, so the recording is off. `failureCopy` stays at its default until the last test.

The runner's one-line message (`E_ASSERT`) names five of the six failures and stops. The sixth is in `diagnosis.md`. Copies were opened in Chrome (`channel: 'chrome'`) from `file://` URLs.

### Element under a cover

Message: `TimeoutError: locator.click: Timeout 2000ms exceeded` on `click the "Covered" Button`. Playwright's call log: the button is visible, enabled, and stable, and `<div></div> intercepts pointer events`.

`diagnosis/copy.html` exists (199 bytes, 0 script tags). Chrome opened it offline: 0 `script` elements, body text `Covered`. `diagnosis.md`: 0 frames, 0 shadow roots, 7 ms. The file does not quote an evidence line. The Playwright message has no ref, and the copy writer only adds a line for a ref it finds in the message.

`playblocks snapshot evidence diagnosis/snapshot.json n3 --mode full` (the button named Covered):

`n3` button "Covered", level `reachable`, reveal `dismiss` target `n4`. Facts: box `{x:8,y:8,w:66.4,h:21}`, hit points 0, covered by `n4`, text contrast 18.43. `unknown` is empty.

The click did not press Escape. The explanation is in the snapshot. It is not in the failure line.

### Element in a closed tab

Message: `TimeoutError: locator.click: Timeout 2500ms exceeded` on `click the "Inside tab" Button, then ensure the "Inside tab" Button has text "nope"`. Playwright waited for `getByRole('button', { name: Inside tab, includeHidden: false })`. The accessibility snapshot in the error shows tabs One and Two and the button Shown. It does not show Inside tab.

`copy.html` exists (402 bytes, no script). Chrome body text: `OneTwo Shown`. The hidden panel is in the file: `<div id="p2" role="tabpanel" hidden><button>Inside tab</button></div>`. `diagnosis.md`: 0 frames, 0 shadow roots, 6 ms. No evidence line in that file.

Evidence for `n9`: button "Inside tab", level `reachable`, reveal `select` target `n5` (the Two tab). Facts empty, `unknown` empty.

The reveal was not performed. The click timed out on a locator that skips hidden elements. The composite had already named the tab to select.

### Element with opacity 0.01

A bare `click the "Faint" Button` passed on the first run (it is not in that run's failure list). The click is allowed, so the test was changed to click and then require the text `nope`, in order to keep a copy of that page. The second run's message is `Error: expect(locator).toHaveText(expected) failed; Expected: "nope"; Received: "Faint"`. `diagnosis.md` records `#2 focus button "Faint"` and `#3 click button "Faint"` before that assertion.

`copy.html` exists (150 bytes): `<button style="opacity:0.01">Faint</button>`, no script. Chrome body text: `Faint`. `diagnosis.md`: 0 frames, 0 shadow roots, 7 ms.

Evidence for `n3`: button "Faint", level `hidden`, why `transparent`. Facts: box `{x:8,y:8,w:45.6,h:21}`, opacity 0.01, hit points 5, text contrast 18.43. `unknown` empty.

The level matches judgment call 5. The hit test still finds the button, and the step clicks it. The failure line is the forced text check, not the word transparent.

### Typo in a name

Message: `TimeoutError: locator.click: Timeout 1500ms exceeded` and `Did you mean "Save"? Nothing on the page is named "Savee".`

`copy.html` exists (128 bytes), Chrome body text `Save`, no script. `diagnosis.md`: 0 frames, 0 shadow roots, 5 ms. No ref in the message, so no evidence line there.

There is no node named Savee, so `snapshot evidence` has no ref for the name the failure uses. Evidence for the only button, `n3` "Save": level `visible`, box `{x:8,y:8,w:46.4,h:21}`, hit points 5, contrast 18.43, `unknown` empty. The "Did you mean" sentence is the explanation, and it is in the failure message.

### Cross-origin iframe, typed value, and a password

The parent is `http://localhost:<port>/`. The iframe is `http://127.0.0.1:<port>/frame`. Filled before the failing click: parent `#name` = `Ada on the page`, parent `#secret` = `parent-secret-99`, frame `#note` = `Ada typed in the frame`, frame `#pw` = `hunter22-secret`. The click is `Not there`.

Message: `TimeoutError: locator.click: Timeout 1500ms exceeded` on `click the "Not there" Button`. No "did you mean".

`copy.html` exists (735 bytes). `diagnosis.md`: 1 frame, 0 shadow roots, 10 ms. The file has no `<script>`. Chrome, `file://`, 0 script elements. `#name` reads `Ada on the page`. The frame's `#note` reads `Ada typed in the frame`. Both password fields read `******`. The strings `hunter22` and `parent-secret` are absent from `copy.html` and from `snapshot.json`. The snapshot does contain `Ada typed in the frame` and `Ada on the page`.

There is no node named "Not there". Evidence for the fields the page does have:

- `f1n5` textbox "Note", visible, value `Ada typed in the frame`, space `frame f1 in n8`, hit points 5.
- `f1n7` textbox "Secret", visible, value `******`, space `frame f1 in n8`, hit points 5.
- `n9` button "Go", visible.

### failureCopy off

`settings({ failureCopy: 'off', diagnosis: 'off' })`, then `click the "Missing" Button`. Message: `TimeoutError: locator.click: Timeout 800ms exceeded`.

`diagnosis.md` is 142 bytes and has no "complete copy" section. There is no `diagnosis/copy.html` and no `diagnosis/snapshot.json`.

The test runner still wrote other failure files: `diagnosis.md`, `error-context.md` (580 bytes), `test-failed-1.png` (5026 bytes), `trace.zip` (112719 bytes), `pb-shots/0001.jpg`, and `watch.ndjson`. Those are not the failure copy.

## 4. Agents and recipes

### Agent session

`playblocks session start http://127.0.0.1:55395/` (width 1280, height 720), then `evidence "<target>" --mode full`, then `session stop --all` and `host stop`. The page is a Seen button, a Hidden button with `display: none`, and a Reachable button inside closed `details`.

Session start: `ok`, session `s1`, 274 ms.

- Seen, 130 ms. `n4` button "Seen", level `visible`. Facts: box `{x:8,y:8,w:47.1,h:21}`, hit points 5, text contrast 18.43. Can't tell yet: `whether it is drawn: no screenshot in this capture (the pixels source can tell)`.
- Hidden, 5 ms. `n5` button "Hidden", level `hidden`, why `display none`. Facts: display `none`. Can't tell yet: nothing.
- Reachable, 4 ms. `n8` button "Reachable", level `reachable`, reveal `expand` target `n7`. Facts empty. Can't tell yet: nothing.

`session stop --all` stopped 1 session (173 ms). `host stop` stopped pid 38456, `graceful: true` (123 ms). The session snapshot has no picture, which matches judgment call 14 (the session keeps the step recipe; a picture is separate).

### Recipes on 20,000 rows

`docs/review/grok-composite-check-2026-12/recipe-time.mjs` times `BrowserDriver.snapshot(RECIPES.light)` and `RECIPES.agent` on one Chromium page, viewport 1280x720. The page is a table of 20,000 rows, each with a button (80,006 dom nodes, 7,212,266 html characters).

| Recipe | ms | hits setting | picture | sources |
| --- | --- | --- | --- | --- |
| light | 796 | 300 | false | dom 795 ms, 80006 nodes |
| agent | 1512 | 4000 | true | dom 1132 ms, 80006 nodes; pixels 358 ms, 0 nodes, note `recipe agent` |

The agent snapshot has a picture. The light snapshot does not.

## 5. Desktop

Notepad and VS Code were not running at the start. Both were closed by the driver, or by a pid this run recorded. `tasklist` afterwards showed no `notepad.exe` and no `Code.exe`.

### Notepad

`node scripts/composite-dump.ts --desktop notepad.exe --name notepad --out C:\pb\gcc\scratch\desktop` exited 0. Stdout: `desktop-notepad.uia.json 534 ms (cache), providers loaded, OCR failed: Cannot read properties of null (reading 'length')`. The file is 20560 bytes. Top-level keys: `meta`, `states`. `new Snapshot(JSON.parse(file))` throws `E_INPUT snapshot needs html`. The dump is a raw UIA tree. It is not a snapshot, so `evidence()` cannot run on it.

A second capture, through `WindowsDriver` attached to `notepad.exe` (pid 12248, closed with `driver.close`), is a real snapshot. Source: uia, 310 ms, 46 nodes, `fetched by cache`. Counts: visible 45, reachable 0, hidden 3 (those three are `no size`).

Evidence for the text editor, `n2` textbox "Text editor", level `visible`. Claim source `uia`. Fact: box `{x:6,y:75,w:1189,h:607}`. Can't tell yet: `whether something covers it: no hit test here`; `whether it is drawn: no screenshot in this capture (the pixels source can tell)`.

Evidence for the menu item, `n14` menuitem "File", level `visible`. Box `{x:10,y:42,w:41,h:32}`. Can't tell yet: the same two lines, plus `whether its text has ink: no colours from this source`.

Across the window, "can't tell yet" is those three sentences. There is no hit test, no screenshot, and no colours on a text node.

### Embedded web content

VS Code is installed at `C:\Users\Admin\AppData\Local\Programs\Microsoft VS Code\Code.exe`. It was launched through `WindowsDriver` with the graft port on `127.0.0.1`, plus a throwaway `--user-data-dir` and `--extensions-dir` under `C:\pb\gcc\scratch\desktop` (not Dan's profile). `chromiumApp` is true for that exe because `graftPlan` looks for `resources/app.asar`; the launch here passes the same debugging flags and the profile directories explicitly, so the profile is the scratch one.

First launch (pid 50452, port 55420): the DevTools port answered. `spacesOf` returned `screen`, `root` (window, origin `{dx:352, dy:140}`), and `w0` (kind `web`, prefix `w0`, host `n2`, `toParent` `{s:1, dx:8, dy:0}`). Sources: uia 73 ms, 14 nodes; cdp 18 ms, 6 nodes, note `graft w0 vscode-file://vscode-app/.../workbench.html`. The workbench had not filled in yet: no grafted node had a box, so `mapBox` was not called on that snapshot. `driver.close` closed pid 50452.

Second launch, after the workbench had nodes (pid 83832, port 55454): 1108 elements with `data-pb-id`, of which the grafted ids start at `w0n7`. `spacesOf` again has `screen`, `root` (origin 352, 140), and `w0` (host `n13`, `toParent` `{s:1, dx:8, dy:0}`).

`mapBox(spaces, storedBox, 'root', 'w0')` for `w0n7` (role `application`): stored box `{x:8, y:0, w:1200, h:800}`, page box `{x:0, y:0, w:1200, h:800}`. The stored box is in the window. Subtracting the web space's origin (8, 0) puts the corner at the page's own (0, 0), at the same size, scale 1. That is the mapping the design describes.

`driver.close` closed pid 83832. Two leftover `Code.exe` pids that appeared during the launch, 17240 and 64236, were then closed with `process.kill` on those pids. A bad parse of `tasklist` also produced pid 2; `process.kill(2)` returned `ESRCH` and killed nothing.

## 6. Judgment calls

From `docs/review/judgment-calls-clean-sheet.md`. "Supports" means a result in this run matches the call. Nothing here edits the calls.

1. Content with no wiring stays hidden (V38, V39). Supports. Both are exact `hidden` on every engine, scale, and viewport. W10 is the neighbouring case the call does not mention: `popovertarget` is wiring in the page, and the button is still `hidden` / `display none`, not `open`.
2. Hidden twice stays hidden (V47). Supports. Exact `hidden` on every run.
3. An expand button just before a hidden panel, and tabs paired by order when they sit in the panel's parent. Supports. V40, V42, V45, V50, V52, V53 are exact and the reveal made them visible (where the re-check finished). W19, a Bootstrap tab, is exact `tab` and became visible in 1 round. W27's tabs are not in the panel's parent, and the panel stays `hidden` / `display none`. That is the boundary the call states.
4. Covered stays reachable, with the cover named. Supports. V19 and V76 are `dismiss`, and Escape does not remove a plain cover. W05, the sticky header, is the same. The cover test's `n3` is `reachable`, reveal `dismiss` target `n4`, fact `covered by n4`. W12 is the poor fit: a `contain: paint` clip is also `dismiss` toward `n7`, and Escape leaves it reachable. A sighted person sees a clip, not a cover they can dismiss.
5. Opacity under 0.05, multiplied down the tree, is transparent. Supports the level. V06, V07, and V08 are exact `hidden`. The Faint button is `hidden` / `transparent` at opacity 0.01. The call does not say the step must refuse the click. This run's click landed (hit points 5, then the text assertion failed).
6. Inert content is visible. Supports. V24 is exact `visible` on every run.
7. Hover rules are read from the page's style sheets. Supports, narrowly. V32 is exact `hover` and the reveal made it visible. This run did not inspect which style sheet the rule came from.
8. The source contract advises before it drives; the step capture keeps its recipe. Does not touch the picker directly. The recipe timing is consistent with it: light is dom only, agent adds a pixels source. Not a test of `pickSources`.
9. The graft source is picked only for embedded web apps. Supports the graft half. VS Code's snapshot has a `cdp` source with the graft note. Notepad's snapshot has `uia` only. Overrides were not authored in this run.
10. Stored boxes stay in the root space, and `mapBox` converts them. Supports. `w0n7`'s stored box is in the window (`x: 8`); `mapBox` to `w0` is `{x:0,y:0,w:1200,h:800}`, and `w0.toParent` is `{s:1, dx:8, dy:0}`.
11. Covered and "can't tell yet" are reasons and evidence, not new levels. Supports. Counts stay visible / reachable / hidden. The cover is a fact on a reachable node. "Can't tell yet" is `unknown` on the agent session and on Notepad.
12. The complete copy is kept on a failed Chromium test, passwords masked, budget on the order of tens to hundreds of milliseconds. Supports. Five failures kept `copy.html` and `snapshot.json` in 7, 6, 7, 5, and 10 ms. The iframe copy shows both typed values and `******` for both passwords, and it has no script. `failureCopy: 'off'` kept neither file. Desktop failures were not produced, so the "desktop keeps the composite only" half was not run.
13. The browser's own shadow roots inside inputs are left out of the copy. Supports, narrowly. The iframe page has two password inputs and two text inputs, and `diagnosis.md` reports 0 shadow roots. This run had no page-authored shadow root to compare against.
14. Recipes are light, step, big-page, agent, and failure. Agent sessions keep the step recipe and do not store a picture in every snapshot. Supports. The session evidence says there is no screenshot. `RECIPES.agent` on the 20,000-row page has a picture (pixels, 358 ms) and `RECIPES.light` does not. big-page, step, and failure recipes were not timed on their own. The failure snapshots exist (part 3) and were not measured separately from the copy.
15. A control whose text is pushed away is visible. Supports. V71 is exact `visible` on every run.
16. An off-canvas panel is reachable when a control names it. Supports. V75 is exact `expand` and the reveal made it visible on every engine.
17. Closed shadow roots stay Chromium only. Supports. V74 is `expand` on chromium (reveal made it visible) and `absent` on firefox and webkit, on the default run and on every chromium scale and viewport run.

## Cleanup

Closed by their own API or by a pid this run recorded:

- Torture, recipe, agent, and failure-test browsers: `browser.close()` in each script. The agent host pid 38456 was stopped with `playblocks host stop` (`graceful: true`), and session `s1` with `session stop --all`.
- Notepad pid 12248: `WindowsDriver.close()`. The composite-dump's Notepad is closed inside that script's `finally` (`backend.close` with `launched: true`). No `notepad.exe` was left.
- VS Code pid 50452 and pid 83832: `WindowsDriver.close()`. Leftover `Code.exe` pids 17240 and 64236, which appeared during the second launch, were closed with `process.kill` on those pids. `process.kill(2)` returned `ESRCH`. No `Code.exe` was left.
- `tasklist /FI "IMAGENAME eq notepad.exe"` and the same for `Code.exe` both printed `INFO: No tasks are running which match the specified criteria.`

`C:\pb\gcc\scratch` (frameworks, the fail project, Notepad's raw dump, and the throwaway VS Code profiles) was deleted after the copies under `docs/review/grok-composite-check-2026-12/raw/` were written. `Test-Path C:\pb\gcc\scratch` is false.

Raw results kept in git, each under 1 MB: the torture logs and JSON, the extra-case logs, `recipe-time.json`, `agent-evidence.json`, `desktop-check.json`, `vscode-map.json` (the 1111-node list was removed; `nodeCount` and `mapped` remain), `evidence-refs.json`, `offline-copies.json`, and `raw/copies/` (each failure's `diagnosis.md`, `copy.html`, and `snapshot.json`). Passwords in those copies are `******`. The UTF-16 console log of the test run was not kept; `raw/fail-run.log.utf8.txt` is the one-line summary.
