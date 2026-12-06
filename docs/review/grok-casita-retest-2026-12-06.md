# Casita retest, Windows, 2026-12-06

Tested commit: `014c0f1536741142f96955bac5cbdf4d0b05b98d` ("Fix every issue from Grok's composite check") on `review/grok-casita-retest-2026-12-06`. The clone was already on that commit. This run did not check out, switch, merge, or pull. Machine: Windows, Node v22.18.0, npm 11.4.2, Playwright 1.65.2. Times are MST (UTC-7).

## Set-up

`npm ci` added 205 packages and printed:

```
npm warn EBADENGINE Unsupported engine {
npm warn EBADENGINE   package: 'lighthouse@13.7.0',
npm warn EBADENGINE   required: { node: '>=22.19' },
npm warn EBADENGINE   current: { node: 'v22.18.0', npm: '11.4.2' }
npm warn EBADENGINE }
```

`npm run build` (`tsc -p tsconfig.build.json && node scripts/copy-assets.ts`) finished with no TypeScript error. Every Node process in this session also printed `Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.` That warning comes from the process environment, not from PlayBlocks.

`npx playwright install chromium firefox webkit` exited 0. Chromium, Firefox, and WebKit then launched in part A, so the browsers are installed.

Frameworks: `npm i --prefix C:\pb\gcc\scratch\fw react@18 react-dom@18 vue@3 @angular/core@19 @angular/common@19 @angular/compiler@19 @angular/platform-browser@19 rxjs tslib bootstrap@5` added 37 packages. `FW` was `C:\pb\gcc\scratch\fw\node_modules`.

`git status` after `npm ci` and `npm run build` was clean. No PlayBlocks source was edited.

The harness copied from `origin/review/grok-composite-check-2026-12` (commit `75648a6206cda891400d0df4e770b2e14c5def66`) lives under `docs/review/grok-casita-retest-2026-12-06/`. Paths that pointed at `C:\pb\gcc\repo` now point at `C:\pb\gcc\retest\repo`. The fail project, which contains the fake search terms, stays in `C:\pb\gcc\scratch\fail` and is not committed.

## A. The torture page, unmodified script

Command, each engine in its own process: `node scripts/visibility-torture.mjs` with `FW` set. `ENGINE` was unset for chromium, then `firefox`, then `webkit`. No crash. Angular printed `ok` on every engine. Page errors: none. No row is anything but `exact`.

| Engine | pid | exit | wall clock | capture | tally | live state | reveals that worked |
| --- | --- | --- | --- | --- | --- | --- | --- |
| chromium | 13652 | 0 | 36.71 s | 27 ms | `exact 74, level only 0, wrong 0 of 74` | `live state right 5 of 5` | 25 of 25 |
| firefox | 34520 | 0 | 40.85 s | 21 ms | `exact 74, level only 0, wrong 0 of 74` | `live state right 5 of 5` | 24 of 24 |
| webkit | 30364 | 0 | 50.61 s | 25 ms | `exact 74, level only 0, wrong 0 of 74` | `live state right 5 of 5` | 24 of 24 |

The first lines of each log:

- chromium: `capture 27 ms; angular: ok; page errors: none`
- firefox: `capture 21 ms; angular: ok; page errors: none`
- webkit: `capture 25 ms; angular: ok; page errors: none`

Reveals that stay `n/a` on every engine, and are still `exact`:

- V19 and V76 are `dismiss`. After 4 rounds: `n/a (a plain cover: Escape cannot remove it, the step fails with that fix)`.
- V37 is `open`. After 4 rounds: `n/a (native list)`.

Every other reveal became `visible`. Chromium's extra reveal is V74, `expect expand` / `got expand`, visible in 1 round. Firefox and webkit have `exact V74 expect absent got absent` (closed shadow roots stay Chromium-only).

V80 to V91, the old W cases, are `exact` on all three engines. Chromium's lines (Firefox and WebKit match the expect/got pair):

```
exact V80 expect hidden             got hidden             mix-blend screen vanishes
exact V81 expect hidden             got hidden             filter opacity 0
exact V82 expect hidden             got hidden             parent filter opacity 0
exact V83 expect scroll             got scroll             zoom 0 is zoom 1  -> after reveal: visible (1 round)
exact V84 expect hidden             got hidden             zoom 0.01
exact V85 expect hidden             got hidden             same colour as image
exact V86 expect scroll             got scroll             mix-blend multiply still seen  -> after reveal: visible (1 round)
exact V87 expect scroll+open        got scroll+open        in closed popover  -> after reveal: visible (1 round)
exact V88 expect hidden             got hidden             outside contain paint
exact V89 expect scroll             got scroll             inside contain paint  -> after reveal: visible (1 round)
exact V90 expect scroll+tab         got scroll+tab         panel away from its tabs  -> after reveal: visible (2 rounds)
exact V91 expect hidden             got hidden             scaled to a speck
```

V83's `data-expect` is `scroll` because the row is below the fold, not `visible`. After one reveal round it is `visible`. `zoom: 0` does not hide it. Firefox's V90 reveal took 1 round; WebKit's took 2, the same as Chromium. A few older rows also differ only in round count (Firefox V61 1 round, V62 4 rounds, V63 1 round; WebKit V62 4 rounds). Each of those still ended `visible`.

Logs: `raw/engine-chromium.log`, `raw/engine-firefox.log`, `raw/engine-webkit.log`.

## B. The extra page

Command, each engine in its own process: `node docs/review/grok-casita-retest-2026-12-06/visibility-torture-variants.mjs` with `FIXTURE` set to `docs/review/grok-casita-retest-2026-12-06/extra`, `FW` set, viewport 1280x720, `deviceScaleFactor` unset. The copied page still has `data-expect="hidden"` on W14. Page errors: none. Angular marker: `extra`.

| Engine | pid | exit | capture | tally |
| --- | --- | --- | --- | --- |
| chromium | 47192 | 0 | 16 ms | `exact 26, level only 0, wrong 1 of 27` |
| firefox | 41328 | 0 | 17 ms | `exact 26, level only 0, wrong 1 of 27` |
| webkit | 56656 | 0 | 16 ms | `exact 26, level only 0, wrong 1 of 27` |

The three engines printed the same rows. Chromium's lines, with the `why` text from `raw/extra-chromium.json` (Firefox and WebKit use the same why strings):

| Id | Expect | Got | Why | After reveal | Verdict |
| --- | --- | --- | --- | --- | --- |
| W01 mix-blend screen, white on white | hidden | hidden | no ink | | right |
| W02 `filter: opacity(0)` | hidden | hidden | transparent | | right |
| W03 SVG foreignObject in view | visible | visible | | | right |
| W04 foreignObject outside the svg | hidden | hidden | outside the clipping box n17 | | right |
| W05 under a sticky header | dismiss | dismiss | dismiss n22 | n/a, plain cover, 4 rounds | right |
| W06 fixed inside an off-page transform | hidden | hidden | off the page | | right |
| W07 the same, transform on screen | visible | visible | | | right |
| W08 dialog opened with `show()` | visible | visible | | | right |
| W09 dialog never opened | hidden | hidden | display none | | right |
| W10 closed popover behind `popovertarget` | open | open | open n38 | visible in 1 round | right |
| W11 popover opened with `showPopover()` | visible | visible | | | right |
| W12 child outside a `contain: paint` box | hidden | hidden | outside the clipping box n45 | | right |
| W13 child inside `contain: paint` | visible | visible | | | right |
| W14 `zoom: 0` | hidden | visible | empty | not run | the copied page still expects hidden; the capture says visible |
| W15 `zoom: 2` | visible | visible | | | right |
| W16 RTL, off the inline end | hidden | hidden | off the page | | right |
| W17 RTL button in view | visible | visible | | | right |
| W18 Bootstrap dropdown item | expand | expand | expand n61 | visible in 1 round | right |
| W19 Bootstrap unselected tab | tab | tab | select n70 | visible in 1 round | right |
| W20 virtual list row in view | visible | visible | | | right |
| W21 virtual row 500, not drawn | absent | absent | | | right |
| W22 text the same colour as an image | hidden | hidden | no ink (the same colour as the image behind it) | | right |
| W23 mix-blend multiply, still readable | visible | visible | | | right |
| W24 parent `filter: opacity(0)` | hidden | hidden | transparent | | right |
| W25 `zoom: 0.01` | hidden | hidden | too small to read (0.1 px) | | right |
| W26 text the same colour as its background | hidden | hidden | no ink | | right |
| W27 tab panel, no `aria-controls` | tab | tab | select n97 | reachable after 4 rounds | the step is right; the reveal did not show it |

W14 is visible on every engine. The one `WRONG` row is that stale `hidden` expectation on the copied page, the same case as V83 in part A (`zoom: 0` is drawn at full size).

W27 is `exact` at the step (`tab`, select `n97`). The reveal did not make the button visible: after 4 rounds it is still `reachable` on every engine. The extra page's tab buttons have no click listener, so selecting "Bs two" does not unhide the panel. On the torture page, V90 has that listener and became visible (part A, 2 rounds on Chromium and WebKit, 1 round on Firefox).

Logs: `raw/extra-chromium.log`, `raw/extra-firefox.log`, `raw/extra-webkit.log`, and the matching `.json` files.

## C. Failures explain themselves

### C.1 The regression

`node --test src/steps/explain.e2e.ts` exited 0 in 22.56 s. The Node process that printed the runner warning was pid 43028. The only test passed:

```
ok 1 - failures explain themselves with the composite (Grok, part 3)
  duration_ms: 22042.5174
# tests 1
# pass 1
# fail 0
```

### C.2 The fail project

The project from the previous review is `C:\pb\gcc\scratch\fail` (not committed: its spec contains the two search terms). `playblocks` is a junction to this repo. `@playwright/test` was replaced with a junction to `C:\pb\gcc\retest\repo\node_modules\@playwright\test`. The run was `node dist/cli/bin.js test` from that directory, pid 55820, exit 1, CLI `ms` 22736. The envelope: `6 failed, 0 passed`.

Run `20261206-073614-ce1d`. First three lines of each `record.json` `errors[0].msg`, then the evidence lines in that test's `diagnosis.md`.

Element under a cover. Step 2307 ms, test 2630 ms.

```
TimeoutError: locator.click: Timeout 2000ms exceeded.
The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first
Call log:
```

`diagnosis.md`:

```
- n3 (button "Covered"): reachable
- n4 (generic ""): visible; can't tell yet: whether something covers it: no hit test here
```

The composite line names `n4` as a `div`. The evidence line names the same node `n4 (generic "")`.

Element in a closed tab. The message is one line. Step 254 ms, phrase 225 ms, test 580 ms, under the 2500 ms timeout.

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
```

`diagnosis.md` evidence line: `- n9 (button "Inside tab"): reachable`.

The recorded message, stack, `record.json`, and `test-results` for this test do not contain `settings({ reveal: { select: true } })`. That fix is set on the `PbError` in `src/steps/run.ts` and was not copied into the run record.

The same test with `settings({ diagnosis: 'off', reveal: { select: true } })` added (`tests/tab-reveal.spec.ts`, pid 11740, exit 1, CLI `ms` 5318, test 3359 ms). The click landed. The failure is only the forced text check. First lines of the record:

```
Error: expect(locator).toHaveText(expected) failed

Locator:  getByRole('button', { name: /^\s*Inside\s+tab\s*$/u, ...
Expected: "nope"
Received: "Inside tab"
```

The `toHaveText` expect inside the step took 2517 ms (it waited out its own timeout because the text stayed `Inside tab`). The failure is not "a person would first click the Two Tab".

Element with opacity 0.01. Step 2265 ms, test 2696 ms. The message is one line, and it is not a timeout:

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
```

`diagnosis.md`: `- n3 (button "Faint"): hidden; transparent`.

Cross-origin iframe. Searched 179 files under `playblocks-results` and `test-results`. Hits: 12. Both search terms occur in each of the 6 recorded `spec.ts` files (the test source, one copy per test). Every other file had no hit, including each `error-context.md`, `diagnosis.md`, `copy.html`, `snapshot.json`, `viewer.html`, and `record.json`. The iframe `copy.html` stores both typed texts (`Ada on the page`, `Ada typed in the frame`) and both passwords as `******`.

Viewer. The five failures that keep a copy each have `diagnosis/viewer.html` (cover, closed tab, opacity 0.01, typo, iframe). `failureCopy off` has `diagnosis.md` and no `viewer.html`, no `copy.html`, and no `snapshot.json`.

Opened the cover `diagnosis/viewer.html` in Chrome (`channel: 'chrome'`, throwaway profile `C:\pb\gcc\scratch\chrome-viewer`, not Dan's profile). Playwright's persistent context did not expose a process id (`chrome pid 0`). `context.close()` closed it, and a command-line search for `chrome-viewer` afterwards found none. Screenshot: `raw/viewer-cover.png`. One box, dashed, `left:8px; top:8px; width:66.4px; height:21px`, which is the Covered button's box. The picture is white because the cover is painted over the button, so the word Covered is not visible in the picture. The cover `div` has no box (the viewer skips `generic`). Clicking the box set the side panel to:

```
n3  button "Covered"
level: reachable
states: none
```

The same Chrome session opened the cover `diagnosis/copy.html`. The `<html>` element read `data-pb-engine="chromium"`, `data-pb-version="157.0.8103.78"`, `data-pb-viewport="1280x720"`. The same three attributes are on the other copies.

## D. Desktop

Notepad was visible to UI Automation. The window opened on the left monitor. Its screen origin on a live snapshot was `(-1559, 90)`, and its viewport was `1201×720`. No OCR crash.

### D.1 Dump, snapshot, evidence

Command: `node scripts/composite-dump.ts --desktop notepad.exe --name notepad --out C:\pb\gcc\scratch\desktop`. Runner pid `36216`, exit 0. Stdout:

```
C:\pb\gcc\scratch\desktop\desktop-notepad.uia.json 139 ms (cache), providers loaded, OCR not available here
```

Files written: `desktop-notepad.uia.json` (20592 bytes) and `desktop-notepad.snapshot.json` (12107 bytes).

`new Snapshot(JSON.parse(the .uia.json))` threw `PbError` `E_INPUT`: `this is a raw desktop tree, not a snapshot`. Fix: `open the .snapshot.json written beside it (composite-dump writes both), or convert the tree with uiaToMarkup from the Windows driver`.

`evidence()` on the snapshot, text editor (`n2`, role `textbox`, name `Text editor`):

```
level: visible
facts: box { x: 6, y: 75, w: 1189, h: 607 } from uia
unknown:
- whether something covers it: no hit test here
- whether it is drawn: no screenshot in this capture (the pixels source can tell)
```

`evidence()` on File (`n14`, role `menuitem`, name `File`):

```
level: visible
facts: box { x: 10, y: 42, w: 41, h: 32 } from uia
unknown:
- whether something covers it: no hit test here
- whether it is drawn: no screenshot in this capture (the pixels source can tell)
- whether its text has ink: no colours from this source
```

An earlier dump in this same run had already launched Notepad pid `42100` (created 2026-12-06 7:41:34 AM) and then crashed before it could close the window. That pid was stopped with `taskkill /PID 42100 /T /F`. `tasklist` afterwards showed no `notepad.exe`.

The dump snapshot has no `frame.origin`. Building a viewer from it draws 43 boxes. The boxes stored in the markup are already relative to the window (`n0` is `0,0,1201,720`, the editor is `6,75,1189,607`).

### D.2 Failing step and the viewer

Spec `tests/notepad-nope.spec.ts` (scratch only): `open the "Notepad" App`, then `click the "Nope" Button in the "Notepad" App` with `timeout: 1500`, then `close the App`. Runner pid `47056`, exit 1, CLI `ms` 4791. Notepad's pid list was empty before and after; the test closed the window. The failure is immediate, not a 1500 ms timeout. First lines of the run record and of `error-context.md`:

```
PbError: nothing matches the "Nope" Button
```

`diagnosis.md`:

```
# notepad nope button

### Needs investigation

- no known cause explains this failure
```

`diagnosis/viewer-Notepad.html` is present (86941 bytes). Run id `20261206-074259-5269`. Copy: `raw/viewer-Notepad.html`.

Opened in Chrome (`channel: 'chrome'`, throwaway profile `C:\pb\gcc\scratch\chrome-viewer`). Playwright again reported `chrome pid 0`. `context.close()` ran, and a command-line search for `chrome-viewer` found none. The page title is `Notepad: the window at the failure`. The stage is `1201×720` and the image is `1201×720` and complete. The page has **0** box elements. The side panel stayed:

```
Click a box.
```

There is no File box to click, so there is no File panel. Screenshot: `raw/viewer-notepad.png`.

The picture is the Notepad window's rectangle (the blue Notepad icon at the top left, a pale green bar `rgb(210,225,205)`, and a white editor `rgb(249,249,249)` at `(600,400)`). It does not contain readable menu labels or title-bar buttons. A pixel scan of the embedded PNG (`raw/viewer-notepad-window.png`, 63800 bytes): in `y 0–40` only 20 of 12020 samples are dark (the icon); in the menu band `y 40–80` dark samples are 0; the editor is flat white. The boxes cannot be checked against File, Edit, the editor, or Minimize / Maximize / Close, because those controls are not painted as glyphs in this bitmap and no boxes were drawn.

Why the boxes are missing: `viewerHtml` treats desktop boxes as screen coordinates and subtracts `frame.origin`. UI Automation markup already stores boxes relative to the window, and `driver.snapshot()` sets `frame.origin` to the window's screen place. A live snapshot through the same driver (pid `12188`, then `driver.close()`) measured:

| | |
| --- | --- |
| viewport | 1201×720 |
| origin | x −1559, y 90 |
| sample boxes | `n0 0,0,1201,720`, editor `6,75,1189,607` |
| boxes drawn | 0 |
| boxes drawn if origin is forced to 0,0 | 43 |

Subtracting (−1559, 90) from a window-relative box puts it outside the 1201×720 stage, and the viewer drops it. The failure HTML matches that result: a picture, and no boxes. Numbers: `raw/d2-origin.json`.

### D.3 Mouse paths

Cursor sampled with `GetCursorPos` every 8 ms (powershell pid `42860`, children `78500` and `41332`). The sampler was stopped with `taskkill /PID 42860 /T /F`. Changes are in `raw/d3-cursor.json`. The cursor started at `(705, 298)` and did not move during the first attempt.

First attempt, runner pid `74488`, CLI `ms` 3474, exit 1. Notepad pid `79824` was stopped by the runner with `taskkill /PID 79824 /T /F`. The menu bar was not in the tree yet (the outline was only the tab strip: listbox, tab "Untitled. Unmodified.", Close Tab, Add New Tab). Message:

```
PbError: nothing matches the "File" Menu item
```

Second attempt, after a 2500 ms settle in the scratch spec. Runner pid `71376`, test `ms` 4446, CLI `ms` 6380, exit 1. The test closed Notepad.

| Step | result | ms |
| --- | --- | --- |
| `open the "Notepad" App` | ok | 1469 |
| `hover over the "File" Menu item` | ok | 59 |
| `hover over the "Edit" Menu item horizontally first` | ok | 43 |
| `hover over the "Text Editor" Textbox vertically first` | failed | 253 |

Failure message:

```
PbError: nothing matches the "Text Editor" Textbox
```

The outline at that failure lists `n2 textbox "Text editor"` (lowercase e), plus File, Edit, View, the editor status texts, and Minimize, Maximize, Close. Name matching in the normal mode is case-sensitive, so `"Text Editor"` does not match `"Text editor"`. The cursor for this attempt: straight to File `(−1528, 148)`, then 46 ms later to Edit `(−1478, 148)`. Same y, x increased by 50. That is along the menu row. Edit is on File's row, so a horizontal-first corner is the Edit point itself; there was no downward leg. The vertical move did not run.

Third attempt, same two menu hovers, then the accessible name `hover over the "Text editor" Textbox vertically first`. Runner pid `65860`, exit 0, CLI `ms` 6139. The test closed Notepad. Cursor, screen pixels:

| t (ms from sampler start) | x | y | what |
| --- | --- | --- | --- |
| 217532 | −1528 | 148 | File. Straight from the previous point (the driver's first hover has no stored mouse position). |
| 217578 | −1478 | 148 | Edit. y stayed 148. Along the row. |
| 217641 | −1478 | 469 | Corner of vertically first: x stayed on Edit, y went down to the editor's row. |
| 217658 | −958 | 469 | Text editor. y stayed 469, x moved across. |

File to Edit went along the row. Edit to the text editor went down first, then across. `tasklist` for `notepad.exe` after this section: no tasks.


## E. Real OS display scaling

NOT RUN: needs Dan's sign-out

## F. Electron (VS Code) and the copy in the same engine

No `Code.exe` was running before this section. Both launches used a throwaway `--user-data-dir` and `--extensions-dir` under `C:\pb\gcc\scratch`. `tasklist` for `Code.exe` after each launch showed no tasks.

### F.1 Graft: spacesOf and mapBox

`node --experimental-strip-types docs/review/grok-casita-retest-2026-12-06/vscode-map.mjs`. Code.exe pid `48096`, DevTools port `49630`, then `driver.close()`. `left` was `[]`. `closedPid` `48096`.

The snapshot has 1110 nodes, 874 of them grafted (`w0…`). `spacesOf`:

| id | kind | prefix | host | toParent |
| --- | --- | --- | --- | --- |
| screen | screen | | | scale 1, dx 0, dy 0 |
| root | window | | | scale 1, dx 352, dy 140 |
| w0 | web | w0 | n13 | scale 1, dx 8, dy 0 |

`mapBox` for grafted node `w0n7` (role `application`), from the window's root space into the page's `w0` space:

- stored box: `{ x: 8, y: 0, w: 1200, h: 800 }`
- page box: `{ x: 0, y: 0, w: 1200, h: 800 }`

The web space's origin inside the window is `(8, 0)`, so the page box drops that offset. Full dump: `raw/vscode-map.json`.

### F.1 Failing step and viewer-Code.html

Scratch spec `tests/vscode-nope.spec.ts`. `data/apps/code.yaml` points `program` at `Code.exe`. A driver factory in that spec (scratch only) adds `--user-data-dir=C:/pb/gcc/scratch/vscode-user`, `--extensions-dir=C:/pb/gcc/scratch/vscode-ext`, `--disable-workspace-trust`, and `--new-window`, and still sets the graft port. Sentence: `click the "Nope" Button in the "Code" App` with `timeout: 1500`, after `open the "Code" App`, then `close the App`.

Runner pid `61972`, exit 1, CLI `ms` 4535. Code's pid list was empty before and after; the test closed the window. Message:

```
PbError: nothing matches the "Nope" Button
```

`diagnosis/viewer-Code.html` is present (22018 bytes). Run id `20261206-075711-1460`. Copy: `raw/viewer-Code.html`.

The failure outline is four lines: Minimize, Maximize, Close, and `n13 textbox` whose value starts `vscode-file://vscode-app/c:/Users/Admin/AppData/Local/Progra`. No grafted `w0` nodes. The graft in F.1 needed a wait; this failure snapshot was taken as soon as the missing button failed, before those nodes were in the tree.

Opened in Chrome (same throwaway profile, `chrome pid 0`, `context.close()`, then no `chrome-viewer` process). Title `Code: the window at the failure`. Stage and image `1216×808`. 11 boxes, all UIA, none with a `w` ref. They are shifted by the window origin. The webview textbox is drawn at `left:-344px; top:-140px; width:1200px; height:800px`. That is the window-relative box `(8, 0, 1200×800)` minus the screen origin `(352, 140)` measured in F.1. The picture is the VS Code window (activity bar, sidebar, empty editor, status bar "No Problems"). The orange box's right and bottom edges cut through the middle of that picture. They do not sit on the editor, the activity bar, or the window frame. Grafted web nodes have no boxes in this viewer, so none of them sit on the editor.

Clicking a box set the panel to:

```
n15  group ""
level: visible
states: none
```

Screenshot: `raw/viewer-code.png`.

### F.2 Copy tests

`node --test src/driver-browser/copy.e2e.ts`. Parent pid `73560`, test process pid `14280`, exit 0. Duration `2955.0304` ms.

| # | name | duration |
| --- | --- | --- |
| ok 1 | the complete copy: closed shadow roots, a cross-origin frame, typed values, no scripts, secrets masked (G37) | 365.7535 ms |
| ok 2 | recipes: light skips the accessibility names; agent keeps a picture (K5) | 509.4868 ms |
| ok 3 | views of the copy: the browser it was drawn in, other sizes, one component (call 13, 14) | 1502.6119 ms |

`# tests 3`, `# pass 3`, `# fail 0`.

### F.3 data-pb attributes

During part C the same throwaway Chrome opened the cover `diagnosis/copy.html`. The `<html>` element read `data-pb-engine="chromium"`, `data-pb-version="157.0.8103.78"`, `data-pb-viewport="1280x720"`.


## G. Recipes and budgets

`node --experimental-strip-types docs/review/grok-casita-retest-2026-12-06/recipe-time.mjs`. Pid `56716`, exit 0. The page is 20,000 rows, each with a `Go` button. `BrowserDriver.snapshot` on that page, one browser:

| recipe | hits | budget | run 1 | run 2 | run 3 | picture |
| --- | --- | --- | --- | --- | --- | --- |
| light | 300 | none | 13036 ms | | | no |
| agent | 4000 | none | 1611 ms | | | yes |
| step | 2000 | 800 ms | 1333 ms | 1341 ms | 1358 ms | no |
| big-page | 500 | 1500 ms | 1295 ms | 1361 ms | 1291 ms | no |
| failure | 4000 | none | 1480 ms | 1430 ms | 1488 ms | yes |

Light ran first and took 13036 ms. Every `step` capture was over its 800 ms budget. Every `big-page` capture was under its 1500 ms budget. `failure` has no `budgetMs`. Each snapshot's HTML was 7,421,372 characters. Numbers: `raw/recipe-time.json`.

Ten steps, scratch spec `tests/big-page.spec.ts`, same page served on `127.0.0.1`. Sentences: `go to` the page, then `click the 100th "Go" Button` through `click the 1000th "Go" Button`.

A first run (runner pid `51568`, test timeout 180000 ms) passed the 100th through the 700th and timed out on the 800th at test `ms` 186561. Message: `Test timeout of 180000ms exceeded.; in "click the 800th \"Go\" Button"`. Its 28 events had no budget line (`raw/big-page-events.jsonl`).

The rerun raised the scratch test's timeout to 360000 ms. Runner pid `65276`, exit 0, CLI `ms` 236059, test `ms` 233956.

| step | ms | ok |
| --- | --- | --- |
| go to the page | 1393 | yes |
| click the 100th "Go" Button | 33772 | yes |
| click the 200th "Go" Button | 22067 | yes |
| click the 300th "Go" Button | 22540 | yes |
| click the 400th "Go" Button | 22011 | yes |
| click the 500th "Go" Button | 22365 | yes |
| click the 600th "Go" Button | 22164 | yes |
| click the 700th "Go" Button | 21781 | yes |
| click the 800th "Go" Button | 22051 | yes |
| click the 900th "Go" Button | 21562 | yes |
| click the 1000th "Go" Button | 22111 | yes |

The run log is `.playblocks-events/364a970a30c78b5af855-eb24e1bf897e5da94c34-0.jsonl` (34 events, copy `raw/big-page-events-2.jsonl`). It has a plan, a save, and a phrase for the navigation and for each click. It has no line `the page's capture took N ms, over the step budget of 800 ms: the next steps use the big-page recipe`. These clicks resolve with a Playwright locator (`getByRole('button', { name: Go }).nth(...)`) and do not call `pageCapture`, which is the function that writes that line. A direct `step` capture of this page, above, took 1333–1358 ms, over 800 ms.


## H. Agents on Windows

The extra page was served at `http://127.0.0.1:57992/` with `/fw/` mapped to `C:\pb\gcc\scratch\fw\node_modules` (Bootstrap's CSS answers there). CLI: `node dist\cli\bin.js`. Each call is its own process. The session host those calls shared was pid `82412`. `host stop` reported `{"stopped":82412,"graceful":true}`.

`session start http://127.0.0.1:57992/ --width 1280 --height 720`, pid `26216`, exit 0, `ms` 259:

```
{"ok":true,"op":"session.start","ms":259,"items":[{"session":"s1","url":"http://127.0.0.1:57992/"}]}
```

`variants`, pid `45136`, exit 0, `ms` 7:

```
{"ok":true,"op":"variants","ms":7,"items":[{"conditions":[],"variants":[]}]}
```

`variants --try`, pid `82844`, exit 0, `ms` 141:

```
{"ok":true,"op":"variants","ms":141,"items":[{"conditions":[],"variants":[],"tried":[]}]}
```

The extra page declared no variants the reader returned. `--try` applied nothing.

`resize 600 900`, pid `1848`, exit 0, `ms` 3:

```
{"ok":true,"op":"resize","ms":3,"items":[{"session":"s1","viewport":{"width":600,"height":900}}]}
```

`device phone`, pid `24748`, exit 0, `ms` 98:

```
{"ok":true,"op":"device","ms":98,"items":[{"session":"s1","device":"Pixel 7","viewport":{"width":412,"height":839}}]}
```

`device desktop`, pid `22376`, exit 0, `ms` 99:

```
{"ok":true,"op":"device","ms":99,"items":[{"session":"s1","device":"desktop","viewport":{"width":1280,"height":800}}]}
```

`snap`, pid `50768`, exit 0, `ms` 19. First lines:

```
{"ok":true,"op":"snap","ms":19,"items":[{"url":"http://127.0.0.1:57992/","title":"Extra visibility cases","file":".playblocks\\snapshots\\s1-1.json","visible":77,"reachable":6},"# Extra visibility cases","n6 heading \"Extra visibility cases\"","n15 button \"W03 in SVG foreignObject\"","n22 text \"Sticky header\"","n24 button \"W05 under sticky header\" ~dismiss n22","n30 button \"W07 fixed in on-screen transform\"","n32 dialog [open]","# dialog","n33 button \"W08 in dialog shown with show()\"",
```

`snapshot viewer` on that file, pid `9172`, exit 0, `ms` 132:

```
{"ok":true,"op":"snapshot.viewer","ms":132,"items":[{"file":"C:\\pb\\gcc\\scratch\\agent\\.playblocks\\snapshots\\viewer.html","picture":false}]}
```

The stored snapshot has no picture, so the viewer says `picture: false`.

`session stop --all`, exit 0, `ms` 144: `{"stopped":1}`. `host stop`, exit 0, `ms` 118: `{"stopped":82412,"graceful":true}`. Heads: `raw/session-h.json`.


## Cleanup

Scratch is deleted. A process scan after the delete found no Notepad, VS Code, Chrome viewer, Playwright, session host, or Node process this run started. The orchestrator was left running.

Junctions were removed first with `cmd /c rmdir` and no `/S`, so the delete could not follow them into the repo:

- `C:\pb\gcc\scratch\fail\node_modules\@playwright\test` → `C:\pb\gcc\retest\repo\node_modules\@playwright\test`
- `C:\pb\gcc\scratch\fail\node_modules\playblocks` → `C:\pb\gcc\retest\repo`

Both were gone before `C:\pb\gcc\scratch` was removed (frameworks, the fail project, desktop dumps, the throwaway Chrome profile, the agent session, and the helper scripts). After the delete, `C:\pb\gcc\scratch` does not exist. These repo files still exist: `package.json`, `src\steps\explain.e2e.ts`, `src\driver-windows\driver.ts`, and `node_modules\@playwright\test\package.json`.

Closed by pid, each one started in this run:

| What | pid | How it ended |
| --- | --- | --- |
| Notepad left by the first dump | 42100 | `taskkill /PID 42100 /T /F` |
| Notepad from the first hover | 79824 | `taskkill /PID 79824 /T /F` (the hover runner) |
| Cursor sampler | 42860 | `taskkill /PID 42860 /T /F` (children 78500 and 41332) |
| Notepad from the live origin probe | 12188 | `driver.close()` |
| VS Code from the graft map | 48096 | `driver.close()` (`left` was `[]`) |
| Session host | 82412 | `playblocks host stop` → `{"stopped":82412,"graceful":true}` |

The test runners closed their own windows: Notepad after the nope run (runner 47056) and after the later hovers (71376, 65860); VS Code after the nope run (runner 61972). `tasklist` for `notepad.exe` and `Code.exe` is empty.

Chrome viewers (cover, Notepad, VS Code) reported `chrome pid 0`. Each one was closed with `context.close()`. A command-line search for `chrome-viewer` found none after each close, and none after this cleanup.

These processes exited on their own. None was killed by image name:

- Torture scripts: 13652, 34520, 30364 (part A) and 47192, 41328, 56656 (part B). Each script closes its browser in `finally`. All exit 0.
- Explain regression: 43028, exit 0. Fail project: 55820, exit 1. Tab-reveal rerun: 11740, exit 1.
- Desktop dump: 36216, exit 0.
- Copy e2e parent 73560 and test process 14280, exit 0.
- Recipe timer: 56716, exit 0. Big-page runners: 51568 (timed out, exit non-zero; child warning pid 39760) and 65276 (exit 0).
- Agent CLI calls: 26216, 45136, 82844, 1848, 24748, 22376, 50768, 9172. `session stop --all` reported `{"stopped":1}`.

Left running on purpose: powershell pid 27392, parent 34772, command line `C:\pb\gcc\retest\run.ps1 run1`. That is the orchestrator for this session. It was not started as a test process and was not stopped. Dan's Chrome was not touched.
