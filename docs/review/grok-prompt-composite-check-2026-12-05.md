# Grok prompt: functional check of the new composite (2026-12-05)

Copy everything below the line into Grok.

---

You are checking a new build of PlayBlocks' composite snapshot, on the Casita Windows PC. The repo is `ds-code-t/playblocks`, branch `main`. Pull the latest `main` first and write down the commit you tested.

**What changed** (read `CHANGELOG.md` "Unreleased", and `docs/design.md`, "The composite from a clean sheet"):
- Human levels follow the real visibility rules, with reasons ("display none", "transparent", "off the page").
- Multi-step reveals: scroll, expand, open, select a tab, hover.
- Every source's claims are kept, and there is an evidence view (`playblocks snapshot evidence <file> <ref>`, and `evidence <element>` in agent sessions).
- Spaces (`spacesOf`, `mapBox`), the source contract (`pickSources`), and recipes (setting `composite`).
- The complete offline copy, and a failed test keeping `diagnosis/copy.html` and `diagnosis/snapshot.json` (setting `failureCopy`, on by default).

**Rules**
- Change no PlayBlocks code. Write your report and any test files only under `docs/review/` on a new branch, and open a pull request. Do not merge it.
- Report exact numbers and exact output. Label anything you infer as an inference. Mark anything you could not run as NOT RUN, with the reason.
- Leave the machine as you found it: close what you open, and delete your scratch folders.

## 1. The torture test, on Windows

1. `npm ci`, then install React, Vue and Angular into a scratch folder: `npm i --prefix C:\pb\scratch\fw react@18 react-dom@18 vue@3 @angular/core@19 @angular/common@19 @angular/compiler@19 @angular/platform-browser@19 rxjs tslib`.
2. Run `node scripts/visibility-torture.mjs` with `FW` set to that folder's `node_modules`. Run it with `ENGINE` set to chromium, firefox and webkit. On Linux the result was 62 of 62 in all three; report yours, with every WRONG row.
3. Then run it at 125% and 150% display scaling, and with the browser window at 1366x768 and 1920x1080 (change the viewport in the script's `newPage` call, in a copy under `docs/review/`). Report which rows change.

## 2. Break the visibility rules

Write at least 15 new cases the page does not have yet, in a copy of `scripts/fixtures/visibility/index.html` under `docs/review/`. Each case is a button whose `data-expect` says what a sighted person at that size can do: visible, hidden, absent, or steps joined by `+` (scroll, expand, open, tab, hover, dismiss).

Aim for the hard ones:
- `mix-blend-mode` and `filter: opacity(0)`;
- SVG `<foreignObject>`;
- elements under a sticky header;
- `position: fixed` inside a transformed parent;
- a `<dialog>` opened with `show()`, not `showModal()`;
- popovers;
- a `contain: paint` box;
- `zoom`;
- right-to-left pages;
- a Material or Bootstrap dropdown and tabs (from npm);
- virtual lists that only draw what is in view;
- text the same colour as an image background.

Report each case's expected and actual result, and whether the reveal made the element visible.

## 3. Failures explain themselves

In a scratch project (`npx playblocks init`, or the `examples/consumer` project), write five failing tests:
- an element under a cover;
- an element in a closed tab;
- an element with opacity 0.01;
- a typo in a name;
- a cross-origin iframe with a typed value and a password field.

For each failed test, report:
- the failure message;
- whether `diagnosis/copy.html` exists, opens offline in Chrome without scripts, and shows the typed value but never the password;
- the frame and shadow-root counts in `diagnosis.md`;
- the output of `playblocks snapshot evidence diagnosis/snapshot.json <ref>` for the element the failure names;
- how long the copy took.

Then set `failureCopy: 'off'` and confirm that nothing is kept.

## 4. Agents and recipes

- **Agent sessions:** start one (`playblocks session start <url>`), then run `evidence` on a visible element, a hidden one and a reachable one. Report the output.
- **Recipes:** run one step under `settings({ composite: 'light' })` and one under `'agent'`. Report the capture time of each, from the step log or by timing `BrowserDriver.snapshot(RECIPES.x)` in a script under `docs/review/`. Use a page with 20,000 rows.

## 5. Desktop

- **Native app:** with Notepad open, capture its composite (`node scripts/composite-dump.ts --desktop notepad.exe --out <scratch>`). Load it with `new Snapshot(...)` in a short script and report what `evidence()` says for the text editor and for a menu item. Report what "can't tell yet" lists.
- **Embedded web content:** if an Electron or WebView2 app is installed (for example Teams, VS Code or the new Outlook), launch it through PlayBlocks' desktop driver with the graft. Then report `spacesOf()` for the snapshot, and check that `mapBox` maps one web element's box back to the page's own units. If no such app is installed, write NOT RUN.

## 6. Judgment calls

Read `docs/review/judgment-calls-clean-sheet.md` (17 calls). For each, say whether your results support it, contradict it, or do not touch it, with the evidence.

## Report

Write `docs/review/grok-composite-check-2026-12.md` with:
- a short answer first: what holds, what breaks, and the three most important problems;
- then one section per part above.

Put any harness code and raw results under `docs/review/grok-composite-check-2026-12/`.
