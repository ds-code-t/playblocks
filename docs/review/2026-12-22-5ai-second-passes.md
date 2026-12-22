# Step 5ai: the second passes of steps 5aa, 5ad, 5s and 5z

Chat `pass-5ai-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5aa (a date the page writes back), 5ad (what a test leaves for its end), 5s (secrets typed plain, in pictures and in an app's window) and 5z (a project's own definitions that stop every test) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `7835069c` (step 5s's first push in it), and `311280a1` (all of 5s, and 5x) for points (2) to (4) of 5s, on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 5 were run again at `1d513f2f` (steps 5x, 5y and 6a.5 in it) and stand. "Before" a step is the commit in front of it, built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, served from this machine on two sites; the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5aa** (1) the guards and the four put-backs | hold: each put-back fails `dateparts.e2e.ts` |
| (2) a page that writes the field back 1 to 190 ms after each key | not clean: no step passed with another value in 160 random cases on a page, in a frame and in a frame of another site, but 28 passed with the field **empty**. Four of them are a date that ends in 0 (finding 2), the others the call the step listed (finding 7) |
| (3) a real field that formats, clamps, moves the focus | holds for the events: none tells of an empty field, and the value goes in once. A stray `0` can land in the next field (finding 2) |
| **5ad** (1) the guards and the five put-backs | four of five fail their guard; the page fixture without `endOfTest` fails none (finding 8) |
| (2) cleanups in every place a test can end | hold for 32 tests, in one worker and in two. Not clean: a background run that a cleanup starts can go on into the next test (finding 1) |
| (3) a password a cleanup types | holds: in no file of the run |
| (4) the diagnosis is of the failure | the kept page, the pictures, the summary and the glance are. `diagnosis.md` tells the cleanup's steps as the last ones (finding 5) |
| **5s** (1) the guards and the eight put-backs | hold: each fails one |
| (2) a plain password, twenty ways, with every reporter | in no file but the spec and its copy, and Playwright's `blob` report (finding 3) |
| (3) by pixels | holds: no red in any picture where a step typed the secret, and the rest of the page is seen |
| (4) a masked reply of 5,000 rows | holds: 2.6 to 3.2 s with the mask, 2.5 to 3.0 s without |
| (5) on Windows | not run here |
| **5z** (1) the guards and the four put-backs | hold: each fails one |
| (2) a definition of each kind | holds for 166 definitions of 35 kinds: a plain test runs or stops as `check` says, and with the four kinds the tools read it always runs |
| (3) each word switched off and given back | holds for 208 of 213 words; the other five cannot be given at all (finding 4) |
| (4) three profiles deep, against a model | holds: 1,000 random projects, 9,000 questions, none wrong |
| (5) in the window | names, help, group, colour, a value's look, "off", the tutorials and the shortcuts list follow the project. A command's menu does not (finding 6) |

No line can be struck. Finding 1 comes first: a step of one test presses in the page of the next. It is so before step 5ad too. Finding 2 is step 5aa's own and has a step in the plan (5aj). Findings 1 and 3 to 8 are in no step; 3 stands beside step 5al, which has the same report for a secret marked late.

## Findings, most important first

### 1. A background run that a cleanup starts goes on into the next test, and presses there

```ts
test('C', async () => {
  afterTest('starts one', () => { inBackground('late', async () => { await wait(700); await pb('click the "Add" Button'); }); });
});
test('D', async ({ page }) => { await page.goto('/D'); … });
```

C passes. Its click lands on D's page, D's record lists it as a step of D, and D's counter stands at 2 where the test pressed once. Where the late run fails, nobody is told: C has passed and the error is gone. It is so each time (`wait` of 700 ms), before step 5ad too.

It needs a test that asks for no `page` and no `context` (one that only calls services, or opens its browsers with a step). `endOfTest` (`src/steps/fixture.ts`) waits for the background runs and then runs the cleanups. A test with a page is asked twice more, by the `context` and by `_pbActors`, so what a cleanup started is waited for there, and its failure told. A test with no page is asked once.

My recommendation: `endOfTest` goes on until neither a background run nor a cleanup is left, each time it is asked. And a step that runs once its test is over is refused, whatever started it (`{{…}} ran after the test "C" had ended`), so that no path is left on which it acts in another test.

### 2. A date that ends in 0 is left empty on a page that writes it back, and the step passes

Step 5aj's, told to the lead while this pass ran. The page is a form whose store hands back what the field said: `f.oninput = () => { const v = f.value; setTimeout(() => { f.value = v; }, D); }`.

| Typed | D of 2 to 190 ms, field empty or holding 2025-06-07 | Before 5aa |
| --- | --- | --- |
| `2030-03-14`, `2000-03-14`, `2020-10-20` | empty in 38 of 42, **the step passes** | right |
| `2027-03-14` | right in 14 of 14 | right |
| a month and a week of 2030 | empty in 6 of 6 | |
| `2027-05-10` over a date in a Japanese browser (the day comes last) | empty in 2 of 3 | |

On a live session `step 'enter "2030-03-14" into the "Day" Date Box'` answers ok, `nothing changed`, and the field is empty.

The cause: before a last `0`, `beforeLast` (`src/driver-browser/dateparts.ts`) waits until the field holds still. By then the page has written its own echoes, so the part starts anew, and a `0` typed alone makes it 0, which empties the field. The page echoes that, and `wrong` takes an empty field for one the page has taken, since `203` was what had been typed.

The same wait has a second effect. On a page that moves the focus to the next field 80 ms after the date is whole, `2030-03-14` over an older date puts its last `0` into the next field. The step then types the date again and passes, with `0` left in the other field. Before 5aa it does not.

Tried in a scratch copy: a last part that ends in 0 typed at once with its 0 is right in 44 of 48, for D from 1 to 190 ms, and `dateparts.e2e.ts` passes. The other four (D of 1 and 5 ms) need the second half: an empty field counts as taken only where the field was seen to hold the whole value. An `input` listener in PlayBlocks' own world knows that for certain, where looks from outside can come too late.

### 3. A password written in a line stands in clear in Playwright's blob report

With `['blob', …]` among the reporters, `report.jsonl` in the zip holds `enter "enterZq9kk5P" into the "Password" Textbox` as the title of the step, for all of the ways in which the line itself says the password: `enter`, `paste`, `set … to`, a verb of the project's own, in a loop, under `try` and `verify`, in a frame, a web component, a card's, a code's or a project's own secret field. The list, JSON, JUnit and HTML reports and PlayBlocks' own are clean, on a passing and on a failing test.

The others write at the end, when the value is known. Blob writes each event as it comes, and a step begins before its field is found. It is the report that runs on several machines hand on to `merge-reports`, so it is kept as a build artifact, and the merged HTML has the password too. A line that says `{{acc.pass}}` is clean.

My recommendation: the title is masked by what the line says before the step begins. The parser knows that a text goes into a thing called `Password`, `PIN` or `card number`, and the rule for a secret field's words is one already (`src/driver/secret.ts`). What only the page can tell stays as it is, and the guide says so.

The same would mend a neighbour: where the field's name is misspelt (`into the "Passwort" Textbox`), or it is not there yet, the line fails with the password in its message, in every report, `log.jsonl`, `history.db` and `library.db`. A failing login is when a report is sent round.

### 4. Five of PlayBlocks' words cannot be changed by a project

`set`, `clear`, `before`, `after` and `between`: any definition that starts from PlayBlocks' own stops every step.

```ts
export default define('verb', 'set', { above: true, about: 'Ours.' });
// profiles/default/verbs/set.ts: "needs" is text, not {"thing":"settable"}
```

The same for `above: 'PlayBlocks'` in a profile inside one that switched the word off, so `set`, once off, cannot be given back. `check` says the same words. The part `needs` is described as a text (`src/steps/wordkinds.ts`), and these five hold a map of it (what the thing needs, what the value needs). It is against principle 25: the description of a definition does not say what a shipped one holds. It is so before step 5z too. A test that reads each shipped word against its own kind's parts would find the next one.

### 5. The written diagnosis tells the cleanup's steps as the last ones

A test fails at `click the "Nope" Button`; ten cleanups then press `Add` and type into `Name`. `diagnosis.md` says:

```
the last input on the page:
  #22 type input "Name" #name
last steps: "enter "tidy 1" into the "Name" Textbox" -> "click the "Add" Button" -> "enter "tidy 0" into the "Name" Textbox"
```

What was done before the failure is not in it. `diagnose` (`src/watch/watch.ts`) takes the last three rows of the whole test. It should take those up to the failure, which step 5ad made known (`stoppedBy` in `src/records/entries.ts`). Page errors, failed requests and console errors of a cleanup are counted in with the failure's the same way.

### 6. What a command says and the window does not do

- **`menu` is not heeded.** `define('command', 'help.styles', { above: true, menu: 'View', title: 'What the styles say' })`: the palette says `View ▸ What the styles say`, the item stays in Help, and View has none (`menusFollow` in `src/workbench/site/shell.js` looks the item up in every menu and leaves it where it is). Step 5z's calls say that a command takes another menu.
- **A command with a menu there is none of** (`menu: 'Mine'`) is in no menu, only in the palette and the shortcuts list.
- **A key that can never come** is shown and does nothing: `Shift+Ctrl+Y` (the window asks for `Ctrl+Shift+Y`) and `alt+y` (`Alt+Y`).
- **A key that is taken** (`Ctrl+S`) is shown for both commands; Save has it.
- **A `do` or an `op` there is none of** (`do: 'nothing:here'`) does nothing when it is chosen.
- `check` and `defs.add` say nothing of any of these.
- **`tutorial.list` knows nothing of the project** (`tutorials()` without the folder in `src/workbench/tutorialops.ts`): it lists the tutorial of a block that is off, which `tutorial.start` then refuses with `tutorial.list lists them`, and calls a renamed block by its old name. The window does both right.

### 7. A field that starts empty and is emptied again: the step passes

The call step 5aa listed ("on a page that lets nothing into an empty field the step passes and the field stays empty") is wider than it sounds. Of the 160 random cases, 24 are of this kind, and in 10 of them the page undoes only the first keys, or every other one: typed a second time the date would have stood, as it does in the same page where the field held a date before. The step says ok, and only a later check of the field tells.

My recommendation: with the listener of finding 2 the step knows whether the field ever held the whole value. If it did and is empty now, the page has taken it: leave it, and log one line, `the page emptied the field once it held "2027-03-14"`. If it did not, type it again.

### 8. No test notices that the page fixture ends the test

Without `await endOfTest(info, page)` in the `page` fixture (`src/steps/fixture.ts`), `testsend.e2e.ts` passes: the `context` fixture asks a moment later, while the pages are still open. What is lost is the note of what the test left in cookies and storage (the `state` event of phase `end`), which the page fixture alone can take. One line in `testsend.e2e.ts` that reads this event would guard it.

### 9. Small points

- **PlayBlocks' own words are masked in a reply** where a typed secret begins like them. After `act type n2 --text "actZq9kk2S"` the replies say `"******ion":"type"` for the key `action`, `******ed on n2`, and for a secret that begins with `age` `p******:` for `page:`. Three letters are enough while the page may still tell how it begins (a call of step 5e), and it lasts as long as the session host. An agent that reads `items[0].action` finds nothing. The keys of the reply, and the words PlayBlocks puts round a page's, are not the page's.
- **A page the test closed itself** fails with `reading this page in the page (no DevTools in this browser) needs the level page, and the level in force here is isolated`, in the test and in a cleanup. The step still waiting as a test's time ends says it too, as a second error. It should say that the page is closed.
- **`defs.add` says that every kind has `above`;** an element type refuses it (`a type needs a find rule`), and a file with it says `a element type is no file of its own`, though `off` for one is a file of its own. A type that a profile switches off is given back inside it only by a whole copy. Step 6c-1b moves the types.
- **`a article`, `a actor`, `a attention rule`, `a icon`** in the messages of a wrong definition; `src/steps/core.ts` has the rule for `an`.
- **A cleanup that fails satisfies `test.fail()`:** a test marked so whose body has begun to pass is not told of. It is so with Playwright's own `afterEach`.
- **A click in a frame that a style scales or zooms** runs out of time where the screen counts two pixels for one (`deviceScaleFactor: 2`). Plain Playwright's `locator.click` does the same on the same page, at any length of time. The step's failure says that the field is visible, and nothing of the cause.
- **`webServer: { command: 'node serve.mjs' }`** without `cwd` starts in `.playblocks/` under `npx playblocks test`, and in the project under plain Playwright, so there the server is not found.

## What was run

### Step 5aa

- (1) Put back alone: `settled` looking once, `02` typed for 2, no second typing, `undone` never true. Each fails the test of what a page writes back.
- (2) Ten ways a page writes a field back (its store echoes it, at once or once whole, with a jitter; the old value first and the new one later; the first keys undone, or every other; a debounce; never taken; a day less), four kinds of field with seconds, 1 to 189 ms, an empty field and a full one, on the page, in a frame and in a frame of another site: 160 cases by chance. 87 right, 45 refused with the part that is wrong, 28 passed with the field empty (findings 2 and 7). By hand 42 echoes of three years, 14 of 2027, 48 of other kinds and languages, three lines on a live session.
- (3) Eight fields with a second one beside them: formats, clamps while typing and on change, moves the focus at once and later, locks, draws itself anew, opens its calendar; two dates, over nothing and over a date. A date out of the range is refused with what the field holds.

### Step 5ad

- (1) Put back alone: the `context` fixture without its call, `keep` after the cleanups, `afterEnd` leaving `ended`, `isPlainStep` saying no: each fails its guard. The page fixture: finding 8.
- (2) 32 tests: `beforeEach`, a failing `afterEach`, a flow, a cleanup that leaves a cleanup three deep, twelve in a row, a second browser, a tab, an app opened by a cleanup or in focus as the test ends, a time-out, a retry, `test.fail()`, a skip on the way, a closed page, a soft failure, a plain `throw`, `fail the test`, background runs. After each a look at the browser the next test gets: no context, no page, no trace, no app left.
- (3) Four tests whose cleanup types a password, two on a page that writes it into its title, its console or its text: every file of the run and of `test-results` searched. Written in capitals in a text of the page's own it stands in Playwright's `error-context.md`, which is a call of step 5l's (a text of the page that writes it a way no field does).
- (4) One test with an audit, a dense timeline and ten cleanups of two steps.

### Step 5s

- (1) Put back alone: the eight of the line. `keepSecretsIn` doing nothing fails `maskplaces.e2e.ts` alone.
- (2) Twenty ways in, each in a passing and a failing test, with PlayBlocks', the list, JSON, JUnit, HTML and blob reporters and Playwright's pictures on: 1,368 files searched for each password in any case, the zips in the HTML and blob reports opened. On a session: `act` with `type`, `paste` and `fill`, and `step`.
- (3) A secret in bold red in a field's echo, a list, a summary, a button and a text box, inside frames of this site and another, one in another, with 16 styles made by chance (scaled, turned, skewed, tilted, zoomed, two at once), pictures `on` and `only-on-failure`, the window and the full page, at one, one and a half and two pixels for one, a test with two pages and a second browser: 600 pictures. Red stands only in those of four cases at more than one pixel for one where the step could not press the field (small points, and pass 5ae's frame in a frame) and plain code typed, which step 5s leaves out; once a step reads that field, the pictures after it are clean too.
- (4) Six tests of 5,000 rows in memory and 500 on the page, eight clicks, a check and a log line each.

### Step 5z

- (1) Put back alone: `tools` off the kinds, nothing `anew`, no look for another kind of the name, `unwritten` giving nothing.
- (2) For each of 35 kinds, each alone in a project: one of its own, the same with a part there is none of, the same twice, one that starts from a shipped one, one off; `check` and a plain test for each.
- (3) 213 words of the grammar, each with every shipped example read again (element and value types apart, which lie elsewhere).
- (4) A mode word, a state, a how-many word, an adverb and an order word, in each of three layers left out, given whole, given over the one above, given with other words alone, given with no meaning, for one type, for both, and given back by the name of PlayBlocks or of the project's layer; asked for anything, a Cell and a Row.
- (5) Eight commands, two blocks and three styles in one window: its menus, keys, palette, shortcuts list, Blocks tab, hover, style list and tutorials, and the operations behind them.
