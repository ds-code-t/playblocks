# Step 6d-6: the second pass

Chat `pass-5eo-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6d-6 (filters under the `comparison` setting, the browser's own dialog, the files of a project) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `2e75aa56`, on Linux with Chrome 159, Node 22.24, two cores. The main cases of findings 1 to 5 were run again at `7fe3cc2a` (steps 6a.8, 6c-8 and 6c-10 in it) and stand. "Older" means that the tree before the step (`43ff9835^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all pass, and each of the 26 put-backs fails the file the line names. Of fourteen beside them, seven go unnoticed (small points) |
| (2) filters under the setting | holds: 121 lines, nine adverbs, set in six places, 6,483 answers in a test, and 4,270 more on a session's page and in an app's window. Every one is as with the adverb written, and a name in front of a type is as with nothing set. So is the setting in 25 other places a line compares (a frame, a loop, a drag, the past). **Not clean: a pattern after `whose name` (4)** |
| (3) a profile's own `contains` and `starts with` | holds: for all, for a type and by code, 1,200 answers in a filter, a place, a wait, a loop, a condition and a check of the past. Only a pattern after `whose name` (4) and a kept thing (small points) go another way |
| (4) what the browser's own dialog said | holds in a test, by every comparing word, right after the dialog. **Not clean: an old one answers for a Dialog of the page (1), a live session hears none (2), and `a Dialog` and `the Dialog text` do not ask it (5)** |
| (5) a project's files | holds in a run: 13 ways to import, in the four kinds of project, 49 projects, whichever file is first, each file run once; and started by `playblocks test` alike. On Playwright 1.50 the three kinds that are no module are right too. **Not clean: a tool takes some scripts for modules (3), and reads less than a run (7)** |
| (6) `launch.show`, `settings.show` and "This run" | hold for a named profile by the root profile, the variable and the Workbench, nested, included, and for pins. **Not clean: a reference is shown as it is written (6)** |

What the step built is right where its line looks, and the line can be struck once the findings are placed. **Findings 1 and 2 are urgent**: a check passes that should fail. 3 is new and stops what worked. 1 to 4 were sent to the lead as they were found.

Mends of 1 to 5 and of most of 7 were tried together in a scratch copy of `7fe3cc2a`, some 60 lines in twelve files; each case named under them is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: an old alert answers for a Dialog of the page (new for most words, older for a plain `contains` and `is`)

What the browser's own last dialog said is kept for the whole test. On a page whose Hello button calls `alert('Welcome')`, and whose Save button opens a Dialog of the page's own, "Error 5: not saved", after 1.5 s:

| | before the step | now |
| --- | --- | --- |
| `click the "Save" Button`, `ensure the Dialog does not contain "Error"` | fails | fails |
| `click the "Hello" Button` first, then the same | **passes** | **passes** |
| the same with `does not start with "Error"` | fails | **passes** |
| Hello, then a button that opens nothing, `ensure the Dialog does not contain "Error"` | **passes** | **passes** |

Ten runs of each: the last three pass in 30 of 30. With no alert before, the line waits for the Dialog, as it should. An alert many steps back takes that wait away. The page shows no Dialog at the first look, so the alert is asked, and it does not say "Error".

The step's first call has another side of it: `ensure no Dialog contains "Welcome"` fails from the alert on to the end of the test, though that dialog was answered long ago.

My recommendation, for both: what the last dialog said stands until the next phrase that does something. `click the "Keep" Button`, then any number of checks, hears it; the next press lets it go. Tried in `runAction` (`src/steps/run.ts`), two lines with the verbs named by hand; a tag of the verbs would say it better. All three lines are right then, 30 of 30, and the call holds where it is meant.

### 2. Urgent: on a live session no check hears the browser's own dialog (older)

| | a test | a session |
| --- | --- | --- |
| `click the "Keep" Button, then accept the Dialog, then ensure no Dialog contains "KEPT"` | fails | **passes** |
| `ensure the Dialog contains "KEPT"`, `starts with "Order"` | holds | `no Dialog was found` |

So an agent, or Try a step in the Workbench, finds a line good that fails in the test, and the other way round. The step's reply does tell the dialog (`accepted alert "Order KEPT for Ada"`); no check asks for it. The evaluator of a session is given no `dialog` (`src/steps/ondriver.ts`), nor are its page's controls (`src/steps/driveradapter.ts`).

Tried: the watch keeps what the last one said (`src/watch/watch.ts`), the host hands it on (`src/agent/drivestep.ts`, `src/steps/finder.ts`), and both ask it. Some ten lines. The rule of 1 is to hold there too; that was not tried.

### 3. A tool takes a script for a module (new)

In a project that is no module, a tool (the Workbench, a session, a command) now reads a file written with `import` as a run does. What it takes for that is too much: `WRITTEN_AS_MODULE` in `src/registry/lazy.ts` has no end of the word, so `exports.` counts as `export`.

| The file | before the step | now, in a tool |
| --- | --- | --- |
| `data/rates.js` with `exports.us = '5';` | read | `exports is not defined in ES module scope` |
| `playwright.config.js` with `exports.default = …` (as a compiler writes it), `config.show` | shown | the same |
| a script with a line that starts with `exportsAll()`, or with `export of the bank's list` in a comment | read | `module is not defined in ES module scope` |
| a TypeScript file that imports a name from such a script, with no `type` in `package.json` | read | `does not provide an export named 'us'` |

A run is right in each. Tried: the words end where they end, and a file that has them is a module only where Node cannot compile it as a script. Some ten lines; all four are right then.

### 4. A pattern after `whose name` has a rule of its own (new in part)

`whose name contains /order/` is not asked by the one comparison, but by a line of its own in `testOf` (`src/element-types/description.ts`), which knows no profile and only one of the ways an adverb counts letters. With a Heading `Order DONE`:

- **Where the setting names an adverb of a named profile, the line stops** (new): `no comparison modifier "blindly"`. Written with the adverb it stopped before the step too. `that contains /order/` and `whose label contains /order/` are right.
- **Under `alphanumerically`, `ensure no Heading whose name contains /order/ exists` holds** (older), and so with the adverb written. `ensure the Heading alphanumerically contains /order/` holds as well. The step's call says that a pattern takes from the adverb whether case counts.
- A `contains` that a profile says anew for a Heading is not heard there (older), where `whose name contains "DONE"` hears it.

Tried for the first two: `testOf` asks `matches` of `src/lexicon/compare.ts`, three lines. The third needs the word kept beside the pattern. The guard holds the setting beside the adverb written, and there both go wrong alike.

### 5. `a Dialog`, `the 1st Dialog` and `the Dialog text` do not ask the browser's own (older)

After an alert that said "Order KEPT":

| | |
| --- | --- |
| `if any Dialog contains "KEPT"`, `if some Dialog …`, `if the Dialog …` | yes |
| **`if a Dialog contains "KEPT"`** | **no**, so the `else` is taken with nothing said; `ensure a Dialog contains …` finds none |
| `the 1st Dialog`, `the last Dialog` | none is found |
| `ensure the Dialog text contains "KEPT"` | none is found |
| **`ensure no Dialog text contains "KEPT"`** | **holds** |
| `save the Dialog text as "t"` | nothing is found: no line keeps what an alert said |

`isAnyDialog` in `src/steps/checks.ts` refuses a place, and `a` is the first of any. Tried: the first and the last of one are that one, and `saidLast` in `src/steps/lexrun.ts` takes `text` as the thing itself. Three lines; all but `save` and `get` are right then.

### 6. A reference in a header is shown as it is written (older for the launch's rows)

With `phrasePause: '{{pace.slow}}'` in a profile's header and 44 in the data, a run goes by 44. `launch.show`, `settings.show` and "This run" say `phrasePause {{pace.slow}}`. So for a reference to a variable and to another setting, in the root profile's header and in a named one's. The point of the line says "what a run started so goes by".

What a body sets (`profile({ phrasePause: 55 })` in the root profile's body) is not told either, and the row says 5.

My recommendation: the row gives the value where the reference can be filled with no test (data, a variable, a setting), with the reference beside it, and says that it is worked out as the test starts where it cannot. Not tried.

### 7. A tool reads less than a run still (older, but the step's call says otherwise)

The call, and the README of `src/registry`, say that a tool reads a file as a run does "but for the path aliases". In a run each of these is right, in a tool each stops:

- **`import … from './word.js'` for a `word.ts`,** as TypeScript itself asks for it in a module. In every kind of project.
- **`__dirname`, `__filename` and `require` in a file written with `import`,** where the project is no module: a `playwright.config.ts` with `testDir: join(__dirname, 'tests')` is common, and `config.show` stops at it.
- **An `enum`,** in the file or in one it imports: Node only strips the types.

Tried for the first two, some fifteen lines. The third: `stripTypeScriptTypes` of Node can turn an `enum` into code (`mode: 'transform'`); not tried. Step 6d-8 has the aliases and could take these along.

### 8. Small points

- **On Playwright 1.50, in a module, a file that a spec and a flow both import is run twice** (older): an alias, an ending or none, JSON. The README says once. An `enum` stops there in a spec too, by Playwright itself. A data file that imports one with `import.meta` stops, and the flows after it do (older).
- **The step mended what step 5cg found with Playwright 1.50** ("a project that is no module cannot run a flow's file or a definition's code", under Bugs): 27 such projects are right there. The line can go. No test runs an older Playwright still.
- **`until` stops where nothing is there yet, by some words** (older): `until the Heading ends with "3", click the "More" Button` fails with `no Heading was found` where the page shows its Heading at the second press. With `contains` it goes round. So with an adverb.
- **`whose name is ""` finds every Button** (older): any of its words that is empty counts (its label, its value). So `ensure no Button whose name is "" exists` never holds, and `if any Button whose name is "" exists` always does.
- **A kept thing is compared as a text,** with no type: where a profile says `contains` anew for a Row, `ensure {{k}} contains "x"` goes by the general one, and `it` by the Row's. A call to go over.
- **`no Alert contains "KEPT"` holds after an alert:** an Alert is the page's. A call to go over; my recommendation is to leave it, and to say in the failure of `the Alert contains …` that the browser's own is a Dialog.
- **No file of a project can give `is` a meaning,** which point (3) speaks of: `define('comparing word', 'is', …)` is refused, since `is` is another kind. Only the guard does it, in code.
- **`launch.set` by the command line with no Workbench running answers ok and keeps nothing** (older).
- **A search is a little slower:** 4,800 cells by `containing`, some 270 ms where it was 220.
- **No guard notices:** a line break in a name taken as it is (`asRead`), the profile of the variables given (`launchProfile(env)` in `layersOf`), the profiles of a name compared in `find` of `src/steps/lexrun.ts` (it matters once 4 is mended), the profiles handed on for a place (`matchDescription`), a type of a profile not in force (`typesSaying`), and `ofSaying` and `elsewhere` for the browser's dialog. No line tried here turns by the place's profiles, `typesSaying` or `ofSaying`: they may be spare.

## What was run

### (1)

The nine files of the line, and its 26 put-backs, each alone. Fourteen beside them, with the unit files nearest to each: a name's limit, the adverb of a filter, a pattern under `alphanumerically`, a folder's index and a stamp are noticed, and on Chrome the evaluator's data adapter with no dialog and one dialog's type; the seven of the small points are not.

### (2)

- 121 lines on one page (one of them does not read), on cells, rows and what stands in them, buttons, checkboxes, fields, drop-downs, headings, texts, links, lists, a dialog and a table; with `containing`, `that contains`, `that is`, `whose name`, `whose label`, `not`, counts, places, patterns, numbers, loops, conditions, a wait, a press, a typed text; ten with the name in front of the type.
- The seven shipped adverbs, one that is like another and one that is code. Set by a block, a line, a named profile, a line's own options, the root profile and `PLAYBLOCKS_COMPARISON` (the last two with six of the nine).
- On a session's page and in an app's window, both kept ones: 117 lines, seven adverbs, by a block and by a line.
- 4,564 checks and filters of 14 texts, item by item: a filter takes exactly those for which the check holds, but for a number in a text that could be two (`1,200`), where a check stops and a filter passes over it, as the principles have it.

### (3)

Two words, two ways (`like`, code), for all and for a Row, 25 forms of line on a Row, a List Item and a Button, one text that fits and one that does not.

### (4)

80 claims after an alert, before any, and with a Dialog on the page; the same in `if`; 40 more after a `confirm`, a `prompt`, one with a number, one of two lines, an empty one, one that comes late, a `beforeunload`, in another tab, in the next test, and under the setting.

### (5)

A data file, a flow, a template function, a custom step and the bodies of a profile and of one nested in it, each importing one shared file, in three specs: one that imports it first, one that reads the data first, one that runs the files first. The shared file by an alias, with no ending, with `.ts`, with `.js` for a `.ts`, with an `enum`, an `enum` of the file's own, a folder's index, a script, an `.mts`, one that imports JSON, a default export, a namespace, and one that asks where it stands. 36 projects more on Playwright 1.50.0. In a tool the same files by `importFile` and `requireFile`, on the tree before the step too.

### (6)

30 projects: what each row says beside what a test of a run started so reads, with a profile switched on by the root profile, the variable and the Workbench, one alone and over another, nested and included, pins on the root profile, a named one, the variable and the Workbench, and references. The line "This run" was read in the Workbench.

### The mends

Tried together on `7fe3cc2a`: findings 1 to 5, and the first two of 7. The type check passes with them, and so do the unit files `comparison`, `text`, `definitions`, `lazy`, `config`, `settings` and `ondriver`, and on Chrome `lastdialog`, `readyanswer`, `notso`, `colonplace`, `ownwords`, `otherplace` and `projectfiles`, and `agent`, `attention` and `sessionsettings` of the agent (37 tests). The dialog lines of (4) were run again with them, in a test and on a session, and the files of (5) in a tool. The rest of the check was not run on them. They are not on main.
