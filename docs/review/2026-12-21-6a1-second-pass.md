# Step 6a.1: the second pass (one way to read a value)

Chat `pass-6a1-1221`, 2026-12-21. This chat built none of what it checks. It proves the line "Step 6a.1" under "Second pass" in `docs/open-items.md` by running the program, and changes nothing but this page.

The tree under test is main at `046dbeda` (step 6a.1), on Linux with the installed Chrome, Node 22.24, two cores. The main case of each finding but 13 and 14 was run again on main at `2181cbd0` (steps 3e and 3q built), those in steps on `06fb1b78` (step 3l built) too, and holds there. Some 400 lines ran through `pb()` in tests on pages of this chat's own, most of them on a build of `046dbeda~1` too, so each finding says whether the step brought it ("new") or it was there ("older"). Each put-back was made in a scratch copy, run, and taken out again.

## The answer in short

| Part of the line | Result |
| --- | --- |
| (1) The table of section 4, and the three saves that stop | Holds in steps. `valuetypes.try` leaves out who says no (finding 12), and a project cannot make the table's first type (small points) |
| (2) A wrong example stops the load; `pattern` and `examples` are refused by their part | Holds in a run, in `check` and in `valuetypes.save`. Not in `valuetypes.try` (finding 12) |
| (3) The names are gone, the guard refuses the reader put back | The names are gone. The guard knows one spelling of one line, and readers are left (finding 13) |
| (4) `examples.e2e.ts` passes, and fails with a reading broken | Passes. It fails for 2 of 7 readings broken (finding 14) |
| (5) `$formatTime("12/10/2026", …)` is refused as the step is | Holds, for the other time functions too. Beside it: findings 6 and 7 |

The e2e files the step touched pass, each run alone on `2181cbd0`: `examples` 1, `typedvalue` 1, `lexicon` 10, `pageforms` 8, `projectview` 1, `defparts` 3; so do the 97 unit tests of the lexicon, the time functions and the value type files.

To fix first: 1 and 2 (new, and small), then 3 and 5. Finding 4 is a call for Dan.

## Findings, most important first

### 1. A secret read as a number, an amount of time or JSON stands in clear in the run's files (new)

With `save "7305918.5" mask as "pin"`, then `save "{{pin}}" number as "n"`, `record.json` and the run's event file hold `"value": 7305918.5`. A masked `4 hours 17 minutes` read as `duration` stands as `15420000` in `log.jsonl`, in the save's entry, in the log line that names it and in `record.json`. A masked reply read as `json`, one of its texts then held against a field: `diagnosis.md` and `investigate.json` hold that text in the failure's message. Before the step none of the three was in any file.

A masked value read as a type that writes text (`lowercase`, `date`, `epoch-milliseconds`) stays masked everywhere, as the judgment call says.

The cause: `through` in `src/steps/convert.ts` hands on whatever is no text as it is, and the mask map goes by text, so a number is never one of its secrets. The texts inside a structure read from a secret, and the number a secret reads as, both have to be told to it, and a value that is a number has to be asked of it.

### 2. `1h30m` is no amount of time any more (new)

`save "1h30m" duration as "d"` and `{{$duration("1h30m")}}` are refused; `1h 30m` reads. Before the step it gave 5400000. It reaches every place that takes an amount of time as text (`maxTime`, `maxAge`, a gap, a Clip's window), since all ask `durationMs`.

The cause: a unit may not be followed by a letter or a digit (`(?![\w%])` in `measured`, `src/lexicon/types/measures.ts`), and in `1h30m` the next amount follows at once. No example of the type holds two short units together.

### 3. One row that cannot be compared stops the search for every row (older)

On a table with the prices `$40`, `call us` and `$1,234.50`, `click the Row with a "Price" Cell that is greater than "$50"` fails with `none of the 1 could be compared: … "call us" has none`. `ensure exactly 1 Cell that is greater than "$50" is visible`, on the same table, holds. A Data Row by a Data Cell does the same. The guide says that in a filter such an item is left out with a warning.

The cause: `keep` in `src/lexicon/evaluate.ts` stops when no member at all could be compared, and does so for the things inside a filter too, where the set is the cells of one row. There it is that row that is left out.

It weighs more since the step, because `is` with a number stops as an order word does: `ensure no Row with a Cell that is 41 is visible` held on a table with a row of names, and fails now.

### 4. For Dan: a check against a written number stops over everything that is none (new, a judgment call)

The call reads "a check waits while what the page shows is not of the type yet and fails saying so at the end", and "a condition (`if`) stops". What it does to ordinary lines, each of which held or went on before the step:

- `ensure the "Note" Textbox is not 5` fails on a box holding `hello`, and on an empty one.
- `ensure no Cell is 5` fails on any table with a word in it (`"Ada" cannot be read as number`), and `ensure any Data Cell in {{orders}} is 7` fails though one is 7.
- `if the "Memo" Textbox is 5 then …, else …` stops the test on an empty box and never takes its `else`.

Recommended: for `is` and `equals`, a value that is not of the other side's type is not the same, so the claim is false, its `not` is true and an `if` takes its `else`; the reason stays in the failure's message and in the log. Order words (`greater than`, `before`) go on stopping, since there no answer is true. `5` in a field that says `hello` is not in doubt, so nothing is guessed.

### 5. In the `eu` locale a type does not read what it writes, nor euros as they are mostly written (older)

- `save "12,345" percentage as "p"` keeps `12.345%`, and `ensure "{{p}}" percentage is greater than 100` passes: read back, it is a thousand times as much.
- `save "€1.234,50" code-amount as "c"` keeps `EUR 1234.50`, `save "40" money as "m"` keeps `$40.00`, and any later step that reads either stops: `its digits are not a number`. So does every spelling of money, and what `valuetypes.generate` makes up for `number` and `money`.
- With no locale, `2 millimeters` written as a length is `7.559px`, which reads either way and is refused. `0.50 $`, which `amount-code` writes for `$0.50`, is read in no locale.
- Chrome writes 1234.5 euros as `1.234,50 €` for German, `1 234,50 €` for French and `1234,50 €` for Spanish. None is money, in any locale: the sign stands only in front. A step that saves such a cell as money kept the text before 6a.1, and stops now.

The writers (`src/lexicon/types/money.ts`, `measures.ts`) put a point whatever the locale. A test that writes and reads back every type's examples in each locale finds all of these; it is twenty lines.

### 6. A wrong number of days keeps a run busy for minutes (older, slower since the step)

`{{$addBusinessDays("2026-12-21", "three")}}`, and the same with a name that finds nothing (`{{$addBusinessDays("2026-12-21", gone)}}`), walk day by day to the last date there is: 430 s on `046dbeda` (70 s before the step), and 401 s on `2181cbd0`. Nothing stops it, not the test's time-out of 8 s, and it ends with `"" cannot be read as date`. The count is `Number(n)` (`src/template/times.ts`), a reader of its own; read as an `integer` it is refused at once.

### 7. A date that finds nothing is today (older)

`{{$formatTime(gone, "yyyy-MM-dd")}}`, with nothing called `gone`, gives today's date, and so does an empty value; every time function does the same (`timeOf` in `src/template/times.ts`). A misspelt name in a date is then a right-looking wrong date. `save "{{gone}}" date as "d"` stops, as it should. `now` and `today` are there to be said, so a value that is not there can be refused.

### 8. `is a date` never holds of a thing, and its `not` always does (older)

On a cell holding `2026-12-10`: `ensure the 3rd Cell is a date` fails and `ensure the 3rd Cell is not a date` passes; `click the Cell that is a date` finds nothing. `equals a date`, `contains a date`, and `the 3rd Cell text is a date` answer rightly. `ofType` in `src/lexicon/evaluate.ts` says so on purpose (an element is not a number), but the line reads, and no hint is shown. Either it is refused as `is true` of a thing is since step 3l, naming `equals a date`, or it means that.

### 9. Two places where a type is read and dropped (older)

- **After `containing`, `starting with` and `ending with` in a filter:** `click the Button containing "SAVE ME" lowercase` looks for `SAVE ME`, and `ensure the Cell containing "soon" date is visible` passes, though `"soon"` is no date. After `equaling` the first finds its Button and the second is refused. So `the Cell containing "$40" money is "$40.00"`, in which `money` belongs to `"$40"`, compares the cell's text and says nothing of the type.
- **After the thing a thing is in:** `save every Cell in the "Orders" Table number as "m"` saves the texts of all cells, `Ada` among them, and passes. The type is read as the Table's (`relation.filter` of a `noun.part`), which is no place a Cell can be in; the grammar can refuse it.

### 10. Long numbers that differ are the same (older)

`ensure the "Order" Textbox is 90071992547409930` passes on a box holding `90071992547409931`, and `save "12345678901234567890" number as "n"` keeps `12345678901234567000`. A number holds about 16 digits. In quotes the two are told apart, since the step. Whole digits that do not come back as they were written can be refused as a number, saying to compare them as text.

### 11. Two maps with the same keys in another order are not the same (older)

`ensure "{{reply}}" json is "{…}"` fails, and `is not` passes, when only the order of the keys differs; so do two saved maps. `structure` compares the text JSON gives (`compared` in `src/lexicon/types/structure.ts`). JSON gives the order of keys no meaning, and a service may change it. The order of a list counts.

### 12. The tools for a project's own type say too little (older)

- `valuetypes.try order-id ORD-1234`, with a wrong example in the file, answers `whole: true` as if all were well; with a part that is refused, `no value type "order-id"`. It drops the error of the load (`loadSelectorFiles(…).catch(() => {})` in `src/workbench/projectops.ts`), and `valuetypes.list` does the same; now that a load checks the examples, there is more to drop. This is the command the guide gives for trying a type.
- It gives a `why` only where a definition says one. `B-12345` as `account-number` and `12 items` as `number` answer `whole: false` alone; the step names the type that says no, or what the value is written as.
- `valuetypes.generate <own type>`, `grammar.lookup <own type>` and `grammar.read` of a line that names one do not know the project's types, where `parse`, `check` and `grammar.words --here` do.

### 13. The guard knows one spelling, and readers are left (older)

`npm run check:boundaries` refuses `v.trim() !== '' && !Number.isNaN(Number(v))` put into `src/steps/pacing.ts`. It lets by the same line with `t` for `v`, `Number.isFinite(Number(v))`, `/^-?\d+(\.\d+)?$/`, `new Date(v)`, `Date.parse(v)`, a span by a pattern of its own, and a table of units with `60000`.

What stands in `src` and reads what a person writes, beside the ledger's and the dashboard's spans that "Bugs" names:

| Reader | How it differs from the value types |
| --- | --- |
| `ledgerQuery`'s `since` (`src/steps/ledger.ts`) | `12/10/2026` is December 10 without a word (`Date.parse`), and `2026-02-30` is taken; both are refused everywhere else |
| `parseSize` (`src/records/prune.ts`), for `cleanUp`'s `size` | `500MB` is 524288000 bytes, for the type `size` 500000000; `1,5 GB` and `2 gigabytes` are refused |
| `bytesOf` (`src/dashboard/admin.ts`), for the dashboard's | `500MB` is 500000000: the two settings disagree |
| `Number(n)` in `$addBusinessDays` | finding 6 |

### 14. `examples.e2e.ts` runs a third of the value types (new)

It runs the examples that are written as steps: 17 of the 49 value types that are words have one. The other 32 (`number`, `money`, `time`, `phone`, `color` …) have a writing as their example, and are passed over without being counted. An example with a value read the same way on both sides cannot fail either. With one reading broken at a time it fails for `date` and for the units, and passes for `number` (one too many), `boolean` (turned round), `lowercase`, `hex` and `phone`. `src/lexicon/valuetypes.test.ts` fails for each of those five, so nothing is without a test; the line and the file's first comment say more than it does.

### 15. Small points

- A number with a decimal point cannot be written bare: `is 1.5`, `is less than 6.5` and `within 1.5` are refused with `".5" cannot stand here`, which does not say that quotes are the way.
- `ensure "1,234" is greater than "9"` with no locale is refused with `which the value "1,234" does not carry; alphabetically gives it one`. It is a number that needs the locale, as `"1,234" number` says.
- `ensure "2026-12-24" is after "12:00"` says of `12:00` that it has no order, in a line that names times of day as what has one. The two are of different kinds.
- `$addTime(d, "-2 days 3 hours")` goes back by both, and `"-1 month 2 days"` goes back a month and on two days: the judgment call on a sign counts for a duration only.
- `within "1 month"` works for a date, and `within 1 month` is refused, since `month` is no unit word.
- A type written as a name and a pattern alone is refused with the list of parts, `near` in it twice.
- The table's first type (`A-12345` read as `12345`) needs `read`, `narrows` and `write`, which a project's file cannot hold and no export takes. It waits for step 6c-1's `define`; until then the row holds in the unit test alone.

## Each part, as run

- **(1)** The 12 rows, by `valuetypes.try` in a fresh process and as saves: each gives what the table says, with `account-number` as a file can write it (`A-(?<digits>\d{5})`, its text kept). `2026-02-30`, `99999` and `$40` stop in a save and in `set … to`, written, in a double-quoted, a single-quoted and a bare reference, each naming why; what the key held before is still there. `"02134" is "2134"` fails, on a cell and a box too, and holds as a number (`is 2134`, `numerically equals`).
- **(2)** A wrong `reads`, a wrong `refuses`, one that names the wrong type and one that gives another text, each by a run, `check` and `valuetypes.save`: each is refused, names the example, and a refused save leaves the file as it was.
- **(3)** By search over `src`: none of the names. `src/steps/checks.ts` gives `compare` the name `compareValues` as it imports it, which is no second comparison.
- **(4)** Finding 14.
- **(5)** `$formatTime`, `$addTime`, `$timeBetween`, `$isBusinessDay`, `$addBusinessDays` and `$businessDayOnOrAfter` refuse `12/10/2026` with the step's words, and give the locale's day with `us` and with `eu`.
- **The judgment calls:** run and as they say: the spellings (`red` is a color and no hex), a number in a text, `mask`, `raw` and `key` in a check (but finding 1), a margin in days, both ends of `between`, `verify` soft, the refusals of an order word as a line is read, a wrong flag or part of a type.
- **Time:** every type read and looked for in 20 texts of 4,000 characters made to slow a pattern down: none takes over 60 ms, but for dates while each asks the settings for the locale, which step 3e has since made cheap.
