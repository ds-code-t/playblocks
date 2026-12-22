# Step 5c: the second pass of step 5d

Chat `pass-5c-5d-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5d under "Second pass" in `docs/open-items.md` (built-in profiles by what a page shows, the Main Area, what a name keeps), by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `f302e9c7`, on Linux with the installed Chrome, Node 22.24, two cores; the main case of findings 1 to 7 was run again at `24c0667e` (steps 5e and 5f in it) and stands, the guards at `810665dc`. "In a test" is `pb()` in a project made as `freshProject` makes one, or the runner on a page; "in a session" is the driver's side of the runner, and `npx playblocks step` for the names. The pages are this chat's own, and real ones for four libraries: AG Grid 37, Ant Design 5 and 6, Material UI 9 with its data grid, Angular Material 22. Pega, WordPress, ServiceNow and Power Apps are their documented markup, not the products. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| The guards | pass |
| (1) by search | holds |
| (2) each profile's markup, late, in shadow roots, in frames, two tabs | holds on markup made for it; on the real libraries it does not (findings 4 and 5) |
| (3) a project's own Row and Dropdown | holds but for their other names, which carry no tags (finding 6) |
| (4) the Main Area | fails: a place in front of a phrase is looked for in the whole page, and the step passes (finding 1); naming knows nothing of it (finding 3) |
| (5) what a name keeps | what is kept is right but for a tab that closes, with more on the line (finding 7); a password it keeps is written in the record (finding 2) |
| (6) a profile that includes `builtin:pega` | holds, for each built-in profile, included and copied |

The line cannot be struck. Findings 1 and 2 come first: a step that presses a button of the wrong row and passes, and a password in clear in the files of any run whose step reads its field. Both are told to the chats on the board: step 5g holds the file of the first, and step 5l is the place for the second. None of the findings is in a step of the plan yet.

## Findings, most important first

### 1. With a Main Area, a place is looked for in the whole page

A page with a table outside the Main Area (its rows out a, out b) and one inside it (in a, in b), each row with a Delete button, each half with a Save in a Section "Order". The same for a project's own Main Area and for the ones Pega, WordPress, ServiceNow and Power Apps switch on; the same in a test and in a session:

| The line | It should press | It does |
| --- | --- | --- |
| `in the 2nd Row, click the "Delete" Button`, on one line or under a colon | in b | **out b, and passes** |
| `in the 1st Row as "r", click the "Delete" Button` | in a | **out a, and passes** |
| `in the 1st Table, in the 2nd Row, click the "Delete" Button` | in b | **out b, and passes** |
| `in the 2nd Row, ensure the 1st Cell is "in b"` | holds | fails: it is `out b` |
| `in the "Order" Section, click the "Save" Button` | the one inside | fails: 2 elements match |
| `click the "Delete" Button in the 2nd Row` | in b | fails: nothing matches |
| `ensure the 1st Cell in the 2nd Row is "in b"` | holds | fails: no Cell was found |
| `click the "Delete" Button below the 1st Row` | in b | fails: 2 match |

Right are `for every Row:`, `in every Row:`, `if`, a count, `the 2nd "Delete" Button`, a kept row as the place (`in {{r}}`, `in {{r.query}}`), and `in the Main Area, in the 2nd Row, …`. In a test at the commit before step 5d, the first two lines and the Section's press the right one.

Two causes, both in `src/steps/finder.ts`:

- **A place in front.** `scope` looks for the place in the Main Area, and then gives its query back, not what it found. The next phrase is put in that query (`within(st.scope, d)` in `words`) and is not marked `unplaced`, so `asked` leaves the Main Area out.
- **A place behind.** The query is put in the Main Area as a whole, but `matchDescription` counts what stands in its context (`2nd Row`) in the whole page: the 2nd row there is outside, and nothing of it is in the Main Area.

With them go:

- **A dialog as the place behind the thing:** `click the "Fine" Button in the "Note" Dialog` finds nothing where the dialog is drawn outside the Main Area; `in the "Note" Dialog, click the "Fine" Button` presses it. A dialog looks anywhere, and only the type of the thing itself is asked (`saysWhere`).
- **A place in the Default Context:** `click the "Delete" Button in the 1st Row in the Default Context` finds nothing, and `click the "Save" Button in the "Order" Section in the Default Context` presses the one inside, where two fit.
- **The Default Context means two things.** Behind the thing it is the whole page; in front (`in the Default Context, click the "Lonely" Button`, on one line or under a colon) it is where the line started, so the Main Area. A failure's advice names the first way only by its dots (`… in the Default Context`). One of the two has to give way. My recommendation: the whole page in both, since `the Main Area` has a name of its own.

### 2. A password a step reads stands in clear in the files

What stands in a password, card or one-time-code field is never to be recorded (`docs/principles.md`). A kept page hides it. A step that reads the field writes it, on a passing test too, where no step typed it (the page or the browser filled it):

| The line | The value stands in |
| --- | --- |
| `ensure the "Pass" Textbox is visible as "x"`, `click … as "x"`, `for every Textbox as "x"`, `in the "Pass" Textbox as "x"` | `log.jsonl`, `record.json`, `.playblocks/library.db`, the test's events file |
| `save the "Pass" Textbox value as "x"`, its text, the element, `save every Textbox value` | the same |
| `ensure the "Pass" Textbox is "wrong"` | the same, and `last-run.json`, `launch.json`, `diagnosis.md` and the investigation |
| on a session, a `save`, the failed check, a `log` of the name | the reply to the agent |

`ensure the "Pass" Textbox is filled` leaves nothing. A name given to a card field leaves the number the same way; a one-time-code field was not tried. It is so at the commit before step 5d too. A mask goes by the value, and nothing says that this one is a secret. Where a field's value is read (`seenOf` and `shownBy` in `src/steps/seen.ts`), what comes from a secret field should be marked as one, so that every writer masks it, and the test can still use it.

### 3. The naming engine knows nothing of the Main Area

`nameElement` (`src/steps/naming.ts`) counts in the whole page, so what Pick, the flip book and the recorder write for a page with a Main Area is not what a step finds there. Eight buttons, four outside and four in Pega's frame, each named and the step run:

- The first Edit inside is named `the 2nd "Edit" Button`, and **the step presses the other one and passes**; the second is `the 3rd "Edit" Button`, which nothing matches.
- All four outside are named without a place, and each step is refused. In the Default Context each would work.
- Two of eight are right.

The naming should ask as a step asks (`asked` in `finder.ts`), and add `in the Default Context` for what stands outside.

### 4. On an Ant Design page a Dropdown is its hidden text box

The call: a platform's markup round what the type finds by itself is that one thing, the inner one. On a real Ant Design page the inner one is a transparent or empty `<input role="combobox">`, and the list a person sees is the markup round it:

| The line (City holds Oslo) | Ant Design 5 | Ant Design 6 |
| --- | --- | --- |
| `ensure the "City" Dropdown is visible` | is not visible | holds |
| `click the "City" Dropdown` | covered by "Oslo" | works |
| `ensure the "City" Dropdown is "Oslo"` | is "" | is "" |
| `select "Rome" from the "City" Dropdown` | covered by "Oslo" | `locator.click: Timeout` |

`click the "Oslo" Dropdown` works in both: called by what it holds, it is the outer one. With the profile pinned off, and at the commit before step 5d, `select` and the value fail too, so this is no new fault; but it is what the built-in profile is for. My recommendation: the two are one Dropdown, seen and pressed as the outer one, named by the inner one's label, holding the words shown in it. The failure in 6 is the hidden list of options beside the drawn one: `select` presses an option of no size.

Step 5m, which began meanwhile, takes a checkbox, a switch, a radio and a slider whose own input a style hides (Material UI's, Ant Design's and Angular Material's checkboxes are found by no step). A text box in a drawn list is the same case and is not on its list.

### 5. A platform's markup counts what is not of the type

A profile adds to a type, so what it adds wrongly makes a right count wrong. On the real pages, with the profile on and off:

| The page | The line | On | Off |
| --- | --- | --- | --- |
| Material UI's data grid, 3 cells a row | `in the Row containing "Ada", ensure exactly 3 Cells are visible` | 4 | holds |
| | `ensure the last Cell in the Row containing "Ada" is "36"` | is "" | holds |
| AG Grid with a filter under a header | `ensure exactly 3 Column Headers are visible` | 6 | holds |

The library draws an empty filler at the end of each row (`.MuiDataGrid-cell` with `role="presentation"`), and AG Grid's filter cells carry `.ag-header-cell`. Both libraries give their own roles, so the types find all of it without the profile. By its source, SAP's `.sapMList` is the root of every list (`ListBaseRenderer.js` of `sap.m`), so a plain list of a Fiori page is a Table.

My recommendation, one rule for all: an element that carries a role of its own is what that role says, and a platform's markup says what it is only where there is none; `.sapMList` holds only round a `<table>`.

And **an element of the type that holds another one is dropped**, not only where the two are one thing: of a Pega section in a section only the inner one is in `every Section`, in a count, and `the 1st Section`. A row with a table drawn in one of its cells goes the same way (the last filter for `marked` in `matchDescription`). "The inner one is it" is meant for one control and its box; a Section, a Row, a Cell and a Table hold others of their kind.

### 6. Another name of a project's own Row or Dropdown carries no tags

With `Dropdown: { css: .pick, aliases: [Picker], tags: [choosable] }` in the project, `click the "Mine" Picker` works, and `select "A" from the "Mine" Picker` is refused: `"select" needs the tag choosable, which the Picker type does not carry`. The same for `drag the 1st Line to the 2nd Line` where Line is another name of the project's draggable Row. A new type's other names are right (`Gizmo` for `Gadget`). `grammar.lookup Picker` finds nothing. No page is needed for it.

The cause: `projectTypeWords` (`src/steps/core.ts`) leaves out every type whose name is a shipped one, and its other names with it; the reader then takes `Picker` for a name no definition has.

### 7. A click that closes its tab fails with more on its line

`click the "Shut" Button as "x"` on a pop-up that closes itself keeps the name. With any phrase behind it (`, then log "after {{x}}"`, or `, then switch to the 1st Tab`) the step fails: `page.waitForTimeout: Target page, context or browser has been closed`. So the name cannot be used where it is kept. On two lines it works. The short pause between two phrases is asked of the page that is gone (`betweenPhrases` in `src/steps/run.ts`); it needs no page.

### 8. Small points

- **Two steps at once on two pages:** `Promise.all([pb(line, { page }), pb(line, { page: second })])` runs both on the second page: on pages with 2 and 3 buttons, `ensure exactly 2 Buttons are visible` counts 3. A page passed on purpose is to stay the page; the second call moves the focus, and the first follows it (`focusCtx` in `src/steps/run.ts`). It is so without any built-in profile, and before step 5d.
- **After a page passed on purpose has closed,** the next line with no page fails with `needs the level page, and the level in force here is isolated`, which is not why.
- **On a live session, a browser's own slider is not set:** `set the "Range" Slider to "7"` says that it stays at 3, and it then stands at 4. In a test it is set. The value is read from the frame kept from before the key.
- **`check` passes a profile that a run refuses:** with `includes: ['builtin:ag-grid', 'builtin:mui']`, which both define Row, `check` answers ok, and the first step stops with the clash.
- **Drawn outside the Main Area, for Dan's call:** beside the WordPress button of the call, a menu, its items and the options of a list that a page draws at the end of its body are not found either (`click the "Red" Option`); dialogs, alerts and tooltips are. Where the Main Area is a frame, as in the four shipped ones, its own menus are inside it.
- **An empty Main Area that has a size** (a frame's place before its content comes) is where a step looks, so the page's own buttons are not found meanwhile. One with no size, or a hidden one, is passed over.
- **What a built-in profile costs** is 20 to 30 ms on 10,000 elements here; the call says about 15.
- **Marks the catalog has already:** the four banners of Bootstrap, Salesforce's error banner, AG Grid's header filter and pagination are found with the profile pinned off, by the types' own CSS, so these lines of `marks` are second copies.

## Each point, as run

- **(1)** None of the names in `src`, `scripts`, `guide` or `examples`; no `mainAreaOf` in `src/steps/run.ts`. The profiles' `types` are read by an include, the list of definitions and the upgrade check alone, never by a page.
- **(2)** All 29 pairs of a profile and a type, each with one element of that markup: found once a second marker shows, by name, by `every`, in both counts, as a place and as a context, in a test and in a session, 364 checks; pinned off, not found but by the seven types above. A grid drawn half a second into a wait, and its markers gone again; in a closed shadow root in a closed one; with the marker outside the root; in a frame of another site; one marker in each of two frames (nothing switches on); two tabs in turn in one test and in the log's lines. Then the four libraries: 41 lines each way, findings 4 and 5. The rest of them is right: `Cell in the "Age" Column`, a header by name, the pagination, Angular Material's and Material UI's drop-downs.
- **(3)** 20 lines, the profiles on and off: the project's rule holds, its elements and the platform's are found by the type's name and its other name. `check` over ten lines says the same pinned on, pinned off and not pinned. Finding 6.
- **(4)** 39 lines on two kinds of page, each in a test and a session, and 30 in tests through the package on five. A frame that comes 600 ms into a wait, a hidden frame before the shown one, one below the window. Findings 1 and 3.
- **(5)** 42 lines over some 30 controls: the same in a test and a session. After a click that removes the element, its row or the whole page, swaps it for another, or loads another page, the name keeps what it showed; where the click changes it, what it shows after; in a session, `click the 1st "Delete" Button as "x"` keeps the one that went, not the one in its place. A page that counts 25 ways of reading it saw none but its own. Findings 2, 7 and 8.
- **(6)** Pega and Ant Design with 11 and 6 lines, by themselves, included and copied; the same `check` for all 11 profiles that have types, included and copied. On the real libraries an include and a copy give what the profile gives by itself.
