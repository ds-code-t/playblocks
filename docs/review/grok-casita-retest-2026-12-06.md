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

Pending.

## E. Real OS display scaling

NOT RUN: needs Dan's sign-out

## F. Electron (VS Code) and the copy in the same engine

Pending.

## G. Recipes and budgets

Pending.

## H. Agents on Windows

Pending.

## Cleanup

Pending. Scratch and the processes started for later parts are still in use. Part A's three Node processes (pids 13652, 34520, 30364) exited 0, and each script closes its browser in `finally`.
