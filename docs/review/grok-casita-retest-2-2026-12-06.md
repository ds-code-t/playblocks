# Grok: Casita retest, round 3 (2026-12-06)

Tested commit: `7579d526c57def512938570af84104a917bdead8` ("Fix every issue from Grok's Casita retest", short `7579d52`).

Branch: `review/grok-casita-retest-2-2026-12-06`, created from `origin/main` at that commit. No PlayBlocks source was edited. Times are MST (UTC-7). Machine clock matches that zone.

Harness and raw output: `docs/review/grok-casita-retest-2-2026-12-06/`. Scratch for this run: `C:\pb\gcc\scratch` (deleted at the end; this clone stays).

Parts 2, 3, and 4 are filled in later commits on this branch. Part 5 is a second pass and is not this run.

## Set-up

Set-up step 1 was already done. `HEAD` is `7579d526c57def512938570af84104a917bdead8`. This run did not checkout, switch, merge, or pull.

`npm ci` exited 0 in 4.25 s.

```
npm warn EBADENGINE Unsupported engine {
npm warn EBADENGINE   package: 'lighthouse@13.7.0',
npm warn EBADENGINE   required: { node: '>=22.19' },
npm warn EBADENGINE   current: { node: 'v22.18.0', npm: '11.4.2' }
npm warn EBADENGINE }
added 205 packages, and audited 206 packages in 4s
1 critical severity vulnerability
```

`npm audit fix` was not run. `npm run build` exited 0 in 5.80 s (no `tsc` error). `npx playwright install chromium` exited 0 in 1.35 s. Its log was only the `NO_COLOR` warning below; Chromium was already cached. `git status --short` after those three commands was empty.

Every Node process in this session prints this warning. It comes from the process environment (`NO_COLOR` and `FORCE_COLOR` are both set), not from PlayBlocks:

```
Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
```

Node v22.18.0, npm 11.4.2, Playwright 1.65.2. Frameworks installed with `npm i --prefix C:\pb\gcc\scratch\fw` (37 packages). `FW=C:\pb\gcc\scratch\fw\node_modules`.

## 0. Nothing that held broke

### 0.1 Visibility torture

Command, from the repo, Chromium only: `set FW=C:\pb\gcc\scratch\fw\node_modules` then `node scripts\visibility-torture.mjs`. Exit 0. Wall clock 23.76 s. Node pid 41352 (exited). The start line printed `Sun 12/06/2026 10:15:38.40`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| tally | `exact 74, level only 0, wrong 0 of 74` | `exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25` | matches |
| live state | `live state right 5 of 5` | `live state right 5 of 5` | matches |

Capture line:

```
capture 26 ms; angular: ok; page errors: none
```

### 0.2 The three e2e files

Command: `node --test src/steps/explain.e2e.ts src/steps/bigpage.e2e.ts src/driver-browser/copy.e2e.ts`. Exit 0. Wall clock 36.71 s. Log: `raw/part0/e2e.out`. This run overlapped the part 1 fail project, so the big-page time below is not a quiet-machine number. It still passed that file's own assert (ten clicks under 100 s).

| # | Test | duration_ms | Node pid | Expected | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | the complete copy (G37) | 452.5459 | 26912 | ok | matches |
| 2 | recipes light/agent (K5) | 532.2977 | 26912 | ok | matches |
| 3 | views of the copy | 1209.8567 | 26912 | ok | matches |
| 4 | a big page | 35765.8465 | 46552 | ok | matches |
| 5 | failures explain themselves | 23727.7683 | 56124 | ok | matches |

Summary lines:

```
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 36426.6132
```

Expected: every test ok. matches.

## 1. The closed tab's fix reaches the record

Fail project: `C:\pb\gcc\scratch\proj` (junction `node_modules/playblocks` to this repo, junction `node_modules/@playwright/test` to this repo's Playwright). Spec `tests/explain.spec.ts` is the six tests from `src/steps/explain.e2e.ts`, with the two password literals built from string halves. `diagnosis: 'off'`.

Run 1, no `--stream`: `node dist/cli/bin.js test explain.spec.ts` from that project. Node pid 80680, exit 1, CLI `ms` 23039. Folder `playblocks-results/20261206-101648-65c9` (10:16:48). Envelope: `6 failed, 0 passed`. Log: `raw/part1/fail.out`.

Run 2, `--stream`, so Playwright's list reporter is in the stdout: node pid 29424, exit 1, CLI `ms` 22431 (about 10:22). Log: `raw/part1/fail-stream.out`. Same six failures.

### Element in a closed tab

Run 1 record `element-in-a-closed-tab-31ed75df-r0`. Test 607 ms. The one step, 269 ms, failed: `click the "Inside tab" Button, then ensure the "Inside tab" Button has text "nope"`.

`errors[0].msg` is two lines. There is no third or fourth line.

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })
```

Search for `settings({ reveal: { select: true } })`:

| Place | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `record.json` `errors[0].msg` | a line starting `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })` | that line, the second line of the message (`raw/part1/closed-tab-record.json`) | matches |
| `error-context.md` | the same line | the same line under Error details (`raw/part1/closed-tab-error-context.md`, and the same text in the streamed run) | matches |
| Playwright list reporter (`playblocks test --stream`) | the same line | `raw/part1/fail-stream.out` line 105, under `element in a closed tab` | matches |
| playblocks JSON envelope `err.msg` (the only stdout when stdout is not a terminal) | the same line, if this envelope is counted as the runner output | the closed-tab piece is only `PbError: the element is not shown yet: a person would first click the "Two" Tab; in "click the "Inside tab" Button, ..."`. `failureText` keeps the first line. The string `settings({ reveal: { select: true } })` is absent from `raw/part1/fail.out` and from the envelope at the end of `fail-stream.out` | MISMATCH |

The full Playwright report `raw/part1/last-run.json` (the file the envelope names) stores the two-line message on `error.message`, including the Fix line.

### Cover, opacity, typo

First lines of `errors[0].msg` from run 1. Same text is in each `error-context.md`.

Element under a cover. Test 2962 ms, step 2599 ms. First three lines, same as the previous round:

```
TimeoutError: locator.click: Timeout 2000ms exceeded.
The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first
Call log:
```

No `Fix:` line. The composite sentence is the explanation. matches the previous round.

Element with opacity 0.01. Test 2633 ms, step 2119 ms. The message is two lines:

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
Fix: wait for it to fade in, or act in full mode if the test means the hidden element
```

The first line matches the previous round. The previous round's record was that one line only. This record has the Fix line. matches the expectation that an error with a fix carries a `Fix:` line.

Typo in a name. Test 3116 ms, step 2796 ms. First three lines:

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Savee\s*$/u, includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":false,"letters":false,"cs":true},"self":true}').or(getByRole('button', { includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":true,"letters":false,"cs":true},"self":true}')).locator('pb={"op":"operand","o":{"k":"css","v":"*"},"self":true}').first()
```

No `Fix:` line. Later in the same message: `Did you mean "Save"? Nothing on the page is named "Savee".` That suggestion is also in the JSON envelope, because `failureText` keeps a `Did you mean` line. matches the previous shape (a suggestion, not a `Fix:` prefix).

## 2. The desktop viewer and the graft

Not recorded yet. Filled in a later commit on this branch.

## 3. Desktop finds wait for the window

Not recorded yet. Filled in a later commit on this branch.

## 4. The big page

Not recorded yet. Filled in a later commit on this branch.

## 5. Real OS display scaling

Run as a second pass after this report (see the section appended below).
