# Step 3c: the second passes of phase 0, again, and of step 2a

Chat `pass-3c-1221`, 2026-12-21. This chat built none of what it checks. It proves the removals two lines under "Second pass" in `docs/open-items.md` list (phase 0; step 2a, the build labels), by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `775533e` (the code of `fb2216c`, step 2e's last commit), on Linux with the installed Chrome, Node 22.24, two cores. Everything was run first on `40c417c`, before step 2e landed, and again on this tree; what 2e mended is not listed. Findings 1, 3 and 4 were run once more on `ce5ab3b`, with step 3a in: they stand, on the same lines. Fresh clones: one left unbuilt, one built, one scratch copy for the put-backs. Pages and projects of this chat's own were made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Phase 0, (1) the five checks against their copies | Clean: 11 of 11 put-backs refused, each by its own check |
| Phase 0, (2) what was removed is nowhere | Not clean: the pipe is refused everywhere, but its reader's words survive and its advice is wrong (finding 3); the two readers of a page differ by one attribute (finding 5). The other runs are clean |
| Phase 0, (3) the check on a fresh clone | Clean |
| Phase 0, (3) the e2e suite | Not clean: a file fails that "Bugs" does not list (finding 4). The whole suite was not run: 81 of its 182 files are in no pass since the first one on phase 0, and a full run is Dan's to ask for |
| Step 2a, (1) and (2) the rule and its put-backs | Clean: 13 of 13 put-backs refused, naming the file and the line; its test passes |
| Step 2a, (3) by search, what no rule reads | Not clean: 27 labels are left (finding 1), and three of the four pages say things the program does not do (finding 2) |

Neither line can be struck yet.

## Findings, most important first

### 1. Twenty-seven build labels are left, in forms the rule does not read

`npm run check:leftovers` passes with all of them on main.

| Where | How many | Which |
| --- | --- | --- |
| Comments | 11 | in the program: `src/agent/drivestep.ts` 57 (G-1), `src/agent/ops.ts` 1056 (B-2), `src/agent/sessions.ts` 200 (I-1), `src/workbench/site/app.js` 2580 and `src/workbench/site/blocks.js` 28 and 527 (new call 2); in tests and scripts: `src/agent/attention.e2e.ts` 2 (G-5) and 135 (B-2), `src/agent/dialog.test.ts` 182 (two checks of the hand-run plan, not written as code), `src/driver-windows/notepad.e2e.ts` 30 (G-4), `scripts/visibility-torture.mjs` 116 (call 19) |
| Test names | 10 | `src/agent/agent.e2e.ts` 245 (call 14), `src/agent/dialog.test.ts` 65 (G-1), `src/driver-windows/windows.test.ts` 809 (j2), `src/snapshot/evidence.test.ts` 123 (call 12), `src/snapshot/fp.test.ts` 28 (G-8), `src/steps/markers.e2e.ts` 58 (call 19) and 102 (calls 20 and 16), `src/workbench/check.test.ts` 99 (R8-19e), `src/workbench/overlaypanel.e2e.ts` 201 (R8-19b) and 341 (R8-19c) |
| What a skipped test says | 2 | G207, in `src/driver-windows/notepad.e2e.ts` 54 and `examples/consumer/tests/playblocks-self-tests/S45-windows-apps.spec.ts` 38 |
| Words of a test's data | 4 | the page titles P67, P68 and P70, each the number of the phase its file was once named for (`src/agent/statedigest.e2e.ts` 18, `src/agent/pagetools.e2e.ts` 12, `src/agent/livepage.e2e.ts` 23, 87 and 92); two tabs named after who found the case, `scripts/fixtures/visibility/index.html` 247 |

Why the rule (`scripts/leftover-labels.ts`) passes them: a call counts only as a "judgment call" or a "held call"; an id needs its number right after its letters, so `G-5` is none, and may not end in a letter, so `R8-19e` is none; a test's strings, bar its name, are not read.

Tried on the scratch copy: with `call` read alone or after "new", a capital with a hyphen and a number, and a letter allowed at the end of an id, the check names 20 of the 21 labels in comments and test names (all but `j2`) and gives five false hits: the order ids `A-1` and `A-2` (`examples/consumer/flows/orders.ts` 4), the curve `P-256` (`src/remote/cert.ts` 5) and "Call 1" to "Call 3" (`src/workbench/channel.e2e.ts`), each a word to write as code or another way. The rule's own nine tests pass with it.

### 2. The module pages still say what the program does not do

Every line of the step language on the four pages was given to `grammar.read`, every name was looked for in the code, and the claims below were run.

`src/steps/README.md`:

- **Users.** "`User "Alice" clicks ...` runs in Alice's own browser context … logins are saved under `playblocks-results/.auth` and reused when their check passes." Run in a test, the click lands on the test's own page and the browser still has one context. A user is information only (principle 16; `src/steps/session.ts` says so). Nothing writes a `.auth` folder; `src/records/reporter.ts` 176 still deletes one as a run starts, with a comment about logins shared within a run.
- **Held keys.** "any of Shift, Control, Alt, Meta joined by + or -": the grammar has `shift-click`, `control-click`, `alt-click` and `meta-click`, one key each. Two keys joined either way are refused, and so is a capital (`Shift-click`).
- **Step pictures** are PNG, not JPEG (the attachments of a run say `image/png`; `attachScreenshot` in `src/steps/run.ts` says why).
- "In the Workbench it is the "press, by system" block": there is no such block (`grammar.words --kind block`).
- Said twice in one breath, where a removed wording was replaced by the one beside it: "a bare `save it as "x"` (or `save it as "x"`)", "`shift-click the "Row 3" Cell` or `shift-click ...`".
- "Combined element pills", "One joiner per pill", "the pill editor": the pill blocks went in step 1b.

`docs/reference/grammar-backbone-math.md`:

- Section 5.5: with no how-many word "a plural is every one, a singular the first found". Run on a page with two Save buttons: `click "Save" Button`, `click "Save" Buttons` and `click the "Save" Buttons` all stop with `2 elements match Button "Save"`. A plural is every one in a check (`ensure the Checkboxes are checked` fails with 1 of 2), not in an action.
- Section 9: "`catalog.test.ts` fails until `npm run backbone` has run after a type changes". It never does. A type renamed or given another name fails `src/backbone/backbone.test.ts` ("the kept proof is current"); a type whose tags change fails neither, since tags are not in the proof's hash.

`src/backbone/README.md`:

- "`npx playblocks grammar.prove` … answers from the kept proof when no definition changed". The built package does not hold `proof.json`, so that command builds the proof each time (`"from":"run","stored":"missing"`, 0.8 s); only the source run in this repository answers from it. Either `scripts/copy-assets.ts` copies the file or the page says so.
- Its list of tests leaves out `pieces.test.ts`.

`src/spec-steps/README.md` holds as written.

Two comments were broken as a pointer was taken out of them: `src/backbone/definitions.ts` lines 2 and 4 ("would write one (// section 3)", "How to read it:. What each word"), and `src/records/shots.ts` 345 ("looked the same .").

### 3. A pipe is refused, and the program still speaks its language

`resolve`, `template.check`, `check` and the Workbench's Save refuse `{{name | upper}}` alike, and a pipe inside quotes or as an argument is text. What is left:

- **After a source, the message offers the pipe.** `{{env:HOME | upper}}`, and the same after `secret:` and `file:`, is refused with `expected the end, or "|" and a function at position 10` (`parseExpr` in `src/template/expr.ts`). The reader of a source's key still stops at `|` and still takes `\|` as its escape.
- **The advice does not work.** `{{name | upper}}` is told "an expression goes inside parentheses, (name | upper)"; written that way it is refused again (`Expected ")", got "|"`). The status page counts this advice as gone.
- **The hint reads in front of the pipe.** `hints` on `save "{{name | upper}}" as "x"` says `{{name}} is not saved before this step`, and nothing of the reference that cannot be read (the pattern of the hint `unknown-key` in `src/steps/hints.ts` takes a name before a space).
- **The canvas shows nothing.** The value block of a refused reference is an ordinary chip, with no mark on the chip, the value or the line; the only word on the line is the hint above. Save is the first to say it. The pill's own template check went with the pills (step 1b), and step 3a brought back masking there, not this.
- `README.md` line 44 says "no pipes", and a test in `src/template/template.test.ts` (line 44) is named for "the old pipes".

### 4. `src/workbench/defsops.e2e.ts` fails, and no list names it

Its fourth test gives the tag `mouse` to `hover over` alone, takes the tag out of the menus and expects `click` to stay. Since `aa077c4` (2026-12-18, every word says the tag it needs) PlayBlocks gives `mouse` to `click` too, so `click` leaves the menus as it should, and the test's expectation is what is wrong (line 166). No pass had run the file.

That is the finding behind it: of the 182 e2e files, the passes 1f, 2c and this one name or ran 101. The other 81, 47 of them the Workbench's, are in no pass since the first one on phase 0 ran the whole suite, before phases 1 to 6; a builder may have run some of them alone. The line's own test, "the whole e2e suite fails only on the files listed", can be answered only by the full run, which Dan asks for. By this machine's times (46 files in 11 minutes) it is about 45 minutes.

### 5. The reader in the page leaves out a border's colour

On a page of 57,249 nodes (2,600 rows of fields, text areas, dropdowns, check boxes, links and buttons, 40 shadow roots of which 5 closed), and the same with a bordered frame, the two readers give the same 78,171 tags with every box, text, value, state and focus mark equal. One thing differs, on 5,241 tags: the outside reader writes `data-pb-border`, the reader in the page never does (`src/driver-browser/domsnap.ts` has it, `src/driver/capture.ts` does not). `src/snapshot/wordsfirst.ts` reads it to tell a message's severity by its colour: on a page with a toast in a red border, `the Toast AND severity=error` finds it in the outside reader's snapshot and nothing in the other's. That reader is used for print emulation and in a browser without DevTools. No test compares the two readers whole.

### 6. Seen on the way, outside both lines

- **A data file's own field `key` is taken as its key.** `data/license.yaml` holding `key: ABC-123` and `owner: Ada` is listed by `keys.list` as `ABC-123`, and `{{key: ABC-123}}` gives `{ owner: Ada }`, the field gone; `{{license}}` gives both fields. The code says why: "`$key`, or the older `key:`" (`src/data/catalog.ts` 128 and 173). `$key` is the one way a file names its key (`AGENTS.md`), so the second goes, the message at line 157 with it.
- Code that still allows for files or hosts from before: a step picture ending in `.jpg` (`src/records/evidence.ts` 584, `src/records/shots.ts` 54), a hub that cannot answer `/stop` (`src/agent/client.ts` 235), a snapshot without its place (`src/snapshot/model.ts` 28), a dashboard index without a table (`src/dashboard/site/app.js` 70). Nobody has such files; each is a line or two.
- A check with `the` holds when two things fit: `ensure the "Save" Button is visible` passes on a page with two, where `click the "Save" Button` stops. The word's own explanation says "exactly one must be found".

## Each line, as run

### Phase 0, (1) the checks

Each alone on the scratch copy, the file restored after it; all refused, by the check named.

| Put back | Check |
| --- | --- |
| An exported function nobody imports | `check:exports` |
| `['visible', 'hidden']` in `src/workbench/site/app.js` | `check:page-words` ("lists 2 state words of the grammar") |
| `under the "Ads" Heading, ...` in `guide/writing.md`; a file `stage7.ts`; a dated comment; a test name with a build's number | `check:leftovers` |
| A unit test calling `freshProject` | `check:pack` |
| An unused import, an unused parameter, an unused variable in a page script | lint (`noUnusedImports`, `noUnusedFunctionParameters`, `noUnusedVariables`) |
| A stray `.screenshot(` call | `src/driver-browser/shot.test.ts` |

### Phase 0, (2) by running

- **The pipe**: finding 3.
- **The table block.** In the Workbench, each of its five places chosen and the file saved; `grammar.read` reads all five lines (no place, `to the step`, `to the parent`, `to the test`, `to the run`).
- **The claim menu** of a check block offers 55: the 41 states of `grammar.words --kind state --here`, `is` with a value, and the 13 `claims` of the schema; nothing more, nothing missing.
- **No spell check.** Of the 53 addresses the Workbench asks for, 41 of them scripts, none is one, and no global or element is; the only library script it loads is the reference reader.
- **`hints` and `sentence.fits`.** The 12 verbs with a need on the 150 types: the reader, the hint, `sentence.fits --thing` and `--phrase` agree on 1,800 of 1,800, `Element` included (the first pass's finding 2 is mended).
- **The big page.** Read from outside in 1.7 to 2.3 s with no script world made in the tab; at the level `outside` the same markup byte for byte, and the reader in the page refused, naming the level `page` (about 10 s where it may run). Finding 5 for the difference. The focus and the boxes in a frame agree (the first pass's finding 3 is mended).
- **By search**: `splitPipes`, `parseFilter`, the piped branch, `OLD_START`, `HUGE_NODES`, `SAVE_TARGETS`, `CHECK_STATES`, `SYMBOLS` and the passive lock are in no file.

### Phase 0, (3)

- `npm run check` on a fresh clone, `npm ci` only: exit 0, no `dist` before or after, nothing changed in the tree.
- 46 e2e files, each alone, on the built package: those phase 0's changes and step 2a's commit touch, and those "Bugs" listed. 45 pass (`src/driver-windows/notepad.e2e.ts` skips itself off Windows); `src/workbench/defsops.e2e.ts` fails (finding 4). `src/config/consumer.e2e.ts` passes whole, S53 and S55 included.

### Step 2a

- (1) `node --test scripts/leftover-labels.test.ts`: 9 of 9.
- (2) Put back alone, each refused by `npm run check:leftovers` with its file and line: `(Phase 3)` in the style sheet, the C# helper, the Python helper, the Mac helper, `kitchen.html` and `ci.yml`; `(G131)` in an operation's description; `(batch 11)` in an `about`; `W12:` before a comment; a credit with a date in `src/steps/README.md` and in `guide/workbench.md`; a name in front of a test's name; a comment in `src/steps/bind.ts` with a word of `HISTORY`.
- (3) The search: every tracked text file but the records, the vendored files and the corpora, for dates, numbered builds, ids of one to three letters with or without a hyphen, names, and some thirty words that tell of the past, each hit read: finding 1. The dates and names left are samples, protocol versions and places. The pages: finding 2; the rest of what they say that was tried holds (the 24 rules of the write-up's section 7, its tables of kinds, families and templates, the project example of the backbone page with what it may not take out, the times, conversions and truth rules, the settings' defaults, `repeat`, `works`, `throttle`, `eachRow`, `parked`, the keys, the network and the Clock).

Not tried: the pages' claims about ReportPortal, audits, remote machines, suites and the failure recording, beyond the names they use.
