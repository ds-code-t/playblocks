# Step 6a.7: the second pass

Chat `pass-5cv-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6a.7 (several under one name, given names wherever a step reads, loops over what is read off things, labels as a person sees them, amounts and dates as written, hints in a long test) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `11af9fcf`, whose source is that of the step (`cacf4e67`), on Linux with the installed Chrome, Node 22.24, two cores. The guards and the main cases of findings 1 to 5 and 7 were run again at `c7fbc7ea` (steps 5bv, 5cd, 5bz and 6c-5 in it) and stand, but for a part of finding 3, which says so. "Older" means that the commit in front of the step (`99204beb`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. Nothing ran on Windows; the app is the recorded one of `givenline.e2e.ts`.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the guards pass, on both trees. All 21 put-backs fail one, for their own reason. Ten more, beside the line, go unnoticed (small points) |
| (2) a given name in every place a step reads one | some 2,800 pairs on a page and a session and 409 in an app: a line with the name against the same line with the thing's own words. One thing, a value looked for, a sum, a part and one that names another are right nearly everywhere. **Not clean: steps nested in the given line never run (finding 2), a name deep in a phrase (3), what is not there (4), waits (5), a name of several (6)** |
| (3) forms of real libraries | the label and the name of all 50 fields and buttons of Material UI, Ant Design, Bootstrap and React Select are what the picture shows, and so are the options, but for two (small points). **What a label says does not always find its thing (7)** |
| (4) sums under each locale | 70,000 random sums of eleven kinds in four locales read back as the same value and keep their offset, but for two older kinds (small points). **Typed into a number field under a comma they do not, and a number is taken for a thousand times as much (1)** |

To fix first: 1 and 2, where a test passes over something wrong or over nothing done. 1 to 4 have a step already (6a.8), from this pass's messages; 5 to 7 and the small points wait for one, and then the line can be struck. Mends of 1 to 4 were tried, alone and then together at `c7fbc7ea`: every line named under them is right then, and the guards of the step pass.

## Findings, most important first

### 1. Under a decimal comma, a number field's value is read as another number (older; new where it is typed)

The browser writes what a number field holds with a point, whatever the locale, and PlayBlocks reads that text as the locale writes numbers. With `includes: ['builtin:eu']`, over `<input type="number" value="1.234">`:

| Line | What it does |
| --- | --- |
| `ensure the "Weight" Spinbutton is "1234" number`, `… number is greater than 1000` | **holds** |
| `ensure the "Weight" Spinbutton is "1,234" number` | fails |
| `set the "Copy" Spinbutton to the "Weight" Spinbutton value`, or the value saved and then typed | **writes 1234 and passes** (new: 1.234 before the step) |
| `set the "Weight" Spinbutton to the "Weight" Spinbutton number plus 1` | writes 1235 |
| `set the "Copy" Spinbutton to {{x}}, then ensure it is {{x}}`, with 3,75 in `{{x}}` | fails: `Spinbutton "Copy" is "3.75", not "3.75"` |

A `range` field and a `role="slider"` do the same, and a bar at `0.125` cannot be read at all. A text field is right.

The third is new since `asTaken` (`src/steps/datefields.ts`) reads what goes into a number field by the locale: right for a text a person wrote, wrong for one that came out of such a field.

Tried, in `src/steps/seen.ts` alone: beside `holdsNow` one function that gives the value of a `number` or `range` field, and of a bar, with the mark of `numberTyped`; `seenOf` and `inField` ask it, `lookOf` keeps the raw one. All 17 lines tried are right then, on a page and a session, and `asseen`, `building`, `fieldkinds` and `members` pass. `is "1.234"`, as text, fails under a comma then, and `is "1,234"` holds.

### 2. Steps nested in a given line never run, and the test passes (older)

```ts
await pb('given "r" is the 2nd Row', async () => {
  await pb('ensure the "Nobody" Button is visible');
});
```

This passes, with nothing done. Under a click, a check, a save and a `whenever` line the function runs, and under `given … . click …` on one line too. The grammar says that a given line names a thing "for the step after it and the steps nested in it".

The cause: `pb()` in `src/steps/run.ts` gives back `addFused(…)` and drops the function.

Beside it: **a given line over a `whenever` block reaches nothing in it.** After `given "c" is "Bo"`, `whenever a step ends, save {{c}} as "s"` saves nothing (null) and passes, and a step in the block that reads `{{c}}` stops. `addWhenever` never takes the names that wait.

Tried, some eight lines in `run.ts`: with a function, the given line is a step whose `defines` are the names that wait, and `addWhenever` puts them into its block. Nine tests of it are right, two given lines above one another and a name that is over after its steps among them.

### 3. A name deep in a phrase is never worked out (older)

After `given "who" is the 1st Cell in the 2nd Row`:

| Line | At the step | At `c7fbc7ea` |
| --- | --- | --- |
| `click the "Pick" Button in the Row containing {{who}}` | stops | right |
| `if able to click the "Pick" Button in the Row containing {{who}} then …, else …` | **takes its else, and passes** | right |
| `ensure the "Pick" Button in the Row containing {{who}} is visible`, and the same in an `if` | stops | stops |
| `click the "Pick" Button in the Row containing {{who}} and the "Go" Button` | stops | stops |

It stops with `"who" names a thing, found when a step uses {{who}}`. A value looked for (`the first number in …`) does the same; one written (`given "who" is "Bo"`) is right, and so is a name that a line before it has used.

The cause: `phraseStrings` in `src/steps/itvalue.ts` gives up eight levels down, and how deep a name stands changes with how the phrase is kept, as 6c-5 shows. Tried: 40 in place of 8, and all are right. Better, no number at all, since what a phrase holds has an end. No guard names a thing in a place in a thing.

### 4. What is not there: a condition takes its else, and nothing counts as there (new)

- **A value read off a thing that is not there.** After `given "total" is the "Total" Cell money`, with no such Cell, `if {{total}} is greater than "$100" money then …, else …` takes its `else`. With its own words the test stops: `no Cell is called "Total"`. So do a label, a value and a text. A misspelt name goes unnoticed that way. The call says so of a thing that a line asks about (`if {{z}} is visible`); this is a value it compares.
- **None of `any …`.** After `given "z" is any "Nope" Button`, with none there, `ensure {{z}} exists` and `ensure {{z}} is not "Go"` **hold**, and `if {{z}} exists` says yes. With its own words each says no. The name holds a list with nothing in it, which counts as a value.

Tried in `src/steps/givenline.ts` and `src/steps/loop.ts`: a failure to read a value off a thing is marked, and `holds` lets it through; an empty list is kept as nothing. Then the first is right, and of the second `exists` is; `is not "Go"` holds still, as with any name that has nothing.

### 5. `wait for {{z}}` never sees a value, or two joined by `and`, come (new)

The call: `wait for {{z}}` looks until it is there. That is so of one thing, of `every` and of two joined by `or`. For `the "Late" Button's label`, `the first email in the "Contact" Section` and `(the "Late" Button and the "Go" Button)`, each there after 0.4 seconds, it fails once its time is over: `{{z}} is not there`. `ensure {{z}} exists` waits rightly for the same.

The cause: `notThereYet` in `src/steps/named.ts` keeps the thing's words, and those that only the evaluator reads find nothing in `findKept`. My recommendation: such a name is worked out anew at each look, by the find it was given with. Not tried.

### 6. A name of several things works in a loop, and hardly anywhere else (new in what it does; it stopped before)

After `given "z" is every "Pick" Button`, or a plural, `any`, or two joined by `and`:

| Line | With `{{z}}` | With its own words |
| --- | --- | --- |
| `for all of {{z}} …`, `ensure all of {{z}} are visible`, `ensure {{z}} contains …` | right | right |
| `click {{z}}`, `click all of {{z}}`, `wait for {{z}}` | `{{z}} holds a value (["Pick","Pick"]), which names no thing on the page` | presses all |
| `ensure {{z}} is visible`, and the same in an `if` | `"visible" is a state of elements, not of values` | holds |
| `if able to click {{z}} then …` | **takes its else** | presses all |
| `ensure {{z}} is not "Pick"` | **holds** | fails |
| `save {{z}}'s label as "s"` | `the value type structure has no member label` | saves each |

The definition of a given line says that several are a list, and a list saved whole does the same (older). So this is a call, but one a writer trips over: the messages speak of values and structures where buttons were named, and the last but one passes.

My recommendation: a list whose items are all things is acted on and asked about as those things, as `it` is after a `get`. Less than that: `all of {{z}}` in an action, as in a check, and a message that says to write it.

### 7. What a label says does not always find its thing (older; the step makes it plain)

`label` and `name` now give what a person reads, but the finder goes by the name for screen readers and by single pieces of the words:

| On the page | `the …'s label` | Found by it |
| --- | --- | --- |
| Bootstrap's button with a badge: `Mail`, `4`, and `unread messages` for screen readers | `Mail 4` | no (`Mail` is) |
| Bootstrap's `I agree to the terms`, with a link in it and ` of use` for screen readers | `I agree to the terms` | no |
| `Email *` with `(required)` for screen readers | `Email *` | no (step 5cu has the star) |
| a field tied to `Bread` and `Qty` | `Bread Qty` | no |

`the Button whose label is "Mail 4"` finds it, and `the Button whose name is "Mail 4"` does not, though its name reads `Mail 4`: the call says that `name` goes by the same.

My recommendation, for 5cu, which has the star: one more way to call a thing, the words `labelOf` and `calledWithout` give. The guard goes round it (`(the Textbox whose label is "Bread Qty")`).

## Small points

- **`if {{z}}` asks the thing's words.** With `z` given as a button that says `Off`, `No` or `0`, it takes the `else`, where `if the "Off" Button` asks whether it is there. The same of one saved (older).
- **`given "z" is 2 "Pick" Buttons` is not read** (`"Pick" cannot stand here`); `the first 2 "Pick" Buttons` is.
- **Material UI's grouped Select counts its heads as options:** `Fruit, Apple, Pear, Veg, Leek`, and `click the "Fruit" Option` passes and chooses nothing. Its markup calls them options (`role="option"` on the head); the class `MuiListSubheader-root` could be told in the built-in profile. Older.
- **A native option that a class hides can be told.** The call says it cannot. Chrome gives `display: none` for it (Bootstrap's `d-none`), so the read of the page could mark it as it marks any other element.
- **Two sums that do not read back as themselves,** both older: a length is written to a thousandth of a pixel, so `"2.5 cm" length plus "3 px" length`, typed and then checked, fails (`it is "97.4880px"`); and with no locale a number of three decimals is typed as `7.742`, which no check can read (`it could be 7742 or 7.742`).
- **A date with a time and no offset gets a `Z`:** `"2026-12-23T08:24" date plus 1 day` is `2026-12-24T08:24:00Z`, which a page reads as another time than the one meant. And where a sum in UTC comes to midnight, the time goes (`20:00Z` and 4 hours is `2026-12-24`). Older.
- **Put-backs no guard notices,** beside the line's; each changes what a line does: a given name in what `if <step>` does, in what `if able to` does, in the second phrase of a gesture, and in the answer to a dialog (four of the six calls of `side.given` in `src/steps/loop.ts`); `offered` in `src/steps/seen.ts` with those that are out of sight in an open list, and with those of a hidden group; `inCalendar` in `src/lexicon/types/dates.ts` for the years from 10000 on (the guard's sum is past what any date holds); months counted in UTC (the guard's date comes out the same; `2026-01-30T23:30:00-08:00` and 1 month does not); money and a bare number with the noise of arithmetic (`$0.1` and `0.2`); and the hint `found-in-one`, which `hints.test.ts` knows by its name alone.

## What was run

- (1) The guards at `11af9fcf` and `c7fbc7ea`; the 21 put-backs of the line, four of them in two forms, and 17 beside it. What each failed with was read. The hint's put-back takes 44 seconds where the guard allows ten.
- (2) 45 kinds of thing and value (one, every, a plural, a count, a place, `any`, two joined by `and` and by `or`, found, a sum, a part, a count of things, options, a list, one that names another; there, late and gone) in some 70 places (presses, typing, saves, checks, conditions, waits, loops, places, filters, gestures, sums, `return`, `log`, `replace`), on a page and a session: what failed, what was pressed, what each field held and what was saved were compared with the same line in the thing's own words. Pairs whose own words the grammar does not read were left out. 19 kinds in 26 places in the recorded app, 353 of 409 the same; the rest are findings 3, 4 and 6. By hand, in real tests: custom steps, a project's template function, expressions, a flow's inputs, nested steps, `whenever`, dialogs, gestures.
- (3) Bundled from npm: Material UI 9.6, Ant Design 6.7, React Select 5.10, Bootstrap 5.3: one form of each with required marks, help texts, tooltips, words for screen readers, badges, grouped, disabled and hidden options, held against pictures of the page; lists shut and open. A shut list whose options are not on the page says so.
- (4) Numbers, money (with money and with a number), percentages, sizes, lengths, durations, dates with ten kinds of offset by time and by months, dates as the locale writes them, and times of day, added and taken, under no locale and three: written, read back, taken off again, and their parts. 57,000 sums of money against the cents. Then twelve sums typed by `set`, `enter` and in place into fields of twelve types, and checked there.
- Not run: a real app; Vuetify, Mantine and Element Plus; a list chosen from under a comma; `insert` at a path in a list.
