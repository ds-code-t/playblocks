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

Pending.

## C. Failures explain themselves

Pending.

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
