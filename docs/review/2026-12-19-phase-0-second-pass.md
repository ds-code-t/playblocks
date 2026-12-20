# Phase 0, second pass

Chat `review-pass-1219`, 2026-12-19. This chat did not build phase 0. It proves phase 0's removals by running the program, as "Second pass" in `docs/open-items.md` lists (held call 57), and changes nothing but this page.

The tree under test is main at `fef4125`: the code of phase 0's last commit (`2484c72`), with only board files added since. Everything ran on Linux with the installed Chrome, on fresh clones: one left untouched, one built for the e2e suite, one scratch copy for the put-back trials.

## The answer in short

| Part of the pass | Result |
| --- | --- |
| 1. Each of the five checks fails when its copy is put back | Passes: 8 of 8 put-backs are refused, each by the check that guards it |
| 2. What phase 0 removed is nowhere, by search and by running | Fails in part: four of the six runs pass; two show a difference; the search finds build labels in about 190 places the label rule does not read |
| 3. `npm run check` on a fresh clone with nothing built | Passes (exit 0, 4 min 20 s, no `dist` folder before or after) |
| 3. The whole e2e suite fails only on the listed files | Passes by file: 7 of 174 files fail, the 7 listed, each for the listed reason. One test inside a listed file fails that the list did not name when phase 0 ended (S55) |

So the line in "Second pass" is not struck: the pass is not clean.

## What fails, most important first

### 1. The build labels are not gone (held call 83)

The label rule reads the comments and the test names of `.ts` and `.js` files, and only the comments TypeScript hangs on a piece of code. Everything else still carries dates, build numbers and decision ids. Found by searching `src`, `scripts`, `examples` and `guide` for the rule's own four patterns, and for two-digit ids the rule leaves out on purpose:

| Where | How many | Examples |
| --- | --- | --- |
| Comments in the three style sheets | 24 lines | `src/workbench/site/style.css` ("Phase 29", "batch 3, G94, G95", "Dan, 2026-12-03"), `src/workbench/site/shell.css`, `src/dashboard/site/style.css` |
| Comments in the desktop helpers and the icon script | 10 lines | `src/driver-linux/helper.py` ("Phase 64", "round 8, R8-1"), `src/driver-mac/helper.jxa`, `scripts/iconrefs-gen.py` |
| Comments in the demo project's YAML, HTML and C# | 6 lines | `examples/consumer/apps/Portal/app.yaml` line 1, `examples/consumer/site/kitchen.html` lines 122 and 125 |
| TypeScript comments the rule's reader does not reach | 3 lines | `src/lexicon/tree.ts` line 173 (a comment before a `|` member of a type); `src/steps/pagequery.ts` and `src/watch/watch.ts` (comments inside a page script written as a template string) |
| Test names | 5 | `C8: …` in `src/driver-browser/driver.e2e.ts`, `R11: …` in `src/driver/secret.test.ts`, `R12: …` in `src/steps/lock.test.ts`; two built as templates, which the rule skips: `G141, …` in `src/steps/iconlooks.e2e.ts` and `held 2026-12-11, sentence: …` in `src/steps/wholesentences.test.ts` |
| Text the program shows or writes | 23 strings | operation help in `src/agent/ops.ts` ("(G131)", "(batch 3, G86)"); six "what changed" lines in `src/element-types/catalog.ts` ("(batch 10)"); possible-cause messages in `src/lexicon/evaluate.ts`, `src/lexicon/steps.ts`, `src/lexicon/valuetypes.ts` and the describe reader ("(batch 18)"); an error in the steps module's `write.ts` ("(2026-12-13 01:01)"); comments written into a project's own files by `src/steps/flows.ts`, `src/steps/profiles.ts`, `src/steps/upgrade.ts` and `src/template/ops.ts` |
| Comments with a two-digit id | 63 lines | "GUI plan W1" to "W14" across the Workbench's page scripts, "agent metrics F3", `// G1:` to `// G9:` in `src/workbench/site/app.js`, "Q27" |
| Module pages and the guide | 60 lines in 15 pages, and 1 in the guide | `src/steps/README.md` (24), `src/workbench/README.md` (12), `src/template/README.md` (7); `guide/workbench.md` line 45 ("held by Dan on 2026-12-12 03:24"), which ships to users |

"Bugs" in `docs/open-items.md` lists four stale pages and five history comments. It does not list these, and the judgment call "Build labels" says a comment holds no date, which is true only of the comments the rule reads.

For Dan: is a label in a style sheet, a helper script, a message or a module page a build label to delete? If yes, the rule needs a reader for every comment of every file kind and for strings, or the labels are deleted by hand once and the rule stays as narrow as it is.

### 2. `hints` and `sentence.fits` disagree on one type

Asked for every verb with a need (the ten the grammar gives: expand, collapse, dismiss, clear, enter, paste, drag, set, select, attach) on every element type in force (149), 1,490 pairs:

- 1,480 pairs get one answer three ways: the hint, `sentence.fits --thing` and `sentence.fits --phrase`.
- 10 pairs differ, all on the type `Element`. `sentence.fits --phrase 'expand the "X" Element'` greys `element` for all ten verbs. `hints` says nothing, and `sentence.fits --thing 'the "X" Element'` greys no verb.

The hint and the thing form judge no thing for `Element` (it is any element), while the phrase form walks the list of type names and judges it like any other. One of the two is wrong; the Workbench's tree greys `Element` for a verb that the hint then accepts.

The other forms the judgment call names hold: a verb inside a condition, after `or`, on each item of a list and on the Item of a thing gets its hint; the Parent of a thing, `it`, an unknown type and `accept` get none.

### 3. The outside reader and the reader in the page differ inside a frame

On a page of 65,064 nodes (2,600 table rows with fields, text areas, dropdowns, check boxes, links and buttons, 40 shadow roots of which 5 closed, one frame):

- It is read from outside, in 1.9 to 3.2 s, with no script world made in the tab and nothing written into the page.
- Locked to passive, the markup is the same byte for byte (4,469,569 bytes), and the reader in the page is refused.
- Without the frame, the reader in the page gives the same markup byte for byte (41,776 elements; it takes 21 s where the outside reader takes 1.9 s).
- With the frame, 4 of 78,323 tags differ, all inside the frame, and the same 4 differ on a page of 564 nodes, so size plays no part: every box in the frame sits 2 pixels further right and down in the outside reader's markup (the frame's border), and the reader in the page marks the frame's `body` as focused while the focus is on a field of the top page.

So "the same markup as the reader in the page gives" holds for a page without a frame, and not for one with a bordered frame. Which reader is right is lane B's to say; the frame's content does start inside its border.

### 4. A piped reference is refused, but the canvas shows no mark

- `resolve` and `template.check` refuse `{{name | upper}}`, `{{name|upper}}`, `{{users.ada.email|lower|trim}}` and `{{name | default:"x"}}` with one message, and read `{{"a|b"}}` and `{{$join(["a","b"], "|")}}` as text.
- `npx playblocks check` names the line. The Workbench's Save refuses the file with the same message, and the value picker shows it when opened on the chip.
- The reader the pills use gives the pipe no meaning: the whole text is one query.
- On the canvas the value block shows `name | upper` as an ordinary reference chip, with no mark on the chip, the value or the line. The red mark for a bad template is set only on the pill block (`pb_pill`), which nothing makes, so a value block has no bad state until Save.
- The message advises `(name | upper)`; written that way it is refused again ("Expected ")", got "|""). The advice fits an expression, not a pipe.
- The removed form is still named in three places: the test name "… the old pipes are an error that says what to write" in `src/template/template.test.ts`, the comment "$ functions, no pipes" in `README.md`, and "no pipes" in `AGENTS.md`.

### 5. S55 fails in most whole runs of the demo project

`src/config/consumer.e2e.ts` is on the list for S53. In the same run S55's first test fails too (`{{Portal.account}}` is nothing, where `qa-user` is expected): in 4 of 6 whole runs here, never when S55 runs alone, and not in one run of the tree just before phase 0 (where three other tests fail, which restarts their workers). A build chat has since added it to "Bugs" (commit `a4667be`), with the same reading: something another test leaves in its worker reaches it.

### 6. For Dan: two things near the spell check that stay

No page loads a spell check: the Workbench asks for three library files (the reference reader, its expressions and its registry), no request, global or element names a spell check, a word check or the lexicon, and the spell check's script is in no folder. Two things stay in the program:

- The reader proposes near-spelt words for a line it refuses: `grammar.read 'clik the "Save" Button'` answers with `tryThis: click the "Save" Button`. This is not in the open items. Is it part of "the spell check goes", or the grammar marking where a line stops?
- The hint kind `spelling` ("Did you mean "Button"?"), which the open items already ask about. The lexicon's closest-word function is its only user outside a test, under a test named "spell check gives the closest known word".

## Part 1 in full: the checks against their copies

Each trial changes the scratch copy in one way, runs the one check, and puts the copy back. Where phase 0 deleted a real copy, the real one is put back from Git.

| Put back | Check | Refused |
| --- | --- | --- |
| The word `export` on a helper its file uses itself | `check:exports` | yes: "the file uses it: drop the word export" |
| A new exported function nobody imports | `check:exports` | yes |
| An index line handing on a name nobody takes | `check:exports` | yes, both the index line and the export |
| The template module's parser as it stood with the pipe readers | `check:exports` | yes: 5 exports, the two pipe readers among them |
| An export named only in another file's comment and string | `check:exports` | yes |
| An array of two states in a page script | `check:page-words` | yes; also as an object's quoted keys, a pattern's alternatives, a string cut by `split`, a `Set`, and in the dashboard's scripts |
| The Workbench's block script as it stood before the menus read the program | `check:page-words` | yes: 6 lists (modes, log kinds, save places, quantifiers, units) |
| The spell check's script | `check:page-words` | yes: 9 lists |
| `under the "Ads" Heading, ...` in `guide/writing.md` | `check:leftovers` | yes |
| `guide/writing.md` as it stood before the pages were corrected | `check:leftovers` | yes: 8 pieces |
| A file named with a number (a test file given its numbered name again; a new file) | `check:leftovers` | yes |
| A comment with a date, with a build's number, with a decision id | `check:leftovers` | yes, all three, in a `.ts` file and in a page script |
| A test name with a build's number, and one with a date | `check:leftovers` | yes |
| The looks e2e test named as a unit test; a new unit test calling `freshProject` | `check:pack` | yes; a helper file that wraps `freshProject` is refused too, as test-only code in a shipped file |
| An unused import, an unused variable, an unused parameter | lint | yes, as errors (exit 1): the import in a `.ts` file, the variable and the parameter in a `.ts` file and in a page script |
| A stray `.screenshot(` call | the test in `src/driver-browser/shot.test.ts` | yes |

### What each check does not read

None of these is a put-back the pass asks for; they are the edges found by trying them. Each line was run.

| Check | Passes, though it holds a copy | Does one exist today |
| --- | --- | --- |
| page-words | A chain of comparisons, an either-or choice and the cases of a `switch` (the first two said in the judgment call) | A scan of the page scripts for these forms finds one copy of the grammar, the `equal` or `contain` choice in `src/workbench/site/picture.js`, which "Bugs" already names; its other hits are the page's own words (`enabled` or `hidden` for a menu item, `it` or `them` in a message) |
| page-words | Words side by side as the arguments of a call | None today |
| page-words | An inline script in a site's HTML page | None today (two small inline scripts) |
| page-words | A page script written as a template string in a `.ts` file | Not scanned for |
| leftovers, labels | A comment in CSS, HTML, C#, Python, JXA or YAML; a label in a page's prose; a two-digit id; a test name built as a template; a file named with a number under `examples/` or `guide/`; a comment before a `|` member of a type or inside a template string | Yes: finding 1 |
| lint | An unused import in `examples/` (lint reads `src` and `scripts`) | Not scanned for |
| exports | An export only a test imports (said in the judgment call) | 57 names in 41 files that nothing but a test uses, counted by running the check with the test files left out; the judgment call says about 40 |

## Part 2 in full: by running

| To prove | How it was run | Result |
| --- | --- | --- |
| A pipe inside a reference is refused by `resolve`, `template.check` and the pills alike | The two operations on nine references; the pills' reader on six; the Workbench opened on a test holding one, its Save pressed and its picker opened | Refused by both operations, by `check`, by Save and in the picker; no mark on the canvas (finding 4) |
| The table block's line with every save place is read by `grammar.read` | In the Workbench, each of the block's five menu entries chosen, the file saved, and the line the file holds given to `grammar.read` | All five read: no place, `to the step`, `to the parent`, `to the test`, `to the run`. The place after the name and `to the parent step` are refused |
| The claim menu offers exactly the grammar's states and the schema's `claims` | The menu's options read from a check block on the canvas, against the schema the page holds | 55 offered: the 41 states, `is` with a value, the 13 claims; nothing more, nothing missing |
| No page loads a spell check | Every request, script, global and element of the Workbench page, and a search of the repository | None (finding 6 for what stays in the program) |
| `hints` and `sentence.fits` agree for every verb with a need | 10 verbs on 149 types, three ways each | 1,480 of 1,490 agree; `Element` differs (finding 2) |
| A page of over 30,000 nodes is read from outside, locked too, with the same markup as the reader in the page gives | A page of 65,064 nodes, with and without a frame | Read from outside and locked: yes. Same markup: yes without a frame, 4 tags differ with one (finding 3) |

Also found gone, by search and by running: the dead tables the roadmap names (`SAVE_TARGETS`, `SYMBOLS`, `CHECK_STATES`), `splitPipes`, `parseFilter`, the pipe branch, `OLD_START`, `HUGE_NODES`, the prototype locator script, the second spelling of `off` for the unresolved setting, and a save to the override layer (`grammar.read` refuses it as an unknown word). `npm run backbone` leaves no change: the proof and the generated pages are in step with the code.

## Part 3 in full

- `npm run check` on a fresh clone, `npm install` only, no build: exit 0. Type check clean; lint 0 errors and 220 warnings; the boundary, license, package, leftover (969 step sentences and 257 pieces read), export and page-words checks pass; every unit test passes.
- The e2e suite, every file alone in its own process, after `npm run build`: 174 files, 338 tests, 321 pass, 8 fail, 9 skipped; no session host is left running. The 7 files that fail are the 7 under "Bugs", each for the reason given there: `folding` (the pill blocks), `flowsets` (the flow's row never shows), `machines` (a page that never opens), `records` (2 where 1 is expected), `wordsfirst` (its two Firefox tests; Firefox is not installed), `pagetools` (Windows OCR), `consumer` (S53, and S55 as finding 5). The demo project's file was run again alone on a quiet machine with the same two failures.

## Seen on the way, outside phase 0's list

- The edit distance for "did you mean" is written four times: in `src/lexicon/forms.ts`, `src/backbone/language.ts`, `src/registry/registry.ts` and `src/steps/run.ts`. AGENTS.md asks for one shared utility.
- `scripts/composite-dump.ts` and `scripts/composite-metrics.ts` open with a pointer to a "Composite rebuild" section of `docs/plan.md`, which has no such section; the leftover check looks for the file, not the section.
- The block types `pb_pill`, `pb_pos` and `pb_reach` are still defined in the page, with none on the canvas (the open items ask Dan about them).

## How to repeat it

1. Three clones of main at the commit to prove: one untouched (`npm install`, `npm run check`), one built (`npm run build`, then every `src/**/*.e2e.ts` file with `node --test --test-concurrency=1 --test-force-exit --test-timeout=300000 <file>`, one process a file, then `node scripts/check-leaks.ts`), one scratch.
2. A put-back trial: change the scratch copy, run the one check, read its exit code, `git reset --hard` and `git clean -fd`. A real copy comes from `git show <commit>^:<file>`.
3. The label search: the four patterns of `scripts/leftover-labels.ts` over every tracked text file of `src`, `scripts`, `examples` and `guide` (not vendored, not fixtures), set against what the rule itself reports for each `.ts` and `.js` file; a line that only names a protocol version, a sample date or an icon's path is no label.
4. `hints` and `sentence.fits`: for each verb whose definition has `needs` and each key of `grammar.words --kind 'element type' --here --plain`, one sentence in the verb's form (`enter "a" into the "X" <Type>`, `drag the "X" <Type> to the "Y" List`, `<verb> the "X" <Type>` …), asked of `hints`, of `sentence.fits --thing` and of `sentence.fits --phrase`.
5. The big page: a `BrowserDriver` on a page built in the test, `snapshot()` for the outside reader, the same with `passiveLock.on` set, and `snapshot({ ...RECIPES.step, base: 'walker' })` for the reader in the page; the three markups compared as text.
6. The Workbench: `startWorkbench` on a fresh project with one test, as the Workbench's e2e tests do; the requests collected from the first navigation; the claim menu read from the joint field of a check block; the table block's `TO` field set to each of its options and the file saved with the Save button.
