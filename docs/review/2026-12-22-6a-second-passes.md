# Steps 6a.2 to 6a.5: the second passes

Chat `pass-6a-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 6a.2 (members), 6a.3 (values kept), 6a.4 (values built and found) and 6a.5 (slots) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `0a5d24bf`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of each finding was run again at `273603b4` (step 5ay in it) and at `3dbf634c` (step 5ao's last part) and stands. "New" means that the step brought it, "older" that the tree before the step does the same: the commit in front of each of the four steps was run beside it. Each put-back was made alone in a scratch copy. Some 1,300 lines ran on pages of this chat's own, most of them on a page and on a session, the rest in projects made as `freshProject` makes one, and in the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **6a.2** (1) the guards and the five put-backs | hold: each fails one. The first of a group alone fails `members.e2e.ts` on a page and `oneanswer.e2e.ts` on a session |
| (2) `S70` of the demo | holds, 8 of 8 |
| (3) no line reads a part without its possessive | holds but for one: `docs/reference/grammar-backbone-math.md`, line 98 (the Row label, as an example of a part) |
| Beside the line: members read, checked, narrowed by, looped over, on a page, a session and in the app | not clean: a secret in a failure's message (finding 1), a saved list after `is none of` (5), a Dialog's members (8), loops (12), words nobody sees (14) |
| **6a.3** (1) the guards and the six put-backs | the guards hold; five put-backs fail one. The sixth fails none (finding 15) |
| (2) saved to the run in one test, used in another worker under another locale | holds for a date, money, amounts of time and size, a percentage, a phone, a colour, a time, a number, a reply, a map of them, a Row and all Rows, an order's Section: 43 of 43 lines that ask them. Not for a pattern (finding 6) nor a masked value (7) |
| (3) no reader parses a value by itself | holds |
| 130 expressions with typed sides | hold, but for a bare number and an amount of time (finding 11) |
| Beside the line: a thing on the page held against a saved value | not clean: `is` compares the letters (finding 2) |
| **6a.4** (1) the guards and the nine put-backs | the guards hold; eight put-backs fail one. The ninth fails none (finding 15) |
| (2) each line of its group, right, wrong, two, none, masked, a list, in each place a value stands | the values are right in every line tried, 75 sums among them. Not clean: what is kept of several (10), a given value in a condition (13), the Page (9) |
| (3) the end of a month, a year and the clock's change, two currencies, `builtin:eu` | holds (60 lines), with small points |
| (4) in the Workbench | holds: 50 lines open as blocks and save byte for byte, 34 of 34 values changed beside the new words leave the rest as it was |
| (5) no other reader | holds |
| **6a.5** (1) the guards and the six put-backs | hold: each fails one |
| (2) each way of the notation, in every place | 40 forms of a line, each with 8 things written out and as a slot, give the same but for `set`, a value read off it, `save` and `wait for` (findings 3 and 4). No line that is refused touched the page, and no message held a masked value |
| (3) one reader of what stands in front of the colon | holds |
| (4) the menus of kinds | 36 places: all that is offered reads, but for `wait for` and `~type` (small points), and nothing that reads is left out. A profile's own types are offered under it alone |
| (5) `S6`, `S48` and `20-slots` of the demo | hold |

No line can be struck yet. 6a.2's can be once 1, 5, 8, 12 and 14 have a step, 6a.3's once 2, 6, 7 and 15, 6a.4's once 9, 10, 11, 13 and 15, 6a.5's once 3 and 4.

To fix first: 1, a secret in the run's files, with a mend that was tried; then 2 to 9, where a line passes and says something that is not so.

## Findings, most important first

### 1. A failure's message is cut before it is masked, so a piece of a secret stands in the run's files (new)

A page shows a key that a line has marked with `mask`. Then a check of something round it fails:

| The check | What stands in the files |
| --- | --- |
| `ensure the first /eyJ\S+/ Match in the "S" Section is "x"`, on a token of 159 letters | the first 77 letters of the token |
| `ensure the "S" Section text is "x"`, where the key begins at the 71st letter of the text | the key as far as the cut (`Quokka-` of `Quokka-99-wombat-77`) |
| the same with `is empty`, and `ensure the "T" Textbox value is 5` | the same |
| `ensure the "S" Section contains "zzz"` | the same (older) |

In `record.json`, `log.jsonl`, `diagnosis.md`, `investigate.json`, `error-context.md`, `last-run.json`, `library.db` and `history.db`. A key shorter than the cut that stands wholly in front of it is masked.

The cause: what was read is cut at 78 letters (`sawSaid` in `src/steps/lexrun.ts`, brought by 6a.2) or 80 (`said` in `src/steps/checks.ts`) and the message is masked afterwards, by value, where the value is whole no more. `cameSaid` in `src/lexicon/slot.ts` asks first whether it holds a secret, and is right.

Tried in a scratch copy: `maskText` before the cut in both. Then none of the three projects that showed it (26 tests) leaves a piece. My recommendation: one function that masks and then cuts, for every message, and a check that refuses another.

### 2. `is` holds a thing against a saved value by its letters, where `equals` goes by its kind (the behaviour is older, the kind is new)

With `save "$40" money as "price"`, and a 2nd Cell that shows `$40.00`:

| Line | |
| --- | --- |
| `ensure the 2nd Cell is {{price}}` | **fails**: `Cell #2 is "$40.00", not "$40"` |
| `ensure the 2nd Cell is not {{price}}`, `ensure no Cell is {{price}}` | **hold** |
| `ensure any Cell is {{price}}`, `ensure {{price}} is the 2nd Cell`, `…, then ensure it is {{price}}` | **fail** |
| `if the 2nd Cell is {{price}} then …, else …` | takes the **else** |
| the same with `equals`, `does not equal`, `is about`, `is … within 1`, `is {{price}} or "x"`, `is {{price}} money`, in a filter (`the Cell that is {{price}}`), and of two saved values | right |

So for a date (`12/24/2026` against a saved `2026-12-24`), an amount of time, a percentage and a saved number (`5.0` against 5, where `is 5` written out holds), in a test and on a session. And the other way: under day first a Cell that shows `12/10/2026` is said to be the December 10 that was saved from those letters in another locale.

The call of step 6a.4 says that a value kept with its kind is compared by it, and nothing says that `is` and `equals` differ. The cause: a plain check of one thing is the runner's own (`expect: 'shows'` in `src/steps/bind.ts`), which compares the words shown with the words of the value; only a number written in the line is marked as one (`numbersIn`). My recommendation: where the value is a reference, ask the evaluator, which knows its kind once it is filled.

### 3. `set` with a slot for a thing, or with a saved thing, never touches it, and passes (older)

```
set 'Textbox: {{c}}' to "7"                          passes; the field stays as it was
save the "Count" Textbox as "box", then set {{box}} to "8"    the same
```

So for `'Dropdown: {{x}}'`, `'Checkbox: {{x}}'`, `'@typeable: {{x}}'`, `'{{x}}'`, in a test, on a session and in the app. `enter`, `clear`, `select … from`, `click` and the other actions work the thing.

`parse` shows why: `"saveAs": "{{c}}"`. The binder of `set` takes what is no written noun as the name to save under, so the value is saved under a name that is the reference's own letters. The grammar reads the slot as a thing, `check` finds nothing, and the menu of kinds offers 34 kinds there. My recommendation: a slot with a kind of thing is that thing; a bare reference that holds a thing is it too; and a name with a reference in it is filled or refused.

### 4. What is read off a slot for a thing is the slot's own words (new)

With `nm` holding `Name`, and a "Name" Textbox that holds `Ada`:

| Line | Gives | Should |
| --- | --- | --- |
| `save 'Textbox: {{nm}}' value as "v"`, `text` too | `Name` | `Ada` |
| `set "v" to 'Textbox: {{nm}}' value`, `insert`, `log`, `return`, `get` | `Name` | `Ada` |
| `set the "Count" Textbox to 'Textbox: {{nm}}' value` | types `Name` | types `Ada` |
| `save 'Checkbox: {{ag}}' value as "v"` | `Agree` | true or false |
| `save 'Button: {{no}}' value as "v"`, where there is no such Button | passes with its name | nothing was found |
| `save 'Textbox: {{nm}}' as "v"` | the text `Ada` | the thing, as `save the "Name" Textbox` keeps it, so that `click {{v}}` and `{{v.label}}` work |
| `wait for 'Button: {{x}}'`, `wait for 'duration: {{d}}'` | refused: `this is no length of time` | a wait |

A check reads the thing (`ensure 'Textbox: {{nm}}' value is "Ada"`), and so does a member (`'Textbox: {{nm}}'s error`), a slot that holds a saved thing, and one with an amount after it. The cause: where a kind of value stands after the slot, the plan holds `{{nm}}` as a value read as `value` (`readAs`), and nothing asks for a thing.

### 5. `is none of` a saved list always holds (new)

With `l` holding `["Red", "Blue"]`:

```
ensure "Red" is none of {{l}}                       passes
ensure the "Color" Dropdown is none of {{l}}        passes with Red chosen
if "Red" is none of {{l}} then …                    takes the "then"
ensure "Red" is any of {{l}}                        fails: "Red" cannot be read as structure
```

`("Red" and "Blue")` written out is right both ways. The wording came with 6a.2. A name that holds a list counts as one item, the whole list, and a text that is no list is plainly not the same as it, so `none of` holds. My recommendation: a name that holds a list is its items there, as in a loop.

### 6. A pattern held against a saved value is compared by its letters (older)

```
ensure {{message}} does not contain /error/         passes with "an error came"
ensure {{order}} equals /R-\d+/                     fails with R-17: expected "R-17" to equal "/R-\\d+/"
if {{message}} contains /error/ then …, else …      takes the "else"
```

The same in double quotes. Of a thing on the page (`the "In" Textbox value equals /R-\d+/`), of `it`, of a found value and with `text` after the reference it is right. The cause: two values are the runner's own comparison, and `valueText` in `src/steps/bind.ts` writes the pattern as its text, slashes and all, with nothing that says it is one.

A pattern that is saved goes wrong too: `save "a+" regex as "r"` is one, and holds against a value, but `ensure the 1st Cell does not contain {{r}}` passes of a Cell that says `baaa`; saved to the run it is `{}` everywhere, in the same test too (`writeKept` in `src/data/written.ts` leaves it to JSON), so every `does not contain` holds. `save /a+/ as "r"` keeps the text `/a+/`.

### 7. In another worker a masked value of the run is its inner key, and that is typed (older)

```
test one:   save "hush-55" mask to the run as "pin"
test two:   set the "Password" Textbox to {{pin}}   types pbm-mxzbi48k-833670f0, and passes
```

It is so once a test has failed and a new worker has started, or with two workers; in one worker it types `hush-55`. A check of it fails saying `expected "******" to be "hush-55"`, which tells nobody why. A value `kept secret` is right in both.

`src/template/tagged.ts` knows it: masked values live as long as the worker that masked them, and `unmask` refuses with that cause. A use (`forUse`) does not ask. My recommendation: a save to the run keeps the value as `kept secret` does; at the least, a key this worker does not know stops the step with the words that are there.

### 8. A check of `the Dialog` asks the browser's own last dialog, whatever the page shows (older; the members are new)

On a page with a `Sign in` Dialog that says `Wrong password`:

| Line | |
| --- | --- |
| `ensure the Dialog does not contain "Wrong password"` | **holds** |
| `ensure the Dialog's label is not "Sign in"`, `ensure the Dialog's "role" attribute is ""` | **hold** |
| `ensure the Dialog contains "Wrong password"`, `ensure the Dialogs' count is 1` | fail: `the last dialog said ""` |

On a session each is refused: `dialog checks run only in a browser`. With a name, a filter (`whose label is …`) or `every` it is the Dialog of the page, and so it is in an action. The cause is in `src/steps/bind.ts` (`expect: 'dialog'`): it takes every unnamed Dialog with `is` or `contains`, and never looks at the member or the kind that is read. My recommendation: a member, a kind of value and a count are always the page's; without one, the browser's dialog only where one was open and the page shows none.

### 9. `ensure no email in the Page` always holds (new)

The Page is found nowhere (`ensure the Page is visible` says that it may not be on the page), and "no … in" something that is not there holds, as the call says of a Section. So this line holds on every page, with addresses in plain sight, and so does `ensure no "Error" Match in the Page`. `any`, `every` and a loop find nothing. The Tab and the Default Context are refused, and rightly say why; `in any Text` finds them all. My recommendation: the Page is all the words on it, since its title and address are members of it already.

The call itself deserves a look: `ensure no email in the "Contcat" Section` holds with the name misspelt, and nothing says that there is no such Section. A line in the log would.

### 10. `set` and `given` keep the last of several (new for found values)

`set "zips" to every zip-code in "{{note}}"` keeps the last alone, and passes; so do `set "x" to the Buttons' labels`, `set "x" to the "Color" Dropdown's options`, and `given "x" is every zip-code in …`, after which `ensure {{x}} contains "85003"` fails with `expected "10001"`. `save … as` keeps each, `insert` and a field get the list. `set "x" to ("a" and "b")` is refused: `one value stands here, and this is a list`. My recommendation: a list, as `it` is after a `get`.

### 11. A bare number added to an amount of time or a size is milliseconds or bytes (new)

`save "3 days" duration plus 2 as "w"` keeps `3 days 2 ms`, `minus 1` gives `2 days 23 hours 59 minutes 59 seconds 999 ms`, `"2 MB" size plus 5` is `2000005 bytes`, and `{{(wait + 2)}}` the same. The call of step 6a.3 says that a bare number is refused of a date or an amount of time, since it says no unit; of a date it is. The cause: `amountOf` in `src/lexicon/adding.ts` passes over a bare number only where the kind added is another than the value's own, and here both are `duration`. No guard asks it.

### 12. A loop over what is read off things never runs (older; the members are new)

`for every Button's label as "b", …`, `for the "Color" Dropdown's options as "o", …`, `for every Cell text as "t", …` and `for the title as "t", …` read, pass `check`, and always stop with `for every every Button's label: there is nothing to repeat for`. `save every Button's label` and `for every "o" Match in every Button's label` work. The cause: `lexMembers` in `src/steps/lexrun.ts` keeps the elements of what was found and drops the values.

### 13. A given value is not there for a condition, a loop or `return` in a test (new for found values, older for things)

After `given "z" is the first zip-code in "{{note}}"`, the lines `if {{z}} is "85003" then …`, `for all of {{z}} as "q", …` and `return {{z}}` stop with `"z" names a thing, found when a step uses {{z}}`. So does `if {{z}} is visible` for a given Textbox. Seventeen other uses work, and on a session the condition and `return` do. In the app `log {{z}}` stops too.

### 14. A label and a list's options hold words nobody sees (older)

`<label>Phone<span style="display:none"> hidden help</span></label>`: the field's label is `Phone hidden help`, so `ensure its label is "Phone"` fails and `the Textbox whose label is "Phone"` finds nothing; `name` is the same. The words `(required)` for screen readers alone, which many sites have, are in it too. An `<option hidden>` is among the `options`, and one with `display: none`. A field tied to two texts (`aria-labelledby="row qty"`, as in tables of fields) has the first alone as its label. The principles say that in human mode what is not shown is not there. The cause: `wordsOfLabel` in `src/steps/seen.ts` takes the label's whole text.

### 15. What the guards miss

Two put-backs of the lines change what a line does, and no guard notices:

- **A list that takes its `no` for the whole list** (6a.4, `check` in `src/lexicon/evaluate.ts`): then `ensure no "Alpha" Text and no "Beta" Text` passes with both on the page, and `ensure no "Error" Text and no "Warning" Text` fails with neither. The unit tests of the lexicon, the grammar and the steps pass, and so do `building`, `maskplaces` and `examples` on Chrome. No test has a line with two `no`.
- **The words of the set for each of a set** (6a.3, `memberWords` in `src/steps/nameas.ts`): then each Row that `save every Row as "rows"` keeps is described as `every Row` in place of `the 2nd Row`, which is what another worker finds it by. The guards of the line pass, and so do `narrowed`, `itvalue`, `givenline`, `held` and `saveplace`.

And nothing asks a bare number of an amount of time (finding 11): the put-back that takes one for any kind fails only for a date.

### 16. Small points

- **Numbers with a fraction are typed as JavaScript has them.** `"0.1" number plus "0.2" number` types `0.30000000000000004`. Under `builtin:eu`, `"1,5" number plus "0,25" number` types `1.75`, which the same locale then refuses to read back from the field; money and sizes are written with the comma. `9007199254740991 plus 2` gives `…992`, where reading such a number is refused.
- **`{{rows}}'s count` after `save every Row as "rows"`** stops with `the member count is read by "builtin:count", which PlayBlocks does not know`; `{{$all(rows)}}'s count` is right. Of saved texts it says that nothing tells which kind it is.
- **In a filter a sum with a reference is of a text:** `click the Button whose label is {{n}} plus 1` stops with `nothing is added to "5": it is text`, though `n` is a number. `whose "max" attribute is {{n}} plus 4` is right.
- **`exists` of a member that is not there names the thing:** `ensure the "Go" Link's "rel" attribute exists` fails with `no Link is called "Go" that a person can see`, and of a Browser's local-storage with `no Browser was found`.
- **`whose value is "Ada"` and `the "Name" Textbox's value`** are refused as `no member`, and the refusal does not say how it is written (`the "Name" Textbox value`).
- **A list with a found value in it:** `ensure the "Count" Textbox is the first number in "{{note}}" or "12"` reads, and stops with `this cannot be read as a thing or a value`.
- **`save every email in the "A" Section and the "B" Section as "x"`** keeps the emails of A and the whole text of B: it reads as two things, as with things. Beside a value that is there, an `every` that finds none passes.
- **A parameter of the kind `Row`** is given the Row's text, so `row.label` is not there; the guide names `Row` as a kind.
- **`click the "Save" '~type: {{x}}'`** runs, and `check` refuses it, since `Match` is the one type it cannot stand for. The menu offers it.
- **The members of a date with an offset are those of UTC:** the month of `2026-12-31T23:30:00-08:00` is 1.
- **`replace every number in "{{note}}" that is greater than 9 with "#"`** does not read, where `save` with the same words does.
- **`for {{names}} as "n", …`** stops with an error of JavaScript's (`Cannot read properties of undefined`), and `"2026-12-10" date plus 100000000 days` with `Invalid time value`.
- **Wording:** `a email is looked for in a text`; `"10%" is not added to a money, which takes a money`; `for every every …`; of `ensure no zip-code in … is "10001"`, the failure shows the values it did not hold of.

## What was run

### Step 6a.2

- (1) Put back alone: the five of the line, each with the guards it names.
- Beside it: 26 lines that read members off fields, lists, boxes, links, pictures, a bar and a table; some 170 that check, narrow by, count, loop over, set and clear them; cookies and the two storages on a page served from this machine; `its` and `their` after ten kinds of phrase; labels and options with parts nobody sees.

### Step 6a.3

- (1) Put back alone: the six of the line.
- (2) Two projects of two tests, the first ending its worker: 45 values saved under month first and a point, read, compared, added to and typed under day first and a comma. A masked, a secret, an empty, a missing, a raw value, a pattern and a JavaScript date among them.
- 130 expressions: every operator with a typed side on the left and the right, 30 of JSONata's functions, sorts, filters, maps and joins.

### Step 6a.4

- (1) Put back alone: the nine of the line.
- (2) 75 sums; 31 lines that find a kind of value in texts made to mislead (versions, addresses of machines, ranges, `1e3`); 31 checks, 23 other uses, 26 replacements; four ways of making a value in 26 kinds of phrase.
- (4) The lines of the group, twelve of the calls and slots, on the canvas of the Workbench.

### Step 6a.5

- (1) Put back alone: the six of the line.
- (2) 48 lines with slots for things, 33 for words and 29 for values, each filled rightly, nearly, with two, with nothing, with a kept element, a masked value, a list and a whole sentence; then 40 forms with eight things each, the page writing down what it is told, held against the same line with the thing written out.
- 12 functions and two worked-out values that say their kinds, in 49 lines.
- (4) `sentence.kinds` asked for 36 places, each kind it offers and each it does not then read in the line.
