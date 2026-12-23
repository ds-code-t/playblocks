# Step 5bn: the second pass

Chat `pass-5cj-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bn (names nothing was saved as, loops over a saved name, a thing named by its place, a field that takes nothing, signs after the run, names cut short) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `ea2be422` (step 5bb on 5bn), on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 7 were run again at `492fb5d9` (steps 5bw, 6d-3, 6b-7, 5cb and a part of 5cf in it) and stand. "Older" means that the tree before the step (`88126498~1`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The mends of findings 4 to 7 were tried together in one copy: all ten guards of the line, 793 unit tests (`src/steps`, `src/snapshot`, `src/lexicon`, `src/template`, `check.test.ts`) and three more browser files pass with them. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the 15 put-backs | hold: each fails a guard, for its own reason. Three beside them go unnoticed (small points) |
| (2) 29 kinds of name under 30 questions | a name nobody saved, or whose line is over, stops a check as the calls say, on either side of a comparison, and a test and a session agree in all but what the calls name. **Not clean: a condition on such a name alone, `pb.test`, a name in backticks, the rows of a list nobody saved, a name let go (finding 4)** |
| (3) 78 loops over what lines saved, on a page and a session | right, in the order saved, with things and values mixed and some gone. One in another browser stops the loop and says so. **Not clean: a name written in backticks (finding 6)** |
| (4) 12 ways to save by a place, ten changes of the page, rows with ids, with keys and with neither | 1,440 cases: right but for **a place that stands in front of the line (finding 2)** |
| (5) 64 fields, most of them masks of 12 libraries, empty, begun and full | none that took the text fails. **Not clean: Inputmask, which the step breaks (finding 1)**; other masks are as they were (finding 8) |
| (6) names of 60 to 700 letters, and 150 cut names of 11 real pages | a refusal gives the whole name, and a step takes it. **Not clean: a paragraph with a link in it, a check of words, and a Cell (finding 5)** |
| (7) things with no name in 14 kinds of row | 758 of 1,008 lines right, against 428 before; pressed in the wrong place 2, against 68. **Not clean: a page that says the row's words before the row does (finding 3)** |
| (8) 36 signs of five libraries, light and dark, at 1, 1.5 and 2 | 207 of 234 as they should be, toasts that fade in and large signs among them, and nothing rings on the clean pages (small points) |
| (9) `check` | right where specs and flows give the names. **Not clean: it asks about names that a fixture, a custom step or a profile gives (finding 7)** |

The line cannot be struck yet. **To fix first: 1 and 2, which are step 5ct's; then 3, where a press lands beside the row and passes; and 4.**

## Findings, most important first

### 1. Into a field of Inputmask that shows its blanks, `enter` writes a wrong text, and passes (new; step 5ct's)

| The field | The line | By hand, and before the step | Now |
| --- | --- | --- | --- |
| `+1 (___) ___-____` (blanks kept on leaving) | `enter "5551234567"` | `+1 (555) 123-4567` | **`+1 (___) ___-_555`, passes** |
| `+1 (555) 12_-____` | `enter "34567"`, `paste` | `+1 (555) 123-4567` | **`+1 (555) 12_-_345`, passes** |
| `24/12/____` | `enter "1999"` | `24/12/1999` | `24/12/999_`, or fails: `it took none of the text` |
| an email mask, empty | `enter "ada@example.com"` | `ada@example.com` | **`_@_._adaexample.com`, passes** |

Six of six wrong where six of six were right, on a page and on a session. No End is pressed any more where blanks show (`textIn` in `src/steps/input.ts`), and Inputmask puts the caret in its place in a turn of its own after the press, so the first letters go in where the press left it. Whether it is in time hangs on the machine.

Tried: a wait of 50 ms after the press where blanks show. Then all of these are right, IMask and react-number-format stay right, and `blanksfield.e2e.ts` passes. A guard wants a mask that moves the caret by a timer; the one there moves it at once.

### 2. A place in front of the line leads to the next row once the row is gone, and a press in it passes (older; step 5ct's)

```ts
await pb('in the last Row, save the "Pick" Button as "x"');
// the row is deleted
await pb('click {{x}}');   // presses Pick in the row that is last now, and passes
```

| Saved by | Then |
| --- | --- |
| `save the "Pick" Button in the last Row as "x"`, and ten more ways with the place in the thing's own words | stops, as the call says |
| `in the last Row, save …`, `in the 4th Row, save …`, `in the last Row:` with the line under it | **on a page, presses in another row**; on a session it stops with four rows, and step 5ct finds it pressing with two |
| `save the checked Checkbox as "x"`, `save the Row containing the checked Checkbox as "x"`, and another is ticked by then | **presses that one**, on a page and on a session |

`{{x}} does not exist` holds at the same time. `toldByPlace` in `src/steps/named.ts` reads the thing's words, and the place in front is kept beside them with words of its own, which find the row that is last now.

Tried: `keepPlace` calls `place.stay()` before `place.settle()`, as the next phrase would. Then the second row of the table stops as the first does, and `named.e2e.ts` and `held.e2e.ts` pass. The third row is left: a state is as true of another one as a place is. The run log warns that the other way of finding was used, and nothing stops.

### 3. A row with no markup is where the page says its words first (older; for a thing with no name, new)

A list of `div` rows, and a line above it: `Signed in as Di [Log out]`.

| The line | What it does |
| --- | --- |
| `click the 1st Button in the Row containing "Di"`, `click the Button in …` | **presses Log out, and passes** |
| `click every Button in the Row containing "Di"` | **the same** |
| `ensure no "Delete" Button in the Row containing "Di" exists` | **holds**, with Delete in the row |

On a page and on a session. A row with no markup is the band of its words (a call of its own), and `rowBand` in `src/snapshot/wordsfirst.ts` takes the first text of the page that says them. An account menu with the person's own name above a list of people is an ordinary page.

Tried: the bands of every text that says the words. Then the third line fails, as it should, and `the Button` asks which of the two; the guard and 147 unit tests pass. `every` and `1st` still take the header's. So my recommendation: several bands are several rows, and `the Row` of two asks, as it does in a table.

Such a row is one only in front of something in it. `ensure no Row containing "Di" exists` holds with the row there, `in the Row containing "Di", …` finds none, and `for any Checkbox in the Row containing "Di", click it` ticks nothing and passes. The call says the first half; the check that a row is gone deserves a refusal that says so.

### 4. Questions about a name that still answer where a check should stop

`d` is given by `ensure the "Saving" Dialog is visible as "d"`, a line that is over, and the dialog is open; `ordrs` is misspelt.

| The line | What it does | |
| --- | --- | --- |
| `if {{d}}, …`, `if {{d}} has a value, …`, `until {{d}} is false: …` | answers as if nothing were there | older |
| `pb.test('{{d}} exists')`, `pb.test('{{d}} does not exist')` | **`false` to both** | new for the second |
| ``ensure {{`d`}} does not exist``, `ensure {{2nd}} does not exist` | **holds** | older |
| `ensure no Data Row in {{ordrs}} contains "x"`, `… exists` | **holds** | older |
| `save "x" as "k"`, `forget {{k}}`, `ensure {{k}} does not exist` | **stops: `nothing saved that value before this step`** | new |

The call says that every question about a name that is over stops, in an `if` too; a condition on the value alone goes past it (`truthHere` in `src/steps/lexrun.ts`), and `pb.test` takes the refusal for a no (`lineHolds` in `src/steps/run.ts`). The backticks are how the Workbench writes a name with a dot. The last row is the one way to check that `forget` did its work, and something was saved there.

Tried, a few lines each: `truthHere` asks `nameAsked`; `lineHolds` throws `E_TEMPLATE` on; a name in backticks, or one that begins with a digit, is read as a name (`beginnings` and `nameKnown` in `src/steps/slots.ts`); `namesAsked` asks about the value a Data Row is looked for in; a name that was let go counts as known. Then each line above stops, the last holds, and the rest of 164 lines answer as they did.

### 5. A cut name that is not known as one, words of a check that are not asked, and a Cell (older)

| What an agent takes from `snap` | The line | |
| --- | --- | --- |
| `text "In 1997, President Bill imposed a trade embargo against …"`, where the page has a link, `Clinton`, after `Bill` | `ensure the "…" Text does not exist`, `is not visible`, `no "…" Text exists` | **holds, with the text there** |
| any cut name | `ensure no Text contains "…"`, `ensure the 1st Link is not "…"` | **holds** |
| the whole name of a Cell under a heading, as the refusal of its cut one gives it | `ensure the "…" Cell does not exist` | **holds, with the cell there** |

The first is 23 of the 150 cut names of the real pages. The outline says a paragraph's own words and leaves out those of the links in it, so what it says stands nowhere on the page, and `goesOn` in `src/snapshot/query.ts` looks for a name that begins so. Tried: it asks the outline's own words too (`wordsOn`), and gives the whole text. Then all 108 names of eight pages asked again are known, and 106 whole ones work: one stands twice, and one is a name nobody sees (small points).

The second is every cut name, 214 of 214. `ensure no Text contains` is the usual way to write that something is gone, and only names are asked, not the words a claim compares with. My recommendation: a text in a claim that ends as an outline cuts one is asked of `cutName` where the claim's answer is no. Not tried.

The third is what an agent writes next: such a cell is called by its heading. An action says so (`the Cell containing "…"`); the refusal of the cut name, and a check, do not. My recommendation: the refusal of a cut name gives a Cell under a heading in the words that find it.

### 6. A loop over a name in backticks goes through the last alone, and passes (older)

After `save every Row as "my-rows"`, on four rows:

| The loop | Rows it works |
| --- | --- |
| `for {{my-rows}} as "r", …`, `for {{my rows}} …`, `for {{page.rows}} …` | all four |
| ``for {{`my-rows`}} as "r", …`` | **the last alone** |
| `for {{2nd}} …`, `for {{zurück}} …`, `for {{test: rows}} …`, `for {{run: rows}} …` | **the last alone** |

`savedEach` in `src/steps/loop.ts` knows a name by plain Latin letters. Tried: letters of any alphabet, a digit in front, and backticks taken off. Then the first four are right; the last two, which say where to look, are left.

### 7. `check` asks about names that the project gives (new)

A test that passes, and five lines of it that `check` asks about: `nothing in the project saves "…" or gives it another way`.

| What gives the name | |
| --- | --- |
| a fixture (`test.extend` in `fixtures.ts`), or a helper the specs import | asked |
| a custom step's `run` | asked |
| a line in a profile's body (`whenever a step starts, save "w" as "byWhenever"`) | asked |
| `insert "x" into {{basket}}`, `set {{fresh}} to "1"`, which make the name | asked, there and after |
| a flow, a hook in a spec, `data.set` between steps, data files, a run's key, a named step | known |

`namesKept` is given the specs and the flow files alone (`specFiles` in `src/workbench/ops.ts`). Tried: every script of the project. Then the first three are known and each real slip is still found. The fourth is `namesGiven` in `src/steps/namecheck.ts`. A name with a reference in it (`save "x" as "dyn-${t}"` in code) is asked about too.

It says nothing of a slip in backticks, in `$count(…)` or behind a `$`, nor of one with an accent in it.

### 8. Masks that go wrong as before (older)

| The field | What `enter` does |
| --- | --- |
| jquery-mask-plugin, @react-input/mask | **a jumbled value, and passes** (`4539148803436467` gives `4539 4880 4364 7631`; `set` too): the caret moves by a timer after each key, and plain Playwright typing with no pause does the same |
| IMask, `NR 2026-____/A` | **`4711` gives `NR 2026-___7/A`, and passes**: a letter stands after the blanks, so End is pressed |
| IMask with other marks for its blanks (`0`, `X`, and once begun `#`, `•`, a space), or single ones (`ID-_-_-_-_`); AutoNumeric's `$0.00` | fails, and says that the field took none of it, where by hand it goes in |

`paste` is right in jquery-mask-plugin and in the second.

### 9. Small points

- **Put-backs that no guard notices:** `noteGiven` for a loop's name (`nameMember` in `src/steps/run.ts`), the reference of its own that a kept element gets in a loop (`named` in `src/steps/ondriver.ts` and `run.ts`), and `asked` of `pb.test`.
- **Signs that ring nothing after the run:** Ant Design's yellow circle of 14 pixels at a density of 1.5, in an alert and beside a field (at 1 and 2 it rings); Carbon's error, a red circle with one stroke; Fluent's toast with a warning, light, at 2. Fluent's others were known.
- **A text with a reference in it is not asked:** `ensure "Hi {{nobody}}" is not "Zed"` holds; the step is flagged as unfilled. So do `ensure {{$count(rowz)}} is 0`, `{{$NOPE}} is empty` and `{{run: tokn}} is empty`, which the calls do not say.
- **The cut name of a thing whose name nobody sees** (a link round a picture, by the picture's text; an `aria-label`) is refused with the whole one, which a step takes as little, and without a word of why.
- **`save {{d}} as "kept"`** after the line that gave `d` saves nothing, and passes.
- **`wait for {{d}}`** advises quotes, and does not say that the name is over. **`for {{n}} of {{rows}}`** says that `2` is nothing on the page.
- **A loop whose last save was nothing** (`save {{nobody}} as "rows"`) says that there is nothing to repeat for, with the others there.
- **A tall row with its words on top and its buttons below** has a band that misses them, so `ensure no Button in the Row containing "Di" is visible` holds.
- **A title the page itself cuts** at 57 to 60 or 77 to 80 letters: that it is gone cannot be asked where the whole one stands elsewhere, in a heading say. Its other cuts can.

## What was run

- (1) The ten files once; the 15 put-backs of the line and 15 beside them. What each failed with was read.
- (2) 3,339 lines in one test (a check, in quotes, in an `if`, by `pb.test`) and 2,469 on a session, by what the name is: nobody's, over, a part that is not there, an empty text, nothing, a list, a map, a kept thing, with a layer, a function, backticks. Then 60 lines with the name on the other side, in a thing's name and in a text, on both; and in flows, groups, hooks, nested steps, named and keyed runs, in the background, and saved to the run by a test in another worker.
- (3) 78 by hand, each on both; rows of two browsers in a test.
- (4) 720 on a page and 720 on a session, against what plain Playwright pressed before the change; then 25 more ways to say a place or a state, three changes each, on both.
- (5) 381 lines at each of the two trees, against keys typed by hand with a pause; those of Inputmask six times over. Inputmask, IMask, react-imask, cleave.js, react-number-format, @react-input/mask and /number-format, jquery-mask-plugin, maska, AutoNumeric, Maskito and vanilla-masker; and fields that change capitals, trim, count, hand their text on, or answer late.
- (6) This chat's own page (links, buttons, headings, items, cells and boxes of 13 lengths) and pages that Mozilla's Readability keeps for its tests, without their scripts, up to 14 names of each, in 14 wordings. On a page alone.
- (7) 1,008 lines on a page at each of the two trees, 69 on three layouts on both a page and a session.
- (8) Material UI 5, Ant Design 5, Bootstrap 5, Carbon and Fluent 9 bundled from their packages, one failing test for each; the clean pages have orange and yellow circles with `I`, `l`, `1`, `i`, `?`, a star and a coin, and red diamonds with a letter x, `+`, a digit and nothing. Only what rang after the run was read, not live, and not what it costs.
- (9) Two small projects of this chat's own, one of which was run too, and the demo project, where it asks only about a name that a spec leaves unsaved on purpose.
