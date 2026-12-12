# The night build of 2026-12-12

Dan, voice, 2026-12-12 03:24 to 03:25: "make it a full release candidate … on the path to at least look like a polished, no bugginess. All the editor should work as expected … the stuff that we're touching, we should test … you have all night." And 03:24: "invest a lot of time building really a nice interface" (an editor for everything).

**Testing:** targeted only, on what each change touches, in Chrome (and Windows through CI when it is read). No broad testing until Dan says so explicitly (03:21).

**Dan, voice, 03:26:** "don't stop … I don't want to see a message saying we did this, this, and except not that for no reason … make your own judgment calls. Keep a record of your judgment calls … you have a lot of leeway … it's on Git, so we can always undo things. But please finish it … And maybe after you finish everything one hundred percent, if I'm not awake, then go ahead and start the broad testing … limited to Windows and Chrome." So: finish every item below; then, if Dan has not written since, run the broad tests (the whole unit suite, the Chrome end-to-end suites, the example project, and read the Windows CI job), Chrome and Windows only, and fix what they find.

**Source of what to build:** the holds and locks of 2026-12-11 23:10 to 2026-12-12 03:24 in `docs/design.md`, and the review walk-through in `docs/research/grammar-review-2026-12-12.md`. Judgment calls are listed at the end of this file, numbered, for Dan's review.

## Order of the work

1. **Drop what was dropped** (core lexicon, the older sentence reader, the sandbox): second spellings with no hint (`go to`, `visit`, `open "url"`, `otherwise`, `softly`, `try to`, `choose`, `upload`, `hover`, `move to`, `is present`, `readonly`, `that contains`, `that is containing`, `named` / `called` / `labeled`, `has text`, `has value`, `the number of`, `count of`, `which`, `within` / `inside` as a place, `under`, `shown`, `to disappear`, `gone`), `do not` with an action, the part word `name`, `check` / `uncheck` and `type` as verbs, `exactly` as a name match, `open` / `closed` as states, `matches` / `matching` as comparison words, the description's `where "…"`, `as if nested`, `passing the parent's map`.
2. **The new forms:** `where` compares a part (`where the label is "Name"`, `where the attribute "href" contains "/help"`), replacing `with the label …`; `the Button label`, `the Rows count`; a pattern compared with `is` / `equals` / `contains` / `starts with` / `ends with`; `the /…/ matches in the Price`, `the /…/ match in …`, and a value type in a pattern's place; a pattern in front of a type (`the /^Case/ Field`); `save "x" mask as "pw"`; `enter "x"` with no target (the context's, else the Active Element) and the Active Element type; `passing the current context`; `using the "admin" profile`; the `given` block; outcome verbs `open`, `close`, `minimize`, `maximize`, `expand`, `collapse`; states `minimized`, `maximized`, `displayed` (rendered) against `visible` (in the viewport), `invisible`, `hidden` (inside something collapsed); `has a value` for containers; `if <step>` reads the step's result; a Cell's row header; the identifier as a list.
3. **Human mode:** two queries per definition, a phrase's exception (tinted), and the aria-label Checkbox bug (fail clearly).
4. **The sandbox** in line with all of it.
5. **The Workbench:** one menu for adding to a block (no left / right + marks); the new forms as rows.
6. **The editor for everything:** one zoomable view of the project: profiles and what each holds, the files and folders as one nested tree, value types with their regexes, checks and generators.
7. **Polish pass** on what was touched: errors, empty states, the editors working as expected.

## Built

- **Step 1, the drops** (to 03:59): every second spelling in the list above is gone from the older reader, the lexicon, the description parser, the Workbench menus and the recorder, with no hint: a dropped form is simply not read. `do not`, `check` / `uncheck`, `type`, `which`, bare `that`, `under`, `inside` / `within` as a place, `open` / `closed` and `gone` as states, `matches` as a comparison word, `has text` / `has value`, `the number of`, `count of` (and every `<value type> of`), `to disappear`, `where "…"` on a description, `named` / `called` / `labeled`, `exactly` before text. The tests, the examples and the guide use the forms that stay.
- **Step 2, first part** (to 03:59): `where the <part> <comparison>` (identifier, label, text, value, content, `attribute "x"`), the comparison always written, `is` kept as typed; several joined by `and`. A pattern in front of a type (`the /^Case/ Field`, also after a count: `2 /Name|Email/ Textboxes`), found by the finder's own regex match. A pattern is a value compared by `is` (whole), `contains`, `starts with`, `ends with`. `the /\d+/ matches in "…"` (every match) and `the /\d+/ match in "…"` (the first). `the Rows count`, `the Rows count in the "Orders" Table`, `(the Cells containing "5") count`; `save` takes any of them. `is at least` / `is at most` in the lexicon. States `minimized` and `maximized`. `enter "x"` with no target. Past and new checks read `was "x"` and `has become "x"`.

- **Step 2, second part** (to 04:11): value types with a pattern and a check (`src/lexicon/valuetypes.ts`): number, float, integer, count, date, time, color, email, url, phone, zip-code, address, loose-address, uuid; a project adds its own with `defineValueType`. The US Census ZIP codes ship as a 17 KB bitset (`src/lexicon/data/us-zips.ts`, from the MIT us-zips package; notice beside it). A value type stands where a pattern stands (`the phone matches in …`), and `contains an email`, `is an address` use the pattern and the check. `save "hunter2" mask as "pw"`. `run "Checkout" with {{map}} using the "admin" profile passing the current context`, in the reader, the writer and the Workbench's run block. A nameless Text (`the 1st Text`) is any element showing text.

## Judgment calls

(numbered from 1, for Dan)

1. **Page queries under the hood:** the description's `where "css=…"` is dropped (locked 01:45), so a page query is written `where the query is "css=…"`: the part form of `where`, with `query` as the part. It is still flagged as under the hood.
2. **`has text "x"` and `has value "x"` become `is "x"`:** what the element shows (a field's value, else its text). Their past form `had value "x"` becomes `was "x"`; the new form stays `has become "x"`. The desktop drivers read `is "x"` the same way.
3. **`read-only` stays, `readonly` goes** (the review's A23 recommendation, as the held list named only `readonly`). The lexicon knows `read-only` too.
4. **One spelling per comparison:** `is equal to`, `is greater than or equal to`, `is less than or equal to`, `is more than`, `is fewer than` are dropped; `equals`, `is at least`, `is at most`, `is greater than`, `is less than` stay. `is at least` and `is at most` are now lexicon words too, so a count check reads them (`the Rows count is at least 1`).
5. **`minimized` and `maximized` on the web**, until a type says otherwise: minimized is a closed disclosure (`details` without `open`) or a `data-minimized` / `data-state="minimized"` marker; maximized is fullscreen or the matching marker. `open` / `closed` as states are gone; a Dialog's `open` is its being visible.
6. **Ticking a box is a click** (`check` / `uncheck` dropped): the recorder writes `click the "Agree" Checkbox`, and the Playwright code it writes still uses `.check()` / `.uncheck()`. Tests that unticked boxes now flip them, with their expectations changed to match.
7. **`that`** goes only with `is <state>` (after a pick), `is a <Type>`, `has a value`; anything else after `that` is an error that shows the filter form.
8. **`<value type> of` is an error** that points to the form that stays (`the Rows count`, `the Button label`, `the /x/ matches in "…"`).
9. **The count of a filtered set** is written `(the Cells containing "5") count`: the count goes after the description, in parentheses so it is not read as part of the last filter. (`the Cells containing "5" count` would read `"5" count` as a value.)
10. **`save` of what only the lexicon reads** (a count, a pattern's matches): saved as one value, a list of matches (`matches`), or the first (`match`).
11. **Waiting for something to go:** `wait until the "Loading" Text is not displayed` (not displayed holds when it is missing or hidden). A type whose definition waits until it is gone (Loading) still does, and nothing extra is written for it.
12. **`enter "x"` with no target** types the keys where the focus is, as `type "x"` did; the Active Element type (the context's target first) is the next item.
13. **A where-filter never pops out as the claim** of a check: `the Textbox where the label is "Name"` checks that it exists.
14. **`with the label`, `has the label` are gone in both places:** the claim about a part is `the Textbox label is "Name"`.
15. **An object in the middle of an action** (`overwrite the Textbox where the label is "Notes" with "done"`) is read by the lexicon too: the verb part on each side, the query between.
16. **Any `/…/` outside quotes sends the phrase to the lexicon**, as the older reader never read patterns.
17. **The value types shipped:** number, float, integer, count, date, time, color, email, url, phone (US: ten digits, area code and exchange not starting with 0 or 1), zip-code, address, loose-address, uuid. `float`, `integer`, `count` are recorded as variants (`of`) of number; `loose-address` of address.
18. **An address's check:** the ZIP code is in the Census list and belongs to the state the address names, by the Postal Service's three-digit prefixes. The city is not checked: the Census ZIP areas carry no city names (a data source with them would be the next step). `loose-address` checks nothing: anything shaped like a street address with a five-digit code.
19. **The Census list is kept as codes only** (a bitset of the 100,000 five-digit numbers, 17 KB), taken from the us-zips package (MIT; its notice is in `src/lexicon/data/NOTICE.md`), not the 6 MB package with coordinates. `scripts/zipbits.mjs` rebuilds it from the package's file, read as text.
20. **`using the "admin" profile` is today the flow's named set of defaults** (what `with "admin"` was); loading a whole profile (types, verbs) for the run comes with the profile editor. `with` now only hands in a map: `run "X" with {{m}} using the "admin" profile`.
21. **`passing the current context`** does what both older forms did: the flow reads what the calling step can read, and the enclosing step's values go in as its map.
22. **`save "x" mask as "pw"`** is the one form; `save "x" as mask "pw"` and `save "x" as "pw" as mask` are dropped.
23. **A nameless Text** (`the 1st Text`, `the phone matches in the 1st Text`) is any element showing some text; it used to be an error.
24. **`get "ref" matching "R-(\d+)" from …` stays** as the get step's own form (a named pattern taken from text); only `matches` / `matching` as comparison and filter words are gone. Its future is open next to `the /…/ matches in`.
25. **A saved list of matches** reads back as its last entry when read as one value (`{{nums}}`), as any saved list does today.

## Checks run

(targeted, with clock times)

- 03:59: type check, lint (no new warnings), boundaries; unit tests of the reader, the lexicon, the descriptions and the Workbench rows and spec (341 pass); Chrome: `lexicon.e2e.ts` (6/6), `wordsfirst.e2e.ts` Chrome cases, `lexrows.e2e.ts` (5/5).
- 04:11: type check, lint, the reader, lexicon (with the new value-type tests) and run-kind unit tests; Chrome: `runblock.e2e.ts` (3/3), `runkinds.e2e.ts` (built), a scratch page for saving counts and matches; the example project's touched specs, in four batches (10, 12, 13, 14, 15, 17, 27, 28, 29, 36, 37, 40, 46, 48, 5, 52, 53, 57, 58, 59, 7, 8): all pass after the fixes listed.
