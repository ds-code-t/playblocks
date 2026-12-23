# Step 6d-3: the second pass

Chat `pass-5co-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6d-3 (a profile's body in a project that is not a module, the `comparison` setting in every check) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `10f9cd36`, on Linux with Chrome 159, Node 22.24, two cores. The main case of each finding was run again at `141dc148` (steps 6b-7, 5cb and 5cf in it) and stands. "Older" means that the tree before the step (`2c8bae6b^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the ten put-backs | hold: all pass, and each put-back fails the file the line names. Five beside them go unnoticed (small points) |
| (2) every sort of body, in the four kinds of project, with four kinds of config, started both ways | holds: 32 projects of nine tests each, all pass. Each body runs, with its setting, its `whenever` line, its guard and its import; so do the flow, the app's folder, the definitions with code and the data file. Not clean beside it, all older: some ways to switch a profile on leave its body out (finding 2), and where the project is no module a file that imports by a path alias stops (finding 5) |
| (3) a line under the setting answers as with the adverb written | 110 lines, nine adverbs, set in six places: 5,500 answers. 93 lines answer alike everywhere. 17 do not, for four reasons, and in ten of them it is the adverb **written** that is wrong: a check of `them` (finding 1), of the browser's own dialog (finding 3) and of the past (step 5bv's). The other seven are the filter the step found itself (finding 7). A session and an app's window add no reason of their own. An adverb that is code stops the line in one place (finding 4, new) |

What the step built is right, and its line can be struck once finding 4 is placed. All that weighs more is older.

**Findings 1 and 2 are urgent** and were sent to the lead as they were found: steps 5cp and 6d-5.

Mends of 1, 2, 3 and 5 were tried together in a scratch copy; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a check of `them` or `it` over several holds where one of them is so (older; step 5cp)

Four buttons, Coffee disabled; two checkboxes, one ticked:

| After `get every Button`, or a check of every Button | |
| --- | --- |
| `ensure them are enabled` | fails, as it should |
| `ensure them are enabled and visible` | **holds** |
| `ensure them contain "Kee"` | fails, as it should |
| `ensure them start with "K"`, `are "Keep" or "Coffee"`, `are /Keep/`, `loosely contain "KEE"` | **holds** |
| `ensure them are not loosely "keep"`, `do not start with "K"` | **holds**, with Keep among them |
| `get every Checkbox, then ensure them are checked and visible` | **holds** |
| `get every Row, then if them end with "open" then …` | takes the branch, where one row does |

`ensure every Row ends with "open"` fails on the same page. The call on `it` and `they` says that a claim is made of each. A plain `is`, a plain `contains` and one state are asked by `src/steps/checks.ts`, which does so. All others go to `check` in `src/lexicon/evaluate.ts`, whose tally is `passed > 0` for a subject of kind `it`. No test holds it.

Tried, a few words there: `absent || each || isPlural(subject) || subject.kind === 'it'`.

Beside it: after `get the "Keep" Button and the "Coffee" Button`, `them` is the list of the two texts for a comparison and the two buttons for a state. So `ensure them are not "Keep"` holds, since a list is not that text, where after `get every Button` it fails. Not mended by the above.

### 2. Urgent: a profile's guards are left out, with nothing said (older; step 6d-5)

The body of `Shop` holds `whenever the "something-went-wrong" signal shows, fail the test with "Shop broken"`, and the page says "Something went wrong". In a module and in a project that is none:

| How `Shop` is switched on | The test |
| --- | --- |
| `profile('Shop')` in the test | fails: `Shop broken` |
| `PLAYBLOCKS_PROFILE=Shop npx playwright test` | **passes** |
| the same, where the root profile's header says `profile: 'Other'` | fails with **`Other broken`**, a profile that is not in force |
| chosen in the Workbench (`launch.set --settings '{"profile":"Shop"}'`) | **passes**; not even its settings are in force |
| `pb('run "Order"', { profile: 'Shop' })` | **passes** |
| `profile('shop')`, on Linux | **passes**; its settings are gone too, and its words are known |

The last is right on Windows, whose folders have no letter case, so a test guarded on a person's machine is not on a CI.

The causes, in their order: `runMasterBody` in `src/settings/master.ts` asks the root profile's header, not the profile in force. `layersOf` in `src/settings/settings.ts` brings a named profile in for the environment and not for the Workbench's layer. A body runs before the next line that has the block above it, and a flow has not its caller's blocks above it; for the same reason a line given a profile in its options is done without that profile's body. `profileOf` in `src/steps/profilefiles.ts` finds a profile in any letter case, and `profileFile` and `runProfileBodies` build the path from the name as written.

Tried: the profile in force is asked as the test starts; the Workbench's layer as the environment's; `startProfile` runs the body as the profile comes in force; one function gives a profile's folder as the folder is spelt. The lines are in the message to the step's chat (`docs/board/messages/20261223T102448Z-pass-5co-1223-to-build-6d5-1223.md`).

### 3. The browser's own dialog is heard by a plain `is` and a plain `contains` alone (older)

The page called `alert('Order KEPT for Ada')`:

| `ensure the Dialog …` | |
| --- | --- |
| `contains "Order"`, `is "Order KEPT for Ada"` | holds |
| `starts with "Order"`, `ends with "Ada"`, `is /Order .*/`, `contains "Order" and "Ada"`, `is "x" or "Order KEPT for Ada"` | **`no Dialog was found`** |
| `loosely contains "order"`, `precisely contains "Order"`, any adverb | **`no Dialog was found`** |

With `comparison: 'loosely'` set, `contains "order"` holds, so the setting does what the adverb written cannot. In an `if` such a line stops the test. The call on it says that what the browser's own dialog said is asked where the page shows none; the evaluator does not know of it.

Tried in `lexCheck` (`src/steps/lexrun.ts`), some ten lines: where a claim asks what a bare `the Dialog` says and the page shows none, it is asked of what the browser's said. Each line above is right then.

A call to go over: `ensure no Dialog contains "Order"` holds, since how many there are is the page's alone. It reads as if no dialog had said so. My recommendation: `no Dialog` is asked of the browser's own too.

### 4. An adverb whose meaning is code, named by the line's own options, stops the line (new for `is` and `contains`)

```ts
await pb('ensure "Ada" is "ada"', { profile: { comparison: 'by-code' } });
```

``what "by-code" means is code (profiles/default/adverbs/by-code.ts), and it runs only in a test``. So with `{ profile: 'Shop' }` where Shop names the adverb. Before the step the setting was not read there, and the line failed as a plain one. In a worker where an earlier line has loaded the code it is right, so it hangs on the order of the tests. In a block, by a line, by a profile and nested under such a line it is right.

The cause is finding 20's of `docs/review/2026-12-22-6c-second-passes.md`: `codeReady` is asked before the line's own profile is in force. Step 6c-6 is at it; this line is one more for its guard.

### 5. Where the project is no module, a file that imports by a path alias stops (older)

`paths: { "@help/*": ["help/*"] }` in `tsconfig.json`, and `import { word } from '@help/word'`:

| The file | In a module | `commonjs`, or no `type` |
| --- | --- | --- |
| a spec, a data file | works | works |
| a flow, a definition with code, a profile's body | works | **`Cannot find module '@help/word'`** |

A template function or a value type that does so stops every line of every test, since a line may use one without saying so. The cause is `import(…)` of a file that is no module, whose own imports then pass Playwright's resolver by. Playwright loads such a file with `require`. Tried in `importFile` (`src/registry/lazy.ts`), the one place since this step: `require` for a file that is no module, by its ending or the nearest `package.json`. It is also the mend that step 5cg names for Playwright 1.50, where no such file loads at all; that version was not run here.

### 6. In a module, a data file that imports what a spec imports stops the test (older)

`data/shop.ts` and the spec both import `../help/word`: `{{shop.name}}` fails with `cannot load …/data/shop.ts: Unexpected token 'export'`. Read first, it breaks the other side: a flow that imports the same file fails with `The requested module '../help/word' does not provide an export named 'word'`. Where the project is no module it works, and so does a data file that shares its import with a flow, a body or a definition read before it.

`readDataFile` (`src/data/tree.ts`) loads the file by `require`, at once, where the run has it by `import`. It is the one reader of a file's default export that goes its own way still. My recommendation: with 5 and with what `docs/open-items.md` has on a `commonjs` project in the tools, one step. Not tried.

### 7. A filter with `containing`, `starting with` or `ending with` hears no profile at all (known in part)

`docs/open-items.md` has it for the setting, found by the step. Seven of the 17 lines are its. It is wider:

- **`ensure no Cell that contains "ada" exists` holds under `comparison: 'loosely'`** with `Ada B` in a cell, so it is a check that passes wrongly.
- What a profile says `contains` means is not heard either: with `contains` defined as `starts with`, for all or for a Heading, `ensure the Heading contains "DONE"` fails and `ensure the Heading that contains "DONE" exists` holds. The step's first call says that a plain check follows a profile "as a filter and a check with an adverb do"; these filters do not.
- `that is` and `that equals` do both.

No step of the plan has it.

### 8. Small points

- **Of two lines at once right after `profile('Shop')`, one runs before the body has put its `whenever` lines in place** (older): `runProfileBodies` strikes the profile off its list before the body has run, so the other line does not wait for it.
- **`it` has no type** (older): with `contains` given a meaning of its own for a Heading, `get the Heading, then ensure it contains …` goes by the general one, with an adverb and without.
- **A call to go over: an adverb makes two texts of both sides,** as each written one does. So a project that sets `loosely` for its letter case finds that `ensure the 1st Cell is 5` fails on a cell `5.0`, and so does one that sets `alphabetically`. The setting's words say "case not counted" alone.
- **What a body fails with names the file as `profile.ts?v=1798019568404.7073:5:9`** in a module, and in both kinds with the lines of the compiled file. Step 5cg has the lines.
- **No guard notices:** the type left out for the browser's dialog (`saysIt`) and for several things (`tally`); a nested profile whose outer body does not run (`Pega` of `Pega/Claims`); a definition's code imported by hand in a project that is no module; the stamp left out where a body is imported.
- **`npm run check:boundaries` refuses six of ten ways to import a file by hand.** Not `import(href)` with the address in a name of its own, `import(String(pathToFileURL(p)))`, `createRequire(…)(p)`, nor `default.default` asked by hand.

## What was run

### (1)

The guards once, and the ten put-backs of the line, each with the unit files of `registry`, `settings` and the comparison, and `profilebody.e2e.ts`. Eight beside them: the root profile's body never run and the system not told are noticed; five are the small point above, all but the stamp also tried with `customstep`, `owndefinitions` and `triggers`; the last, a config's default export taken by hand, changes nothing that a run here showed. None of the names the line calls gone is in the code. Ten ways to import by hand were planted in `flows.ts`, `master.ts` and the Workbench.

### (2)

- Each project has a root profile, a named one, one nested in another, and a test that switches one on inside a step; each body with a setting, a `whenever` line, and an import of a file of the project's; two guards that fail their test, and the same page with none; a flow, an app's folder with a `values` and a `log in` flow, a template function, a custom step and a data file in TypeScript. Where there is no config and Playwright's own command starts it, the spec names the installed Chrome.
- 22 ways to write a profile's file (a body by its name, imported, plain functions, `as any`, `satisfies`, `profile` under another name or off the namespace, a second argument on a condition, an `enum`, an alias; a body that throws, a step of it that fails, an import that is not there, a file that does not compile or throws as it is read; no default export, `export =`, `module.exports`, a `profile` of the project's own), as the root profile and as a named one, in a module and with no `package.json`. Each runs the body, or stops the test and names the file, but for the alias.
- 26 ways to switch a named profile on, finding 2's among them. Right beside those of the table: the options of a flow, a group and `repeat`, the root profile's header and body, `beforeEach` and `beforeAll`, a nested profile with no body of its own. `profile({ profile: 'Shop' })` and a line that sets it are refused, and say where it is done. A profile that `includes` another brings neither its settings nor its body.

### (3)

- 110 lines: values (texts, numbers, amounts, dates, patterns, lists, a margin, `about`, a sum), things, members, the title, fields and lists of options, several things by seven how-many words, eleven filters, `it`, `them`, kept things, the browser's dialog, conditions, chains, `until`, `verify`, the past, slots for a kind.
- Nine adverbs: the seven shipped ones, one of a profile that is like another, and one that is code. Set by a block, by a line, by a named profile, by the line's own options; the shipped ones also by the root profile and by `PLAYBLOCKS_COMPARISON`. Each beside the same line with the adverb written, and beside nothing set.
- On a session's page and in an app's window (a stored one): 97 lines with the seven shipped adverbs, 1,358 answers. 32 differ, by findings 1 and 7.
- Under the setting a check of the past is right. With the adverb written it asks how the page stands now, which is finding 13 of `docs/review/2026-12-22-5bj-second-passes.md`; step 5bv has it.
- `contains` given its own meaning by a profile, for all, for a Heading, and by code: 18 lines. The step's first call holds in each check but those of finding 7 and of `it`.

### The mends

Tried together on `10f9cd36`: findings 1, 2, 3 and 5. The type check and the 717 unit tests of `settings`, `registry`, `steps`, `lexicon`, `data` and `config` pass with them, and on Chrome `profilebody`, `itvalue`, `narrowed`, `several`, `order`, `customstep`, `users`, `flowruns`, `triggers`, `named` and `level`, and `settingspanel` of the Workbench. They are not on main.
