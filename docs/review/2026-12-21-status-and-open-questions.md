# Status and open questions

Chat `lead-1221`, 2026-12-21. A review of everything planned and not done, checked against the code and `git log` on main at `10a00f4`, then one roadmap to the end. Nothing in `docs/plan.md` or `docs/open-items.md` changes until Dan locks it.

## Where things stand

- **Done:** roadmap phases 0 to 6 and 8 (6d is built only if a real site needs it); frame reads; the setting `timeline` with its pin and links.
- **In progress:** nothing. Two chats are marked active and are stale: `review-pass-1219` (since 2026-12-19 06:32 UTC), which holds `build-labels-everywhere`, with nothing of it on main, and `playblocks-bot` (since 2026-12-15).
- **Next:** wave 1 of the roadmap below (R2, R3, R4, R8), which waits on no answer; its prompts are given to Dan.
- **Held (Dan, 2026-12-21 08:38), not locked:** the answer recommended for each of Q1 to Q15 below, each a default a project can override.
- **Waiting on Dan:** whether to lock those answers into `docs/plan.md` and `docs/open-items.md`.

## How it was checked

A fresh clone of main at `10a00f4`. `npm run backbone`: no change (149 templates, 436 words, no conflict). `npx tsc --noEmit -p .`: clean. `npm run check`: passes (5 min 48 s; lint 0 errors, 212 warnings). The e2e suite was not run: where a bug depends on one, the code was read and the line says so.

## 1. Status by roadmap phase

The roadmap is `docs/review/2026-12-18-build-roadmap.md`.

| Phase | Status | Seen on main | What is left |
| --- | --- | --- | --- |
| 0 Clear the ground | Built; its second pass is not clean | `docs/review/2026-12-19-phase-0-second-pass.md` | The build labels outside `.ts` and `.js` comments (Dan by voice, 2026-12-18 23:30: erase them all and widen the rule): still there, for example "Phase 29" in `src/workbench/site/style.css`, "(G131)" in `src/agent/ops.ts`, "(batch 10)" in `src/element-types/catalog.ts`, "held by Dan on 2026-12-12" in `guide/workbench.md`, "Phase 64" in `src/driver-linux/helper.py`; the claim for it is stale. Then the second pass again |
| 1 Every word says its facts once | Built | tags and `needs` in `src/backbone/definitions.ts`, `src/element-types/states.ts` | Second pass |
| 2a Settings table | Built | `src/settings/table.ts` | Second pass |
| 2b Kinds | Built | `defineKind` | Second pass |
| 2c Table of structures | Built | `src/workbench/structures.ts` | Second pass; the fact "runs again each pass" on a row, so `src/workbench/site/look.js` leaves `BLOCK_LISTS_TO_MOVE` |
| 2d The Workbench's lists | Built | kinds `block`, `style`, `command`; colours in the style sheet | Second pass; colour roles for the word kinds, so `src/workbench/site/sentence.js` leaves `COLOURS_TO_MOVE` |
| 3a to 3e One reader | Built | `src/spec-steps`, `src/template/reference.ts`; no `src/describe` | Second passes (3e has four) |
| 4a to 4d Capture from outside | Built | `src/driver-browser/shot.ts`, `src/watch`, the level, `canvasText` | Second passes; two steps of 4c's pass are obsolete (C8) |
| 5a to 5c One stored tree | Built | `src/snapshot/frames.ts`, `alike.ts`, `changes.ts` | Second passes (5c has four) |
| 6a to 6c One runner | Built | `src/steps/doers.ts`, `loop.ts`, `finder.ts`, `src/backbone/write.ts` | Second passes; the mode words are a table beside the grammar (C19, call 18) |
| 6d Browser from outside only | Not started, by design | | Only if a real site needs it (roadmap call 11) |
| 7 Views as components | Not started | `flip.json` still read in `src/records/evidence.ts` and `src/dashboard/site/flip.js`; picture mode names elements in `src/workbench/site/picture.js` | All of it; the glance (plan step 3) and the flip book reading frames wait on it, and no step of the plan schedules it (C22) |
| 8 Writing the program can write | Built | `src/registry/groups.ts`, `src/cli/toolsguide.ts`, `src/cli/grammarguide.ts`, `src/workbench/gallery.ts` | Second passes; the gallery's look is Dan's |

## 2. Status by plan step

| Step of `docs/plan.md` | Status | Evidence |
| --- | --- | --- |
| Frame reads: a check's read measured; a page's checks and finding read the frame; a still page's read kept | Built | `src/steps/seen.ts`, `src/steps/finder.ts`, `src/steps/capture.ts`; research section 10 |
| 1. The run timeline: the setting, its parts, the pin, links, Workbench `dense`, agents' `--profile` | Built | `57cc1a8`; `timelineOf` in `src/settings/table.ts` |
| 1. The light bell's cost on four spinner pages | Not started | The bell measured in `ca15982` (research section 11) is the heavy one, the live picture |
| 1. The light bell, the heavy bell as a part, the toast bug | Not started | No bell in `src/steps/capture.ts` or `src/steps/watching.ts`; `timeline` has no bell part |
| 1. `onFailure`'s cost on passing tests, then plain runs `onFailure` | Not started, and in conflict (C1) | `onFailure` sets `diagnosis: 'full'`, which records the screen at full size on every test |
| 1. A Workbench run of several tests `light` | Not started | `src/workbench/site/app.js` makes every Workbench run `dense` |
| 1. The budget per step on a remote run | Not started | |
| 1. The flip book reading frames | Waits on phase 7 | |
| 2. What an agent pays for a whole task, level 1 | Not started | `scripts/agent-metrics.ts` measures single calls and one form task; no five tasks, no ways of seeing |
| 3. The agent's glance | Blocked | Waits on phase 7 (`a6d35d4`) and on step 2's numbers |

## 3. The board

- **Chats:** every chat has ended but `review-pass-1219` (status active, last seen 2026-12-19 06:32 UTC) and `playblocks-bot` (status active, last seen 2026-12-15 17:02 UTC), both stale; this chat, `lead-1221`, is active.
- **Claims:** one, `build-labels-everywhere`, held by `review-pass-1219` since 2026-12-19 06:32 UTC. Its message said labels would be reworded across many files and the widened rule in `scripts/leftover-labels.ts` would land last. None of it is on main: that file last changed in `aff4c55`, before the claim, and every label the second pass listed is still there. It is stale and may be taken over by the board's rule.
- **Said but not shown on main:** only that claim. `build-frame-1223` said the branch `build-frame-finding` is merged and can go: its work is on main as `dc88f96`, `fb5e997` and `44efe49`, rebased, and the branch is still on origin.
- **Branches on origin besides main:** `build-frame-finding`, `lane-c-2c`, `wip/build-a-1219-phase-1`, `win-helper`, and early-December `research/*` and `review/*` branches. None is an ancestor of main. Deleting them is Dan's call.
- **Names:** `build-b-1221`, `build-frame-1222` to `1224` and `build-timeline-1221` all ran on 2026-12-20; a name carrying a later date is part of why the phases are hard to follow. A chat's name should carry the day it runs.

## 4. Conflicts

Each with the two places that disagree.

- **C1. `onFailure` by default against the light bell.** "Locked, to build: the run timeline" makes plain runs `onFailure`, and the same lock keeps `light` very light and makes the live picture opt-in because it costs about a quarter of a core per animating page. In the code, `onFailure` sets `timeline.diagnosis` to `full` (`src/settings/table.ts`), and `full` starts the failure recording's screen, the live picture at full size and Chrome's rate (`src/steps/recording.ts`; "Bugs" measures 3.8 MB a second at 1280 by 800), plus Chrome's trace, on every test. So `onFailure` on every plain run costs more than the heavy bell Dan made opt-in. Q1.
- **C2. What `the` means.** `src/backbone/definitions.ts` and the frame reads build (`b080650`, its judgment call 9): `the` is the one meant, two that fit stop the step, `a` takes the first. Held call 49 (`docs/review/2026-12-18-held-calls.md`): `the` takes the first that fits, `a` goes; held call 77 rests on that. Q2.
- **C3. `hidden` when nothing is found.** The phase 1 judgment call "The presence states keep the runner's reading": `hidden` passes when nothing is found. The phase 6b step 4 judgment call, built: `hidden` and `invisible` with nothing found fail. Playwright's `toBeHidden` passes on a missing element. Q3.
- **C4. Which held calls are built.** "Held by Dan, 2026-12-18, not locked" in `docs/open-items.md`: locked so far 7, 55 and 83, and nothing else of the list is built. `docs/plan.md` lets a build take Dan's held answer, and the judgment calls cite as built held calls 9, 10, 11, 12, 21, 25, 54, 56, 57, 58, 61, 63, 66 to 69, 72, 73, 76 and 82. Q5.
- **C5. A custom step's form.** Held call 20: one word (`do` stands in) and the step's name in quotes. Held call 87: `'( … )'` with each slot in parentheses and no keyword. Q15.
- **C6. Where a plain save goes.** Held call 13: to the test. Held call 84, marked settled: to the root of the current flow. 84 is the later answer. Q5.
- **C7. The value types' root.** Held call 30 leaves its name to Dan; held calls 88 and 89 name it `data`, and phase 1 built it so. Q5.
- **C8. The second pass of phase 4c.** Its step 1 names a guard in `BROWSER_WAYS`, which phase 6a deleted; its step 2 expects `click` to fail at the level `isolated`, while phase 6b step 4 made `isolated` what a step needs. A pass run as written fails on correct code.
- **C9. The second pass of phase 0.** Its step 2 reads a big page "locked too"; phase 4c removed the lock (`passiveLock` is in no file).
- **C10. The pin.** The phase 4c judgment call "No pin (held call 63 is held)"; the timeline's judgment call "A general pin", built.
- **C11. The level a browser phrase needs.** The phase 4c and 6a judgment calls: a phrase that names a thing needs `page`. Phase 6b step 4, built: the steps' default level is `isolated`.
- **C12. `AGENTS.md` and the code.** `AGENTS.md` says "`session start --dense` reads locals at an uncaught error"; the timeline build removed `--dense` (`session.start --profile` takes its place). `AGENTS.md` wins where documents disagree, so it misleads every chat. It also says "no pipes", which names a removed form. Q10.
- **C13. "Tier" and "level".** `AGENTS.md` principle 19 says "tier" throughout; held call 82, phase 4c and `AGENTS.md`'s own "Operation tagging" say level (and input). Q10.
- **C14. No archive.** `AGENTS.md`: no review or research archive and no judgment-call log. `docs/review` holds 14 pages with this one, and `docs/open-items.md` holds 60 groups of judgment calls (149 KB of its 235 KB). Roadmap call 23 is open. Q6 and Q10.
- **C15. How rich default capture is.** `docs/principles.md`: "Default capture is as rich as a per-step time budget allows". The timeline lock: `light` is very light and plain runs keep a passing test's extras only in memory. Q1 settles which; the principle is then rewritten.
- **C16. A principle edited by a build.** The phase 6b step 4 judgment call rewrote the line on live pages in `docs/principles.md` ("for Dan to read"). Nobody has read it.
- **C17. The view a test opens in.** The judgment call on the look of the steps, built (`src/workbench/site/look.js`): Text, a preference. Held call 3: blocks by default. The code's "Text" is a style of the blocks, which held call 6 calls "blocks at rest"; held call 6 keeps "Text view" for the stored file. Q11.
- **C18. The ledger.** `docs/principles.md`: "the ledger is the store tests may read and write". Phase 3a deleted the ledger's sentences, the open item asks why a test's steps would read it, and held call 75 makes reading it explicit by a reference.
- **C19. The mode words.** `IF_IT_FAILS` in `src/steps/modes.ts` lists `ensure`, `verify` and `try` beside the grammar's own words: a second copy (principle 25) that a project cannot extend (principle 22). Roadmap call 18. Q7.
- **C20. One shared utility.** An edit distance is written five times (`src/steps/run.ts`, `src/steps/bind.ts`, `src/backbone/language.ts`, `src/registry/registry.ts`, `src/lexicon/forms.ts`); `AGENTS.md` asks for one shared utility. Not in the open items.
- **C21. `docs/plan.md` against itself and `AGENTS.md`.** It keeps the finished lane table (`AGENTS.md`: a finished phase is deleted from the plan), points to "the two research sessions below", which are not there, and its "Left for Dan" names four of the eleven items under "Waits on Dan: decisions".
- **C22. The glance and phase 7.** Plan step 3 builds the glance as phase 7's Outline and Changes, and no step of the plan schedules phase 7.

## 5. Stale, duplicated or already resolved

- **Waits on research, "One name, one meaning":** the research is done (roadmap finding 11), held calls 40 and 82 answer it, and 82 is built (phase 3e). It is a decision to lock or strike, not research.
- **Bugs, S55** is listed twice (the line on `loadApp` and the line under "E2e files that fail on main").
- **Bugs, "Five browser e2e tests fail with `no grammar is loaded`":** `92afe2b` made `driver.e2e.ts`, `outside.e2e.ts` and `oopif.e2e.ts` load the steps module; `shot.e2e.ts` does not. Partly resolved, not updated.
- **Bugs, "The failure recording at `full`":** true, and now part of C1.
- **The phase 0 second pass's findings:** finding 2 (`Element` and the hint) is answered by phase 1 ("Element is judged like any type"); finding 3 (a bordered frame) by phase 4a ("A frame's border"); finding 4's wrong advice for a pipe is gone from the template module, while `AGENTS.md` still says "no pipes"; finding 6 (`tryThis`, the hint kind `spelling`) is still open (Q9). "Seen on the way": the five edit distances (C20) and the pointer to a "Composite rebuild" section of `docs/plan.md` in `scripts/composite-dump.ts` and `scripts/composite-metrics.ts` are in no open item.
- **Judgment calls whose text later builds overtook:** phase 1 on the presence states (C3), 3b "The one runner settles it (phase 6)", 4c "No pin" (C10), 4c and 6a on the level (C11), 6a "until their doers (6b)", 6b step 2 "the checks become doers with step 4". `exists`, `none` and `count` are stated in three groups (6a step 3, 6b step 4 twice).
- **Waiting on something that is done:** the placeholders talk waited "after phase 1" (call 26), and phase 1 is built; the sentence script's colours wait on colour roles for the word kinds, which phase 2d's roles now allow; `look.js` waits on a fact for a row of the table of structures, which phase 2c built.
- **Roadmap calls still open:** 18 (a project's own mode word), 23 (the review folder), 25 (business entities), 26 (placeholders). Every other call is answered by a held call or built.
- **Not reproduced:** "Saving after an edit in a test gave a grammar error" has no steps to follow (Q14).

## 6. Questions only Dan can answer

Most blocking first. Each with the answer I would give.

1. **Q1. What does `onFailure` keep of the screen?** It blocks the light bell and the default (plan step 1). *Mine: the ring keeps the light bell's small pictures, taken when the page changes while a step acts or waits, plus Chrome's trace ring; the full-size screen only at `dense` or when a block asks for it. Then measure `onFailure` on passing tests and make it the default.*
2. **Q2. `the` takes exactly one, as built, or the first that fits, as held call 49 says?** It blocks the quantifier calls (49 to 51), picture mode's naming (77) and the coverage tests. *Mine: keep it as built. "Never guess" and Playwright's strict locators both say one; `a` says "the first".*
3. **Q3. Does `ensure the "Spinner" Image is hidden` pass when the spinner is gone from the page?** It blocks the second pass of 6b step 4 and the glance's "spinner gone". *Mine: yes, as Playwright's `toBeHidden` does; present-but-hidden gets its own wording if a test needs it.*
4. **Q4. Phase 7 starts with a design page, as phase 6 did?** It blocks phase 7 and the glance. *Mine: yes: one research chat writes the views, their inputs (a frame and its changes), their text forms for agents and what each deletes; you read it, then the builds.*
5. **Q5. Lock the held calls that are built, as built?** 9, 10, 11, 12, 21, 25, 54, 56, 57, 58, 61, 63, 66 to 69, 72, 73, 76, 82; 13 gives way to 84, 30 to 88 and 89. *Mine: yes, so the held list holds only what is not built.*
6. **Q6. May the lead delete the judgment calls that later builds overtook and fold the repeats, leaving only live calls to go over with you?** *Mine: yes; Git keeps them.*
7. **Q7. A project's own mode word beside `ensure`, `verify` and `try` (roadmap call 18)?** *Mine: yes: each mode word says its failure behaviour on its definition, and `IF_IT_FAILS` goes.*
8. **Q8. The pill blocks: port folding a step into a value, or delete them?** `src/workbench/folding.e2e.ts` fails on main. *Mine: delete `pb_pill`, `pb_pos`, `pb_reach` and the folding.*
9. **Q9. The hint kind `spelling` and the reader's `tryThis`:** *Mine: `spelling` goes (the spell check went); `tryThis` stays as the refusal's "did you mean", which held call 23 builds on.*
10. **Q10. `AGENTS.md` is yours:** remove `--dense` and "no pipes", say level in principle 19, and point to `ops` in place of the long list of operations (call 24)? *Mine: yes to all four.*
11. **Q11. A test opens as blocks or as the text style (held call 3)?** *Mine: as blocks, and the style is called "at rest", so "Text" means the stored file only.*
12. **Q12. The review folder (call 23):** *Mine: keep a page only while a step of the plan reads it; delete the rest when their roadmap is locked.*
13. **Q13. The in-chain test, `the Row with every checked Checkbox`:** *Mine: the binder is right (a state in front filters); the guide words "all its Checkboxes are checked" another way.*
14. **Q14. The unreproduced save error:** *Mine: strike it until it comes back with its steps.*
15. **Q15. A custom step: held call 20 or 87?** Not blocking until values and flows. *Mine: 87, the later and fuller one.*
16. **Later, each a talk of its own before its phase:** placeholders beyond values (call 26); value types and conversions (held calls 26 to 48 and 88 to 90); saving and flows (13 to 18 and 84, get-and-save chaining); the ledger from steps (75) and remote waits; users and profiles as definitions (85, 86); settings by phrase and by reference (64, 65); what a definition gives back; the place words; business entities (call 25, an Entries view in phase 7); the gallery's look; `HISTORY_WORDS` (mine: keep it, a check on docs).

## 7. The roadmap to the end

Sizes as in the roadmap: S under a day of a build chat, M one session, L several, XL a phase of its own with a design step first. A "pass" is a second pass by a chat that did not build it (held call 57): it writes only its report in `docs/review`.

| Step | What | Size | Waits on | Files it touches |
| --- | --- | --- | --- | --- |
| R1 | The build labels everywhere: take over the stale claim; erase every label (comments of every file kind, test names, strings the program shows or writes, module pages, the guide); widen `scripts/leftover-labels.ts` to every file kind and to strings; the history comments, the stale pages and the "Composite rebuild" pointers under "Bugs" | M | Nothing (Dan, 2026-12-18) | One line here and there across `src`, `scripts`, `examples`, `guide`; `scripts/leftover-labels.ts`, `scripts/check-leftovers.ts`; module READMEs; `docs/reference/grammar-backbone-math.md` |
| R2 | Grammar bugs: `parse` with the project's grammar; the binder reads `unknown` from the reader; the unreachable `new` tense deleted; `them` after `ensure`; `run … as …` refused when read; one shared edit distance; the export check's walk as a loop | M | Nothing | `src/steps/grammar.ts`, `bind.ts`, `run.ts`, `tense.ts`, `doers.ts`; `src/backbone/language.ts`; `src/lexicon/forms.ts`; `src/registry/registry.ts`; `scripts/check-exports.ts`; `src/modules.json` |
| R3 | Flows, the demo and the Workbench's failing e2e files: S55 (`loadApp`), `save … to the test` inside a flow, `records.e2e.ts`, `flowsets.e2e.ts`, `machines.e2e.ts`, `shot.e2e.ts`; skip the Firefox and OCR tests where the tool is absent; a Workbench run of several tests `light` | M | Nothing | `src/steps/appfolders.ts`, `src/steps/flow.ts`, `src/data`, `src/records`, the Workbench's run code and Run menu in `src/workbench/site/app.js`, those e2e files |
| R4 | Measure: the light bell on the four spinner pages and one picture taken on demand; `onFailure` on passing tests as it is today; the budget per step on a remote run | S | Nothing | `docs/review` only; scripts outside the repository |
| R5 | The light bell, the heavy bell as a part of `timeline`, the toast in a shadow root or frame, the failure recording's screen as Q1 says | L | R4 (the light bell is small) and Q1 | `src/steps/capture.ts`, `watching.ts`, `recording.ts`; `src/watch`; `src/driver-browser/live.ts`; `src/settings/table.ts` |
| R6 | Plain runs `onFailure` by default, after measuring it with R5's ring | S | R5 | `src/settings/table.ts` (its pages are generated) |
| R7 | Grammar decisions: the mode words on their definitions (Q7), `spelling` (Q9), the pill blocks (Q8), the in-chain wording (Q13), `the` (Q2) and `hidden` (Q3) where they change; colour roles for the word kinds; the loop fact on a structures row; the `equal` or `contain` list | M | Q2, Q3, Q7, Q8, Q9, Q13 | `src/steps/modes.ts`, `src/steps/hints.ts`, `src/backbone/definitions.ts`, `src/element-types/states.ts`, `src/workbench/structures.ts`, `src/workbench/site/sentence.js`, `look.js`, `blocks.js`, `scripts/check-page-words.ts` |
| R8 | What an agent pays for a whole task, level 1: the five tasks on small pages, four ways of seeing | M | Nothing | A new script beside `scripts/agent-metrics.ts` and its pages; numbers in `docs/review` |
| R9 | Phase 7's design: Picture, Outline, Marks, Drawable copy, Changes, Entries, Playhead and Pick over a frame and its changes; their text forms (the glance); what each deletes (`flip.json`, the viewer's copy, picture mode's own naming, `session.lean`); held calls 77 and 78 fitted | M | Q4; Q2 for Pick | `docs/review` only |
| R10 | 7a: Outline and Changes as components, and the agent's glance (plan step 3) with `session.lean` folded in | L | R9 read by Dan; R8's numbers | `src/snapshot/outline.ts`, `src/snapshot/diff.ts`, `src/agent`, `src/mcp/server.ts`, the guide |
| R11 | 7b: Picture, Marks, Drawable copy, Playhead and Pick; the flip book, the viewer, the Page tab, picture mode and the Run view built from them; the flip book reads frames | L to XL | R9; R10's components | `src/workbench/site/picture.js`, `src/dashboard/site/flip.js`, `src/records/evidence.ts`, `src/workbench/ops.ts` |
| R12 | 7c: the Entries view, business entities in it | M | R9, call 25 | `src/dashboard`, the Workbench's views |
| R13 | Level 1 again with the glance; its numbers a baseline in `docs/regression`, with a check | S | R8, R10 | R8's script, `docs/regression` |
| R14 | Coverage: the templates and words no test uses | L | Q2, Q3 | `examples/consumer`, e2e files of `src/steps` |
| P1 | Pass: phases 1, 3a to 3e, 6a, 6c | L | Nothing | `docs/review` only |
| P2 | Pass: phases 2a to 2d, 8 | M | Nothing | `docs/review` only |
| P3 | Pass: phases 4a to 4d, 5a to 5c, frame reads, timeline step 1 (skipping the obsolete steps of C8) | L | Nothing | `docs/review` only |
| P4 | Pass: phase 6b, steps 1 to 5 | L | Nothing | `docs/review` only |
| P5 | Pass: phase 0 again | S | R1, R2 | `docs/review` only |
| R15 | Values and value types, then saving and flows, then custom steps, users and profiles, then settings by phrase: each a talk, a lock, a design page and a phase | XL each | Q16's talks | Most of `src/lexicon`, `src/data`, `src/template`, `src/steps`, `src/settings` |
| W | The attended Windows runs ("Waits on a Windows run") | | Dan's machine | |

**What runs together.** Steps in one wave touch no file in common.

- **Wave 1, now:** R2, R3, R4, R8. Two passes may run beside them (P2, P4), since passes write only `docs/review`.
- **Wave 2:** R1 alone among the builds (it touches lines everywhere), with P1, P3 and R9 beside it.
- **Wave 3:** R5 and R7 together (R5 the capture's files, R7 the grammar's and the Workbench's blocks); P5.
- **Wave 4:** R6, R10, R14.
- **Wave 5:** R11, R12, R13.
- **Then** R15's phases, one at a time, each after its talk.

The tech debt (other browsers, Mac and Linux desktops) stays out of the roadmap, as `AGENTS.md` says.
